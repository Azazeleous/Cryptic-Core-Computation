/**
 * Standalone APK / WebView / PWA Transport & IndexedDB Persistence Bridge
 *
 * Solves standalone WebView APK (`file://`, `capacitor://`, `appassets.androidplatform.net`)
 * and offline PWA operation without storing any plaintext OAuth tokens or secrets:
 *  1. Auto-detects standalone APK/WebView origin vs hosted Express server.
 *  2. Auto-probes configurable local Termux/Bun daemon (`http://127.0.0.1:8080/api/health`).
 *  3. Persists non-secret session profile metadata, sparsebundle mount manifests, endpoint
 *     snapshots, OmniBus signal logs, and panel stdio node outputs into IndexedDB (`gaia_nexus_apk_db`)
 *     with automatic `localStorage` fallback.
 *  4. Registers `/sw.js` Service Worker and wires the in-app **Install PWA** button.
 *  5. Wires top-bar **GH AUTH ↗** (`/auth/github?redirect=/pwa/index.html`) and
 *     **OLLAMA ↗** (`/auth/ollama?redirect=/pwa/index.html`) direct window launchers.
 */

import { openDB, type IDBPDatabase } from 'idb';

const IDB_NAME = 'gaia_nexus_apk_db';
const IDB_VERSION = 1;
const LS_DAEMON_KEY = 'gaia_apk_daemon_base_url';
const LS_FALLBACK_PREFIX = 'gaia_apk_store_';
const DEFAULT_TERMUX_DAEMON = 'http://127.0.0.1:8080';

export type ApkBridgeMode = 'HOSTED_SERVER' | 'TERMUX_DAEMON' | 'INDEXEDDB_OFFLINE';

export interface ApkBridgeSnapshot {
  mode: ApkBridgeMode;
  isStandaloneApkOrigin: boolean;
  daemonBaseUrl: string | null;
  daemonHealthy: boolean;
  online: boolean;
  idbAvailable: boolean;
  pwaInstallable: boolean;
  lastSyncedAt: string | null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const VALID_STORES = [
  'runtime_config',
  'session_profile',
  'sparsebundle_mounts',
  'endpoint_snapshots',
  'stdio_history',
  'omni_signals',
] as const;

type StoreName = (typeof VALID_STORES)[number];

class GaiaApkBridgeClient {
  private dbPromise: Promise<IDBPDatabase | null> | null = null;
  private nativeFetch: typeof window.fetch | null = null;
  private deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
  private state: ApkBridgeSnapshot = {
    mode: 'HOSTED_SERVER',
    isStandaloneApkOrigin: false,
    daemonBaseUrl: null,
    daemonHealthy: false,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    idbAvailable: false,
    pwaInstallable: false,
    lastSyncedAt: null,
  };

  private detectStandaloneApkOrigin(): boolean {
    if (typeof window === 'undefined') return false;
    const proto = window.location.protocol;
    const host = window.location.hostname;
    return (
      proto === 'file:' ||
      proto === 'capacitor:' ||
      proto === 'ionic:' ||
      host === 'appassets.androidplatform.net'
    );
  }

  private async getDb(): Promise<IDBPDatabase | null> {
    if (typeof indexedDB === 'undefined') return null;
    if (!this.dbPromise) {
      this.dbPromise = openDB(IDB_NAME, IDB_VERSION, {
        upgrade(db) {
          for (const store of VALID_STORES) {
            if (!db.objectStoreNames.contains(store)) {
              db.createObjectStore(store);
            }
          }
        },
      })
        .then((db) => {
          this.state.idbAvailable = true;
          return db;
        })
        .catch(() => {
          this.state.idbAvailable = false;
          return null;
        });
    }
    return this.dbPromise;
  }

  /**
   * Persist ONLY non-secret operational records (never OAuth access tokens or secrets).
   */
  public async putRecord(store: StoreName, key: string, value: unknown): Promise<void> {
    const stamped = {
      value,
      savedAt: new Date().toISOString(),
    };
    try {
      const db = await this.getDb();
      if (db) {
        await db.put(store, stamped, key);
        this.state.lastSyncedAt = stamped.savedAt;
        return;
      }
    } catch {
      // fall through to localStorage fallback
    }
    try {
      window.localStorage.setItem(`${LS_FALLBACK_PREFIX}${store}:${key}`, JSON.stringify(stamped));
      this.state.lastSyncedAt = stamped.savedAt;
    } catch {
      // storage quota unavailable
    }
  }

  public async getRecord<T>(store: StoreName, key: string): Promise<T | null> {
    try {
      const db = await this.getDb();
      if (db) {
        const hit = (await db.get(store, key)) as { value?: T } | undefined;
        if (hit && 'value' in hit) return hit.value ?? null;
      }
    } catch {
      // fall through to localStorage
    }
    try {
      const raw = window.localStorage.getItem(`${LS_FALLBACK_PREFIX}${store}:${key}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { value?: T };
      return parsed.value ?? null;
    } catch {
      return null;
    }
  }

  public getConfiguredDaemonUrl(): string {
    try {
      const stored = window.localStorage.getItem(LS_DAEMON_KEY);
      if (stored && /^https?:\/\/[a-zA-Z0-9._:-]+$/.test(stored.trim())) {
        return stored.trim().replace(/\/+$/, '');
      }
    } catch {
      // ignore
    }
    return DEFAULT_TERMUX_DAEMON;
  }

  public async setDaemonUrl(url: string): Promise<ApkBridgeSnapshot> {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean && !/^https?:\/\/[a-zA-Z0-9._:-]+$/.test(clean)) {
      throw new Error('Daemon URL must be a valid http:// or https:// host[:port] origin.');
    }
    try {
      if (clean) {
        window.localStorage.setItem(LS_DAEMON_KEY, clean);
      } else {
        window.localStorage.removeItem(LS_DAEMON_KEY);
      }
    } catch {
      // ignore
    }
    await this.putRecord('runtime_config', 'daemonBaseUrl', clean || DEFAULT_TERMUX_DAEMON);
    await this.probeDaemon();
    this.updateStatusBadge();
    return this.getSnapshot();
  }

  public async probeDaemon(): Promise<boolean> {
    const base = this.getConfiguredDaemonUrl();
    const rawFetch = this.nativeFetch || window.fetch.bind(window);
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 1600);
      const res = await rawFetch(`${base}/api/health`, { method: 'GET', signal: ctrl.signal });
      window.clearTimeout(timer);
      if (res.ok) {
        this.state.daemonBaseUrl = base;
        this.state.daemonHealthy = true;
        if (this.state.isStandaloneApkOrigin || !this.state.online) {
          this.state.mode = 'TERMUX_DAEMON';
        }
        return true;
      }
    } catch {
      // local Termux daemon not running
    }
    this.state.daemonHealthy = false;
    if (this.state.isStandaloneApkOrigin) {
      this.state.mode = 'INDEXEDDB_OFFLINE';
    }
    return false;
  }

  public resolveLaunchOrigin(): string {
    if (this.state.isStandaloneApkOrigin && this.state.daemonBaseUrl) {
      return this.state.daemonBaseUrl;
    }
    const proto = window.location.protocol === 'https:' ? 'https:' : window.location.protocol;
    return `${proto}//${window.location.host}`;
  }

  /**
   * Launch standalone GitHub or Ollama auth window with ?redirect=/pwa/index.html.
   * Opens in a new tab/window using an anchor element + postMessage sync so popup blockers
   * or sandboxed WebViews still open cleanly.
   */
  public launchAuthWindow(provider: 'github' | 'ollama'): string {
    const base = this.resolveLaunchOrigin();
    const targetPath = provider === 'github'
      ? '/auth/github?redirect=/pwa/index.html'
      : '/auth/ollama?redirect=/pwa/index.html';
    const fullUrl = `${base}${targetPath}`;
    const anchor = document.createElement('a');
    anchor.href = fullUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return fullUrl;
  }

  /**
   * Spawn a dedicated off-main-thread PoW & 4D rotation math Web Worker.
   */
  public createPowMathWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    try {
      return new Worker(new URL('../workers/powMathWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      return null;
    }
  }

  /**
   * Route any panel section/function through its dedicated gated stdin/stdout node.
   */
  public async invokePanelStdioNode(
    section: string,
    fn: string,
    opts?: { stdin?: string; args?: string[]; params?: Record<string, unknown> },
  ): Promise<Record<string, unknown>> {
    const path = `/api/stdio/node/${encodeURIComponent(section)}/${encodeURIComponent(fn)}`;
    const payload = {
      stdin: opts?.stdin ?? '',
      args: opts?.args ?? [],
      params: opts?.params ?? {},
    };
    const res = await this.apiFetch(path, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as Record<string, unknown>;
    void this.putRecord('stdio_history', `${section}:${fn}`, {
      nodeId: `${section}:${fn}`,
      ok: data['ok'],
      stdout: data['stdout'],
      stderr: data['stderr'],
      exitCode: data['exitCode'],
      executedAt: new Date().toISOString(),
    });
    return data;
  }

  public async apiFetch(path: string, init?: RequestInit): Promise<Response> {
    const rawFetch = this.nativeFetch || window.fetch.bind(window);
    const isRelativeApi = path.startsWith('/api/') || path.startsWith('/v1/');

    // Hosted origin first (when not running inside static APK file:// / appassets)
    if (!this.state.isStandaloneApkOrigin) {
      try {
        const res = await rawFetch(path, init);
        if (res.ok && isRelativeApi) {
          this.mirrorSuccessToIdb(path, res.clone());
        }
        return res;
      } catch {
        // Network failure: fall through to local Termux daemon or IndexedDB cache
      }
    }

    // Local Termux / Bun daemon on port 8080
    const daemonUrl = this.state.daemonBaseUrl || this.getConfiguredDaemonUrl();
    if (isRelativeApi && daemonUrl) {
      try {
        const res = await rawFetch(`${daemonUrl}${path}`, init);
        if (res.ok) {
          this.state.daemonHealthy = true;
          this.state.mode = 'TERMUX_DAEMON';
          this.updateStatusBadge();
          this.mirrorSuccessToIdb(path, res.clone());
          return res;
        }
      } catch {
        this.state.daemonHealthy = false;
      }
    }

    // Client-side IndexedDB / localStorage fallback for standalone APK / offline operation
    this.state.mode = 'INDEXEDDB_OFFLINE';
    this.updateStatusBadge();
    return this.serveOfflineIdbResponse(path, init);
  }

  private mirrorSuccessToIdb(path: string, res: Response): void {
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return;
    void res
      .json()
      .then((json: Record<string, unknown>) => {
        if (path === '/api/engine') {
          void this.putRecord('endpoint_snapshots', 'all', json);
        } else if (path.startsWith('/api/drive/sparsebundles')) {
          void this.putRecord('sparsebundle_mounts', 'latest', json);
        } else if (path === '/api/auth/session/status') {
          // Strip any ephemeral tokens before saving non-secret profile metadata
          const session = (json['session'] && typeof json['session'] === 'object')
            ? (json['session'] as Record<string, unknown>)
            : null;
          if (session) {
            void this.putRecord('session_profile', 'active', {
              subject: session['subject'] ?? null,
              email: session['email'] ?? null,
              githubLogin: session['githubLogin'] ?? null,
              provider: session['provider'] ?? null,
              authenticated: Boolean(json['authenticated']),
            });
          }
        } else if (path.startsWith('/api/omni-bus/status')) {
          void this.putRecord('omni_signals', 'snapshot', json);
        }
      })
      .catch(() => {});
  }

  private async serveOfflineIdbResponse(path: string, init?: RequestInit): Promise<Response> {
    if (path === '/api/engine') {
      const cached = await this.getRecord<Record<string, unknown>>('endpoint_snapshots', 'all');
      return new Response(
        JSON.stringify(
          cached || {
            ok: true,
            offlinePersistence: 'INDEXEDDB',
            localMiningInstancesCount: 0,
            endpoints: [],
            note: 'Standalone APK offline mode — start Termux daemon `router.ts` on port 8080 for live TCP Stratum probes.',
          },
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (path.startsWith('/api/drive/sparsebundles')) {
      const cached = await this.getRecord<Record<string, unknown>>('sparsebundle_mounts', 'latest');
      return new Response(
        JSON.stringify(
          cached || {
            ok: true,
            offlinePersistence: 'INDEXEDDB',
            mountedCount: 0,
            mounts: [],
          },
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (path === '/api/auth/session/status') {
      const profile = await this.getRecord<Record<string, unknown>>('session_profile', 'active');
      return new Response(
        JSON.stringify({
          ok: true,
          offlinePersistence: 'INDEXEDDB',
          authenticated: Boolean(profile?.['authenticated']),
          session: profile,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (path.startsWith('/api/omni-bus/')) {
      if (init?.method === 'POST' && typeof init.body === 'string') {
        try {
          const body = JSON.parse(init.body) as { payload?: string; channel?: string };
          const rec = {
            channel: body.channel || 'gaia_azazel_signal',
            payload: String(body.payload || ''),
            origin: 'apk-indexeddb-queue',
            time: Date.now(),
          };
          await this.putRecord('omni_signals', `queued:${rec.time}`, rec);
          return new Response(JSON.stringify({ ok: true, offlineQueued: true, signal: rec }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        } catch {
          // ignore
        }
      }
      const snap = await this.getRecord<Record<string, unknown>>('omni_signals', 'snapshot');
      return new Response(
        JSON.stringify(snap || { ok: true, offlinePersistence: 'INDEXEDDB', recentSignals: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        ok: false,
        offlinePersistence: 'INDEXEDDB',
        error: 'DAEMON_UNREACHABLE',
        message: `Backend unreachable for ${path}. Start Termux daemon router.ts on port 8080 or reconnect to server.`,
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    );
  }

  public getSnapshot(): ApkBridgeSnapshot {
    return { ...this.state };
  }

  private updateStatusBadge(): void {
    const pill = document.getElementById('apk-bridge-status-pill');
    if (!pill) return;
    if (this.state.mode === 'TERMUX_DAEMON') {
      pill.textContent = `APK DAEMON · ${this.state.daemonBaseUrl || DEFAULT_TERMUX_DAEMON}`;
      pill.className = 'glass rounded-lg px-2 py-1 mono text-[8.5px] text-emerald-200 border border-emerald-400/50 cursor-pointer transition';
    } else if (this.state.mode === 'INDEXEDDB_OFFLINE') {
      pill.textContent = 'OFFLINE · IDB PERSIST';
      pill.className = 'glass rounded-lg px-2 py-1 mono text-[8.5px] text-amber-200 border border-amber-400/50 cursor-pointer transition';
    } else {
      pill.textContent = `NODE: LIVE · ${this.state.idbAvailable ? 'IDB SYNC' : 'LOCAL SYNC'}`;
      pill.className = 'glass rounded-lg px-2 py-1 mono text-[8.5px] text-cyan-200 hover:text-white border border-cyan-500/35 cursor-pointer transition';
    }
  }

  private wireHeaderControls(): void {
    const btnGh = document.getElementById('btn-header-github-auth');
    if (btnGh && btnGh.dataset.bound !== 'true') {
      btnGh.dataset.bound = 'true';
      btnGh.addEventListener('click', () => {
        this.launchAuthWindow('github');
      });
    }

    const btnOllama = document.getElementById('btn-header-ollama-launch');
    if (btnOllama && btnOllama.dataset.bound !== 'true') {
      btnOllama.dataset.bound = 'true';
      btnOllama.addEventListener('click', () => {
        this.launchAuthWindow('ollama');
      });
    }

    const btnInstall = document.getElementById('btn-install-pwa');
    if (btnInstall && btnInstall.dataset.bound !== 'true') {
      btnInstall.dataset.bound = 'true';
      btnInstall.addEventListener('click', async () => {
        if (!this.deferredInstallPrompt) return;
        await this.deferredInstallPrompt.prompt();
        await this.deferredInstallPrompt.userChoice.catch(() => null);
        this.deferredInstallPrompt = null;
        this.state.pwaInstallable = false;
        btnInstall.classList.add('hidden');
      });
    }

    const statusPill = document.getElementById('apk-bridge-status-pill');
    if (statusPill && statusPill.dataset.bound !== 'true') {
      statusPill.dataset.bound = 'true';
      statusPill.addEventListener('click', () => {
        this.toggleDaemonConfigPopover();
      });
    }
  }

  private toggleDaemonConfigPopover(): void {
    const existing = document.getElementById('gaia-apk-daemon-popover');
    if (existing) {
      existing.remove();
      return;
    }
    const pop = document.createElement('div');
    pop.id = 'gaia-apk-daemon-popover';
    pop.className =
      'fixed top-14 left-1/2 -translate-x-1/2 z-50 w-[340px] max-w-[calc(100vw-24px)] glass rounded-xl p-3 space-y-2 mono text-[10px] text-slate-200 border border-cyan-400/45 shadow-2xl';

    const hdr = document.createElement('div');
    hdr.className = 'flex items-center justify-between border-b border-slate-800 pb-1.5';
    const title = document.createElement('span');
    title.className = 'text-cyan-300 font-bold';
    title.textContent = 'APK / TERMUX DAEMON & IDB BRIDGE';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[9px] cursor-pointer';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => pop.remove());
    hdr.append(title, closeBtn);

    const desc = document.createElement('div');
    desc.className = 'text-[9px] text-slate-400 leading-relaxed';
    desc.textContent =
      'Standalone Android WebView APKs proxy /api/* and /api/stdio/node/* to local Termux router.ts (port 8080) or persist non-secret state in IndexedDB.';

    const input = document.createElement('input');
    input.type = 'url';
    input.value = this.getConfiguredDaemonUrl();
    input.placeholder = 'http://127.0.0.1:8080';
    input.className =
      'w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[10px] text-cyan-100 outline-none';

    const msg = document.createElement('div');
    msg.className = 'text-[9px] text-emerald-300';
    msg.textContent = `Mode: ${this.state.mode} · IDB: ${this.state.idbAvailable ? 'READY' : 'LOCAL_FALLBACK'}`;

    const btnRow = document.createElement('div');
    btnRow.className = 'flex gap-1.5';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className =
      'flex-1 py-1 rounded bg-cyan-600/35 hover:bg-cyan-600/50 text-cyan-100 border border-cyan-400/50 font-semibold cursor-pointer';
    saveBtn.textContent = 'SAVE & PROBE :8080';
    saveBtn.addEventListener('click', async () => {
      try {
        const snap = await this.setDaemonUrl(input.value);
        msg.textContent = snap.daemonHealthy
          ? `Connected to Termux daemon at ${snap.daemonBaseUrl}`
          : `Saved (${input.value}) — daemon offline, using ${snap.mode}`;
      } catch (err) {
        msg.textContent = err instanceof Error ? err.message : String(err);
      }
    });

    const nodeTestBtn = document.createElement('button');
    nodeTestBtn.type = 'button';
    nodeTestBtn.className =
      'px-2 py-1 rounded bg-emerald-600/30 hover:bg-emerald-600/45 text-emerald-100 border border-emerald-400/45 font-semibold cursor-pointer';
    nodeTestBtn.textContent = 'TEST STDIO NODE';
    nodeTestBtn.addEventListener('click', async () => {
      const res = await this.invokePanelStdioNode('github', 'status');
      const lines = Array.isArray(res['stdout']) ? (res['stdout'] as string[]).join(' | ') : JSON.stringify(res);
      msg.textContent = lines.slice(0, 140);
    });

    btnRow.append(saveBtn, nodeTestBtn);
    pop.append(hdr, desc, input, btnRow, msg);
    document.body.appendChild(pop);
  }

  public init(): void {
    if (typeof window === 'undefined') return;
    this.nativeFetch = window.fetch.bind(window);
    this.state.isStandaloneApkOrigin = this.detectStandaloneApkOrigin();
    this.state.online = navigator.onLine;
    void this.getDb().then(() => this.updateStatusBadge());

    if (this.state.isStandaloneApkOrigin) {
      void this.probeDaemon().then(() => this.updateStatusBadge());
      // Transparently route relative /api/* fetches inside standalone WebView APK
      const origFetch = this.nativeFetch;
      window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (urlStr.startsWith('/api/') || urlStr.startsWith('/v1/')) {
          return this.apiFetch(urlStr, init);
        }
        return origFetch(input, init);
      };
    }

    window.addEventListener('online', () => {
      this.state.online = true;
      if (!this.state.isStandaloneApkOrigin) this.state.mode = 'HOSTED_SERVER';
      this.updateStatusBadge();
    });
    window.addEventListener('offline', () => {
      this.state.online = false;
      this.state.mode = this.state.daemonHealthy ? 'TERMUX_DAEMON' : 'INDEXEDDB_OFFLINE';
      this.updateStatusBadge();
    });

    window.addEventListener('beforeinstallprompt', (ev) => {
      ev.preventDefault();
      this.deferredInstallPrompt = ev as BeforeInstallPromptEvent;
      this.state.pwaInstallable = true;
      document.getElementById('btn-install-pwa')?.classList.remove('hidden');
    });

    window.addEventListener('appinstalled', () => {
      this.deferredInstallPrompt = null;
      this.state.pwaInstallable = false;
      document.getElementById('btn-install-pwa')?.classList.add('hidden');
    });

    // Register Service Worker on secure HTTP/HTTPS origins (skip file://)
    if (
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      });
    }

    this.wireHeaderControls();
    this.updateStatusBadge();

    (window as unknown as Record<string, unknown>)['GaiaApkBridge'] = this;
  }
}

export const gaiaApkBridge = new GaiaApkBridgeClient();

export function initApkBridgeClient(): void {
  gaiaApkBridge.init();
}
