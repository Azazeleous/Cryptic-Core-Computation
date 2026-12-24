/**
 * AE.AXS.CARRYTRACE — 32-bit affine-XOR inverse admission.
 *
 * This is an auxiliary reversible transform. It MUST NOT be inserted into
 * Bitcoin header serialization, nonce generation, SHA-256d, or target checks.
 */
export const UINT32_MODULUS = 0x1_0000_0000n;
export const CARRYTRACE_INVERSE_ORDER = [
  'xor-mask',
  'subtract-offset-mod-2^32',
  'multiply-modular-inverse',
] as const;

export type CarrytraceParams = Readonly<{ a: number; b: number; k: number }>;
export type CarrytraceGate = 'B' | 'P' | 'D' | 'V';

export interface CarrytraceAdmission {
  schema: 'AE.AXS.CARRYTRACE.ADMISSION.v1';
  admitted: boolean;
  decision: 'ADMIT' | 'DENY';
  gates: Record<CarrytraceGate, boolean>;
  parameters: CarrytraceParams;
  inverseOrder: readonly string[];
  sampleCount: number;
  verification: { passed: number; failed: number };
  reason: string[];
}

function asUint32(value: number, label: string): bigint {
  if (!Number.isSafeInteger(value) || value < 0 || value > 0xffff_ffff) {
    throw new RangeError(`${label} must be an unsigned 32-bit integer`);
  }
  return BigInt(value);
}

function mod(value: bigint, modulus = UINT32_MODULUS): bigint {
  return ((value % modulus) + modulus) % modulus;
}

function gcdExtended(a: bigint, b: bigint): [bigint, bigint, bigint] {
  if (b === 0n) return [a, 1n, 0n];
  const [g, x1, y1] = gcdExtended(b, a % b);
  return [g, y1, x1 - (a / b) * y1];
}

export function modularInverse32(a: number): number {
  const aa = asUint32(a, 'a');
  const [g, x] = gcdExtended(aa, UINT32_MODULUS);
  if (g !== 1n) throw new RangeError('a must be odd for an inverse modulo 2^32');
  return Number(mod(x));
}

/** F(x) = ((a*x + b) mod 2^32) XOR k. */
export function applyAffineXor32(x: number, params: CarrytraceParams): number {
  const xx = asUint32(x, 'x');
  const a = asUint32(params.a, 'a');
  const b = asUint32(params.b, 'b');
  const k = asUint32(params.k, 'k');
  return Number(mod(a * xx + b) ^ k);
}

/** Exact inverse of F, when a is odd. */
export function invertAffineXor32(y: number, params: CarrytraceParams): number {
  const yy = asUint32(y, 'y');
  const k = asUint32(params.k, 'k');
  const b = asUint32(params.b, 'b');
  const invA = BigInt(modularInverse32(params.a));
  const unmasked = yy ^ k;
  const shifted = mod(unmasked - b);
  return Number(mod(shifted * invA));
}

function sameParams(left: CarrytraceParams, right: CarrytraceParams): boolean {
  return left.a === right.a && left.b === right.b && left.k === right.k;
}

function sameOrder(order: readonly string[]): boolean {
  return order.length === CARRYTRACE_INVERSE_ORDER.length &&
    order.every((step, index) => step === CARRYTRACE_INVERSE_ORDER[index]);
}

/**
 * ADMIT(F^-1) = B AND P AND D AND V.
 * B: odd multiplier establishes bijectivity modulo 2^32.
 * P: inverse parameters exactly preserve the forward parameters.
 * D: inverse operation order is preserved.
 * V: all supplied samples round-trip independently.
 */
export function admitAffineXorInverse(input: {
  forward: CarrytraceParams;
  inverse: CarrytraceParams;
  inverseOrder: readonly string[];
  samples: readonly number[];
}): CarrytraceAdmission {
  const reasons: string[] = [];
  let b = false;
  let p = false;
  let d = false;
  let v = false;
  let passed = 0;
  let failed = 0;

  try {
    const a = asUint32(input.forward.a, 'forward.a');
    asUint32(input.forward.b, 'forward.b');
    asUint32(input.forward.k, 'forward.k');
    b = (a & 1n) === 1n;
    if (!b) reasons.push('B: multiplier is even; inverse modulo 2^32 does not exist.');
  } catch (error) {
    reasons.push(`B: ${error instanceof Error ? error.message : String(error)}`);
  }

  p = sameParams(input.forward, input.inverse);
  if (!p) reasons.push('P: inverse parameters do not exactly preserve forward parameters.');

  d = sameOrder(input.inverseOrder);
  if (!d) reasons.push('D: inverse operation order differs from the canonical order.');

  if (b && p && d && input.samples.length > 0) {
    try {
      for (const sample of input.samples) {
        const x = asUint32(sample, 'sample');
        const recovered = invertAffineXor32(applyAffineXor32(Number(x), input.forward), input.inverse);
        if (recovered === Number(x)) passed++;
        else failed++;
      }
      v = failed === 0 && passed === input.samples.length;
    } catch (error) {
      failed++;
      reasons.push(`V: ${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    failed = input.samples.length;
    reasons.push('V: verification requires B, P, D, and at least one sample.');
  }

  if (!v && !reasons.some(reason => reason.startsWith('V:'))) {
    reasons.push('V: one or more round-trip samples failed.');
  }

  const admitted = b && p && d && v;
  return {
    schema: 'AE.AXS.CARRYTRACE.ADMISSION.v1',
    admitted,
    decision: admitted ? 'ADMIT' : 'DENY',
    gates: { B: b, P: p, D: d, V: v },
    parameters: { ...input.forward },
    inverseOrder: [...input.inverseOrder],
    sampleCount: input.samples.length,
    verification: { passed, failed },
    reason: reasons,
  };
}

/** Canonical CARRYTRACE parameters required for the Bitcoin header admission pass. */
export const BITCOIN_CARRYTRACE_PARAMS: CarrytraceParams = Object.freeze({
  a: 104729,
  b: 0xa5a5a5a5,
  k: 0x6a09e667,
});

export const BITCOIN_CARRYTRACE_KNOWN_ANSWER_SAMPLES: readonly number[] = Object.freeze([
  0,
  1,
  104729,
  0x7fffffff,
  0xffffffff,
]);

export interface BitcoinHeaderCarrytraceAdmission {
  schema: 'CRYPTIC.BITCOIN_HEADER_CARRYTRACE_ADMISSION.v1';
  admitted: boolean;
  decision: 'ADMIT' | 'DENY';
  gates: Record<CarrytraceGate, boolean>;
  parameters: CarrytraceParams;
  wordCount: 20;
  nonceWordIndex: 19;
  processedWordIndices: number[];
  knownAnswerSampleCount: 5;
  verification: {
    passedWords: number;
    failedWords: number;
    passedKnownAnswerSamples: number;
    failedKnownAnswerSamples: number;
    headerBytesMatch: boolean;
  };
  originalHeaderHex: string;
  reconstructedHeaderHex: string;
  reasons: string[];
}

/**
 * Apply the four-gate inverse credence to a canonical 80-byte Bitcoin header.
 *
 * The header is split into 20 sequential 32-bit words. Words are read and
 * written big-endian solely to preserve their exact four-byte wire sequence;
 * word 19 is the original four-byte little-endian Bitcoin nonce field.
 *
 * CARRYTRACE is an audit transform after SHA-256d/target verification. It
 * never changes Bitcoin header bytes, nonce search order, PoW preimage, or
 * consensus target. Every transformed word is immediately inverted and
 * compared with the retained source word before admission.
 */
export function admitBitcoinHeaderCarrytrace(headerHex: string): BitcoinHeaderCarrytraceAdmission {
  const normalized = typeof headerHex === 'string'
    ? headerHex.trim().toLowerCase().replace(/^0x/, '')
    : '';

  const deny = (reason: string): BitcoinHeaderCarrytraceAdmission => ({
    schema: 'CRYPTIC.BITCOIN_HEADER_CARRYTRACE_ADMISSION.v1',
    admitted: false,
    decision: 'DENY',
    gates: { B: false, P: false, D: false, V: false },
    parameters: { ...BITCOIN_CARRYTRACE_PARAMS },
    wordCount: 20,
    nonceWordIndex: 19,
    processedWordIndices: [],
    knownAnswerSampleCount: 5,
    verification: {
      passedWords: 0,
      failedWords: 20,
      passedKnownAnswerSamples: 0,
      failedKnownAnswerSamples: 5,
      headerBytesMatch: false,
    },
    originalHeaderHex: normalized,
    reconstructedHeaderHex: '',
    reasons: [reason],
  });

  if (!/^[0-9a-f]{160}$/.test(normalized)) {
    return deny('HEADER: expected exactly 80 bytes / 160 hexadecimal characters.');
  }

  const original = new Uint8Array(80);
  for (let i = 0; i < 80; i++) {
    original[i] = Number.parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }

  const originalView = new DataView(original.buffer, original.byteOffset, original.byteLength);
  const reconstructed = new Uint8Array(80);
  const reconstructedView = new DataView(
    reconstructed.buffer,
    reconstructed.byteOffset,
    reconstructed.byteLength,
  );
  const words: number[] = [];
  let passedWords = 0;
  let failedWords = 0;

  for (let index = 0; index < 20; index++) {
    const offset = index * 4;
    const sourceWord = originalView.getUint32(offset, false);
    words.push(sourceWord);
    try {
      const transformedWord = applyAffineXor32(sourceWord, BITCOIN_CARRYTRACE_PARAMS);
      const recoveredWord = invertAffineXor32(transformedWord, BITCOIN_CARRYTRACE_PARAMS);
      reconstructedView.setUint32(offset, recoveredWord, false);
      if (recoveredWord === sourceWord) passedWords++;
      else failedWords++;
    } catch {
      failedWords++;
    }
  }

  let passedKnownAnswerSamples = 0;
  for (const sample of BITCOIN_CARRYTRACE_KNOWN_ANSWER_SAMPLES) {
    try {
      const encoded = applyAffineXor32(sample, BITCOIN_CARRYTRACE_PARAMS);
      if (invertAffineXor32(encoded, BITCOIN_CARRYTRACE_PARAMS) === sample) {
        passedKnownAnswerSamples++;
      }
    } catch {
      // A failed known-answer vector remains a failed V predicate.
    }
  }

  const gate = admitAffineXorInverse({
    forward: BITCOIN_CARRYTRACE_PARAMS,
    inverse: BITCOIN_CARRYTRACE_PARAMS,
    inverseOrder: CARRYTRACE_INVERSE_ORDER,
    samples: [...BITCOIN_CARRYTRACE_KNOWN_ANSWER_SAMPLES, ...words],
  });

  const reconstructedHeaderHex = Array.from(reconstructed, byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  const headerBytesMatch = reconstructedHeaderHex === normalized && failedWords === 0;
  const gates: Record<CarrytraceGate, boolean> = {
    B: gate.gates.B,
    P: gate.gates.P,
    D: gate.gates.D,
    V: gate.gates.V && headerBytesMatch && passedWords === 20 &&
      passedKnownAnswerSamples === BITCOIN_CARRYTRACE_KNOWN_ANSWER_SAMPLES.length,
  };
  const admitted = gates.B && gates.P && gates.D && gates.V;
  const reasons = [...gate.reason];
  if (!headerBytesMatch) reasons.push('V: reconstructed 80-byte header differs from the retained source bytes.');

  return {
    schema: 'CRYPTIC.BITCOIN_HEADER_CARRYTRACE_ADMISSION.v1',
    admitted,
    decision: admitted ? 'ADMIT' : 'DENY',
    gates,
    parameters: { ...BITCOIN_CARRYTRACE_PARAMS },
    wordCount: 20,
    nonceWordIndex: 19,
    processedWordIndices: Array.from({ length: 20 }, (_, index) => index),
    knownAnswerSampleCount: 5,
    verification: {
      passedWords,
      failedWords,
      passedKnownAnswerSamples,
      failedKnownAnswerSamples: BITCOIN_CARRYTRACE_KNOWN_ANSWER_SAMPLES.length - passedKnownAnswerSamples,
      headerBytesMatch,
    },
    originalHeaderHex: normalized,
    reconstructedHeaderHex,
    reasons,
  };
}

