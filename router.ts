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
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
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
