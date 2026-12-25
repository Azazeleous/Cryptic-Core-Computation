import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createRemembralKernel,
  azazelRemembralKernel,
} from '../src/azazelRemembralKernel.ts';
import {
  dispatchXtermCommand,
  CordovaCliCoreRouter,
  type XtermPrincipal,
} from '../src/xtermMultiUserRouter.ts';
import { persistentAccountRegistry } from '../src/githubOAuthMultiUser.ts';
import {
  DEFAULT_NUM_LANES,
  DEFAULT_CONCURRENT_WORKERS,
  verifyCandidateSpace,
  computeRfc8785Provenance,
  rfc8785CanonicalJson,
  PowWorkerManager,
} from '../src/powWorkerManager.ts';
import { MultiChainMiningOrchestrator } from '../src/multiChainMiningOrchestrator.ts';
import { LocalBoundedWorkerPoolProvider } from '../src/adamOperationalProviders.ts';

test('Azazels I|I| Ledger Remembral Kernel: Lifecycle, Temporal Bounds & FNV-1a', () => {
  const kernel = createRemembralKernel({
    seed: 'test-architect-azazel',
    microdotEnabled: true,
    autoBindLifecycle: false,
  });

  const state0 = kernel.getState();
  assert.equal(state0.seed, 'test-architect-azazel');
  assert.ok(state0.instanceId.startsWith('NODE-'));

  // Save manual checkpoint
  const beacon1 = kernel.saveCheckpoint('TEST_CHECKPOINT', 'TestTab', true);
  assert.ok(beacon1.kernel_beacon);
  assert.equal(beacon1.kernel_beacon.session_started_at?.active_tab, undefined);
  assert.ok(beacon1.kernel_beacon.session_started_at?.swatch_beat);
  assert.ok(beacon1.kernel_beacon.session_ended_at?.swatch_beat);

  // Deterministic FNV-1a
  const h1 = kernel.computeFnv1a32('AZAZEL_PRIME_STRING');
  const h2 = kernel.computeFnv1a32('AZAZEL_PRIME_STRING');
  assert.equal(h1, h2);
  assert.equal(h1.length, 8);
});

test('Azazels I|I| Ledger: Meta-Taint Microdot Forging, Steganography & Lineage Audit', () => {
  const kernel = createRemembralKernel({
    seed: 'steganography-seed',
    microdotEnabled: true,
    autoBindLifecycle: false,
  });

  // Forge microdot
  const dot1 = kernel.forgeMetaTaintMicrodot('TEST_VEC_1', new Date().toISOString(), 'A1B2C3D4');
  assert.equal(dot1.enabled, true);
  assert.equal(dot1.generation, 1);
  assert.ok(dot1.sigil.startsWith('μDot['));
  assert.ok(dot1.zeroWidthCarrier.length > 0);

  // Steganographic Carrier inspection
  const carrierText = `Normal Visible Output Packet${dot1.zeroWidthCarrier}`;
  const inspection = kernel.inspectMicrodotCarrier(carrierText);
  assert.ok(inspection);
  assert.equal(inspection.detected, true);
  assert.equal(inspection.extractedHash, dot1.dotHash);
  assert.equal(inspection.verifiedInLedger, true);

  // Unbroken lineage audit
  const dot2 = kernel.forgeMetaTaintMicrodot('TEST_VEC_2', new Date().toISOString(), 'E5F60718');
  assert.equal(dot2.generation, 2);
  assert.equal(dot2.prevHash, dot1.dotHash);

  const audit = kernel.verifyMicrodotLineage();
  assert.equal(audit.valid, true);
  assert.equal(audit.checkedCount, 2);
  assert.equal(audit.brokenLinks.length, 0);

  // Microdot toggle
  const toggleOff = kernel.setMicrodotEnabled(false);
  assert.equal(toggleOff.microdotEnabled, false);
  const dormantDot = kernel.forgeMetaTaintMicrodot('DORMANT', new Date().toISOString(), '00000000');
  assert.equal(dormantDot.enabled, false);
  assert.equal(dormantDot.sigil, 'μDot[OFF]');
});

test('Azazels I|I| Ledger: Intelligence Interaction (II) & Totality (I|I|) Operations', () => {
  const kernel = createRemembralKernel({
    seed: 'totality-seed',
    microdotEnabled: true,
    autoBindLifecycle: false,
  });

  // Intelligence Interaction (II)
  const ii = kernel.II('CALIBRATE_SENSOR_GRID', { sensorId: 'grid_7', frequencyKhz: 1420 });
  assert.ok(ii.id.startsWith('II-'));
  assert.equal(ii.intent, 'CALIBRATE_SENSOR_GRID');
  assert.ok(ii.microdotSigil.startsWith('μDot['));

  // Totality Operations (|| bound with II)
  const syncRes = kernel['I|I|']('SYNC', {
    track: 'parallel-lane-alpha',
    statePatch: { status: 'OPTIMIZED', priority: 1 },
    intent: 'SYNC_ALPHA_LANE',
  });
  assert.equal(syncRes.op, 'SYNC');
  assert.ok(syncRes.totalityDigest);
  assert.ok(syncRes.parallelTracks_II_bound['parallel-lane-alpha']);
  assert.ok(syncRes.latestInteraction_II);

  // Fork & Merge
  kernel['I|I|']('FORK', {
    track: 'parallel-lane-beta',
    statePatch: { branch: 'quantum-fold' },
  });
  const stateAfterFork = kernel.getState();
  assert.ok(stateAfterFork.parallelTracks['parallel-lane-beta']);

  kernel['I|I|']('MERGE', {
    track: 'parallel-lane-beta',
  });
  const stateAfterMerge = kernel.getState();
  assert.ok(stateAfterMerge.parallelTracks.primary);

  // Lineage verification via Totality
  const verifyRes = kernel['I|I|']('VERIFY');
  assert.ok(verifyRes.verificationReport);
  assert.equal(verifyRes.verificationReport.valid, true);
});

test('Azazels I|I| Ledger: Higher-Order wrapAPI pre/post checkpointing', async () => {
  const kernel = createRemembralKernel({
    seed: 'wrapper-seed',
    microdotEnabled: true,
    autoBindLifecycle: false,
  });

  const sampleApi = async (req: { value: number }, ctx: { headers: Record<string, string> }) => {
    assert.ok(ctx.headers['X-Remembral-Microdot']);
    assert.ok(ctx.headers['X-Remembral-Beacon']);
    return req.value * 2;
  };

  const wrapped = kernel.wrapAPI(sampleApi, { operationName: 'double_val' });
  const res = await wrapped({ value: 21 });
  assert.equal(res.data, 42);
  assert.ok(res._remembral);
  assert.ok(res._remembral.meta_taint_microdot.sigil);
});

test('xterm.js Stdin/Stdout Router: Azazel, III and II Command Integration', async () => {
  const cordova = new CordovaCliCoreRouter();
  const principal: XtermPrincipal = {
    userId: 'test_operator_azazel',
    subject: 'Architect Azazel',
    email: 'machackabook@gmail.com',
    provider: 'LOCKED_AUTH',
  };
  const deps = {
    cordova,
    accounts: persistentAccountRegistry,
    listParticipants: () => [],
  };

  // 1. azazel status
  const statusRes = await dispatchXtermCommand('azazel status', principal, deps);
  assert.equal(statusRes.ok, true);
  assert.equal(statusRes.router, 'AZAZEL');
  assert.ok(statusRes.stdout.some((l) => l.includes('AZAZELS I|I| LEDGER')));

  // 2. azazel verify
  const verifyRes = await dispatchXtermCommand('azazel verify', principal, deps);
  assert.equal(verifyRes.ok, true);
  assert.equal(verifyRes.router, 'AZAZEL');
  assert.ok(verifyRes.stdout.some((l) => l.includes('AZAZEL MICRODOT LINEAGE AUDIT: VERIFIED')));

  // 3. azazel microdot on
  const microdotRes = await dispatchXtermCommand('azazel microdot on', principal, deps);
  assert.equal(microdotRes.ok, true);
  assert.ok(microdotRes.stdout.some((l) => l.includes('ENABLED (ACTIVE)')));

  // 4. iii totality command
  const iiiRes = await dispatchXtermCommand('iii SYNC terminal-track {"verified":true}', principal, deps);
  assert.equal(iiiRes.ok, true);
  assert.equal(iiiRes.router, 'TOTALITY');
  assert.ok(iiiRes.stdout.some((l) => l.includes('I|I| TOTALITY')));

  // 5. ii intelligence interaction
  const iiRes = await dispatchXtermCommand('ii VERIFY_OPERATOR_CREDENTIALS {"auth":"LOCKED"}', principal, deps);
  assert.equal(iiRes.ok, true);
  assert.equal(iiRes.router, 'AZAZEL');
  assert.ok(iiRes.stdout.some((l) => l.includes('INTELLIGENCE INTERACTION (II) RECORDED')));
});

test('Worker & Lane Scaling: 2048 Workers across 8 Lanes with Non-Overlapping Invariant', () => {
  assert.equal(DEFAULT_NUM_LANES, 8);
  assert.equal(DEFAULT_CONCURRENT_WORKERS, 2048);

  const workersPerLane = DEFAULT_CONCURRENT_WORKERS / DEFAULT_NUM_LANES;
  assert.equal(workersPerLane, 256);

  const powManager = new PowWorkerManager(8, 2048);
  assert.equal(powManager.getLaneCount(), 8);
  assert.equal(powManager.getWorkerCount(), 2048);

  const baseNonce = 1048576;
  const spanPerWorker = 65536;
  const matrix = powManager.getCandidateSpaceMatrix(baseNonce, spanPerWorker);

  assert.equal(matrix.length, 2048);

  // Invariant 1: All candidate partitions are verified valid uint32 ranges
  for (let i = 0; i < matrix.length; i++) {
    const entry = matrix[i];
    assert.equal(entry.verified, true);
    assert.ok(entry.startNonce <= entry.endNonce);
    assert.ok(entry.endNonce <= 0xffffffff);
    assert.ok(entry.sha256CandidateProvenance.length === 64);
  }

  // Invariant 2: Strictly non-overlapping contiguous candidate space throughout
  for (let i = 1; i < matrix.length; i++) {
    const prev = matrix[i - 1];
    const curr = matrix[i];
    assert.equal(curr.startNonce, prev.endNonce + 1, `Gap or collision between worker ${prev.workerId} and ${curr.workerId}`);
  }
});

test('Deterministic RFC 8785 Canonical JSON Serialization & Provenance Hash', () => {
  // Test canonical sorting invariant: different property insertion orders must yield identical canonical JSON & SHA-256
  const objA = {
    z_last: 'end',
    a_first: 'start',
    laneId: 7,
    m_mid: { c: 3, a: 1, b: 2 },
    workers: [1, 2, 3],
  };

  const objB = {
    workers: [1, 2, 3],
    a_first: 'start',
    m_mid: { b: 2, a: 1, c: 3 },
    z_last: 'end',
    laneId: 7,
  };

  const jsonA = rfc8785CanonicalJson(objA);
  const jsonB = rfc8785CanonicalJson(objB);
  assert.equal(jsonA, jsonB);

  const provA = computeRfc8785Provenance(objA);
  const provB = computeRfc8785Provenance(objB);
  assert.equal(provA.sha256, provB.sha256);
  assert.equal(provA.sha256.length, 64);
});

test('MultiChainMiningOrchestrator: 8 Concurrent Mining Lanes & 2048 Coprime Workers', () => {
  const orchestrator = new MultiChainMiningOrchestrator();
  const status = orchestrator.getStatus();

  // Exactly 8 concurrent engines / lanes
  assert.equal(status.lanes.length, 8);
  const laneIds = status.lanes.map((l) => l.id);
  assert.deepEqual(laneIds, [
    'btc-pow',
    'eth-keccak',
    'hamiltonian-dye',
    'torsion-sing',
    'quine-sprocket',
    'omega39-bigint',
    'weyl-godel',
    'azazel-lattice',
  ]);

  // Scaled to 2048 concurrent active coprime worker threads
  assert.equal(status.coprimeThreadsCount, 2048);
});

test('LocalBoundedWorkerPoolProvider: Capacity scaled to 2048 concurrent workers', () => {
  const pool = new LocalBoundedWorkerPoolProvider(2048);
  const stats = pool.getStats();
  assert.equal(stats.workerSlotsTotal, 2048);
  assert.equal(stats.workerSlotsFree, 2048);
  assert.equal(stats.activeWorkers, 0);
});
