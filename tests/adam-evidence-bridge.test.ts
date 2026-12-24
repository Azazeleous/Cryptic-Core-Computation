import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveAdmissionDecision,
  normalizeUpstreamPredicateState,
  collectRuntimeCapacityEvidence,
} from '../src/adamEvidenceBridge.ts';

test('an upstream PASS remains NOT_VERIFIED until independently checked', () => {
  const result = normalizeUpstreamPredicateState('PASS');
  assert.equal(result.status, 'NOT_VERIFIED');
  assert.equal(result.reportedState, 'PASS');
});

test('an explicit upstream FAIL remains a denial signal', () => {
  const result = normalizeUpstreamPredicateState('FAIL');
  assert.equal(result.status, 'FAIL');
});

test('any failed predicate denies admission', () => {
  const result = deriveAdmissionDecision({
    authorization: 'PASS',
    capacity: 'PASS',
    verification: 'FAIL',
    boundary: 'PASS',
    provenancePrivacy: 'PASS',
  });
  assert.deepEqual(result, { decision: 'DENY', verdict: 'RED', admitted: false });
});

test('missing evidence keeps admission pending', () => {
  const result = deriveAdmissionDecision({
    authorization: 'NOT_VERIFIED',
    capacity: 'NOT_VERIFIED',
    verification: 'NOT_VERIFIED',
    boundary: 'NOT_VERIFIED',
    provenancePrivacy: 'NOT_VERIFIED',
  });
  assert.deepEqual(result, {
    decision: 'PENDING_VERIFICATION',
    verdict: 'YELLOW',
    admitted: false,
  });
});

test('only five verified PASS predicates can admit', () => {
  const result = deriveAdmissionDecision({
    authorization: 'PASS',
    capacity: 'PASS',
    verification: 'PASS',
    boundary: 'PASS',
    provenancePrivacy: 'PASS',
  });
  assert.deepEqual(result, { decision: 'ADMIT', verdict: 'GREEN', admitted: true });
});

test('runtime capacity observations are real and unknown providers stay null', () => {
  const result = collectRuntimeCapacityEvidence(process.cwd());
  assert.ok(result.measuredAt);
  assert.ok(result.cpuCount >= 1);
  assert.equal(result.workerSlotsFree, null);
  assert.equal(result.entropyBits, null);
  assert.equal(result.writeQuotaRemaining, null);
  assert.match(result.evidenceHash, /^[a-f0-9]{64}$/);
});
