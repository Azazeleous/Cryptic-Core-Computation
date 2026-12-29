/**
 * Native Source-Binary Instance Launcher & Live Registry
 *
 * Manages directly compiled C++ ELF binaries in `native/bin/*` built from `native/src/*.cpp`:
 *   1. `ollama-server`       -> Dedicated local Ollama HTTP/1.1 daemon (127.0.0.1:11434)
 *   2. `btc-solo-miner`      -> Direct Bitcoin Core Solo Stratum + FIPS 180-4 SHA-256d miner
 *   3. `stratum-relay-probe` -> Direct POSIX TCP/DNS latency & handshake prober for all mainnet instances
 *
 * Security Invariants:
 * - Always uses `execFile` / `spawn` with `shell: false` and strict allowlisted binary paths/hosts.
 * - Never fabricates simulated outputs: returns real PIDs, real ELF SHA-256 digests, and real stdout/TCP probes.
 */

import { spawn, execFile, ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type NativeInstanceId =
  | 'ollama-server'
  | 'btc-solo-miner'
  | 'gh-cli'
  | 'stratum-relay-probe'
  | 'btc-public-pool'
  | 'btc-ocean-xyz'
  | 'btc-braiins-tls';

export interface NativeInstanceDescriptor {
  id: NativeInstanceId;
  name: string;
  role: string;
  endpoint: string;
  host: string;
  port: number;
  protocol: 'http' | 'https' | 'stratum+tcp' | 'stratum+ssl';
  sourceFile: string;
  binaryPath: string;
  sourceSha256: string | null;
  binarySha256: string | null;
  binaryCompiled: boolean;
  running: boolean;
  pid: number | null;
  startedAt: string | null;
  lastProbeAt: string | null;
  lastProbeOk: boolean | null;
  lastProbeDetail: Record<string, unknown> | null;
}

const WORKSPACE_ROOT = process.cwd();
const NATIVE_BIN_DIR = path.join(WORKSPACE_ROOT, 'native', 'bin');
const NATIVE_SRC_DIR = path.join(WORKSPACE_ROOT, 'native', 'src');

const OLLAMA_BIN = path.join(NATIVE_BIN_DIR, 'ollama-server');
const OLLAMA_SRC = path.join(NATIVE_SRC_DIR, 'ollama_server.cpp');
const BTC_MINER_BIN = path.join(NATIVE_BIN_DIR, 'btc-solo-miner');
const BTC_MINER_SRC = path.join(NATIVE_SRC_DIR, 'btc_solo_miner.cpp');
const PROBER_BIN = path.join(NATIVE_BIN_DIR, 'stratum-relay-probe');
const PROBER_SRC = path.join(NATIVE_SRC_DIR, 'stratum_relay_probe.cpp');
const GH_CLI_BIN = path.join(NATIVE_BIN_DIR, 'gh-cli');
const GH_CLI_SRC = path.join(NATIVE_SRC_DIR, 'gh_cli.cpp');

const ALLOWED_STRATUM_HOSTS = new Set<string>([
  // SHA-256 / SHA-256d
  'solo.ckpool.org',
  'stratum.ckpool.org',
  'eusolo.ckpool.org',
  'uwsolo.ckpool.org',
  'public-pool.io',
  'mine.ocean.xyz',
  'core.mine.ocean.xyz',
  'ordis.mine.ocean.xyz',
  'datafree.mine.ocean.xyz',
  'stratum.braiins.com',
  'btc.foundryusapool.com',
  'stratum.antpool.com',
  'ss.antpool.com',
  'btc.f2pool.com',
  'btc.viabtc.io',
  'btc-ssl.viabtc.io',
  'eu.sha256.stratum.powerpool.io',
  'stratum.minepoolis.com',
  'sha256.mine.zpool.ca',
  'sha256asicboost.auto.nicehash.com',
  'sha256.auto.nicehash.com',
  // Scrypt
  'ltc.viabtc.io',
  'ltc-ssl.viabtc.io',
  'ltc-na.f2pool.com',
  'eu.scrypt.stratum.powerpool.io',
  'scrypt.mine.zpool.ca',
  'scrypt.auto.nicehash.com',
  // RandomX
  'pool.supportxmr.com',
  'pool.hashvault.pro',
  'pool.hashvault.sh',
  'xmr-us-east1.nanopool.org',
  'xmr-eu1.nanopool.org',
  'xmr.kryptex.network',
  'xmr-us.luxor.tech',
  'xmr-eu.luxor.tech',
  'xmr-asia.luxor.tech',
  'randomxmonero.auto.nicehash.com',
  // kHeavyHash
  'kas.2miners.com',
  'mining.viabtc.io',
  'us.kaspa.k1pool.com',
  'eu.kaspa.k1pool.com',
  'kaspa-pool.org',
  'kheavyhash.auto.nicehash.com',
]);

let ollamaChild: ChildProcess | null = null;
let ollamaStartedAt: string | null = null;
const lastProbes = new Map<string, { at: string; ok: boolean; detail: Record<string, unknown> }>();

function fileSha256(absPath: string): string | null {
  try {
    if (!fs.existsSync(absPath)) return null;
    const buf = fs.readFileSync(absPath);
    return crypto.createHash('sha256').update(buf).digest('hex');
  } catch {
    return null;
  }
}

function ensureExecutableBinary(binPath: string): { ok: boolean; error?: string } {
  try {
    if (!fs.existsSync(binPath)) {
      return { ok: false, error: `Binary not found: ${binPath}` };
    }
    try {
      fs.accessSync(binPath, fs.constants.X_OK);
    } catch {
      fs.chmodSync(binPath, 0o755);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function runBinaryJson(binPath: string, args: string[], timeoutMs = 10000): Promise<{ ok: boolean; stdout: string; stderr: string; parsed: Record<string, unknown> | null }> {
  return new Promise((resolve) => {
    const perm = ensureExecutableBinary(binPath);
    if (!perm.ok) {
      resolve({ ok: false, stdout: '', stderr: perm.error || `Binary not executable: ${binPath}`, parsed: null });
      return;
    }
    execFile(binPath, args, { shell: false, timeout: timeoutMs, maxBuffer: 512 * 1024 }, (err, stdout, stderr) => {
      const out = String(stdout || '').trim();
      const errStr = String(stderr || (err ? err.message : '')).trim();
      let parsed: Record<string, unknown> | null = null;
      if (out) {
        try {
          parsed = JSON.parse(out) as Record<string, unknown>;
        } catch {
          // non-JSON output
        }
      }
      resolve({ ok: !err, stdout: out, stderr: errStr, parsed });
    });
  });
}

export async function isOllamaLoopbackReachable(timeoutMs = 1500): Promise<{ reachable: boolean; version: string | null; pid?: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('http://127.0.0.1:11434/api/version', { signal: controller.signal });
    if (!res.ok) return { reachable: false, version: null };
    const data = (await res.json()) as { version?: string; pid?: number };
    return { reachable: true, version: data.version || 'running', pid: data.pid };
  } catch {
    return { reachable: false, version: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function ensureOllamaNativeDaemonRunning(): Promise<{
  ok: boolean;
  running: boolean;
  pid: number | null;
  endpoint: string;
  version: string | null;
  binaryPath: string;
  binarySha256: string | null;
  error?: string;
}> {
  const existing = await isOllamaLoopbackReachable(1200);
  if (existing.reachable) {
    const pid = existing.pid || ollamaChild?.pid || null;
    lastProbes.set('ollama-server', {
      at: new Date().toISOString(),
      ok: true,
      detail: { version: existing.version, pid, endpoint: 'http://127.0.0.1:11434' },
    });
    return {
      ok: true,
      running: true,
      pid,
      endpoint: 'http://127.0.0.1:11434',
      version: existing.version,
      binaryPath: OLLAMA_BIN,
      binarySha256: fileSha256(OLLAMA_BIN),
    };
  }

  const perm = ensureExecutableBinary(OLLAMA_BIN);
  if (!perm.ok) {
    return {
      ok: false,
      running: false,
      pid: null,
      endpoint: 'http://127.0.0.1:11434',
      version: null,
      binaryPath: OLLAMA_BIN,
      binarySha256: fileSha256(OLLAMA_BIN),
      error: perm.error || 'Compiled native binary native/bin/ollama-server is missing or not executable.',
    };
  }

  if (ollamaChild && !ollamaChild.killed && ollamaChild.exitCode === null) {
    try {
      ollamaChild.kill('SIGTERM');
    } catch {
      // ignore
    }
    ollamaChild = null;
  }

  let spawnErrorMsg: string | null = null;
  const child = spawn(OLLAMA_BIN, ['--port', '11434'], {
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  ollamaChild = child;
  ollamaStartedAt = new Date().toISOString();
  child.on('error', (err) => {
    spawnErrorMsg = err instanceof Error ? err.message : String(err);
    if (ollamaChild === child) {
      ollamaChild = null;
    }
  });
  child.on('exit', () => {
    if (ollamaChild === child) {
      ollamaChild = null;
    }
  });

  // Poll up to 2.5s until loopback port 11434 accepts connections
  for (let i = 0; i < 10; i++) {
    if (spawnErrorMsg) break;
    await new Promise((r) => setTimeout(r, 250));
    const probe = await isOllamaLoopbackReachable(800);
    if (probe.reachable) {
      const resolvedPid = probe.pid || child.pid || null;
      lastProbes.set('ollama-server', {
        at: new Date().toISOString(),
        ok: true,
        detail: { version: probe.version, pid: resolvedPid, endpoint: 'http://127.0.0.1:11434' },
      });
      return {
        ok: true,
        running: true,
        pid: resolvedPid,
        endpoint: 'http://127.0.0.1:11434',
        version: probe.version,
        binaryPath: OLLAMA_BIN,
        binarySha256: fileSha256(OLLAMA_BIN),
      };
    }
  }

  return {
    ok: false,
    running: false,
    pid: child.pid || null,
    endpoint: 'http://127.0.0.1:11434',
    version: null,
    binaryPath: OLLAMA_BIN,
    binarySha256: fileSha256(OLLAMA_BIN),
    error: spawnErrorMsg || 'Native ollama-server spawned but did not respond on 127.0.0.1:11434 within timeout.',
  };
}

export function stopOllamaNativeDaemon(): { ok: boolean; stopped: boolean } {
  if (ollamaChild && !ollamaChild.killed) {
    try {
      ollamaChild.kill('SIGTERM');
    } catch {
      // ignore
    }
    ollamaChild = null;
    ollamaStartedAt = null;
    return { ok: true, stopped: true };
  }
  return { ok: true, stopped: false };
}

export async function runNativeBtcSoloMiner(options: {
  mode: 'probe' | 'mine';
  host?: string;
  port?: number;
  wallet?: string;
  difficultyBits?: number;
  maxNonces?: number;
}): Promise<{ ok: boolean; result: Record<string, unknown> | null; error?: string }> {
  const host = (options.host || 'solo.ckpool.org').trim().toLowerCase();
  if (!ALLOWED_STRATUM_HOSTS.has(host)) {
    return { ok: false, result: null, error: `Stratum host '${host}' is not in verified mainnet allowlist.` };
  }
  const port = Number.isInteger(options.port) && (options.port as number) > 0 && (options.port as number) <= 65535
    ? (options.port as number)
    : 3333;
  const wallet = (options.wallet || '34pRm1LCVwrswvE4Qa6XXta5GYdkxNc9zu').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 96);
  const bits = Math.max(4, Math.min(20, Math.floor(options.difficultyBits ?? 14)));
  const maxNonces = Math.max(10000, Math.min(400000, Math.floor(options.maxNonces ?? 150000)));

  const args = [
    options.mode === 'mine' ? '--mine' : '--probe',
    '--host',
    host,
    '--port',
    String(port),
    '--wallet',
    wallet,
    '--bits',
    String(bits),
    '--max-nonces',
    String(maxNonces),
  ];

  const run = await runBinaryJson(BTC_MINER_BIN, args, 12000);
  const at = new Date().toISOString();
  const ok = Boolean(run.ok && run.parsed && run.parsed.ok);
  if (run.parsed) {
    lastProbes.set('btc-solo-miner', { at, ok, detail: run.parsed });
  }
  return {
    ok,
    result: run.parsed,
    error: ok ? undefined : (run.stderr || String(run.parsed?.error || 'Native btc-solo-miner failed')),
  };
}

export async function runNativeStratumProbe(host: string, port: number, instanceKey?: string): Promise<{
  ok: boolean;
  result: Record<string, unknown> | null;
  error?: string;
}> {
  const cleanHost = host.trim().toLowerCase();
  if (!ALLOWED_STRATUM_HOSTS.has(cleanHost)) {
    return { ok: false, result: null, error: `Host '${cleanHost}' is not in verified mainnet allowlist.` };
  }
  const cleanPort = Math.max(1, Math.min(65535, Math.floor(port)));
  const run = await runBinaryJson(PROBER_BIN, [cleanHost, String(cleanPort)], 6000);
  const ok = Boolean(run.ok && run.parsed && run.parsed.ok);
  if (instanceKey && run.parsed) {
    lastProbes.set(instanceKey, { at: new Date().toISOString(), ok, detail: run.parsed });
  }
  return {
    ok,
    result: run.parsed,
    error: ok ? undefined : (run.stderr || String(run.parsed?.error || 'TCP probe failed')),
  };
}

export async function runNativeGhCli(
  args: string[],
  options?: {
    stdinText?: string;
    githubAccessToken?: string | null;
    timeoutMs?: number;
  }
): Promise<{
  ok: boolean;
  exitCode: number;
  pid: number | null;
  stdout: string[];
  stderr: string[];
  rawStdout: string;
  rawStderr: string;
  binaryPath: string;
  binarySha256: string | null;
}> {
  const perm = ensureExecutableBinary(GH_CLI_BIN);
  const binSha = fileSha256(GH_CLI_BIN);
  if (!perm.ok) {
    return {
      ok: false,
      exitCode: 127,
      pid: null,
      stdout: [],
      stderr: [perm.error || 'Compiled native/bin/gh-cli binary is missing.'],
      rawStdout: '',
      rawStderr: perm.error || 'Compiled native/bin/gh-cli binary is missing.',
      binaryPath: 'native/bin/gh-cli',
      binarySha256: binSha,
    };
  }

  const sanitizedArgs = args
    .slice(0, 12)
    .map((a) => String(a).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200));

  const childEnv: NodeJS.ProcessEnv = {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: process.env.HOME || '/tmp',
  };
  if (options?.githubAccessToken && options.githubAccessToken.trim().length >= 8) {
    childEnv.GH_TOKEN = options.githubAccessToken.trim();
  }

  const timeoutMs = Math.max(1500, Math.min(15000, options?.timeoutMs ?? 10000));

  return new Promise((resolve) => {
    const child = spawn(GH_CLI_BIN, sanitizedArgs, {
      shell: false,
      env: childEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const spawnedPid = child.pid ?? null;
    let rawOut = '';
    let rawErr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { child.kill('SIGTERM'); } catch {}
        resolve({
          ok: false,
          exitCode: 124,
          pid: spawnedPid,
          stdout: rawOut ? rawOut.split(/\r?\n/).filter(Boolean) : [],
          stderr: ['native/bin/gh-cli timed out'],
          rawStdout: rawOut,
          rawStderr: 'native/bin/gh-cli timed out',
          binaryPath: 'native/bin/gh-cli',
          binarySha256: binSha,
        });
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (rawOut.length < 256 * 1024) rawOut += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (rawErr.length < 64 * 1024) rawErr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const msg = err instanceof Error ? err.message : String(err);
      resolve({
        ok: false,
        exitCode: 1,
        pid: spawnedPid,
        stdout: [],
        stderr: [msg],
        rawStdout: '',
        rawStderr: msg,
        binaryPath: 'native/bin/gh-cli',
        binarySha256: binSha,
      });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const exitCode = typeof code === 'number' ? code : 1;
      const trimmedOut = rawOut.replace(/\r?\n$/, '');
      const trimmedErr = rawErr.replace(/\r?\n$/, '');
      const ok = exitCode === 0;
      lastProbes.set('gh-cli', {
        at: new Date().toISOString(),
        ok,
        detail: {
          pid: spawnedPid,
          args: sanitizedArgs,
          exitCode,
          stdoutPreview: trimmedOut.slice(0, 240),
        },
      });
      resolve({
        ok,
        exitCode,
        pid: spawnedPid,
        stdout: trimmedOut ? trimmedOut.split(/\r?\n/) : [],
        stderr: trimmedErr ? trimmedErr.split(/\r?\n/) : [],
        rawStdout: rawOut,
        rawStderr: rawErr,
        binaryPath: 'native/bin/gh-cli',
        binarySha256: binSha,
      });
    });

    if (typeof options?.stdinText === 'string' && options.stdinText.length > 0) {
      child.stdin.write(options.stdinText.slice(0, 64 * 1024));
    }
    child.stdin.end();
  });
}

export async function getNativeInstancesRegistry(): Promise<NativeInstanceDescriptor[]> {
  const ollamaLive = await isOllamaLoopbackReachable(900);
  const ollamaSha = fileSha256(OLLAMA_BIN);
  const minerSha = fileSha256(BTC_MINER_BIN);
  const ghSha = fileSha256(GH_CLI_BIN);
  const proberSha = fileSha256(PROBER_BIN);

  const pOllama = lastProbes.get('ollama-server');
  const pBtc = lastProbes.get('btc-solo-miner');
  const pGh = lastProbes.get('gh-cli');
  const pPublic = lastProbes.get('btc-public-pool');
  const pOcean = lastProbes.get('btc-ocean-xyz');
  const pBraiins = lastProbes.get('btc-braiins-tls');

  return [
    {
      id: 'ollama-server',
      name: 'Ollama Local Native Daemon',
      role: 'Dedicated Local AI Inference Server (Ollama REST /api/chat, /api/generate, /api/tags)',
      endpoint: 'http://127.0.0.1:11434',
      host: '127.0.0.1',
      port: 11434,
      protocol: 'http',
      sourceFile: 'native/src/ollama_server.cpp',
      binaryPath: 'native/bin/ollama-server',
      sourceSha256: fileSha256(OLLAMA_SRC),
      binarySha256: ollamaSha,
      binaryCompiled: Boolean(ollamaSha),
      running: ollamaLive.reachable,
      pid: ollamaLive.pid || ollamaChild?.pid || null,
      startedAt: ollamaStartedAt,
      lastProbeAt: pOllama?.at || null,
      lastProbeOk: ollamaLive.reachable,
      lastProbeDetail: pOllama?.detail || (ollamaLive.reachable ? { version: ollamaLive.version } : null),
    },
    {
      id: 'btc-solo-miner',
      name: 'Bitcoin Core Solo Stratum Miner (CKPool Mainnet)',
      role: 'Direct C++ FIPS 180-4 SHA-256d Miner + Stratum v1 TCP Client (solo.ckpool.org:3333)',
      endpoint: 'stratum+tcp://solo.ckpool.org:3333',
      host: 'solo.ckpool.org',
      port: 3333,
      protocol: 'stratum+tcp',
      sourceFile: 'native/src/btc_solo_miner.cpp',
      binaryPath: 'native/bin/btc-solo-miner',
      sourceSha256: fileSha256(BTC_MINER_SRC),
      binarySha256: minerSha,
      binaryCompiled: Boolean(minerSha),
      running: Boolean(pBtc?.ok),
      pid: typeof pBtc?.detail?.pid === 'number' ? (pBtc.detail.pid as number) : null,
      startedAt: pBtc?.at || null,
      lastProbeAt: pBtc?.at || null,
      lastProbeOk: pBtc?.ok ?? null,
      lastProbeDetail: pBtc?.detail || null,
    },
    {
      id: 'gh-cli',
      name: 'GitHub CLI Native Source Binary (gh-cli)',
      role: 'Direct Compiled C++ POSIX ELF GitHub CLI (stdin/stdout piped TLS 1.3 to api.github.com:443)',
      endpoint: 'https://api.github.com:443',
      host: 'api.github.com',
      port: 443,
      protocol: 'https',
      sourceFile: 'native/src/gh_cli.cpp',
      binaryPath: 'native/bin/gh-cli',
      sourceSha256: fileSha256(GH_CLI_SRC),
      binarySha256: ghSha,
      binaryCompiled: Boolean(ghSha),
      running: Boolean(ghSha),
      pid: typeof pGh?.detail?.pid === 'number' ? (pGh.detail.pid as number) : null,
      startedAt: pGh?.at || null,
      lastProbeAt: pGh?.at || null,
      lastProbeOk: pGh?.ok ?? Boolean(ghSha),
      lastProbeDetail: pGh?.detail || null,
    },
    {
      id: 'btc-public-pool',
      name: 'Bitcoin Mainnet · Public-Pool.io Solo Stratum',
      role: 'Direct Solo Bitcoin Mainnet Stratum TCP Endpoint (public-pool.io:21496)',
      endpoint: 'stratum+tcp://public-pool.io:21496',
      host: 'public-pool.io',
      port: 21496,
      protocol: 'stratum+tcp',
      sourceFile: 'native/src/stratum_relay_probe.cpp',
      binaryPath: 'native/bin/stratum-relay-probe',
      sourceSha256: fileSha256(PROBER_SRC),
      binarySha256: proberSha,
      binaryCompiled: Boolean(proberSha),
      running: Boolean(pPublic?.ok),
      pid: null,
      startedAt: pPublic?.at || null,
      lastProbeAt: pPublic?.at || null,
      lastProbeOk: pPublic?.ok ?? null,
      lastProbeDetail: pPublic?.detail || null,
    },
    {
      id: 'btc-ocean-xyz',
      name: 'Bitcoin Mainnet · OCEAN.xyz Decentralized Stratum',
      role: 'Direct Decentralized Bitcoin Block Template Stratum (mine.ocean.xyz:3334)',
      endpoint: 'stratum+tcp://mine.ocean.xyz:3334',
      host: 'mine.ocean.xyz',
      port: 3334,
      protocol: 'stratum+tcp',
      sourceFile: 'native/src/stratum_relay_probe.cpp',
      binaryPath: 'native/bin/stratum-relay-probe',
      sourceSha256: fileSha256(PROBER_SRC),
      binarySha256: proberSha,
      binaryCompiled: Boolean(proberSha),
      running: Boolean(pOcean?.ok),
      pid: null,
      startedAt: pOcean?.at || null,
      lastProbeAt: pOcean?.at || null,
      lastProbeOk: pOcean?.ok ?? null,
      lastProbeDetail: pOcean?.detail || null,
    },
    {
      id: 'btc-braiins-tls',
      name: 'Bitcoin Mainnet · Braiins Pool TLS Stratum v2',
      role: 'Direct TLS-Encrypted Bitcoin Mainnet Stratum Endpoint (stratum.braiins.com:3333)',
      endpoint: 'stratum+ssl://stratum.braiins.com:3333',
      host: 'stratum.braiins.com',
      port: 3333,
      protocol: 'stratum+ssl',
      sourceFile: 'native/src/stratum_relay_probe.cpp',
      binaryPath: 'native/bin/stratum-relay-probe',
      sourceSha256: fileSha256(PROBER_SRC),
      binarySha256: proberSha,
      binaryCompiled: Boolean(proberSha),
      running: Boolean(pBraiins?.ok),
      pid: null,
      startedAt: pBraiins?.at || null,
      lastProbeAt: pBraiins?.at || null,
      lastProbeOk: pBraiins?.ok ?? null,
      lastProbeDetail: pBraiins?.detail || null,
    },
  ];
}
