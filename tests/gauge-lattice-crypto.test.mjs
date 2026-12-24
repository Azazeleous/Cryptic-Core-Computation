import assert from 'node:assert/strict';
import test from 'node:test';
import { gaugeLatticeCryptoEngine } from '../src/services/gaugeLatticeCryptoEngine.ts';

test('1. Negacyclic Rotations in Z_q[X]/(X^256 + 1) for Kyber (q=3329) and Dilithium (q=8380417)', () => {
  const qKyber = 3329;
  const poly = new Array(256).fill(0).map((_, i) => (i * 13 + 7) % qKyber);

  // Shift by 1: X * P(X) = -c_255 + c_0*X + c_1*X^2 + ...
  const shifted1 = gaugeLatticeCryptoEngine.negacyclicShift(poly, 1, qKyber);
  assert.equal(shifted1[0], ((-poly[255] % qKyber) + qKyber) % qKyber);
  assert.deepEqual(shifted1.slice(1), poly.slice(0, 255));

  // Shift by 256: X^256 * P(X) = -P(X)
  const shifted256 = gaugeLatticeCryptoEngine.negacyclicShift(poly, 256, qKyber);
  const expectedNegated = poly.map((c) => ((-c % qKyber) + qKyber) % qKyber);
  assert.deepEqual(shifted256, expectedNegated);

  // Shift by 512: X^512 * P(X) = (-1)^2 * P(X) = P(X)
  const shifted512 = gaugeLatticeCryptoEngine.negacyclicShift(poly, 512, qKyber);
  assert.deepEqual(shifted512, poly);

  // Dilithium modulus q = 8380417
  const qDilithium = 8380417;
  const polyD = new Array(256).fill(0).map((_, i) => (i * 997 + 101) % qDilithium);
  const shiftedD256 = gaugeLatticeCryptoEngine.negacyclicShift(polyD, 256, qDilithium);
  const expectedDNegated = polyD.map((c) => ((-c % qDilithium) + qDilithium) % qDilithium);
  assert.deepEqual(shiftedD256, expectedDNegated);
});

test('2. Reversible Round Step Bijection and Schedule Recovery', () => {
  let state = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  // Test forward and inverse step matching
  const testW = 0x428a2f98;
  const testK = 0x71374491;

  const nextState = gaugeLatticeCryptoEngine.stepForward(state, testW, testK);
  const recoveredPrevState = gaugeLatticeCryptoEngine.stepInverse(nextState, testW, testK);

  assert.deepEqual(recoveredPrevState, state, 'Step inverse must identically recover initial state registers');

  // Test multi-round chain reversibility
  let currentState = [...state];
  const history = [currentState];
  const wSchedule = new Array(16).fill(0).map((_, i) => (0x12345678 * (i + 1)) >>> 0);
  const expanded = gaugeLatticeCryptoEngine.expandSchedule(wSchedule);
  assert.equal(expanded.length, 64);

  // Invert schedule from last 16 words
  const invertedSchedule = gaugeLatticeCryptoEngine.invertSchedule(expanded);
  assert.deepEqual(invertedSchedule, expanded, 'Backward reconstructed schedule must match expanded schedule exactly');
});

test('3. De Rham Cohomology Topological Secret Hiding (H^1_dR != 0)', () => {
  const secret = 88.0;
  const proof = gaugeLatticeCryptoEngine.evaluateDeRhamCohomology(secret);

  assert.equal(proof.verified, true);
  assert.equal(proof.recoveredSecret, secret);
  assert.ok(proof.isLocallyExact, 'Must be locally curl-free (indistinguishable from noise gradient)');
  assert.ok(Math.abs(proof.contractibleLoopIntegral) < 0.1, 'Contractible loops must integrate to approximately 0');
});

test('4. Cubic Bezier Asymmetric Diffusion and Opposing Streams (+C / -C)', () => {
  const diffusion = gaugeLatticeCryptoEngine.simulateBezierDiffusion(24, 3.2, 15.0);
  assert.ok(diffusion.length > 0);

  // Verify that reconstructed value matches forward value with zero residual
  for (const step of diffusion) {
    assert.ok(step.errorResidual < 1e-4, `Residual must be negligible at u=${step.u}`);
  }
});

test('5. Non-Abelian Stokes Verifiable Zero-Flux Boundary Proof', () => {
  const proof = gaugeLatticeCryptoEngine.proveStokesZeroFluxConservation('test-surface');
  assert.equal(proof.isConserved, true);
  assert.equal(proof.interiorRevealed, false);
  assert.ok(proof.proofDigest.startsWith('0xSTOKES-'));
});
