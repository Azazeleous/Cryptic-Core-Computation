/**
 * Standalone Local Termux / Bun / Node APK Daemon (`router.ts` on Port 8080)
 *
 * Run inside Android Termux, Bun (`bun router.ts`), or Node (`npx tsx router.ts`)
 * to give a standalone WebView APK (`app/src/main/assets/`) full live backend routing:
 *  - `/api/health`
 *  - `/api/engine`, `/api/engine/:endpointId/{status,probe,exec}`
 *  - `/api/stdio/nodes`, `/api/stdio/node/:section/:fn`, `/api/stdio/exec`
 *  - `/api/drive/sparsebundles/*` (local disk persistence in `./workspace/` or `$GAIA_DATA_DIR`)
 *  - `/api/auth/session/*` + `/auth/github` + `/auth/ollama` (independent of Google login)
 *  - `/api/omni-bus/*`
 *  - Optional live upstream proxy when `GAIA_UPSTREAM_URL` is configured.
 *
 * Security invariants:
 *  - Binds strictly to `127.0.0.1` by default (`ROUTER_HOST=127.0.0.1`, `PORT=8080`).
 *  - Strict CORS allowlist for local WebView/APK origins (`capacitor://localhost`,
 *    `https://appassets.androidplatform.net`, `http://localhost`, `http://127.0.0.1`, `null`).
 *  - Never proxies private/loopback SSRF URLs from user input; upstream URL comes only from env.
 */

import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express, { type Request, type Response } from 'express';
import { LiveEndpointEngineRegistry } from './src/runtime/liveEndpointEngineRegistry.ts';
import { DriveSparsebundleMountStore } from './src/runtime/driveSparsebundleMountStore.ts';
import { AutoLiveNetworkMiningOrchestrator } from './src/runtime/autoLiveNetworkMiner.ts';
import { omniSignalBus } from './src/runtime/omniSignalBus.ts';
import {
  listPanelStdioNodes,
  executePanelStdioNode,
  sanitizeSafeRelativeRedirect,
  renderStandaloneGithubAuthPage,
  renderStandaloneOllamaLaunchPage,
} from './src/runtime/panelStdioNodeRouter.ts';
import { ensureOllamaNativeDaemonRunning } from './src/runtime/nativeBinaryLauncher.ts';
import { quineOfQuinesEngine } from './src/runtime/quineOfQuinesEngine.ts';
import { netbeansQuineTunnel } from './src/runtime/netbeansQuineTunnel.ts';
import { hamiltonianNavalClock } from './src/runtime/hamiltonianNavalClock.ts';
import { multiCoinDirectSolvers } from './src/runtime/multiCoinDirectSolvers.ts';
import { ticketCaseMatcherAndDriveAutosave } from './src/runtime/ticketCaseMatcherAndDriveAutosave.ts';
import { aiRuntimeTokenGate } from './src/runtime/aiRuntimeTokenGate.ts';
import { googleVoiceUsnoVoipBridge } from './src/runtime/googleVoiceUsnoVoipBridge.ts';
import { subNanoPicoCadenceEngine } from './src/runtime/subNanoPicoCadenceEngine.ts';
import { crystallineCheckpointEngine } from './src/runtime/crystallineCheckpointEngine.ts';
import {
  emitCanonicalMeshEvent,
  forgeCanonicalWorkReceipt,
  getBootStartupRateParamsStatus,
  getCanonicalNodeIdentity,
  getCanonicalStateSnapshot,
  getFullCanonicalProtocolSpec,
  independentlyVerifyWorkReceipt,
  runBootStartupRateParamsAudit,
  type CanonicalWorkReceipt,
} from './src/runtime/canonicalProtocolContracts.ts';
import { seqCascadeAvalancheEngine } from './src/runtime/seqCascadeAvalancheEngine.ts';
import { theOasisBundle } from './src/oasis/theOasisBundle.ts';
import { solSovereignScryptOperator } from './src/runtime/solSovereignScryptOperator.ts';

const PORT = Number(process.env['ROUTER_PORT'] || process.env['PORT'] || 8080);
const HOST = process.env['ROUTER_HOST'] || '127.0.0.1';
const UPSTREAM_URL = (process.env['GAIA_UPSTREAM_URL'] || '').trim().replace(/\/+$/, '');
const DATA_DIR = path.resolve(process.env['GAIA_DATA_DIR'] || path.join(process.cwd(), 'workspace'));

const ALLOWED_LOCAL_ORIGINS = new Set([
  'http://localhost',
  'http://localhost:3000',
  'http://localhost:8080',
  'http://127.0.0.1',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:8080',
  'https://localhost',
  'https://appassets.androidplatform.net',
  'capacitor://localhost',
  'file://',
]);

function isAllowedApkOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  if (ALLOWED_LOCAL_ORIGINS.has(origin)) return true;
  if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(origin)) return true;
  return false;
}

export function createStandaloneApkRouterApp(): express.Express {
  const liveEndpointEngineRegistry = new LiveEndpointEngineRegistry(
    path.join(DATA_DIR, 'live_endpoint_engines.json'),
  );
  const driveSparsebundleMountStore = new DriveSparsebundleMountStore(
    path.join(DATA_DIR, 'drive_sparsebundle_mounts.json'),
  );
  const autoLiveNetworkMiner = new AutoLiveNetworkMiningOrchestrator({
    stateFile: path.join(DATA_DIR, 'auto_live_mining_state.json'),
    pulseIntervalMs: 30000,
    getWallets: () => ({}),
    onSolution: () => {},
  });

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Scoped local-only CORS for Android WebView APK origins (never wildcard with credentials)
  app.use((req: Request, res: Response, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (origin && isAllowedApkOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-AI-Runtime-Token, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: 'STANDALONE_APK_TERMUX_DAEMON',
      host: HOST,
      port: PORT,
      upstreamProxyConfigured: Boolean(UPSTREAM_URL),
      endpointsRegistered: liveEndpointEngineRegistry.listAll().length,
      localMiningInstancesCount: 0,
      stdioNodes: listPanelStdioNodes().length,
      timestamp: new Date().toISOString(),
    });
  });

  // Per-endpoint live IP/port/engine routes
  app.get('/api/engine', (_req: Request, res: Response) => {
    const endpoints = liveEndpointEngineRegistry.listAll();
    res.json({
      ok: true,
      daemon: `http://${HOST}:${PORT}`,
      totalEndpoints: endpoints.length,
      localMiningInstancesCount: 0,
      endpoints,
    });
  });

  app.get('/api/engine/:endpointId/status', (req: Request, res: Response) => {
    const snap = liveEndpointEngineRegistry.get(String(req.params['endpointId'] || ''));
    if (!snap) {
      res.status(404).json({ ok: false, error: 'ENDPOINT_NOT_FOUND' });
      return;
    }
    res.json({ ok: true, endpoint: snap });
  });

  app.post('/api/engine/:endpointId/probe', async (req: Request, res: Response) => {
    const snap = await liveEndpointEngineRegistry.probeOne(String(req.params['endpointId'] || ''));
    if (!snap) {
      res.status(404).json({ ok: false, error: 'ENDPOINT_NOT_FOUND' });
      return;
    }
    res.json({ ok: snap.workingStatus === 'ONLINE_VERIFIED', endpoint: snap });
  });

  app.post('/api/engine/:endpointId/exec', async (req: Request, res: Response) => {
    const endpointId = String(req.params['endpointId'] || '');
    const snap = await liveEndpointEngineRegistry.probeOne(endpointId);
    if (!snap) {
      res.status(404).json({ ok: false, error: 'ENDPOINT_NOT_FOUND' });
      return;
    }
    res.status(200).json({
      ok: snap.workingStatus === 'ONLINE_VERIFIED' || snap.workingStatus === 'REACHABLE_DNS',
      endpointId,
      endpoint: snap,
    });
  });

  // Gated panel stdin/stdout nodes (github & ollama independent of Google login)
  app.get('/api/stdio/nodes', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      daemon: `http://${HOST}:${PORT}`,
      nodes: listPanelStdioNodes(),
    });
  });

  app.post('/api/stdio/node/:section/:fn', async (req: Request, res: Response) => {
    const section = String(req.params['section'] || '').trim();
    const fn = String(req.params['fn'] || '').trim();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = await executePanelStdioNode(section, fn, {
      stdin: typeof body['stdin'] === 'string' ? body['stdin'] : '',
      args: Array.isArray(body['args']) ? body['args'].map(String) : [],
      params: body['params'] && typeof body['params'] === 'object' ? (body['params'] as Record<string, unknown>) : {},
      githubConnected: false,
      githubProfile: null,
      originLabel: `apk-router:${PORT}`,
      services: {
        liveEndpointEngineRegistry,
        driveSparsebundleMountStore,
        autoLiveNetworkMiner,
      },
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  // Google Drive sparsebundle local disk manifest
  app.get('/api/drive/sparsebundles/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      ...driveSparsebundleMountStore.getStatus(),
    });
  });

  app.post('/api/drive/sparsebundles/mount-all', async (_req: Request, res: Response) => {
    const result = await driveSparsebundleMountStore.mountAllFromGoogleDrive({
      ownerEmail: 'apk-local-operator',
    });
    res.json({ ok: true, ...result });
  });

  // Omni Signal Bus
  app.get('/api/omni-bus/status', (_req: Request, res: Response) => {
    res.json({ ok: true, ...omniSignalBus.getStatus() });
  });

  app.post('/api/omni-bus/broadcast', (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const payload = typeof body['payload'] === 'string' ? body['payload'] : '';
    if (!payload.trim()) {
      res.status(400).json({ ok: false, error: 'PAYLOAD_REQUIRED' });
      return;
    }
    const signal = omniSignalBus.broadcast({
      channel: typeof body['channel'] === 'string' ? body['channel'] : undefined,
      payload,
      origin: `apk-router:${PORT}`,
    });
    res.json({ ok: true, signal });
  });

  // Auto live network mining status
  app.get('/api/mining/autoscale', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      localMiningInstancesCount: 0,
      autoScale: autoLiveNetworkMiner.getAutoScaleStatus(),
      status: autoLiveNetworkMiner.getStatus(),
    });
  });

  // Bind Quine workspace router, NetBeans tunnel, USNO clock, solvers & ticket case-matcher on APK daemon
  quineOfQuinesEngine.bindRuntimeEngines(liveEndpointEngineRegistry, autoLiveNetworkMiner);
  netbeansQuineTunnel.bindEndpointRegistry(liveEndpointEngineRegistry);
  multiCoinDirectSolvers.bindEndpointRegistry(liveEndpointEngineRegistry);

  app.get('/api/workspace/quine-route', (_req: Request, res: Response) => {
    res.json(quineOfQuinesEngine.computeWorkspaceRoutingSnapshot({ persist: false }));
  });
  app.get('/api/workspace/live-auto', (_req: Request, res: Response) => {
    res.json({ ok: true, stdinRequired: false, liveAuto: autoLiveNetworkMiner.getStatus() });
  });
  app.get('/api/workspace/endpoints', (_req: Request, res: Response) => {
    const snap = quineOfQuinesEngine.computeWorkspaceRoutingSnapshot({ persist: false });
    res.json({ ok: true, stdinRequired: false, endpoints: snap.endpoints });
  });
  app.post('/api/workspace/heal-errors', (_req: Request, res: Response) => {
    res.json({ ok: true, healReport: quineOfQuinesEngine.healAllWorkspaceErrors() });
  });
  app.get('/api/tunnel/netbeans/status', (_req: Request, res: Response) => {
    res.json(netbeansQuineTunnel.getStatus());
  });
  app.get('/api/clock/hamiltonian-usno', (_req: Request, res: Response) => {
    res.json(hamiltonianNavalClock.getSnapshot());
  });
  app.get('/api/solvers/direct', (_req: Request, res: Response) => {
    res.json(multiCoinDirectSolvers.getStatus());
  });
  app.get('/api/mining/tickets/case-match', (_req: Request, res: Response) => {
    res.json(ticketCaseMatcherAndDriveAutosave.getLastCaseMatch());
  });
  app.get('/api/mining/autosave/hardened', (_req: Request, res: Response) => {
    res.json(ticketCaseMatcherAndDriveAutosave.hardenMiningSessionAutosave({ broadcastOmni: false }));
  });

  // Dedicated standalone GitHub & Ollama launch pages
  app.get('/auth/github', (req: Request, res: Response) => {
    const safeRedirect = sanitizeSafeRelativeRedirect(req.query['redirect'], '/pwa/index.html');
    res.type('html').send(
      renderStandaloneGithubAuthPage({
        redirectPath: safeRedirect,
        oauthConfigured: Boolean(process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']),
        connectedProfile: null,
        callbackUrl: `http://${HOST}:${PORT}/auth/callback`,
      }),
    );
  });

  app.get('/auth/ollama', async (req: Request, res: Response) => {
    const safeRedirect = sanitizeSafeRelativeRedirect(req.query['redirect'], '/pwa/index.html');
    const daemon = await ensureOllamaNativeDaemonRunning().catch((err: unknown) => ({
      ok: false,
      running: false,
      pid: null,
      endpoint: 'http://127.0.0.1:11434',
      version: null,
      binaryPath: '',
      binarySha256: null,
      error: err instanceof Error ? err.message : String(err),
    }));
    res.type('html').send(
      renderStandaloneOllamaLaunchPage({
        redirectPath: safeRedirect,
        daemonRunning: daemon.running,
        daemonPid: daemon.pid ?? null,
        endpoint: daemon.endpoint || 'http://127.0.0.1:11434',
        note: daemon.error || (daemon.version ? `Version ${daemon.version}` : ''),
      }),
    );
  });

  // AI Runtime Token (before API keys), Masking Gate & Google Voice USNO VoIP Core Stdio routes
  app.get('/api/ai/runtime-token/status', (_req: Request, res: Response) => {
    res.json(aiRuntimeTokenGate.getStatus());
  });
  app.post('/api/ai/runtime-token/issue', (_req: Request, res: Response) => {
    const issued = aiRuntimeTokenGate.issueRuntimeToken({ subject: 'apk-router-runtime', triggerSource: 'EXPLICIT_TOKEN_ENDPOINT' });
    res.status(issued.ok ? 200 : 423).json(issued);
  });
  app.get('/api/ai/masking-gate', (_req: Request, res: Response) => {
    res.json(aiRuntimeTokenGate.getStatus());
  });
  app.post('/api/ai/masking-gate', (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const active = Boolean(body.active);
    res.json(active ? aiRuntimeTokenGate.enterMaskingGate({ triggeredBy: 'apk-router' }) : aiRuntimeTokenGate.exitMaskingGate({ triggeredBy: 'apk-router' }));
  });
  app.get('/api/voip/google-voice/status', (_req: Request, res: Response) => {
    res.json(googleVoiceUsnoVoipBridge.getStatus());
  });
  app.post('/api/voip/google-voice/call-usno', async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = await googleVoiceUsnoVoipBridge.initiateUsnoVoipCall({
      targetLine: typeof body.targetLine === 'string' ? body.targetLine : 'USNO_DC_PRIMARY',
      operatorEmail: typeof body.operatorEmail === 'string' ? body.operatorEmail : null,
    });
    res.status(result.ok ? 200 : result.statusCode).json(result);
  });
  app.post('/api/voip/google-voice/stdio', async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const stdin = typeof body.stdin === 'string' ? body.stdin : '';
    const result = await googleVoiceUsnoVoipBridge.executeStdioCommand(stdin);
    res.status(result.statusCode).json(result);
  });

  // Sub-Nano / Picosecond Cadence (FNZ-ISO-BEAT-1A-32) & Crystalline Working-State Checkpoints
  app.get('/api/clock/subnano-cadence', (_req: Request, res: Response) => {
    res.json(subNanoPicoCadenceEngine.getSnapshot());
  });
  app.post('/api/clock/subnano-cadence/echo', async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = await subNanoPicoCadenceEngine.runUsnoMetronomeEcho({
      triggerSource: 'APK_ROUTER_ECHO',
      syncUsnoFirst: Boolean(body.syncUsnoFirst),
    });
    res.json(result);
  });
  app.get('/api/checkpoints/crystalline', (_req: Request, res: Response) => {
    res.json(crystallineCheckpointEngine.getStatus());
  });
  app.post('/api/checkpoints/crystalline/save', (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const record = crystallineCheckpointEngine.saveCheckpoint({
      stageName: typeof body.stageName === 'string' ? body.stageName : undefined,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
      broadcastOmni: false,
    });
    res.json({ ok: true, checkpoint: record, status: crystallineCheckpointEngine.getStatus() });
  });
  app.post('/api/checkpoints/crystalline/:checkpointId/verify', (req: Request, res: Response) => {
    const v = crystallineCheckpointEngine.verifyCheckpointAgainstWd(String(req.params.checkpointId || ''));
    if (!v) {
      res.status(404).json({ ok: false, error: 'CRYSTALLINE_CHECKPOINT_NOT_FOUND' });
      return;
    }
    res.json(v);
  });
  app.post('/api/checkpoints/crystalline/:checkpointId/restore', (req: Request, res: Response) => {
    const r = crystallineCheckpointEngine.restoreCheckpointStage(String(req.params.checkpointId || ''));
    if (!r) {
      res.status(404).json({ ok: false, error: 'CRYSTALLINE_CHECKPOINT_NOT_FOUND' });
      return;
    }
    res.json(r);
  });

  // 30-Pool Difficulty-Ordered seq() Cascade Avalanche routes
  app.get('/api/mining/cascade/status', (_req: Request, res: Response) => {
    res.json(seqCascadeAvalancheEngine.getStatus());
  });
  app.post('/api/mining/cascade/run', async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const report = await seqCascadeAvalancheEngine.runSeqCascadeAvalanche({
      seqExpression: typeof body.seq === 'string' ? body.seq.slice(0, 64) : '',
      maxSlots: typeof body.maxSlots === 'number' ? body.maxSlots : undefined,
      liveSocketProbe: Boolean(body.liveSocketProbe),
    });
    res.json(report);
  });
  app.post('/api/mining/cascade/auto-optimize', (_req: Request, res: Response) => {
    const optimized = seqCascadeAvalancheEngine.autoOptimizeAllPoolCheckpointVariables();
    const checkpoint = crystallineCheckpointEngine.saveCheckpoint({
      stageName: 'AUTO_OPTIMIZED_30_POOL_CASCADE_STAGE',
      notes: 'Auto-optimized via standalone APK router.',
      broadcastOmni: false,
    });
    res.json({ ...optimized, checkpoint });
  });

  // THE OASIS 30-Pool Master Database & Infinite Broadcast-Triggered Ring routes
  app.get('/api/oasis/status', (_req: Request, res: Response) => {
    res.json(theOasisBundle.getStatusSummary());
  });
  app.get('/api/oasis/database', (_req: Request, res: Response) => {
    res.json(theOasisBundle.getMasterDatabaseSnapshot());
  });
  app.get('/api/oasis/pool/:poolKey', (req: Request, res: Response) => {
    const detail = theOasisBundle.getPoolDetail(decodeURIComponent(String(req.params.poolKey || '')).trim());
    if (!detail) {
      res.status(404).json({ ok: false, error: 'OASIS_POOL_NOT_FOUND' });
      return;
    }
    res.json(detail);
  });
  app.post('/api/oasis/selector/select', async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const key = typeof body.selectorFullPath === 'string' ? body.selectorFullPath.trim() : String(body.endpointId || '').trim();
    if (!key) {
      res.status(400).json({ ok: false, error: 'SELECTOR_FULL_PATH_REQUIRED' });
      return;
    }
    try {
      const execution = await theOasisBundle.selectByFullPathnameAndCycle(key, Boolean(body.liveSocketProbe));
      res.json({ ok: true, execution, status: theOasisBundle.getStatusSummary() });
    } catch (err) {
      res.status(404).json({ ok: false, error: err instanceof Error ? err.message : 'OASIS_POOL_NOT_FOUND' });
    }
  });
  app.post('/api/oasis/sweep-all', async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const sweep = await theOasisBundle.runFull30PoolBroadcastSweep(
      typeof body.startSelectorFullPath === 'string' ? body.startSelectorFullPath.trim() : undefined,
      Boolean(body.liveSocketProbe),
    );
    res.json(sweep);
  });

  // SOL Sovereign Multimodal SCRYPT AI Mining Operator routes
  app.get('/api/sol-operator/status', (_req: Request, res: Response) => {
    res.json(solSovereignScryptOperator.getStatus());
  });
  app.get('/api/sol-operator/gemini-md', (_req: Request, res: Response) => {
    const charter = solSovereignScryptOperator.readGeminiMdCharter();
    res.status(charter.exists ? 200 : 404).json({ ok: charter.exists, ...charter });
  });
  app.post('/api/sol-operator/command', async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawCmd = typeof body.command === 'string' ? body.command.trim() : '';
    const parsed = rawCmd ? solSovereignScryptOperator.parseScryptCommandText(rawCmd) : null;
    const tool = typeof body.tool === 'string' && body.tool.trim() ? body.tool.trim() : parsed?.toolName || '';
    const args = body.args && typeof body.args === 'object' ? (body.args as Record<string, unknown>) : parsed?.args || {};
    if (!tool) {
      res.status(400).json({ ok: false, error: 'SCRYPT_AI_COMMAND_OR_TOOL_REQUIRED' });
      return;
    }
    const record = await solSovereignScryptOperator.executeScryptAiTool(tool, args, rawCmd || undefined);
    res.status(record.blockedBySolanaExclusion ? 403 : record.ok ? 200 : 400).json({
      ok: record.ok,
      blockedBySolanaExclusion: record.blockedBySolanaExclusion,
      command: record,
    });
  });

  // Canonical Protocol Contracts & Boot Startup Rate-Exceeding-Params routes
  app.get('/api/contracts/spec', (_req: Request, res: Response) => {
    res.json(getFullCanonicalProtocolSpec());
  });
  app.get('/api/contracts/state', (_req: Request, res: Response) => {
    res.json({ ok: true, state: getCanonicalStateSnapshot() });
  });
  app.get('/api/contracts/identity', (_req: Request, res: Response) => {
    res.json({ ok: true, nodeIdentity: getCanonicalNodeIdentity() });
  });
  app.post('/api/contracts/work-receipt/forge', (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    try {
      const result = forgeCanonicalWorkReceipt({
        poolId: typeof body.poolId === 'string' ? body.poolId.slice(0, 80) : undefined,
        algorithm:
          body.algorithm === 'SHA256D' ||
          body.algorithm === 'SCRYPT' ||
          body.algorithm === 'RANDOMX' ||
          body.algorithm === 'KHEAVYHASH'
            ? body.algorithm
            : undefined,
        nBits: typeof body.nBits === 'number' ? body.nBits : undefined,
        idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey.slice(0, 128) : undefined,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(msg.includes('SOL_SELF_EXCLUSION') ? 403 : 400).json({ ok: false, error: msg });
    }
  });
  app.post('/api/contracts/work-receipt/verify', (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const receipt = (body.receipt && typeof body.receipt === 'object' ? body.receipt : body) as CanonicalWorkReceipt;
    if (!receipt || receipt.schema !== 'gaia.work-receipt/v1') {
      res.status(400).json({ ok: false, error: 'INVALID_WORK_RECEIPT_SCHEMA' });
      return;
    }
    const report = independentlyVerifyWorkReceipt(receipt);
    res.status(report.valid ? 200 : 422).json({ ok: report.valid, verification: report });
  });
  app.post('/api/contracts/mesh-event', (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    res.json({
      ok: true,
      ...emitCanonicalMeshEvent({
        eventType: typeof body.eventType === 'string' ? body.eventType : 'CANONICAL_MESH_SYNC',
        channel: typeof body.channel === 'string' ? body.channel : 'gaia_azazel_signal',
        payload: body.payload && typeof body.payload === 'object' ? (body.payload as Record<string, unknown>) : {},
        idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
      }),
    });
  });
  app.get('/api/boot/status', (_req: Request, res: Response) => {
    const audit = getBootStartupRateParamsStatus();
    res.json({ ok: audit.booted && audit.allContractsVerified && audit.rateExceedsParams, ...audit });
  });
  app.post('/api/boot/verify-rate-params', (_req: Request, res: Response) => {
    const audit = runBootStartupRateParamsAudit();
    res.json({ ok: audit.booted && audit.allContractsVerified && audit.rateExceedsParams, ...audit });
  });

  // Serve built static /pwa/index.html if present (Termux local hosting)
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(['/pwa', '/pwa/', '/pwa/index.html'], (_req: Request, res: Response) => {
      const pwaFile = path.resolve(distDir, 'pwa', 'index.html');
      const fallback = path.resolve(distDir, 'index.html');
      res.sendFile(fs.existsSync(pwaFile) ? pwaFile : fallback);
    });
  }

  // Optional reverse proxy for any unhandled /api/* route when GAIA_UPSTREAM_URL is configured
  app.use('/api', async (req: Request, res: Response) => {
    if (!UPSTREAM_URL) {
      res.status(503).json({
        ok: false,
        error: 'ROUTE_REQUIRES_UPSTREAM_OR_LOCAL_HANDLER',
        message: `Local Termux daemon on port ${PORT} has no handler for ${req.originalUrl}. Set GAIA_UPSTREAM_URL to proxy full server routes.`,
      });
      return;
    }
    try {
      const targetUrl = new URL(req.originalUrl, UPSTREAM_URL);
      const proxyRes = await fetch(targetUrl.toString(), {
        method: req.method,
        headers: {
          'Content-Type': req.headers['content-type'] || 'application/json',
          ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
        },
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : JSON.stringify(req.body ?? {}),
      });
      const text = await proxyRes.text();
      res.status(proxyRes.status).type(proxyRes.headers.get('content-type') || 'application/json').send(text);
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: 'UPSTREAM_PROXY_FAILED',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  });

  return app;
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.basename(process.argv[1]).startsWith('router');

if (isDirectRun) {
  const app = createStandaloneApkRouterApp();
  const server = http.createServer(app);
  server.listen(PORT, HOST, () => {
    console.log(`[GAIA APK ROUTER] Listening on http://${HOST}:${PORT} (Termux/Bun standalone daemon ready)`);
  });
}
