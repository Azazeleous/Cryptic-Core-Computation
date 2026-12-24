import { verifyBitcoinPowShare } from '../src/powWorkerManager.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARRYTRACE_INVERSE_ORDER,
  admitAffineXorInverse,
  applyAffineXor32,
  invertAffineXor32,
  modularInverse32,
  admitBitcoinHeaderCarrytrace,
  BITCOIN_CARRYTRACE_PARAMS,
  BITCOIN_CARRYTRACE_KNOWN_ANSWER_SAMPLES,
} from '../src/carrytraceInverse.ts';

const params = { a: 0x9e3779b1, b: 0x85ebca6b, k: 0xc2b2ae35 };
const samples = [0, 1, 2, 0x7fffffff, 0x80000000, 0xffffffff, 0x12345678];

test('odd multiplier has a modular inverse modulo 2^32', () => {
  const inv = modularInverse32(params.a);
  assert.equal(Math.imul(params.a, inv) >>> 0, 1);
});

test('affine-XOR forward and inverse round-trip uint32 boundary samples', () => {
  for (const x of samples) {
    assert.equal(invertAffineXor32(applyAffineXor32(x, params), params), x);
  }
});

test('four-gate admission returns ADMIT only when B, P, D, and V pass', () => {
  const receipt = admitAffineXorInverse({
    forward: params,
    inverse: { ...params },
    inverseOrder: CARRYTRACE_INVERSE_ORDER,
    samples,
  });
  assert.equal(receipt.decision, 'ADMIT');
  assert.deepEqual(receipt.gates, { B: true, P: true, D: true, V: true });
  assert.equal(receipt.verification.passed, samples.length);
  assert.equal(receipt.verification.failed, 0);
});

test('even multiplier fails bijectivity gate B', () => {
  const receipt = admitAffineXorInverse({
    forward: { ...params, a: 2 },
    inverse: { ...params, a: 2 },
    inverseOrder: CARRYTRACE_INVERSE_ORDER,
    samples,
  });
  assert.equal(receipt.decision, 'DENY');
  assert.equal(receipt.gates.B, false);
});

test('parameter drift fails gate P', () => {
  const receipt = admitAffineXorInverse({
    forward: params,
    inverse: { ...params, k: params.k ^ 1 },
    inverseOrder: CARRYTRACE_INVERSE_ORDER,
    samples,
  });
  assert.equal(receipt.gates.P, false);
  assert.equal(receipt.decision, 'DENY');
});

test('reordered inverse operations fail gate D', () => {
  const receipt = admitAffineXorInverse({
    forward: params,
    inverse: params,
    inverseOrder: [...CARRYTRACE_INVERSE_ORDER].reverse(),
    samples,
  });
  assert.equal(receipt.gates.D, false);
  assert.equal(receipt.decision, 'DENY');
});

test('empty sample set cannot pass verification gate V', () => {
  const receipt = admitAffineXorInverse({
    forward: params,
    inverse: params,
    inverseOrder: CARRYTRACE_INVERSE_ORDER,
    samples: [],
  });
  assert.equal(receipt.gates.V, false);
  assert.equal(receipt.decision, 'DENY');
});

test('invalid uint32 inputs are rejected', () => {
  assert.throws(() => applyAffineXor32(-1, params), RangeError);
  assert.throws(() => invertAffineXor32(0x1_0000_0000, params), RangeError);
});

const BITCOIN_GENESIS_HEADER =
  '01000000' +
  '00'.repeat(32) +
  '3ba3edfd7a7b12b27ac72c3e67768f617fc81bc3888a51323a9fb8aa4b1e5e4a' +
  '29ab5f49' +
  'ffff001d' +
  '1dac2b7c';

test('canonical CARRYTRACE vector is bijective for all required uint32 samples', () => {
  assert.equal(BITCOIN_CARRYTRACE_PARAMS.a, 104729);
  assert.equal(BITCOIN_CARRYTRACE_PARAMS.b, 0xa5a5a5a5);
  assert.equal(BITCOIN_CARRYTRACE_PARAMS.k, 0x6a09e667);
  assert.deepEqual(BITCOIN_CARRYTRACE_KNOWN_ANSWER_SAMPLES, [
    0, 1, 104729, 0x7fffffff, 0xffffffff,
  ]);
  const inverse = modularInverse32(BITCOIN_CARRYTRACE_PARAMS.a);
  assert.equal(Math.imul(BITCOIN_CARRYTRACE_PARAMS.a, inverse) >>> 0, 1);
  for (const value of BITCOIN_CARRYTRACE_KNOWN_ANSWER_SAMPLES) {
    const encoded = applyAffineXor32(value, BITCOIN_CARRYTRACE_PARAMS);
    assert.equal(invertAffineXor32(encoded, BITCOIN_CARRYTRACE_PARAMS), value);
  }
});

test('20 sequential Bitcoin header words pass B/P/D/V and restore all 80 bytes', () => {
  const receipt = admitBitcoinHeaderCarrytrace(BITCOIN_GENESIS_HEADER);
  assert.equal(receipt.decision, 'ADMIT');
  assert.deepEqual(receipt.gates, { B: true, P: true, D: true, V: true });
  assert.equal(receipt.wordCount, 20);
  assert.equal(receipt.nonceWordIndex, 19);
  assert.deepEqual(receipt.processedWordIndices, Array.from({ length: 20 }, (_, i) => i));
  assert.equal(receipt.verification.passedWords, 20);
  assert.equal(receipt.verification.failedWords, 0);
  assert.equal(receipt.verification.passedKnownAnswerSamples, 5);
  assert.equal(receipt.verification.failedKnownAnswerSamples, 0);
  assert.equal(receipt.verification.headerBytesMatch, true);
  assert.equal(receipt.reconstructedHeaderHex, BITCOIN_GENESIS_HEADER);
});

test('Bitcoin header CARRYTRACE rejects malformed or truncated headers', () => {
  const receipt = admitBitcoinHeaderCarrytrace(BITCOIN_GENESIS_HEADER.slice(2));
  assert.equal(receipt.decision, 'DENY');
  assert.deepEqual(receipt.gates, { B: false, P: false, D: false, V: false });
});

test('known Bitcoin genesis proof passes SHA-256d target verification then CARRYTRACE admission', () => {
  const genesisHash = '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f';
  const diffOneTarget = '00000000ffff0000000000000000000000000000000000000000000000000000';
  const prefix76 = BITCOIN_GENESIS_HEADER.slice(0, 152);
  const proof = verifyBitcoinPowShare({
    solved: true,
    nonce: 2083236893,
    hash: genesisHash,
    headerHex: BITCOIN_GENESIS_HEADER,
    headerTemplate: prefix76,
    zeroBits: 32,
    algorithm: 'bitcoin-sha256d',
  }, 1, diffOneTarget);

  assert.equal(proof.valid, true);
  assert.equal(proof.blockHash, genesisHash);
  const admission = admitBitcoinHeaderCarrytrace(proof.headerHex || '');
  assert.equal(admission.decision, 'ADMIT');
  assert.deepEqual(admission.gates, { B: true, P: true, D: true, V: true });
});

test('Bitcoin share verifier rejects malformed and unsatisfied targets', () => {
  const genesisHash = '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f';
  const prefix76 = BITCOIN_GENESIS_HEADER.slice(0, 152);
  const input = {
    solved: true,
    nonce: 2083236893,
    hash: genesisHash,
    headerHex: BITCOIN_GENESIS_HEADER,
    headerTemplate: prefix76,
    zeroBits: 32,
    algorithm: 'bitcoin-sha256d' as const,
  };
  assert.equal(verifyBitcoinPowShare(input, 1, 'not-a-target').reason, 'INVALID_TARGET_HEX');
  assert.equal(
    verifyBitcoinPowShare(input, 1, '0000000000000000000000000000000000000000000000000000000000000001').reason,
    'HASH_ABOVE_TARGET',
  );
});

