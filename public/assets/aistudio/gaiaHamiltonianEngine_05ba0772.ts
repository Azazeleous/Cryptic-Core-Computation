/**
 * GAIA / NEXUS / OMNI — Hamiltonian Computational, Fractal, Codec & Integrity Core
 *
 * Implements real, verifiable computations:
 *  - Deterministic high-integer prime generation & Euclidean coprime matrix
 *  - Symplectic Störmer–Verlet Hamiltonian integrator with time-reversal invariance check
 *  - Numerical calculus (1st/2nd derivatives, curvature κ, Frenet–Serret torsion τ)
 *  - Abstract algebra group operators (Cyclic, Dihedral, Symplectic J, Harmonic Trig)
 *  - 4-Lane Cuboctahedral Trace Kernel (AE.SL6.DUALTRACE.4P)
 *  - Variable-length ULEB128 Lexicon Codec + exact byte round-trip reconstruction
 *  - WebCrypto SHA-256, Double-SHA-256, NIST KAT verification, and reversible ARX-256
 *  - Self-evolving Observe -> Evaluate -> Generate -> Test -> Compare -> Checkpoint loop
 */

export type AlgebraicOperator = 'symplectic-J' | 'cyclic-mod' | 'dihedral-reflect' | 'harmonic-trig';

import { runReversibleArxRoundTrip } from './nexusIoKompress';

export interface GaiaParameters {
  primeSeed: number;        // Starting integer for high-integer prime search
  matrixSize: number;       // N x N coprime matrix dimension (6..24)
  dt: number;               // Symplectic step size (0.005..0.08)
  coupling: number;         // Nonlinear potential coupling strength
  fractalDepth: number;     // Recursive subdivision / orbit depth (2..8)
  trigFrequency: number;    // Harmonic trigonometric modulation frequency
  operator: AlgebraicOperator;
  polarity: 1 | -1;         // Forward (+1) or exact time-reversal (-1)
}

export interface CoprimeMatrixResult {
  primes: number[];
  matrix: number[][];       // 1 if coprime, else gcd value
  coprimeDensity: number;   // Fraction of off-diagonal pairs that are coprime
  determinantProxy: number; // Log-magnitude trace/eigen-curvature invariant
  meanGap: number;
  maxPrime: number;
}

export interface HamiltonianState {
  step: number;
  q: number[];              // Generalized coordinates (4D phase space)
  p: number[];              // Generalized momenta (4D phase space)
  energy: number;           // H(q, p) = T(p) + V(q)
  initialEnergy: number;
  energyDrift: number;      // |H(t) - H(0)|
  curvature: number;        // Frenet-Serret curvature κ
  torsion: number;          // Frenet-Serret torsion τ
  dqdt: number;             // Speed ||dq/dt||
}

export interface LaneTrace {
  laneId: 0 | 1 | 2 | 3;
  name: string;
  role: 'AUTOMATION' | 'SHADOW';
  polarity: 1 | -1;
  phaseShift: number;
  ticketId: string;
  energyContribution: number;
  branchDigest: string;
}

export interface InvariantReport {
  timestamp: string;
  sha256KatPass: boolean;
  doubleSha256Pass: boolean;
  arx256ReversiblePass: boolean;
  symplecticReversalDrift: number;
  symplecticReversalPass: boolean;
  coprimeInvariantPass: boolean;
  lexiconRoundTripPass: boolean;
  allPassed: boolean;
  details: {
    sha256AbcDigest: string;
    arxSampleForwardHex: string;
    arxSampleRecoveredMatch: boolean;
    lexiconSampleRatio: number;
  };
}

export interface EvolutionCandidate {
  id: string;
  generation: number;
  params: GaiaParameters;
  fitness: number;          // Measured composite score (0..100)
  energyDrift: number;      // Measured |ΔH| over 120 symplectic steps
  coprimeDensity: number;
  curvatureVariance: number;
  status: 'CANDIDATE' | 'PROMOTED' | 'REJECTED' | 'ROLLED_BACK';
  receiptSha256: string;
  timestamp: string;
  rationale: string;
}

export interface RaveneyeEvent {
  id: string;
  timestamp: string;
  stage: 'RAVENEYE' | 'ADAM' | 'GAIA_VAULT';
  severity: 'NOMINAL' | 'ADVISORY' | 'ANOMALY';
  summary: string;
  digest: string;
}

export interface LexiconCodecResult {
  inputText: string;
  rawBytes: number;
  encodedBytes: number;
  compressionRatio: number;
  wireHex: string;
  tokens: Array<{
    token: string;
    kind: 'LEXICON' | 'LITERAL';
    logicalId: string;
    ulebHex: string;
  }>;
  decodedText: string;
  roundTripExact: boolean;
  sourceSha256: string;
  encodedSha256: string;
  doubleSha256: string;
}

export const PEER_NODE_URL = 'https://ais-dev-jlczffst5r43ifqwvwqggz-697850819377.us-east1.run.app';

export const DEFAULT_GAIA_PARAMS: GaiaParameters = {
  primeSeed: 1009,
  matrixSize: 12,
  dt: 0.025,
  coupling: 0.42,
  fractalDepth: 5,
  trigFrequency: 1.618,
  operator: 'symplectic-J',
  polarity: 1,
};

// ============================================================================
// 1. Deterministic Primality & High-Integer Coprime Matrix
// ============================================================================

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function isPrime(n: number): boolean {
  const v = Math.trunc(n);
  if (v < 2) return false;
  if (v === 2 || v === 3) return true;
  if (v % 2 === 0 || v % 3 === 0) return false;
  for (let i = 5; i * i <= v; i += 6) {
    if (v % i === 0 || v % (i + 2) === 0) return false;
  }
  return true;
}

export function generateHighPrimes(startFrom: number, count: number): number[] {
  const primes: number[] = [];
  let candidate = Math.max(2, Math.trunc(startFrom));
  if (candidate > 2 && candidate % 2 === 0) candidate += 1;
  while (primes.length < count) {
    if (isPrime(candidate)) {
      primes.push(candidate);
    }
    candidate += candidate === 2 ? 1 : 2;
  }
  return primes;
}

/**
 * Builds an N x N matrix from high-integer primes combined with modular index offsets
 * so both prime-to-prime coprimality and nontrivial modular divisors appear for analysis.
 */
export function buildCoprimePrimeMatrix(primeSeed: number, size: number): CoprimeMatrixResult {
  const n = Math.max(4, Math.min(24, Math.trunc(size)));
  const primes = generateHighPrimes(primeSeed, n);
  const matrix: number[][] = [];
  let coprimePairs = 0;
  let totalOffDiag = 0;
  let traceMetric = 0;

  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    for (let j = 0; j < n; j++) {
      // Composite harmonic shift: p_i + j*(i+1) tests coprimality across prime-indexed lattice offsets
      const a = primes[i] + ((i * j) % 7);
      const b = primes[j] + ((i + j) % 5);
      const g = i === j ? primes[i] : gcd(a, b);
      row.push(g);
      if (i !== j) {
        totalOffDiag++;
        if (g === 1) coprimePairs++;
      } else {
        traceMetric += Math.log(primes[i]);
      }
    }
    matrix.push(row);
  }

  let gapSum = 0;
  for (let i = 1; i < primes.length; i++) {
    gapSum += primes[i] - primes[i - 1];
  }

  return {
    primes,
    matrix,
    coprimeDensity: totalOffDiag > 0 ? coprimePairs / totalOffDiag : 1,
    determinantProxy: traceMetric / n,
    meanGap: primes.length > 1 ? gapSum / (primes.length - 1) : 0,
    maxPrime: primes[primes.length - 1] ?? primeSeed,
  };
}

// ============================================================================
// 2. Abstract Algebra Operators & Symplectic Hamiltonian Mechanics
// ============================================================================

/**
 * Applies an abstract algebra transformation to a 4D coordinate vector.
 */
export function applyAlgebraicOperator(
  q: number[],
  p: number[],
  operator: AlgebraicOperator,
  freq: number
): { qOut: number[]; pOut: number[] } {
  const n = q.length;
  const qOut = [...q];
  const pOut = [...p];

  switch (operator) {
    case 'symplectic-J': {
      // Canonical symplectic rotation J = [[0, I], [-I, 0]] blended smoothly by tiny angle
      const theta = 0.04 * freq;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      for (let i = 0; i < n; i++) {
        qOut[i] = q[i] * c + p[i] * s;
        pOut[i] = -q[i] * s + p[i] * c;
      }
      break;
    }
    case 'cyclic-mod': {
      // Cyclic group Z_4 permutation weighted by prime parity
      for (let i = 0; i < n; i++) {
        qOut[i] = q[(i + 1) % n];
        pOut[i] = p[(i + 1) % n];
      }
      break;
    }
    case 'dihedral-reflect': {
      // Dihedral group D_4 inversion reflection
      for (let i = 0; i < n; i++) {
        qOut[i] = q[n - 1 - i] * (i % 2 === 0 ? 1 : -1);
        pOut[i] = p[n - 1 - i] * (i % 2 === 0 ? -1 : 1);
      }
      break;
    }
    case 'harmonic-trig': {
      // Non-linear trig manifold projection
      for (let i = 0; i < n; i++) {
        qOut[i] = q[i] + 0.02 * Math.sin(freq * q[(i + 1) % n]);
        pOut[i] = p[i] + 0.02 * Math.cos(freq * p[(i + 3) % n]);
      }
      break;
    }
  }
  return { qOut, pOut };
}

/**
 * Potential V(q): harmonic oscillator + nonlinear trigonometric coprime coupling.
 */
function potentialEnergy(q: number[], coupling: number, trigFreq: number, primes: number[]): number {
  let v = 0;
  const n = q.length;
  for (let i = 0; i < n; i++) {
    const w = 1 + ((primes[i % primes.length] % 13) / 13) * 0.5;
    v += 0.5 * w * q[i] * q[i];
    const next = q[(i + 1) % n];
    // Smooth periodic coupling potential: (coupling / freq) * (1 - cos(freq * (q_i - q_{i+1})))
    v += (coupling / Math.max(0.25, trigFreq)) * (1 - Math.cos(trigFreq * (q[i] - next)));
  }
  return v;
}

/**
 * Analytical gradient dV/dq_i for exact symplectic Störmer–Verlet stepping.
 */
function potentialGradient(q: number[], coupling: number, trigFreq: number, primes: number[]): number[] {
  const n = q.length;
  const grad = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const w = 1 + ((primes[i % primes.length] % 13) / 13) * 0.5;
    grad[i] += w * q[i];
    const nextIdx = (i + 1) % n;
    const prevIdx = (i - 1 + n) % n;
    grad[i] += coupling * Math.sin(trigFreq * (q[i] - q[nextIdx]));
    grad[i] -= coupling * Math.sin(trigFreq * (q[prevIdx] - q[i]));
  }
  return grad;
}

export function computeHamiltonianEnergy(
  q: number[],
  p: number[],
  coupling: number,
  trigFreq: number,
  primes: number[]
): number {
  let kinetic = 0;
  for (let i = 0; i < p.length; i++) {
    kinetic += 0.5 * p[i] * p[i];
  }
  return kinetic + potentialEnergy(q, coupling, trigFreq, primes);
}

/**
 * Compute Frenet–Serret curvature κ and torsion τ from 3D projection of (q0, q1, q2) trajectory.
 */
function computeFrenetSerret(
  q: number[],
  p: number[],
  acc: number[],
  jerk: number[]
): { curvature: number; torsion: number; speed: number } {
  const vx = p[0], vy = p[1], vz = p[2];
  const ax = acc[0], ay = acc[1], az = acc[2];
  const jx = jerk[0], jy = jerk[1], jz = jerk[2];

  // v x a
  const cx = vy * az - vz * ay;
  const cy = vz * ax - vx * az;
  const cz = vx * ay - vy * ax;

  const crossMagSq = cx * cx + cy * cy + cz * cz;
  const crossMag = Math.sqrt(crossMagSq);
  const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
  const curvature = speed > 1e-6 ? crossMag / Math.pow(speed, 3) : 0;

  // Torsion τ = ((v x a) · j) / ||v x a||^2
  const triple = cx * jx + cy * jy + cz * jz;
  const torsion = crossMagSq > 1e-8 ? triple / crossMagSq : 0;

  return {
    curvature: Math.min(25, curvature),
    torsion: Math.max(-25, Math.min(25, torsion)),
    speed,
  };
}

export function createInitialHamiltonianState(params: GaiaParameters, primes: number[]): HamiltonianState {
  const q = [1.25, -0.78, 0.92, -0.45];
  const p = [0.35, 1.12, -0.64, 0.88];
  const energy = computeHamiltonianEnergy(q, p, params.coupling, params.trigFrequency, primes);
  return {
    step: 0,
    q,
    p,
    energy,
    initialEnergy: energy,
    energyDrift: 0,
    curvature: 0,
    torsion: 0,
    dqdt: Math.hypot(...p),
  };
}

/**
 * Single Störmer–Verlet (Velocity Verlet) symplectic integration step.
 * Conserves the shadow Hamiltonian and is strictly time-reversible under dt -> -dt.
 */
export function stepSymplecticHamiltonian(
  state: HamiltonianState,
  params: GaiaParameters,
  primes: number[]
): HamiltonianState {
  const h = params.dt * params.polarity;
  const grad0 = potentialGradient(state.q, params.coupling, params.trigFrequency, primes);

  // Half-kick momentum
  const pHalf = state.p.map((pi, i) => pi - 0.5 * h * grad0[i]);
  // Full-drift position
  const qNext = state.q.map((qi, i) => qi + h * pHalf[i]);
  // Re-evaluate force
  const grad1 = potentialGradient(qNext, params.coupling, params.trigFrequency, primes);
  // Second half-kick momentum
  const pNext = pHalf.map((pi, i) => pi - 0.5 * h * grad1[i]);

  const acc0 = grad0.map((g) => -g);
  const acc1 = grad1.map((g) => -g);
  const jerk = acc1.map((a, i) => (a - acc0[i]) / Math.max(1e-5, Math.abs(h)));

  const energy = computeHamiltonianEnergy(qNext, pNext, params.coupling, params.trigFrequency, primes);
  const frenet = computeFrenetSerret(qNext, pNext, acc1, jerk);

  return {
    step: state.step + params.polarity,
    q: qNext,
    p: pNext,
    energy,
    initialEnergy: state.initialEnergy,
    energyDrift: Math.abs(energy - state.initialEnergy),
    curvature: frenet.curvature,
    torsion: frenet.torsion,
    dqdt: frenet.speed,
  };
}

// ============================================================================
// 3. NEXUS 4-Lane Cuboctahedral Trace Kernel (AE.SL6.DUALTRACE.4P)
// ============================================================================

export function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeFourLaneTraces(
  state: HamiltonianState,
  params: GaiaParameters,
  primes: number[]
): LaneTrace[] {
  const defs: Array<{ laneId: 0 | 1 | 2 | 3; name: string; role: 'AUTOMATION' | 'SHADOW'; polarity: 1 | -1 }> = [
    { laneId: 0, name: 'Lane 0 · Automation (+)', role: 'AUTOMATION', polarity: 1 },
    { laneId: 1, name: 'Lane 1 · Automation (-)', role: 'AUTOMATION', polarity: -1 },
    { laneId: 2, name: 'Lane 2 · Shadow (+)', role: 'SHADOW', polarity: 1 },
    { laneId: 3, name: 'Lane 3 · Shadow (-)', role: 'SHADOW', polarity: -1 },
  ];

  return defs.map((def) => {
    const pPrime = primes[def.laneId % primes.length] ?? 1009;
    const phaseShift = ((state.q[def.laneId] * pPrime) % (2 * Math.PI)) * def.polarity;
    const energyContribution = 0.5 * state.p[def.laneId] * state.p[def.laneId] + 0.5 * state.q[def.laneId] * state.q[def.laneId];
    const ticketSeed = `AE.SL6:${def.laneId}:${def.polarity}:${state.step}:${pPrime}`;
    const branchDigest = fnv1aHex(`${ticketSeed}:${energyContribution.toFixed(6)}`);
    return {
      ...def,
      phaseShift,
      ticketId: `TK-${def.laneId}${def.polarity > 0 ? 'F' : 'R'}-${Math.abs(state.step).toString().padStart(4, '0')}`,
      energyContribution,
      branchDigest,
    };
  });
}

// ============================================================================
// 4. Cryptographic Verification (Real SHA-256, Double-SHA-256) & Reversible ARX-256
// ============================================================================

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Bytes(data: Uint8Array): Promise<Uint8Array> {
  const buffer = new ArrayBuffer(data.byteLength);
  new Uint8Array(buffer).set(data);
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return new Uint8Array(digest);
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  return bytesToHex(await sha256Bytes(bytes));
}

export async function doubleSha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const first = await sha256Bytes(bytes);
  const second = await sha256Bytes(first);
  return bytesToHex(second);
}

function rotl32(x: number, r: number): number {
  return ((x << r) | (x >>> (32 - r))) >>> 0;
}

function rotr32(x: number, r: number): number {
  return ((x >>> r) | (x << (32 - r))) >>> 0;
}

/**
 * Custom ARX-256 reversible 8x32-bit state permutation (non-cryptographic reversible state engine).
 * Strictly invertible via arx256Inverse.
 */
export function arx256Forward(state8: Uint32Array, rounds = 8): Uint32Array {
  const s = new Uint32Array(state8);
  const constants = [0x9e3779b9, 0x7f4a7c15, 0xf39cc060, 0x5cedc834];
  for (let r = 0; r < rounds; r++) {
    const rc = constants[r % constants.length] ^ (r * 0x1010101);
    for (let i = 0; i < 4; i++) {
      const a = i * 2;
      const b = a + 1;
      s[a] = (s[a] + s[b] + rc) >>> 0;
      s[b] = rotl32(s[b] ^ s[a], 7);
      s[a] = (s[a] + s[b]) >>> 0;
      s[b] = rotl32(s[b] ^ s[a], 13);
    }
    // Reversible lane rotation
    const first = s[0];
    for (let i = 0; i < 7; i++) s[i] = s[i + 1];
    s[7] = first;
  }
  return s;
}

export function arx256Inverse(state8: Uint32Array, rounds = 8): Uint32Array {
  const s = new Uint32Array(state8);
  const constants = [0x9e3779b9, 0x7f4a7c15, 0xf39cc060, 0x5cedc834];
  for (let r = rounds - 1; r >= 0; r--) {
    // Inverse lane rotation
    const last = s[7];
    for (let i = 7; i > 0; i--) s[i] = s[i - 1];
    s[0] = last;

    const rc = constants[r % constants.length] ^ (r * 0x1010101);
    for (let i = 3; i >= 0; i--) {
      const a = i * 2;
      const b = a + 1;
      s[b] = rotr32(s[b], 13) ^ s[a];
      s[a] = (s[a] - s[b]) >>> 0;
      s[b] = rotr32(s[b], 7) ^ s[a];
      s[a] = (s[a] - s[b] - rc) >>> 0;
    }
  }
  return s;
}

// ============================================================================
// 5. OMNI Variable-Length Lexicon Codec (ULEB128 + LITERAL_FRAME)
// ============================================================================

export const CANONICAL_LEXICON: Record<string, number> = {
  connect: 0x0101,
  the: 0x0102,
  virtual: 0x0103,
  mount: 0x0104,
  to: 0x0105,
  datasource: 0x0106,
  gaia: 0x0107,
  nexus: 0x0108,
  omni: 0x0109,
  hamiltonian: 0x010a,
  coprime: 0x010b,
  fractal: 0x010c,
  raveneye: 0x010d,
  ledger: 0x010e,
  symplectic: 0x010f,
  matrix: 0x0110,
};

const REVERSE_LEXICON: Record<number, string> = Object.fromEntries(
  Object.entries(CANONICAL_LEXICON).map(([word, id]) => [id, word])
);

const TAG_LEXICON = 0x01;
const TAG_LITERAL = 0x02;

export function encodeULEB128(value: number): number[] {
  let v = value >>> 0;
  const out: number[] = [];
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v !== 0) byte |= 0x80;
    out.push(byte);
  } while (v !== 0);
  return out;
}

export function decodeULEB128(bytes: Uint8Array, offset: number): { value: number; nextOffset: number } {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < bytes.length) {
    const byte = bytes[pos++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) break;
    shift += 7;
  }
  return { value: result >>> 0, nextOffset: pos };
}

export async function runLexiconCodec(inputText: string): Promise<LexiconCodecResult> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const rawBytesArr = encoder.encode(inputText);

  // Split preserving exact whitespace delimiters for lossless byte reconstruction
  const segments = inputText.split(/(\s+)/).filter((s) => s.length > 0);
  const wire: number[] = [0x01]; // LEXICON_REVISION = 1
  const tokenBreakdown: LexiconCodecResult['tokens'] = [];

  for (const seg of segments) {
    const id = CANONICAL_LEXICON[seg];
    if (id !== undefined) {
      // Compact offset (id - 0x0100) uses 1 byte in ULEB128 while logical ID stays 0x0101+
      const compactVal = id - 0x0100;
      const uleb = encodeULEB128(compactVal);
      wire.push(TAG_LEXICON, ...uleb);
      tokenBreakdown.push({
        token: seg,
        kind: 'LEXICON',
        logicalId: `0x${id.toString(16).padStart(4, '0')}`,
        ulebHex: bytesToHex(new Uint8Array([TAG_LEXICON, ...uleb])),
      });
    } else {
      const litBytes = encoder.encode(seg);
      const lenUleb = encodeULEB128(litBytes.length);
      wire.push(TAG_LITERAL, ...lenUleb, ...litBytes);
      tokenBreakdown.push({
        token: seg === ' ' ? '␣' : seg,
        kind: 'LITERAL',
        logicalId: 'LITERAL_FRAME',
        ulebHex: bytesToHex(new Uint8Array([TAG_LITERAL, ...lenUleb, ...litBytes])),
      });
    }
  }

  const wireBytes = new Uint8Array(wire);

  // Decode wireBytes back to exact string
  let offset = 1; // skip revision byte
  const decodedParts: string[] = [];
  while (offset < wireBytes.length) {
    const tag = wireBytes[offset++];
    if (tag === TAG_LEXICON) {
      const { value, nextOffset } = decodeULEB128(wireBytes, offset);
      offset = nextOffset;
      const logicalId = value + 0x0100;
      decodedParts.push(REVERSE_LEXICON[logicalId] ?? '');
    } else if (tag === TAG_LITERAL) {
      const { value: byteLen, nextOffset } = decodeULEB128(wireBytes, offset);
      offset = nextOffset;
      const slice = wireBytes.subarray(offset, offset + byteLen);
      offset += byteLen;
      decodedParts.push(decoder.decode(slice));
    } else {
      break;
    }
  }

  const decodedText = decodedParts.join('');
  const [sourceSha256, encodedSha256, doubleSha256] = await Promise.all([
    sha256Hex(rawBytesArr),
    sha256Hex(wireBytes),
    doubleSha256Hex(rawBytesArr),
  ]);

  return {
    inputText,
    rawBytes: rawBytesArr.byteLength,
    encodedBytes: wireBytes.byteLength,
    compressionRatio: wireBytes.byteLength > 0 ? rawBytesArr.byteLength / wireBytes.byteLength : 1,
    wireHex: bytesToHex(wireBytes),
    tokens: tokenBreakdown,
    decodedText,
    roundTripExact: decodedText === inputText,
    sourceSha256,
    encodedSha256,
    doubleSha256,
  };
}

// ============================================================================
// 6. Full Mathematical & Cryptographic Verification Suite
// ============================================================================

export async function runInvariantVerificationSuite(params: GaiaParameters): Promise<InvariantReport> {
  // 1. NIST SHA-256 Known-Answer Test for "abc"
  const expectedAbc = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const actualAbc = await sha256Hex('abc');
  const sha256KatPass = actualAbc === expectedAbc;

  // 2. Double-SHA-256 verification for "abc"
  // SHA256(bytes(ba7816bf...)) = 4f8b42c22dd3729b519ba6f68d2da7cc5b2d606d05daed5ad5128cc03e6c6358
  const expectedDoubleAbc = '4f8b42c22dd3729b519ba6f68d2da7cc5b2d606d05daed5ad5128cc03e6c6358';
  const actualDoubleAbc = await doubleSha256Hex('abc');
  const doubleSha256Pass = actualDoubleAbc === expectedDoubleAbc;

  // 3. ReversibleARX Forward + Exact Backward Interlaced Reversibility Test
  const arxRun = runReversibleArxRoundTrip();
  const arxRecoveredMatch = arxRun.verified;

  // 4. Symplectic Time-Reversal Test: 60 steps forward (+dt), then 60 steps reverse (-dt)
  const mat = buildCoprimePrimeMatrix(params.primeSeed, params.matrixSize);
  const init = createInitialHamiltonianState(params, mat.primes);
  let cur = init;
  const fwdParams: GaiaParameters = { ...params, polarity: 1 };
  const revParams: GaiaParameters = { ...params, polarity: -1 };
  for (let i = 0; i < 60; i++) cur = stepSymplecticHamiltonian(cur, fwdParams, mat.primes);
  for (let i = 0; i < 60; i++) cur = stepSymplecticHamiltonian(cur, revParams, mat.primes);
  const reversalPosError = Math.hypot(...cur.q.map((v, i) => v - init.q[i]));
  const symplecticReversalPass = reversalPosError < 1e-9 && Math.abs(cur.energy - init.energy) < 1e-9;

  // 5. Coprime Prime Matrix Invariants: all generated primes must pass primality test
  const coprimeInvariantPass = mat.primes.every((p) => isPrime(p)) && mat.coprimeDensity > 0.5;

  // 6. Lexicon Codec Round-Trip Test
  const codec = await runLexiconCodec('connect the virtual mount to datasource');
  const lexiconRoundTripPass = codec.roundTripExact && codec.sourceSha256.length === 64;

  const allPassed =
    sha256KatPass &&
    doubleSha256Pass &&
    arxRecoveredMatch &&
    symplecticReversalPass &&
    coprimeInvariantPass &&
    lexiconRoundTripPass;

  return {
    timestamp: new Date().toISOString(),
    sha256KatPass,
    doubleSha256Pass,
    arx256ReversiblePass: arxRecoveredMatch,
    symplecticReversalDrift: reversalPosError,
    symplecticReversalPass,
    coprimeInvariantPass,
    lexiconRoundTripPass,
    allPassed,
    details: {
      sha256AbcDigest: actualAbc,
      arxSampleForwardHex: arxRun.transformedHex,
      arxSampleRecoveredMatch: arxRecoveredMatch,
      lexiconSampleRatio: codec.compressionRatio,
    },
  };
}

// ============================================================================
// 7. Self-Evolving Bellman Candidate Generator & Evaluator
// ============================================================================

export async function evaluateEvolutionCandidate(
  baseParams: GaiaParameters,
  generation: number,
  mutate: boolean
): Promise<EvolutionCandidate> {
  const operators: AlgebraicOperator[] = ['symplectic-J', 'cyclic-mod', 'dihedral-reflect', 'harmonic-trig'];
  const candidateParams: GaiaParameters = mutate
    ? {
        ...baseParams,
        primeSeed: Math.max(101, Math.min(9973, Math.trunc(baseParams.primeSeed + (Math.random() - 0.45) * 400))),
        dt: Number(Math.max(0.008, Math.min(0.055, baseParams.dt + (Math.random() - 0.52) * 0.012)).toFixed(4)),
        coupling: Number(Math.max(0.1, Math.min(1.2, baseParams.coupling + (Math.random() - 0.5) * 0.18)).toFixed(3)),
        trigFrequency: Number(Math.max(0.5, Math.min(3.5, baseParams.trigFrequency + (Math.random() - 0.5) * 0.4)).toFixed(3)),
        operator: Math.random() < 0.3 ? operators[Math.floor(Math.random() * operators.length)] : baseParams.operator,
      }
    : { ...baseParams };

  const mat = buildCoprimePrimeMatrix(candidateParams.primeSeed, candidateParams.matrixSize);
  let sim = createInitialHamiltonianState(candidateParams, mat.primes);
  let maxDrift = 0;
  let curvatureSum = 0;
  let curvatureSqSum = 0;
  const steps = 120;

  for (let i = 0; i < steps; i++) {
    sim = stepSymplecticHamiltonian(sim, { ...candidateParams, polarity: 1 }, mat.primes);
    if (sim.energyDrift > maxDrift) maxDrift = sim.energyDrift;
    curvatureSum += sim.curvature;
    curvatureSqSum += sim.curvature * sim.curvature;
  }

  const meanCurv = curvatureSum / steps;
  const curvatureVariance = Math.max(0, curvatureSqSum / steps - meanCurv * meanCurv);

  // Bellman-inspired objective: reward low dissipation (|ΔH|), high coprime density, and rich non-degenerate curvature
  const stabilityScore = Math.max(0, 1 - maxDrift * 12) * 55;
  const primeScore = mat.coprimeDensity * 25;
  const richnessScore = Math.min(20, Math.log1p(curvatureVariance) * 10);
  const fitness = Number(Math.min(100, stabilityScore + primeScore + richnessScore).toFixed(2));

  const payload = JSON.stringify({ generation, candidateParams, fitness, maxDrift });
  const receiptSha256 = await sha256Hex(payload);

  const rationale = mutate
    ? `Adjusted Δt=${candidateParams.dt}, coupling=${candidateParams.coupling}, seed=${candidateParams.primeSeed} (${candidateParams.operator})`
    : 'Baseline canonical parameter evaluation';

  return {
    id: `GEN-${generation.toString().padStart(3, '0')}`,
    generation,
    params: candidateParams,
    fitness,
    energyDrift: maxDrift,
    coprimeDensity: mat.coprimeDensity,
    curvatureVariance,
    status: mutate ? 'CANDIDATE' : 'PROMOTED',
    receiptSha256,
    timestamp: new Date().toLocaleTimeString(),
    rationale,
  };
}
