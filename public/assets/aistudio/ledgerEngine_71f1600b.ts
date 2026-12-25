/**
 * Append-Only Ledger & Signed Checkpoint Engine
 *
 * Implements canonical chained SHA-256 digests:
 *   H_i = SHA256(H_{i-1} || "\n" || C(P_i))
 * where C(P_i) is the canonical JSON serialization of the payload P_i.
 *
 * Enforces:
 * - Strict monotonically increasing sequence numbers (0, 1, 2, ...)
 * - Previous-hash linkage verification
 * - Payload digest verification
 * - Source-order monotonic timestamp validation
 * - Malformed-record rejection
 * - Ed25519-signed checkpoints (via IsolatedSigner; external anchor evidence preserved)
 * - Non-destructive recovery reports preserving original corrupted/rejected evidence
 */

import crypto from 'node:crypto';
import {
  IsolatedSigner,
  canonicalSerialize,
  sha256,
} from '../cryptic/index.ts';
import type { CheckpointSignature } from '../cryptic/index.ts';
import type { StorageAdapter } from '../storage/index.ts';

export const LEDGER_GENESIS_PREV_HASH = '0'.repeat(64);

export interface LedgerPayload {
  record_type: string;
  source_id: string;
  source_sequence: number;
  timestamp: string;
  data: Record<string, unknown>;
}

export interface LedgerRecord {
  sequence: number;
  previous_hash: string;
  payload_hash: string;
  canonical_payload: string;
  payload: LedgerPayload;
  record_hash: string; // H_i = SHA256(H_{i-1} + "\n" + C(P_i))
}

export interface SignedLedgerCheckpoint {
  checkpoint_id: string;
  sequence: number;
  head_hash: string;
  record_count: number;
  created_at: string;
  signature: CheckpointSignature;
  external_anchor: {
    anchored: boolean;
    anchor_reference: string | null;
    immutability_notice: string;
  };
}

export interface LedgerVerificationResult {
  valid: boolean;
  record_count: number;
  head_hash: string;
  failures: Array<{
    sequence: number;
    reason: string;
    preserved_record_snapshot: unknown;
  }>;
}

export interface LedgerRecoveryReport {
  recovery_id: string;
  executed_at: string;
  total_inspected: number;
  valid_prefix_length: number;
  rejected_count: number;
  preserved_failures: Array<{
    index: number;
    reason: string;
    original_evidence: unknown;
  }>;
  recovered_head_hash: string;
  original_evidence_preserved: true;
}

export function computeChainedLedgerHash(previousHash: string, canonicalPayload: string): string {
  return sha256(`${previousHash}\n${canonicalPayload}`);
}

export function validateLedgerPayloadShape(payload: unknown): { valid: boolean; reason?: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, reason: 'Payload must be a non-null JSON object.' };
  }
  const p = payload as Record<string, unknown>;
  if (typeof p.record_type !== 'string' || p.record_type.trim().length === 0) {
    return { valid: false, reason: 'Payload missing non-empty string record_type.' };
  }
  if (typeof p.source_id !== 'string' || p.source_id.trim().length === 0) {
    return { valid: false, reason: 'Payload missing non-empty string source_id.' };
  }
  if (typeof p.source_sequence !== 'number' || !Number.isInteger(p.source_sequence) || p.source_sequence < 0) {
    return { valid: false, reason: 'Payload source_sequence must be a non-negative integer.' };
  }
  if (typeof p.timestamp !== 'string' || Number.isNaN(Date.parse(p.timestamp))) {
    return { valid: false, reason: 'Payload timestamp must be a valid ISO-8601 date string.' };
  }
  if (!p.data || typeof p.data !== 'object' || Array.isArray(p.data)) {
    return { valid: false, reason: 'Payload data must be a non-null object.' };
  }
  return { valid: true };
}

/**
 * Independent verifier over any array of ledger records.
 */
export function verifyLedgerRecords(records: LedgerRecord[]): LedgerVerificationResult {
  const failures: LedgerVerificationResult['failures'] = [];
  let expectedPrevHash = LEDGER_GENESIS_PREV_HASH;
  const lastSourceSeq = new Map<string, number>();

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (!rec || typeof rec !== 'object') {
      failures.push({
        sequence: i,
        reason: 'Malformed non-object record.',
        preserved_record_snapshot: rec,
      });
      continue;
    }

    if (rec.sequence !== i) {
      failures.push({
        sequence: i,
        reason: `Sequence validation failed: expected ${i}, got ${rec.sequence}.`,
        preserved_record_snapshot: structuredClone(rec),
      });
    }

    const shape = validateLedgerPayloadShape(rec.payload);
    if (!shape.valid) {
      failures.push({
        sequence: i,
        reason: `Malformed payload: ${shape.reason}`,
        preserved_record_snapshot: structuredClone(rec),
      });
      expectedPrevHash = rec.record_hash ?? expectedPrevHash;
      continue;
    }

    if (rec.previous_hash !== expectedPrevHash) {
      failures.push({
        sequence: i,
        reason: `Previous-hash linkage broken: expected ${expectedPrevHash}, got ${rec.previous_hash}.`,
        preserved_record_snapshot: structuredClone(rec),
      });
    }

    const recomputedCanonical = canonicalSerialize(rec.payload);
    if (rec.canonical_payload !== recomputedCanonical) {
      failures.push({
        sequence: i,
        reason: 'Canonical payload mismatch (payload altered after serialization).',
        preserved_record_snapshot: structuredClone(rec),
      });
    }

    const recomputedPayloadHash = sha256(recomputedCanonical);
    if (rec.payload_hash !== recomputedPayloadHash) {
      failures.push({
        sequence: i,
        reason: `Payload digest mismatch: expected ${rec.payload_hash}, recomputed ${recomputedPayloadHash}.`,
        preserved_record_snapshot: structuredClone(rec),
      });
    }

    const recomputedRecordHash = computeChainedLedgerHash(rec.previous_hash, recomputedCanonical);
    if (rec.record_hash !== recomputedRecordHash) {
      failures.push({
        sequence: i,
        reason: `Chained record digest mismatch: expected ${rec.record_hash}, recomputed ${recomputedRecordHash}.`,
        preserved_record_snapshot: structuredClone(rec),
      });
    }

    // Source-order validation: per source_id, source_sequence must strictly increase
    const prevSourceSeq = lastSourceSeq.get(rec.payload.source_id);
    if (prevSourceSeq !== undefined && rec.payload.source_sequence <= prevSourceSeq) {
      failures.push({
        sequence: i,
        reason: `Source-order violation for '${rec.payload.source_id}': source_sequence ${rec.payload.source_sequence} <= previous ${prevSourceSeq}.`,
        preserved_record_snapshot: structuredClone(rec),
      });
    }
    lastSourceSeq.set(rec.payload.source_id, rec.payload.source_sequence);

    expectedPrevHash = rec.record_hash;
  }

  return {
    valid: failures.length === 0,
    record_count: records.length,
    head_hash: records.length > 0 ? records[records.length - 1].record_hash : LEDGER_GENESIS_PREV_HASH,
    failures,
  };
}

export class LedgerEngine {
  private readonly storage: StorageAdapter;
  private readonly signer: IsolatedSigner;
  private records: LedgerRecord[] = [];
  private checkpoints: SignedLedgerCheckpoint[] = [];
  private readonly sourceSequences = new Map<string, number>();

  constructor(storage: StorageAdapter, signer: IsolatedSigner) {
    this.storage = storage;
    this.signer = signer;
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    const existing = this.storage.readStreamRecords<LedgerRecord>('ledger_records');
    if (existing.length > 0) {
      const check = verifyLedgerRecords(existing);
      if (check.valid) {
        this.records = existing;
        for (const r of existing) {
          this.sourceSequences.set(r.payload.source_id, r.payload.source_sequence);
        }
      } else {
        // Preserve corrupted evidence into recovery report rather than silently discarding it
        const recovery = this.generateRecoveryReport(existing);
        this.storage.appendStreamRecord('error_correction_records', recovery);
        this.records = existing.slice(0, recovery.valid_prefix_length);
        for (const r of this.records) {
          this.sourceSequences.set(r.payload.source_id, r.payload.source_sequence);
        }
      }
    }
    this.checkpoints =
      this.storage.readStreamRecords<SignedLedgerCheckpoint>('recovery_checkpoints');
  }

  public nextSourceSequence(sourceId: string): number {
    const current = this.sourceSequences.get(sourceId);
    return current === undefined ? 0 : current + 1;
  }

  public append(input: {
    record_type: string;
    source_id: string;
    source_sequence?: number;
    timestamp?: string;
    data: Record<string, unknown>;
  }): LedgerRecord {
    const source_sequence =
      input.source_sequence !== undefined
        ? input.source_sequence
        : this.nextSourceSequence(input.source_id);

    const payload: LedgerPayload = {
      record_type: input.record_type,
      source_id: input.source_id,
      source_sequence,
      timestamp: input.timestamp ?? new Date().toISOString(),
      data: input.data,
    };

    const shape = validateLedgerPayloadShape(payload);
    if (!shape.valid) {
      throw new Error(`Malformed ledger payload rejected: ${shape.reason}`);
    }

    const prevSourceSeq = this.sourceSequences.get(payload.source_id);
    if (prevSourceSeq !== undefined && payload.source_sequence <= prevSourceSeq) {
      throw new Error(
        `Source-order validation failed for '${payload.source_id}': ${payload.source_sequence} <= ${prevSourceSeq}.`
      );
    }

    const sequence = this.records.length;
    const previous_hash =
      sequence === 0 ? LEDGER_GENESIS_PREV_HASH : this.records[sequence - 1].record_hash;
    const canonical_payload = canonicalSerialize(payload);
    const payload_hash = sha256(canonical_payload);
    const record_hash = computeChainedLedgerHash(previous_hash, canonical_payload);

    const record: LedgerRecord = {
      sequence,
      previous_hash,
      payload_hash,
      canonical_payload,
      payload,
      record_hash,
    };

    this.records.push(record);
    this.sourceSequences.set(payload.source_id, payload.source_sequence);
    this.storage.appendStreamRecord('ledger_records', record);
    return structuredClone(record);
  }

  public getRecords(limit?: number): LedgerRecord[] {
    const slice = limit !== undefined ? this.records.slice(-limit) : this.records;
    return slice.map((r) => structuredClone(r));
  }

  public getHeadHash(): string {
    return this.records.length > 0
      ? this.records[this.records.length - 1].record_hash
      : LEDGER_GENESIS_PREV_HASH;
  }

  public getLength(): number {
    return this.records.length;
  }

  public verify(): LedgerVerificationResult {
    return verifyLedgerRecords(this.records);
  }

  /**
   * Produces an Ed25519-signed checkpoint over the current ledger head.
   */
  public createSignedCheckpoint(externalAnchorReference?: string | null): SignedLedgerCheckpoint {
    const verification = this.verify();
    if (!verification.valid) {
      throw new Error(
        `Cannot sign checkpoint on unverified ledger (${verification.failures.length} failure(s)).`
      );
    }

    const sequence = Math.max(0, this.records.length - 1);
    const head_hash = this.getHeadHash();
    const created_at = new Date().toISOString();
    const checkpointDigest = sha256(
      canonicalSerialize({
        sequence,
        head_hash,
        record_count: this.records.length,
        created_at,
      })
    );

    const signature = this.signer.signDigest(checkpointDigest);

    const checkpoint: SignedLedgerCheckpoint = {
      checkpoint_id: `ckpt_${crypto.randomUUID()}`,
      sequence,
      head_hash,
      record_count: this.records.length,
      created_at,
      signature,
      external_anchor: {
        anchored: Boolean(externalAnchorReference),
        anchor_reference: externalAnchorReference ?? null,
        immutability_notice:
          'Hash chains alone do not establish historical immutability; Ed25519 checkpoint signed locally and ready for external timestamp anchoring.',
      },
    };

    this.checkpoints.push(checkpoint);
    this.storage.appendStreamRecord('recovery_checkpoints', checkpoint);
    return structuredClone(checkpoint);
  }

  public static verifyCheckpoint(checkpoint: SignedLedgerCheckpoint): {
    valid: boolean;
    digest_matches: boolean;
    signature_valid: boolean;
  } {
    const expectedDigest = sha256(
      canonicalSerialize({
        sequence: checkpoint.sequence,
        head_hash: checkpoint.head_hash,
        record_count: checkpoint.record_count,
        created_at: checkpoint.created_at,
      })
    );
    const digest_matches = checkpoint.signature.signed_digest === expectedDigest;
    const signature_valid = IsolatedSigner.verifySignature(checkpoint.signature);
    return {
      valid: digest_matches && signature_valid,
      digest_matches,
      signature_valid,
    };
  }

  public getCheckpoints(): SignedLedgerCheckpoint[] {
    return this.checkpoints.map((c) => structuredClone(c));
  }

  /**
   * Non-destructive recovery report identifying the longest verified prefix
   * while preserving every corrupted/broken record as immutable evidence.
   */
  public generateRecoveryReport(candidateRecords: LedgerRecord[]): LedgerRecoveryReport {
    const preservedFailures: LedgerRecoveryReport['preserved_failures'] = [];
    let validPrefixLength = 0;
    let prefixBroken = false;
    let expectedPrevHash = LEDGER_GENESIS_PREV_HASH;
    const seenSourceSeq = new Map<string, number>();

    for (let i = 0; i < candidateRecords.length; i++) {
      const rec = candidateRecords[i];
      const reasons: string[] = [];

      if (!rec || typeof rec !== 'object') {
        reasons.push('Non-object record');
      } else {
        if (rec.sequence !== i) reasons.push(`Sequence mismatch (${rec.sequence} !== ${i})`);
        const shape = validateLedgerPayloadShape(rec.payload);
        if (!shape.valid) reasons.push(`Invalid payload: ${shape.reason}`);
        if (rec.previous_hash !== expectedPrevHash) {
          reasons.push(`Broken previous_hash linkage`);
        }
        if (shape.valid) {
          const canon = canonicalSerialize(rec.payload);
          if (sha256(canon) !== rec.payload_hash) reasons.push('Altered payload digest');
          if (computeChainedLedgerHash(rec.previous_hash, canon) !== rec.record_hash) {
            reasons.push('Invalid chained record hash');
          }
          const prevSeq = seenSourceSeq.get(rec.payload.source_id);
          if (prevSeq !== undefined && rec.payload.source_sequence <= prevSeq) {
            reasons.push('Source-order violation');
          }
          seenSourceSeq.set(rec.payload.source_id, rec.payload.source_sequence);
        }
      }

      if (reasons.length > 0 || prefixBroken) {
        prefixBroken = true;
        preservedFailures.push({
          index: i,
          reason: reasons.length > 0 ? reasons.join('; ') : 'Cascaded invalidation after earlier break',
          original_evidence: structuredClone(rec),
        });
      } else {
        validPrefixLength = i + 1;
        expectedPrevHash = rec.record_hash;
      }
    }

    const recoveredHeadHash =
      validPrefixLength > 0
        ? candidateRecords[validPrefixLength - 1].record_hash
        : LEDGER_GENESIS_PREV_HASH;

    return {
      recovery_id: `recov_${crypto.randomUUID()}`,
      executed_at: new Date().toISOString(),
      total_inspected: candidateRecords.length,
      valid_prefix_length: validPrefixLength,
      rejected_count: preservedFailures.length,
      preserved_failures: preservedFailures,
      recovered_head_hash: recoveredHeadHash,
      original_evidence_preserved: true,
    };
  }
}
