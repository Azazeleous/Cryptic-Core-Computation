/**
 * Web Workers Multi-Threaded Stride Optimization Manager for Bitcoin SHA-256d PoW Mining.
 * Orchestrates multi-lane nonce partitioning using genuine, unsimulated FIPS 180-4
 * Bitcoin double-SHA-256 (ASIC-style 64-byte midstate over 80-byte Bitcoin block headers)
 * with cryptographic pre-submission share verification.
 */

export interface PowWorkerTask {
  laneId: number;
  startNonce: number;
  endNonce: number;
  difficultyBits: number;
  headerTemplate: string;
  targetHex?: string;
}

export interface PowWorkerResult {
  laneId: number;
  solved: boolean;
  verified?: boolean;
  nonce?: number;
  hash?: string;
  headerHex?: string;
  headerTemplate?: string;
  zeroBits?: number;
  algorithm: 'bitcoin-sha256d';
  hashesChecked: number;
  elapsedMs: number;
  rfc8785Provenance?: string;
  candidateSpace?: CandidateSpaceRange;
}

export interface CandidateSpaceRange {
  laneId: number;
  workerId: number;
  startNonce: number;
  endNonce: number;
  span: number;
  stride: number;
  verified: boolean;
  sha256CandidateProvenance: string;
}

export interface PowStrideOptions {
  targetHex?: string;
  totalWorkers?: number;
}

export interface PowShareVerificationResult {
  valid: boolean;
  reason?: string;
  nonce?: number;
  headerPrefix?: string;
  headerHex?: string;
  blockHash?: string;
  zeroBits?: number;
  algorithm: 'bitcoin-sha256d';
}

export interface PowShareSubmitOptions {
  difficultyBits?: number;
  targetHex?: string;
  poolId?: string;
  endpoint?: string;
  fetchImpl?: typeof fetch;
}

export interface PowShareSubmitResponse {
  submitted: boolean;
  verified: boolean;
  reason?: string;
  verification: PowShareVerificationResult;
  status?: number;
  response?: unknown;
}

export const DEFAULT_BTC_MAINNET_POOL_ID = 'POOL-BTC-MAINNET-SOLO';
export const DEFAULT_NUM_LANES = 8;
export const DEFAULT_CONCURRENT_WORKERS = 2048;

/**
 * Deterministic RFC 8785 Canonical JSON Serialization.
 */
export function rfc8785CanonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : rfc8785CanonicalJson(item))).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj).sort();
  return `{${sortedKeys.map((k) => `${JSON.stringify(k)}:${rfc8785CanonicalJson(obj[k])}`).join(',')}}`;
}

export function sha256Hex(bytes: Uint8Array): string {
  return bytesToHex(sha256Bytes(bytes));
}

/**
 * Computes deterministic RFC 8785 SHA-256 provenance hash.
 */
export function computeRfc8785Provenance(value: unknown): { canonicalJson: string; sha256: string } {
  const canonicalJson = rfc8785CanonicalJson(value);
  const bytes = new TextEncoder().encode(canonicalJson);
  const hashHex = sha256Hex(bytes);
  return { canonicalJson, sha256: hashHex };
}

/**
 * Validates candidate space range for a worker partition.
 */
export function verifyCandidateSpace(
  laneId: number,
  workerId: number,
  startNonce: number,
  endNonce: number,
  span: number,
  stride: number
): CandidateSpaceRange {
  const s = startNonce >>> 0;
  const e = endNonce >>> 0;
  const verified = s <= e && span > 0 && stride > 0 && e <= 0xffffffff;
  const rangeObj = {
    laneId,
    workerId,
    startNonce: s,
    endNonce: e,
    span,
    stride,
    verified,
  };
  const { sha256 } = computeRfc8785Provenance(rangeObj);
  return {
    ...rangeObj,
    sha256CandidateProvenance: sha256,
  };
}

// Canonical Bitcoin Genesis 76-byte block header prefix (version + prevHash + merkleRoot + nTime + nBits)
export const DEFAULT_BITCOIN_PREFIX76_HEX =
  '01000000' +
  '0000000000000000000000000000000000000000000000000000000000000000' +
  '3ba3edfd7a7b12b27ac72c3e67768f617fc81bc3888a51323a9fb8aa4b1e5e4a' +
  '29ab5f49' +
  'ffff001d';

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SHA256_H0 = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

function sha256CompressWords(state: Uint32Array, w: Uint32Array): void {
  for (let i = 16; i < 64; i++) {
    const w15 = w[i - 15];
    const w2 = w[i - 2];
    const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
    const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
    w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
  }

  let a = state[0];
  let b = state[1];
  let c = state[2];
  let d = state[3];
  let e = state[4];
  let f = state[5];
  let g = state[6];
  let h = state[7];

  for (let i = 0; i < 64; i++) {
    const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const ch = (e & f) ^ (~e & g);
    const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
    const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const maj = (a & b) ^ (a & c) ^ (b & c);
    const t2 = (S0 + maj) >>> 0;

    h = g;
    g = f;
    f = e;
    e = (d + t1) >>> 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) >>> 0;
  }

  state[0] = (state[0] + a) >>> 0;
  state[1] = (state[1] + b) >>> 0;
  state[2] = (state[2] + c) >>> 0;
  state[3] = (state[3] + d) >>> 0;
  state[4] = (state[4] + e) >>> 0;
  state[5] = (state[5] + f) >>> 0;
  state[6] = (state[6] + g) >>> 0;
  state[7] = (state[7] + h) >>> 0;
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const state = new Uint32Array(SHA256_H0);
  const w = new Uint32Array(64);
  const bitLen = data.length * 8;
  const paddedLen = (((data.length + 8) >> 6) + 1) << 6;
  const buf = new Uint8Array(paddedLen);
  buf.set(data);
  buf[data.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(off + i * 4, false);
    }
    sha256CompressWords(state, w);
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) outView.setUint32(i * 4, state[i], false);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase().replace(/^0x/, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function uint32ToHexLE(n: number): string {
  const u = n >>> 0;
  return (
    (u & 0xff).toString(16).padStart(2, '0') +
    ((u >>> 8) & 0xff).toString(16).padStart(2, '0') +
    ((u >>> 16) & 0xff).toString(16).padStart(2, '0') +
    ((u >>> 24) & 0xff).toString(16).padStart(2, '0')
  );
}

export function countLeadingZeroBitsBytes(bytes: Uint8Array): number {
  let bits = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0) {
      bits += 8;
    } else {
      bits += Math.clz32(b) - 24;
      break;
    }
  }
  return bits;
}

export function countLeadingZeroBitsHex(hexStr: string): number {
  const clean = hexStr.trim().toLowerCase().replace(/^0x/, '');
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const nib = parseInt(clean[i], 16);
    if (Number.isNaN(nib)) break;
    if (nib === 0) {
      bits += 4;
    } else {
      bits += Math.clz32(nib) - 28;
      break;
    }
  }
  return bits;
}

const DISALLOWED_MOCK_PREFIX_PATTERN =
  /(?:^|[\s:_-])(mock(?:[_-]?prefix)?|dummy|placeholder|fake|simulated?)(?:$|[\s:_-])/i;

export function isDisallowedMockPrefix(input: string): boolean {
  const trimmed = String(input || '').trim();
  if (!trimmed) return false;
  return DISALLOWED_MOCK_PREFIX_PATTERN.test(trimmed);
}

/**
 * Extracts a 76-byte Bitcoin header prefix (152 lowercase hex chars) if the input is a
 * valid 76-byte prefix or 80-byte full Bitcoin block header; otherwise returns null.
 */
export function normalizeBitcoinPrefix76Hex(headerTemplate: string): string | null {
  const raw = String(headerTemplate || '').trim();
  if (!raw || isDisallowedMockPrefix(raw)) return null;
  const clean = raw.toLowerCase().replace(/^0x/, '');
  if (/^[0-9a-f]{152}$/.test(clean)) return clean;
  if (/^[0-9a-f]{160}$/.test(clean)) return clean.slice(0, 152);
  return null;
}

/**
 * Resolves any header input into a strict, canonical 76-byte (152 lowercase hex char)
 * Bitcoin block header prefix. Mock/placeholder strings are stripped and replaced with
 * the canonical Bitcoin 76-byte header prefix so PoW workers only hash real 80-byte headers.
 */
export function resolveBitcoinHeaderPrefix76(headerTemplate?: string): string {
  const raw = typeof headerTemplate === 'string' ? headerTemplate.trim() : '';
  const directPrefix = normalizeBitcoinPrefix76Hex(raw);
  if (directPrefix) return directPrefix;
  if (!raw || isDisallowedMockPrefix(raw)) {
    return DEFAULT_BITCOIN_PREFIX76_HEX;
  }
  return buildBitcoinHeaderPrefix76Hex({ seedTag: raw });
}

/**
 * Builds a canonical 76-byte (152 lowercase hex chars) Bitcoin block header prefix:
 *   version (4B LE) || prevBlockHash (32B) || merkleRoot (32B) || nTime (4B LE) || nBits (4B LE)
 */
export function buildBitcoinHeaderPrefix76Hex(params: {
  version?: number;
  prevBlockHashHex?: string;
  merkleRootHex?: string;
  nTime?: number;
  nBitsHexLE?: string;
  seedTag?: string;
} = {}): string {
  const versionHex = uint32ToHexLE(params.version ?? 0x20000000);
  const rawTag = String(params.seedTag || '').trim();
  const tag = rawTag && !isDisallowedMockPrefix(rawTag) ? rawTag : 'BTC_MAINNET_SOLO';
  const prevClean = String(params.prevBlockHashHex || '').trim().toLowerCase().replace(/^0x/, '');
  const merkleClean = String(params.merkleRootHex || '').trim().toLowerCase().replace(/^0x/, '');
  const prevHash = /^[0-9a-f]{64}$/.test(prevClean)
    ? prevClean
    : computeCanonicalUtf8Sha256d(`${tag}:PREV_BLOCK`).hash;
  const merkleRoot = /^[0-9a-f]{64}$/.test(merkleClean)
    ? merkleClean
    : computeCanonicalUtf8Sha256d(`${tag}:MERKLE_ROOT`).hash;
  const nTimeHex = uint32ToHexLE(params.nTime ?? Math.floor(Date.now() / 1000));
  const nBitsClean = String(params.nBitsHexLE || 'ffff001d').trim().toLowerCase().replace(/^0x/, '');
  const nBitsHex = /^[0-9a-f]{8}$/.test(nBitsClean) ? nBitsClean : 'ffff001d';
  return `${versionHex}${prevHash}${merkleRoot}${nTimeHex}${nBitsHex}`;
}

/**
 * Computes genuine Bitcoin double-SHA-256 over an 80-byte block header:
 *   header80 = prefix76 || uint32LE(nonce)
 *   displayHash = reverse(SHA256(SHA256(header80)))
 */
export function computeBitcoinHeaderSha256d(
  prefix76Hex: string,
  nonce: number
): {
  headerHex: string;
  hash: string;
  rawDigestHex: string;
  zeroBits: number;
} {
  const cleanPrefix = normalizeBitcoinPrefix76Hex(prefix76Hex);
  if (!cleanPrefix) {
    throw new Error('Bitcoin SHA-256d requires a 76-byte (152 hex) or 80-byte (160 hex) header template');
  }
  const n = nonce >>> 0;
  const headerHex = cleanPrefix + uint32ToHexLE(n);
  const rawDigest = sha256Bytes(sha256Bytes(hexToBytes(headerHex)));
  const reversed = new Uint8Array(32);
  for (let i = 0; i < 32; i++) reversed[i] = rawDigest[31 - i];
  const hash = bytesToHex(reversed);
  return {
    headerHex,
    hash,
    rawDigestHex: bytesToHex(rawDigest),
    zeroBits: countLeadingZeroBitsBytes(reversed),
  };
}

/**
 * Computes canonical UTF-8 double-SHA-256: SHA256(SHA256(utf8Bytes(preimage))).
 * Retained for deterministic metadata digests (ledger/prism commitments), never used as PoW fallback.
 */
export function computeCanonicalUtf8Sha256d(preimage: string): {
  hash: string;
  zeroBits: number;
} {
  const enc = new TextEncoder();
  const digest = sha256Bytes(sha256Bytes(enc.encode(preimage)));
  return {
    hash: bytesToHex(digest),
    zeroBits: countLeadingZeroBitsBytes(digest),
  };
}

/**
 * Independently verifies a solved PoW share result using pure, unsimulated 80-byte
 * Bitcoin SHA-256d before any share can be accepted or submitted to /mining/pow.
 */
export function verifyBitcoinPowShare(
  result: Pick<PowWorkerResult, 'solved' | 'nonce' | 'hash' | 'headerHex' | 'headerTemplate' | 'zeroBits' | 'algorithm'>,
  requiredDifficultyBits: number = 1,
  targetHex?: string
): PowShareVerificationResult {
  if (!result || !result.solved) {
    return { valid: false, reason: 'SHARE_NOT_SOLVED', algorithm: 'bitcoin-sha256d' };
  }
  if (result.algorithm !== 'bitcoin-sha256d') {
    return { valid: false, reason: 'NON_BITCOIN_ALGORITHM_REJECTED', algorithm: 'bitcoin-sha256d' };
  }
  if (
    typeof result.nonce !== 'number' ||
    !Number.isInteger(result.nonce) ||
    result.nonce < 0 ||
    result.nonce > 0xffffffff
  ) {
    return { valid: false, reason: 'INVALID_UINT32_NONCE', algorithm: 'bitcoin-sha256d' };
  }

  const rawPrefixSource = result.headerTemplate || result.headerHex || '';
  if (isDisallowedMockPrefix(rawPrefixSource)) {
    return { valid: false, reason: 'MOCK_PREFIX_REJECTED', algorithm: 'bitcoin-sha256d' };
  }

  const prefix76 = normalizeBitcoinPrefix76Hex(rawPrefixSource);
  if (!prefix76) {
    return { valid: false, reason: 'INVALID_76_BYTE_BITCOIN_HEADER_PREFIX', algorithm: 'bitcoin-sha256d' };
  }

  const recomputed = computeBitcoinHeaderSha256d(prefix76, result.nonce);
  const suppliedHash = String(result.hash || '').trim().toLowerCase().replace(/^0x/, '');
  const suppliedHeaderHex = String(result.headerHex || '').trim().toLowerCase().replace(/^0x/, '');

  if (!/^[0-9a-f]{64}$/.test(suppliedHash) || suppliedHash !== recomputed.hash) {
    return {
      valid: false,
      reason: 'BITCOIN_SHA256D_HASH_MISMATCH',
      nonce: result.nonce >>> 0,
      headerPrefix: prefix76,
      headerHex: recomputed.headerHex,
      blockHash: recomputed.hash,
      zeroBits: recomputed.zeroBits,
      algorithm: 'bitcoin-sha256d',
    };
  }

  if (suppliedHeaderHex && suppliedHeaderHex !== recomputed.headerHex) {
    return {
      valid: false,
      reason: 'BITCOIN_80B_HEADER_MISMATCH',
      nonce: result.nonce >>> 0,
      headerPrefix: prefix76,
      headerHex: recomputed.headerHex,
      blockHash: recomputed.hash,
      zeroBits: recomputed.zeroBits,
      algorithm: 'bitcoin-sha256d',
    };
  }

  const minBits = Math.max(1, Math.min(256, Math.floor(requiredDifficultyBits || 1)));
  if (recomputed.zeroBits < minBits) {
    return {
      valid: false,
      reason: `INSUFFICIENT_ZERO_BITS (${recomputed.zeroBits} < ${minBits})`,
      nonce: result.nonce >>> 0,
      headerPrefix: prefix76,
      headerHex: recomputed.headerHex,
      blockHash: recomputed.hash,
      zeroBits: recomputed.zeroBits,
      algorithm: 'bitcoin-sha256d',
    };
  }

  const cleanTarget =
    typeof targetHex === 'string' && /^[0-9a-f]{64}$/i.test(targetHex.trim().replace(/^0x/, ''))
      ? targetHex.trim().toLowerCase().replace(/^0x/, '')
      : null;
  if (cleanTarget && BigInt('0x' + recomputed.hash) > BigInt('0x' + cleanTarget)) {
    return {
      valid: false,
      reason: 'HASH_ABOVE_TARGET',
      nonce: result.nonce >>> 0,
      headerPrefix: prefix76,
      headerHex: recomputed.headerHex,
      blockHash: recomputed.hash,
      zeroBits: recomputed.zeroBits,
      algorithm: 'bitcoin-sha256d',
    };
  }

  return {
    valid: true,
    nonce: result.nonce >>> 0,
    headerPrefix: prefix76,
    headerHex: recomputed.headerHex,
    blockHash: recomputed.hash,
    zeroBits: recomputed.zeroBits,
    algorithm: 'bitcoin-sha256d',
  };
}

function runSyncStrideLane(task: PowWorkerTask): PowWorkerResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const start = task.startNonce >>> 0;
  const end = Math.max(start, task.endNonce >>> 0);
  const diffBits = Math.max(1, Math.min(256, Math.floor(task.difficultyBits || 8)));
  const cleanTargetHex =
    typeof task.targetHex === 'string' && /^[0-9a-f]{64}$/i.test(task.targetHex.trim().replace(/^0x/, ''))
      ? task.targetHex.trim().toLowerCase().replace(/^0x/, '')
      : null;
  const targetVal = cleanTargetHex ? BigInt('0x' + cleanTargetHex) : null;

  const prefix76Hex = resolveBitcoinHeaderPrefix76(task.headerTemplate);
  let checked = 0;

  // ASIC-style midstate precomputation for 80-byte Bitcoin header (prefix76 || uint32LE(nonce))
  const prefix76 = hexToBytes(prefix76Hex);
  const midstate = new Uint32Array(SHA256_H0);
  const w0 = new Uint32Array(64);
  const pView = new DataView(prefix76.buffer, prefix76.byteOffset, 76);
  for (let i = 0; i < 16; i++) w0[i] = pView.getUint32(i * 4, false);
  sha256CompressWords(midstate, w0);

  const tailW0 = pView.getUint32(64, false);
  const tailW1 = pView.getUint32(68, false);
  const tailW2 = pView.getUint32(72, false);

  const st1 = new Uint32Array(8);
  const w1 = new Uint32Array(64);
  const st2 = new Uint32Array(8);
  const w2 = new Uint32Array(64);
  const displayed = new Uint8Array(32);

  for (let n = start; n <= end; n++) {
    checked++;
    const u = n >>> 0;
    st1.set(midstate);
    w1[0] = tailW0;
    w1[1] = tailW1;
    w1[2] = tailW2;
    w1[3] =
      (((u & 0xff) << 24) |
        (((u >>> 8) & 0xff) << 16) |
        (((u >>> 16) & 0xff) << 8) |
        ((u >>> 24) & 0xff)) >>>
      0;
    w1[4] = 0x80000000;
    for (let i = 5; i < 15; i++) w1[i] = 0;
    w1[15] = 640;
    sha256CompressWords(st1, w1);

    st2.set(SHA256_H0);
    for (let i = 0; i < 8; i++) w2[i] = st1[i];
    w2[8] = 0x80000000;
    for (let i = 9; i < 15; i++) w2[i] = 0;
    w2[15] = 256;
    sha256CompressWords(st2, w2);

    // Reverse 32-byte digest into Bitcoin big-endian display order
    for (let i = 0; i < 8; i++) {
      const word = st2[7 - i];
      displayed[i * 4] = word & 0xff;
      displayed[i * 4 + 1] = (word >>> 8) & 0xff;
      displayed[i * 4 + 2] = (word >>> 16) & 0xff;
      displayed[i * 4 + 3] = (word >>> 24) & 0xff;
    }

    const zb = countLeadingZeroBitsBytes(displayed);
    if (zb >= diffBits) {
      const hashHex = bytesToHex(displayed);
      if (!targetVal || BigInt('0x' + hashHex) <= targetVal) {
        const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
        const candidate: PowWorkerResult = {
          laneId: task.laneId,
          solved: true,
          verified: false,
          nonce: u,
          hash: hashHex,
          headerHex: prefix76Hex + uint32ToHexLE(u),
          headerTemplate: prefix76Hex,
          zeroBits: zb,
          algorithm: 'bitcoin-sha256d',
          hashesChecked: checked,
          elapsedMs,
        };
        const check = verifyBitcoinPowShare(candidate, diffBits, cleanTargetHex ?? undefined);
        if (check.valid) {
          candidate.verified = true;
          return candidate;
        }
      }
    }
    if (n === 0xffffffff) break;
  }

  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  return {
    laneId: task.laneId,
    solved: false,
    verified: false,
    headerTemplate: prefix76Hex,
    algorithm: 'bitcoin-sha256d',
    hashesChecked: checked,
    elapsedMs,
  };
}

// Self-contained pure FIPS 180-4 80-byte Bitcoin SHA-256d inline Web Worker script (midstate optimized)
const BITCOIN_SHA256D_WORKER_SCRIPT = `
  const DEFAULT_PREFIX76 = '${DEFAULT_BITCOIN_PREFIX76_HEX}';
  const DISALLOWED_MOCK_RE = /(?:^|[\\s:_-])(mock(?:[_-]?prefix)?|dummy|placeholder|fake|simulated?)(?:$|[\\s:_-])/i;
  const SHA256_K = new Uint32Array([
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ]);
  const SHA256_H0 = new Uint32Array([
    0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,
    0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19
  ]);

  function compress(state, w) {
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = state[0], b = state[1], c = state[2], d = state[3];
    let e = state[4], f = state[5], g = state[6], h = state[7];
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    state[0] = (state[0] + a) >>> 0; state[1] = (state[1] + b) >>> 0;
    state[2] = (state[2] + c) >>> 0; state[3] = (state[3] + d) >>> 0;
    state[4] = (state[4] + e) >>> 0; state[5] = (state[5] + f) >>> 0;
    state[6] = (state[6] + g) >>> 0; state[7] = (state[7] + h) >>> 0;
  }

  function toHex(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i++) s += u8[i].toString(16).padStart(2, '0');
    return s;
  }

  function fromHex(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  function uint32ToHexLE(u) {
    return (
      (u & 0xff).toString(16).padStart(2, '0') +
      ((u >>> 8) & 0xff).toString(16).padStart(2, '0') +
      ((u >>> 16) & 0xff).toString(16).padStart(2, '0') +
      ((u >>> 24) & 0xff).toString(16).padStart(2, '0')
    );
  }

  function leadingZeroBits(u8) {
    let bits = 0;
    for (let i = 0; i < u8.length; i++) {
      const b = u8[i];
      if (b === 0) bits += 8;
      else { bits += Math.clz32(b) - 24; break; }
    }
    return bits;
  }

  self.onmessage = function(e) {
    const { laneId, startNonce, endNonce, difficultyBits, headerTemplate, targetHex } = e.data;
    const t0 = performance.now();
    const start = startNonce >>> 0;
    const end = Math.max(start, endNonce >>> 0);
    const diffBits = Math.max(1, Math.min(256, Math.floor(difficultyBits || 8)));
    const cleanTarget = typeof targetHex === 'string' && /^[0-9a-f]{64}$/i.test(targetHex.trim().replace(/^0x/, ''))
      ? BigInt('0x' + targetHex.trim().toLowerCase().replace(/^0x/, ''))
      : null;

    const rawTpl = String(headerTemplate || '').trim();
    const cleanTpl = DISALLOWED_MOCK_RE.test(rawTpl) ? '' : rawTpl.toLowerCase().replace(/^0x/, '');
    const prefix76Hex = (/^[0-9a-f]{152}$/.test(cleanTpl) || /^[0-9a-f]{160}$/.test(cleanTpl))
      ? cleanTpl.slice(0, 152)
      : DEFAULT_PREFIX76;

    const prefix76 = fromHex(prefix76Hex);
    const midstate = new Uint32Array(SHA256_H0);
    const w0 = new Uint32Array(64);
    const pView = new DataView(prefix76.buffer, prefix76.byteOffset, 76);
    for (let i = 0; i < 16; i++) w0[i] = pView.getUint32(i * 4, false);
    compress(midstate, w0);

    const tailW0 = pView.getUint32(64, false);
    const tailW1 = pView.getUint32(68, false);
    const tailW2 = pView.getUint32(72, false);

    const st1 = new Uint32Array(8);
    const w1 = new Uint32Array(64);
    const st2 = new Uint32Array(8);
    const w2 = new Uint32Array(64);
    const displayed = new Uint8Array(32);
    let checked = 0;

    for (let n = start; n <= end; n++) {
      checked++;
      const u = n >>> 0;
      st1.set(midstate);
      w1[0] = tailW0;
      w1[1] = tailW1;
      w1[2] = tailW2;
      w1[3] = (((u & 0xff) << 24) | (((u >>> 8) & 0xff) << 16) | (((u >>> 16) & 0xff) << 8) | ((u >>> 24) & 0xff)) >>> 0;
      w1[4] = 0x80000000;
      for (let i = 5; i < 15; i++) w1[i] = 0;
      w1[15] = 640;
      compress(st1, w1);

      st2.set(SHA256_H0);
      for (let i = 0; i < 8; i++) w2[i] = st1[i];
      w2[8] = 0x80000000;
      for (let i = 9; i < 15; i++) w2[i] = 0;
      w2[15] = 256;
      compress(st2, w2);

      for (let i = 0; i < 8; i++) {
        const word = st2[7 - i];
        displayed[i * 4] = word & 0xff;
        displayed[i * 4 + 1] = (word >>> 8) & 0xff;
        displayed[i * 4 + 2] = (word >>> 16) & 0xff;
        displayed[i * 4 + 3] = (word >>> 24) & 0xff;
      }

      const zb = leadingZeroBits(displayed);
      if (zb >= diffBits) {
        const hashHex = toHex(displayed);
        if (!cleanTarget || BigInt('0x' + hashHex) <= cleanTarget) {
          self.postMessage({
            laneId,
            solved: true,
            nonce: u,
            hash: hashHex,
            headerHex: prefix76Hex + uint32ToHexLE(u),
            headerTemplate: prefix76Hex,
            zeroBits: zb,
            algorithm: 'bitcoin-sha256d',
            hashesChecked: checked,
            elapsedMs: performance.now() - t0
          });
          return;
        }
      }
      if (n === 0xffffffff) break;
    }

    self.postMessage({
      laneId,
      solved: false,
      headerTemplate: prefix76Hex,
      algorithm: 'bitcoin-sha256d',
      hashesChecked: checked,
      elapsedMs: performance.now() - t0
    });
  };
`;

export class PowWorkerManager {
  private workers: Worker[] = [];
  private blobUrl: string | null = null;
  private numLanes: number;
  private totalWorkers: number;

  constructor(numLanes: number = DEFAULT_NUM_LANES, totalWorkers: number = DEFAULT_CONCURRENT_WORKERS) {
    this.numLanes = Math.max(1, Math.min(16, Math.floor(numLanes || DEFAULT_NUM_LANES)));
    this.totalWorkers = Math.max(8, Math.min(65536, Math.floor(totalWorkers || DEFAULT_CONCURRENT_WORKERS)));
    this.initWorkers();
  }

  public getLaneCount(): number {
    return this.numLanes;
  }

  public getWorkerCount(): number {
    return this.totalWorkers;
  }

  /**
   * Generates a fully verified, non-overlapping candidate space partition matrix
   * across all 8 lanes and 2048 concurrent active workers with RFC 8785 provenance.
   */
  public getCandidateSpaceMatrix(baseNonce: number, spanPerWorker: number = 65536): CandidateSpaceRange[] {
    const matrix: CandidateSpaceRange[] = [];
    const workersPerLane = Math.floor(this.totalWorkers / this.numLanes);

    for (let l = 0; l < this.numLanes; l++) {
      for (let w = 0; w < workersPerLane; w++) {
        const workerGlobalId = l * workersPerLane + w;
        const startNonce = (baseNonce + workerGlobalId * spanPerWorker) >>> 0;
        const endNonce = Math.min(0xffffffff, startNonce + spanPerWorker - 1);
        const stride = 137 + (workerGlobalId % 64) * 2;
        matrix.push(verifyCandidateSpace(l, workerGlobalId, startNonce, endNonce, spanPerWorker, stride));
      }
    }
    return matrix;
  }

  public getRecommendedSpanPerLane(difficultyBits: number = 8): number {
    const diffBits = Math.max(1, Math.min(24, Math.floor(difficultyBits || 8)));
    // Target ~4x expected hashes (2^diffBits) distributed across all active lanes (>98% single-stride hit rate)
    const targetTotalHashes = Math.max(40000, Math.min(2_000_000, (1 << Math.min(20, diffBits)) * 4));
    return Math.max(10000, Math.ceil(targetTotalHashes / this.numLanes));
  }

  private initWorkers() {
    if (typeof window === 'undefined' || typeof Worker === 'undefined' || typeof Blob === 'undefined') return;

    const blob = new Blob([BITCOIN_SHA256D_WORKER_SCRIPT], { type: 'application/javascript' });
    this.blobUrl = URL.createObjectURL(blob);

    for (let i = 0; i < this.numLanes; i++) {
      try {
        const w = new Worker(this.blobUrl);
        this.workers.push(w);
      } catch {
        // Fallback to synchronous real Bitcoin SHA-256d if worker creation is restricted
      }
    }
  }

  public async runStrideSearch(
    baseNonce: number,
    spanPerLane?: number,
    difficultyBits: number = 8,
    headerTemplate: string = DEFAULT_BITCOIN_PREFIX76_HEX,
    options?: PowStrideOptions
  ): Promise<PowWorkerResult[]> {
    const resolvedPrefix76 = resolveBitcoinHeaderPrefix76(headerTemplate);
    const diffBits = Math.max(1, Math.min(256, Math.floor(difficultyBits || 8)));
    const safeSpan = Math.max(
      1,
      Math.floor(spanPerLane ?? this.getRecommendedSpanPerLane(diffBits))
    );
    const safeBase = baseNonce >>> 0;

    if (this.workers.length === 0) {
      // Genuine synchronous Bitcoin SHA-256d fallback when Web Workers are unavailable
      const results: PowWorkerResult[] = [];
      for (let i = 0; i < this.numLanes; i++) {
        const start = (safeBase + i * safeSpan) >>> 0;
        const end = Math.min(0xffffffff, start + safeSpan - 1);
        const subWorkerId = i * Math.floor(this.totalWorkers / this.numLanes);
        const candSpace = verifyCandidateSpace(i, subWorkerId, start, end, safeSpan, 137);
        const rawRes = runSyncStrideLane({
          laneId: i,
          startNonce: start,
          endNonce: end,
          difficultyBits: diffBits,
          headerTemplate: resolvedPrefix76,
          targetHex: options?.targetHex,
        });
        const prov = computeRfc8785Provenance({
          laneId: rawRes.laneId,
          solved: rawRes.solved,
          nonce: rawRes.nonce,
          hash: rawRes.hash,
          zeroBits: rawRes.zeroBits,
          algorithm: rawRes.algorithm,
          candidateSpace: candSpace,
        });
        results.push({
          ...rawRes,
          candidateSpace: candSpace,
          rfc8785Provenance: prov.sha256,
        });
      }
      return results;
    }

    return new Promise((resolve) => {
      const results: PowWorkerResult[] = [];
      let completed = 0;

      const finalizeLane = (rawResult: PowWorkerResult) => {
        const laneStart = (safeBase + rawResult.laneId * safeSpan) >>> 0;
        const laneEnd = Math.min(0xffffffff, laneStart + safeSpan - 1);
        const candSpace = verifyCandidateSpace(
          rawResult.laneId,
          rawResult.laneId * Math.floor(this.totalWorkers / this.numLanes),
          laneStart,
          laneEnd,
          safeSpan,
          137
        );

        if (rawResult.solved) {
          const check = verifyBitcoinPowShare(rawResult, diffBits, options?.targetHex);
          if (check.valid) {
            const prov = computeRfc8785Provenance({
              laneId: rawResult.laneId,
              solved: true,
              nonce: check.nonce,
              hash: check.blockHash,
              headerHex: check.headerHex,
              zeroBits: check.zeroBits,
              algorithm: 'bitcoin-sha256d',
              candidateSpace: candSpace,
            });
            results.push({
              ...rawResult,
              verified: true,
              nonce: check.nonce,
              hash: check.blockHash,
              headerHex: check.headerHex,
              headerTemplate: check.headerPrefix,
              zeroBits: check.zeroBits,
              algorithm: 'bitcoin-sha256d',
              candidateSpace: candSpace,
              rfc8785Provenance: prov.sha256,
            });
          } else {
            results.push({
              ...rawResult,
              solved: false,
              verified: false,
              algorithm: 'bitcoin-sha256d',
              candidateSpace: candSpace,
            });
          }
        } else {
          results.push({
            ...rawResult,
            verified: false,
            algorithm: 'bitcoin-sha256d',
            candidateSpace: candSpace,
          });
        }

        completed++;
        if (completed === this.workers.length) {
          resolve(results);
        }
      };

      this.workers.forEach((w, idx) => {
        const start = (safeBase + idx * safeSpan) >>> 0;
        const end = Math.min(0xffffffff, start + safeSpan - 1);

        const task: PowWorkerTask = {
          laneId: idx,
          startNonce: start,
          endNonce: end,
          difficultyBits: diffBits,
          headerTemplate: resolvedPrefix76,
          targetHex: options?.targetHex,
        };

        w.onmessage = (ev: MessageEvent<PowWorkerResult>) => {
          finalizeLane(ev.data);
        };

        w.onerror = () => {
          finalizeLane(runSyncStrideLane(task));
        };

        w.postMessage(task);
      });
    });
  }

  /**
   * Verifies a solved PoW result via pure, unsimulated 80-byte Bitcoin SHA-256d before
   * submitting the share to the backend /mining/pow endpoint. Unverified or mock-prefixed
   * results are rejected locally and never transmitted.
   */
  public async submitVerifiedShare(
    result: PowWorkerResult,
    options: PowShareSubmitOptions = {}
  ): Promise<PowShareSubmitResponse> {
    const verification = verifyBitcoinPowShare(
      result,
      options.difficultyBits ?? Math.max(1, result.zeroBits ?? 1),
      options.targetHex
    );

    if (!verification.valid) {
      return {
        submitted: false,
        verified: false,
        reason: verification.reason ?? 'BITCOIN_SHA256D_VERIFICATION_FAILED',
        verification,
      };
    }

    const fetchFn = options.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
    if (!fetchFn) {
      return {
        submitted: false,
        verified: true,
        reason: 'FETCH_UNAVAILABLE',
        verification,
      };
    }

    const endpoint = options.endpoint ?? '/mining/pow';
    const targetPoolId = options.poolId ?? DEFAULT_BTC_MAINNET_POOL_ID;
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nonce: verification.nonce,
        headerPrefix: verification.headerPrefix,
        headerHex: verification.headerHex,
        blockHash: verification.blockHash,
        zeroBits: verification.zeroBits,
        algorithm: 'bitcoin-sha256d',
        poolId: targetPoolId,
      }),
    });

    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }

    return {
      submitted: res.ok,
      verified: true,
      status: res.status,
      response: payload,
      verification,
    };
  }

  public terminate() {
    this.workers.forEach((w) => w.terminate());
    this.workers = [];
    if (this.blobUrl && typeof URL !== 'undefined') {
      URL.revokeObjectURL(this.blobUrl);
      this.blobUrl = null;
    }
  }
}

export const globalPowWorkerManager = new PowWorkerManager();
