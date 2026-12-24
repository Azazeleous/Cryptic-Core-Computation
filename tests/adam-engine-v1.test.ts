import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AdamEngineV1,
  ADAM_CANONICAL_VERSION,
  ADAM_ENGINE_NAME,
  CANONICAL_ENTITY_ROLES,
  CANONICAL_ORIGIN,
  CANONICAL_ORIGIN_URI,
  EVIDENCE_PIPELINE_STAGES,
  HAMILTONIAN_TOTAL_SLOTS,
  OPERATIONAL_COLOR_PALETTE,
  formatHamiltonianSlot,
  parseHamiltonianSlot,
} from '../src/adamEngineV1.ts';
import { sha256Canonical } from '../src/adamGateAdmissionManifest.ts';
import { CrystallineAdmissionEngine } from '../src/crystallineAdmissionEngine.ts';

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'adam-engine-v1-test-'));
}

function createIsolatedEngine(tmpDir: string): AdamEngineV1 {
  return new AdamEngineV1({
    ledgerPath: path.join(tmpDir, 'adam_engine_v1_ledger.json'),
    nodesPath: path.join(tmpDir, 'adam_engine_nodes.json'),
    crystalline: new CrystallineAdmissionEngine(),
  });
}

test('1. Canonical vocabulary, Six-Voice Star roles, 16 pipeline stages, and Section 20 pre-indexed artifacts', () => {
  const tmpDir = makeTmpDir();
  try {
    const engine = createIsolatedEngine(tmpDir);
    const snap = engine.getGovernanceSnapshot();

    assert.equal(snap.engine, ADAM_ENGINE_NAME);
    assert.equal(snap.spec_version, ADAM_CANONICAL_VERSION);
    assert.equal(snap.canonical_origin, CANONICAL_ORIGIN);
    assert.equal(snap.canonical_origin_uri, CANONICAL_ORIGIN_URI);
    assert.equal(CANONICAL_ENTITY_ROLES.length, 6);
    assert.equal(EVIDENCE_PIPELINE_STAGES.length, 16);
    assert.equal(EVIDENCE_PIPELINE_STAGES[0], 'DISCOVER');
    assert.equal(EVIDENCE_PIPELINE_STAGES[15], 'PUBLISH_ACTIVATE');
    assert.equal(OPERATIONAL_COLOR_PALETTE.CANONICAL_ROOT_SYMBOLIC.hex, '#FFD700');

    // Section 20 artifacts pre-indexed with MASTER_AUTHORITY_ISE_BYPASS.docx quarantined
    assert.equal(snap.artifacts.total, 5);
    assert.equal(snap.artifacts.quarantined_count, 1);
    const ise = snap.artifacts.items.find((a) => a.artifact_id === 'ART-SEC20-ISE-BYPASS');
    assert.ok(ise);
    assert.equal(ise.quarantined, true);
    assert.equal(ise.risk, 'CRITICAL');
    assert.equal(ise.evidence_level, 'L0');
    assert.equal(ise.classification, 'QUARANTINED_FROM_PRODUCTION');

    // Watch tick is strictly read-only
    const tick = engine.getWatchTick('FWD', 42);
    assert.equal(tick.slot_id, 'H:FWD:042');
    assert.equal(tick.slot_class, 'LOGICAL');
    assert.equal(tick.authorizes_action, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('2. Section 2 Duality & Traversal Law blocks GOD <-> GAIA and enforces 8 conditions on ADAM <-> EVE', () => {
  const tmpDir = makeTmpDir();
  try {
    const engine = createIsolatedEngine(tmpDir);

    // Direct GOD -> GAIA crossing MUST be blocked & quarantined
    const blocked = engine.evaluateTraversal({
      source: 'GOD',
      destination: 'GAIA',
      capability: 'direct.override',
      authorization_id: 'auth:op:1',
      actor_id: 'operator@test',
      payload: { cmd: 'bypass' },
      evidence_refs: ['ev:1'],
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.status, 'BLOCKED');
    assert.equal(blocked.policy, 'QUARANTINE');
    assert.equal(blocked.result.permitted, false);
    assert.ok(blocked.errors.some((e) => e.includes('DUALITY_VIOLATION')));
    assert.ok(blocked.receipt_id);

    // GAIA -> GOD direct crossing MUST also be blocked & quarantined
    const reverseBlocked = engine.evaluateTraversal({
      source: 'GAIA',
      destination: 'GOD',
      capability: 'ui.escalate',
      authorization_id: 'auth:op:2',
      actor_id: 'operator@test',
      payload: { ui: true },
      evidence_refs: ['ev:2'],
    });
    assert.equal(reverseBlocked.ok, false);
    assert.equal(reverseBlocked.policy, 'QUARANTINE');

    // ADAM -> EVE with mismatched payload hash MUST be denied
    const badHash = engine.evaluateTraversal({
      source: 'ADAM',
      destination: 'EVE',
      capability: 'adam.eve.courier',
      authorization_id: 'auth:op:3',
      actor_id: 'operator@test',
      payload: { artifact: 'a1' },
      payload_sha256: 'deadbeef'.repeat(8),
      evidence_refs: ['ev:3'],
    });
    assert.equal(badHash.ok, false);
    assert.equal(badHash.policy, 'DENY');
    assert.ok(badHash.errors.includes('PAYLOAD_HASH_MISMATCH'));

    // ADAM -> EVE with valid capability, authorization, evidence, and matching payload hash MUST pass
    const payload = { artifact: 'a1', stage: 'VERIFY' };
    const allowed = engine.evaluateTraversal({
      source: 'ADAM',
      destination: 'EVE',
      capability: 'adam.eve.courier',
      authorization_id: 'auth:op:4',
      actor_id: 'operator@test',
      payload,
      payload_sha256: sha256Canonical(payload),
      evidence_refs: ['sha256:abc123'],
    });
    assert.equal(allowed.ok, true);
    assert.equal(allowed.status, 'COMPLETE');
    assert.equal(allowed.policy, 'ALLOW');
    assert.equal(allowed.evidence_level, 'L4');
    assert.equal(allowed.result.permitted, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('3. 720-slot Hamiltonian registry starts LOGICAL/L0, rejects private keys, and persists PHYSICAL attestation with 0600 perms', () => {
  const tmpDir = makeTmpDir();
  try {
    const engine = createIsolatedEngine(tmpDir);
    const listAll = engine.listNodeSlots({ limit: 720 });
    assert.equal(listAll.total, HAMILTONIAN_TOTAL_SLOTS);
    assert.equal(listAll.counts.LOGICAL, 720);
    assert.equal(listAll.counts.VIRTUAL, 0);
    assert.equal(listAll.counts.PHYSICAL, 0);
    assert.equal(formatHamiltonianSlot('REV', 7), 'H:REV:007');
    assert.deepEqual(parseHamiltonianSlot('H:REV:007'), { direction: 'REV', degree: 7 });
    assert.equal(parseHamiltonianSlot('H:FWD:360'), null);

    // Generate real Ed25519 keypair for attestation test
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

    // Private key MUST be rejected
    const privRejected = engine.attestNodeSlot({
      slot: 'H:FWD:001',
      target_class: 'PHYSICAL',
      device_id: 'jetson-orin-01',
      hardware_id: 'hw-orin-1234',
      os_fingerprint: 'ubuntu-22.04-l4t',
      attestation_verified: true,
      public_key_pem: privPem,
      capability_lease: 'lease:jetson-01',
      health_state: 'HEALTHY',
      actor_id: 'operator@test',
      authorization_id: 'auth:op:5',
    });
    assert.equal(privRejected.ok, false);
    assert.equal(privRejected.policy, 'DENY');
    assert.ok(privRejected.errors.some((e) => e.includes('PRIVATE_KEY_REJECTED')));

    // Valid attestation succeeds and persists to disk with 0600 permissions
    const attested = engine.attestNodeSlot({
      slot: 'H:FWD:001',
      target_class: 'PHYSICAL',
      device_id: 'jetson-orin-01',
      hardware_id: 'hw-orin-1234',
      os_fingerprint: 'ubuntu-22.04-l4t',
      attestation_verified: true,
      public_key_pem: pubPem,
      capability_lease: 'lease:jetson-01',
      health_state: 'HEALTHY',
      actor_id: 'operator@test',
      authorization_id: 'auth:op:6',
    });
    assert.equal(attested.ok, true);
    assert.equal(attested.evidence_level, 'L4');
    assert.equal(attested.result?.class, 'PHYSICAL');
    assert.equal(attested.result?.telemetry_source, 'MEASURED');
    assert.ok(attested.result?.public_key_fingerprint);

    const nodesFile = path.join(tmpDir, 'adam_engine_nodes.json');
    const st = fs.statSync(nodesFile);
    assert.equal(st.mode & 0o077, 0, 'Nodes registry must be owner-only 0600');

    // Reload from disk and confirm persistence
    const reloaded = createIsolatedEngine(tmpDir);
    const after = reloaded.listNodeSlots({ slotClass: 'PHYSICAL' });
    assert.equal(after.counts.PHYSICAL, 1);
    assert.equal(after.counts.LOGICAL, 719);
    assert.equal(after.slots[0].slot, 'H:FWD:001');
    assert.equal(after.slots[0].device_id, 'jetson-orin-01');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4. Artifact ingestion rejects RIGHTS_SECURED and Crossvoid quarantines secrets & fake locators', () => {
  const tmpDir = makeTmpDir();
  try {
    const engine = createIsolatedEngine(tmpDir);

    // Reject unconditional RIGHTS_SECURED
    const badIp = engine.ingestArtifact({
      filename: 'clean_doc.json',
      source_locator: 'repo://cryptic-news/clean_doc.json',
      content: { hello: 'world' },
      actor_id: 'operator@test',
      authorization_id: 'auth:op:7',
      ip_status: 'RIGHTS_SECURED' as unknown as 'CLAIMED',
    });
    assert.equal(badIp.ok, false);
    assert.ok(badIp.errors.some((e) => e.includes('INVALID_IP_STATUS')));
    assert.equal(badIp.result.artifact.ip_status, 'UNRESOLVED');

    // Quarantine fake locator
    const fakeLoc = engine.ingestArtifact({
      filename: 'placeholder_sample.json',
      source_locator: 'https://example.com/fake/test.json',
      content: { value: 1 },
      actor_id: 'operator@test',
      authorization_id: 'auth:op:8',
    });
    assert.equal(fakeLoc.ok, true);
    assert.equal(fakeLoc.status, 'BLOCKED');
    assert.equal(fakeLoc.policy, 'QUARANTINE');
    assert.equal(fakeLoc.result.artifact.quarantined, true);

    // Quarantine & redact leaked secret pattern
    const leaked = engine.ingestArtifact({
      filename: 'config_dump.txt',
      source_locator: 'local://workspace/config_dump.txt',
      content: { token: 'ghp_1234567890abcdef1234567890abcdef1234' },
      actor_id: 'operator@test',
      authorization_id: 'auth:op:9',
    });
    assert.equal(leaked.status, 'BLOCKED');
    assert.equal(leaked.policy, 'QUARANTINE');
    assert.equal(leaked.result.artifact.quarantined, true);
    const ledgerText = fs.readFileSync(path.join(tmpDir, 'adam_engine_v1_ledger.json'), 'utf8');
    assert.ok(!ledgerText.includes('ghp_1234567890abcdef1234567890abcdef1234'), 'Secret must never persist unredacted');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('5. Independent EVE verification preserves dissent & turns PASS on quarantined artifact into CONFLICT', () => {
  const tmpDir = makeTmpDir();
  try {
    const engine = createIsolatedEngine(tmpDir);
    const eve = engine.runEveVerification({
      target_artifact_id: 'ART-SEC20-ISE-BYPASS',
      claimed_verdict: 'PASS',
      dissent_note: 'Quarantined ISE bypass script must never pass.',
      source_evidence_refs: ['sec20:ise-bypass'],
      actor_id: 'eve-auditor@test',
      authorization_id: 'auth:op:10',
    });
    assert.equal(eve.ok, true);
    assert.equal(eve.result.verdict, 'CONFLICT');
    assert.equal(eve.result.immutable, true);
    assert.equal(eve.policy, 'DENY');
    assert.ok(eve.result.negative_evidence.length > 0);
    assert.equal(engine.listEveVerifications().length, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('6. Remedy cards enforce rollback metadata & L5 Production Promotion refuses mocks, quarantined items, and missing predicates', () => {
  const tmpDir = makeTmpDir();
  try {
    const engine = createIsolatedEngine(tmpDir);

    // Remedy without rollback MUST fail
    const noRollback = engine.recordRemedyCard({
      defect: 'Unpinned firewall rule',
      evidence: ['ev:fw-1'],
      proposed_action: 'Restrict port 3389',
      required_authorization: 'ARCHITECT',
      expected_observable_result: 'Port 3389 closed',
      rollback: '',
      verification_command: 'ss -tulnp',
      actor_id: 'operator@test',
      authorization_id: 'auth:op:11',
    });
    assert.equal(noRollback.ok, false);
    assert.ok(noRollback.errors.some((e) => e.includes('MISSING_ROLLBACK_METADATA')));

    // Remedy with rollback succeeds
    const okRemedy = engine.recordRemedyCard({
      defect: 'Unpinned firewall rule',
      evidence: ['ev:fw-1'],
      proposed_action: 'Restrict port 3389',
      required_authorization: 'ARCHITECT',
      expected_observable_result: 'Port 3389 closed',
      rollback: 'Restore snapshot fw-backup-001',
      verification_command: 'ss -tulnp',
      actor_id: 'operator@test',
      authorization_id: 'auth:op:12',
    });
    assert.equal(okRemedy.ok, true);
    assert.equal(okRemedy.policy, 'REQUIRE_APPROVAL');
    assert.equal(engine.listRemedies().length, 1);

    // Ingest clean artifact
    const ingested = engine.ingestArtifact({
      filename: 'verified_module.ts',
      source_locator: 'repo://cryptic-news/verified_module.ts',
      content: { module: 'verified_module', checksum: 'ok' },
      actor_id: 'operator@test',
      authorization_id: 'auth:op:13',
      ip_status: 'CLAIMED',
    });
    const artId = ingested.result.artifact.artifact_id;

    // Quarantined artifact promotion MUST fail
    const qProm = engine.evaluateProductionPromotion({
      artifact_id: 'ART-SEC20-ISE-BYPASS',
      actor_id: 'operator@test',
      authorization_id: 'auth:op:14',
      receipt_id: 'rcpt_test_1',
      predicates: {
        SOURCE_VALID: true,
        HASH_VALID: true,
        PROVENANCE_VALID: true,
        DEPENDENCIES_RESOLVED: true,
        EXECUTION_VALID: true,
        SECURITY_VALID: true,
        AUTHORIZATION_VALID: true,
        REPRODUCIBLE: true,
        LEDGER_COMMITTED: true,
      },
    });
    assert.equal(qProm.ok, false);
    assert.ok(qProm.result.failed_predicates.includes('ARTIFACT_QUARANTINED'));

    // Mock/simulation promotion MUST fail
    const mockProm = engine.evaluateProductionPromotion({
      artifact_id: artId,
      actor_id: 'operator@test',
      authorization_id: 'auth:op:15',
      receipt_id: ingested.receipt_id!,
      is_mock_or_simulation: true,
      predicates: {
        SOURCE_VALID: true,
        HASH_VALID: true,
        PROVENANCE_VALID: true,
        DEPENDENCIES_RESOLVED: true,
        EXECUTION_VALID: true,
        SECURITY_VALID: true,
        AUTHORIZATION_VALID: true,
        REPRODUCIBLE: true,
        LEDGER_COMMITTED: true,
      },
    });
    assert.equal(mockProm.ok, false);
    assert.ok(mockProm.result.failed_predicates.includes('MOCK_OR_SIMULATION_FORBIDDEN_FOR_PRODUCTION'));

    // All 9 predicates + receipt -> L5 PROMOTED
    const validProm = engine.evaluateProductionPromotion({
      artifact_id: artId,
      actor_id: 'operator@test',
      authorization_id: 'auth:op:16',
      receipt_id: ingested.receipt_id!,
      predicates: {
        SOURCE_VALID: true,
        HASH_VALID: true,
        PROVENANCE_VALID: true,
        DEPENDENCIES_RESOLVED: true,
        EXECUTION_VALID: true,
        SECURITY_VALID: true,
        AUTHORIZATION_VALID: true,
        REPRODUCIBLE: true,
        LEDGER_COMMITTED: true,
      },
    });
    assert.equal(validProm.ok, true);
    assert.equal(validProm.evidence_level, 'L5');
    assert.equal(validProm.policy, 'ALLOW');
    assert.equal(validProm.result.promoted, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('7. Sovereign Pandora GitHub bootstrap rejects PAT, unapproved workflows, Pages secrets, and fails closed when unconfigured', () => {
  const tmpDir = makeTmpDir();
  try {
    const engine = createIsolatedEngine(tmpDir);

    const patRejected = engine.planSovereignPandoraBootstrap({
      account_id: 'brandon-hamilton',
      repo_name: 'gaia-world-pandora',
      github_auth_mode: 'PAT',
      actor_id: 'operator@test',
      authorization_id: 'auth:op:17',
    });
    assert.equal(patRejected.ok, false);
    assert.ok(patRejected.errors.some((e) => e.includes('PAT_DISCOURAGED_BY_POLICY')));

    const secretPages = engine.planSovereignPandoraBootstrap({
      account_id: 'brandon-hamilton',
      repo_name: 'gaia-world-pandora',
      github_auth_mode: 'GITHUB_APP',
      public_world_files: { 'index.html': 'const key = "sk-live-secret1234567890abcdef1234";' },
      actor_id: 'operator@test',
      authorization_id: 'auth:op:18',
    });
    assert.equal(secretPages.ok, false);
    assert.equal(secretPages.result.pages_boundary_verified, false);
    assert.ok(secretPages.errors.some((e) => e.includes('PAGES_SECRET_BOUNDARY_VIOLATION')));

    const validPlan = engine.planSovereignPandoraBootstrap({
      account_id: 'brandon-hamilton',
      repo_name: 'gaia-world-pandora',
      github_auth_mode: 'GITHUB_APP',
      include_workflows: true,
      workflow_approved_by: 'Brandon Demeiso Hamilton',
      public_world_files: { 'index.html': '<h1>Public World</h1>' },
      actor_id: 'operator@test',
      authorization_id: 'auth:op:19',
    });
    assert.equal(validPlan.ok, true);
    assert.equal(validPlan.result.pages_boundary_verified, true);
    assert.ok(validPlan.result.bootstrap_files.includes('/.adam/manifest.json'));
    assert.ok(validPlan.result.bootstrap_files.includes('/.github/workflows/pages.yml'));
    // Without GITHUB_APP_ID configured, remote execution stays cleanly blocked
    if (!process.env.GITHUB_APP_ID) {
      assert.equal(validPlan.result.remote_execution_status, 'BLOCKED_UNCONFIGURED_GITHUB_APP');
      assert.equal(validPlan.status, 'BLOCKED');
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('8. Persistent SHA-256 ledger survives reload with 0600 permissions and detects tampering', () => {
  const tmpDir = makeTmpDir();
  try {
    const ledgerFile = path.join(tmpDir, 'adam_engine_v1_ledger.json');
    const engine = createIsolatedEngine(tmpDir);
    const e1 = engine.appendCanonicalEvent({
      actor_id: 'operator@test',
      actor_type: 'ARCHITECT',
      module: 'test-suite',
      action: 'GENESIS_CHECK',
      stage: 'LEDGER_COMMIT',
      payload: { step: 1 },
      evidence_level: 'L2',
      verification_status: 'PASS',
      verifier: 'TEST-RUNNER',
      risk: 'LOW',
      risk_reason: 'Initial ledger entry',
      policy_decision: 'ALLOW',
    });
    const e2 = engine.appendCanonicalEvent({
      actor_id: 'operator@test',
      actor_type: 'ADAM',
      module: 'test-suite',
      action: 'SECOND_CHECK',
      stage: 'LEDGER_COMMIT',
      payload: { step: 2 },
      evidence_level: 'L3',
      verification_status: 'PASS',
      verifier: 'TEST-RUNNER',
      risk: 'LOW',
      risk_reason: 'Second chained entry',
      policy_decision: 'ALLOW',
    });
    assert.equal(e2.chain.parent_event_hash, e1.chain.event_hash);
    assert.equal(fs.statSync(ledgerFile).mode & 0o077, 0, 'Ledger file must be 0600');

    // Reload cleanly
    const reloaded = createIsolatedEngine(tmpDir);
    const validCheck = reloaded.verifyLedgerChain();
    assert.equal(validCheck.valid, true);
    assert.equal(validCheck.total_entries, 2);
    assert.ok(reloaded.getLedgerEntry(e1.identity.receipt_id));

    // Tamper with entry 1 payload on disk and reload -> verifyLedgerChain MUST fail
    const raw = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
    raw.entries[0].payload.step = 999;
    fs.writeFileSync(ledgerFile, JSON.stringify(raw, null, 2), { mode: 0o600 });

    const tampered = createIsolatedEngine(tmpDir);
    const failCheck = tampered.verifyLedgerChain();
    assert.equal(failCheck.valid, false);
    assert.equal(failCheck.broken_at_sequence, 1);
    assert.ok(failCheck.reason.includes('Tampered'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('9. Live HTTP /api/v1/adam/* read-only endpoints and 401 fail-closed auth guards on localhost:3000', async () => {
  const base = 'http://127.0.0.1:3000';
  let reachable = false;
  try {
    const ping = await fetch(`${base}/api/v1/adam/status`);
    reachable = ping.status === 200;
    if (reachable) {
      const statusJson = (await ping.json()) as {
        ok: boolean;
        status: string;
        result: {
          engine: string;
          canonical_origin: string;
          hamiltonian_slots: { total: number; counts: { LOGICAL: number; PHYSICAL: number } };
          artifacts: { total: number; quarantined_count: number };
          ledger: { valid: boolean };
        };
      };
      assert.equal(statusJson.ok, true);
      assert.equal(statusJson.status, 'COMPLETE');
      assert.equal(statusJson.result.engine, 'ADAM_ENGINE_v1');
      assert.equal(statusJson.result.canonical_origin, '0.0.0');
      assert.equal(statusJson.result.hamiltonian_slots.total, 720);
      assert.equal(statusJson.result.artifacts.quarantined_count, 1);
      assert.equal(statusJson.result.ledger.valid, true);
    }
  } catch {
    reachable = false;
  }

  assert.equal(reachable, true, 'Live dev server must expose GET /api/v1/adam/status with HTTP 200');

  // Nodes endpoint
  const nodesRes = await fetch(`${base}/api/v1/adam/nodes?direction=FWD&limit=5`);
  assert.equal(nodesRes.status, 200);
  const nodesJson = (await nodesRes.json()) as {
    ok: boolean;
    result: { slots: Array<{ slot: string }>; watch_tick: { authorizes_action: boolean } };
  };
  assert.equal(nodesJson.ok, true);
  assert.equal(nodesJson.result.slots.length, 5);
  assert.equal(nodesJson.result.slots[0].slot, 'H:FWD:000');
  assert.equal(nodesJson.result.watch_tick.authorizes_action, false);

  // Ledger & 404 lookup
  const ledgerRes = await fetch(`${base}/api/v1/adam/ledger?limit=5`);
  assert.equal(ledgerRes.status, 200);
  const missingRes = await fetch(`${base}/api/v1/adam/ledger/nonexistent-receipt-id`);
  assert.equal(missingRes.status, 404);
  const missingJson = (await missingRes.json()) as { ok: boolean; policy: string };
  assert.equal(missingJson.ok, false);
  assert.equal(missingJson.policy, 'DENY');

  // Remedies read-only endpoint
  const remRes = await fetch(`${base}/api/v1/adam/remedies`);
  assert.equal(remRes.status, 200);

  // All authenticated POST routes MUST return 401 with Section 27 fail-closed envelope when unauthenticated
  const protectedPosts = [
    '/api/v1/adam/events',
    '/api/v1/adam/artifacts/ingest',
    '/api/v1/adam/verify',
    '/api/v1/adam/remedies',
    '/api/v1/adam/traverse',
    '/api/v1/adam/nodes/H%3AFWD%3A000/attest',
    '/api/v1/adam/promote',
    '/api/v1/adam/github/bootstrap',
  ];
  for (const endpoint of protectedPosts) {
    const res = await fetch(`${base}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 401, `${endpoint} must return 401 without operator auth`);
    const body = (await res.json()) as { ok: boolean; status: string; policy: string; evidence_level: string };
    assert.equal(body.ok, false);
    assert.equal(body.status, 'BLOCKED');
    assert.equal(body.policy, 'DENY');
    assert.equal(body.evidence_level, 'L0');
  }
});

test('10. Live HTTP 3-line JSON login credentials reject partial/invalid credentials and unlock on exact match', async () => {
  const base = 'http://127.0.0.1:3000';
  const envText = fs.existsSync(path.resolve(process.cwd(), '.env'))
    ? fs.readFileSync(path.resolve(process.cwd(), '.env'), 'utf8')
    : '';
  const readEnv = (key: string): string => {
    const m = envText.match(new RegExp(`^${key}=(.+)$`, 'm'));
    return m ? m[1].trim().replace(/^['"]|['"]$/g, '') : '';
  };
  const name = readEnv('GAIA_ADMIN_NAME');
  const email = readEnv('GAIA_ADMIN_EMAIL');
  const passcode = readEnv('GAIA_ADMIN_PASSCODE');
  assert.ok(name && email && passcode, 'Expected GAIA_ADMIN_NAME, GAIA_ADMIN_EMAIL, and GAIA_ADMIN_PASSCODE in .env');

  // Missing line -> 401
  const missingLine = await fetch(`${base}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'json_credentials', name, email, passcode: '' }),
  });
  assert.equal(missingLine.status, 401);

  // Wrong name -> 401
  const wrongName = await fetch(`${base}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'json_credentials', name: 'Wrong Name', email, passcode }),
  });
  assert.equal(wrongName.status, 401);

  // Wrong email -> 401
  const wrongEmail = await fetch(`${base}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'json_credentials', name, email: 'wrong@example.com', passcode }),
  });
  assert.equal(wrongEmail.status, 401);

  // Wrong passcode -> 401
  const wrongPass = await fetch(`${base}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'json_credentials', name, email, passcode: '000000' }),
  });
  assert.equal(wrongPass.status, 401);

  // Exact 3-line JSON credentials -> 200 + Bearer token verified by /v1/auth/status
  const okRes = await fetch(`${base}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'json_credentials', name, email, passcode }),
  });
  assert.equal(okRes.status, 200);
  const okJson = (await okRes.json()) as { ok: boolean; token?: string; subject?: string; email?: string; authMethod?: string };
  assert.equal(okJson.ok, true);
  assert.equal(okJson.subject, name);
  assert.equal(okJson.email, email);
  assert.equal(okJson.authMethod, 'JSON_CREDENTIALS');
  assert.ok(typeof okJson.token === 'string' && okJson.token.length > 20);

  const statusRes = await fetch(`${base}/v1/auth/status`, {
    headers: { Authorization: `Bearer ${okJson.token}` },
  });
  assert.equal(statusRes.status, 200);
  const statusJson = (await statusRes.json()) as { authenticated: boolean; subject: string; authMethod: string };
  assert.equal(statusJson.authenticated, true);
  assert.equal(statusJson.subject, name);
  assert.equal(statusJson.authMethod, 'JSON_CREDENTIALS');
});
