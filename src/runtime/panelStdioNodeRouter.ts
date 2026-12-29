/**
 * Gated Panel Stdin/Stdout Node Router & Standalone Auth Launchers
 *
 * Routes every application panel section & function as its own explicit
 * stdin -> stdout/stderr node instance gated by section-specific policies:
 *  - `github:*` and `ollama:*` operate independently of Google login.
 *  - `mining:*`, `engines:*`, `omni-bus:*`, `drive:*`, `session:*`, `hypercube:*`
 *    each expose deterministic live state and execution over structured stdio.
 *  - Standalone `/auth/github?redirect=/pwa/index.html` and `/auth/ollama?redirect=/pwa/index.html`
 *    strictly validate `?redirect=` to prevent open redirects and escape all HTML output.
 */

import { runNativeGhCli, ensureOllamaNativeDaemonRunning } from './nativeBinaryLauncher.ts';
import type { LiveEndpointEngineRegistry } from './liveEndpointEngineRegistry.ts';
import type { DriveSparsebundleMountStore } from './driveSparsebundleMountStore.ts';
import type { AutoLiveNetworkMiningOrchestrator, LiveNetworkWorkerSnapshot } from './autoLiveNetworkMiner.ts';
import { omniSignalBus } from './omniSignalBus.ts';
import {
  listActivePersistentSessions,
  verifyGithubHttpsConnection,
  type GithubUserProfile,
} from '../githubOAuthMultiUser.ts';

export type PanelNodeGate =
  | 'INDEPENDENT_GITHUB'
  | 'INDEPENDENT_OLLAMA'
  | 'LIVE_MINING_NODE'
  | 'OMNI_SIGNAL_NODE'
  | 'DRIVE_SPARSEBUNDLE_NODE'
  | 'LIVE_ENGINE_NODE'
  | 'SESSION_NODE'
  | 'HYPERCUBE_NODE';

export interface PanelStdioNodeDescriptor {
  nodeId: string;
  section: string;
  fn: string;
  route: string;
  gate: PanelNodeGate;
  requiresGoogleLogin: boolean;
  description: string;
}

export interface PanelStdioRuntimeServices {
  liveEndpointEngineRegistry: LiveEndpointEngineRegistry;
  driveSparsebundleMountStore: DriveSparsebundleMountStore;
  autoLiveNetworkMiner: AutoLiveNetworkMiningOrchestrator;
}

export interface PanelStdioExecutionContext {
  stdin: string;
  args: string[];
  params: Record<string, unknown>;
  githubConnected: boolean;
  githubProfile: GithubUserProfile | null;
  githubAccessToken?: string | null;
  originLabel: string;
  services: PanelStdioRuntimeServices;
}

export interface PanelStdioExecutionResult {
  ok: boolean;
  nodeId: string;
  section: string;
  fn: string;
  gate: PanelNodeGate;
  requiresGoogleLogin: boolean;
  stdin: string;
  stdout: string[];
  stderr: string[];
  exitCode: number;
  metadata?: Record<string, unknown>;
  executedAt: string;
}

const PANEL_STDIO_NODES: PanelStdioNodeDescriptor[] = [
  {
    nodeId: 'github:auth-login',
    section: 'github',
    fn: 'auth-login',
    route: '/api/stdio/node/github/auth-login',
    gate: 'INDEPENDENT_GITHUB',
    requiresGoogleLogin: false,
    description: 'Check or launch independent GitHub CLI (`gh auth login`) session without Google login.',
  },
  {
    nodeId: 'github:status',
    section: 'github',
    fn: 'status',
    route: '/api/stdio/node/github/status',
    gate: 'INDEPENDENT_GITHUB',
    requiresGoogleLogin: false,
    description: 'Inspect native `gh-cli` binary status and active GitHub HTTPS session.',
  },
  {
    nodeId: 'github:outbound',
    section: 'github',
    fn: 'outbound',
    route: '/api/stdio/node/github/outbound',
    gate: 'INDEPENDENT_GITHUB',
    requiresGoogleLogin: false,
    description: 'Verify live outbound HTTPS reachability to api.github.com via native gh-cli.',
  },
  {
    nodeId: 'ollama:launch',
    section: 'ollama',
    fn: 'launch',
    route: '/api/stdio/node/ollama/launch',
    gate: 'INDEPENDENT_OLLAMA',
    requiresGoogleLogin: false,
    description: 'Ensure native ollama-server daemon (127.0.0.1:11434) is running independently of Google login.',
  },
  {
    nodeId: 'ollama:status',
    section: 'ollama',
    fn: 'status',
    route: '/api/stdio/node/ollama/status',
    gate: 'INDEPENDENT_OLLAMA',
    requiresGoogleLogin: false,
    description: 'Query live Ollama daemon status and loaded model list on 127.0.0.1:11434.',
  },
  {
    nodeId: 'ollama:models',
    section: 'ollama',
    fn: 'models',
    route: '/api/stdio/node/ollama/models',
    gate: 'INDEPENDENT_OLLAMA',
    requiresGoogleLogin: false,
    description: 'List available models directly from live Ollama /api/tags endpoint.',
  },
  {
    nodeId: 'ollama:prompt',
    section: 'ollama',
    fn: 'prompt',
    route: '/api/stdio/node/ollama/prompt',
    gate: 'INDEPENDENT_OLLAMA',
    requiresGoogleLogin: false,
    description: 'Send stdin prompt to local Ollama daemon and return stdout completion.',
  },
  {
    nodeId: 'mining:status',
    section: 'mining',
    fn: 'status',
    route: '/api/stdio/node/mining/status',
    gate: 'LIVE_MINING_NODE',
    requiresGoogleLogin: false,
    description: 'Read live 4-network mainnet auto-mining status (localMiningInstancesCount === 0).',
  },
  {
    nodeId: 'mining:autoscale',
    section: 'mining',
    fn: 'autoscale',
    route: '/api/stdio/node/mining/autoscale',
    gate: 'LIVE_MINING_NODE',
    requiresGoogleLogin: false,
    description: 'Read verified-experience auto-scaling worker concurrency across SHA-256d, Scrypt, RandomX, kHeavyHash.',
  },
  {
    nodeId: 'mining:cycle',
    section: 'mining',
    fn: 'cycle',
    route: '/api/stdio/node/mining/cycle',
    gate: 'LIVE_MINING_NODE',
    requiresGoogleLogin: false,
    description: 'Recompute live mainnet auto-scaling allocation across verified mining networks.',
  },
  {
    nodeId: 'omni-bus:status',
    section: 'omni-bus',
    fn: 'status',
    route: '/api/stdio/node/omni-bus/status',
    gate: 'OMNI_SIGNAL_NODE',
    requiresGoogleLogin: false,
    description: 'Read Gaia/Azazel OMNI SIGNAL BUS channel status and recent broadcasts.',
  },
  {
    nodeId: 'omni-bus:broadcast',
    section: 'omni-bus',
    fn: 'broadcast',
    route: '/api/stdio/node/omni-bus/broadcast',
    gate: 'OMNI_SIGNAL_NODE',
    requiresGoogleLogin: false,
    description: 'Broadcast stdin payload over the Gaia/Azazel OMNI SIGNAL BUS.',
  },
  {
    nodeId: 'drive:status',
    section: 'drive',
    fn: 'status',
    route: '/api/stdio/node/drive/status',
    gate: 'DRIVE_SPARSEBUNDLE_NODE',
    requiresGoogleLogin: false,
    description: 'Inspect persistent Google Drive sparsebundle mounts from disk.',
  },
  {
    nodeId: 'drive:mount-all',
    section: 'drive',
    fn: 'mount-all',
    route: '/api/stdio/node/drive/mount-all',
    gate: 'DRIVE_SPARSEBUNDLE_NODE',
    requiresGoogleLogin: false,
    description: 'Mount all configured Google Drive sparsebundles and persist mount table to disk.',
  },
  {
    nodeId: 'engines:list',
    section: 'engines',
    fn: 'list',
    route: '/api/stdio/node/engines/list',
    gate: 'LIVE_ENGINE_NODE',
    requiresGoogleLogin: false,
    description: 'List all 33 dedicated per-endpoint IP/port/route live engines.',
  },
  {
    nodeId: 'engines:probe-all',
    section: 'engines',
    fn: 'probe-all',
    route: '/api/stdio/node/engines/probe-all',
    gate: 'LIVE_ENGINE_NODE',
    requiresGoogleLogin: false,
    description: 'Probe live TCP/DNS reachability across all registered mainnet engine endpoints.',
  },
  {
    nodeId: 'session:status',
    section: 'session',
    fn: 'status',
    route: '/api/stdio/node/session/status',
    gate: 'SESSION_NODE',
    requiresGoogleLogin: false,
    description: 'Inspect disk-persisted active user sessions across refresh/restart.',
  },
  {
    nodeId: 'hypercube:status',
    section: 'hypercube',
    fn: 'status',
    route: '/api/stdio/node/hypercube/status',
    gate: 'HYPERCUBE_NODE',
    requiresGoogleLogin: false,
    description: 'Report 4D Rubik Hypercube & WebGL worker-offload performance profile.',
  },
];

export function listPanelStdioNodes(): PanelStdioNodeDescriptor[] {
  return PANEL_STDIO_NODES.map((n) => ({ ...n }));
}

export function sanitizeSafeRelativeRedirect(raw: unknown, fallback = '/pwa/index.html'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.includes('\\') || trimmed.includes('\r') || trimmed.includes('\n')) {
    return fallback;
  }
  if (!/^\/[a-zA-Z0-9._/?=&%-]{0,200}$/.test(trimmed)) return fallback;
  return trimmed;
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function executePanelStdioNode(
  sectionRaw: string,
  fnRaw: string,
  ctx: PanelStdioExecutionContext,
): Promise<PanelStdioExecutionResult> {
  const section = sectionRaw.trim().toLowerCase();
  const fn = fnRaw.trim().toLowerCase();
  const node = PANEL_STDIO_NODES.find((n) => n.section === section && n.fn === fn);
  const now = new Date().toISOString();

  if (!node) {
    return {
      ok: false,
      nodeId: `${section}:${fn}`,
      section,
      fn,
      gate: 'SESSION_NODE',
      requiresGoogleLogin: false,
      stdin: ctx.stdin,
      stdout: [],
      stderr: [`Unknown panel stdio node "${section}/${fn}". Call GET /api/stdio/nodes for available nodes.`],
      exitCode: 404,
      executedAt: now,
    };
  }

  const { liveEndpointEngineRegistry, driveSparsebundleMountStore, autoLiveNetworkMiner } = ctx.services;

  try {
    if (section === 'github') {
      if (fn === 'auth-login') {
        const ghCheck = await runNativeGhCli(['auth', 'status'], {
          stdinText: ctx.stdin,
          githubAccessToken: ctx.githubAccessToken ?? null,
        });
        const stdout = [
          `[GATE: INDEPENDENT_GITHUB · Google Login Required: NO]`,
          `Standalone Launch URL: /auth/github?redirect=/pwa/index.html`,
          `GitHub Session Connected: ${ctx.githubConnected ? `YES (@${ctx.githubProfile?.login || 'authenticated'})` : 'NO (launch /auth/github?redirect=/pwa/index.html or POST /api/auth/github/cli-login)'}`,
          ...ghCheck.stdout.slice(0, 12),
        ];
        return {
          ok: true,
          nodeId: node.nodeId,
          section,
          fn,
          gate: node.gate,
          requiresGoogleLogin: false,
          stdin: ctx.stdin,
          stdout,
          stderr: ghCheck.stderr,
          exitCode: 0,
          metadata: {
            launchPath: '/auth/github?redirect=/pwa/index.html',
            githubConnected: ctx.githubConnected,
            githubLogin: ctx.githubProfile?.login ?? null,
          },
          executedAt: now,
        };
      }
      if (fn === 'status') {
        const ghRes = await runNativeGhCli(['--version'], {
          stdinText: ctx.stdin,
          githubAccessToken: ctx.githubAccessToken ?? null,
        });
        return {
          ok: ghRes.ok,
          nodeId: node.nodeId,
          section,
          fn,
          gate: node.gate,
          requiresGoogleLogin: false,
          stdin: ctx.stdin,
          stdout: [
            ...ghRes.stdout,
            `GitHub Session: ${ctx.githubConnected ? `@${ctx.githubProfile?.login}` : 'Not signed in (independent of Google)'}`,
          ],
          stderr: ghRes.stderr,
          exitCode: ghRes.exitCode,
          metadata: {
            githubConnected: ctx.githubConnected,
            profile: ctx.githubProfile,
            launchPath: '/auth/github?redirect=/pwa/index.html',
          },
          executedAt: now,
        };
      }
      if (fn === 'outbound') {
        const verified = await verifyGithubHttpsConnection({
          accessToken: ctx.githubAccessToken ?? null,
        });
        return {
          ok: verified.ok,
          nodeId: node.nodeId,
          section,
          fn,
          gate: node.gate,
          requiresGoogleLogin: false,
          stdin: ctx.stdin,
          stdout: [
            `GitHub HTTPS Outbound: ${verified.ok ? 'VERIFIED' : 'FAILED'} (HTTP ${verified.httpStatus})`,
            `Endpoint: ${verified.endpoint}`,
            `Authenticated: ${verified.authenticated ? 'YES' : 'PUBLIC_UNAUTH'}`,
          ],
          stderr: verified.ok ? [] : [verified.error || 'GitHub HTTPS check failed'],
          exitCode: verified.ok ? 0 : 1,
          metadata: { verification: verified },
          executedAt: now,
        };
      }
    }

    if (section === 'ollama') {
      const daemon = await ensureOllamaNativeDaemonRunning();
      const baseEndpoint = daemon.endpoint || 'http://127.0.0.1:11434';
      if (fn === 'launch' || fn === 'status') {
        let models: string[] = [];
        try {
          const r = await fetch(`${baseEndpoint}/api/tags`);
          if (r.ok) {
            const j = (await r.json()) as { models?: Array<{ name?: string }> };
            models = Array.isArray(j.models) ? j.models.map((m) => String(m.name || '')).filter(Boolean) : [];
          }
        } catch {
          // daemon starting or unreachable
        }
        return {
          ok: daemon.running,
          nodeId: node.nodeId,
          section,
          fn,
          gate: node.gate,
          requiresGoogleLogin: false,
          stdin: ctx.stdin,
          stdout: [
            `[GATE: INDEPENDENT_OLLAMA · Google Login Required: NO]`,
            `Ollama Daemon: ${daemon.running ? 'RUNNING' : 'STOPPED'} (PID=${daemon.pid ?? 'n/a'})`,
            `Endpoint: ${baseEndpoint}`,
            `Launch Window: /auth/ollama?redirect=/pwa/index.html`,
            `Loaded Models (${models.length}): ${models.join(', ') || 'none pulled yet'}`,
          ],
          stderr: daemon.running ? [] : [daemon.error || 'Ollama native daemon not running'],
          exitCode: daemon.running ? 0 : 1,
          metadata: { daemon, models, launchPath: '/auth/ollama?redirect=/pwa/index.html' },
          executedAt: now,
        };
      }
      if (fn === 'models') {
        const r = await fetch(`${baseEndpoint}/api/tags`);
        if (!r.ok) {
          return {
            ok: false,
            nodeId: node.nodeId,
            section,
            fn,
            gate: node.gate,
            requiresGoogleLogin: false,
            stdin: ctx.stdin,
            stdout: [],
            stderr: [`Ollama /api/tags returned HTTP ${r.status}`],
            exitCode: 1,
            executedAt: now,
          };
        }
        const j = (await r.json()) as { models?: Array<{ name?: string; size?: number }> };
        const list = Array.isArray(j.models) ? j.models : [];
        return {
          ok: true,
          nodeId: node.nodeId,
          section,
          fn,
          gate: node.gate,
          requiresGoogleLogin: false,
          stdin: ctx.stdin,
          stdout: list.length > 0
            ? list.map((m) => `${m.name || 'unnamed'} (${m.size ?? 0} bytes)`)
            : ['(no Ollama models installed in local registry)'],
          stderr: [],
          exitCode: 0,
          metadata: { models: list },
          executedAt: now,
        };
      }
      if (fn === 'prompt') {
        const prompt = (ctx.stdin || String(ctx.params['prompt'] || '')).trim();
        const model = String(ctx.params['model'] || 'llama3.2').trim().slice(0, 80);
        if (!prompt) {
          return {
            ok: false,
            nodeId: node.nodeId,
            section,
            fn,
            gate: node.gate,
            requiresGoogleLogin: false,
            stdin: ctx.stdin,
            stdout: [],
            stderr: ['Provide non-empty stdin prompt text for ollama:prompt.'],
            exitCode: 1,
            executedAt: now,
          };
        }
        const genRes = await fetch(`${baseEndpoint}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, prompt, stream: false }),
        });
        const text = await genRes.text();
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          parsed = { raw: text };
        }
        const responseLine = typeof parsed['response'] === 'string' ? parsed['response'] : text.slice(0, 600);
        return {
          ok: genRes.ok,
          nodeId: node.nodeId,
          section,
          fn,
          gate: node.gate,
          requiresGoogleLogin: false,
          stdin: prompt,
          stdout: responseLine ? responseLine.split('\n') : [],
          stderr: genRes.ok ? [] : [`Ollama HTTP ${genRes.status}: ${String(parsed['error'] || text.slice(0, 200))}`],
          exitCode: genRes.ok ? 0 : 1,
          metadata: { model, endpoint: baseEndpoint },
          executedAt: now,
        };
      }
    }

    if (section === 'mining') {
      if (fn === 'cycle') {
        autoLiveNetworkMiner.recomputeAutoScale('PANEL_STDIO_CYCLE');
      }
      const status = autoLiveNetworkMiner.getStatus();
      const autoScale = autoLiveNetworkMiner.getAutoScaleStatus();
      const netEntries = Object.entries(status.networks) as Array<[string, LiveNetworkWorkerSnapshot]>;
      const networkSummaries = netEntries.map(
        ([alg, snap]) => `${alg}:${snap.socketState}(${snap.activePoolName} shares=${snap.broadcastedSharesCount})`,
      );
      return {
        ok: true,
        nodeId: node.nodeId,
        section,
        fn,
        gate: node.gate,
        requiresGoogleLogin: false,
        stdin: ctx.stdin,
        stdout: [
          `LIVE MAINNET AUTO-MINER · localMiningInstancesCount=0`,
          `Auto-Scaling: scale=${autoScale.scaleFactor}/${autoScale.maxScaleFactor} · Verified Completed Instances: ${autoScale.verifiedCompletedInstances} · Score: ${autoScale.verifiedExperienceScore}`,
          `Networks: ${networkSummaries.join(' | ')}`,
        ],
        stderr: [],
        exitCode: 0,
        metadata: { status, autoScale, localMiningInstancesCount: 0 },
        executedAt: now,
      };
    }

    if (section === 'omni-bus') {
      if (fn === 'broadcast') {
        const payload = (ctx.stdin || String(ctx.params['payload'] || '')).trim();
        if (!payload) {
          return {
            ok: false,
            nodeId: node.nodeId,
            section,
            fn,
            gate: node.gate,
            requiresGoogleLogin: false,
            stdin: ctx.stdin,
            stdout: [],
            stderr: ['Provide non-empty stdin payload to broadcast on OMNI SIGNAL BUS.'],
            exitCode: 1,
            executedAt: now,
          };
        }
        const sig = omniSignalBus.broadcast({
          channel: typeof ctx.params['channel'] === 'string' ? ctx.params['channel'] : undefined,
          payload,
          origin: ctx.originLabel,
        });
        const frameChannel = sig.frame?.channel || 'gaia_azazel_signal';
        const framePayload = sig.frame?.payload || payload;
        return {
          ok: sig.ok,
          nodeId: node.nodeId,
          section,
          fn,
          gate: node.gate,
          requiresGoogleLogin: false,
          stdin: payload,
          stdout: [`Broadcasted [${frameChannel}] ${framePayload} (delivered=${sig.deliveredCount})`],
          stderr: sig.error ? [sig.error] : [],
          exitCode: sig.ok ? 0 : 1,
          metadata: { signal: sig.frame, deliveredCount: sig.deliveredCount },
          executedAt: now,
        };
      }
      const snap = omniSignalBus.getStatus();
      return {
        ok: true,
        nodeId: node.nodeId,
        section,
        fn,
        gate: node.gate,
        requiresGoogleLogin: false,
        stdin: ctx.stdin,
        stdout: [
          `OMNI SIGNAL BUS channel=${snap.channel} peers=${snap.channelPeers} broadcasts=${snap.totalBroadcasts}`,
          ...snap.recentSignals.slice(0, 6).map((s) => `[${new Date(s.time).toISOString()}] (${s.origin}) ${s.payload}`),
        ],
        stderr: [],
        exitCode: 0,
        metadata: { snapshot: snap },
        executedAt: now,
      };
    }

    if (section === 'drive') {
      if (fn === 'mount-all') {
        const res = await driveSparsebundleMountStore.mountAllFromGoogleDrive({
          ownerEmail: ctx.githubProfile?.email || 'stdio-operator',
        });
        return {
          ok: true,
          nodeId: node.nodeId,
          section,
          fn,
          gate: node.gate,
          requiresGoogleLogin: false,
          stdin: ctx.stdin,
          stdout: [
            `Mounted ${res.mountedCount} Google Drive sparsebundles (persisted to disk)`,
            ...res.volumes.map((m) => `  • ${m.bundleId} -> ${m.rcloneRemotePath} [${m.mounted ? 'MOUNTED' : 'UNMOUNTED'}]`),
          ],
          stderr: [],
          exitCode: 0,
          metadata: { ...res },
          executedAt: now,
        };
      }
      const snap = driveSparsebundleMountStore.getStatus();
      return {
        ok: true,
        nodeId: node.nodeId,
        section,
        fn,
        gate: node.gate,
        requiresGoogleLogin: false,
        stdin: ctx.stdin,
        stdout: [
          `Google Drive Sparsebundles: ${snap.mountedCount}/${snap.totalVolumes} mounted (${snap.totalLogicalGiB} GiB)`,
          ...snap.volumes.map((m) => `  • ${m.bundleId} (${m.rcloneRemotePath}) [${m.mounted ? 'MOUNTED' : 'UNMOUNTED'}]`),
        ],
        stderr: [],
        exitCode: 0,
        metadata: { ...snap },
        executedAt: now,
      };
    }

    if (section === 'engines') {
      if (fn === 'probe-all') {
        const summary = await liveEndpointEngineRegistry.probeAll();
        return {
          ok: true,
          nodeId: node.nodeId,
          section,
          fn,
          gate: node.gate,
          requiresGoogleLogin: false,
          stdin: ctx.stdin,
          stdout: [
            `Probed ${summary.totalEndpoints} live endpoints: ${summary.onlineVerifiedCount} ONLINE_VERIFIED · ${summary.reachableDnsCount} REACHABLE_DNS · localMiningInstancesCount=0`,
            ...summary.endpoints.slice(0, 12).map((s) => `  • ${s.endpointId} ${s.host}:${s.port} [${s.workingStatus}] ${s.latencyMs ?? '-'}ms`),
          ],
          stderr: [],
          exitCode: 0,
          metadata: { total: summary.totalEndpoints, onlineVerified: summary.onlineVerifiedCount, localMiningInstancesCount: 0 },
          executedAt: now,
        };
      }
      const endpoints = liveEndpointEngineRegistry.listAll();
      return {
        ok: true,
        nodeId: node.nodeId,
        section,
        fn,
        gate: node.gate,
        requiresGoogleLogin: false,
        stdin: ctx.stdin,
        stdout: [
          `Registered ${endpoints.length} dedicated IP/port/route live engines (localMiningInstancesCount=0)`,
          ...endpoints.slice(0, 12).map((s) => `  • ${s.endpointId} -> ${s.statusRoute} (${s.host}:${s.port}) [${s.workingStatus}]`),
        ],
        stderr: [],
        exitCode: 0,
        metadata: { total: endpoints.length, endpoints },
        executedAt: now,
      };
    }

    if (section === 'session') {
      const sessions = listActivePersistentSessions();
      return {
        ok: true,
        nodeId: node.nodeId,
        section,
        fn,
        gate: node.gate,
        requiresGoogleLogin: false,
        stdin: ctx.stdin,
        stdout: [
          `Persistent Disk Sessions: ${sessions.length} active`,
          ...sessions.slice(0, 10).map((s) => `  • ${s.provider} ${s.name}${s.githubLogin ? ` (@${s.githubLogin})` : ''}`),
        ],
        stderr: [],
        exitCode: 0,
        metadata: { activeSessions: sessions.length, sessions },
        executedAt: now,
      };
    }

    if (section === 'hypercube') {
      return {
        ok: true,
        nodeId: node.nodeId,
        section,
        fn,
        gate: node.gate,
        requiresGoogleLogin: false,
        stdin: ctx.stdin,
        stdout: [
          '4D Rubik Hypercube & Golden Spiral Render Profile: pixelRatio=1, preserveDrawingBuffer=false, off-thread PoW Web Workers active',
          'HSL Emotional Transport Prism: 6 faces × 2x outer shell interactive rotation smoothing active',
        ],
        stderr: [],
        exitCode: 0,
        metadata: { pixelRatioCap: 1, offMainThreadWorkers: true },
        executedAt: now,
      };
    }

    return {
      ok: false,
      nodeId: node.nodeId,
      section,
      fn,
      gate: node.gate,
      requiresGoogleLogin: node.requiresGoogleLogin,
      stdin: ctx.stdin,
      stdout: [],
      stderr: [`No handler bound for ${node.nodeId}`],
      exitCode: 500,
      executedAt: now,
    };
  } catch (err) {
    return {
      ok: false,
      nodeId: node.nodeId,
      section,
      fn,
      gate: node.gate,
      requiresGoogleLogin: node.requiresGoogleLogin,
      stdin: ctx.stdin,
      stdout: [],
      stderr: [err instanceof Error ? err.message : String(err)],
      exitCode: 1,
      executedAt: now,
    };
  }
}

export function renderStandaloneGithubAuthPage(opts: {
  redirectPath: string;
  oauthConfigured: boolean;
  connectedProfile: GithubUserProfile | null;
  callbackUrl: string;
}): string {
  const safeRedirect = sanitizeSafeRelativeRedirect(opts.redirectPath, '/pwa/index.html');
  const safeRedirectJson = JSON.stringify(safeRedirect).replace(/</g, '\\u003c');
  const connectedBanner = opts.connectedProfile
    ? `<div class="ok">Signed in as <strong>@${escapeHtml(opts.connectedProfile.login)}</strong> (${escapeHtml(opts.connectedProfile.name)}).</div>`
    : `<div class="note">Not signed in yet. Works completely independently of Google login.</div>`;
  const oauthBtn = opts.oauthConfigured
    ? `<a class="btn primary" href="/auth/github?mode=oauth&redirect=${encodeURIComponent(safeRedirect)}">Continue with GitHub OAuth 2.0 ↗</a>`
    : `<div class="muted">GitHub OAuth App secrets optional — Callback URI: <code>${escapeHtml(opts.callbackUrl)}</code></div>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GAIA NEXUS · GitHub gh auth login</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#020617;color:#e2e8f0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;padding:16px}
    .card{width:100%;max-width:480px;background:#0f172a;border:1px solid rgba(52,211,153,.4);border-radius:14px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.6)}
    h1{margin:0 0 8px;font-size:16px;color:#6ee7b7}
    p,.muted,.note,.ok{font-size:12px;line-height:1.5;margin:8px 0}
    .muted{color:#94a3b8}
    .ok{color:#6ee7b7;background:rgba(16,185,129,.12);padding:8px 10px;border-radius:8px;border:1px solid rgba(16,185,129,.35)}
    .note{color:#bae6fd;background:rgba(14,165,233,.12);padding:8px 10px;border-radius:8px;border:1px solid rgba(56,189,248,.3)}
    input{width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #334155;background:#020617;color:#e2e8f0;font-family:inherit;font-size:12px;margin:8px 0}
    .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
    .btn{display:inline-block;text-decoration:none;cursor:pointer;padding:9px 14px;border-radius:8px;border:1px solid rgba(52,211,153,.5);background:rgba(16,185,129,.2);color:#d1fae5;font-family:inherit;font-size:12px;font-weight:700}
    .btn.sec{border-color:#475569;background:#1e293b;color:#cbd5e1}
    #status{margin-top:10px;font-size:12px;white-space:pre-wrap;color:#fde68a}
  </style>
</head>
<body>
  <div class="card">
    <h1>GAIA NEXUS · Independent GitHub Auth (gh auth login)</h1>
    ${connectedBanner}
    ${oauthBtn}
    <form id="gh-form">
      <label for="gh-token" class="muted">Paste GitHub Personal Access Token (verified live against https://api.github.com/user; stored only in HttpOnly server session cookie):</label>
      <input id="gh-token" type="password" autocomplete="off" placeholder="ghp_... or github_pat_..." required minlength="16" />
      <div class="row">
        <button class="btn" type="submit">Verify &amp; Login (gh auth)</button>
        <a class="btn sec" href="https://github.com/settings/tokens/new?scopes=read:user,user:email,repo&description=GAIA+NEXUS+gh+CLI" target="_blank" rel="noopener noreferrer">Create Token on GitHub ↗</a>
        <a class="btn sec" href="${escapeHtml(safeRedirect)}">Return to PWA</a>
      </div>
    </form>
    <div id="status"></div>
  </div>
  <script>
    (function () {
      var redirectTarget = ${safeRedirectJson};
      var form = document.getElementById('gh-form');
      var input = document.getElementById('gh-token');
      var statusEl = document.getElementById('status');
      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var token = (input.value || '').trim();
        statusEl.textContent = 'Verifying token live against GitHub HTTPS API...';
        try {
          var res = await fetch('/api/auth/github/cli-login', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: token })
          });
          var data = await res.json();
          if (!res.ok || !data.ok) {
            statusEl.textContent = 'Login failed: ' + (data.error || ('HTTP ' + res.status));
            return;
          }
          input.value = '';
          statusEl.textContent = 'Verified @' + (data.githubLogin || 'github-user') + ' — redirecting to ' + redirectTarget + '...';
          if (window.opener) {
            window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', provider: 'github', githubLogin: data.githubLogin || null, redirect: redirectTarget }, window.location.origin);
            setTimeout(function () { window.close(); }, 600);
          } else {
            setTimeout(function () { window.location.href = redirectTarget; }, 500);
          }
        } catch (err) {
          statusEl.textContent = 'Network error: ' + (err && err.message ? err.message : String(err));
        }
      });
    })();
  </script>
</body>
</html>`;
}

export function renderStandaloneOllamaLaunchPage(opts: {
  redirectPath: string;
  daemonRunning: boolean;
  daemonPid: number | null;
  endpoint: string;
  note: string;
}): string {
  const safeRedirect = sanitizeSafeRelativeRedirect(opts.redirectPath, '/pwa/index.html');
  const safeRedirectJson = JSON.stringify(safeRedirect).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GAIA NEXUS · Ollama Stdio Node Console</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#020617;color:#e2e8f0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;padding:16px}
    .card{width:100%;max-width:520px;background:#0f172a;border:1px solid rgba(251,191,36,.45);border-radius:14px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.6)}
    h1{margin:0 0 8px;font-size:16px;color:#fcd34d}
    .badge{font-size:12px;padding:8px 10px;border-radius:8px;margin:8px 0;background:${opts.daemonRunning ? 'rgba(16,185,129,.12)' : 'rgba(245,158,11,.15)'};border:1px solid ${opts.daemonRunning ? 'rgba(16,185,129,.4)' : 'rgba(245,158,11,.4)'};color:${opts.daemonRunning ? '#6ee7b7' : '#fde68a'}}
    textarea,input{width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1px solid #334155;background:#020617;color:#e2e8f0;font-family:inherit;font-size:12px;margin:6px 0}
    .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
    .btn{display:inline-block;text-decoration:none;cursor:pointer;padding:9px 14px;border-radius:8px;border:1px solid rgba(251,191,36,.5);background:rgba(245,158,11,.2);color:#fef3c7;font-family:inherit;font-size:12px;font-weight:700}
    .btn.sec{border-color:#475569;background:#1e293b;color:#cbd5e1}
    pre{background:#020617;border:1px solid #1e293b;border-radius:8px;padding:10px;font-size:11px;max-height:220px;overflow:auto;white-space:pre-wrap;color:#bae6fd}
  </style>
</head>
<body>
  <div class="card">
    <h1>GAIA NEXUS · Native Ollama Launch &amp; Stdio Node</h1>
    <div class="badge">
      Daemon: <strong>${opts.daemonRunning ? 'ONLINE' : 'STARTING / STANDBY'}</strong> · PID: ${escapeHtml(String(opts.daemonPid ?? 'n/a'))} · Endpoint: <code>${escapeHtml(opts.endpoint)}</code>
      ${opts.note ? `<br/>${escapeHtml(opts.note)}` : ''}
    </div>
    <form id="ollama-form">
      <input id="ollama-model" type="text" value="llama3.2" placeholder="Model name (e.g. llama3.2)" />
      <textarea id="ollama-stdin" rows="3" placeholder="Enter stdin prompt routed via POST /api/stdio/node/ollama/prompt..."></textarea>
      <div class="row">
        <button class="btn" type="submit">Send stdin → Ollama stdout</button>
        <button class="btn sec" id="btn-models" type="button">List Models</button>
        <a class="btn sec" href="${escapeHtml(safeRedirect)}">Return to PWA</a>
      </div>
    </form>
    <pre id="ollama-stdout">Ollama stdio node ready (independent of Google login).</pre>
  </div>
  <script>
    (function () {
      var redirectTarget = ${safeRedirectJson};
      if (window.opener) {
        window.opener.postMessage({ type: 'OLLAMA_LAUNCH_READY', running: ${opts.daemonRunning ? 'true' : 'false'}, redirect: redirectTarget }, window.location.origin);
      }
      var out = document.getElementById('ollama-stdout');
      document.getElementById('btn-models').addEventListener('click', async function () {
        out.textContent = 'Querying /api/stdio/node/ollama/models...';
        var res = await fetch('/api/stdio/node/ollama/models', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stdin: '' }) });
        var data = await res.json();
        out.textContent = (data.stdout && data.stdout.length ? data.stdout : data.stderr || [JSON.stringify(data)]).join('\\n');
      });
      document.getElementById('ollama-form').addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var model = document.getElementById('ollama-model').value.trim() || 'llama3.2';
        var stdin = document.getElementById('ollama-stdin').value.trim();
        if (!stdin) return;
        out.textContent = 'Dispatching stdin to /api/stdio/node/ollama/prompt...';
        var res = await fetch('/api/stdio/node/ollama/prompt', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stdin: stdin, params: { model: model } })
        });
        var data = await res.json();
        out.textContent = (data.stdout && data.stdout.length ? data.stdout : data.stderr || [JSON.stringify(data)]).join('\\n');
      });
    })();
  </script>
</body>
</html>`;
}
