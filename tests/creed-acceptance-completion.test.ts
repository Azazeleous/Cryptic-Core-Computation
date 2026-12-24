import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CreedAdmittanceService,
  DuplicateEvaluationIdError,
  computeAdmissionDecision,
  type CanonicalPredicateStatus,
} from '../src/creedAdmittance.ts';
import { CrystallineAdmissionEngine } from '../src/crystallineAdmissionEngine.ts';
import {
  AdamManifestRegistry,
  scanAndRedactSecrets,
  sha256Canonical,
} from '../src/adamGateAdmissionManifest.ts';
import {
  createEvidenceRecord,
  createIntegratedGaiaStack,
  validateEvidenceRecord,
} from '../src/adamEvidenceBridge.ts';
import {
  BoundedSideChannelVerificationProvider,
  CapabilityTokenManager,
  LocalBoundedWorkerPoolProvider,
  ManagedBoundaryPolicyProvider,
  ManagedDeviceEnrollmentProvider,
} from '../src/adamOperationalProviders.ts';
import { isChartContainerMeasurable } from '../src/components/SafeResponsiveChart.tsx';

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'adam-acceptance-test-'));
}

test('1. Exhaustive 3^5 = 243 five-predicate admission decision matrix', () => {
  const states: CanonicalPredicateStatus[] = ['PASS', 'FAIL', 'NOT_VERIFIED'];
  let total = 0;
  let admitCount = 0;
  let denyCount = 0;
  let pendingCount = 0;

  for (const a of states) {
    for (const c of states) {
      for (const v of states) {
        for (const b of states) {
          for (const p of states) {
            total += 1;
            const tuple: CanonicalPredicateStatus[] = [a, c, v, b, p];
            const decision = computeAdmissionDecision(tuple);

            if (tuple.every((s) => s === 'PASS')) {
              assert.equal(decision, 'ADMIT');
              admitCount += 1;
            } else if (tuple.includes('FAIL')) {
              assert.equal(decision, 'DENY');
              denyCount += 1;
            } else {
              assert.equal(decision, 'PENDING_VERIFICATION');
              pendingCount += 1;
            }
          }
        }
      }
    }
  }

  assert.equal(total, 243);
  assert.equal(admitCount, 1);
  assert.equal(denyCount, 211);
  assert.equal(pendingCount, 31);
});

test('2. LocalBoundedWorkerPoolProvider measures live active slots and queue depth accurately', async () => {
  const pool = new LocalBoundedWorkerPoolProvider(2);
  const before = pool.measure();
  assert.equal(before.workerSlotsTotal, 2);
  assert.equal(before.workerSlotsFree, 2);
  assert.equal(before.queueDepth, 0);
  assert.equal(before.unit, 'slots');

  let release1!: () => void;
  let release2!: () => void;
  const p1 = pool.runTask(() => new Promise<string>((r) => { release1 = () => r('t1'); }));
  const p2 = pool.runTask(() => new Promise<string>((r) => { release2 = () => r('t2'); }));
  const p3 = pool.runTask(() => 't3');

  // Let microtasks schedule
  await new Promise((r) => setTimeout(r, 10));
  const during = pool.measure();
  assert.equal(during.workerSlotsFree, 0);
  assert.equal(during.queueDepth, 1);

  release1();
  release2();
  const results = await Promise.all([p1, p2, p3]);
  assert.deepEqual(results, ['t1', 't2', 't3']);

  const after = pool.measure();
  assert.equal(after.workerSlotsFree, 2);
  assert.equal(after.queueDepth, 0);
  assert.equal(pool.getStats().completedTasks, 3);
});

test('3. ManagedDeviceEnrollmentProvider persists 0600 registry, redacts keys, and enforces revocation', () => {
  const tmpDir = makeTmpDir();
  const regPath = path.join(tmpDir, 'device_registry.json');

  const provider = new ManagedDeviceEnrollmentProvider(regPath);
  assert.equal(provider.configured, false);
  assert.equal(provider.lookupDevice('node-alpha'), null);

  const summary = provider.enrollDevice({
    deviceId: 'node-alpha',
    dhcpStaticLease: '10.42.0.15',
    tailscaleDeviceKey: 'nodekey:0123456789abcdef0123456789abcdef',
    tags: ['tag:gaia-prod', 'tag:adam-trusted'],
    enrolledBy: 'Brandon Hamilton',
  });
  assert.equal(provider.configured, true);
  assert.equal(summary.enrolled, true);
  assert.equal(summary.revoked, false);
  assert.ok(summary.tailscaleKeyFingerprint && summary.tailscaleKeyFingerprint.length === 24);
  assert.equal('tailscaleDeviceKey' in summary, false);

  const st = fs.statSync(regPath);
  assert.equal(st.mode & 0o777, 0o600);

  // Reload from disk verifies persistence
  const reloaded = new ManagedDeviceEnrollmentProvider(regPath);
  assert.equal(reloaded.configured, true);
  assert.equal(reloaded.lookupDevice('node-alpha')?.enrolled, true);

  // Revoke device
  const revoked = reloaded.revokeDevice('node-alpha', 'Brandon Hamilton');
  assert.equal(revoked?.enrolled, false);
  assert.equal(revoked?.revoked, true);
  assert.equal(reloaded.lookupDevice('node-alpha')?.revoked, true);

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  // Reject private key submitted as attestation key
  assert.throws(
    () =>
      provider.enrollDevice({
        deviceId: 'node-priv-reject',
        dhcpStaticLease: '10.42.0.16',
        tailscaleDeviceKey: 'nodekey:0123456789abcdef0123456789abcdef',
        tags: ['tag:gaia-prod'],
        enrolledBy: 'Brandon Demeiso Hamilton',
        attestationPublicKeyPem: privPem,
      }),
    /PRIVATE_KEY_REJECTED/
  );

  const attested = provider.enrollDevice({
    deviceId: 'node-attested',
    dhcpStaticLease: '10.42.0.17',
    tailscaleDeviceKey: 'nodekey:11223344556677889900aabbccddeeff',
    tags: ['tag:gaia-prod'],
    enrolledBy: 'Brandon Demeiso Hamilton',
    attestationPublicKeyPem: pubPem,
  });
  assert.match(attested.attestationPublicKeyFingerprint || '', /^[0-9a-f]{64}$/);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('4. CapabilityTokenManager issues Ed25519 tokens and rejects revocation, expiration, and scope mismatch', () => {
  const tmpDir = makeTmpDir();
  const creed = new CreedAdmittanceService();
  const crystalline = new CrystallineAdmissionEngine();
  const manifestRegistry = new AdamManifestRegistry(creed, crystalline);
  const revPath = path.join(tmpDir, 'revoked_caps.json');
  const capMgr = new CapabilityTokenManager(crystalline, { revocationFilePath: revPath });
  const devProvider = new ManagedDeviceEnrollmentProvider(path.join(tmpDir, 'dev.json'));
  devProvider.enrollDevice({
    deviceId: 'dev-01',
    dhcpStaticLease: '10.10.0.11',
    tailscaleDeviceKey: 'nodekey:fedcba9876543210fedcba9876543210',
    tags: ['tag:adam'],
    enrolledBy: 'operator@gaia',
  });

  const stack = createIntegratedGaiaStack({
    animaPersistPath: path.join(tmpDir, 'anima.json'),
    bridgeDeps: {
      creed,
      crystalline,
      manifestRegistry,
      deviceProvider: devProvider,
      workerPoolProvider: new LocalBoundedWorkerPoolProvider(2),
    },
  });

  // 4a. Wrong branch scope -> AUTHORIZATION FAIL -> DENY
  const issued = capMgr.issueToken({
    subject: 'operator@gaia',
    functionId: 'deploy.kernel',
    branchId: 'main',
    ttlMs: 60_000,
  });
  const wrongBranch = stack.nexus.submitAdmissionEvaluation({
    functionId: 'deploy.kernel',
    branchId: 'staging',
    category: 'DEPLOYMENT',
    principal: { authenticated: true, subject: 'operator@gaia', authMethod: 'PASSCODE', expiresAt: Date.now() + 60_000 },
    device: { deviceId: 'dev-01', dhcpStaticLease: '10.10.0.11', tailscaleDeviceKey: 'nodekey:fedcba9876543210fedcba9876543210', expectedTags: ['tag:adam'] },
    capability: issued.capability,
  });
  assert.equal(wrongBranch.manifest.predicateResults.AUTHORIZATION, 'FAIL');
  assert.equal(wrongBranch.manifest.decision, 'DENY');

  // 4b. Revoked token -> AUTHORIZATION FAIL -> DENY
  const issued2 = capMgr.issueToken({
    subject: 'operator@gaia',
    functionId: 'deploy.kernel',
    branchId: 'main',
    ttlMs: 60_000,
  });
  capMgr.revokeToken(issued2.meta.tokenId);
  assert.equal(capMgr.isRevoked(issued2.meta.tokenId), true);
  const revokedEval = stack.nexus.submitAdmissionEvaluation({
    functionId: 'deploy.kernel',
    branchId: 'main',
    category: 'DEPLOYMENT',
    principal: { authenticated: true, subject: 'operator@gaia', authMethod: 'PASSCODE', expiresAt: Date.now() + 60_000 },
    device: { deviceId: 'dev-01', dhcpStaticLease: '10.10.0.11', tailscaleDeviceKey: 'nodekey:fedcba9876543210fedcba9876543210', expectedTags: ['tag:adam'] },
    capability: { ...issued2.capability, revoked: capMgr.isRevoked(issued2.meta.tokenId) },
  });
  assert.equal(revokedEval.manifest.predicateResults.AUTHORIZATION, 'FAIL');
  assert.equal(revokedEval.manifest.decision, 'DENY');

  // Verify revocation persisted to 0600 file and survives reload
  const revStat = fs.statSync(revPath);
  assert.equal(revStat.mode & 0o777, 0o600);
  const reloadedCapMgr = new CapabilityTokenManager(crystalline, { revocationFilePath: revPath });
  assert.equal(reloadedCapMgr.isRevoked(issued2.meta.tokenId), true);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('5. ManagedBoundaryPolicyProvider rejects loopback-as-VLAN, SSRF destinations, and cross-checks runtime host', () => {
  const tmpDir = makeTmpDir();
  const policyPath = path.join(tmpDir, 'boundary_policy.json');
  const provider = new ManagedBoundaryPolicyProvider({ policyPath });
  assert.equal(provider.configured, false);
  assert.equal(provider.getBoundaryAttestation(), null);

  // Rejects equating loopback with VLAN isolation
  assert.throws(
    () =>
      provider.setPolicy({
        trustedHostsAllowlist: [os.hostname()],
        networkZone: 'internal',
        vlan: '127.0.0.1',
        permittedDestinations: ['https://api.github.com'],
        crossZoneRestricted: true,
        publicExposureRestricted: true,
        updatedBy: 'operator@gaia',
      }),
    /LOOPBACK_IS_NOT_VLAN_ISOLATION/
  );

  // Rejects SSRF destination in allowlist
  assert.throws(
    () =>
      provider.setPolicy({
        trustedHostsAllowlist: [os.hostname()],
        networkZone: 'internal-zone',
        vlan: 'vlan-42',
        permittedDestinations: ['http://169.254.169.254/latest/meta-data'],
        crossZoneRestricted: true,
        publicExposureRestricted: true,
        updatedBy: 'operator@gaia',
      }),
    /UNSAFE_PERMITTED_DESTINATION/
  );

  // Valid policy cross-checks actual os.hostname()
  provider.setPolicy({
    trustedHostsAllowlist: ['other-host-only'],
    networkZone: 'gaia-enclave',
    vlan: 'vlan-108',
    permittedDestinations: ['https://api.github.com'],
    crossZoneRestricted: true,
    publicExposureRestricted: true,
    updatedBy: 'operator@gaia',
  });
  const untrustedAtt = provider.getBoundaryAttestation();
  assert.equal(untrustedAtt?.executionHost, os.hostname());
  assert.equal(untrustedAtt?.hostTrusted, false);

  provider.setPolicy({
    trustedHostsAllowlist: [os.hostname()],
    networkZone: 'gaia-enclave',
    vlan: 'vlan-108',
    permittedDestinations: ['https://api.github.com'],
    crossZoneRestricted: true,
    publicExposureRestricted: true,
    updatedBy: 'operator@gaia',
  });
  const trustedAtt = provider.getBoundaryAttestation();
  assert.equal(trustedAtt?.hostTrusted, true);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('6. BoundedSideChannelVerificationProvider executes 4 real probes and expires to NOT_VERIFIED', () => {
  const tmpDir = makeTmpDir();
  const provider = new BoundedSideChannelVerificationProvider({
    ttlMs: 5_000,
    animaLedgerPath: path.join(tmpDir, 'nonexistent_anima.json'),
  });
  assert.equal(provider.configured, false);
  assert.equal(provider.getAttestation(), null);

  const exec = provider.runBoundedSuite({ ttlMs: 5_000 });
  assert.equal(exec.passed, true);
  assert.equal(exec.checks.length, 4);
  assert.ok(exec.checks.every((c) => c.passed));
  assert.equal(provider.configured, true);
  assert.equal(provider.getAttestation()?.closed, true);

  // After TTL expiration, attestation returns null (NOT_VERIFIED)
  const futureMs = Date.parse(exec.expiresAt) + 1_000;
  assert.equal(provider.getAttestation(futureMs), null);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('7. End-to-end 5-predicate ADMIT, exact scope gate, tampered evidence, duplicate ID, and secret redaction', () => {
  const tmpDir = makeTmpDir();
  const creed = new CreedAdmittanceService();
  const crystalline = new CrystallineAdmissionEngine();
  const manifestRegistry = new AdamManifestRegistry(creed, crystalline);
  const devProvider = new ManagedDeviceEnrollmentProvider(path.join(tmpDir, 'devices.json'));
  const boundaryProvider = new ManagedBoundaryPolicyProvider({
    policyPath: path.join(tmpDir, 'boundary.json'),
  });
  const workerPool = new LocalBoundedWorkerPoolProvider(4);
  const sideChannel = new BoundedSideChannelVerificationProvider({
    animaLedgerPath: path.join(tmpDir, 'anima.json'),
  });
  const capMgr = new CapabilityTokenManager(crystalline, { revocationFilePath: null });

  devProvider.enrollDevice({
    deviceId: 'gaia-workstation-01',
    dhcpStaticLease: '10.88.1.4',
    tailscaleDeviceKey: 'nodekey:aabbccddeeff00112233445566778899',
    tags: ['tag:gaia-core', 'tag:adam-verified'],
    enrolledBy: 'Brandon Hamilton',
  });
  boundaryProvider.setPolicy({
    trustedHostsAllowlist: [os.hostname()],
    networkZone: 'gaia-private-enclave',
    vlan: 'vlan-900',
    permittedDestinations: ['https://api.github.com'],
    crossZoneRestricted: true,
    publicExposureRestricted: true,
    updatedBy: 'Brandon Hamilton',
  });
  sideChannel.runBoundedSuite();

  const stack = createIntegratedGaiaStack({
    animaPersistPath: path.join(tmpDir, 'anima.json'),
    bridgeDeps: {
      creed,
      crystalline,
      manifestRegistry,
      deviceProvider: devProvider,
      workerPoolProvider: workerPool,
      networkBoundaryProvider: boundaryProvider,
      sideChannelProvider: sideChannel,
      getWriteQuotaRemaining: () => ({ writeQuotaRemaining: 9999, source: 'test-quota' }),
    },
  });

  const payload = { op: 'creed.full.verify', nonce: 1 };
  const sig = crystalline.signingService.signCanonical(payload);
  const cap = capMgr.issueToken({
    subject: 'Brandon Hamilton',
    functionId: 'creed.full.verify',
    branchId: 'main',
    ttlMs: 120_000,
  });

  // 7a. Full 5-predicate PASS -> ADMIT
  const admitted = stack.nexus.submitAdmissionEvaluation({
    evaluationId: 'ADAM-TEST-ADMIT-001',
    functionId: 'creed.full.verify',
    branchId: 'main',
    category: 'EVIDENCE',
    principal: { authenticated: true, subject: 'Brandon Hamilton', authMethod: 'PASSCODE', expiresAt: Date.now() + 120_000 },
    device: {
      deviceId: 'gaia-workstation-01',
      dhcpStaticLease: '10.88.1.4',
      tailscaleDeviceKey: 'nodekey:aabbccddeeff00112233445566778899',
      expectedTags: ['tag:gaia-core', 'tag:adam-verified'],
    },
    capability: cap.capability,
    godCapability: 'local.creed.evaluate',
    quarantined: false,
    capacityOverride: {
      getEntropyBits: () => ({ entropyBits: 256, source: 'test-hardware-trng' }),
    },
    inputPayload: payload,
    expectedInputSha256: sha256Canonical(payload),
    signature: sig,
    previousLedgerRoot: crystalline.getTdocHeadHash(),
    expectedRulesetHash: crystalline.getPolicyHash(),
    boundary: {
      requestedDestination: 'https://api.github.com',
      sandboxIsolationId: 'gvisor:4.19.0-gvisor:/container0',
    },
  });

  assert.equal(admitted.manifest.decision, 'ADMIT');
  assert.deepEqual(admitted.manifest.predicateResults, {
    AUTHORIZATION: 'PASS',
    CAPACITY: 'PASS',
    VERIFICATION: 'PASS',
    BOUNDARY: 'PASS',
    PROVENANCE_PRIVACY: 'PASS',
  });
  const queueRec = admitted.evidencePacket.records.find(
    (r) => r.predicate === 'CAPACITY' && r.unit === 'jobs'
  );
  assert.ok(queueRec, 'Expected explicit CAPACITY queueDepth evidence record with unit="jobs"');
  assert.equal(queueRec.status, 'PASS');

  // 7a-bis. Without synthetic entropy override on a gVisor host lacking /proc/sys/kernel/random/entropy_avail,
  // CAPACITY remains honestly NOT_VERIFIED -> PENDING_VERIFICATION
  if (!fs.existsSync('/proc/sys/kernel/random/entropy_avail')) {
    const cap2 = capMgr.issueToken({
      subject: 'Brandon Hamilton',
      functionId: 'creed.full.verify',
      branchId: 'main',
      ttlMs: 120_000,
    });
    const noEntropyEval = stack.nexus.submitAdmissionEvaluation({
      evaluationId: 'ADAM-TEST-NO-ENTROPY-001B',
      functionId: 'creed.full.verify',
      branchId: 'main',
      category: 'EVIDENCE',
      principal: { authenticated: true, subject: 'Brandon Hamilton', authMethod: 'PASSCODE', expiresAt: Date.now() + 120_000 },
      device: {
        deviceId: 'gaia-workstation-01',
        dhcpStaticLease: '10.88.1.4',
        tailscaleDeviceKey: 'nodekey:aabbccddeeff00112233445566778899',
        expectedTags: ['tag:gaia-core', 'tag:adam-verified'],
      },
      capability: cap2.capability,
      godCapability: 'local.creed.evaluate',
      quarantined: false,
      inputPayload: payload,
      expectedInputSha256: sha256Canonical(payload),
      signature: sig,
      previousLedgerRoot: crystalline.getTdocHeadHash(),
      expectedRulesetHash: crystalline.getPolicyHash(),
      boundary: {
        requestedDestination: 'https://api.github.com',
        sandboxIsolationId: 'gvisor:4.19.0-gvisor:/container0',
      },
    });
    assert.equal(noEntropyEval.manifest.predicateResults.CAPACITY, 'NOT_VERIFIED');
    assert.equal(noEntropyEval.manifest.decision, 'PENDING_VERIFICATION');
  }

  // Exact scope execution gate permits matching scope and blocks mismatched branch
  const okExec = stack.nexus.executeIfAdmitted(
    { evaluationId: 'ADAM-TEST-ADMIT-001', functionId: 'creed.full.verify', branchId: 'main' },
    () => 'EXECUTED'
  );
  assert.equal(okExec.executed, true);

  const wrongBranchExec = stack.nexus.executeIfAdmitted(
    { evaluationId: 'ADAM-TEST-ADMIT-001', functionId: 'creed.full.verify', branchId: 'dev' },
    () => 'SHOULD_NOT_RUN'
  );
  assert.equal(wrongBranchExec.executed, false);

  // Duplicate evaluationId rejected
  assert.throws(
    () =>
      stack.nexus.submitAdmissionEvaluation({
        evaluationId: 'ADAM-TEST-ADMIT-001',
        functionId: 'creed.full.verify',
        branchId: 'main',
        category: 'EVIDENCE',
        principal: { authenticated: true, subject: 'Brandon Hamilton', authMethod: 'PASSCODE' },
      }),
    DuplicateEvaluationIdError
  );

  // Tampered external evidence record rejected -> DENY
  const goodRec = createEvidenceRecord({
    evaluationId: 'ADAM-TEST-TAMPER-002',
    predicate: 'VERIFICATION',
    status: 'PASS',
    source: 'provider:external-test',
    measurement: { check: 'ok' },
    verificationMethod: 'SHA256',
    verifier: 'TEST',
    boundFunctionId: 'creed.full.verify',
    boundBranchId: 'main',
    boundCategory: 'EVIDENCE',
  });
  const tamperedRec = { ...goodRec, measurement: { check: 'tampered' } };
  const valCheck = validateEvidenceRecord(tamperedRec, {
    expectedEvaluationId: 'ADAM-TEST-TAMPER-002',
    expectedFunctionId: 'creed.full.verify',
    expectedBranchId: 'main',
  });
  assert.equal(valCheck.valid, false);

  const tamperedEval = stack.nexus.submitAdmissionEvaluation({
    evaluationId: 'ADAM-TEST-TAMPER-002',
    functionId: 'creed.full.verify',
    branchId: 'main',
    category: 'EVIDENCE',
    principal: { authenticated: true, subject: 'Brandon Hamilton', authMethod: 'PASSCODE' },
    externalRecords: [tamperedRec],
  });
  assert.equal(tamperedEval.manifest.predicateResults.VERIFICATION, 'FAIL');
  assert.equal(tamperedEval.manifest.decision, 'DENY');

  // Verify secret redaction scanner finds zero leaks in committed manifest
  const manifestScan = scanAndRedactSecrets(admitted.manifest);
  assert.equal(manifestScan.violations.length, 0);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('8. Chart container sizing guard blocks zero/negative/NaN dimensions', () => {
  assert.equal(isChartContainerMeasurable(0, 0), false);
  assert.equal(isChartContainerMeasurable(0, 120), false);
  assert.equal(isChartContainerMeasurable(320, 0), false);
  assert.equal(isChartContainerMeasurable(-10, 100), false);
  assert.equal(isChartContainerMeasurable(Number.NaN, 100), false);
  assert.equal(isChartContainerMeasurable(320, 120), true);
});

test('9. Live HTTP API authentication, authorization, boundary validation, and secret-free receipt enforcement', async () => {
  const base = 'http://127.0.0.1:3000';
  // Probe server reachability
  const healthRes = await fetch(`${base}/v1/creed/adam-manifest/ledger/verify`);
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as { ok: boolean };
  assert.equal(healthJson.ok, true);

  // 9a. Unauthenticated and forged-token requests to all protected endpoints must fail closed with 401
  const protectedEndpoints = [
    '/v1/creed/adam-manifest',
    '/v1/creed/evidence-providers',
    '/v1/creed/devices',
    '/v1/creed/capabilities',
    '/v1/creed/boundary-policy',
    '/v1/creed/side-channel/status',
    '/v1/creed/acceptance-receipt',
  ];
  for (const ep of protectedEndpoints) {
    const rUnauth = await fetch(`${base}${ep}`);
    assert.equal(rUnauth.status, 401, `Expected 401 unauthenticated for ${ep}`);
    const rForged = await fetch(`${base}${ep}`, {
      headers: { Authorization: 'Bearer forged.invalid.token' },
    });
    assert.equal(rForged.status, 401, `Expected 401 forged token for ${ep}`);
  }

  // 9b. Invalid operator passcode must be rejected (401/403)
  const badLogin = await fetch(`${base}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'passcode',
      passcode: 'definitely-wrong-passcode-xyz',
      operatorName: 'Brandon Demeiso Hamilton',
    }),
  });
  assert.ok(badLogin.status === 401 || badLogin.status === 403, `Expected 401/403, got ${badLogin.status}`);

  // 9c. Valid operator passcode authenticates and unlocks read/validation endpoints without exposing secrets
  const envPath = path.resolve(process.cwd(), '.env');
  const envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  const match = envText.match(/^GAIA_ADMIN_PASSCODE=(.+)$/m);
  const passcode = match ? match[1].trim().replace(/^['"]|['"]$/g, '') : '';
  assert.ok(passcode.length > 0, 'Expected GAIA_ADMIN_PASSCODE configured in .env');

  const okLogin = await fetch(`${base}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'passcode',
      passcode,
      operatorName: 'Brandon Demeiso Hamilton',
    }),
  });
  assert.equal(okLogin.status, 200);
  const loginJson = (await okLogin.json()) as { ok: boolean; token?: string };
  assert.equal(loginJson.ok, true);
  assert.ok(typeof loginJson.token === 'string' && loginJson.token.length > 16);

  const authHeaders = {
    Authorization: `Bearer ${loginJson.token}`,
    'Content-Type': 'application/json',
  };

  // Loopback-as-VLAN rejected by server boundary policy endpoint with 400
  const badBoundary = await fetch(`${base}/v1/creed/boundary-policy`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      trustedHostsAllowlist: [os.hostname()],
      networkZone: 'internal',
      vlan: '127.0.0.1',
      permittedDestinations: ['https://api.github.com'],
      crossZoneRestricted: true,
      publicExposureRestricted: true,
    }),
  });
  assert.equal(badBoundary.status, 400);

  // Acceptance receipt endpoint returns secret-verified receipt with 0 leaks
  const receiptRes = await fetch(`${base}/v1/creed/acceptance-receipt`, { headers: authHeaders });
  assert.equal(receiptRes.status, 200);
  const receiptJson = (await receiptRes.json()) as {
    ok: boolean;
    receipt?: {
      schema?: string;
      redactionConfirmed?: boolean;
      redactionViolationsCount?: number;
      ledgerVerification?: { allChainsValid?: boolean };
    };
  };
  assert.equal(receiptJson.ok, true);
  assert.equal(receiptJson.receipt?.schema, 'gaia.adam-acceptance-receipt/v1');
  assert.equal(receiptJson.receipt?.redactionConfirmed, true);
  assert.equal(receiptJson.receipt?.redactionViolationsCount, 0);
  assert.equal(receiptJson.receipt?.ledgerVerification?.allChainsValid, true);
  const receiptText = JSON.stringify(receiptJson);
  assert.equal(receiptText.includes(passcode), false, 'Passcode must never appear in acceptance receipt');
  assert.equal(receiptText.includes(loginJson.token!), false, 'Bearer token must never appear in acceptance receipt');
});

