/**
 * AE.AXS.CARRYTRACE — reversible SHA-256 compression-round state transform.
 *
 * This inverts ONE SHA-256 working-state round when its W[t] and K[t]
 * are known. It does not invert SHA-256/SHA-256d from a digest, and it
 * does not change Bitcoin consensus hashing.
 */
export const U32 = 0xffff_ffff;
const u32 = (x: number): number => x >>> 0;
const add32 = (...xs: number[]): number => xs.reduce((a, b) => (a + b) >>> 0, 0) >>> 0;
const rotr = (x: number, n: number): number => (u32(x) >>> n) | (u32(x) << (32 - n));

export type Sha256WorkingState = Readonly<{
  a: number; b: number; c: number; d: number;
  e: number; f: number; g: number; h: number;
}>;

export type Sha256RoundInput = Readonly<{ state: Sha256WorkingState; word: number; constant: number }>;

function validate(input: Sha256RoundInput): void {
  for (const [name, value] of Object.entries({ ...input.state, word: input.word, constant: input.constant })) {
    if (!Number.isInteger(value) || value < 0 || value > U32) {
      throw new RangeError(`${name} must be uint32`);
    }
  }
}

const bigSigma0 = (x: number) => rotr(x, 2) ^ rotr(x, 13) ^ rotr(x, 22);
const bigSigma1 = (x: number) => rotr(x, 6) ^ rotr(x, 11) ^ rotr(x, 25);
const choose = (e: number, f: number, g: number) => (e & f) ^ (~e & g);
const majority = (a: number, b: number, c: number) => (a & b) ^ (a & c) ^ (b & c);

export function sha256RoundForward(input: Sha256RoundInput): Sha256WorkingState {
  validate(input);
  const s = input.state;
  const t1 = add32(s.h, bigSigma1(s.e), choose(s.e, s.f, s.g), input.constant, input.word);
  const t2 = add32(bigSigma0(s.a), majority(s.a, s.b, s.c));
  return {
    a: add32(t1, t2), b: s.a, c: s.b, d: s.c,
    e: add32(s.d, t1), f: s.e, g: s.f, h: s.g,
  };
}

/**
 * Exact inverse of the SHA-256 round state permutation for known W[t], K[t].
 * Reconstruct T1 from a' and the recoverable old a,b,c, then recover h,d.
 */
export function sha256RoundInverse(input: Sha256RoundInput): Sha256WorkingState {
  validate(input);
  const n = input.state;
  const oldA = n.b, oldB = n.c, oldC = n.d;
  const oldE = n.f, oldF = n.g, oldG = n.h;
  const t2 = add32(bigSigma0(oldA), majority(oldA, oldB, oldC));
  const t1 = add32(n.a, -t2);
  const oldH = add32(
    t1,
    -bigSigma1(oldE),
    -choose(oldE, oldF, oldG),
    -input.constant,
    -input.word,
  );
  const oldD = add32(n.e, -t1);
  return { a: oldA, b: oldB, c: oldC, d: oldD, e: oldE, f: oldF, g: oldG, h: oldH };
}

export function sameSha256State(a: Sha256WorkingState, b: Sha256WorkingState): boolean {
  return (['a','b','c','d','e','f','g','h'] as const).every(k => u32(a[k]) === u32(b[k]));
}
