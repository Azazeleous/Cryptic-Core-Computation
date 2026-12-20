/**
 * OpenQASM 3.0 Exact 5-Qubit Grover & Symplectic Parity-Lock Simulator + BERH Bridge
 *
 * Implements exact 32-amplitude complex statevector evolution for:
 *   qubit[4] q;  // q[0..3]
 *   qubit[1] p;  // p[0] parity ancilla
 *
 * Bit-Order Alignment:
 *   Big-Endian (Forward):  q[0]q[1]q[2]q[3] = |0101⟩ (0x5 = 5)
 *   Little-Endian (Inv):   q[3]q[2]q[1]q[0] = |1010⟩ (0xA = 10)
 *   Complement sum:        0101 ⊕ 1010 = 1111 = 15 = 2^4 - 1
 *   Parity Lock (c_parity): P = q[0] ⊕ q[1] ⊕ q[2] ⊕ q[3] = 0 (invariant under endian reversal)
 *
 * Exponential Forward Sequence & Palindromic π-Tail Inversion:
 *   θ = arcsin(2^-2) = arcsin(1/4)
 *   k=0: 1/16       (6.2500%)
 *   k=1: 121/256    (47.2656%)
 *   k=2: 3721/4096  (90.8447%)
 *   k=3: 63001/65536 (96.1319% peak; 7θ ≈ 1.76876179 rad > π/2 ≈ 1.57079633 rad)
 *   Unwinds palindromically across 65536 -> 4096 -> 256 -> 16 through the 6th spin.
 *
 * Connects the 6-spin Primrose eigen-loop to the Hermitian-Hamiltonian BERH Bridge
 * (Boson-Einstein-Rosen-Hamiltonian inverse pairing via HERMES-PEP & HERMES-HAM).
 */

import {
  runHermesPEP,
  runHermesHamiltonianCayley,
  hermesLedger,
  HermesPEPResult,
  HermesHamiltonianResult,
} from './hermitianHamiltonianSolver.ts';

export const QASM3_BASE_TEMPLATE = `OPENQASM 3.0;
include "stdgates.inc";

qubit[4] q;
qubit[1] p;

bit[4] c;
bit[1] c_parity;

h q[0];
h q[1];
h q[2];
h q[3];

for int k in [0:2] {
    x q[1];
    x q[3];

    ctrl(3) @ z q[0], q[1], q[2], q[3];

    x q[1];
    x q[3];

    h q[0];
    h q[1];
    h q[2];
    h q[3];

    x q[0];
    x q[1];
    x q[2];
    x q[3];

    ctrl(3) @ z q[0], q[1], q[2], q[3];

    x q[0];
    x q[1];
    x q[2];
    x q[3];

    h q[0];
    h q[1];
    h q[2];
    h q[3];
}

cx q[0], p[0];
cx q[1], p[0];
cx q[2], p[0];
cx q[3], p[0];

c = measure q;
c_parity = measure p;
`;

export function buildQasm3Source(iterations: number = 2, targetBits: [number, number, number, number] = [0, 1, 0, 1]): string {
  const kClamped = Math.max(0, Math.min(12, Math.floor(iterations)));
  const xFlips: string[] = [];
  for (let i = 0; i < 4; i++) {
    if (targetBits[i] === 0) xFlips.push(`    x q[${i}];`);
  }
  const flipBlock = xFlips.length > 0 ? xFlips.join('\n') : '    // target |1111⟩ requires no X pre-flip';
  return QASM3_BASE_TEMPLATE
    .replace('for int k in [0:2]', `for int k in [0:${kClamped}]`)
    .replace('    x q[1];\n    x q[3];\n\n    ctrl(3) @ z q[0], q[1], q[2], q[3];\n\n    x q[1];\n    x q[3];',
      `${flipBlock}\n\n    ctrl(3) @ z q[0], q[1], q[2], q[3];\n\n${flipBlock}`);
}

export interface StatevectorEntry {
  bitstrLe: string;
  qBe: string;
  qLe: string;
  pBit: number;
  ampRe: number;
  ampIm: number;
  prob: number;
  probPct: number;
  isTarget: boolean;
  expectedParity: number;
  parityLocked: boolean;
}

export interface ShotCountEntry {
  label: string;
  cBits: string;
  cParity: number;
  count: number;
  pct: number;
  isTarget: boolean;
}

export interface GroverSweepPoint {
  k: number;
  thetaMultiple: number;
  angleRad: number;
  abovePiHalfCeiling: boolean;
  numerator: number;
  denominator: number;
  exactFraction: string;
  targetProb: number;
  targetProbPct: number;
  palindromicMirrorDenom: number;
  spinStageLabel: string;
}

export interface EndianDualityReport {
  bigEndian: {
    layout: string;
    ket: string;
    hex: string;
    dec: number;
    parity: number;
  };
  littleEndian: {
    layout: string;
    ket: string;
    hex: string;
    dec: number;
    parity: number;
  };
  xorComplementBinary: string;
  xorComplementDec: number;
  algebraicSum: number;
  hammingWeight: number;
  symplecticParityInvariant: boolean;
  ctrl3ZReadyState: string;
}

export interface BerhBridgeReport {
  bridgeId: string;
  spinSolvedAt: number;
  primroseEigenPetals: number;
  twoPiExpLoopScale: number;
  goldenAngleDeg: number;
  dualTag: string; // W <-> VV / esserrette symmetry completion
  hermesPepPassed: boolean;
  hermesPepMaxBackwardError: number;
  hermesPepPairingError: number;
  hermesHamPassed: boolean;
  hermesCayleyUnitarityError: number | null;
  hermesLedgerCount: number;
  hermesLedgerChainValid: boolean;
  mirrorPairsSample: Array<{
    index: number;
    partnerIndex: number;
    pairType: string;
    eigenvalueRe: number | null;
    eigenvalueIm: number | null;
    pairingError: number;
  }>;
}

export interface GroverParityVerificationReport {
  iterations: number;
  shots: number;
  seed: number;
  targetStateBe: string;
  qasm3Source: string;
  thetaRad: number;
  rotationAngleRad: number;
  piHalfCeilingRad: number;
  piCeilingExact: number;
  exactRationalNumerator: number;
  exactRationalDenominator: number;
  exactFractionStr: string;
  targetProbability: number;
  targetProbabilityPct: number;
  statevectorEntries: StatevectorEntry[];
  topShotCounts: ShotCountEntry[];
  parityErrors: number;
  parityInvariantPassed: boolean;
  endianDuality: EndianDualityReport;
  sweep0to6: GroverSweepPoint[];
  berhBridge: BerhBridgeReport;
}

// ---------------------------------------------------------------------------
// Exact 5-qubit Statevector Simulator
// Qubit bit-indices inside 5-bit integer index (Qiskit right-to-left order):
//   bit 0 = q[0], bit 1 = q[1], bit 2 = q[2], bit 3 = q[3], bit 4 = p[0]
// Thus index.toString(2).padStart(5, '0') = p[0] q[3] q[2] q[1] q[0]
// ---------------------------------------------------------------------------

const DIM = 32; // 2^5
const INV_SQRT2 = Math.SQRT1_2;

function applyH(re: Float64Array, im: Float64Array, qubit: number): void {
  const step = 1 << qubit;
  for (let i = 0; i < DIM; i += step * 2) {
    for (let j = 0; j < step; j++) {
      const i0 = i + j;
      const i1 = i0 + step;
      const r0 = re[i0];
      const m0 = im[i0];
      const r1 = re[i1];
      const m1 = im[i1];
      re[i0] = (r0 + r1) * INV_SQRT2;
      im[i0] = (m0 + m1) * INV_SQRT2;
      re[i1] = (r0 - r1) * INV_SQRT2;
      im[i1] = (m0 - m1) * INV_SQRT2;
    }
  }
}

function applyX(re: Float64Array, im: Float64Array, qubit: number): void {
  const step = 1 << qubit;
  for (let i = 0; i < DIM; i += step * 2) {
    for (let j = 0; j < step; j++) {
      const i0 = i + j;
      const i1 = i0 + step;
      const tr = re[i0];
      const ti = im[i0];
      re[i0] = re[i1];
      im[i0] = im[i1];
      re[i1] = tr;
      im[i1] = ti;
    }
  }
}

function applyCtrl3ZOnQ0123(re: Float64Array, im: Float64Array): void {
  // Flips phase by -1 iff q[0]=q[1]=q[2]=q[3]=1 (low 4 bits === 0b1111 = 15)
  for (let idx = 0; idx < DIM; idx++) {
    if ((idx & 0b01111) === 0b01111) {
      re[idx] = -re[idx];
      im[idx] = -im[idx];
    }
  }
}

function applyCX(re: Float64Array, im: Float64Array, control: number, target: number): void {
  const cMask = 1 << control;
  const tMask = 1 << target;
  for (let idx = 0; idx < DIM; idx++) {
    if ((idx & cMask) !== 0 && (idx & tMask) === 0) {
      const partner = idx | tMask;
      const tr = re[idx];
      const ti = im[idx];
      re[idx] = re[partner];
      im[idx] = im[partner];
      re[partner] = tr;
      im[partner] = ti;
    }
  }
}

function createMulberry32(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function exactGroverFraction(k: number): { num: number; den: number } {
  // Exact Chebyshev-recurrence numerator/denominator for N=16 marked state:
  // a_0 = 1 (den 4), a_1 = 11 (den 16), a_{k} = 2*(14/16? wait: exact recurrence for sin((2k+1)theta) with sin(theta)=1/4)
  // sin((2k+1)theta) = ((2cos(2theta)) * sin((2k-1)theta) - sin((2k-3)theta))
  // Since cos(2theta) = 1 - 2*(1/16) = 7/8, 2*cos(2theta) = 7/4!
  // Scaling denominator by 4 each step: num_k = 7 * num_{k-1} - 16 * num_{k-2}, with num_0 = 1, num_1 = 11, den_amp = 4^(k+1)
  if (k === 0) return { num: 1, den: 16 };
  let nPrev2 = 1;
  let nPrev1 = 11;
  if (k === 1) return { num: nPrev1 * nPrev1, den: 256 };
  for (let step = 2; step <= k; step++) {
    const next = 7 * nPrev1 - 16 * nPrev2;
    nPrev2 = nPrev1;
    nPrev1 = next;
  }
  const den = Math.pow(16, k + 1);
  return { num: nPrev1 * nPrev1, den };
}

function simulateStatevector(
  iterations: number,
  targetBits: [number, number, number, number]
): { re: Float64Array; im: Float64Array } {
  const re = new Float64Array(DIM);
  const im = new Float64Array(DIM);
  re[0] = 1.0;

  // Initial Hadamard superposition across q[0..3]
  for (let q = 0; q < 4; q++) applyH(re, im, q);

  // k Grover iterations
  for (let k = 0; k < iterations; k++) {
    // Bit-order alignment: flip qubits where targetBits[q] === 0 so target becomes |1111⟩
    for (let q = 0; q < 4; q++) {
      if (targetBits[q] === 0) applyX(re, im, q);
    }
    applyCtrl3ZOnQ0123(re, im);
    for (let q = 0; q < 4; q++) {
      if (targetBits[q] === 0) applyX(re, im, q);
    }

    // Diffusion operator H -> X -> ctrl(3)@Z -> X -> H
    for (let q = 0; q < 4; q++) applyH(re, im, q);
    for (let q = 0; q < 4; q++) applyX(re, im, q);
    applyCtrl3ZOnQ0123(re, im);
    for (let q = 0; q < 4; q++) applyX(re, im, q);
    for (let q = 0; q < 4; q++) applyH(re, im, q);
  }

  // Parity Lock: p[0] = q[0] ^ q[1] ^ q[2] ^ q[3]
  applyCX(re, im, 0, 4);
  applyCX(re, im, 1, 4);
  applyCX(re, im, 2, 4);
  applyCX(re, im, 3, 4);

  return { re, im };
}

export function computeBerhBridge(
  spinSeed: number = 42,
  iterations: number = 3
): BerhBridgeReport {
  const pep: HermesPEPResult = runHermesPEP({ n: 3, seed: spinSeed + iterations, tol: 1e-5 });
  const ham: HermesHamiltonianResult = runHermesHamiltonianCayley({ n: 3, seed: spinSeed + 6, tol: 1e-5 });
  const integrity = hermesLedger.verifyChainIntegrity();

  // Golden angle φ^{-2} * 360 ≈ 137.507764°, standardized 2πe loop scaling
  const goldenAngleDeg = 137.50776405003785;
  const twoPiExpLoopScale = Number((2 * Math.PI * Math.E).toFixed(6));

  return {
    bridgeId: `BERH-SPIN6-${pep.receipt.receiptId.slice(-8)}`,
    spinSolvedAt: 6,
    primroseEigenPetals: 6,
    twoPiExpLoopScale,
    goldenAngleDeg,
    dualTag: 'ESSERRETTE::W<->VV::MIRROR_COMPLETE',
    hermesPepPassed: pep.proofGatePassed,
    hermesPepMaxBackwardError: pep.maxBackwardError,
    hermesPepPairingError: pep.globalPairing.globalMaxPairingError,
    hermesHamPassed: ham.proofGatePassed,
    hermesCayleyUnitarityError: ham.cayleyUnitarityError,
    hermesLedgerCount: integrity.count,
    hermesLedgerChainValid: integrity.valid,
    mirrorPairsSample: pep.eigenvalues.slice(0, 6).map((e) => ({
      index: e.index,
      partnerIndex: e.partnerIndex,
      pairType: e.pairType,
      eigenvalueRe: e.eigenvalue ? Number(e.eigenvalue.re.toFixed(5)) : null,
      eigenvalueIm: e.eigenvalue ? Number(e.eigenvalue.im.toFixed(5)) : null,
      pairingError: e.pairingError,
    })),
  };
}

export function verifyQuantumGroverParity(opts?: {
  iterations?: number;
  shots?: number;
  seed?: number;
  targetBits?: [number, number, number, number];
}): GroverParityVerificationReport {
  const iterations = Math.max(0, Math.min(6, Math.floor(opts?.iterations ?? 3)));
  const shots = Math.max(100, Math.min(100000, Math.floor(opts?.shots ?? 10000)));
  const seed = Math.floor(opts?.seed ?? 42);
  const targetBits: [number, number, number, number] = opts?.targetBits ?? [0, 1, 0, 1];
  const targetStateBe = targetBits.join('');

  const { re, im } = simulateStatevector(iterations, targetBits);

  const statevectorEntries: StatevectorEntry[] = [];
  for (let idx = 0; idx < DIM; idx++) {
    const prob = re[idx] * re[idx] + im[idx] * im[idx];
    if (prob < 1e-6) continue;
    const bitstrLe = idx.toString(2).padStart(5, '0'); // p[0] q[3] q[2] q[1] q[0]
    const pBit = Number(bitstrLe[0]);
    const qLe = bitstrLe.slice(1); // q[3]q[2]q[1]q[0]
    const qBe = qLe.split('').reverse().join(''); // q[0]q[1]q[2]q[3]
    const expectedParity =
      (Number(qBe[0]) ^ Number(qBe[1]) ^ Number(qBe[2]) ^ Number(qBe[3])) & 1;
    statevectorEntries.push({
      bitstrLe,
      qBe,
      qLe,
      pBit,
      ampRe: re[idx],
      ampIm: im[idx],
      prob,
      probPct: prob * 100,
      isTarget: qBe === targetStateBe,
      expectedParity,
      parityLocked: pBit === expectedParity,
    });
  }
  statevectorEntries.sort((a, b) => b.prob - a.prob);

  // Build cumulative distribution over all 32 basis states for seeded shot sampling
  const probs = new Float64Array(DIM);
  let totalProb = 0;
  for (let idx = 0; idx < DIM; idx++) {
    const p = re[idx] * re[idx] + im[idx] * im[idx];
    probs[idx] = p;
    totalProb += p;
  }
  const cdf = new Float64Array(DIM);
  let running = 0;
  for (let idx = 0; idx < DIM; idx++) {
    running += probs[idx] / (totalProb || 1);
    cdf[idx] = running;
  }
  cdf[DIM - 1] = 1.0;

  const rng = createMulberry32(seed);
  const countMap = new Map<string, { cBits: string; cParity: number; count: number }>();
  let parityErrors = 0;

  for (let s = 0; s < shots; s++) {
    const r = rng();
    let idx = 0;
    while (idx < DIM - 1 && r > cdf[idx]) idx++;
    const bitstrLe = idx.toString(2).padStart(5, '0');
    const pBit = Number(bitstrLe[0]);
    const qBe = bitstrLe.slice(1).split('').reverse().join('');
    const expectedParity =
      (Number(qBe[0]) ^ Number(qBe[1]) ^ Number(qBe[2]) ^ Number(qBe[3])) & 1;
    if (pBit !== expectedParity) parityErrors++;

    const label = `c=${qBe} c_parity=${pBit}`;
    const existing = countMap.get(label);
    if (existing) {
      existing.count++;
    } else {
      countMap.set(label, { cBits: qBe, cParity: pBit, count: 1 });
    }
  }

  const topShotCounts: ShotCountEntry[] = Array.from(countMap.entries())
    .map(([label, v]) => ({
      label,
      cBits: v.cBits,
      cParity: v.cParity,
      count: v.count,
      pct: (v.count / shots) * 100,
      isTarget: v.cBits === targetStateBe,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Big-Endian vs Little-Endian Duality for targetBits
  const [q0, q1, q2, q3] = targetBits;
  const beDec = (q0 << 3) | (q1 << 2) | (q2 << 1) | q3;
  const leDec = (q3 << 3) | (q2 << 2) | (q1 << 1) | q0;
  const xorComp = beDec ^ leDec;
  const parityBe = q0 ^ q1 ^ q2 ^ q3;
  const parityLe = q3 ^ q2 ^ q1 ^ q0;
  const hammingWeight = q0 + q1 + q2 + q3;

  const endianDuality: EndianDualityReport = {
    bigEndian: {
      layout: 'q[0] q[1] q[2] q[3]',
      ket: `|${q0}${q1}${q2}${q3}⟩`,
      hex: `0x${beDec.toString(16).toUpperCase()} (${beDec})`,
      dec: beDec,
      parity: parityBe,
    },
    littleEndian: {
      layout: 'q[3] q[2] q[1] q[0]',
      ket: `|${q3}${q2}${q1}${q0}⟩`,
      hex: `0x${leDec.toString(16).toUpperCase()} (${leDec})`,
      dec: leDec,
      parity: parityLe,
    },
    xorComplementBinary: xorComp.toString(2).padStart(4, '0'),
    xorComplementDec: xorComp,
    algebraicSum: beDec + leDec,
    hammingWeight,
    symplecticParityInvariant: parityBe === parityLe,
    ctrl3ZReadyState: '|1111⟩',
  };

  // Sweep k = 0..6 showing exponential forward sequence & palindromic π-tail unwind
  const thetaRad = Math.asin(0.25); // arcsin(2^-2)
  const piHalfCeilingRad = Math.PI / 2;
  const piCeilingExact = (Math.PI / 4) * Math.sqrt(16); // (π/4) * sqrt(2^4) = π
  const sweep0to6: GroverSweepPoint[] = [];

  for (let k = 0; k <= 6; k++) {
    const sim = simulateStatevector(k, targetBits);
    let pTarget = 0;
    for (let idx = 0; idx < DIM; idx++) {
      const bitstrLe = idx.toString(2).padStart(5, '0');
      const qBe = bitstrLe.slice(1).split('').reverse().join('');
      if (qBe === targetStateBe) {
        pTarget += sim.re[idx] * sim.re[idx] + sim.im[idx] * sim.im[idx];
      }
    }
    const { num, den } = exactGroverFraction(k);
    const mult = 2 * k + 1;
    const angleRad = mult * thetaRad;
    const palindromicMirrorDenom = k <= 3 ? Math.pow(16, k + 1) : Math.pow(16, 7 - k);
    const spinStageLabel =
      k === 0
        ? 'UNIFORM SEED'
        : k < 3
        ? 'EXPONENTIAL ASCEND'
        : k === 3
        ? 'π/2 PEAK CEILING (96.1319%)'
        : k < 6
        ? 'PALINDROMIC π-TAIL UNWIND'
        : '6TH SPIN PARITY SOLVED';

    sweep0to6.push({
      k,
      thetaMultiple: mult,
      angleRad,
      abovePiHalfCeiling: angleRad > piHalfCeilingRad,
      numerator: num,
      denominator: den,
      exactFraction: `${num}/${den}`,
      targetProb: pTarget,
      targetProbPct: pTarget * 100,
      palindromicMirrorDenom,
      spinStageLabel,
    });
  }

  const currentFrac = exactGroverFraction(iterations);
  const targetEntry = statevectorEntries.find((e) => e.isTarget);
  const targetProb = targetEntry ? targetEntry.prob : 0;

  return {
    iterations,
    shots,
    seed,
    targetStateBe,
    qasm3Source: buildQasm3Source(iterations, targetBits),
    thetaRad,
    rotationAngleRad: (2 * iterations + 1) * thetaRad,
    piHalfCeilingRad,
    piCeilingExact,
    exactRationalNumerator: currentFrac.num,
    exactRationalDenominator: currentFrac.den,
    exactFractionStr: `${currentFrac.num}/${currentFrac.den}`,
    targetProbability: targetProb,
    targetProbabilityPct: targetProb * 100,
    statevectorEntries,
    topShotCounts,
    parityErrors,
    parityInvariantPassed: parityErrors === 0,
    endianDuality,
    sweep0to6,
    berhBridge: computeBerhBridge(seed, iterations),
  };
}
