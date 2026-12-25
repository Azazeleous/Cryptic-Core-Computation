/**
 * SEQ^2 Holonomy SO(3) & Pythagorean Projection Engine (AE.SEQ2.GATES)
 *
 * Implements rigorous matrix math, orthonormal verification, and the five governance gates:
 *  1. GATE-SO3-ORTHO: Holonomy SO(3) Unitarity & Determinant (||H^T H - I||_F <= epsilon, |det(H) - 1| <= epsilon)
 *  2. GATE-PYTH-PROJ: Discrete Projection Energy Conservation (| ||x||_2^2 - (||Pi_M(x)||_2^2 + ||x - Pi_M(x)||_2^2) | <= epsilon)
 *  3. GATE-SPEC-CONTRACT: Recursive Composition Contraction Bound (rho((H * P)^r) <= 1 + epsilon)
 *  4. GATE-COMM-BOUND: Holonomy-Projection Commutator Bound (||[P, H]||_F <= tau_comm)
 *  5. GATE-CAUSAL-HASH: Atomic Parent Hash Causality Lock (candidate.priorHash == committed.stateHash)
 */

export interface Mat33 {
  rows: [
    [number, number, number],
    [number, number, number],
    [number, number, number]
  ];
}

export interface GateResult {
  gateId: 'GATE-SO3-ORTHO' | 'GATE-PYTH-PROJ' | 'GATE-SPEC-CONTRACT' | 'GATE-COMM-BOUND' | 'GATE-CAUSAL-HASH';
  title: string;
  mathematicalCondition: string;
  measuredText: string;
  measuredValue: number;
  boundText: string;
  boundValue: number;
  verdict: 'Pass' | 'Fail';
  details: Record<string, unknown>;
}

export interface Seq2EvaluationReport {
  timestamp: string;
  allPassed: boolean;
  gates: GateResult[];
  matrices: {
    projectionP: Mat33;
    holonomyH: Mat33;
    composedPhi2: Mat33;
  };
}

// Default canonical matrices from specification
export const DEFAULT_SEQ2_PROJECTION_P: Mat33 = {
  rows: [
    [0.46160, -0.47858, -0.13959],
    [-0.47858, 0.57459, -0.12408],
    [-0.13959, -0.12408, 0.96381],
  ],
};

export const DEFAULT_SEQ2_HOLONOMY_H: Mat33 = {
  rows: [
    [0.51290, -0.85555, 0.07047],
    [0.85638, 0.51564, 0.02720],
    [-0.05961, 0.04640, 0.99714],
  ],
};

export function multiplyMat33(a: Mat33, b: Mat33): Mat33 {
  const res: [[number, number, number], [number, number, number], [number, number, number]] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let sum = 0;
      for (let k = 0; k < 3; k++) {
        sum += a.rows[i][k] * b.rows[k][j];
      }
      res[i][j] = sum;
    }
  }
  return { rows: res };
}

export function transposeMat33(m: Mat33): Mat33 {
  const res: [[number, number, number], [number, number, number], [number, number, number]] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      res[i][j] = m.rows[j][i];
    }
  }
  return { rows: res };
}

export function determinantMat33(m: Mat33): number {
  const [[a, b, c], [d, e, f], [g, h, i]] = m.rows;
  return (
    a * (e * i - f * h) -
    b * (d * i - f * g) +
    c * (d * h - e * g)
  );
}

export function frobeniusNormDiff(a: Mat33, b: Mat33): number {
  let sumSq = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const diff = a.rows[i][j] - b.rows[i][j];
      sumSq += diff * diff;
    }
  }
  return Math.sqrt(sumSq);
}

export function frobeniusNorm(m: Mat33): number {
  let sumSq = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const v = m.rows[i][j];
      sumSq += v * v;
    }
  }
  return Math.sqrt(sumSq);
}

export function identityMat33(): Mat33 {
  return {
    rows: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
  };
}

export function evaluateSeq2Gates(
  P: Mat33 = DEFAULT_SEQ2_PROJECTION_P,
  H: Mat33 = DEFAULT_SEQ2_HOLONOMY_H,
  candidatePriorHash = '000000000000',
  committedStateHash = '000000000000'
): Seq2EvaluationReport {
  const epsilon = 0.0001;
  const tauComm = 2.25;

  // Composed Phi^2 = H · P
  const Phi2 = multiplyMat33(H, P);

  // 1. GATE-SO3-ORTHO: ||H^T H - I||_F <= epsilon AND |det(H) - 1| <= epsilon
  const HT = transposeMat33(H);
  const HTH = multiplyMat33(HT, H);
  const I3 = identityMat33();
  const orthoDiffF = frobeniusNormDiff(HTH, I3);
  const detH = determinantMat33(H);
  const detDiff = Math.abs(detH - 1.0);
  const so3Passed = orthoDiffF <= epsilon && detDiff <= epsilon;

  const gateSo3: GateResult = {
    gateId: 'GATE-SO3-ORTHO',
    title: 'Holonomy SO(3) Unitarity & Determinant',
    mathematicalCondition: '‖HᵀH − I‖_F ≤ ε ∧ |det(H) − 1| ≤ ε',
    measuredText: `‖HᵀH−I‖_F = ${orthoDiffF.toExponential(3)}, det(H) = ${detH.toFixed(6)}`,
    measuredValue: Number(orthoDiffF.toFixed(6)),
    boundText: `<= 0.0001`,
    boundValue: epsilon,
    verdict: so3Passed ? 'Pass' : 'Fail',
    details: { orthoDiffF, detH, detDiff },
  };

  // 2. GATE-PYTH-PROJ: | ||x||_2^2 - (||Pi_M(x)||_2^2 + ||x - Pi_M(x)||_2^2) | <= epsilon
  // Test across normalized vectors x
  const testVectors: [number, number, number][] = [
    [1.0, 0.0, 0.0],
    [0.577, 0.577, 0.577],
    [-0.3, 0.8, 0.5],
    [0.123, -0.912, 0.384],
  ];
  let maxPythResidual = 0;
  for (const v of testVectors) {
    // x = v
    const xNormSq = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    // Pi_M(x) = P * x
    const pix = [
      P.rows[0][0] * v[0] + P.rows[0][1] * v[1] + P.rows[0][2] * v[2],
      P.rows[1][0] * v[0] + P.rows[1][1] * v[1] + P.rows[1][2] * v[2],
      P.rows[2][0] * v[0] + P.rows[2][1] * v[1] + P.rows[2][2] * v[2],
    ];
    const pixNormSq = pix[0] * pix[0] + pix[1] * pix[1] + pix[2] * pix[2];
    // x - Pi_M(x)
    const orth = [v[0] - pix[0], v[1] - pix[1], v[2] - pix[2]];
    const orthNormSq = orth[0] * orth[0] + orth[1] * orth[1] + orth[2] * orth[2];
    const residual = Math.abs(xNormSq - (pixNormSq + orthNormSq));
    if (residual > maxPythResidual) maxPythResidual = residual;
  }
  const pythPassed = maxPythResidual <= epsilon;

  const gatePyth: GateResult = {
    gateId: 'GATE-PYTH-PROJ',
    title: 'Discrete Projection Energy Conservation',
    mathematicalCondition: '|‖x‖₂² − (‖Π_M(x)‖₂² + ‖x − Π_M(x)‖₂²)| ≤ ε',
    measuredText: `Pythagorean residual ΔE = ${maxPythResidual.toExponential(3)}`,
    measuredValue: Number(maxPythResidual.toFixed(6)),
    boundText: `<= 0.0001`,
    boundValue: epsilon,
    verdict: pythPassed ? 'Pass' : 'Fail',
    details: { maxPythResidual },
  };

  // 3. GATE-SPEC-CONTRACT: Recursive Composition Contraction Bound rho((H * P)^r) <= 1 + epsilon
  // Estimate spectral radius rho(Phi^2) via power iteration
  let vec = [1, 1, 1];
  let norm = Math.sqrt(vec[0] * vec[0] + vec[1] * vec[1] + vec[2] * vec[2]);
  vec = [vec[0] / norm, vec[1] / norm, vec[2] / norm];
  let spectralRadiusEstimation = 1.0;
  for (let iter = 0; iter < 12; iter++) {
    const nextVec = [
      Phi2.rows[0][0] * vec[0] + Phi2.rows[0][1] * vec[1] + Phi2.rows[0][2] * vec[2],
      Phi2.rows[1][0] * vec[0] + Phi2.rows[1][1] * vec[1] + Phi2.rows[1][2] * vec[2],
      Phi2.rows[2][0] * vec[0] + Phi2.rows[1][1] * vec[1] + Phi2.rows[2][2] * vec[2],
    ];
    const nextNorm = Math.sqrt(nextVec[0] * nextVec[0] + nextVec[1] * nextVec[1] + nextVec[2] * nextVec[2]);
    spectralRadiusEstimation = nextNorm;
    if (nextNorm > 0) {
      vec = [nextVec[0] / nextNorm, nextVec[1] / nextNorm, nextVec[2] / nextNorm];
    }
  }
  const specBound = 1.0001;
  const specPassed = spectralRadiusEstimation <= specBound;

  const gateSpec: GateResult = {
    gateId: 'GATE-SPEC-CONTRACT',
    title: 'Recursive Composition Contraction Bound',
    mathematicalCondition: 'ρ((H · P)ʳ) ≤ 1 + ε',
    measuredText: `Spectral norm ρ(Φ^(2)) = ${spectralRadiusEstimation.toFixed(6)}`,
    measuredValue: Number(spectralRadiusEstimation.toFixed(8)),
    boundText: `<= 1.0001`,
    boundValue: specBound,
    verdict: specPassed ? 'Pass' : 'Fail',
    details: { spectralRadiusEstimation },
  };

  // 4. GATE-COMM-BOUND: Holonomy-Projection Commutator Bound ||[P, H]||_F <= tau_comm
  // [P, H] = P*H - H*P
  const PH = multiplyMat33(P, H);
  const HP = multiplyMat33(H, P);
  const Comm: Mat33 = {
    rows: [
      [PH.rows[0][0] - HP.rows[0][0], PH.rows[0][1] - HP.rows[0][1], PH.rows[0][2] - HP.rows[0][2]],
      [PH.rows[1][0] - HP.rows[1][0], PH.rows[1][1] - HP.rows[1][1], PH.rows[1][2] - HP.rows[1][2]],
      [PH.rows[2][0] - HP.rows[2][0], PH.rows[2][1] - HP.rows[2][1], PH.rows[2][2] - HP.rows[2][2]],
    ],
  };
  const commNormF = frobeniusNorm(Comm);
  const commPassed = commNormF <= tauComm;

  const gateComm: GateResult = {
    gateId: 'GATE-COMM-BOUND',
    title: 'Holonomy-Projection Commutator Bound',
    mathematicalCondition: '‖[P, H]‖_F ≤ τ_comm',
    measuredText: `‖PH − HP‖_F = ${commNormF.toFixed(6)} vs τ = ${tauComm.toFixed(3)}`,
    measuredValue: Number(commNormF.toFixed(8)),
    boundText: `<= 2.25`,
    boundValue: tauComm,
    verdict: commPassed ? 'Pass' : 'Fail',
    details: { commNormF },
  };

  // 5. GATE-CAUSAL-HASH: Atomic Parent Hash Causality Lock (candidate.priorHash == committed.stateHash)
  const causalPassed = candidatePriorHash === committedStateHash;

  const gateCausal: GateResult = {
    gateId: 'GATE-CAUSAL-HASH',
    title: 'Atomic Parent Hash Causality Lock',
    mathematicalCondition: 'candidate.priorHash == committed.stateHash',
    measuredText: `Parent lock matches rev 0 (${candidatePriorHash || '000000000000'}…)`,
    measuredValue: causalPassed ? 0 : 1,
    boundText: `== 0`,
    boundValue: 0,
    verdict: causalPassed ? 'Pass' : 'Fail',
    details: { candidatePriorHash, committedStateHash },
  };

  const gates = [gateSo3, gatePyth, gateSpec, gateComm, gateCausal];
  const allPassed = gates.every((g) => g.verdict === 'Pass');

  return {
    timestamp: new Date().toISOString(),
    allPassed,
    gates,
    matrices: {
      projectionP: P,
      holonomyH: H,
      composedPhi2: Phi2,
    },
  };
}
