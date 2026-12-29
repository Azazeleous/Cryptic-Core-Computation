import crypto from 'node:crypto';

export interface BitcoinHeaderProofInput {
  headerHex: string;
  expectedHeaderPrefix76Hex?: string;
  expectedPreviousBlockHashHex?: string;
  expectedMerkleRootHex?: string;
  expectedNonce?: number;
  expectedDisplayedHashHex?: string;
  requiredLeadingZeroBits?: number;
}
export interface BitcoinHeaderProofResult {
  valid: boolean;
  reason: string | null;
  headerBytes: number;
  nonce: number | null;
  compactTarget: string | null;
  displayedHashHex: string | null;
  leadingZeroBits: number | null;
  meetsConsensusTarget: boolean;
}
function countLeadingZeroBits(hex: string): number {
  let bits = 0;
  for (const ch of hex) {
    const n = Number.parseInt(ch, 16);
    if (n === 0) bits += 4;
    else { bits += n < 2 ? 3 : n < 4 ? 2 : n < 8 ? 1 : 0; break; }
  }
  return bits;
}
function decodeCompactTarget(compact: number): bigint {
  const exponent = compact >>> 24;
  const mantissa = compact & 0x007fffff;
  if ((compact & 0x00800000) !== 0 || mantissa === 0 || exponent === 0 || exponent > 32) {
    throw new Error('INVALID_COMPACT_TARGET');
  }
  const mantissaBig = BigInt(mantissa);
  const target = exponent <= 3
    ? mantissaBig >> BigInt(8 * (3 - exponent))
    : mantissaBig << BigInt(8 * (exponent - 3));
  if (target <= 0n || target >= (1n << 256n)) throw new Error('COMPACT_TARGET_OUT_OF_RANGE');
  return target;
}
/** Recompute Bitcoin SHA-256d from an exact 80-byte header and validate its nBits target. */
export function verifyBitcoinHeader80(input: BitcoinHeaderProofInput): BitcoinHeaderProofResult {
  const fail = (reason: string, headerBytes = 0): BitcoinHeaderProofResult => ({
    valid: false, reason, headerBytes, nonce: null, compactTarget: null,
    displayedHashHex: null, leadingZeroBits: null, meetsConsensusTarget: false,
  });
  if (!/^[0-9a-fA-F]{160}$/.test(input.headerHex)) return fail('HEADER_MUST_BE_EXACTLY_80_BYTES');
  const header = Buffer.from(input.headerHex, 'hex');
  const prefix = header.subarray(0, 76).toString('hex');
  if (input.expectedHeaderPrefix76Hex && prefix !== input.expectedHeaderPrefix76Hex.toLowerCase()) {
    return fail('HEADER_PREFIX_MISMATCH', 80);
  }
  if (input.expectedPreviousBlockHashHex &&
      header.subarray(4, 36).toString('hex') !== input.expectedPreviousBlockHashHex.toLowerCase()) {
    return fail('PREVIOUS_BLOCK_HASH_MISMATCH', 80);
  }
  if (input.expectedMerkleRootHex &&
      header.subarray(36, 68).toString('hex') !== input.expectedMerkleRootHex.toLowerCase()) {
    return fail('MERKLE_ROOT_MISMATCH', 80);
  }
  const nonce = header.readUInt32LE(76);
  if (input.expectedNonce !== undefined && nonce !== (input.expectedNonce >>> 0)) return fail('NONCE_MISMATCH', 80);
  let target: bigint;
  try { target = decodeCompactTarget(header.readUInt32LE(72)); }
  catch (error) { return fail(error instanceof Error ? error.message : 'INVALID_COMPACT_TARGET', 80); }
  const digest = crypto.createHash('sha256').update(
    crypto.createHash('sha256').update(header).digest(),
  ).digest();
  const displayedHashHex = Buffer.from(digest).reverse().toString('hex');
  const zeros = countLeadingZeroBits(displayedHashHex);
  if (input.expectedDisplayedHashHex && displayedHashHex !== input.expectedDisplayedHashHex.toLowerCase()) {
    return { valid:false, reason:'REPORTED_HASH_MISMATCH', headerBytes:80, nonce,
      compactTarget:target.toString(16).padStart(64,'0'), displayedHashHex,
      leadingZeroBits:zeros, meetsConsensusTarget:false };
  }
  const meetsConsensusTarget = BigInt('0x' + displayedHashHex) <= target;
  const base = { headerBytes:80, nonce, compactTarget:target.toString(16).padStart(64,'0'),
    displayedHashHex, leadingZeroBits:zeros, meetsConsensusTarget };
  if (!meetsConsensusTarget) return { valid:false, reason:'CONSENSUS_TARGET_NOT_MET', ...base };
  if (input.requiredLeadingZeroBits !== undefined && zeros < input.requiredLeadingZeroBits) {
    return { valid:false, reason:'REQUIRED_LEADING_ZERO_BITS_NOT_MET', ...base };
  }
  return { valid:true, reason:null, ...base };
}
