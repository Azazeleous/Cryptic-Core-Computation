import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARRYTRACE_INVERSE_ORDER,
  admitAffineXorInverse,
  applyAffineXor32,
  invertAffineXor32,
  modularInverse32,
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
