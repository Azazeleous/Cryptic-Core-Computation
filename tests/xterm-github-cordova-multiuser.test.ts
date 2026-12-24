import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import {
  PersistentAccountRegistry,
  createOAuthState,
  consumeOAuthState,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
} from '../src/githubOAuthMultiUser.ts';
import {
  runSandboxedJavaScript,
  CordovaCliCoreRouter,
} from '../src/xtermMultiUserRouter.ts';

function readEnvPasscode(): { name: string; email: string; passcode: string } {
  const envPath = path.resolve(process.cwd(), '.env');
  const map: Record<string, string> = {};
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      map[m[1]] = val;
    }
  }
  return {
    name: map['GAIA_ADMIN_NAME'] || 'Architect Azazel',
    email: map['GAIA_ADMIN_EMAIL'] || 'machackabook@gmail.com',
    passcode: map['GAIA_ADMIN_PASSCODE'] || '',
  };
}

test('PersistentAccountRegistry persists 0600, deduplicates logins, and reloads from disk', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gaia-acct-test-'));
  const filePath = path.join(tmpDir, 'persistent_accounts.json');
  try {
    const reg = new PersistentAccountRegistry(filePath);
    const first = reg.recordVerifiedAccount({
      name: 'Architect Azazel',
      email: 'machackabook@gmail.com',
      provider: 'JSON_CREDENTIALS',
      verifiedViaHttps: false,
      verificationEndpoint: null,
      scopes: ['full-system'],
    });
    assert.equal(first.authCount, 1);

    const second = reg.recordVerifiedAccount({
      name: 'Architect Azazel',
      email: 'machackabook@gmail.com',
      provider: 'JSON_CREDENTIALS',
      verifiedViaHttps: false,
      verificationEndpoint: null,
      scopes: ['full-system', 'xterm-multiuser'],
    });
    assert.equal(second.accountId, first.accountId);
    assert.equal(second.authCount, 2);

    const stat = fs.statSync(filePath);
    assert.equal(stat.mode & 0o777, 0o600);

    // Reload in a fresh registry instance
    const reloaded = new PersistentAccountRegistry(filePath);
    const list = reloaded.listAccounts();
    assert.equal(list.length, 1);
    assert.equal(list[0].email, 'machackabook@gmail.com');
    assert.equal(list[0].authCount, 2);

    // Ensure no secret keys are ever serialized
    const raw = fs.readFileSync(filePath, 'utf8');
    assert.ok(!raw.includes('accessToken'));
    assert.ok(!raw.includes('passcode'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('runSandboxedJavaScript routes stdin/stdout safely and blocks host globals/infinite loops', () => {
  const okRes = runSandboxedJavaScript(
    'const line = stdin.readLine(); stdout.write("echo:" + line); console.log("sum", 2 + 3); 6 * 7;',
    ['hello-gaia'],
  );
  assert.equal(okRes.ok, true);
  assert.ok(okRes.stdout.includes('echo:hello-gaia'));
  assert.ok(okRes.stdout.includes('sum 5'));
  assert.ok(okRes.stdout.includes('=> 42'));

  const secRes = runSandboxedJavaScript('typeof process + ":" + typeof require');
  assert.equal(secRes.ok, true);
  assert.ok(secRes.stdout.some((line) => line.includes('undefined:undefined')));

  const timeoutRes = runSandboxedJavaScript('while (true) {}');
  assert.equal(timeoutRes.ok, false);
  assert.ok(timeoutRes.stderr.some((line) => line.toLowerCase().includes('timed out')));
});

test('CordovaCliCoreRouter scaffolds, builds SHA-256 manifest, and blocks path traversal', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gaia-cordova-test-'));
  try {
    const router = new CordovaCliCoreRouter(tmpDir);
    const principal = {
      userId: 'architect@test',
      subject: 'Architect Azazel',
      email: 'machackabook@gmail.com',
      provider: 'JSON_CREDENTIALS',
      githubAccessToken: null,
    };

    const ver = router.execute(['--version'], principal);
    assert.equal(ver.ok, true);
    assert.ok(ver.stdout.some((l) => l.includes('cordova-cli-core')));

    const traversal = router.execute(['create', '../../escape'], principal);
    assert.equal(traversal.ok, false);
    assert.ok(traversal.stderr.length > 0);

    const created = router.execute(['create', 'demoapp', 'com.cryptic.demo', 'DemoApp'], principal);
    assert.equal(created.ok, true);

    const addPlat = router.execute(['platform', 'add', 'browser'], principal);
    assert.equal(addPlat.ok, true);

    const addPlug = router.execute(['plugin', 'add', 'cordova-plugin-device'], principal);
    assert.equal(addPlug.ok, true);

    const built = router.execute(['build', 'browser'], principal);
    assert.equal(built.ok, true);
    assert.ok(built.stdout.some((l) => l.includes('sha256:')));
    assert.ok(built.stdout.some((l) => l.includes('build-manifest.json')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('GitHub OAuth state verification is single-use, nonce-bound, and origin-checked', () => {
  const wrongAttempt = createOAuthState();
  assert.equal(consumeOAuthState(wrongAttempt.state, 'wrong-nonce'), false);
  // Burned on failed attempt to prevent nonce brute-force
  assert.equal(consumeOAuthState(wrongAttempt.state, wrongAttempt.nonce), false);

  const validAttempt = createOAuthState();
  assert.equal(consumeOAuthState(validAttempt.state, validAttempt.nonce), true);
  // Single-use replay rejected
  assert.equal(consumeOAuthState(validAttempt.state, validAttempt.nonce), false);

  assert.equal(isAllowedRequestOrigin('https://evil.example'), false);

  const html = renderOAuthCallbackHtml(true);
  assert.ok(html.includes('OAUTH_AUTH_SUCCESS'));
  assert.ok(html.includes('window.location.origin'));
});

test('Live server HTTP & multi-user WebSocket /ws/xterm integration', async (t) => {
  const baseUrl = 'http://127.0.0.1:3000';
  let serverUp = false;
  try {
    const ping = await fetch(`${baseUrl}/api/auth/github/status`);
    serverUp = ping.ok;
  } catch {
    serverUp = false;
  }
  if (!serverUp) {
    t.skip('Local dev server on 127.0.0.1:3000 not running');
    return;
  }

  // 1. Unauthenticated /api/accounts/persistent & /api/xterm/exec reject with 401
  const unauthAccts = await fetch(`${baseUrl}/api/accounts/persistent`);
  assert.equal(unauthAccts.status, 401);
  const unauthExec = await fetch(`${baseUrl}/api/xterm/exec`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stdin: 'js 1+1' }),
  });
  assert.equal(unauthExec.status, 401);

  // 2. GitHub status & CSRF protection on logout & safe callback error status
  const ghStatusRes = await fetch(`${baseUrl}/api/auth/github/status`);
  assert.equal(ghStatusRes.status, 200);
  const ghStatus = (await ghStatusRes.json()) as { ok: boolean; redirectUri: string };
  assert.equal(ghStatus.ok, true);
  assert.ok(ghStatus.redirectUri.endsWith('/auth/callback'));

  const badOriginLogout = await fetch(`${baseUrl}/api/auth/github/logout`, {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
  });
  assert.equal(badOriginLogout.status, 403);

  const badCallback = await fetch(`${baseUrl}/auth/callback?code=fake&state=invalid`);
  assert.equal(badCallback.status, 400);
  const badCallbackBody = await badCallback.text();
  assert.ok(badCallbackBody.includes('OAUTH_AUTH_ERROR'));

  // 3. Authenticate with 3-line JSON credentials & verify account persistence
  const creds = readEnvPasscode();
  assert.ok(creds.passcode.length > 0, 'GAIA_ADMIN_PASSCODE must be present in .env');

  const authRes = await fetch(`${baseUrl}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'json_credentials',
      name: creds.name,
      email: creds.email,
      passcode: creds.passcode,
    }),
  });
  assert.equal(authRes.status, 200);
  const authData = (await authRes.json()) as { ok: boolean; token: string; subject: string };
  assert.equal(authData.ok, true);
  assert.equal(authData.subject, 'Architect Azazel');
  const bearer = authData.token;

  const acctsRes = await fetch(`${baseUrl}/api/accounts/persistent`, {
    headers: { Authorization: `Bearer ${bearer}` },
  });
  assert.equal(acctsRes.status, 200);
  const acctsData = (await acctsRes.json()) as {
    ok: boolean;
    accounts: Array<{ name: string; email: string | null }>;
  };
  assert.equal(acctsData.ok, true);
  assert.ok(
    acctsData.accounts.some(
      (a) => a.name === 'Architect Azazel' && a.email === 'machackabook@gmail.com',
    ),
  );

  // 4. Authenticated HTTP /api/xterm/exec auto-JS & Cordova CLI & accounts
  const execJsRes = await fetch(`${baseUrl}/api/xterm/exec`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify({ stdin: '[10, 20, 30].reduce((a, b) => a + b, 0)' }),
  });
  assert.equal(execJsRes.status, 200);
  const execJsData = (await execJsRes.json()) as {
    ok: boolean;
    result: { router: string; stdout: string[] };
  };
  assert.equal(execJsData.ok, true);
  assert.ok(execJsData.result.stdout.includes('=> 60'));

  // 5. Multi-user WebSocket /ws/xterm broadcast verification (2 concurrent clients)
  const connectAndAuth = () =>
    new Promise<{ ws: WebSocket; frames: Array<Record<string, unknown>> }>((resolve, reject) => {
      const frames: Array<Record<string, unknown>> = [];
      const ws = new WebSocket('ws://127.0.0.1:3000/ws/xterm');
      const timer = setTimeout(() => reject(new Error('WS ready timeout')), 5000);
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'auth', token: bearer, roomId: '#global-core' }));
      });
      ws.on('message', (raw) => {
        const parsed = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
        frames.push(parsed);
        if (parsed.type === 'ready') {
          clearTimeout(timer);
          resolve({ ws, frames });
        }
      });
      ws.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

  const c1 = await connectAndAuth();
  const c2 = await connectAndAuth();

  try {
    // Wait briefly for presence broadcast on c1
    await new Promise((r) => setTimeout(r, 120));
    assert.ok(
      c1.frames.some((f) => f.type === 'presence' && f.event === 'user:joined'),
      'Client 1 should receive presence user:joined when Client 2 joins',
    );

    // Send JS stdin from Client 1 -> verify BOTH Client 1 & Client 2 receive stdout "=> 6"
    const waitForIo = (client: { frames: Array<Record<string, unknown>> }, needle: string) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const started = Date.now();
        const check = () => {
          const hit = client.frames.find(
            (f) =>
              f.type === 'io' &&
              Array.isArray(f.stdout) &&
              (f.stdout as string[]).some((line) => line.includes(needle)),
          );
          if (hit) return resolve(hit);
          if (Date.now() - started > 4000) return reject(new Error(`Timeout waiting for io "${needle}"`));
          setTimeout(check, 40);
        };
        check();
      });

    c1.ws.send(JSON.stringify({ type: 'stdin', data: 'js [1,2,3].reduce((a,b)=>a+b,0)' }));
    const [io1, io2] = await Promise.all([waitForIo(c1, '=> 6'), waitForIo(c2, '=> 6')]);
    assert.equal(io1.router, 'JAVASCRIPT');
    assert.equal(io2.router, 'JAVASCRIPT');

    // Send Cordova CLI command from Client 2 -> verify Client 1 receives broadcast
    c2.ws.send(JSON.stringify({ type: 'stdin', data: 'cordova --version' }));
    const cordovaBroadcast = await waitForIo(c1, 'cordova-cli-core');
    assert.equal(cordovaBroadcast.router, 'CORDOVA');
  } finally {
    c1.ws.close();
    c2.ws.close();
  }
});

import {
  executeToolchainPacket,
  getToolchainPacketSource,
  inspectAllToolchainPackets,
} from '../src/runtime/toolchainPackets.ts';

test('Embedded Toolchain Packets (gh, gauth, node, git, npm, agy, ollama) verify SHA-256 and block unsafe subcommands', async () => {
  const packets = await inspectAllToolchainPackets();
  const ids = packets.map((p) => p.id).sort();
  assert.deepEqual(ids, ['agy', 'gauth', 'gh', 'git', 'node', 'npm', 'ollama']);

  for (const pkt of packets) {
    assert.ok(pkt.sourceSha256.length === 64, `${pkt.id} must have a 64-char SHA-256 source digest`);
    const src = getToolchainPacketSource(pkt.id);
    assert.equal(src.ok, true);
    assert.equal(src.sha256, pkt.sourceSha256);
    assert.ok((src.code || '').length > 200);
  }

  // Real installed host binaries (node, git, npm) must execute safely
  const nodeRes = await executeToolchainPacket('node', ['--version'], {
    subject: 'Architect Azazel',
    runJsSandbox: (c) => runSandboxedJavaScript(c),
  });
  assert.equal(nodeRes.ok, true);
  assert.ok(nodeRes.stdout.some((l) => l.includes(process.version)));

  const nodeEvalRes = await executeToolchainPacket('node', ['-e', '21 * 2'], {
    subject: 'Architect Azazel',
    runJsSandbox: (c) => runSandboxedJavaScript(c),
  });
  assert.equal(nodeEvalRes.ok, true);
  assert.ok(nodeEvalRes.stdout.includes('=> 42'));

  const gitVer = await executeToolchainPacket('git', ['--version'], { subject: 'Architect Azazel' });
  assert.equal(gitVer.ok, true);
  assert.ok(gitVer.stdout.some((l) => l.toLowerCase().includes('git version')));

  // Destructive git & npm subcommands MUST be blocked fail-closed
  const gitBlocked = await executeToolchainPacket('git', ['push', '--force'], { subject: 'Architect Azazel' });
  assert.equal(gitBlocked.ok, false);
  const npmBlocked = await executeToolchainPacket('npm', ['install', 'evil-pkg'], { subject: 'Architect Azazel' });
  assert.equal(npmBlocked.ok, false);

  // Embedded gh, gauth, agy packets execute cleanly
  const ghVer = await executeToolchainPacket('gh', ['--version'], { subject: 'Architect Azazel' });
  assert.equal(ghVer.ok, true);
  assert.ok(ghVer.stdout.some((l) => l.includes('ghCliPacket.ts')));

  const gauthSrc = await executeToolchainPacket('gauth', ['source'], { subject: 'Architect Azazel' });
  assert.equal(gauthSrc.ok, true);
  assert.ok(gauthSrc.stdout.some((l) => l.includes('https://www.googleapis.com/oauth2/v3/userinfo')));

  const agyRes = await executeToolchainPacket('agy', ['verify'], { subject: 'Architect Azazel' });
  assert.equal(agyRes.ok, true);
  assert.ok(agyRes.stdout.some((l) => l.includes('Packets Available:')));
});

test('Live server toolchain, packet source, direct gh cli-login validation, and multi-account instance switching', async (t) => {
  const baseUrl = 'http://127.0.0.1:3000';
  let serverUp = false;
  try {
    const ping = await fetch(`${baseUrl}/api/auth/github/status`);
    serverUp = ping.ok;
  } catch {
    serverUp = false;
  }
  if (!serverUp) {
    t.skip('Local dev server on 127.0.0.1:3000 not running');
    return;
  }

  // Unauthenticated toolchain & source routes must return 401
  assert.equal((await fetch(`${baseUrl}/api/runtime/toolchain`)).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/runtime/packets/gh/source`)).status, 401);

  // Invalid GitHub PAT on cli-login must be rejected (400/401)
  const badPat = await fetch(`${baseUrl}/api/auth/github/cli-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: 'short' }),
  });
  assert.equal(badPat.status, 400);

  // Authenticate via 3-line JSON credentials
  const creds = readEnvPasscode();
  const authRes = await fetch(`${baseUrl}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'json_credentials',
      name: creds.name,
      email: creds.email,
      passcode: creds.passcode,
    }),
  });
  assert.equal(authRes.status, 200);
  const authData = (await authRes.json()) as { token: string; account: { accountId: string } };
  const headers = { Authorization: `Bearer ${authData.token}`, 'Content-Type': 'application/json' };

  // Fetch all 7 live toolchain packets
  const tcRes = await fetch(`${baseUrl}/api/runtime/toolchain`, { headers });
  assert.equal(tcRes.status, 200);
  const tcData = (await tcRes.json()) as { ok: boolean; packets: Array<{ id: string; sourceSha256: string }> };
  assert.equal(tcData.ok, true);
  assert.equal(tcData.packets.length, 7);

  // Fetch linked Google Auth CLI & gh CLI source code
  const gauthSourceRes = await fetch(`${baseUrl}/api/runtime/packets/gauth/source`, { headers });
  assert.equal(gauthSourceRes.status, 200);
  const gauthSource = (await gauthSourceRes.json()) as { ok: boolean; sourceFile: string; code: string };
  assert.equal(gauthSource.ok, true);
  assert.equal(gauthSource.sourceFile, 'src/runtime/googleAuthCliPacket.ts');
  assert.ok(gauthSource.code.includes('https://www.googleapis.com/oauth2/v3/userinfo'));

  // Switch active persistent multi-account instance
  const switchRes = await fetch(`${baseUrl}/api/accounts/active`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ accountId: authData.account.accountId }),
  });
  assert.equal(switchRes.status, 200);
  const switchData = (await switchRes.json()) as { ok: boolean; activeAccountId: string };
  assert.equal(switchData.ok, true);
  assert.equal(switchData.activeAccountId, authData.account.accountId);

  // Execute embedded packets through /api/xterm/exec
  for (const [cmd, expected] of [
    ['toolchain', 'Self-Sustaining Embedded Toolchain Packets'],
    ['gh --version', 'ghCliPacket.ts'],
    ['gauth source', 'googleAuthCliPacket.ts'],
    ['node --version', process.version],
    ['git --version', 'git version'],
    ['npm --version', 'npm v'],
    ['agy verify', 'Antigravity Embedded Harness'],
  ]) {
    const execRes = await fetch(`${baseUrl}/api/xterm/exec`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ stdin: cmd }),
    });
    assert.equal(execRes.status, 200, `Command '${cmd}' should return 200`);
    const execData = (await execRes.json()) as { ok: boolean; result: { stdout: string[] } };
    assert.equal(execData.ok, true, `Command '${cmd}' should succeed`);
    assert.ok(
      execData.result.stdout.some((line) => line.includes(expected)),
      `Command '${cmd}' stdout should contain '${expected}'`,
    );
  }
});
