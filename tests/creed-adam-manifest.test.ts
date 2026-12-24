/**
 * GAIA / ADAM — Creed of Admittance Verification Suite (TDOC: adam-gate-admission-0001)
 * Exercises Express 5 route safety, all five predicates (A, C, V, B, P) across
 * PASS / FAIL / NOT_VERIFIED states, duplicate evaluationId protection, secret redaction,
 * append-only Ed25519 + BLAKE2b-256 anchor chain verification, and Crystalline 7-gate suite.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import {
  CreedAdmittanceService,
  DuplicateEvaluationIdError,
  computeAdmissionDecision,
} from '../src/creedAdmittance.ts';
import { CrystallineAdmissionEngine } from '../src/crystallineAdmissionEngine.ts';
import {
  ADAM_AUTHORITY_NUMERAL,
  ADAM_GATE_ADMISSION_MANIFEST_SCHEMA,
  ADAM_MANIFEST_TDOC,
  AdamManifestRegistry,
  collectLiveCapacityMetrics,
  evaluateAuthorizationPredicate,
  evaluateBoundaryPredicate,
  evaluateCapacityPredicate,
  evaluateGodNetworkGate,
  evaluateProvenancePrivacyPredicate,
  evaluateVerificationPredicate,
  scanAndRedactSecrets,
  sha256Canonical,
} from '../src/adamGateAdmissionManifest.ts';

function buildIsolatedStack() {
  const creed = new CreedAdmittanceService();
  const crystalline = new CrystallineAdmissionEngine();
  const registry = new AdamManifestRegistry(creed, crystalline);
  return { creed, crystalline, registry };
}

function buildFullPassFixtures(crystalline: CrystallineAdmissionEngine, functionId: string, branchId: string, tokenId: string) {
  const now = Date.now();
  const attestationPayload = {
    tokenId,
    subject: 'operator@gaia.local',
    functionId,
    branchId,
    issuedAt: new Date(now).toISOString(),
  };
  const capSig = crystalline.signingService.signCanonical(attestationPayload);
  const inputPayload = { action: 'verify-gate', functionId, branchId, nonce: tokenId };
  const inputSha256 = sha256Canonical(inputPayload);
  const inputSig = crystalline.signingService.signCanonical(inputPayload);

  return {
    authorization: {
      principal: {
        authenticated: true,
        subject: 'operator@gaia.local',
        authMethod: 'PASSCODE',
        expiresAt: now + 3_600_000,
      },
      device: {
        deviceId: 'node-nexus-alpha-01',
        dhcpStaticLease: '10.42.0.29',
        tailscaleDeviceKey: 'nodekey:a1b2c3d4e5f60718293a4b5c6d7e8f90',
        enrolled: true,
        expectedTags: ['tag:gaia-operator', 'tag:enclave'],
        actualTags: ['tag:gaia-operator', 'tag:enclave', 'tag:prod'],
      },
      capability: {
        tokenId,
        signedAttestation: capSig,
        attestationPayload,
        grantedFunctionId: functionId,
        grantedBranchId: branchId,
        expiresAt: now + 3_600_000,
      },
      godNetworkGate: evaluateGodNetworkGate('local.creed.evaluate'),
      quarantined: false,
    },
    capacityProvider: {
      getCpuLoad: () => ({ cpuLoad: 0.14, rawLoadAvg1m: 1.12, cpuCount: 8, source: 'test-os-probe' }),
      getFreeMemMB: () => ({ freeMemMB: 2048, totalMemMB: 4096, source: 'test-os-probe' }),
      getEntropyBits: () => ({ entropyBits: 256, source: 'test-kernel-entropy' }),
      getWorkerSlotsFree: () => ({ workerSlotsFree: 6, source: 'test-worker-pool' }),
      getVaultFreeMB: () => ({ vaultFreeMB: 65536, source: 'test-statfs' }),
      getWriteQuotaRemaining: () => ({ writeQuotaRemaining: 9500, source: 'test-ledger-quota' }),
      measuredAt: new Date(now).toISOString(),
      maxFreshnessMs: 10_000,
    },
    verification: {
      inputPayload,
      expectedInputSha256: inputSha256,
      signature: inputSig,
      previousLedgerRoot: crystalline.getTdocHeadHash(),
      expectedRulesetHash: crystalline.getPolicyHash(),
    },
    boundary: {
      executionHost: 'gaia-enclave-01',
      trustedHostsAllowlist: ['gaia-enclave-01', 'localhost'],
      hostTrusted: true,
      networkZone: 'DMZ-ENCLAVE-A',
      vlan: 'VLAN-1042',
      sandboxIsolationId: 'SBX-ADAM-01',
      permittedDestinations: ['127.0.0.1:8785', 'localhost:3000'],
      requestedDestination: '127.0.0.1:8785',
      crossZoneRestricted: true,
      publicExposureRestricted: true,
    },
    provenancePrivacy: {
      sideChannelAssessed: true,
      sideChannelClosed: true,
      sideChannelDetail: 'Constant-time HMAC comparison & zero external telemetry egress verified.',
    },
  };
}

// ---------------------------------------------------------------------------
// Gate 5: Express 5 Route Registration & HAMK-100 Safe Proxy Tests
// ---------------------------------------------------------------------------

test('Gate 5: Express 5 named wildcard routes (/api/hamk100, /api/hamk100/*splat, /{*splat}) preserve query, method, body, and reject traversal', async () => {
  const received: Array<{ method: string; url: string; body: string; reqId: string | undefined }> = [];

  // Start ephemeral local upstream target mimicking HAMK-100 daemon
  const upstreamServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      received.push({
        method: req.method || 'GET',
        url: req.url || '/',
        body,
        reqId: typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'] : undefined,
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ upstream: true, method: req.method, url: req.url, body: body ? JSON.parse(body) : null }));
    });
  });

  await new Promise<void>((resolve) => upstreamServer.listen(0, '127.0.0.1', () => resolve()));
  const upstreamPort = (upstreamServer.address() as { port: number }).port;
  const base = `http://127.0.0.1:${upstreamPort}`;
  const allowedOrigin = new URL(base).origin;

  const app = express();
  app.use(express.json());

  const handler: express.RequestHandler = async (req, res) => {
    const rawSubpath = req.path.replace(/^\/api\/hamk100/, '');
    const subpath = !rawSubpath || rawSubpath === '/' ? '/status' : rawSubpath;
    if (
      !subpath.startsWith('/') ||
      subpath.includes('..') ||
      subpath.includes('\\') ||
      subpath.includes('@') ||
      subpath.startsWith('//') ||
      /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(subpath)
    ) {
      res.status(400).json({ ok: false, error: 'INVALID_HAMK100_SUBPATH' });
      return;
    }
    const qIdx = req.originalUrl.indexOf('?');
    const queryString = qIdx >= 0 ? req.originalUrl.slice(qIdx) : '';
    const targetUrl = new URL(`${subpath}${queryString}`, base);
    if (targetUrl.origin !== allowedOrigin) {
      res.status(400).json({ ok: false, error: 'HAMK100_ORIGIN_MISMATCH' });
      return;
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (typeof req.headers['x-request-id'] === 'string') headers['X-Request-Id'] = req.headers['x-request-id'];
    const hasBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
    const upstream = await fetch(targetUrl.toString(), {
      method: req.method,
      headers,
      body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
    });
    res.status(upstream.status).type('application/json').send(await upstream.text());
  };

  app.all('/api/hamk100', handler);
  app.all('/api/hamk100/*splat', handler);
  app.get('/{*splat}', (_req, res) => res.status(200).json({ spaFallback: true }));

  const proxyServer = http.createServer(app);
  await new Promise<void>((resolve) => proxyServer.listen(0, '127.0.0.1', () => resolve()));
  const proxyPort = (proxyServer.address() as { port: number }).port;

  try {
    // Base path -> /status
    const r1 = await fetch(`http://127.0.0.1:${proxyPort}/api/hamk100`);
    assert.equal(r1.status, 200);
    const j1 = (await r1.json()) as { url: string };
    assert.equal(j1.url, '/status');

    // Nested path + query + POST body + header
    const r2 = await fetch(`http://127.0.0.1:${proxyPort}/api/hamk100/osmosis/pipeline?mode=fast&depth=3`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-hamk-01' },
      body: JSON.stringify({ seed: 'alpha' }),
    });
    assert.equal(r2.status, 200);
    const j2 = (await r2.json()) as { method: string; url: string; body: { seed: string } };
    assert.equal(j2.method, 'POST');
    assert.equal(j2.url, '/osmosis/pipeline?mode=fast&depth=3');
    assert.equal(j2.body.seed, 'alpha');
    assert.equal(received[1].reqId, 'req-hamk-01');

    // Path traversal / SSRF injection rejected
    const r3 = await fetch(`http://127.0.0.1:${proxyPort}/api/hamk100/@evil.example/steal`);
    assert.equal(r3.status, 400);

    // SPA named wildcard fallback works for root & deep paths
    const r4 = await fetch(`http://127.0.0.1:${proxyPort}/deep/spa/route`);
    assert.equal(r4.status, 200);
    assert.equal(((await r4.json()) as { spaFallback: boolean }).spaFallback, true);
  } finally {
    await new Promise<void>((resolve) => proxyServer.close(() => resolve()));
    await new Promise<void>((resolve) => upstreamServer.close(() => resolve()));
  }
});

// ---------------------------------------------------------------------------
// Gate 6: Authorization Predicate (A) Tests
// ---------------------------------------------------------------------------

test('Gate 6: Authorization predicate rejects numeral-only claims, wrong scopes, expired tokens, key reuse, quarantine, and unauthorized GODGate destinations', () => {
  const { crystalline } = buildIsolatedStack();
  const usedTokens = new Set<string>();
  const scope = { functionId: 'fn:creed.certifyGate', branchId: 'BRANCH-GOVERNANCE' };

  // 1. Numeral-only claim MUST FAIL
  const numeralOnly = evaluateAuthorizationPredicate(
    {
      principal: { authenticated: false, subject: null, authMethod: null },
      numeralClaimOnly: true,
    },
    scope,
    { crystalline, usedCapabilityTokenIds: usedTokens }
  );
  assert.equal(numeralOnly.status, 'FAIL');
  assert.match(numeralOnly.reason, /FAIL/);

  // 2. Authenticated principal without device/capability -> NOT_VERIFIED (never PASS)
  const partial = evaluateAuthorizationPredicate(
    {
      principal: { authenticated: true, subject: 'op@gaia', authMethod: 'PASSCODE', expiresAt: Date.now() + 60_000 },
      quarantined: false,
    },
    scope,
    { crystalline, usedCapabilityTokenIds: usedTokens }
  );
  assert.equal(partial.status, 'NOT_VERIFIED');

  // 3. Complete valid auth -> PASS
  const fixtures = buildFullPassFixtures(crystalline, scope.functionId, scope.branchId, 'CAP-TEST-001');
  const passRes = evaluateAuthorizationPredicate(fixtures.authorization, scope, {
    crystalline,
    usedCapabilityTokenIds: usedTokens,
  });
  assert.equal(passRes.status, 'PASS');

  // 4. Key reuse of same tokenId -> FAIL
  const reuseRes = evaluateAuthorizationPredicate(fixtures.authorization, scope, {
    crystalline,
    usedCapabilityTokenIds: usedTokens,
  });
  assert.equal(reuseRes.status, 'FAIL');
  assert.equal(reuseRes.keyReuseDetected, true);

  // 5. Wrong functionId scope -> FAIL
  const wrongScopeFix = buildFullPassFixtures(crystalline, 'fn:other.operation', scope.branchId, 'CAP-TEST-002');
  const wrongScopeRes = evaluateAuthorizationPredicate(wrongScopeFix.authorization, scope, {
    crystalline,
    usedCapabilityTokenIds: usedTokens,
  });
  assert.equal(wrongScopeRes.status, 'FAIL');
  assert.equal(wrongScopeRes.scopeExactMatch, false);

  // 6. Quarantined principal -> FAIL
  const quarFix = buildFullPassFixtures(crystalline, scope.functionId, scope.branchId, 'CAP-TEST-003');
  quarFix.authorization.quarantined = true;
  const quarRes = evaluateAuthorizationPredicate(quarFix.authorization, scope, {
    crystalline,
    usedCapabilityTokenIds: usedTokens,
  });
  assert.equal(quarRes.status, 'FAIL');

  // 7. GOD Network Gate allows local.creed.evaluate and denies untrusted/unconfigured remote hosts
  const godDenied = evaluateGodNetworkGate('github.repo.read', 'https://untrusted.attacker.invalid/exfil');
  assert.equal(godDenied.allowed, false);
  const godFailClosedRemote = evaluateGodNetworkGate('github.repo.read', 'https://api.github.com/repos/example/repo');
  assert.equal(godFailClosedRemote.allowed, false);
  const godLocalAllowed = evaluateGodNetworkGate('local.creed.evaluate');
  assert.equal(godLocalAllowed.allowed, true);
});

// ---------------------------------------------------------------------------
// Gate 7: Measured Capacity Predicate (C) Tests
// ---------------------------------------------------------------------------

test('Gate 7: Capacity collects live OS metrics, marks missing telemetry NOT_VERIFIED, rejects stale caches and overload, and passes healthy live providers', () => {
  // Real platform call produces numeric OS cpuLoad & freeMemMB and honest null for unavailable workerSlotsFree
  const liveSnap = collectLiveCapacityMetrics();
  assert.equal(typeof liveSnap.cpuLoad, 'number');
  assert.equal(typeof liveSnap.freeMemMB, 'number');
  assert.equal(liveSnap.workerSlotsFree, null);

  const defaultReport = evaluateCapacityPredicate();
  assert.equal(defaultReport.status, 'NOT_VERIFIED');
  assert.ok(defaultReport.unavailableMetrics.includes('workerSlotsFree'));

  // Stale cached measurement -> NOT_VERIFIED
  const staleTime = new Date(Date.now() - 120_000).toISOString();
  const staleReport = evaluateCapacityPredicate({
    getCpuLoad: () => ({ cpuLoad: 0.1, rawLoadAvg1m: 0.8, cpuCount: 8, source: 'cache' }),
    getFreeMemMB: () => ({ freeMemMB: 2048, totalMemMB: 4096, source: 'cache' }),
    getEntropyBits: () => ({ entropyBits: 256, source: 'cache' }),
    getWorkerSlotsFree: () => ({ workerSlotsFree: 4, source: 'cache' }),
    getVaultFreeMB: () => ({ vaultFreeMB: 50000, source: 'cache' }),
    getWriteQuotaRemaining: () => ({ writeQuotaRemaining: 500, source: 'cache' }),
    measuredAt: staleTime,
    maxFreshnessMs: 5_000,
  });
  assert.equal(staleReport.status, 'NOT_VERIFIED');

  // Overloaded CPU -> FAIL
  const overloadReport = evaluateCapacityPredicate({
    getCpuLoad: () => ({ cpuLoad: 0.99, rawLoadAvg1m: 7.92, cpuCount: 8, source: 'live' }),
    getFreeMemMB: () => ({ freeMemMB: 2048, totalMemMB: 4096, source: 'live' }),
    getEntropyBits: () => ({ entropyBits: 256, source: 'live' }),
    getWorkerSlotsFree: () => ({ workerSlotsFree: 4, source: 'live' }),
    getVaultFreeMB: () => ({ vaultFreeMB: 50000, source: 'live' }),
    getWriteQuotaRemaining: () => ({ writeQuotaRemaining: 500, source: 'live' }),
  });
  assert.equal(overloadReport.status, 'FAIL');

  // Healthy complete live provider -> PASS
  const healthyReport = evaluateCapacityPredicate({
    getCpuLoad: () => ({ cpuLoad: 0.18, rawLoadAvg1m: 1.44, cpuCount: 8, source: 'live' }),
    getFreeMemMB: () => ({ freeMemMB: 2048, totalMemMB: 4096, source: 'live' }),
    getEntropyBits: () => ({ entropyBits: 256, source: 'live' }),
    getWorkerSlotsFree: () => ({ workerSlotsFree: 4, source: 'live' }),
    getVaultFreeMB: () => ({ vaultFreeMB: 50000, source: 'live' }),
    getWriteQuotaRemaining: () => ({ writeQuotaRemaining: 500, source: 'live' }),
  });
  assert.equal(healthyReport.status, 'PASS');
});

// ---------------------------------------------------------------------------
// Gate 8: Cryptographic Verification Predicate (V) Tests
// ---------------------------------------------------------------------------

test('Gate 8: Verification predicate verifies SHA-256, Ed25519 signature, previous ledger root, ruleset hash, and automated probes', () => {
  const { crystalline } = buildIsolatedStack();
  const payload = { op: 'admit', seq: 1 };
  const digest = sha256Canonical(payload);
  const sig = crystalline.signingService.signCanonical(payload);

  const passV = evaluateVerificationPredicate(
    {
      inputPayload: payload,
      expectedInputSha256: digest,
      signature: sig,
      previousLedgerRoot: crystalline.getTdocHeadHash(),
      expectedRulesetHash: crystalline.getPolicyHash(),
    },
    { crystalline, lastKnownGoodManifestHash: null }
  );
  assert.equal(passV.status, 'PASS');
  assert.equal(passV.signatureValid, true);
  assert.ok(passV.probes.every((p) => p.passed));

  // Tampered signature -> FAIL
  const badSig = { ...sig, valueHex: (sig.valueHex.startsWith('a') ? 'b' : 'a') + sig.valueHex.slice(1) };
  const failSig = evaluateVerificationPredicate(
    {
      inputPayload: payload,
      expectedInputSha256: digest,
      signature: badSig,
      previousLedgerRoot: crystalline.getTdocHeadHash(),
      expectedRulesetHash: crystalline.getPolicyHash(),
    },
    { crystalline, lastKnownGoodManifestHash: null }
  );
  assert.equal(failSig.status, 'FAIL');
  assert.equal(failSig.signatureValid, false);

  // Missing signature -> NOT_VERIFIED
  const missingSig = evaluateVerificationPredicate(
    {
      inputPayload: payload,
      expectedInputSha256: digest,
      previousLedgerRoot: crystalline.getTdocHeadHash(),
      expectedRulesetHash: crystalline.getPolicyHash(),
    },
    { crystalline, lastKnownGoodManifestHash: null }
  );
  assert.equal(missingSig.status, 'NOT_VERIFIED');

  // Mismatched input SHA-256 -> FAIL
  const badHash = evaluateVerificationPredicate(
    {
      inputPayload: payload,
      expectedInputSha256: '0'.repeat(64),
      signature: sig,
      previousLedgerRoot: crystalline.getTdocHeadHash(),
      expectedRulesetHash: crystalline.getPolicyHash(),
    },
    { crystalline, lastKnownGoodManifestHash: null }
  );
  assert.equal(badHash.status, 'FAIL');
});

// ---------------------------------------------------------------------------
// Gate 9: Execution Boundary Predicate (B) Tests
// ---------------------------------------------------------------------------

test('Gate 9: Execution boundary requires verified host trust, zone/VLAN, sandbox ID, allowlisted destinations, and rejects public exposure', () => {
  // Missing boundary evidence -> NOT_VERIFIED
  const missingB = evaluateBoundaryPredicate();
  assert.equal(missingB.status, 'NOT_VERIFIED');

  // Public exposure not restricted -> FAIL
  const exposedB = evaluateBoundaryPredicate({
    executionHost: 'gaia-01',
    hostTrusted: true,
    networkZone: 'DMZ',
    vlan: 'VLAN-10',
    sandboxIsolationId: 'SBX-1',
    permittedDestinations: ['127.0.0.1:3000'],
    requestedDestination: '127.0.0.1:3000',
    crossZoneRestricted: true,
    publicExposureRestricted: false,
  });
  assert.equal(exposedB.status, 'FAIL');

  // Complete trusted boundary -> PASS
  const passB = evaluateBoundaryPredicate({
    executionHost: 'gaia-01',
    trustedHostsAllowlist: ['gaia-01'],
    hostTrusted: true,
    networkZone: 'DMZ-ENCLAVE',
    vlan: 'VLAN-1042',
    sandboxIsolationId: 'SBX-1',
    permittedDestinations: ['127.0.0.1:3000'],
    requestedDestination: '127.0.0.1:3000',
    crossZoneRestricted: true,
    publicExposureRestricted: true,
  });
  assert.equal(passB.status, 'PASS');
});

// ---------------------------------------------------------------------------
// Gate 10: Provenance, Privacy, Secret Redaction & Append-Only Ledger Tests
// ---------------------------------------------------------------------------

test('Gate 10: Provenance/Privacy detects & redacts secrets, enforces append-only Ed25519+BLAKE2b anchor chain, and rejects duplicate evaluationIds', () => {
  const { crystalline, registry } = buildIsolatedStack();

  // Secret detection & redaction
  const secretScan = scanAndRedactSecrets({
    note: 'normal',
    oauthToken: 'ya29.a0AfH6SMC_sensitive_token_value_1234567890',
    privateKey: '-----BEGIN PRIVATE KEY-----\nSECRET\n-----END PRIVATE KEY-----',
  });
  assert.ok(secretScan.violations.length >= 2);
  const sanitizedStr = JSON.stringify(secretScan.sanitized);
  assert.ok(!sanitizedStr.includes('ya29.a0AfH6SMC'));
  assert.ok(!sanitizedStr.includes('BEGIN PRIVATE KEY'));

  const provFail = evaluateProvenancePrivacyPredicate({
    evaluationId: 'EVAL-SECRET-TEST',
    timestamp: new Date().toISOString(),
    authenticatedPrincipal: 'op@gaia',
    sourceInputHash: 'a'.repeat(64),
    evidenceToScan: { authorizationHeader: 'Bearer super_secret_raw_token_value_9999' },
    input: { sideChannelAssessed: true, sideChannelClosed: true },
    crystalline,
  });
  assert.equal(provFail.status, 'FAIL');
  assert.equal(provFail.redactionStatus, 'REDACTED_VIOLATION_DETECTED');

  // Duplicate evaluationId rejection
  const fix1 = buildFullPassFixtures(crystalline, 'fn:creed.testDup', 'BRANCH-GOVERNANCE', 'CAP-DUP-1');
  const r1 = registry.evaluateAndCommit({
    evaluationId: 'EVAL-UNIQUE-001',
    functionId: 'fn:creed.testDup',
    branchId: 'BRANCH-GOVERNANCE',
    category: 'GOVERNANCE',
    ...fix1,
  });
  assert.equal(r1.manifest.decision, 'ADMIT');

  const fix2 = buildFullPassFixtures(crystalline, 'fn:creed.testDup', 'BRANCH-GOVERNANCE', 'CAP-DUP-2');
  assert.throws(
    () =>
      registry.evaluateAndCommit({
        evaluationId: 'EVAL-UNIQUE-001',
        functionId: 'fn:creed.testDup',
        branchId: 'BRANCH-GOVERNANCE',
        category: 'GOVERNANCE',
        ...fix2,
      }),
    DuplicateEvaluationIdError
  );

  // Verify ledger anchor chain integrity
  const integrity = registry.verifyLedgerIntegrity();
  assert.equal(integrity.tdocChain.valid, true);
  assert.equal(integrity.anchorChain.valid, true);
  assert.equal(integrity.recordedManifestCount, 1);
});

// ---------------------------------------------------------------------------
// Gate 11: Negative Admission Matrix (ADMIT impossible without 5x PASS)
// ---------------------------------------------------------------------------

test('Gate 11: Canonical admission decision table enforces ADMIT iff 5 PASS, DENY on any FAIL, PENDING_VERIFICATION on any NOT_VERIFIED', () => {
  assert.equal(computeAdmissionDecision(['PASS', 'PASS', 'PASS', 'PASS', 'PASS']), 'ADMIT');
  assert.equal(computeAdmissionDecision(['PASS', 'NOT_VERIFIED', 'PASS', 'PASS', 'PASS']), 'PENDING_VERIFICATION');
  assert.equal(computeAdmissionDecision(['PASS', 'NOT_VERIFIED', 'FAIL', 'PASS', 'PASS']), 'DENY');
  assert.equal(computeAdmissionDecision(['FAIL', 'PASS', 'PASS', 'PASS', 'PASS']), 'DENY');
});

// ---------------------------------------------------------------------------
// Gate 12: End-to-End Canonical Manifest & Crystalline 7-Gate Suite
// ---------------------------------------------------------------------------

test('Gate 12: End-to-end admission produces valid 16-field canonical manifest, reproducible SHA-256 evidenceHash, verified anchor, and 7/7 Crystalline self-verification', () => {
  const { crystalline, registry } = buildIsolatedStack();
  const functionId = 'fn:creed.certifyGate';
  const branchId = 'BRANCH-GOVERNANCE';
  const fixtures = buildFullPassFixtures(crystalline, functionId, branchId, 'CAP-E2E-001');

  const res = registry.evaluateAndCommit({
    evaluationId: 'EVAL-E2E-PASS-001',
    functionId,
    branchId,
    category: 'GOVERNANCE',
    ...fixtures,
  });

  const m = res.manifest;
  const requiredFields = ADAM_GATE_ADMISSION_MANIFEST_SCHEMA.required as string[];
  for (const field of requiredFields) {
    assert.ok(field in m, `Manifest missing required canonical field: ${field}`);
  }
  assert.equal(m.tdoc, ADAM_MANIFEST_TDOC);
  assert.equal(m.numeral, ADAM_AUTHORITY_NUMERAL);
  assert.equal(m.decision, 'ADMIT');
  assert.equal(m.predicateResults.AUTHORIZATION, 'PASS');
  assert.equal(m.predicateResults.CAPACITY, 'PASS');
  assert.equal(m.predicateResults.VERIFICATION, 'PASS');
  assert.equal(m.predicateResults.BOUNDARY, 'PASS');
  assert.equal(m.predicateResults.PROVENANCE_PRIVACY, 'PASS');
  assert.match(m.evidenceHash, /^[0-9a-f]{64}$/);
  assert.equal(m.ledgerCommitment.chainVerified, true);
  assert.equal(m.ledgerCommitment.signature.algorithm, 'Ed25519');

  // Recompute evidenceHash independently from canonical manifest core
  const { evidenceHash: _eh, ledgerCommitment: _lc, ...core } = m;
  assert.equal(sha256Canonical(core), m.evidenceHash);

  // Verify Crystalline 7-gate cryptographic self-verification suite
  const suite = crystalline.runSelfVerificationSuite();
  assert.equal(suite.allPassed, true);
  assert.equal(suite.passedCount, 7);
  assert.equal(suite.totalCount, 7);
});
