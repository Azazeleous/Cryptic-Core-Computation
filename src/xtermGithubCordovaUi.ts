/**
 * Multi-User GitHub xterm.js + Cordova CLI Core + Multi-Account Google Auth
 * + Direct GitHub (`gh auth login`) + Embedded Toolchain Source Packets UI
 *
 * Mounts inside `#term-view-xterm` (under TERM tab -> XTERM·GH sub-view).
 * Uses safe DOM construction (createElement + textContent only; zero raw innerHTML for dynamic data).
 * Connects to `/ws/xterm` only when authenticated via Bearer token or HttpOnly GitHub OAuth session cookie.
 */

import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth, popupRedirectResolver } from './services/firebase.ts';
import { gaiaAuthSession } from './authSessionClient.ts';

interface PersistentAccountItem {
  accountId: string;
  provider: string;
  name: string;
  email: string | null;
  githubLogin?: string | null;
  verifiedViaHttps: boolean;
  verificationEndpoint: string | null;
  lastAuthenticatedAt: string;
  authCount: number;
  active?: boolean;
  hasLiveOAuthToken?: boolean;
}

interface ToolchainPacketItem {
  id: string;
  name: string;
  mode: string;
  available: boolean;
  version: string;
  binaryPath: string;
  sourceFile: string;
  sourceSha256: string;
  binarySha256: string | null;
  commands: string[];
  note: string;
}

interface OnlineUserItem {
  clientId: string;
  userId: string;
  subject: string;
  email: string | null;
  provider: string;
  roomId: string;
  joinedAt: string;
}

interface GithubStatusResponse {
  ok: boolean;
  connected: boolean;
  configured: boolean;
  redirectUri: string;
  webhookUrl?: string;
  webhookConfigured?: boolean;
  profile: {
    id: number;
    login: string;
    name: string;
    email: string | null;
    avatarUrl?: string | null;
    htmlUrl?: string;
  } | null;
}

interface XtermWsMessage {
  type: 'ready' | 'room_switched' | 'presence' | 'io' | 'auth_required' | 'auth_error' | 'error';
  roomId?: string;
  clientId?: string;
  event?: 'user:joined' | 'user:left';
  user?: { subject?: string; provider?: string; email?: string | null };
  participants?: OnlineUserItem[];
  accounts?: PersistentAccountItem[];
  from?: string;
  provider?: string;
  stdin?: string;
  router?: string;
  stdout?: string[];
  stderr?: string[];
  exitCode?: number;
  error?: string;
  message?: string;
  timestamp?: string;
}

const ROOMS = ['#global-core', '#cordova-build', '#github-ops'] as const;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function initXtermGithubCordovaUi(): void {
  const mount = document.getElementById('term-view-xterm');
  if (!mount || mount.dataset.xtermMounted === 'true') return;
  mount.dataset.xtermMounted = 'true';

  let currentRoom: string = ROOMS[0];
  let ws: WebSocket | null = null;
  let wsConnected = false;
  let githubConnected = false;
  let githubOAuthConfigured = false;
  let githubRedirectUri = `${window.location.origin}/auth/callback`;
  let githubWebhookUrl = `${window.location.origin}/api/webhooks/github`;
  let inputBuffer = '';
  let oauthPopupTimer: number | null = null;
  const recentIoLines: string[] = [];

  // Root panel (pb-14 ensures bottom controls scroll cleanly clear of any fixed bottom-right overlay)
  const panel = el(
    'div',
    'rounded-lg bg-slate-950/90 border border-emerald-500/35 p-2 pb-14 space-y-2 text-[10px]',
  );
  panel.id = 'gaia-xterm-multiuser-panel';

  // Header bar: Title + WS Status + Room Switcher
  const header = el('div', 'flex flex-wrap items-center justify-between gap-1.5');
  const titleWrap = el('div', 'flex items-center gap-1.5');
  titleWrap.appendChild(
    el('span', 'text-emerald-300 font-bold tracking-wide', 'XTERM.JS · GH CLI · CORDOVA · TOOLCHAIN'),
  );
  const wsBadge = el(
    'span',
    'px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-600/60 text-[9px] font-semibold',
    'WS: AUTH REQUIRED',
  );
  wsBadge.id = 'gaia-xterm-ws-status';
  titleWrap.appendChild(wsBadge);
  header.appendChild(titleWrap);

  const roomSelect = el(
    'select',
    'bg-slate-900 border border-emerald-500/40 rounded px-1.5 py-0.5 text-emerald-200 text-[9.5px] outline-none',
  );
  roomSelect.id = 'gaia-xterm-room-select';
  roomSelect.title = 'Select multi-user xterm.js room';
  for (const room of ROOMS) {
    const opt = el('option', '', room);
    opt.value = room;
    roomSelect.appendChild(opt);
  }
  header.appendChild(roomSelect);
  panel.appendChild(header);

  // Auth & HTTPS Verification Controls Row (GitHub Login / gh auth + Multi-Account Google Sign-In)
  const authCard = el(
    'div',
    'rounded bg-slate-900/80 border border-sky-500/30 p-1.5 space-y-1.5',
  );
  const authBtnRow = el('div', 'flex flex-wrap items-center gap-1.5');

  const btnGithubConnect = el(
    'button',
    'px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-200 border border-emerald-400/40 text-[9.5px] font-semibold cursor-pointer',
    'GitHub Login (gh auth)',
  );
  btnGithubConnect.id = 'gaia-btn-github-oauth';
  btnGithubConnect.type = 'button';

  const btnGithubDisconnect = el(
    'button',
    'hidden px-2 py-1 rounded bg-rose-950/70 hover:bg-rose-900/70 text-rose-200 border border-rose-500/40 text-[9.5px] font-semibold cursor-pointer',
    'Disconnect GitHub',
  );
  btnGithubDisconnect.id = 'gaia-btn-github-logout';
  btnGithubDisconnect.type = 'button';

  // Official-style Google Sign-In Multi-Account button
  const btnGoogleSignin = el(
    'button',
    'inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-[9.5px] font-semibold cursor-pointer',
  );
  btnGoogleSignin.id = 'gaia-btn-google-verify';
  btnGoogleSignin.type = 'button';
  const googleDot = el('span', 'font-extrabold text-[#4285F4]', 'G');
  btnGoogleSignin.append(googleDot, document.createTextNode('+ Add Google Account'));

  const btnVerifyHttps = el(
    'button',
    'px-2 py-1 rounded bg-indigo-950/80 hover:bg-indigo-900/80 text-indigo-200 border border-indigo-400/40 text-[9.5px] font-semibold cursor-pointer',
    'Verify HTTPS',
  );
  btnVerifyHttps.id = 'gaia-btn-verify-https';
  btnVerifyHttps.type = 'button';

  authBtnRow.append(btnGithubConnect, btnGithubDisconnect, btnGoogleSignin, btnVerifyHttps);
  authCard.appendChild(authBtnRow);

  // Collapsible Direct GitHub `gh auth login` Drawer (opens directly on click when OAuth App secrets aren't configured)
  const ghCliDrawer = el(
    'div',
    'hidden rounded bg-slate-950/90 border border-emerald-500/35 p-1.5 space-y-1.5',
  );
  ghCliDrawer.id = 'gaia-gh-cli-login-drawer';
  const ghDrawerTop = el('div', 'flex flex-wrap items-center justify-between gap-1 text-[9px]');
  ghDrawerTop.appendChild(
    el('span', 'text-emerald-300 font-semibold', 'gh auth login · Direct GitHub HTTPS Verification'),
  );
  const ghOpenLink = el(
    'a',
    'px-1.5 py-0.5 rounded bg-emerald-900/60 hover:bg-emerald-800/70 text-emerald-100 border border-emerald-400/40 font-semibold',
    'Open github.com Login / Token ↗',
  );
  ghOpenLink.href =
    'https://github.com/settings/tokens/new?scopes=read:user,user:email,repo&description=GAIA+gh+CLI+Packet';
  ghOpenLink.target = '_blank';
  ghOpenLink.rel = 'noopener noreferrer';
  ghDrawerTop.appendChild(ghOpenLink);

  const ghTokenForm = el('form', 'flex items-center gap-1');
  const ghTokenInput = el(
    'input',
    'flex-1 bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded px-2 py-1 text-emerald-100 text-[9.5px] outline-none',
  );
  ghTokenInput.id = 'gaia-gh-cli-token-input';
  ghTokenInput.type = 'password';
  ghTokenInput.autocomplete = 'off';
  ghTokenInput.placeholder = 'Paste GitHub token for gh auth login (verified live via HTTPS, HttpOnly RAM only)...';
  const ghTokenSubmit = el(
    'button',
    'px-2 py-1 rounded bg-emerald-600/35 hover:bg-emerald-600/50 text-emerald-100 border border-emerald-400/50 text-[9px] font-bold cursor-pointer',
    'VERIFY & LOGIN',
  );
  ghTokenSubmit.type = 'submit';
  ghTokenSubmit.id = 'gaia-gh-cli-token-submit';
  const ghDrawerClose = el(
    'button',
    'px-1.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700 text-[9px] cursor-pointer',
    '✕',
  );
  ghDrawerClose.type = 'button';
  ghDrawerClose.addEventListener('click', () => ghCliDrawer.classList.add('hidden'));
  ghTokenForm.append(ghTokenInput, ghTokenSubmit, ghDrawerClose);

  const ghCallbackNote = el(
    'div',
    'text-[8.5px] text-slate-400 break-all',
    `OAuth callback: ${githubRedirectUri} · Webhook: ${githubWebhookUrl}`,
  );
  ghCliDrawer.append(ghDrawerTop, ghTokenForm, ghCallbackNote);
  authCard.appendChild(ghCliDrawer);

  const authStatusLine = el(
    'div',
    'text-[9.5px] text-slate-300 leading-snug break-words',
    'Sign in with 3-line AUTH: LOCKED, GitHub Login (gh auth), or + Add Google Account to authorize full system & persistent multi-account instances.',
  );
  authStatusLine.id = 'gaia-xterm-auth-status';
  authCard.appendChild(authStatusLine);
  panel.appendChild(authCard);

  // Presence Bar (Online Users)
  const presenceRow = el(
    'div',
    'flex flex-wrap items-center justify-between gap-1 px-1.5 py-1 rounded bg-slate-900/70 border border-slate-700/60 text-[9.5px]',
  );
  const usersCountLabel = el('span', 'text-cyan-300 font-semibold', 'Users Online: 0');
  usersCountLabel.id = 'gaia-xterm-users-count';
  const usersListWrap = el('div', 'flex flex-wrap items-center gap-1');
  usersListWrap.id = 'gaia-xterm-users-list';
  presenceRow.append(usersCountLabel, usersListWrap);
  panel.appendChild(presenceRow);

  // Real xterm.js Canvas Container
  const terminalFrame = el(
    'div',
    'rounded border border-emerald-500/35 bg-[#020617] p-1 overflow-hidden',
  );
  const terminalHost = el('div', 'w-full h-[200px]');
  terminalHost.id = 'gaia-xterm-canvas';
  terminalFrame.appendChild(terminalHost);
  panel.appendChild(terminalFrame);

  // Accessible Command Input + Quick Commands
  const cmdForm = el('form', 'flex items-center gap-1');
  cmdForm.id = 'gaia-xterm-cmd-form';
  const cmdInput = el(
    'input',
    'flex-1 bg-slate-900 border border-emerald-500/40 rounded px-2 py-1 text-emerald-100 text-[10px] outline-none placeholder-slate-500',
  );
  cmdInput.id = 'gaia-xterm-stdin-input';
  cmdInput.type = 'text';
  cmdInput.autocomplete = 'off';
  cmdInput.placeholder = 'stdin -> gh, gauth, node, git, npm, agy, ollama, cordova, or auto JS...';

  const cmdSubmit = el(
    'button',
    'px-2.5 py-1 rounded bg-emerald-600/30 hover:bg-emerald-600/45 text-emerald-200 border border-emerald-400/45 text-[9.5px] font-bold cursor-pointer',
    'RUN',
  );
  cmdSubmit.id = 'gaia-xterm-stdin-run';
  cmdSubmit.type = 'submit';
  cmdForm.append(cmdInput, cmdSubmit);
  panel.appendChild(cmdForm);

  // Quick command chips covering all embedded packets & Cordova/JS
  const quickRow = el('div', 'flex flex-wrap gap-1');
  const quickCommands = [
    { label: 'toolchain', cmd: 'toolchain' },
    { label: 'azazel status', cmd: 'azazel status' },
    { label: 'iii verify', cmd: 'iii verify' },
    { label: 'gh auth status', cmd: 'gh auth status' },
    { label: 'gauth status', cmd: 'gauth status' },
    { label: 'node --version', cmd: 'node --version' },
    { label: 'git status', cmd: 'git status' },
    { label: 'npm --version', cmd: 'npm --version' },
    { label: 'agy verify', cmd: 'agy verify' },
    { label: 'ollama --version', cmd: 'ollama --version' },
    { label: 'cordova --version', cmd: 'cordova --version' },
    { label: 'js 6*7', cmd: 'js 6*7' },
  ];
  for (const item of quickCommands) {
    const chip = el(
      'button',
      'px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-[9px] cursor-pointer',
      item.label,
    );
    chip.type = 'button';
    chip.addEventListener('click', () => {
      void sendStdinLine(item.cmd);
    });
    quickRow.appendChild(chip);
  }
  panel.appendChild(quickRow);

  // Accessible text mirror of recent stdout/stderr
  const ioMirror = el(
    'pre',
    'max-h-[82px] overflow-y-auto rounded bg-slate-950 border border-slate-800 p-1.5 text-[9.5px] text-emerald-200/90 whitespace-pre-wrap break-words',
    'Ready. Authenticate to attach multi-user xterm.js WebSocket (/ws/xterm).',
  );
  ioMirror.id = 'gaia-xterm-io-log';
  panel.appendChild(ioMirror);

  // Self-Sustaining Embedded Toolchain Packets & Source Inspector Card
  const toolchainCard = el(
    'div',
    'rounded bg-slate-900/80 border border-emerald-500/30 p-1.5 space-y-1.5',
  );
  const toolchainHeader = el('div', 'flex items-center justify-between gap-1');
  const toolchainTitle = el(
    'span',
    'text-emerald-300 font-semibold text-[9.5px]',
    'EMBEDDED SOURCE BINARY PACKETS (gh · gauth · node · git · npm · agy · ollama)',
  );
  toolchainTitle.id = 'gaia-toolchain-title';
  const btnRefreshToolchain = el(
    'button',
    'px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-200 border border-emerald-500/35 text-[9px] cursor-pointer',
    'PROBE ALL',
  );
  btnRefreshToolchain.type = 'button';
  btnRefreshToolchain.id = 'gaia-btn-refresh-toolchain';
  toolchainHeader.append(toolchainTitle, btnRefreshToolchain);

  const toolchainList = el('div', 'grid grid-cols-1 gap-1 max-h-[140px] overflow-y-auto');
  toolchainList.id = 'gaia-toolchain-packets-list';
  toolchainList.appendChild(
    el('div', 'text-[9px] text-slate-400', 'Authenticate to probe embedded source packets & host binaries.'),
  );

  // Collapsible Linked Source Code Viewer
  const sourceViewerWrap = el(
    'div',
    'hidden rounded bg-slate-950 border border-sky-500/35 p-1.5 space-y-1',
  );
  sourceViewerWrap.id = 'gaia-packet-source-viewer';
  const sourceViewerHead = el('div', 'flex items-center justify-between gap-1 text-[9px]');
  const sourceViewerLabel = el('span', 'text-sky-300 font-semibold break-all', 'Linked Source Packet');
  sourceViewerLabel.id = 'gaia-packet-source-label';
  const sourceViewerClose = el(
    'button',
    'px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 text-[8.5px] cursor-pointer',
    'CLOSE',
  );
  sourceViewerClose.type = 'button';
  sourceViewerClose.addEventListener('click', () => sourceViewerWrap.classList.add('hidden'));
  sourceViewerHead.append(sourceViewerLabel, sourceViewerClose);

  const sourceViewerPre = el(
    'pre',
    'max-h-[140px] overflow-y-auto rounded bg-[#020617] border border-slate-800 p-1.5 text-[8.5px] text-sky-100/90 whitespace-pre-wrap break-all',
    '',
  );
  sourceViewerPre.id = 'gaia-packet-source-code';
  sourceViewerWrap.append(sourceViewerHead, sourceViewerPre);

  toolchainCard.append(toolchainHeader, toolchainList, sourceViewerWrap);
  panel.appendChild(toolchainCard);

  // Persistent Multi-Account Instances Card
  const accountsCard = el(
    'div',
    'rounded bg-slate-900/80 border border-cyan-500/30 p-1.5 space-y-1',
  );
  const accountsHeader = el('div', 'flex items-center justify-between gap-1');
  const accountsTitle = el('span', 'text-cyan-300 font-semibold text-[9.5px]', 'PERSISTENT MULTI-ACCOUNT INSTANCES (0)');
  accountsTitle.id = 'gaia-persistent-accounts-title';
  const btnRefreshAccounts = el(
    'button',
    'px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-cyan-500/35 text-[9px] cursor-pointer',
    'REFRESH',
  );
  btnRefreshAccounts.type = 'button';
  btnRefreshAccounts.id = 'gaia-btn-refresh-accounts';
  accountsHeader.append(accountsTitle, btnRefreshAccounts);

  const accountsList = el('div', 'space-y-1 max-h-[120px] overflow-y-auto');
  accountsList.id = 'gaia-persistent-accounts-list';
  accountsList.appendChild(
    el('div', 'text-[9px] text-slate-400', 'Authenticate to load verified persistent multi-account instances.'),
  );
  accountsCard.append(accountsHeader, accountsList);
  panel.appendChild(accountsCard);

  mount.appendChild(panel);

  // Initialize real @xterm/xterm instance
  const term = new Terminal({
    cursorBlink: true,
    convertEol: true,
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    fontSize: 11,
    lineHeight: 1.25,
    scrollback: 1000,
    theme: {
      background: '#020617',
      foreground: '#d1fae5',
      cursor: '#34d399',
      cyan: '#38bdf8',
      green: '#4ade80',
      yellow: '#facc15',
      red: '#fb7185',
    },
  });
  const fitAddon = new FitAddon();
  term.loadAddon(fitAddon);
  term.open(terminalHost);

  const safeFit = () => {
    try {
      if (terminalHost.offsetWidth > 20 && terminalHost.offsetHeight > 20) {
        fitAddon.fit();
      }
    } catch {
      // ignore hidden container fit
    }
  };

  const writePrompt = () => {
    term.write(`\r\n\x1b[36m${currentRoom}\x1b[0m \x1b[32m$\x1b[0m `);
  };

  const appendMirrorLine = (line: string) => {
    recentIoLines.push(line);
    if (recentIoLines.length > 50) recentIoLines.splice(0, recentIoLines.length - 50);
    ioMirror.textContent = recentIoLines.join('\n');
    ioMirror.scrollTop = ioMirror.scrollHeight;
  };

  term.writeln('\x1b[32mGAIA / ADAM Self-Sustaining Toolchain + Multi-User xterm.js\x1b[0m');
  term.writeln('\x1b[90mPackets: gh · gauth · node · git · npm · agy · ollama · cordova · auto-JS\x1b[0m');
  writePrompt();

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => safeFit());
    ro.observe(terminalHost);
  }
  const mo = new MutationObserver(() => {
    if (!mount.classList.contains('hidden')) {
      setTimeout(safeFit, 30);
    }
  });
  mo.observe(mount, { attributes: true, attributeFilter: ['class'] });

  const renderUsers = (users: OnlineUserItem[]) => {
    usersCountLabel.textContent = `Users Online: ${users.length}`;
    usersListWrap.replaceChildren();
    if (users.length === 0) {
      usersListWrap.appendChild(el('span', 'text-slate-500 text-[9px]', 'No peers attached'));
      return;
    }
    for (const u of users) {
      const badge = el(
        'span',
        'px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-200 border border-emerald-500/35 text-[9px]',
        `${u.subject} (${u.provider})`,
      );
      usersListWrap.appendChild(badge);
    }
  };

  const inspectPacketSource = async (packetId: string) => {
    try {
      const res = await fetch(`/api/runtime/packets/${encodeURIComponent(packetId)}/source`, {
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders(),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sourceFile?: string;
        sha256?: string;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.code) {
        authStatusLine.textContent = data.error || `Unable to load ${packetId} source packet.`;
        return;
      }
      sourceViewerLabel.textContent = `${packetId.toUpperCase()} · ${data.sourceFile} · sha256=${(data.sha256 || '').slice(0, 16)}…`;
      sourceViewerPre.textContent = data.code.slice(0, 6000) + (data.code.length > 6000 ? '\n// ... (truncated preview; full file verified on server)' : '');
      sourceViewerWrap.classList.remove('hidden');
    } catch (err) {
      authStatusLine.textContent = err instanceof Error ? err.message : 'Unable to fetch source packet.';
    }
  };

  const renderToolchainPackets = (packets: ToolchainPacketItem[]) => {
    const readyCount = packets.filter((p) => p.available).length;
    toolchainTitle.textContent = `EMBEDDED SOURCE BINARY PACKETS (${readyCount}/${packets.length} READY)`;
    toolchainList.replaceChildren();
    for (const pkt of packets) {
      const row = el(
        'div',
        'flex flex-wrap items-center justify-between gap-1 rounded bg-slate-950/85 border border-slate-800 px-1.5 py-1 text-[9px]',
      );
      const left = el('div', 'flex flex-wrap items-center gap-1');
      left.appendChild(
        el(
          'span',
          pkt.available
            ? 'px-1 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/40 font-bold'
            : 'px-1 rounded bg-amber-950 text-amber-300 border border-amber-500/40 font-bold',
          pkt.available ? 'READY' : 'OFF',
        ),
      );
      left.appendChild(el('span', 'text-emerald-200 font-bold', pkt.id));
      left.appendChild(el('span', 'text-slate-300', pkt.version));
      left.appendChild(el('span', 'text-slate-500', `sha256:${pkt.sourceSha256.slice(0, 8)}`));

      const right = el('div', 'flex items-center gap-1');
      const runBtn = el(
        'button',
        'px-1.5 py-0.5 rounded bg-emerald-900/50 hover:bg-emerald-800/60 text-emerald-200 border border-emerald-500/35 text-[8.5px] cursor-pointer',
        'RUN',
      );
      runBtn.type = 'button';
      runBtn.addEventListener('click', () => {
        const defaultCmd = pkt.id === 'agy' ? 'agy verify' : pkt.id === 'gauth' ? 'gauth status' : `${pkt.id} --version`;
        void sendStdinLine(defaultCmd);
      });

      const codeBtn = el(
        'button',
        'px-1.5 py-0.5 rounded bg-sky-950/70 hover:bg-sky-900/70 text-sky-200 border border-sky-500/35 text-[8.5px] cursor-pointer',
        'CODE',
      );
      codeBtn.type = 'button';
      codeBtn.dataset.packetSource = pkt.id;
      codeBtn.addEventListener('click', () => {
        void inspectPacketSource(pkt.id);
      });

      right.append(runBtn, codeBtn);
      row.append(left, right);
      toolchainList.appendChild(row);
    }
  };

  const refreshToolchainPackets = async () => {
    if (!gaiaAuthSession.getState().authenticated && !githubConnected) return;
    try {
      const res = await fetch('/api/runtime/toolchain', {
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders(),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; packets?: ToolchainPacketItem[] };
      if (data.ok && Array.isArray(data.packets)) {
        renderToolchainPackets(data.packets);
      }
    } catch {
      // ignore transient errors
    }
  };

  const switchActiveAccountInstance = async (accountId: string) => {
    try {
      const res = await fetch('/api/accounts/active', {
        method: 'POST',
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ accountId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        activeAccount?: PersistentAccountItem;
        accounts?: PersistentAccountItem[];
        error?: string;
      };
      if (res.ok && data.ok && Array.isArray(data.accounts)) {
        renderAccounts(data.accounts);
        if (data.activeAccount) {
          authStatusLine.textContent = `Switched active instance to ${data.activeAccount.name} (${data.activeAccount.provider})`;
          appendMirrorLine(`[INSTANCE SWITCH] Active: ${data.activeAccount.name} <${data.activeAccount.email || data.activeAccount.accountId}>`);
        }
      } else if (data.error) {
        authStatusLine.textContent = data.error;
      }
    } catch (err) {
      authStatusLine.textContent = err instanceof Error ? err.message : 'Unable to switch account instance.';
    }
  };

  const renderAccounts = (accounts: PersistentAccountItem[]) => {
    accountsTitle.textContent = `PERSISTENT MULTI-ACCOUNT INSTANCES (${accounts.length})`;
    accountsList.replaceChildren();
    if (accounts.length === 0) {
      accountsList.appendChild(
        el('div', 'text-[9px] text-slate-400', 'No persistent accounts saved yet.'),
      );
      return;
    }
    for (const acct of accounts) {
      const row = el(
        'div',
        `flex flex-wrap items-center justify-between gap-1 rounded px-1.5 py-1 text-[9px] border ${
          acct.active
            ? 'bg-cyan-950/40 border-cyan-400/50'
            : 'bg-slate-950/80 border-slate-800'
        }`,
      );
      const left = el('div', 'flex flex-wrap items-center gap-1');
      left.appendChild(
        el(
          'span',
          'px-1 py-0.2 rounded bg-cyan-950 text-cyan-200 border border-cyan-500/40 font-semibold',
          acct.provider,
        ),
      );
      left.appendChild(el('span', 'text-slate-100 font-semibold', acct.name));
      const identitySub = acct.githubLogin ? `@${acct.githubLogin}` : acct.email || acct.accountId;
      left.appendChild(el('span', 'text-slate-400', identitySub));

      const right = el('div', 'flex items-center gap-1.5 text-slate-400');
      right.appendChild(
        el(
          'span',
          acct.verifiedViaHttps ? 'text-emerald-300 font-semibold' : 'text-amber-300',
          acct.verifiedViaHttps ? 'HTTPS ✓' : 'LOCAL AUTH',
        ),
      );
      if (acct.hasLiveOAuthToken) {
        right.appendChild(el('span', 'text-sky-300 font-semibold', 'TOKEN:RAM'));
      }
      right.appendChild(el('span', '', `×${acct.authCount}`));
      if (acct.active) {
        right.appendChild(
          el('span', 'px-1 rounded bg-emerald-900/70 text-emerald-200 border border-emerald-500/40 font-bold', 'ACTIVE'),
        );
      } else {
        const switchBtn = el(
          'button',
          'px-1.5 py-0.2 rounded bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-cyan-500/35 text-[8.5px] cursor-pointer',
          'USE',
        );
        switchBtn.type = 'button';
        switchBtn.addEventListener('click', () => {
          void switchActiveAccountInstance(acct.accountId);
        });
        right.appendChild(switchBtn);
      }

      row.append(left, right);
      accountsList.appendChild(row);
    }
  };

  const refreshPersistentAccounts = async () => {
    const authState = gaiaAuthSession.getState();
    if (!authState.authenticated && !githubConnected) return;
    try {
      const res = await fetch('/api/accounts/persistent', {
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders(),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; accounts?: PersistentAccountItem[] };
      if (data.ok && Array.isArray(data.accounts)) {
        renderAccounts(data.accounts);
      }
    } catch {
      // ignore transient network errors
    }
  };

  const refreshGithubStatus = async (autoExchangeSession = false) => {
    try {
      const res = await fetch('/api/auth/github/status', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as GithubStatusResponse;
      githubConnected = Boolean(data.connected && data.profile);
      githubOAuthConfigured = Boolean(data.configured);
      if (data.redirectUri) {
        githubRedirectUri = data.redirectUri;
      }
      if (data.webhookUrl) {
        githubWebhookUrl = data.webhookUrl;
      }
      ghCallbackNote.textContent = `OAuth callback: ${githubRedirectUri} · Webhook: ${githubWebhookUrl}`;

      if (githubConnected && data.profile) {
        btnGithubConnect.textContent = `GitHub: @${data.profile.login}`;
        btnGithubDisconnect.classList.remove('hidden');
        ghCliDrawer.classList.add('hidden');
        authStatusLine.textContent = `GitHub HTTPS verified as @${data.profile.login} (${data.profile.name}) · gh CLI authorized`;
        if (autoExchangeSession && !gaiaAuthSession.getState().authenticated) {
          try {
            await gaiaAuthSession.authenticateWithGithubSession();
          } catch {
            // session cookie still valid for WS
          }
        }
      } else {
        btnGithubConnect.textContent = githubOAuthConfigured
          ? 'GitHub Login (OAuth + gh)'
          : 'GitHub Login (gh auth)';
        btnGithubDisconnect.classList.add('hidden');
      }
    } catch {
      // ignore
    }
  };

  const disconnectWs = () => {
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
      ws = null;
    }
    wsConnected = false;
    wsBadge.textContent = 'WS: AUTH REQUIRED';
    wsBadge.className =
      'px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-600/60 text-[9px] font-semibold';
    renderUsers([]);
  };

  const connectWs = () => {
    const token = gaiaAuthSession.getToken();
    if (!token && !githubConnected) {
      disconnectWs();
      return;
    }
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/xterm`;
    wsBadge.textContent = 'WS: CONNECTING...';
    wsBadge.className =
      'px-1.5 py-0.5 rounded bg-amber-950/70 text-amber-200 border border-amber-500/40 text-[9px] font-semibold';

    const socket = new WebSocket(wsUrl);
    ws = socket;

    socket.addEventListener('open', () => {
      const tok = gaiaAuthSession.getToken();
      if (tok) {
        socket.send(
          JSON.stringify({
            type: 'auth',
            token: tok,
            roomId: currentRoom,
          }),
        );
      }
    });

    socket.addEventListener('message', (event) => {
      let msg: XtermWsMessage;
      try {
        msg = JSON.parse(String(event.data)) as XtermWsMessage;
      } catch {
        return;
      }

      if (msg.type === 'ready') {
        wsConnected = true;
        if (msg.roomId) {
          currentRoom = msg.roomId;
          roomSelect.value = currentRoom;
        }
        wsBadge.textContent = `WS: CONNECTED (${currentRoom})`;
        wsBadge.className =
          'px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-500/45 text-[9px] font-semibold';
        if (Array.isArray(msg.participants)) renderUsers(msg.participants);
        if (Array.isArray(msg.accounts)) renderAccounts(msg.accounts);
        void refreshToolchainPackets();
        term.writeln(
          `\r\n\x1b[32m[CONNECTED]\x1b[0m room=${currentRoom} peers=${msg.participants?.length ?? 1}`,
        );
        appendMirrorLine(`[CONNECTED] room=${currentRoom} peers=${msg.participants?.length ?? 1}`);
        writePrompt();
        safeFit();
        return;
      }

      if (msg.type === 'room_switched') {
        if (msg.roomId) {
          currentRoom = msg.roomId;
          roomSelect.value = currentRoom;
          wsBadge.textContent = `WS: CONNECTED (${currentRoom})`;
        }
        if (Array.isArray(msg.participants)) renderUsers(msg.participants);
        term.writeln(`\r\n\x1b[36m[ROOM]\x1b[0m switched to ${currentRoom}`);
        appendMirrorLine(`[ROOM] switched to ${currentRoom}`);
        writePrompt();
        return;
      }

      if (msg.type === 'presence') {
        if (Array.isArray(msg.participants)) renderUsers(msg.participants);
        const actorName = msg.user?.subject || 'peer';
        const symbol = msg.event === 'user:left' ? '-' : '+';
        const note = `[ROOM ${msg.roomId || currentRoom}] ${symbol} ${actorName}`;
        term.writeln(`\r\n\x1b[36m${note}\x1b[0m`);
        appendMirrorLine(note);
        writePrompt();
        return;
      }

      if (msg.type === 'io') {
        const actorName = msg.from || 'operator';
        const routeTag = msg.router || 'SYSTEM';
        term.writeln(`\r\n\x1b[90m[${actorName} · ${routeTag}]\x1b[0m $ ${msg.stdin || ''}`);
        appendMirrorLine(`[${actorName} · ${routeTag}] $ ${msg.stdin || ''}`);
        for (const out of msg.stdout || []) {
          term.writeln(out);
          appendMirrorLine(out);
        }
        for (const errLine of msg.stderr || []) {
          term.writeln(`\x1b[31m${errLine}\x1b[0m`);
          appendMirrorLine(`ERR: ${errLine}`);
        }
        if (msg.router === 'AUTH') {
          void refreshPersistentAccounts();
        }
        writePrompt();
        return;
      }

      if (msg.type === 'auth_error' || msg.type === 'error') {
        const errText = msg.error || 'WebSocket error';
        term.writeln(`\r\n\x1b[31m[ERR]\x1b[0m ${errText}`);
        appendMirrorLine(`[ERR] ${errText}`);
        wsBadge.textContent = 'WS: ERROR';
        wsBadge.className =
          'px-1.5 py-0.5 rounded bg-rose-950/80 text-rose-200 border border-rose-500/45 text-[9px] font-semibold';
      }
    });

    socket.addEventListener('close', () => {
      if (ws === socket) {
        ws = null;
        wsConnected = false;
        wsBadge.textContent = gaiaAuthSession.getState().authenticated
          ? 'WS: DISCONNECTED'
          : 'WS: AUTH REQUIRED';
        wsBadge.className =
          'px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-600/60 text-[9px] font-semibold';
      }
    });
  };

  const sendStdinLine = async (rawLine: string) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;
    if (trimmed === 'clear') {
      term.clear();
      recentIoLines.length = 0;
      ioMirror.textContent = '';
      writePrompt();
      return;
    }

    if (ws && ws.readyState === WebSocket.OPEN && wsConnected) {
      ws.send(JSON.stringify({ type: 'stdin', data: trimmed }));
      return;
    }

    if (!gaiaAuthSession.getState().authenticated && !githubConnected) {
      const msg = 'Authenticate via AUTH: LOCKED, GitHub Login (gh auth), or + Add Google Account first.';
      term.writeln(`\r\n\x1b[33m${msg}\x1b[0m`);
      appendMirrorLine(msg);
      writePrompt();
      return;
    }

    try {
      const res = await fetch('/api/xterm/exec', {
        method: 'POST',
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ stdin: trimmed }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        result?: { router?: string; stdout?: string[]; stderr?: string[] };
        error?: string;
      };
      if (!res.ok) {
        const errText = data.error || `HTTP ${res.status}`;
        term.writeln(`\r\n\x1b[31m${errText}\x1b[0m`);
        appendMirrorLine(`ERR: ${errText}`);
      } else {
        const r = data.result;
        appendMirrorLine(`[HTTP · ${r?.router || 'EXEC'}] $ ${trimmed}`);
        for (const out of r?.stdout || []) {
          term.writeln(out);
          appendMirrorLine(out);
        }
        for (const errLine of r?.stderr || []) {
          term.writeln(`\x1b[31m${errLine}\x1b[0m`);
          appendMirrorLine(`ERR: ${errLine}`);
        }
      }
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Request failed';
      term.writeln(`\r\n\x1b[31m${errText}\x1b[0m`);
      appendMirrorLine(`ERR: ${errText}`);
    }
    writePrompt();
  };

  term.onData((chunk) => {
    for (const ch of chunk) {
      if (ch === '\r' || ch === '\n') {
        const line = inputBuffer;
        inputBuffer = '';
        term.write('\r\n');
        void sendStdinLine(line);
      } else if (ch === '\x7f' || ch === '\b') {
        if (inputBuffer.length > 0) {
          inputBuffer = inputBuffer.slice(0, -1);
          term.write('\b \b');
        }
      } else if (ch === '\x03') {
        inputBuffer = '';
        term.write('^C');
        writePrompt();
      } else if (ch === '\x0c') {
        term.clear();
        writePrompt();
      } else if (ch >= ' ') {
        inputBuffer += ch;
        term.write(ch);
      }
    }
  });

  cmdForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const line = cmdInput.value.trim();
    if (!line) return;
    cmdInput.value = '';
    void sendStdinLine(line);
  });

  roomSelect.addEventListener('change', () => {
    currentRoom = roomSelect.value;
    if (ws && ws.readyState === WebSocket.OPEN && wsConnected) {
      ws.send(JSON.stringify({ type: 'join', roomId: currentRoom }));
    }
  });

  // GitHub Login (`gh auth login`) button: uses OAuth Popup when configured, otherwise opens direct GitHub login drawer
  btnGithubConnect.addEventListener('click', async () => {
    authStatusLine.textContent = 'Checking GitHub OAuth / gh auth login configuration...';
    try {
      const res = await fetch('/api/auth/github/url', { credentials: 'include' });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        redirectUri?: string;
        error?: string;
      };
      if (data.redirectUri) {
        githubRedirectUri = data.redirectUri;
        ghCallbackNote.textContent = `OAuth App callback URI (optional): ${githubRedirectUri}`;
      }
      if (!res.ok || !data.url) {
        ghCliDrawer.classList.remove('hidden');
        authStatusLine.textContent =
          'Opened direct gh auth login drawer — sign in on GitHub to create a token and verify live over HTTPS (or configure GITHUB_CLIENT_ID/SECRET for 1-click OAuth).';
        return;
      }

      const popup = window.open(data.url, 'gaia_github_oauth', 'width=600,height=700');
      if (!popup) {
        ghCliDrawer.classList.remove('hidden');
        authStatusLine.textContent =
          'Popup blocked by browser. Allow popups or use the direct gh auth login token drawer below.';
        return;
      }
      authStatusLine.textContent = 'Waiting for GitHub OAuth sign-in in popup window...';
      if (oauthPopupTimer) window.clearInterval(oauthPopupTimer);
      oauthPopupTimer = window.setInterval(() => {
        if (popup.closed) {
          if (oauthPopupTimer) {
            window.clearInterval(oauthPopupTimer);
            oauthPopupTimer = null;
          }
          if (!githubConnected) {
            authStatusLine.textContent = 'GitHub OAuth popup closed before completion.';
          }
        }
      }, 500);
    } catch (err) {
      ghCliDrawer.classList.remove('hidden');
      authStatusLine.textContent = err instanceof Error ? err.message : 'Unable to start GitHub OAuth.';
    }
  });

  // Direct `gh auth login` token submission -> HTTPS verified on server -> HttpOnly cookie + persistent account
  ghTokenForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tok = ghTokenInput.value.trim();
    if (!tok) return;
    ghTokenInput.value = '';
    authStatusLine.textContent = 'Verifying GitHub token live over HTTPS (https://api.github.com/user)...';
    try {
      const state = await gaiaAuthSession.authenticateWithGithubCliToken(tok);
      githubConnected = true;
      ghCliDrawer.classList.add('hidden');
      authStatusLine.textContent = `gh auth login verified over HTTPS as ${state.subject}. Full system & gh CLI authorized!`;
      appendMirrorLine(`[gh auth login] Verified over HTTPS: ${state.subject}`);
      await refreshGithubStatus(false);
      await refreshPersistentAccounts();
      await refreshToolchainPackets();
      connectWs();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub token verification failed.';
      authStatusLine.textContent = msg;
      appendMirrorLine(`[gh auth login ERR] ${msg}`);
    }
  });

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.origin !== window.location.origin) return;
    const payload = event.data as { type?: string; provider?: string; error?: string } | null;
    if (!payload || payload.provider !== 'github') return;
    if (payload.type === 'OAUTH_AUTH_ERROR') {
      if (oauthPopupTimer) {
        window.clearInterval(oauthPopupTimer);
        oauthPopupTimer = null;
      }
      authStatusLine.textContent = `GitHub OAuth failed: ${payload.error || 'Authorization error'}`;
      return;
    }
    if (payload.type !== 'OAUTH_AUTH_SUCCESS') return;
    if (oauthPopupTimer) {
      window.clearInterval(oauthPopupTimer);
      oauthPopupTimer = null;
    }
    authStatusLine.textContent = 'GitHub OAuth verified via HTTPS. Authorizing full system & gh CLI...';
    void (async () => {
      await refreshGithubStatus(false);
      try {
        await gaiaAuthSession.authenticateWithGithubSession();
        authStatusLine.textContent =
          'GitHub HTTPS verified. Full system & gh CLI authorized and saved to persistent accounts.';
      } catch (err) {
        authStatusLine.textContent =
          err instanceof Error ? err.message : 'GitHub session exchange failed.';
      }
      await refreshPersistentAccounts();
      await refreshToolchainPackets();
      connectWs();
    })();
  });

  btnGithubDisconnect.addEventListener('click', async () => {
    try {
      await fetch('/api/auth/github/logout', {
        method: 'POST',
        credentials: 'include',
      });
      githubConnected = false;
      authStatusLine.textContent = 'GitHub OAuth / gh CLI session disconnected.';
      await refreshGithubStatus(false);
    } catch (err) {
      authStatusLine.textContent =
        err instanceof Error ? err.message : 'Failed to disconnect GitHub.';
    }
  });

  // Multi-Account Google Sign-In (`prompt: 'select_account'`) + Live HTTPS Verification + Persistent Instance Save
  btnGoogleSignin.addEventListener('click', async () => {
    authStatusLine.textContent = 'Opening Google multi-account selector popup...';
    try {
      const provider = new GoogleAuthProvider();
      provider.addScope('openid');
      provider.addScope('email');
      provider.addScope('profile');
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider, popupRedirectResolver);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const accessToken = cred?.accessToken || '';
      if (!accessToken) {
        authStatusLine.textContent =
          'Google Sign-In completed without an OAuth accessToken for HTTPS verification.';
        return;
      }
      authStatusLine.textContent =
        'Verifying Google account over HTTPS & saving persistent multi-account instance...';
      const verified = await gaiaAuthSession.verifyAndSaveGoogleAccount(accessToken);
      authStatusLine.textContent = `Google HTTPS verified (${verified.state.email || verified.state.subject}). Saved to persistent multi-account instances & bound to gauth CLI.`;
      appendMirrorLine(
        `[GOOGLE HTTPS] Verified & persisted instance: ${verified.state.email || verified.state.subject}`,
      );
      await refreshPersistentAccounts();
      await refreshToolchainPackets();
      connectWs();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      authStatusLine.textContent = `Google Sign-In not completed: ${msg}`;
      appendMirrorLine(`[GOOGLE AUTH] ${msg}`);
    }
  });

  btnVerifyHttps.addEventListener('click', async () => {
    if (!gaiaAuthSession.getState().authenticated && !githubConnected) {
      authStatusLine.textContent = 'Authenticate first to run authenticated HTTPS verification.';
      return;
    }
    authStatusLine.textContent = 'Verifying live HTTPS connectivity to api.github.com...';
    try {
      const res = await fetch('/api/auth/github/verify-https', {
        method: 'POST',
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        verification?: {
          ok?: boolean;
          endpoint?: string;
          httpStatus?: number;
          error?: string;
        };
        error?: string;
      };
      if (data.verification) {
        const hv = data.verification;
        authStatusLine.textContent = `HTTPS ${hv.endpoint || 'https://api.github.com'} -> HTTP ${hv.httpStatus ?? 0} (${data.ok ? 'VERIFIED' : hv.error || 'FAILED'})`;
        appendMirrorLine(`[HTTPS VERIFY] ${authStatusLine.textContent}`);
      } else {
        authStatusLine.textContent = data.error || `HTTPS verification HTTP ${res.status}`;
      }
    } catch (err) {
      authStatusLine.textContent =
        err instanceof Error ? err.message : 'HTTPS verification failed.';
    }
  });

  btnRefreshAccounts.addEventListener('click', () => {
    void refreshPersistentAccounts();
  });

  btnRefreshToolchain.addEventListener('click', () => {
    void refreshToolchainPackets();
  });

  window.addEventListener('gaia-auth-session-changed', () => {
    const st = gaiaAuthSession.getState();
    if (st.authenticated) {
      authStatusLine.textContent = `Authorized: ${st.subject || 'Operator'} (${st.authMethod || 'SESSION'})${st.email ? ` · ${st.email}` : ''}`;
      void refreshPersistentAccounts();
      void refreshToolchainPackets();
      connectWs();
    } else if (!githubConnected) {
      disconnectWs();
    }
  });

  void (async () => {
    await refreshGithubStatus(true);
    const st = gaiaAuthSession.getState();
    if (st.authenticated || githubConnected) {
      await refreshPersistentAccounts();
      await refreshToolchainPackets();
      connectWs();
    }
  })();
}
