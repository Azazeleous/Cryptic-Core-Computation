/**
 * ============================================================================
 * Per-Endpoint Dedicated IP, Port, Route & Engine Live Registry
 * ============================================================================
 * Assigns EVERY live remote mainnet endpoint (all 30 Stratum pools across
 * SHA-256d, Scrypt, RandomX, kHeavyHash + native gh-cli + Google Drive API +
 * dedicated Ollama native daemon) its own:
 *   - Dedicated HTTP API route (`/api/engine/:endpointId/status` & `/probe`)
 *   - Real DNS-resolved remote IPv4/IPv6 + port + protocol
 *   - Dedicated engine classification & live working status verification
 *   - Atomic persistence snapshot (`workspace/live_endpoint_engines.json`)
 *
 * ZERO local / loopback mining instances. ZERO mocks or fabricated probes.
 */

import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';
import tls from 'node:tls';
import path from 'node:path';
import {
  VERIFIED_SHA256D_ENDPOINTS,
  parseLiveStratumUrl,
  isForbiddenLocalMiningHost,
  type MiningAlgorithm,
} from './sha256dRailRegistry.ts';

export type DedicatedEngineKind =
  | 'SHA256D_STRATUM_ENGINE'
  | 'SCRYPT_STRATUM_ENGINE'
  | 'RANDOMX_JSONRPC_ENGINE'
  | 'KHEAVYHASH_STRATUM_ENGINE'
  | 'GH_CLI_NATIVE_ELF_ENGINE'
  | 'GOOGLE_DRIVE_SPARSEBUNDLE_ENGINE'
  | 'OLLAMA_NATIVE_HTTP_ENGINE';

export interface LiveEndpointEngineRecord {
  endpointId: string;
  name: string;
  category: 'MINING_MAINNET' | 'GITHUB_CLI' | 'GOOGLE_DRIVE' | 'LOCAL_AI_DAEMON';
  algorithm: MiningAlgorithm | 'HTTPS_TLS' | 'HTTP_LOCAL';
  engineKind: DedicatedEngineKind;
  routeBase: string;
  statusRoute: string;
  probeRoute: string;
  execRoute: string;
  url: string;
  host: string;
  port: number;
  protocol: string;
  tls: boolean;
  resolvedIp: string | null;
  ipFamily: 'IPv4' | 'IPv6' | null;
  workingStatus: 'ONLINE_VERIFIED' | 'REACHABLE_DNS' | 'OFFLINE_OR_TIMEOUT' | 'PENDING_PROBE';
  latencyMs: number | null;
  binaryPath: string | null;
  lastProbedAt: string | null;
  lastError: string | null;
}

function algoToEngineKind(algo: MiningAlgorithm): DedicatedEngineKind {
  if (algo === 'SCRYPT') return 'SCRYPT_STRATUM_ENGINE';
  if (algo === 'RANDOMX') return 'RANDOMX_JSONRPC_ENGINE';
  if (algo === 'KHEAVYHASH') return 'KHEAVYHASH_STRATUM_ENGINE';
  return 'SHA256D_STRATUM_ENGINE';
}

function probeTcpOrTls(host: string, port: number, useTls: boolean, timeoutMs = 3500): Promise<{
  ok: boolean;
  resolvedIp: string | null;
  ipFamily: 'IPv4' | 'IPv6' | null;
  latencyMs: number;
  error: string | null;
}> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let settled = false;
    const finish = (ok: boolean, resolvedIp: string | null, error: string | null) => {
      if (settled) return;
      settled = true;
      const ipFamily = resolvedIp ? (resolvedIp.includes(':') ? 'IPv6' : 'IPv4') : null;
      resolve({ ok, resolvedIp, ipFamily, latencyMs: Date.now() - t0, error });
    };

    const socket = useTls
      ? tls.connect({ host, port, servername: host, rejectUnauthorized: true })
      : net.createConnection({ host, port });

    socket.setTimeout(timeoutMs);
    const onConnect = () => {
      const ip = socket.remoteAddress || null;
      socket.destroy();
      finish(true, ip, null);
    };
    socket.once(useTls ? 'secureConnect' : 'connect', onConnect);
    socket.once('timeout', () => {
      socket.destroy();
      finish(false, null, `TCP_TIMEOUT_${timeoutMs}MS`);
    });
    socket.once('error', (err) => {
      socket.destroy();
      finish(false, null, err instanceof Error ? err.message : String(err));
    });
  });
}

export class LiveEndpointEngineRegistry {
  private readonly records = new Map<string, LiveEndpointEngineRecord>();
  private readonly stateFile: string;

  constructor(stateFile?: string) {
    this.stateFile = stateFile || path.resolve(process.cwd(), 'workspace', 'live_endpoint_engines.json');
    this.initializeAllEndpoints();
  }

  private initializeAllEndpoints(): void {
    // 1. All 30 verified live remote mainnet Stratum pools (each with dedicated IP/port/route/engine)
    for (const ep of VERIFIED_SHA256D_ENDPOINTS) {
      const parsed = parseLiveStratumUrl(ep.primary);
      const host = parsed?.host || '';
      const port = parsed?.port || 3333;
      const tlsFlag = parsed?.useTls ?? false;
      if (!host || isForbiddenLocalMiningHost(host)) {
        continue;
      }
      const routeBase = `/api/engine/${ep.id}`;
      this.records.set(ep.id, {
        endpointId: ep.id,
        name: ep.name,
        category: 'MINING_MAINNET',
        algorithm: ep.algorithm,
        engineKind: algoToEngineKind(ep.algorithm),
        routeBase,
        statusRoute: `${routeBase}/status`,
        probeRoute: `${routeBase}/probe`,
        execRoute: `${routeBase}/exec`,
        url: ep.primary,
        host,
        port,
        protocol: ep.protocol,
        tls: tlsFlag,
        resolvedIp: null,
        ipFamily: null,
        workingStatus: 'PENDING_PROBE',
        latencyMs: null,
        binaryPath: ep.algorithm === 'SHA256D' ? 'native/bin/btc-solo-miner' : 'native/bin/stratum-relay-probe',
        lastProbedAt: null,
        lastError: null,
      });
    }

    // 2. Native GitHub CLI Source Binary Endpoint
    this.records.set('gh-cli', {
      endpointId: 'gh-cli',
      name: 'GitHub CLI Native Source Binary (api.github.com)',
      category: 'GITHUB_CLI',
      algorithm: 'HTTPS_TLS',
      engineKind: 'GH_CLI_NATIVE_ELF_ENGINE',
      routeBase: '/api/engine/gh-cli',
      statusRoute: '/api/engine/gh-cli/status',
      probeRoute: '/api/engine/gh-cli/probe',
      execRoute: '/api/engine/gh-cli/exec',
      url: 'https://api.github.com:443',
      host: 'api.github.com',
      port: 443,
      protocol: 'https',
      tls: true,
      resolvedIp: null,
      ipFamily: null,
      workingStatus: 'PENDING_PROBE',
      latencyMs: null,
      binaryPath: 'native/bin/gh-cli',
      lastProbedAt: null,
      lastError: null,
    });

    // 3. Google Drive Sparsebundle HTTPFS Endpoint
    this.records.set('google-drive', {
      endpointId: 'google-drive',
      name: 'Google Drive Workspace API & Sparsebundle Mounts',
      category: 'GOOGLE_DRIVE',
      algorithm: 'HTTPS_TLS',
      engineKind: 'GOOGLE_DRIVE_SPARSEBUNDLE_ENGINE',
      routeBase: '/api/engine/google-drive',
      statusRoute: '/api/engine/google-drive/status',
      probeRoute: '/api/engine/google-drive/probe',
      execRoute: '/api/engine/google-drive/exec',
      url: 'https://www.googleapis.com:443',
      host: 'www.googleapis.com',
      port: 443,
      protocol: 'https',
      tls: true,
      resolvedIp: null,
      ipFamily: null,
      workingStatus: 'PENDING_PROBE',
      latencyMs: null,
      binaryPath: null,
      lastProbedAt: null,
      lastError: null,
    });

    // 4. Dedicated Local Ollama Native AI Daemon (NOT a mining endpoint)
    this.records.set('ollama-server', {
      endpointId: 'ollama-server',
      name: 'Ollama Local Native AI Inference Daemon',
      category: 'LOCAL_AI_DAEMON',
      algorithm: 'HTTP_LOCAL',
      engineKind: 'OLLAMA_NATIVE_HTTP_ENGINE',
      routeBase: '/api/engine/ollama-server',
      statusRoute: '/api/engine/ollama-server/status',
      probeRoute: '/api/engine/ollama-server/probe',
      execRoute: '/api/engine/ollama-server/exec',
      url: 'http://127.0.0.1:11434',
      host: '127.0.0.1',
      port: 11434,
      protocol: 'http',
      tls: false,
      resolvedIp: '127.0.0.1',
      ipFamily: 'IPv4',
      workingStatus: 'PENDING_PROBE',
      latencyMs: null,
      binaryPath: 'native/bin/ollama-server',
      lastProbedAt: null,
      lastError: null,
    });
  }

  public get(endpointId: string): LiveEndpointEngineRecord | null {
    return this.records.get(endpointId) || null;
  }

  public listAll(): LiveEndpointEngineRecord[] {
    return Array.from(this.records.values());
  }

  public async probeOne(endpointId: string): Promise<LiveEndpointEngineRecord | null> {
    const rec = this.records.get(endpointId);
    if (!rec) return null;

    const nowIso = new Date().toISOString();
    const probe = await probeTcpOrTls(rec.host, rec.port, rec.tls, 3200);
    rec.lastProbedAt = nowIso;
    rec.latencyMs = probe.latencyMs;

    if (probe.ok && probe.resolvedIp) {
      rec.resolvedIp = probe.resolvedIp;
      rec.ipFamily = probe.ipFamily;
      rec.workingStatus = 'ONLINE_VERIFIED';
      rec.lastError = null;
      return rec;
    }

    // Fallback: record real DNS resolution if TCP connect timed out due to remote firewall/region
    try {
      const lookup = await dns.promises.lookup(rec.host);
      rec.resolvedIp = lookup.address;
      rec.ipFamily = lookup.family === 6 ? 'IPv6' : 'IPv4';
      rec.workingStatus = 'REACHABLE_DNS';
      rec.lastError = probe.error;
    } catch (dnsErr) {
      rec.workingStatus = 'OFFLINE_OR_TIMEOUT';
      rec.lastError = probe.error || (dnsErr instanceof Error ? dnsErr.message : String(dnsErr));
    }
    return rec;
  }

  public async probeAll(concurrency = 8): Promise<{
    probedAt: string;
    totalEndpoints: number;
    onlineVerifiedCount: number;
    reachableDnsCount: number;
    miningMainnetEndpointsCount: number;
    localMiningInstancesCount: number;
    endpoints: LiveEndpointEngineRecord[];
  }> {
    const ids = Array.from(this.records.keys());
    const queue = [...ids];
    const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      while (queue.length > 0) {
        const nextId = queue.shift();
        if (!nextId) break;
        await this.probeOne(nextId);
      }
    });
    await Promise.all(workers);

    const endpoints = this.listAll();
    const summary = {
      probedAt: new Date().toISOString(),
      totalEndpoints: endpoints.length,
      onlineVerifiedCount: endpoints.filter((e) => e.workingStatus === 'ONLINE_VERIFIED').length,
      reachableDnsCount: endpoints.filter((e) => e.workingStatus === 'REACHABLE_DNS').length,
      miningMainnetEndpointsCount: endpoints.filter((e) => e.category === 'MINING_MAINNET').length,
      localMiningInstancesCount: 0,
      endpoints,
    };

    try {
      const dir = path.dirname(this.stateFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.stateFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(summary, null, 2), 'utf8');
      fs.renameSync(tmp, this.stateFile);
    } catch {
      // non-fatal persist
    }
    return summary;
  }
}
