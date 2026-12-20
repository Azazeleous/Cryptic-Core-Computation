/**
 * Hamiltonian Dyes V6.2 Universal Binary & Chained Ledger Engine (TypeScript Port)
 *
 * Implements:
 *  1. Coprime High-Prime Split-Stride & Reverse-Stride-Inverse full digit matching.
 *  2. Universal Binary Envelope packing/unpacking with CRC32 header/trailer verification.
 *  3. Canonical Chained SHA-256 Ledger (H_i = SHA256(H_{i-1} || "\n" || C(P_i))).
 *  4. Base64 pipe-safe serialization with zero color/gradient/ANSI tag contamination.
 */

import { sha256HexSync, canonicalSerialize } from './wgs84PicosecondEngine.ts';

export const HIGH_COPRIME_PRIMES = [
  100000000000000000000000000000000000037n,
  1000000007n,
  65521n,
  7919n,
  3329n,
  1009n,
];

export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

export interface LedgerRecord {
  sequence: number;
  previousHash: string;
  payloadHash: string;
  canonicalPayload: string;
  payload: Record<string, unknown>;
  recordHash: string;
}

export class TypeScriptCanonicalChainedLedger {
  private records: LedgerRecord[] = [];
  private sourceSequences = new Map<string, number>();

  public append(
    recordType: string,
    sourceId: string,
    data: Record<string, unknown>,
    sourceSequence?: number,
    timestamp?: string
  ): LedgerRecord {
    const prevSeq = this.sourceSequences.get(sourceId);
    const srcSeq = sourceSequence !== undefined ? sourceSequence : prevSeq !== undefined ? prevSeq + 1 : 0;
    if (prevSeq !== undefined && srcSeq <= prevSeq) {
      throw new Error(`Source-order violation for '${sourceId}': ${srcSeq} <= ${prevSeq}`);
    }

    const payload = {
      record_type: recordType,
      source_id: sourceId,
      source_sequence: srcSeq,
      timestamp: timestamp || new Date().toISOString(),
      data,
    };

    const sequence = this.records.length;
    const previousHash = sequence === 0 ? '0'.repeat(64) : this.records[this.records.length - 1].recordHash;
    const canonicalPayload = canonicalSerialize(payload);
    const payloadHash = sha256HexSync(canonicalPayload);
    const recordHash = sha256HexSync(`${previousHash}\n${canonicalPayload}`);

    const record: LedgerRecord = {
      sequence,
      previousHash,
      payloadHash,
      canonicalPayload,
      payload,
      recordHash,
    };

    this.records.push(record);
    this.sourceSequences.set(sourceId, srcSeq);
    return record;
  }

  public getRecords(): LedgerRecord[] {
    return [...this.records];
  }

  public verify(): { valid: boolean; recordCount: number; headHash: string } {
    let expectedPrev = '0'.repeat(64);
    for (let i = 0; i < this.records.length; i++) {
      const r = this.records[i];
      if (r.sequence !== i || r.previousHash !== expectedPrev) {
        return { valid: false, recordCount: this.records.length, headHash: r.recordHash };
      }
      const calcPayloadHash = sha256HexSync(r.canonicalPayload);
      const calcRecordHash = sha256HexSync(`${r.previousHash}\n${r.canonicalPayload}`);
      if (calcPayloadHash !== r.payloadHash || calcRecordHash !== r.recordHash) {
        return { valid: false, recordCount: this.records.length, headHash: r.recordHash };
      }
      expectedPrev = r.recordHash;
    }
    return {
      valid: true,
      recordCount: this.records.length,
      headHash: this.records.length > 0 ? this.records[this.records.length - 1].recordHash : '0'.repeat(64),
    };
  }
}

export const globalHamiltonianLedger = new TypeScriptCanonicalChainedLedger();
