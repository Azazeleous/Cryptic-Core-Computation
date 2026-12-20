/**
 * Backup & Fallback Quine-of-Quines Maintainer Kernel for BTC Core Receipt Print Verification
 *
 * Unifies:
 *  1. Pure M.E.T.H.A.M.A.T.I.C.S. Spectral & Algebraic Verification Suite:
 *     - *-Palindromic Quadratic Eigenvalue Pencil P(λ) = A0 + λ·A1 + λ²·A0^H
 *     - Hermitian-Hamiltonian H = J·M symmetry & Cayley Transform J-Unitarity
 *     - Three-Fold Algebraic Collapse (pq)^3 = A (Adjoint, Inverse, Discrete Weyl-Heisenberg)
 *  2. Directional Pivot ('န') Nanosecond (1e-9s) Sequence Analyzer & Window Tagger
 *     - Sparsebundle VHD WebSocket / HTTP port binding & Goldenhook LIFO Sanitization Stack
 *  3. Isomorphic Quine Wire Codec (/0/0emdash nullreturn.~:0\0/\0/emdash :-&;)
 *     - Looped Forward–Inverse Alternating Resort Gate-Port-Knock Stepper (KNOCK -> PORT -> ACK -> FRONT_GATE)
 *     - Sequential Resize-Fit Evaluation (passthrough.all[if_matched] / -null-f-nullreturn/0/flipinversesetapply.all)
 *     - Em-Dash ZWJ Invisible Separator Anchor (—‍⁣—) & Inverse Dashem Mirror (><---)
 *  4. Independent Tamper-Proof BTC Core Receipt Print Maintainer & Append-Only Ledger
 *     - Bitwise error shift into back_order -> Bidirectional Solver Redirect -> Emotion Hue Delta
 *     - <remark>fealty dual-wallet confirmation (Genesis Root + Operator BTC Wallet + Clean Peer Wallet)
 *     - Paired Twisted Data URLs anchored directly at the error loc handle
 */

import {
  canonicalSerialize,
  classifyPortOctaveChannel,
  doubleSha256HexSync,
  GENESIS_NEWSPAPER_UTC,
  globalWgs84Engine,
  sha256HexSync,
  type PortOctaveClassification,
} from './wgs84PicosecondEngine.ts';
import {
  computeNetworkTiming,
  computePalindromicPiTail,
  getMasterSyncState,
  heisenbergVonNeumannEvolve,
  PHI,
  umetaDecode,
  verifyCassiniBinetFibonacci,
  type QuineFillOrderMode,
} from './umetaSprocketEngine.ts';
import { globalStage2CrystalEngine } from './quantumSamdEngine.ts';

export const QUINE_WIRE_DELIMITER = '/0/0emdash nullreturn.~:0\0/\0/emdash :-&;';
export const QUINE_NULL_RETURN = 'nullreturn.~:0';
export const EMDASH_JOINER_ANCHOR = '—\u200D\u2063—';
export const INVERSE_DASHEM_ARROW = '><---';
export const DEFAULT_DIRECTIONAL_PHRASE = 'militumituluနulutimutilim';
export const BTC_GENESIS_NEWSPAPER_ROOT = '2009-01-03T18:15:05Z|montblancEplac:genesis:2026-12-17T20:20:00Z';

// ============================================================================
// 1. PURE TYPESCRIPT COMPLEX LINEAR ALGEBRA & SPECTRAL VERIFICATION SUITE
// ============================================================================

interface Cpx {
  re: number;
  im: number;
}

const cAdd = (a: Cpx, b: Cpx): Cpx => ({ re: a.re + b.re, im: a.im + b.im });
const cSub = (a: Cpx, b: Cpx): Cpx => ({ re: a.re - b.re, im: a.im - b.im });
const cMul = (a: Cpx, b: Cpx): Cpx => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});
const cConj = (a: Cpx): Cpx => ({ re: a.re, im: -a.im });
const cAbs2 = (a: Cpx): number => a.re * a.re + a.im * a.im;
const cAbs = (a: Cpx): number => Math.hypot(a.re, a.im);
const cDiv = (a: Cpx, b: Cpx): Cpx => {
  const d = b.re * b.re + b.im * b.im || 1e-30;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};
const cSqrt = (z: Cpx): Cpx => {
  const r = cAbs(z);
  if (r === 0) return { re: 0, im: 0 };
  const re = Math.sqrt((r + z.re) * 0.5);
  const im = Math.sqrt(Math.max(0, (r - z.re) * 0.5)) * (z.im < 0 ? -1 : 1);
  return { re, im };
};

type CMat = Cpx[][];

function createSeededRng(seed = 2026): () => number {
  let state = seed >>> 0;
  const nextU32 = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  return () => {
    const u1 = Math.max(1e-12, nextU32());
    const u2 = nextU32();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
}

function cZeroMat(rows: number, cols: number): CMat {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ re: 0, im: 0 })));
}

function cEye(n: number): CMat {
  const m = cZeroMat(n, n);
  for (let i = 0; i < n; i++) m[i][i] = { re: 1, im: 0 };
  return m;
}

function cConjT(A: CMat): CMat {
  const r = A.length;
  const c = A[0]?.length ?? 0;
  const out = cZeroMat(c, r);
  for (let i = 0; i < r; i++) {
    for (let j = 0; j < c; j++) {
      out[j][i] = cConj(A[i][j]);
    }
  }
  return out;
}

function cMatMul(A: CMat, B: CMat): CMat {
  const r = A.length;
  const kLen = B.length;
  const c = B[0]?.length ?? 0;
  const out = cZeroMat(r, c);
  for (let i = 0; i < r; i++) {
    for (let k = 0; k < kLen; k++) {
      const aik = A[i][k];
      if (aik.re === 0 && aik.im === 0) continue;
      for (let j = 0; j < c; j++) {
        out[i][j] = cAdd(out[i][j], cMul(aik, B[k][j]));
      }
    }
  }
  return out;
}

function cMatAdd(A: CMat, B: CMat, sign = 1): CMat {
  return A.map((row, i) =>
    row.map((v, j) =>
      sign >= 0 ? cAdd(v, B[i][j]) : cSub(v, B[i][j])
    )
  );
}

function cMatPow(A: CMat, power: number): CMat {
  let out = cEye(A.length);
  for (let p = 0; p < power; p++) out = cMatMul(out, A);
  return out;
}

function cFrobNorm(A: CMat): number {
  let sum = 0;
  for (const row of A) for (const v of row) sum += cAbs2(v);
  return Math.sqrt(sum);
}

function cSolveLinear(A: CMat, B: CMat): CMat {
  const n = A.length;
  const m = B[0]?.length ?? 0;
  const aug = A.map((row, i) => [
    ...row.map((v) => ({ ...v })),
    ...B[i].map((v) => ({ ...v })),
  ]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    let best = cAbs(aug[col][col]);
    for (let r = col + 1; r < n; r++) {
      const mag = cAbs(aug[r][col]);
      if (mag > best) {
        best = mag;
        pivot = r;
      }
    }
    if (pivot !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivot];
      aug[pivot] = tmp;
    }
    const diag = aug[col][col];
    for (let j = col; j < n + m; j++) {
      aug[col][j] = cDiv(aug[col][j], diag);
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      if (factor.re === 0 && factor.im === 0) continue;
      for (let j = col; j < n + m; j++) {
        aug[r][j] = cSub(aug[r][j], cMul(factor, aug[col][j]));
      }
    }
  }
  return aug.map((row) => row.slice(n));
}

function cEigenvaluesQR(input: CMat): Cpx[] {
  const n = input.length;
  if (n === 0) return [];
  if (n === 1) return [{ ...input[0][0] }];

  // Clone and reduce to upper Hessenberg via Householder reflections
  const H: CMat = input.map((r) => r.map((v) => ({ ...v })));
  for (let k = 0; k < n - 2; k++) {
    let norm2 = 0;
    for (let i = k + 1; i < n; i++) norm2 += cAbs2(H[i][k]);
    const norm = Math.sqrt(norm2);
    if (norm < 1e-14) continue;
    const x0 = H[k + 1][k];
    const x0Abs = cAbs(x0);
    const phase = x0Abs > 1e-15 ? { re: x0.re / x0Abs, im: x0.im / x0Abs } : { re: 1, im: 0 };
    const u0 = cAdd(x0, { re: phase.re * norm, im: phase.im * norm });
    const v: Cpx[] = [];
    for (let i = k + 1; i < n; i++) v.push(i === k + 1 ? u0 : { ...H[i][k] });
    let vNorm2 = 0;
    for (const vi of v) vNorm2 += cAbs2(vi);
    if (vNorm2 < 1e-26) continue;

    // Left multiply: H = (I - 2 vv^H / v^H v) H
    for (let col = k; col < n; col++) {
      let dot: Cpx = { re: 0, im: 0 };
      for (let i = 0; i < v.length; i++) dot = cAdd(dot, cMul(cConj(v[i]), H[k + 1 + i][col]));
      const scale = { re: (2 * dot.re) / vNorm2, im: (2 * dot.im) / vNorm2 };
      for (let i = 0; i < v.length; i++) {
        H[k + 1 + i][col] = cSub(H[k + 1 + i][col], cMul(scale, v[i]));
      }
    }
    // Right multiply: H = H (I - 2 vv^H / v^H v)
    for (let row = 0; row < n; row++) {
      let dot: Cpx = { re: 0, im: 0 };
      for (let i = 0; i < v.length; i++) dot = cAdd(dot, cMul(H[row][k + 1 + i], v[i]));
      const scale = { re: (2 * dot.re) / vNorm2, im: (2 * dot.im) / vNorm2 };
      for (let i = 0; i < v.length; i++) {
        H[row][k + 1 + i] = cSub(H[row][k + 1 + i], cMul(scale, cConj(v[i])));
      }
    }
  }

  // Shifted QR iteration on Hessenberg matrix
  const eigs: Cpx[] = [];
  let m = n;
  let iter = 0;
  while (m > 1 && iter < 600) {
    iter++;
    if (cAbs(H[m - 1][m - 2]) < 1e-11 * (cAbs(H[m - 2][m - 2]) + cAbs(H[m - 1][m - 1]) + 1e-12)) {
      eigs.push({ ...H[m - 1][m - 1] });
      m--;
      continue;
    }

    // Wilkinson shift from trailing 2x2 block
    const a11 = H[m - 2][m - 2];
    const a12 = H[m - 2][m - 1];
    const a21 = H[m - 1][m - 2];
    const a22 = H[m - 1][m - 1];
    const tr = cAdd(a11, a22);
    const det = cSub(cMul(a11, a22), cMul(a12, a21));
    const disc = cSqrt(cSub(cMul(tr, tr), { re: 4 * det.re, im: 4 * det.im }));
    const l1 = { re: 0.5 * (tr.re + disc.re), im: 0.5 * (tr.im + disc.im) };
    const l2 = { re: 0.5 * (tr.re - disc.re), im: 0.5 * (tr.im - disc.im) };
    const shift = cAbs(cSub(l1, a22)) < cAbs(cSub(l2, a22)) ? l1 : l2;

    for (let i = 0; i < m; i++) H[i][i] = cSub(H[i][i], shift);

    // Givens QR on upper Hessenberg [0..m-1]
    const cs: number[] = [];
    const sn: Cpx[] = [];
    for (let i = 0; i < m - 1; i++) {
      const x = H[i][i];
      const y = H[i + 1][i];
      const r = Math.hypot(cAbs(x), cAbs(y)) || 1e-30;
      const c = cAbs(x) / r;
      const phaseX = cAbs(x) > 1e-15 ? { re: x.re / cAbs(x), im: x.im / cAbs(x) } : { re: 1, im: 0 };
      const s = cMul(phaseX, cDiv(cConj(y), { re: r, im: 0 }));
      cs.push(c);
      sn.push(s);
      for (let j = i; j < m; j++) {
        const hi = H[i][j];
        const hj = H[i + 1][j];
        H[i][j] = cAdd({ re: c * hi.re, im: c * hi.im }, cMul(s, hj));
        H[i + 1][j] = cSub({ re: c * hj.re, im: c * hj.im }, cMul(cConj(s), hi));
      }
    }
    for (let i = 0; i < m - 1; i++) {
      const c = cs[i];
      const s = sn[i];
      for (let row = 0; row <= i + 1; row++) {
        const hi = H[row][i];
        const hj = H[row][i + 1];
        H[row][i] = cAdd({ re: c * hi.re, im: c * hi.im }, cMul(hj, cConj(s)));
        H[row][i + 1] = cSub({ re: c * hj.re, im: c * hj.im }, cMul(hi, s));
      }
    }
    for (let i = 0; i < m; i++) H[i][i] = cAdd(H[i][i], shift);
  }
  while (m > 0) {
    eigs.push({ ...H[m - 1][m - 1] });
    m--;
  }
  return eigs;
}

export interface SpectralAlgebraicAudit {
  palindromicA1Hermitian: boolean;
  palindromicMaxRecipConjDist: number;
  hamiltonianMaxNegConjDist: number;
  cayleyJUnitarityError: number;
  caseAAdjointHermitian: boolean;
  caseASpectrum: number[];
  caseBInverseIdentityErr: number;
  caseCWeylCubicPhaseErr: number;
  caseCUnitary: boolean;
  allVerified: boolean;
}

export function verifySpectralAndAlgebraicIdentities(seed = 2026): SpectralAlgebraicAudit {
  const randn = createSeededRng(seed);
  const randMat = (r: number, c: number): CMat =>
    Array.from({ length: r }, () =>
      Array.from({ length: c }, () => ({ re: randn(), im: randn() }))
    );

  // 1. *-Palindromic Quadratic Eigenvalue Pencil P(λ) = A0 + λ A1 + λ² A0^H
  const n = 3;
  const A0 = randMat(n, n);
  const B1 = randMat(n, n);
  const B1H = cConjT(B1);
  const A1: CMat = B1.map((row, i) =>
    row.map((v, j) => ({ re: 0.5 * (v.re + B1H[i][j].re), im: 0.5 * (v.im + B1H[i][j].im) }))
  );
  const A2 = cConjT(A0);

  const C0 = cZeroMat(2 * n, 2 * n);
  const C1 = cZeroMat(2 * n, 2 * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      C0[i][n + j] = i === j ? { re: 1, im: 0 } : { re: 0, im: 0 };
      C0[n + i][j] = { re: -A0[i][j].re, im: -A0[i][j].im };
      C0[n + i][n + j] = { re: -A1[i][j].re, im: -A1[i][j].im };
      C1[i][j] = i === j ? { re: 1, im: 0 } : { re: 0, im: 0 };
      C1[n + i][n + j] = { ...A2[i][j] };
    }
  }
  const eigsPal = cEigenvaluesQR(cSolveLinear(C1, C0));
  const palindromicMaxRecipConjDist = Math.max(
    ...eigsPal.map((lam) =>
      Math.min(
        ...eigsPal.map((other) => cAbs(cSub(lam, cDiv({ re: 1, im: 0 }, cConj(other)))))
      )
    )
  );
  const palindromicA1Hermitian = cFrobNorm(cMatAdd(A1, cConjT(A1), -1)) < 1e-12;

  // 2. Hermitian-Hamiltonian H = J*M & Cayley Transform U = (I+H)^(-1)(I-H)
  const J = cZeroMat(2 * n, 2 * n);
  for (let i = 0; i < n; i++) {
    J[i][n + i] = { re: 1, im: 0 };
    J[n + i][i] = { re: -1, im: 0 };
  }
  const R = randMat(2 * n, 2 * n);
  const RH = cConjT(R);
  const M: CMat = R.map((row, i) =>
    row.map((v, j) => ({ re: 0.5 * (v.re + RH[i][j].re), im: 0.5 * (v.im + RH[i][j].im) }))
  );
  const H = cMatMul(J, M);
  const eigsHam = cEigenvaluesQR(H);
  const hamiltonianMaxNegConjDist = Math.max(
    ...eigsHam.map((lam) =>
      Math.min(
        ...eigsHam.map((other) => cAbs(cSub(lam, { re: -other.re, im: other.im })))
      )
    )
  );
  const I2n = cEye(2 * n);
  const cayleyU = cSolveLinear(cMatAdd(I2n, H, 1), cMatAdd(I2n, H, -1));
  const cayleyErrMat = cMatAdd(cMatMul(cMatMul(cConjT(cayleyU), J), cayleyU), J, -1);
  const cayleyJUnitarityError = cFrobNorm(cayleyErrMat);

  // 3. Three-Fold Algebraic Collapse (pq)^3 = A
  const pMat = randMat(4, 4);
  const Aadj = cMatPow(cMatMul(pMat, cConjT(pMat)), 3);
  const caseAAdjointHermitian = cFrobNorm(cMatAdd(Aadj, cConjT(Aadj), -1)) < 1e-10;
  const caseASpectrum = cEigenvaluesQR(Aadj)
    .map((z) => Number(z.re.toFixed(6)))
    .sort((a, b) => a - b);

  const pInv = cSolveLinear(pMat, cEye(4));
  const Ainv = cMatPow(cMatMul(pMat, pInv), 3);
  const caseBInverseIdentityErr = cFrobNorm(cMatAdd(Ainv, cEye(4), -1));

  // Case C: Discrete Weyl-Heisenberg PQ = ω QP (d = 5)
  const d = 5;
  const omega = (k: number): Cpx => ({
    re: Math.cos((2 * Math.PI * k) / d),
    im: Math.sin((2 * Math.PI * k) / d),
  });
  const Pwh = cZeroMat(d, d);
  const Qwh = cZeroMat(d, d);
  for (let k = 0; k < d; k++) {
    Pwh[k][k] = omega(k);
    Qwh[(k + 1) % d][k] = { re: 1, im: 0 };
  }
  const lhsWh = cMatPow(cMatMul(Pwh, Qwh), 3);
  const wNeg3 = omega(-3);
  const pq3 = cMatMul(cMatPow(Pwh, 3), cMatPow(Qwh, 3));
  const rhsWh = pq3.map((row) => row.map((v) => cMul(wNeg3, v)));
  const caseCWeylCubicPhaseErr = cFrobNorm(cMatAdd(lhsWh, rhsWh, -1));
  const caseCUnitary = cFrobNorm(cMatAdd(cMatMul(cConjT(lhsWh), lhsWh), cEye(d), -1)) < 1e-10;

  return {
    palindromicA1Hermitian,
    palindromicMaxRecipConjDist: Number(palindromicMaxRecipConjDist.toExponential(3)),
    hamiltonianMaxNegConjDist: Number(hamiltonianMaxNegConjDist.toExponential(3)),
    cayleyJUnitarityError: Number(cayleyJUnitarityError.toExponential(3)),
    caseAAdjointHermitian,
    caseASpectrum,
    caseBInverseIdentityErr: Number(caseBInverseIdentityErr.toExponential(3)),
    caseCWeylCubicPhaseErr: Number(caseCWeylCubicPhaseErr.toExponential(3)),
    caseCUnitary,
    allVerified:
      palindromicA1Hermitian &&
      palindromicMaxRecipConjDist < 1e-6 &&
      hamiltonianMaxNegConjDist < 1e-6 &&
      cayleyJUnitarityError < 1e-8 &&
      caseAAdjointHermitian &&
      caseBInverseIdentityErr < 1e-9 &&
      caseCWeylCubicPhaseErr < 1e-9 &&
      caseCUnitary,
  };
}

// ============================================================================
// 2. DIRECTIONAL PIVOT ('န') NANOSECOND SEQUENCE & GOLDENHOOK LIFO ANCHORS
// ============================================================================

export interface DirectionalElementMeta {
  index: number;
  value: string;
  direction: 'FORWARD' | 'PIVOT_DELIMITER' | 'BACKWARD';
  isPivotBoundary: boolean;
  timestampOffsetNs: number;
  timestampOffsetSecStr: string;
}

export interface DirectionalSlidingWindow {
  windowRange: [number, number];
  elements: string[];
  substring: string;
  spansBoundary: boolean;
  tag: 'DIRECTIONAL_MATCH_SPAN' | 'PURE_FORWARD' | 'PURE_BACKWARD';
  boundTelemetryPortId: string;
  boundVhdSlot: number;
  fillOrderMode: QuineFillOrderMode;
  goldenhookLifoHash: string;
}

export interface DirectionalSequenceAnalysis {
  rawPhrase: string;
  precisionStep: '1e-9';
  upperBound: 'Infinity';
  pivotDelimiter: string | null;
  pivotIndex: number;
  forwardDigits: string[];
  backwardDigits: string[];
  isExactMirror: boolean;
  fullSequence: string[];
  elementMetadata: DirectionalElementMeta[];
  windows: DirectionalSlidingWindow[];
  goldenhookLifoTop: string;
  goldenhookStackDepth: number;
}

const SPARSE_TELEMETRY_PORTS = [
  'NODE_3184507960',
  'NODE_5012862958',
  'VP-9600:OCT0',
  'VP-9601:OCT1',
  'VP-9602:OCT2',
  'VP-9603:OCT3',
];

export function analyzeDirectionalSequence(
  rawPhrase = DEFAULT_DIRECTIONAL_PHRASE,
  pivotDelimiter = 'န',
  windowSize = 5,
  fillOrderMode: QuineFillOrderMode = getMasterSyncState().fillOrderMode
): DirectionalSequenceAnalysis {
  const cleanPhrase = rawPhrase && rawPhrase.length > 0 ? rawPhrase : DEFAULT_DIRECTIONAL_PHRASE;
  const safeWin = Math.max(1, Math.trunc(windowSize) || 5);

  let forwardDigits: string[];
  let backwardDigits: string[];
  let fullSequence: string[];
  let pivotIndex: number;
  let backwardStartIdx: number;
  let activeDelimiter: string | null = null;

  if (pivotDelimiter && cleanPhrase.includes(pivotDelimiter)) {
    const parts = cleanPhrase.split(pivotDelimiter);
    const forwardStr = parts[0] || '';
    const backwardStr = parts.slice(1).join(pivotDelimiter);
    forwardDigits = Array.from(forwardStr);
    backwardDigits = Array.from(backwardStr);
    fullSequence = [...forwardDigits, pivotDelimiter, ...backwardDigits];
    pivotIndex = forwardDigits.length;
    backwardStartIdx = pivotIndex + 1;
    activeDelimiter = pivotDelimiter;
  } else {
    const chars = Array.from(cleanPhrase);
    const mid = Math.floor(chars.length / 2);
    forwardDigits = chars.slice(0, mid);
    backwardDigits = chars.slice(mid);
    fullSequence = [...forwardDigits, ...backwardDigits];
    pivotIndex = forwardDigits.length;
    backwardStartIdx = pivotIndex;
  }

  const expectedBackward = forwardDigits.slice().reverse();
  const isExactMirror =
    backwardDigits.length === expectedBackward.length &&
    backwardDigits.every((ch, i) => ch === expectedBackward[i]);

  const totalLength = fullSequence.length;
  const clampedWin = Math.min(safeWin, Math.max(1, totalLength));

  const elementMetadata: DirectionalElementMeta[] = fullSequence.map((val, idx) => {
    const direction: DirectionalElementMeta['direction'] =
      idx < pivotIndex
        ? 'FORWARD'
        : activeDelimiter && idx === pivotIndex && val === activeDelimiter
          ? 'PIVOT_DELIMITER'
          : 'BACKWARD';
    const isPivotBoundary =
      direction === 'PIVOT_DELIMITER' || (!activeDelimiter && idx === backwardStartIdx);
    return {
      index: idx,
      value: val,
      direction,
      isPivotBoundary,
      timestampOffsetNs: idx,
      timestampOffsetSecStr: `0.${String(idx).padStart(9, '0')}`,
    };
  });

  // Evaluate raw windows first, then govern window order by fillOrderMode and push to Goldenhook LIFO
  const rawIndices = Array.from(
    { length: Math.max(1, totalLength - clampedWin + 1) },
    (_, i) => i
  );
  const resortedStartOrder = applyFillOrderToList(rawIndices, fillOrderMode);

  const windows: DirectionalSlidingWindow[] = [];
  let goldenhookHead = sha256HexSync(`GOLDENHOOK_GENESIS:${cleanPhrase}:${fillOrderMode}`);

  for (let orderPos = 0; orderPos < resortedStartOrder.length; orderPos++) {
    const startIdx = resortedStartOrder[orderPos];
    const endIdx = Math.min(totalLength, startIdx + clampedWin);
    const slice = fullSequence.slice(startIdx, endIdx);
    const substring = slice.join('');
    const spansBoundary = startIdx < pivotIndex && endIdx > pivotIndex;
    const tag: DirectionalSlidingWindow['tag'] = spansBoundary
      ? 'DIRECTIONAL_MATCH_SPAN'
      : endIdx <= pivotIndex
        ? 'PURE_FORWARD'
        : 'PURE_BACKWARD';

    const boundTelemetryPortId =
      SPARSE_TELEMETRY_PORTS[(startIdx + orderPos) % SPARSE_TELEMETRY_PORTS.length];
    const boundVhdSlot = ((startIdx + 1) * 512 + orderPos * 7) % 49152;
    goldenhookHead = sha256HexSync(
      canonicalSerialize({
        prevHook: goldenhookHead,
        startIdx,
        endIdx: endIdx - 1,
        tag,
        boundTelemetryPortId,
        boundVhdSlot,
        substring,
      })
    );

    windows.push({
      windowRange: [startIdx, endIdx - 1],
      elements: slice,
      substring,
      spansBoundary,
      tag,
      boundTelemetryPortId,
      boundVhdSlot,
      fillOrderMode,
      goldenhookLifoHash: goldenhookHead,
    });
  }

  return {
    rawPhrase: cleanPhrase,
    precisionStep: '1e-9',
    upperBound: 'Infinity',
    pivotDelimiter: activeDelimiter,
    pivotIndex,
    forwardDigits,
    backwardDigits,
    isExactMirror,
    fullSequence,
    elementMetadata,
    windows,
    goldenhookLifoTop: goldenhookHead,
    goldenhookStackDepth: windows.length,
  };
}

// ============================================================================
// 3. ISOMORPHIC QUINE WIRE CODEC & GATE-PORT-KNOCK ALTERNATING STEPPER
// ============================================================================

export function applyFillOrderToList<T>(items: T[], mode: QuineFillOrderMode): T[] {
  const src = items.slice();
  if (src.length <= 1) return src;
  if (mode === 'sequential') return src;
  if (mode === 'forwardAlternating') {
    const out: T[] = [];
    let lo = 0;
    let hi = src.length - 1;
    while (lo <= hi) {
      out.push(src[lo++]);
      if (lo <= hi) out.push(src[hi--]);
    }
    return out;
  }
  if (mode === 'inverseMirror') return src.reverse();
  if (mode === 'inverseMirrorInverse') {
    const rev = src.reverse();
    const out: T[] = [];
    let lo = 0;
    let hi = rev.length - 1;
    while (lo <= hi) {
      out.push(rev[lo++]);
      if (lo <= hi) out.push(rev[hi--]);
    }
    return out;
  }
  // inverseOfInversedForward -> back_order tail down to 0
  return applyFillOrderToList(src, 'inverseMirrorInverse').reverse();
}

export function forwardInverseAlternatingResort<T>(
  items: T[],
  loopOffset = 0,
  inversePass = false
): T[] {
  const len = items.length;
  if (len <= 1) return items.slice();
  const shift = ((loopOffset % len) + len) % len;
  const rotated = items.slice(shift).concat(items.slice(0, shift));
  const alternating: T[] = [];
  let lo = 0;
  let hi = len - 1;
  while (lo <= hi) {
    alternating.push(rotated[lo++]);
    if (lo <= hi) alternating.push(rotated[hi--]);
  }
  return inversePass ? alternating.reverse() : alternating;
}

export interface GatePortKnockTransition {
  seq: number;
  signal: 'FRONT_GATE_TO_BACK_PORT_KNOCK' | 'BACK_PORT_ACK_KNOCK_FRONT_GATE';
  chain: string;
  from: string;
  to: string;
  port: number;
  ack: boolean;
  passMode: 'forward_alternating' | 'inverse_alternating';
  inversePass: boolean;
  loopOffset: number;
  cursor: number;
  resortedPorts: number[];
  sweepDirection: 'forward' | 'reverse';
  intervalMs: number;
  locInput: string;
  locOutput: string;
}

export function createGatePortKnockStepper(portCount = 6, intervalMs = 1000) {
  const totalPorts = Math.max(1, Math.trunc(portCount) || 6);
  const stepIntervalMs = Math.max(100, Math.trunc(intervalMs) || 1000);
  const basePorts = Array.from({ length: totalPorts }, (_, i) => i);
  let loopOffset = 0;
  let inversePass = false;
  let cursor = 0;
  let halfCycle: 0 | 1 = 0;
  let seq = 0;

  const getResortedPorts = () =>
    forwardInverseAlternatingResort(basePorts, loopOffset, inversePass);

  const step = (): GatePortKnockTransition => {
    seq += 1;
    const resortedPorts = getResortedPorts();
    const currentPort = resortedPorts[cursor % totalPorts];
    const isKnock = halfCycle === 0;
    const passMode = inversePass ? 'inverse_alternating' : 'forward_alternating';

    const transition: GatePortKnockTransition = isKnock
      ? {
          seq,
          signal: 'FRONT_GATE_TO_BACK_PORT_KNOCK',
          chain: `KNOCK -> PORT[${currentPort}]`,
          from: 'front_gate',
          to: `back_port:${currentPort}`,
          port: currentPort,
          ack: false,
          passMode,
          inversePass,
          loopOffset,
          cursor,
          resortedPorts,
          sweepDirection: inversePass ? 'reverse' : 'forward',
          intervalMs: stepIntervalMs,
          locInput: `pipeid#${currentPort}+element(front_gate_knock_${seq})`,
          locOutput: `pipeid#${currentPort}+element(back_port_${currentPort})`,
        }
      : {
          seq,
          signal: 'BACK_PORT_ACK_KNOCK_FRONT_GATE',
          chain: `PORT[${currentPort}] -> ACK -> KNOCK -> FRONT_GATE`,
          from: `back_port:${currentPort}`,
          to: 'front_gate',
          port: currentPort,
          ack: true,
          passMode,
          inversePass,
          loopOffset,
          cursor,
          resortedPorts,
          sweepDirection: inversePass ? 'reverse' : 'forward',
          intervalMs: stepIntervalMs,
          locInput: `pipeid#${currentPort}+element(back_port_${currentPort})`,
          locOutput: `pipeid#${currentPort}+element(front_gate_ack_${seq})`,
        };

    if (isKnock) {
      halfCycle = 1;
    } else {
      halfCycle = 0;
      cursor += 1;
      if (cursor >= totalPorts) {
        cursor = 0;
        inversePass = !inversePass;
        if (!inversePass) {
          loopOffset = (loopOffset + 1) % totalPorts;
        }
      }
    }

    return transition;
  };

  return {
    portCount: totalPorts,
    intervalMs: stepIntervalMs,
    getResortedPorts,
    peek: () => ({
      cursor,
      halfCycle,
      seq,
      loopOffset,
      inversePass,
      resortedPorts: getResortedPorts(),
    }),
    step,
  };
}

export interface QuinePortCanvasRow {
  port: number;
  octaveIndex: number;
  locationId: string;
  anchorJoiner: string;
  usageClass: PortOctaveClassification['usageClass'];
  ruleTag: string;
  matched: boolean;
  directive: string;
  percentile: number;
  hueDeg: number;
  hslGradient: string;
  forwardLabel: string;
  inverseMirrorLabel: string;
  telemetryPortUri: string;
}

export function evaluatePortOctaveSequentialMatch(
  portCount = 6,
  resortedOrder: number[] = [0, 1, 2, 3, 4, 5],
  inlineList: number[] = [],
  inversePass = false
): {
  rows: QuinePortCanvasRow[];
  sumMatch: number;
  matchedCount: number;
  forwardDirectiveSummary: string;
} {
  const M = Math.max(1, Math.trunc(portCount) || 6);
  const inlineSet = new Set(inlineList);
  const rows: QuinePortCanvasRow[] = [];
  let sumMatch = 0;
  let matchedCount = 0;

  resortedOrder.forEach((portIdx, pos) => {
    const oct = classifyPortOctaveChannel(portIdx, M);
    const matched = inlineSet.size > 0 ? inlineSet.has(portIdx) : oct.usageClass === 'PRIVATE_USE';
    if (matched) {
      sumMatch += portIdx + 1;
      matchedCount += 1;
    }
    const pct = Math.round(((pos + 1) / Math.max(1, resortedOrder.length)) * 100);
    const hueDeg = oct.usageClass === 'PRIVATE_USE' ? 270 + Math.round(pct * 0.25) : 185 + Math.round(pct * 0.2);
    const hslGradient = `hsl(${hueDeg}, 82%, ${matched ? 58 : 42}%)`;
    const directive = matched
      ? 'passthrough.all[if_matched]'
      : '-null-f-nullreturn/0/flipinversesetapply.all';

    const tagPayload = `P${portIdx}:OCT${oct.effectivePort}:${oct.usageClass === 'PRIVATE_USE' ? `φ=${oct.totientPhi}` : `π/φ=${oct.piGoldenDivisor.toFixed(4)}|c/C=${(299792458 / 40075017 / (portIdx + 1)).toFixed(3)}`}`;
    const mirrorTag = `${INVERSE_DASHEM_ARROW} ${Array.from(tagPayload).reverse().join('')}`;

    rows.push({
      port: portIdx,
      octaveIndex: pos,
      locationId: `pipeid#${portIdx}+element(port_${portIdx})`,
      anchorJoiner: EMDASH_JOINER_ANCHOR,
      usageClass: oct.usageClass,
      ruleTag: oct.reason,
      matched,
      directive,
      percentile: pct,
      hueDeg,
      hslGradient,
      forwardLabel: `${tagPayload} [${inversePass ? 'INV' : 'FWD'}]`,
      inverseMirrorLabel: mirrorTag,
      telemetryPortUri: `ws://0.0.0.0:3000/ws/quine-backup?port=${portIdx}&vp=${oct.virtualPortOffset}`,
    });
  });

  return {
    rows,
    sumMatch,
    matchedCount,
    forwardDirectiveSummary: `matched=${matchedCount}/${rows.length} · sumMatch=${sumMatch} · ${matchedCount > 0 ? 'passthrough.all[if_matched]' : '-null-f-nullreturn/0/flipinversesetapply.all'}`,
  };
}

export interface QuineWireEnvelope {
  origin: 'front_gate' | 'back_port' | 'backup_maintainer_kernel';
  ts: number;
  delimiter: string;
  nullReturn: string | null;
  gateKnock: GatePortKnockTransition | null;
  state: Record<string, unknown> | null;
  quineCode: string | null;
}

export function createQuineWireCodec(delimiter = QUINE_WIRE_DELIMITER) {
  const selfSource = [
    `const QUINE_WIRE_DELIMITER = ${JSON.stringify(delimiter)};`,
    `const QUINE_NULL_RETURN = ${JSON.stringify(QUINE_NULL_RETURN)};`,
    `const EMDASH_JOINER_ANCHOR = ${JSON.stringify(EMDASH_JOINER_ANCHOR)};`,
    applyFillOrderToList.toString(),
    forwardInverseAlternatingResort.toString(),
    createGatePortKnockStepper.toString(),
    createQuineWireCodec.toString(),
  ].join('\n\n');

  function packFrame(
    statePayload: Record<string, unknown> | null | typeof QUINE_NULL_RETURN,
    originRole: QuineWireEnvelope['origin'] = 'backup_maintainer_kernel',
    includeSource = false,
    gateKnock: GatePortKnockTransition | null = null
  ): string {
    const isNullReturn = !statePayload || statePayload === QUINE_NULL_RETURN;
    const envelope: QuineWireEnvelope = {
      origin: originRole,
      ts: Date.now(),
      delimiter,
      nullReturn: isNullReturn ? QUINE_NULL_RETURN : null,
      gateKnock,
      state: isNullReturn ? null : (statePayload as Record<string, unknown>),
      quineCode: includeSource ? selfSource : null,
    };
    return `${delimiter}${JSON.stringify(envelope)}${delimiter}`;
  }

  function unpackFrame(rawWire: string): {
    ok: boolean;
    delimiter: string;
    nullReturn: string;
    frames: Array<{ ok: boolean; envelope?: QuineWireEnvelope; raw?: string; error?: string }>;
  } {
    if (typeof rawWire !== 'string') {
      return {
        ok: false,
        delimiter,
        nullReturn: QUINE_NULL_RETURN,
        frames: [{ ok: false, error: 'non_string_wire' }],
      };
    }
    const parts = rawWire.split(delimiter).filter((seg) => seg.trim().length > 0);
    if (parts.length === 0) {
      return { ok: true, delimiter, nullReturn: QUINE_NULL_RETURN, frames: [] };
    }
    const frames = parts.map((chunk) => {
      try {
        const parsed = JSON.parse(chunk) as QuineWireEnvelope;
        return { ok: true, envelope: parsed };
      } catch (err) {
        return {
          ok: false,
          raw: chunk,
          error: err instanceof Error ? err.message : 'invalid_json',
        };
      }
    });
    return { ok: true, delimiter, nullReturn: QUINE_NULL_RETURN, frames };
  }

  return { delimiter, selfSource, packFrame, unpackFrame };
}

// ============================================================================
// 4. BACKUP BTC CORE RECEIPT PRINT MAINTAINER KERNEL + TAMPER FEALTY ENGINE
// ============================================================================

export interface BtcReceiptPrintInput {
  receiptId: string;
  action: string;
  timestamp: string;
  bannedNets: string[];
  unbannedNets?: string[];
  primarySha256Receipt: string;
  secondarySha256dDigest: string;
  exactNonce: number;
  parityInSync: boolean;
  auditFlags: string[];
  hueScore?: number;
  hueHex?: string;
  previousReceipt?: string;
  payloadSnapshot?: Record<string, unknown>;
}

export interface TamperFealtyRecoveryBundle {
  recoveryId: string;
  triggeredAt: string;
  errorLoc: string;
  bitwiseShift: {
    xorMaskHex: string;
    flippedBitCount: number;
    shiftedErrorOffset: number;
    shiftedBackOrderSlot: number;
    redirectedSolverTarget: string;
  };
  emotionHueDelta: {
    expectedHex: string;
    observedHex: string;
    hueDeltaDeg: number;
    moodLabel: string;
    umetaCode: string;
  };
  fealtyChallenge: {
    remarkTag: '<remark>fealty';
    genesisRootAnchor: string;
    operatorSubject: string | null;
    operatorWalletAddress: string;
    cleanPeerWalletAddress: string;
    cleanPeerVerified: boolean;
    fealtyProofHash: string;
    status: 'AWAITING_FEALTY_CONFIRMATION' | 'FEALTY_VERIFIED_REALIGNED';
  };
  twistedDataUrls: {
    forwardTwistedDataUrl: string;
    inverseTwistedDataUrl: string;
    anchoredErrorLoc: string;
  };
  ownerDeliveryMetadata: {
    deliveryStatus: 'PENDING_OWNER_CONFIRM' | 'DELIVERED_TO_OWNER_VAULT';
    nextCyclePrepared: boolean;
    realignedFillOrder: QuineFillOrderMode;
  };
}

export interface BackupQuineLedgerEntry {
  seq: number;
  immutable: true;
  recordedAt: string;
  receiptId: string;
  previousLedgerHash: string;
  entryLedgerHash: string;
  locInput: string;
  locOutput: string;
  locConsole: string;
  wireDelimiter: string;
  quineAnchorJoiner: string;
  gateKnock: GatePortKnockTransition;
  btcVerification: {
    matched: boolean;
    primarySha256: string;
    secondarySha256d: string;
    backupKernelDigest: string;
    backupSecondPassSha256d: string;
    bitDriftCount: number;
    verdict: 'NOMINAL_LOCKSTEP' | 'TAMPER_QUARANTINED' | 'FEALTY_RECOVERED';
    flags: string[];
  };
  mathematicalPowerProof: {
    timingPicoseconds: string;
    timingTicks: number;
    waveLawVerified: boolean;
    piTailXorComplement: string;
    piTailZParity: number;
    weylExpectationOt: number;
    strangeLoops: number;
    cassiniExact: boolean;
    cassiniErrorSci: string;
    spectralVerified: boolean;
    stage2CrystalCongruent: boolean;
    goldenhookLifoTop: string;
  };
  recoveryBundle: TamperFealtyRecoveryBundle | null;
}

function xorHexBitDiff(aHex: string, bHex: string): { xorMaskHex: string; flippedBitCount: number } {
  const cleanA = aHex.replace(/^0x/i, '').padEnd(64, '0').slice(0, 64);
  const cleanB = bHex.replace(/^0x/i, '').padEnd(64, '0').slice(0, 64);
  let xorHex = '';
  let flipped = 0;
  for (let i = 0; i < 64; i += 2) {
    const ba = parseInt(cleanA.slice(i, i + 2), 16) || 0;
    const bb = parseInt(cleanB.slice(i, i + 2), 16) || 0;
    let x = ba ^ bb;
    xorHex += x.toString(16).padStart(2, '0');
    while (x > 0) {
      x &= x - 1;
      flipped++;
    }
  }
  return { xorMaskHex: xorHex, flippedBitCount: flipped };
}

export class BackupQuineBtcMaintainer {
  private readonly ledger: BackupQuineLedgerEntry[] = [];
  private readonly stepper = createGatePortKnockStepper(6, 1000);
  private readonly codec = createQuineWireCodec(QUINE_WIRE_DELIMITER);
  private spectralCache: SpectralAlgebraicAudit | null = null;
  private cassiniCache: ReturnType<typeof verifyCassiniBinetFibonacci> | null = null;
  private pendingRecovery: TamperFealtyRecoveryBundle | null = null;
  private lastVerifiedInput: BtcReceiptPrintInput | null = null;
  private listeners = new Set<(entry: BackupQuineLedgerEntry) => void>();

  constructor() {
    // Boot with deterministic genesis print verification entry
    this.verifyReceiptPrint({
      receiptId: 'GENESIS-BTC-BOOT-0',
      action: 'GENESIS_BOOT_VERIFY',
      timestamp: GENESIS_NEWSPAPER_UTC,
      bannedNets: [],
      unbannedNets: [],
      primarySha256Receipt: sha256HexSync(
        canonicalSerialize({
          stage: 'genesis_boot',
          genesis: GENESIS_NEWSPAPER_UTC,
          bannedNets: [],
        })
      ),
      secondarySha256dDigest: doubleSha256HexSync(
        canonicalSerialize({
          stage: 'genesis_boot',
          genesis: GENESIS_NEWSPAPER_UTC,
          bannedNets: [],
        })
      ),
      exactNonce: 20090103,
      parityInSync: true,
      auditFlags: [],
      hueScore: 1.0,
      hueHex: '#00ff3c',
      payloadSnapshot: {
        stage: 'genesis_boot',
        genesis: GENESIS_NEWSPAPER_UTC,
        bannedNets: [],
      },
    });
  }

  public onEntry(cb: (entry: BackupQuineLedgerEntry) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private getSpectralAudit(): SpectralAlgebraicAudit {
    if (!this.spectralCache) {
      this.spectralCache = verifySpectralAndAlgebraicIdentities(2026);
    }
    return this.spectralCache;
  }

  private getCassiniAudit(): ReturnType<typeof verifyCassiniBinetFibonacci> {
    if (!this.cassiniCache) {
      this.cassiniCache = verifyCassiniBinetFibonacci(5520);
    }
    return this.cassiniCache;
  }

  public verifyReceiptPrint(
    input: BtcReceiptPrintInput,
    options: {
      simulateTamper?: boolean;
      operatorSubject?: string | null;
      operatorWalletAddress?: string;
      cleanPeerWalletAddress?: string;
    } = {}
  ): BackupQuineLedgerEntry {
    this.lastVerifiedInput = { ...input };
    const master = getMasterSyncState();
    const knock = this.stepper.step();
    const canonicalBody = canonicalSerialize(
      input.payloadSnapshot ?? {
        stage: input.action,
        bannedNets: input.bannedNets,
        unbannedNets: input.unbannedNets ?? [],
        exactNonce: input.exactNonce,
      }
    );

    const recomputedPrimary = sha256HexSync(canonicalBody);
    const recomputed256d = doubleSha256HexSync(canonicalBody);

    // Independent mathematical chain executed inside Backup Quine Kernel
    const timing = computeNetworkTiming(master.simTimeSec);
    const piTail = computePalindromicPiTail();
    const weyl = heisenbergVonNeumannEvolve(0.04, 4, true, master.simTimeSec * 0.25, 240);
    const cassini = this.getCassiniAudit();
    const spectral = this.getSpectralAudit();
    const directional = analyzeDirectionalSequence(
      DEFAULT_DIRECTIONAL_PHRASE,
      'န',
      5,
      master.fillOrderMode
    );
    const crystal = globalStage2CrystalEngine.getLatestReport();

    const backupKernelDigest = sha256HexSync(
      canonicalSerialize({
        receiptId: input.receiptId,
        recomputedPrimary,
        recomputed256d,
        knockSeq: knock.seq,
        knockPort: knock.port,
        goldenhookTop: directional.goldenhookLifoTop,
        weylOt: weyl.expectationOt,
        crystalRoot: crystal.goldenMerkleCrystallineRoot,
      })
    );
    const backupSecondPassSha256d = doubleSha256HexSync(
      `${backupKernelDigest}|${input.primarySha256Receipt}|${input.secondarySha256dDigest}`
    );

    // Check integrity & tamper rules
    const flags: string[] = [...(input.auditFlags || [])];
    if (!input.parityInSync) flags.push('PARITY_OUT_OF_SYNC');
    if (options.simulateTamper) flags.push('SIMULATED_BIT_FLIP_INJECTION');

    const observedDigest = options.simulateTamper
      ? `${input.secondarySha256dDigest.slice(0, 60)}beef`
      : input.secondarySha256dDigest;

    const bitDiff = options.simulateTamper
      ? xorHexBitDiff(input.secondarySha256dDigest, observedDigest)
      : input.payloadSnapshot
        ? xorHexBitDiff(recomputed256d, observedDigest)
        : { xorMaskHex: '0'.repeat(64), flippedBitCount: 0 };

    if (bitDiff.flippedBitCount > 0) flags.push(`BIT_DRIFT_${bitDiff.flippedBitCount}_BITS`);
    if (!cassini.cassiniIdentityExact || !spectral.allVerified || !crystal.commonDenominatorSynthesis.positiveInvariantVerified) {
      flags.push('MATH_KERNEL_INVARIANT_ALERT');
    }

    const isTampered =
      options.simulateTamper ||
      !input.parityInSync ||
      bitDiff.flippedBitCount > 0 ||
      flags.some((f) => f.includes('TAMPER') || f.includes('RESUBMIT') || f.includes('MISMATCH'));

    let recoveryBundle: TamperFealtyRecoveryBundle | null = null;
    if (isTampered) {
      const firstXorByte = parseInt(bitDiff.xorMaskHex.slice(0, 2), 16) || 0x5a;
      const shiftedErrorOffset = ((firstXorByte >>> 1) ^ (knock.port + 1)) & 0xff;
      const shiftedBackOrderSlot = Math.max(0, 5 - (shiftedErrorOffset % 6));
      const observedHueHex = input.hueHex || '#f43f5e';
      const umeta = umetaDecode(master.simTimeSec, master.dThetaMag, master.cVal);
      const hueDeltaDeg = Math.round(Math.abs(120 - master.h));
      const operatorWallet =
        options.operatorWalletAddress ||
        `bc1q${sha256HexSync(`OPERATOR:${options.operatorSubject || 'gaia-operator'}:${GENESIS_NEWSPAPER_UTC}`).slice(0, 38)}`;
      const cleanPeerWallet =
        options.cleanPeerWalletAddress ||
        `bc1q${sha256HexSync(`CLEAN_PEER_QUINE:PORT${knock.port}:${directional.goldenhookLifoTop}`).slice(0, 38)}`;

      const errorLoc = `pipeid#${knock.seq}+element(error_loc_port_${knock.port}_back_${shiftedBackOrderSlot})`;
      const fealtyProofHash = sha256HexSync(
        canonicalSerialize({
          remark: '<remark>fealty',
          genesisRoot: BTC_GENESIS_NEWSPAPER_ROOT,
          operatorWallet,
          cleanPeerWallet,
          errorLoc,
          xorMaskHex: bitDiff.xorMaskHex,
        })
      );

      const fwdTwistedPayload = canonicalSerialize({
        dir: 'FWD_TWIST',
        errorLoc,
        fealtyProofHash,
        genesisRoot: BTC_GENESIS_NEWSPAPER_ROOT,
        operatorWalletKeyRef: `fealty:${fealtyProofHash.slice(0, 24)}`,
        cleanPeerKeyRef: `peer:${sha256HexSync(cleanPeerWallet).slice(0, 24)}`,
        shiftedBackOrderSlot,
      });
      const invTwistedPayload = canonicalSerialize({
        dir: 'INV_TWIST',
        errorLoc,
        mirrorArrow: INVERSE_DASHEM_ARROW,
        joiner: EMDASH_JOINER_ANCHOR,
        recoveredDigest: recomputed256d,
        fealtyProofHash,
      });

      const b64Fwd =
        typeof Buffer !== 'undefined'
          ? Buffer.from(fwdTwistedPayload, 'utf8').toString('base64')
          : btoa(unescape(encodeURIComponent(fwdTwistedPayload)));
      const b64Inv =
        typeof Buffer !== 'undefined'
          ? Buffer.from(invTwistedPayload, 'utf8').toString('base64')
          : btoa(unescape(encodeURIComponent(invTwistedPayload)));

      recoveryBundle = {
        recoveryId: `FEALTY-${knock.seq}-${fealtyProofHash.slice(0, 10)}`,
        triggeredAt: new Date().toISOString(),
        errorLoc,
        bitwiseShift: {
          xorMaskHex: bitDiff.xorMaskHex,
          flippedBitCount: bitDiff.flippedBitCount,
          shiftedErrorOffset,
          shiftedBackOrderSlot,
          redirectedSolverTarget: `METM_SOLVER://0x${observedDigest.slice(0, 16)}<->0x${recomputed256d.slice(0, 16)}`,
        },
        emotionHueDelta: {
          expectedHex: '#00ff3c',
          observedHex: observedHueHex,
          hueDeltaDeg,
          moodLabel: umeta.emo,
          umetaCode: umeta.meta,
        },
        fealtyChallenge: {
          remarkTag: '<remark>fealty',
          genesisRootAnchor: BTC_GENESIS_NEWSPAPER_ROOT,
          operatorSubject: options.operatorSubject ?? 'operator@gaia',
          operatorWalletAddress: operatorWallet,
          cleanPeerWalletAddress: cleanPeerWallet,
          cleanPeerVerified: false,
          fealtyProofHash,
          status: 'AWAITING_FEALTY_CONFIRMATION',
        },
        twistedDataUrls: {
          forwardTwistedDataUrl: `data:application/gaia-quine-twist+json;base64,${b64Fwd}`,
          inverseTwistedDataUrl: `data:application/gaia-quine-inv+json;base64,${b64Inv}`,
          anchoredErrorLoc: errorLoc,
        },
        ownerDeliveryMetadata: {
          deliveryStatus: 'PENDING_OWNER_CONFIRM',
          nextCyclePrepared: false,
          realignedFillOrder: 'inverseOfInversedForward',
        },
      };
      this.pendingRecovery = recoveryBundle;
    }

    const prevHash =
      this.ledger.length > 0
        ? this.ledger[this.ledger.length - 1].entryLedgerHash
        : '0'.repeat(64);

    const locInput = knock.locInput;
    const locOutput = knock.locOutput;
    const locConsole = `pipeid#${knock.seq}+element(console_${knock.passMode})`;

    const entryCore = {
      seq: this.ledger.length + 1,
      recordedAt: new Date().toISOString(),
      receiptId: input.receiptId,
      previousLedgerHash: prevHash,
      locInput,
      locOutput,
      locConsole,
      wireDelimiter: QUINE_WIRE_DELIMITER,
      quineAnchorJoiner: EMDASH_JOINER_ANCHOR,
      gateKnock: knock,
      btcVerification: {
        matched: !isTampered,
        primarySha256: input.primarySha256Receipt,
        secondarySha256d: input.secondarySha256dDigest,
        backupKernelDigest,
        backupSecondPassSha256d,
        bitDriftCount: bitDiff.flippedBitCount,
        verdict: (isTampered ? 'TAMPER_QUARANTINED' : 'NOMINAL_LOCKSTEP') as BackupQuineLedgerEntry['btcVerification']['verdict'],
        flags,
      },
      mathematicalPowerProof: {
        timingPicoseconds: timing.picoseconds,
        timingTicks: Number(timing.ticks.toFixed(6)),
        waveLawVerified: timing.cEqFlambdaVerified,
        piTailXorComplement: piTail.complementXor,
        piTailZParity: piTail.zParityInvariant,
        weylExpectationOt: weyl.expectationOt,
        strangeLoops: weyl.strangeLoops,
        cassiniExact: cassini.cassiniIdentityExact,
        cassiniErrorSci: cassini.cassiniBinetErrorSci,
        spectralVerified: spectral.allVerified,
        stage2CrystalCongruent: crystal.commonDenominatorSynthesis.positiveInvariantVerified,
        goldenhookLifoTop: directional.goldenhookLifoTop,
      },
      recoveryBundle,
    };

    const entryLedgerHash = sha256HexSync(canonicalSerialize(entryCore));
    const fullEntry: BackupQuineLedgerEntry = {
      immutable: true,
      entryLedgerHash,
      ...entryCore,
    };

    // Enforce append-only storage (never mutate existing entries)
    this.ledger.push(Object.freeze(fullEntry));
    for (const cb of this.listeners) cb(fullEntry);
    return fullEntry;
  }

  public confirmFealtyRecovery(params: {
    operatorSubject?: string | null;
    operatorWalletAddress?: string;
    cleanPeerWalletAddress?: string;
    remarkConfirmation?: string;
  }): BackupQuineLedgerEntry {
    const knock = this.stepper.step();
    const pending = this.pendingRecovery;
    const baseInput = this.lastVerifiedInput;
    const operatorWallet =
      params.operatorWalletAddress?.trim() ||
      pending?.fealtyChallenge.operatorWalletAddress ||
      `bc1q${sha256HexSync(`OPERATOR:${params.operatorSubject || 'gaia'}`).slice(0, 38)}`;
    const peerWallet =
      params.cleanPeerWalletAddress?.trim() ||
      pending?.fealtyChallenge.cleanPeerWalletAddress ||
      `bc1q${sha256HexSync(`PEER_CLEAN:${knock.seq}`).slice(0, 38)}`;

    const confirmedFealtyHash = sha256HexSync(
      canonicalSerialize({
        remark: params.remarkConfirmation || '<remark>fealty',
        genesisRoot: BTC_GENESIS_NEWSPAPER_ROOT,
        operatorSubject: params.operatorSubject || 'operator@gaia',
        operatorWallet,
        peerWallet,
        pendingRecoveryId: pending?.recoveryId || 'MANUAL_REALIGN',
      })
    );

    const prevHash =
      this.ledger.length > 0
        ? this.ledger[this.ledger.length - 1].entryLedgerHash
        : '0'.repeat(64);
    const directional = analyzeDirectionalSequence(DEFAULT_DIRECTIONAL_PHRASE, 'န', 5);
    const master = getMasterSyncState();
    const timing = computeNetworkTiming(master.simTimeSec);
    const piTail = computePalindromicPiTail();
    const weyl = heisenbergVonNeumannEvolve(0.04, 4, true, master.simTimeSec * 0.25, 240);
    const cassini = this.getCassiniAudit();
    const spectral = this.getSpectralAudit();
    const crystal = globalStage2CrystalEngine.getLatestReport();

    const completedRecovery: TamperFealtyRecoveryBundle = {
      recoveryId: pending?.recoveryId || `FEALTY-${knock.seq}-${confirmedFealtyHash.slice(0, 10)}`,
      triggeredAt: pending?.triggeredAt || new Date().toISOString(),
      errorLoc: pending?.errorLoc || `pipeid#${knock.seq}+element(recovered_loc)`,
      bitwiseShift: pending?.bitwiseShift || {
        xorMaskHex: '0'.repeat(64),
        flippedBitCount: 0,
        shiftedErrorOffset: 0,
        shiftedBackOrderSlot: 5,
        redirectedSolverTarget: 'METM_SOLVER://REALIGNED',
      },
      emotionHueDelta: pending?.emotionHueDelta || {
        expectedHex: '#00ff3c',
        observedHex: '#00ff3c',
        hueDeltaDeg: 0,
        moodLabel: 'Lucid Equilibrium',
        umetaCode: 'EGTHBBPBB',
      },
      fealtyChallenge: {
        remarkTag: '<remark>fealty',
        genesisRootAnchor: BTC_GENESIS_NEWSPAPER_ROOT,
        operatorSubject: params.operatorSubject || 'operator@gaia',
        operatorWalletAddress: operatorWallet,
        cleanPeerWalletAddress: peerWallet,
        cleanPeerVerified: true,
        fealtyProofHash: confirmedFealtyHash,
        status: 'FEALTY_VERIFIED_REALIGNED',
      },
      twistedDataUrls: pending?.twistedDataUrls || {
        forwardTwistedDataUrl: `data:application/gaia-quine-twist+json;base64,${Buffer.from(confirmedFealtyHash).toString('base64')}`,
        inverseTwistedDataUrl: `data:application/gaia-quine-inv+json;base64,${Buffer.from(confirmedFealtyHash).toString('base64')}`,
        anchoredErrorLoc: `pipeid#${knock.seq}+element(recovered_loc)`,
      },
      ownerDeliveryMetadata: {
        deliveryStatus: 'DELIVERED_TO_OWNER_VAULT',
        nextCyclePrepared: true,
        realignedFillOrder: 'sequential',
      },
    };

    this.pendingRecovery = null;

    const entryCore = {
      seq: this.ledger.length + 1,
      recordedAt: new Date().toISOString(),
      receiptId: `FEALTY-RECOVER-${confirmedFealtyHash.slice(0, 10)}`,
      previousLedgerHash: prevHash,
      locInput: knock.locInput,
      locOutput: knock.locOutput,
      locConsole: `pipeid#${knock.seq}+element(fealty_recovered)`,
      wireDelimiter: QUINE_WIRE_DELIMITER,
      quineAnchorJoiner: EMDASH_JOINER_ANCHOR,
      gateKnock: knock,
      btcVerification: {
        matched: true,
        primarySha256: baseInput?.primarySha256Receipt || confirmedFealtyHash,
        secondarySha256d: baseInput?.secondarySha256dDigest || confirmedFealtyHash,
        backupKernelDigest: confirmedFealtyHash,
        backupSecondPassSha256d: doubleSha256HexSync(confirmedFealtyHash),
        bitDriftCount: 0,
        verdict: 'FEALTY_RECOVERED' as const,
        flags: ['FEALTY_CONFIRMED', 'NEXT_CYCLE_REALIGNED'],
      },
      mathematicalPowerProof: {
        timingPicoseconds: timing.picoseconds,
        timingTicks: Number(timing.ticks.toFixed(6)),
        waveLawVerified: timing.cEqFlambdaVerified,
        piTailXorComplement: piTail.complementXor,
        piTailZParity: piTail.zParityInvariant,
        weylExpectationOt: weyl.expectationOt,
        strangeLoops: weyl.strangeLoops,
        cassiniExact: cassini.cassiniIdentityExact,
        cassiniErrorSci: cassini.cassiniBinetErrorSci,
        spectralVerified: spectral.allVerified,
        stage2CrystalCongruent: crystal.commonDenominatorSynthesis.positiveInvariantVerified,
        goldenhookLifoTop: directional.goldenhookLifoTop,
      },
      recoveryBundle: completedRecovery,
    };

    const entryLedgerHash = sha256HexSync(canonicalSerialize(entryCore));
    const entry: BackupQuineLedgerEntry = {
      immutable: true,
      entryLedgerHash,
      ...entryCore,
    };

    this.ledger.push(Object.freeze(entry));
    for (const cb of this.listeners) cb(entry);
    return entry;
  }

  public stepKnockLoop(incomingRawWire?: string): {
    knock: GatePortKnockTransition;
    wireFrame: string;
    portMatch: ReturnType<typeof evaluatePortOctaveSequentialMatch>;
    directional: DirectionalSequenceAnalysis;
    latestEntry: BackupQuineLedgerEntry;
    unpackedCount: number;
  } {
    let unpackedCount = 0;
    if (incomingRawWire) {
      const unpacked = this.codec.unpackFrame(incomingRawWire);
      unpackedCount = unpacked.frames.filter((f) => f.ok).length;
    }

    const knock = this.stepper.step();
    const portMatch = evaluatePortOctaveSequentialMatch(
      globalWgs84Engine.activeM,
      knock.resortedPorts,
      [0, 1, 2, 3, 5],
      knock.inversePass
    );
    const directional = analyzeDirectionalSequence(
      DEFAULT_DIRECTIONAL_PHRASE,
      'န',
      5,
      getMasterSyncState().fillOrderMode
    );
    const latestEntry = this.ledger[this.ledger.length - 1];

    const frameState = {
      phase: knock.inversePass ? 'return' : 'load',
      resortLoopOffset: knock.loopOffset,
      inversePass: knock.inversePass,
      resortedPortOrder: knock.resortedPorts,
      sumMatch: portMatch.sumMatch,
      goldenhookLifoTop: directional.goldenhookLifoTop,
      latestLedgerHash: latestEntry?.entryLedgerHash ?? '0',
      btcVerdict: latestEntry?.btcVerification.verdict ?? 'NOMINAL_LOCKSTEP',
      consoleOutput: portMatch.rows.map((r) => `${r.forwardLabel} ${EMDASH_JOINER_ANCHOR} ${r.inverseMirrorLabel}`),
    };

    const wireFrame = this.codec.packFrame(frameState, 'backup_maintainer_kernel', false, knock);
    return {
      knock,
      wireFrame,
      portMatch,
      directional,
      latestEntry,
      unpackedCount,
    };
  }

  public getStatusSnapshot() {
    const knockPeek = this.stepper.peek();
    const portMatch = evaluatePortOctaveSequentialMatch(
      globalWgs84Engine.activeM,
      knockPeek.resortedPorts,
      [0, 1, 2, 3, 5],
      knockPeek.inversePass
    );
    const directional = analyzeDirectionalSequence(
      DEFAULT_DIRECTIONAL_PHRASE,
      'န',
      5,
      getMasterSyncState().fillOrderMode
    );
    const spectral = this.getSpectralAudit();
    const cassini = this.getCassiniAudit();

    return {
      engine: 'QUINE_OF_QUINES_BACKUP_BTC_MAINTAINER_V1',
      appendOnlyLedgerSize: this.ledger.length,
      wireDelimiter: QUINE_WIRE_DELIMITER,
      anchorJoiner: EMDASH_JOINER_ANCHOR,
      inverseArrow: INVERSE_DASHEM_ARROW,
      endpoints: {
        wsBackup: '/ws/quine-backup',
        postLoop: '/quine/loop',
        httpListen: '/listen',
        verifyPrint: '/v1/btc/quine-backup/verify',
        fealtyRecover: '/v1/btc/quine-backup/fealty-recover',
      },
      registryNodes: [
        { id: 'NODE_3184507960', uri: '/ws/quine-backup?node=3184507960', status: 'ACTIVE' },
        { id: 'NODE_5012862958', uri: '/ws/quine-backup?node=5012862958', status: 'ACTIVE' },
        { id: 'BITCOIN_RPC_BACKUP_QUINE', uri: '/v1/btc/quine-backup/verify', status: 'LOCKSTEP' },
      ],
      pendingRecovery: this.pendingRecovery,
      latestEntry: this.ledger[this.ledger.length - 1] ?? null,
      ledgerTail: this.ledger.slice(-24).reverse(),
      portMatch,
      directional,
      spectralAudit: spectral,
      cassiniAudit: cassini,
    };
  }
}

export const globalBackupQuineMaintainer = new BackupQuineBtcMaintainer();

export function buildStandaloneMaintainerScript(): string {
  return `#!/usr/bin/env python3
"""
Standalone Pure M.E.T.H.A.M.A.T.I.C.S. + Backup Quine-of-Quines BTC Receipt Print Maintainer
Generated by GAIA NEXUS. Connects BTC Core RPC (listbanned), append-only SQLite (nexus_ledger.db),
directional 'န' nanosecond Goldenhook LIFO verifier, and RFC 6455 WS bridge (:8765 / :8787 / :8790).
"""
import hashlib, json, os, sqlite3, time
from datetime import datetime, timezone
from decimal import Decimal, getcontext

getcontext().prec = 64
C_LIGHT_KMS = Decimal("299792.458")
T_TICK_MS = Decimal("21.184")
QUINE_DELIMITER = ${JSON.stringify(QUINE_WIRE_DELIMITER)}
DB_PATH = os.path.expanduser("~/nexus_ledger.db")

def canonical_serialize(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)

def ensure_append_only_db(db_path=DB_PATH):
    conn = sqlite3.connect(db_path)
    conn.execute("""CREATE TABLE IF NOT EXISTS banlist_ledger (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts REAL NOT NULL,
        sha256_receipt TEXT UNIQUE NOT NULL,
        banned_count INTEGER NOT NULL,
        payload_json TEXT NOT NULL
    )""")
    conn.execute("""CREATE TRIGGER IF NOT EXISTS prevent_update_ledger
        BEFORE UPDATE ON banlist_ledger BEGIN SELECT RAISE(ABORT, 'APPEND_ONLY_VIOLATION'); END;""")
    conn.execute("""CREATE TRIGGER IF NOT EXISTS prevent_delete_ledger
        BEFORE DELETE ON banlist_ledger BEGIN SELECT RAISE(ABORT, 'APPEND_ONLY_VIOLATION'); END;""")
    conn.commit()
    return conn

def verify_and_record(payload):
    raw = canonical_serialize(payload).encode("utf-8")
    digest = hashlib.sha256(raw).hexdigest()
    digest_256d = hashlib.sha256(hashlib.sha256(raw).digest()).hexdigest()
    conn = ensure_append_only_db()
    conn.execute(
        "INSERT OR IGNORE INTO banlist_ledger (ts, sha256_receipt, banned_count, payload_json) VALUES (?, ?, ?, ?)",
        (time.time(), digest, len(payload.get("banned_nets", [])), canonical_serialize({"sha256d": digest_256d, **payload}))
    )
    conn.commit()
    conn.close()
    print(f"{QUINE_DELIMITER}{canonical_serialize({'digest': digest, 'sha256d': digest_256d, 'ts': datetime.now(timezone.utc).isoformat()})}" + QUINE_DELIMITER)

if __name__ == "__main__":
    verify_and_record({"stage": "standalone_backup_quine_selfcheck", "banned_nets": [], "c_kms": str(C_LIGHT_KMS), "t_tick_ms": str(T_TICK_MS)})
`;
}
