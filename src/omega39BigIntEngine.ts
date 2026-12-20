/**
 * OMEGA_39 (10^39) Exact Arbitrary-Precision BigInt State Transition Engine
 * (∑_k), Staged Byte Registers (4B–4096B), and Canonical SHA-256d Nonce Evaluations.
 */

import {
  bytesToHex,
  concatBytes,
  leadingZeroBitsBE,
  sha256Bytes,
  sha256dBytes,
} from './btcNonceResolver.ts';

export const OMEGA_39 = 10n ** 39n; // 1,000,000,000,000,000,000,000,000,000,000,000,000,000 (39 zeros)
export const OMEGA_39_MAX = OMEGA_39 - 1n;
export const TARGET_BIGINT_39 = 999999999999999999999999999999868807680n;
export const OMEGA39_N_MOD = 97152n;
export const OMEGA39_M_TOTIENT = 28160n;
export const OMEGA39_STRIDE = 799n;

export const STAGED_REGISTER_SIZES = [
  4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096,
] as const;

export type StagedRegisterSize = (typeof STAGED_REGISTER_SIZES)[number];

export interface StagedByteRegister {
  sizeBytes: StagedRegisterSize;
  bitWidth: number;
  bytes: Uint8Array;
  hexPreview: string;
  sha256Hex: string;
  exactBigIntBE: bigint;
  omega39Projection: bigint;
  omega39ProjectionStr: string;
  fnv1a32Hex: string;
  roundTripStateMatch: boolean;
}

export interface Omega39StepRecord {
  k: number;
  registerSizeBytes: StagedRegisterSize;
  prevState: bigint;
  prevStateStr: string;
  deltaK: bigint;
  deltaKStr: string;
  nextState: bigint;
  nextStateStr: string;
  powModOmega39: bigint;
  sha256dHex: string;
  digestBigInt: bigint;
  digestModOmega39: bigint;
  leadingZeroBits: number;
  nonce: number;
  inverseVerified: boolean;
  registerSnapshot: StagedByteRegister;
}

export interface SumKTransitionResult {
  initialState: bigint;
  initialStateStr: string;
  finalState: bigint;
  finalStateStr: string;
  unreducedSumDelta: bigint;
  modularSumDelta: bigint;
  modularSumDeltaStr: string;
  invariantVerified: boolean;
  allStepsInverseVerified: boolean;
  kStart: number;
  kEnd: number;
  basePrime: bigint;
  registerSizeBytes: StagedRegisterSize;
  steps: Omega39StepRecord[];
  elapsedMs: number;
}

export interface Sha256dNonceEvaluation {
  nonce: number;
  k: number;
  registerSizeBytes: StagedRegisterSize;
  preimageLengthBytes: number;
  stage1Sha256Hex: string;
  sha256dHex: string;
  digestBigInt: bigint;
  digestModOmega39: bigint;
  digestModOmega39Str: string;
  leadingZeroBits: number;
  difficultyBits: number;
  meetsDifficulty: boolean;
  register: StagedByteRegister;
}

export interface Sha256dNonceSearchResult {
  found: boolean;
  attempts: number;
  startNonce: number;
  difficultyBits: number;
  registerSizeBytes: StagedRegisterSize;
  elapsedMs: number;
  winningEvaluation: Sha256dNonceEvaluation;
  ladderSnapshots: Sha256dNonceEvaluation[];
}

export function normalizeOmega39(val: bigint): bigint {
  const m = val % OMEGA_39;
  return m < 0n ? m + OMEGA_39 : m;
}

export function formatOmega39Decimal(val: bigint): string {
  return normalizeOmega39(val).toString(10).padStart(39, '0');
}

export function parseBigIntStrict(raw: string, fallback: bigint = TARGET_BIGINT_39): bigint {
  const cleaned = String(raw || '').trim().replace(/[_\s,]/g, '');
  if (!cleaned) return normalizeOmega39(fallback);
  if (/^0x[0-9a-fA-F]+$/.test(cleaned)) {
    return normalizeOmega39(BigInt(cleaned));
  }
  if (/^-?\d+$/.test(cleaned)) {
    return normalizeOmega39(BigInt(cleaned));
  }
  throw new Error(`Invalid BigInt literal: "${raw}"`);
}

export function modPowBigInt(base: bigint, exp: bigint, mod: bigint): bigint {
  if (mod <= 0n) throw new RangeError('Modulus must be positive');
  if (mod === 1n) return 0n;
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if ((e & 1n) === 1n) {
      result = (result * b) % mod;
    }
    e >>= 1n;
    if (e > 0n) {
      b = (b * b) % mod;
    }
  }
  return result;
}

export function bigIntToBytesBE(val: bigint, byteLen: number): Uint8Array {
  const out = new Uint8Array(byteLen);
  let v = val < 0n ? -val : val;
  for (let i = byteLen - 1; i >= 0; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

export function bytesToBigIntBE(bytes: Uint8Array): bigint {
  let acc = 0n;
  for (let i = 0; i < bytes.length; i++) {
    acc = (acc << 8n) | BigInt(bytes[i]);
  }
  return acc;
}

function fnv1a32BytesHex(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return `0x${(h >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

function uint32ToBE(n: number): Uint8Array {
  const out = new Uint8Array(4);
  const v = n >>> 0;
  out[0] = (v >>> 24) & 0xff;
  out[1] = (v >>> 16) & 0xff;
  out[2] = (v >>> 8) & 0xff;
  out[3] = v & 0xff;
  return out;
}

export function normalizeRegisterSize(sizeBytes: number): StagedRegisterSize {
  for (const s of STAGED_REGISTER_SIZES) {
    if (s === sizeBytes) return s;
  }
  return 64;
}

/**
 * Builds an exact staged byte register of width 4B..4096B from an Omega-39 BigInt state.
 * - For widths >= 32B, bytes [0..16] hold the exact 17-byte big-endian 39-digit state
 *   for bit-exact round-trip recovery, followed by deterministic SHA-256 expansion up to 4096B.
 * - For compact widths (4B, 8B, 16B), encodes the exact low-order big-endian byte window of the state.
 */
export function buildStagedByteRegister(
  stateBigInt: bigint,
  sizeBytes: StagedRegisterSize,
  k = 0,
  nonce = 0
): StagedByteRegister {
  const normState = normalizeOmega39(stateBigInt);
  const reg = new Uint8Array(sizeBytes);

  if (sizeBytes <= 16) {
    const lowBytes = bigIntToBytesBE(normState, sizeBytes);
    reg.set(lowBytes, 0);
  } else {
    // 17 bytes holds up to 2^136 - 1 > 10^39 - 1 losslessly
    const exact17 = bigIntToBytesBE(normState, 17);
    reg.set(exact17, 0);
    reg.set(uint32ToBE(k), 17);
    reg.set(uint32ToBE(nonce), 21);
    reg.set(uint32ToBE(sizeBytes), 25);

    let offset = 29;
    let blockIdx = 0;
    const seedPrefix = reg.subarray(0, 29);
    while (offset < sizeBytes) {
      const chunk = sha256Bytes(concatBytes(seedPrefix, uint32ToBE(blockIdx++)));
      const copyLen = Math.min(chunk.length, sizeBytes - offset);
      reg.set(chunk.subarray(0, copyLen), offset);
      offset += copyLen;
    }
  }

  const exactBigIntBE = bytesToBigIntBE(reg);
  const omega39Projection =
    sizeBytes >= 32
      ? bytesToBigIntBE(reg.subarray(0, 17)) % OMEGA_39
      : exactBigIntBE % OMEGA_39;
  const roundTripStateMatch =
    sizeBytes >= 32
      ? bytesToBigIntBE(reg.subarray(0, 17)) === normState
      : exactBigIntBE === (normState & ((1n << BigInt(sizeBytes * 8)) - 1n));

  const fullHex = bytesToHex(reg);
  const hexPreview =
    sizeBytes <= 32
      ? fullHex
      : `${fullHex.slice(0, 32)}…${fullHex.slice(-16)}`;

  return {
    sizeBytes,
    bitWidth: sizeBytes * 8,
    bytes: reg,
    hexPreview,
    sha256Hex: bytesToHex(sha256Bytes(reg)),
    exactBigIntBE,
    omega39Projection,
    omega39ProjectionStr: formatOmega39Decimal(omega39Projection),
    fnv1a32Hex: fnv1a32BytesHex(reg),
    roundTripStateMatch,
  };
}

const OMEGA39_TAG_BYTES = new TextEncoder().encode('GAIA_OMEGA39_V1|');

export function evaluateSha256dNonce(params: {
  stateBigInt: bigint;
  k: number;
  registerSizeBytes: StagedRegisterSize;
  nonce: number;
  difficultyBits?: number;
}): Sha256dNonceEvaluation {
  const normState = normalizeOmega39(params.stateBigInt);
  const sizeBytes = normalizeRegisterSize(params.registerSizeBytes);
  const diffBits = Math.max(1, Math.min(24, Math.floor(params.difficultyBits ?? 8)));
  const register = buildStagedByteRegister(normState, sizeBytes, params.k, params.nonce);

  const preimage = concatBytes(
    OMEGA39_TAG_BYTES,
    register.bytes,
    uint32ToBE(params.k),
    uint32ToBE(params.nonce)
  );
  const stage1 = sha256Bytes(preimage);
  const stage2 = sha256Bytes(stage1);
  const digestBigInt = bytesToBigIntBE(stage2);
  const digestModOmega39 = normalizeOmega39(digestBigInt);
  const leadingZeroBits = leadingZeroBitsBE(stage2);

  return {
    nonce: params.nonce >>> 0,
    k: params.k,
    registerSizeBytes: sizeBytes,
    preimageLengthBytes: preimage.length,
    stage1Sha256Hex: bytesToHex(stage1),
    sha256dHex: bytesToHex(stage2),
    digestBigInt,
    digestModOmega39,
    digestModOmega39Str: formatOmega39Decimal(digestModOmega39),
    leadingZeroBits,
    difficultyBits: diffBits,
    meetsDifficulty: leadingZeroBits >= diffBits,
    register,
  };
}

export function runSumKTransition(params: {
  initialState?: bigint;
  kStart?: number;
  kEnd?: number;
  basePrime?: bigint;
  registerSizeBytes?: StagedRegisterSize;
  nonce?: number;
  difficultyBits?: number;
}): SumKTransitionResult {
  const t0 = performance.now();
  const initialState = normalizeOmega39(params.initialState ?? TARGET_BIGINT_39);
  const kStart = Math.max(1, Math.floor(params.kStart ?? 1));
  const kEnd = Math.max(kStart, Math.min(kStart + 127, Math.floor(params.kEnd ?? kStart + 11)));
  const basePrime = params.basePrime && params.basePrime > 1n ? params.basePrime : 7n;
  const registerSizeBytes = normalizeRegisterSize(params.registerSizeBytes ?? 64);
  const baseNonce = (params.nonce ?? 0) >>> 0;
  const diffBits = Math.max(1, Math.min(24, Math.floor(params.difficultyBits ?? 8)));

  let currentState = initialState;
  let unreducedSumDelta = 0n;
  const steps: Omega39StepRecord[] = [];
  let allStepsInverseVerified = true;

  for (let k = kStart; k <= kEnd; k++) {
    const prevState = currentState;
    const powModOmega39 = modPowBigInt(basePrime, BigInt(k), OMEGA_39);
    const evalRes = evaluateSha256dNonce({
      stateBigInt: prevState,
      k,
      registerSizeBytes,
      nonce: (baseNonce + k) >>> 0,
      difficultyBits: diffBits,
    });

    const coprimeTerm = ((prevState % OMEGA39_N_MOD) * OMEGA39_STRIDE) % OMEGA_39;
    const regTerm = evalRes.register.omega39Projection;
    const deltaK = normalizeOmega39(powModOmega39 + coprimeTerm + regTerm + evalRes.digestModOmega39);
    const nextState = normalizeOmega39(prevState + deltaK);
    const inverseCheck = normalizeOmega39(nextState - deltaK) === prevState;
    if (!inverseCheck) allStepsInverseVerified = false;

    unreducedSumDelta += deltaK;
    currentState = nextState;

    steps.push({
      k,
      registerSizeBytes,
      prevState,
      prevStateStr: formatOmega39Decimal(prevState),
      deltaK,
      deltaKStr: formatOmega39Decimal(deltaK),
      nextState,
      nextStateStr: formatOmega39Decimal(nextState),
      powModOmega39,
      sha256dHex: evalRes.sha256dHex,
      digestBigInt: evalRes.digestBigInt,
      digestModOmega39: evalRes.digestModOmega39,
      leadingZeroBits: evalRes.leadingZeroBits,
      nonce: evalRes.nonce,
      inverseVerified: inverseCheck,
      registerSnapshot: evalRes.register,
    });
  }

  const modularSumDelta = normalizeOmega39(unreducedSumDelta);
  const invariantVerified =
    normalizeOmega39(initialState + modularSumDelta) === currentState && allStepsInverseVerified;

  return {
    initialState,
    initialStateStr: formatOmega39Decimal(initialState),
    finalState: currentState,
    finalStateStr: formatOmega39Decimal(currentState),
    unreducedSumDelta,
    modularSumDelta,
    modularSumDeltaStr: formatOmega39Decimal(modularSumDelta),
    invariantVerified,
    allStepsInverseVerified,
    kStart,
    kEnd,
    basePrime,
    registerSizeBytes,
    steps,
    elapsedMs: Number((performance.now() - t0).toFixed(3)),
  };
}

export function searchSha256dNonceAndLadder(params: {
  stateBigInt: bigint;
  k: number;
  registerSizeBytes: StagedRegisterSize;
  startNonce?: number;
  difficultyBits?: number;
  maxAttempts?: number;
}): Sha256dNonceSearchResult {
  const t0 = performance.now();
  const stateBigInt = normalizeOmega39(params.stateBigInt);
  const sizeBytes = normalizeRegisterSize(params.registerSizeBytes);
  const startNonce = (params.startNonce ?? 0) >>> 0;
  const difficultyBits = Math.max(1, Math.min(18, Math.floor(params.difficultyBits ?? 8)));
  const maxAttempts = Math.max(1, Math.min(16384, Math.floor(params.maxAttempts ?? 4096)));

  let winningEvaluation: Sha256dNonceEvaluation | null = null;
  let bestFallback: Sha256dNonceEvaluation | null = null;
  let attempts = 0;

  for (let i = 0; i < maxAttempts; i++) {
    const nonce = (startNonce + i) >>> 0;
    const ev = evaluateSha256dNonce({
      stateBigInt,
      k: params.k,
      registerSizeBytes: sizeBytes,
      nonce,
      difficultyBits,
    });
    attempts++;
    if (!bestFallback || ev.leadingZeroBits > bestFallback.leadingZeroBits) {
      bestFallback = ev;
    }
    if (ev.meetsDifficulty) {
      winningEvaluation = ev;
      break;
    }
  }

  const finalEval = winningEvaluation || bestFallback!;
  const ladderSnapshots: Sha256dNonceEvaluation[] = STAGED_REGISTER_SIZES.map((sz) =>
    evaluateSha256dNonce({
      stateBigInt,
      k: params.k,
      registerSizeBytes: sz,
      nonce: finalEval.nonce,
      difficultyBits,
    })
  );

  return {
    found: Boolean(winningEvaluation),
    attempts,
    startNonce,
    difficultyBits,
    registerSizeBytes: sizeBytes,
    elapsedMs: Number((performance.now() - t0).toFixed(3)),
    winningEvaluation: finalEval,
    ladderSnapshots,
  };
}

export function initOmega39BigIntEngine() {
  const api = {
    OMEGA_39,
    OMEGA_39_MAX,
    TARGET_BIGINT_39,
    STAGED_REGISTER_SIZES,
    normalizeOmega39,
    formatOmega39Decimal,
    parseBigIntStrict,
    modPowBigInt,
    bigIntToBytesBE,
    bytesToBigIntBE,
    normalizeRegisterSize,
    buildStagedByteRegister,
    evaluateSha256dNonce,
    runSumKTransition,
    searchSha256dNonceAndLadder,
    sha256dHexStr(input: string): string {
      return bytesToHex(sha256dBytes(new TextEncoder().encode(input)));
    },
  };

  (window as unknown as { Omega39Engine?: typeof api }).Omega39Engine = api;
  window.dispatchEvent(new CustomEvent('omega39-engine-ready', { detail: api }));
  return api;
}
