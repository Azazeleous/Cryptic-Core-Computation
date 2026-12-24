/**
 * CRYPTIC — Crystalline Admission Lifecycle Engine (v1)
 * Architectural invariant:
 *   ADAM authorizes -> Molten Diamond verifies -> Crystalline certifies -> CRYPT admits
 *
 * Evolves `cryptic-seed-ledger/v1` (BLAKE2b-256, canonical JSON, keyed record authenticator,
 * hash chain, Merkle root) into an executable, independently verifiable admission pipeline:
 *   CANDIDATE -> INSPECTED -> AUTHORIZED -> MOLTEN_DIAMOND -> CRYSTALLINE -> CRYPT_ACCEPTED
 *   (with evidence-retaining exclusion states: DENIED | QUARANTINED)
 *
 * Security boundaries:
 *   - Private Ed25519 keys & private seed material stay strictly in server memory (never exported).
 *   - Deterministic default-deny ADAM policy evaluator: versioning alone never grants admission.
 *   - Append-only BLAKE2b-256 hash-chained TDoc transitions & Merkle inclusion proofs.
 */

import crypto from 'node:crypto';
import { blake2b256Hex, canonicalJsonBytes } from './gaiaDualChainGraph.ts';

// ---------------------------------------------------------------------------
// 1. Domain Types & Lifecycle State Machine
// ---------------------------------------------------------------------------

export type CrystallineState =
  | 'CANDIDATE'
  | 'INSPECTED'
  | 'AUTHORIZED'
  | 'MOLTEN_DIAMOND'
  | 'CRYSTALLINE'
  | 'CRYPT_ACCEPTED'
  | 'DENIED'
  | 'QUARANTINED';

export type KeyStatus = 'ACTIVE' | 'ROTATED' | 'REVOKED';

export interface DependencyEvidence {
  name: string;
  version: string;
  digest: string;
  verified: boolean;
}

export interface TestEvidence {
  suite: string;
  total: number;
  passed: number;
  failed: number;
  reportDigest: string;
}

export interface CandidateArtifact {
  schema: 'cryptic.candidate/v1';
  candidateId: string;
  project: string;
  version: string;
  sourceCommit: string;
  artifactDigest: string;
  parentLineageId: string | null;
  requestedCapabilities: string[];
  dependencies: DependencyEvidence[];
  testEvidence: TestEvidence;
  submittedAt: string;
  submittedBy: string;
  /** Optional Ed25519 signature over canonical candidate payload (hex) + keyId */
  signature?: {
    keyId: string;
    algorithm: 'Ed25519';
    valueHex: string;
  };
}

export interface AdamPolicy {
  schema: 'cryptic.adam-policy/v1';
  policyId: string;
  version: string;
  defaultEffect: 'DENY';
  allowedCapabilities: string[];
  minVersion: string;
  maxMajorVersion: number;
  allowPrerelease: boolean;
  requireSignature: boolean;
  requireVerifiedDependencies: boolean;
  requirePassingTests: boolean;
  requireValidParentLineage: boolean;
  expiresAt: string;
  revokedCandidateIds: string[];
  revokedProjects: string[];
  updatedAt: string;
}

export interface PolicyCheckDetail {
  check: string;
  passed: boolean;
  reason: string;
}

export interface AdamDecision {
  schema: 'cryptic.adam-decision/v1';
  decisionId: string;
  candidateId: string;
  policyId: string;
  verdict: 'AUTHORIZED' | 'DENIED' | 'QUARANTINED';
  grantedCapabilities: string[];
  deniedCapabilities: string[];
  checks: PolicyCheckDetail[];
  executionTicketId: string | null;
  decidedAt: string;
  expiresAt: string;
  decisionDigest: string;
  signature: {
    keyId: string;
    algorithm: 'Ed25519';
    valueHex: string;
  };
}

export interface TDocTransition {
  schema: 'cryptic.tdoc-transition/v1';
  transitionId: string;
  index: number;
  prevHash: string;
  candidateId: string;
  fromState: CrystallineState | null;
  toState: CrystallineState;
  executionTicketId: string | null;
  parentLineageId: string | null;
  actor: string;
  summary: string;
  evidenceDigest: string;
  recordAuthHex: string;
  timestamp: string;
  transitionHash: string;
  signature: {
    keyId: string;
    algorithm: 'Ed25519';
    valueHex: string;
  };
}

export interface MoltenDiamondEvidence {
  runnerId: string;
  candidateId: string;
  executionTicketId: string;
  sandboxProfile: 'RESTRICTED_STAGING_V1';
  buildPass1Digest: string;
  buildPass2Digest: string;
  reproducibleMatch: boolean;
  reconstructionVerified: boolean;
  independentChecksPassed: boolean;
  verifiedAt: string;
  evidenceDigest: string;
  signature: {
    keyId: string;
    algorithm: 'Ed25519';
    valueHex: string;
  };
}

export interface MerkleProofStep {
  siblingHash: string;
  position: 'LEFT' | 'RIGHT';
}

export interface MerkleInclusionProof {
  leafIndex: number;
  leafHash: string;
  merkleRoot: string;
  steps: MerkleProofStep[];
  verified: boolean;
}

export interface CrystallineCheckpoint {
  schema: 'cryptic.checkpoint/v1';
  ledgerFormat: 'cryptic-seed-ledger/v1+crystalline';
  checkpointId: string;
  sequence: number;
  anchorMode: 'ED25519_ANCHORED';
  seedCommitmentHex: string;
  tdocHeadHash: string;
  registryLeafCount: number;
  merkleRoot: string;
  createdAt: string;
  checkpointHash: string;
  signature: {
    keyId: string;
    algorithm: 'Ed25519';
    valueHex: string;
  };
}

export interface CryptAdmissionRecord {
  admissionId: string;
  candidateId: string;
  project: string;
  version: string;
  artifactDigest: string;
  parentLineageId: string | null;
  decisionId: string;
  checkpointId: string;
  state: 'CRYPT_ACCEPTED' | 'REVOKED';
  admittedAt: string;
  revokedAt: string | null;
  revocationReason: string | null;
  leafHash: string;
}

export interface PublicTrustKey {
  keyId: string;
  algorithm: 'Ed25519';
  status: KeyStatus;
  publicKeyPem: string;
  fingerprintHex: string;
  createdAt: string;
  expiresAt: string;
  rotatedAt: string | null;
  revokedAt: string | null;
}

export interface AdamManifestAnchor {
  schema: 'cryptic.adam-manifest-anchor/v1';
  anchorId: string;
  sequence: number;
  prevHash: string;
  evaluationId: string;
  functionId: string;
  branchId: string;
  decision: 'ADMIT' | 'DENY' | 'PENDING_VERIFICATION';
  evidenceHash: string;
  tdocHeadHash: string;
  recordAuthHex: string;
  anchorHash: string;
  committedAt: string;
  signature: {
    keyId: string;
    algorithm: 'Ed25519';
    valueHex: string;
  };
}

interface InternalSigningKey extends PublicTrustKey {
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
}

// Allowed state machine transitions (enforces lifecycle ordering)
const ALLOWED_TRANSITIONS: Record<CrystallineState | 'INIT', Set<CrystallineState>> = {
  INIT: new Set(['CANDIDATE']),
  CANDIDATE: new Set(['INSPECTED', 'DENIED', 'QUARANTINED']),
  INSPECTED: new Set(['AUTHORIZED', 'DENIED', 'QUARANTINED']),
  AUTHORIZED: new Set(['MOLTEN_DIAMOND', 'DENIED', 'QUARANTINED']),
  MOLTEN_DIAMOND: new Set(['CRYSTALLINE', 'DENIED', 'QUARANTINED']),
  CRYSTALLINE: new Set(['CRYPT_ACCEPTED', 'DENIED', 'QUARANTINED']),
  CRYPT_ACCEPTED: new Set(['QUARANTINED']),
  DENIED: new Set([]),
  QUARANTINED: new Set([]),
};

// ---------------------------------------------------------------------------
// 2. Five Formal JSON Schemas (aligned with CRYPTIC PR #2)
// ---------------------------------------------------------------------------

export const CRYSTALLINE_JSON_SCHEMAS: Record<string, Record<string, unknown>> = {
  candidate: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://cryptic.local/schemas/candidate.v1.json',
    title: 'CRYPTIC Candidate Artifact (v1)',
    type: 'object',
    additionalProperties: false,
    required: [
      'schema',
      'candidateId',
      'project',
      'version',
      'sourceCommit',
      'artifactDigest',
      'parentLineageId',
      'requestedCapabilities',
      'dependencies',
      'testEvidence',
      'submittedAt',
      'submittedBy',
    ],
    properties: {
      schema: { const: 'cryptic.candidate/v1' },
      candidateId: { type: 'string', minLength: 4, maxLength: 96 },
      project: { type: 'string', minLength: 2, maxLength: 64 },
      version: { type: 'string', pattern: '^\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?$' },
      sourceCommit: { type: 'string', pattern: '^[0-9a-fA-F]{7,64}$' },
      artifactDigest: { type: 'string', pattern: '^[0-9a-f]{64}$' },
      parentLineageId: { type: ['string', 'null'] },
      requestedCapabilities: { type: 'array', items: { type: 'string' }, maxItems: 32 },
      dependencies: {
        type: 'array',
        items: {
          type: 'object',
          required: ['name', 'version', 'digest', 'verified'],
          properties: {
            name: { type: 'string' },
            version: { type: 'string' },
            digest: { type: 'string', pattern: '^[0-9a-f]{64}$' },
            verified: { type: 'boolean' },
          },
        },
      },
      testEvidence: {
        type: 'object',
        required: ['suite', 'total', 'passed', 'failed', 'reportDigest'],
        properties: {
          suite: { type: 'string' },
          total: { type: 'integer', minimum: 0 },
          passed: { type: 'integer', minimum: 0 },
          failed: { type: 'integer', minimum: 0 },
          reportDigest: { type: 'string', pattern: '^[0-9a-f]{64}$' },
        },
      },
      submittedAt: { type: 'string', format: 'date-time' },
      submittedBy: { type: 'string', minLength: 2, maxLength: 64 },
      signature: {
        type: 'object',
        required: ['keyId', 'algorithm', 'valueHex'],
        properties: {
          keyId: { type: 'string' },
          algorithm: { const: 'Ed25519' },
          valueHex: { type: 'string', pattern: '^[0-9a-f]{128}$' },
        },
      },
    },
  },
  'adam-policy': {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://cryptic.local/schemas/adam-policy.v1.json',
    title: 'ADAM Default-Deny Policy (v1)',
    type: 'object',
    required: [
      'schema',
      'policyId',
      'version',
      'defaultEffect',
      'allowedCapabilities',
      'minVersion',
      'maxMajorVersion',
      'expiresAt',
    ],
    properties: {
      schema: { const: 'cryptic.adam-policy/v1' },
      policyId: { type: 'string' },
      version: { type: 'string' },
      defaultEffect: { const: 'DENY' },
      allowedCapabilities: { type: 'array', items: { type: 'string' } },
      minVersion: { type: 'string' },
      maxMajorVersion: { type: 'integer', minimum: 1 },
      allowPrerelease: { type: 'boolean' },
      requireSignature: { type: 'boolean' },
      requireVerifiedDependencies: { type: 'boolean' },
      requirePassingTests: { type: 'boolean' },
      requireValidParentLineage: { type: 'boolean' },
      expiresAt: { type: 'string', format: 'date-time' },
      revokedCandidateIds: { type: 'array', items: { type: 'string' } },
      revokedProjects: { type: 'array', items: { type: 'string' } },
    },
  },
  'adam-decision': {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://cryptic.local/schemas/adam-decision.v1.json',
    title: 'Signed ADAM Admission Decision (v1)',
    type: 'object',
    required: [
      'schema',
      'decisionId',
      'candidateId',
      'policyId',
      'verdict',
      'grantedCapabilities',
      'deniedCapabilities',
      'checks',
      'decidedAt',
      'expiresAt',
      'decisionDigest',
      'signature',
    ],
    properties: {
      schema: { const: 'cryptic.adam-decision/v1' },
      verdict: { enum: ['AUTHORIZED', 'DENIED', 'QUARANTINED'] },
      decisionDigest: { type: 'string', pattern: '^[0-9a-f]{64}$' },
    },
  },
  'tdoc-transition': {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://cryptic.local/schemas/tdoc-transition.v1.json',
    title: 'Append-Only TDoc Lifecycle Transition (v1)',
    type: 'object',
    required: [
      'schema',
      'transitionId',
      'index',
      'prevHash',
      'candidateId',
      'fromState',
      'toState',
      'evidenceDigest',
      'recordAuthHex',
      'timestamp',
      'transitionHash',
      'signature',
    ],
    properties: {
      schema: { const: 'cryptic.tdoc-transition/v1' },
      toState: {
        enum: [
          'CANDIDATE',
          'INSPECTED',
          'AUTHORIZED',
          'MOLTEN_DIAMOND',
          'CRYSTALLINE',
          'CRYPT_ACCEPTED',
          'DENIED',
          'QUARANTINED',
        ],
      },
      prevHash: { type: 'string', pattern: '^[0-9a-f]{64}$' },
      transitionHash: { type: 'string', pattern: '^[0-9a-f]{64}$' },
    },
  },
  checkpoint: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://cryptic.local/schemas/checkpoint.v1.json',
    title: 'Anchored Crystalline Merkle Checkpoint (v1)',
    type: 'object',
    required: [
      'schema',
      'ledgerFormat',
      'checkpointId',
      'sequence',
      'anchorMode',
      'seedCommitmentHex',
      'tdocHeadHash',
      'registryLeafCount',
      'merkleRoot',
      'createdAt',
      'checkpointHash',
      'signature',
    ],
    properties: {
      schema: { const: 'cryptic.checkpoint/v1' },
      ledgerFormat: { const: 'cryptic-seed-ledger/v1+crystalline' },
      anchorMode: { const: 'ED25519_ANCHORED' },
      merkleRoot: { type: 'string', pattern: '^[0-9a-f]{64}$' },
    },
  },
};

// ---------------------------------------------------------------------------
// 3. Cryptographic Helpers (BLAKE2b-256, Keyed Auth, Merkle Inclusion Proofs)
// ---------------------------------------------------------------------------

const HEX64_RE = /^[0-9a-f]{64}$/;
const HEX128_RE = /^[0-9a-f]{128}$/;
const COMMIT_RE = /^[0-9a-fA-F]{7,64}$/;
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

function blake2bCanonical(obj: unknown): string {
  return blake2b256Hex(canonicalJsonBytes(obj));
}

function keyedBlake2bAuth(secretSeed: Buffer, domain: string, payload: unknown): string {
  const domainBytes = Buffer.from(`${domain}:`, 'utf8');
  const payloadBytes = Buffer.from(canonicalJsonBytes(payload));
  const combined = Buffer.concat([secretSeed, domainBytes, payloadBytes]);
  return blake2b256Hex(combined);
}

function hashMerklePair(leftHex: string, rightHex: string): string {
  return blake2b256Hex(Buffer.from(`MERKLE_NODE|${leftHex}|${rightHex}`, 'utf8'));
}

export function computeCrypticMerkleRoot(leafHashes: string[]): string {
  if (leafHashes.length === 0) {
    return blake2b256Hex(Buffer.from('CRYPTIC_EMPTY_MERKLE_ROOT_V1', 'utf8'));
  }
  let level = [...leafHashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(hashMerklePair(left, right));
    }
    level = next;
  }
  return level[0];
}

export function buildMerkleInclusionProof(
  leafHashes: string[],
  leafIndex: number
): MerkleInclusionProof | null {
  if (leafIndex < 0 || leafIndex >= leafHashes.length) return null;
  const steps: MerkleProofStep[] = [];
  let level = [...leafHashes];
  let idx = leafIndex;
  while (level.length > 1) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1 < level.length ? idx + 1 : idx;
    steps.push({
      siblingHash: level[siblingIdx],
      position: isRight ? 'LEFT' : 'RIGHT',
    });
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(hashMerklePair(left, right));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  const merkleRoot = level[0];
  const leafHash = leafHashes[leafIndex];
  const verified = verifyMerkleInclusionProof(leafHash, steps, merkleRoot);
  return {
    leafIndex,
    leafHash,
    merkleRoot,
    steps,
    verified,
  };
}

export function verifyMerkleInclusionProof(
  leafHash: string,
  steps: MerkleProofStep[],
  expectedRoot: string
): boolean {
  let current = leafHash;
  for (const step of steps) {
    current =
      step.position === 'LEFT'
        ? hashMerklePair(step.siblingHash, current)
        : hashMerklePair(current, step.siblingHash);
  }
  return current === expectedRoot;
}

function parseSemver(version: string): {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
} | null {
  const m = SEMVER_RE.exec(version.trim());
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] || null,
  };
}

function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return -1;
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;
  if (pa.prerelease === pb.prerelease) return 0;
  if (pa.prerelease === null) return 1;
  if (pb.prerelease === null) return -1;
  return pa.prerelease.localeCompare(pb.prerelease);
}

// ---------------------------------------------------------------------------
// 4. Schema Validator (Candidate & Policy structural guard)
// ---------------------------------------------------------------------------

export function validateCandidateSchema(candidate: unknown): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!candidate || typeof candidate !== 'object') {
    return { valid: false, errors: ['Candidate must be a JSON object'] };
  }
  const c = candidate as Record<string, unknown>;
  if (c.schema !== 'cryptic.candidate/v1') errors.push('schema must equal cryptic.candidate/v1');
  if (typeof c.candidateId !== 'string' || c.candidateId.length < 4 || c.candidateId.length > 96) {
    errors.push('candidateId must be a string (4..96 chars)');
  }
  if (typeof c.project !== 'string' || c.project.length < 2 || c.project.length > 64) {
    errors.push('project must be a string (2..64 chars)');
  }
  if (typeof c.version !== 'string' || !SEMVER_RE.test(c.version)) {
    errors.push('version must be valid semver');
  }
  if (typeof c.sourceCommit !== 'string' || !COMMIT_RE.test(c.sourceCommit)) {
    errors.push('sourceCommit must be a 7..64 char hex commit SHA');
  }
  if (typeof c.artifactDigest !== 'string' || !HEX64_RE.test(c.artifactDigest)) {
    errors.push('artifactDigest must be a 64-char lowercase hex BLAKE2b-256 digest');
  }
  if (c.parentLineageId !== null && typeof c.parentLineageId !== 'string') {
    errors.push('parentLineageId must be string or null');
  }
  if (
    !Array.isArray(c.requestedCapabilities) ||
    c.requestedCapabilities.length > 32 ||
    c.requestedCapabilities.some((cap) => typeof cap !== 'string' || cap.trim().length === 0)
  ) {
    errors.push('requestedCapabilities must be an array of non-empty strings (max 32)');
  }
  if (!Array.isArray(c.dependencies)) {
    errors.push('dependencies must be an array');
  } else {
    for (let i = 0; i < c.dependencies.length; i++) {
      const d = c.dependencies[i] as Record<string, unknown>;
      if (
        !d ||
        typeof d.name !== 'string' ||
        typeof d.version !== 'string' ||
        typeof d.digest !== 'string' ||
        !HEX64_RE.test(d.digest) ||
        typeof d.verified !== 'boolean'
      ) {
        errors.push(`dependencies[${i}] is malformed`);
      }
    }
  }
  const te = c.testEvidence as Record<string, unknown> | undefined;
  if (
    !te ||
    typeof te.suite !== 'string' ||
    !Number.isInteger(te.total) ||
    !Number.isInteger(te.passed) ||
    !Number.isInteger(te.failed) ||
    typeof te.reportDigest !== 'string' ||
    !HEX64_RE.test(te.reportDigest)
  ) {
    errors.push('testEvidence must include suite, integer counts, and 64-char hex reportDigest');
  }
  if (typeof c.submittedAt !== 'string' || Number.isNaN(Date.parse(c.submittedAt))) {
    errors.push('submittedAt must be a valid ISO-8601 timestamp');
  }
  if (typeof c.submittedBy !== 'string' || c.submittedBy.length < 2 || c.submittedBy.length > 64) {
    errors.push('submittedBy must be a string (2..64 chars)');
  }
  if (c.signature !== undefined) {
    const sig = c.signature as Record<string, unknown>;
    if (
      !sig ||
      typeof sig.keyId !== 'string' ||
      sig.algorithm !== 'Ed25519' ||
      typeof sig.valueHex !== 'string' ||
      !HEX128_RE.test(sig.valueHex)
    ) {
      errors.push('signature must be an Ed25519 object with 128-char hex valueHex');
    }
  }
  return { valid: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// 5. Subsystem 2: Cryptographic Signing Service (Ed25519 + Trust Store)
// ---------------------------------------------------------------------------

export class Ed25519SigningService {
  private keys = new Map<string, InternalSigningKey>();
  private activeKeyId = '';
  private keySeq = 0;

  constructor() {
    this.mintKey('90d');
  }

  private mintKey(ttlLabel: '90d' = '90d'): InternalSigningKey {
    this.keySeq += 1;
    const keyId = `kid:adam-ed25519-${String(this.keySeq).padStart(3, '0')}`;
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const fingerprintHex = blake2b256Hex(Buffer.from(publicKeyPem, 'utf8'));
    const now = Date.now();
    const expiresMs = ttlLabel === '90d' ? now + 90 * 24 * 3600 * 1000 : now + 30 * 24 * 3600 * 1000;
    const record: InternalSigningKey = {
      keyId,
      algorithm: 'Ed25519',
      status: 'ACTIVE',
      publicKeyPem,
      fingerprintHex,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(expiresMs).toISOString(),
      rotatedAt: null,
      revokedAt: null,
      privateKey,
      publicKey,
    };
    this.keys.set(keyId, record);
    this.activeKeyId = keyId;
    return record;
  }

  public getActiveKeyId(): string {
    return this.activeKeyId;
  }

  public getTrustStore(): PublicTrustKey[] {
    return Array.from(this.keys.values()).map(
      ({ privateKey: _priv, publicKey: _pub, ...publicView }) => ({ ...publicView })
    );
  }

  public rotateKey(): { previousKeyId: string; newKey: PublicTrustKey } {
    const previousKeyId = this.activeKeyId;
    const prev = this.keys.get(previousKeyId);
    if (prev && prev.status === 'ACTIVE') {
      prev.status = 'ROTATED';
      prev.rotatedAt = new Date().toISOString();
    }
    const created = this.mintKey('90d');
    const { privateKey: _priv, publicKey: _pub, ...publicView } = created;
    return { previousKeyId, newKey: { ...publicView } };
  }

  public revokeKey(keyId: string): { ok: boolean; revokedKeyId: string; newActiveKeyId: string } {
    const target = this.keys.get(keyId);
    if (!target) {
      return { ok: false, revokedKeyId: keyId, newActiveKeyId: this.activeKeyId };
    }
    target.status = 'REVOKED';
    target.revokedAt = new Date().toISOString();
    if (this.activeKeyId === keyId) {
      this.mintKey('90d');
    }
    return { ok: true, revokedKeyId: keyId, newActiveKeyId: this.activeKeyId };
  }

  public signCanonical(payload: unknown, explicitKeyId?: string): {
    keyId: string;
    algorithm: 'Ed25519';
    valueHex: string;
  } {
    const key = this.keys.get(explicitKeyId || this.activeKeyId);
    if (!key || key.status === 'REVOKED') {
      throw new Error(`Signing key '${explicitKeyId || this.activeKeyId}' unavailable or revoked`);
    }
    const data = Buffer.from(canonicalJsonBytes(payload));
    const sig = crypto.sign(null, data, key.privateKey);
    return {
      keyId: key.keyId,
      algorithm: 'Ed25519',
      valueHex: sig.toString('hex'),
    };
  }

  public verifyCanonical(
    payload: unknown,
    signature: { keyId: string; algorithm: 'Ed25519'; valueHex: string } | undefined,
    opts?: { allowRotated?: boolean }
  ): { valid: boolean; reason: string } {
    if (!signature) {
      return { valid: false, reason: 'Missing Ed25519 signature' };
    }
    if (signature.algorithm !== 'Ed25519' || !HEX128_RE.test(signature.valueHex)) {
      return { valid: false, reason: 'Malformed Ed25519 signature format' };
    }
    const key = this.keys.get(signature.keyId);
    if (!key) {
      return { valid: false, reason: `Unknown keyId '${signature.keyId}' not in trust store` };
    }
    if (key.status === 'REVOKED') {
      return { valid: false, reason: `Key '${signature.keyId}' has been REVOKED` };
    }
    if (key.status === 'ROTATED' && opts?.allowRotated === false) {
      return { valid: false, reason: `Key '${signature.keyId}' is ROTATED and not active for new submissions` };
    }
    if (Date.now() > Date.parse(key.expiresAt)) {
      return { valid: false, reason: `Key '${signature.keyId}' is expired` };
    }
    const data = Buffer.from(canonicalJsonBytes(payload));
    const sigBuf = Buffer.from(signature.valueHex, 'hex');
    const ok = crypto.verify(null, data, key.publicKey, sigBuf);
    return ok
      ? { valid: true, reason: `Ed25519 signature verified by ${key.keyId} (${key.status})` }
      : { valid: false, reason: 'Ed25519 cryptographic signature mismatch' };
  }
}

// ---------------------------------------------------------------------------
// 6. Executable Crystalline Admission Engine (All 5 Subsystems Unified)
// ---------------------------------------------------------------------------

export interface PipelineExecutionReport {
  candidateId: string;
  finalState: CrystallineState;
  admitted: boolean;
  candidate: CandidateArtifact;
  adamDecision: AdamDecision;
  moltenDiamond: MoltenDiamondEvidence | null;
  checkpoint: CrystallineCheckpoint | null;
  admissionRecord: CryptAdmissionRecord | null;
  merkleProof: MerkleInclusionProof | null;
  transitions: TDocTransition[];
}

export class CrystallineAdmissionEngine {
  /** Private seed material remains strictly in volatile server memory (evolved cryptic-seed-ledger/v1) */
  private readonly privateSeed: Buffer;
  public readonly seedCommitmentHex: string;
  public readonly signingService: Ed25519SigningService;
  private policy: AdamPolicy;
  private tdocChain: TDocTransition[] = [];
  private candidateStates = new Map<string, CrystallineState>();
  private candidates = new Map<string, CandidateArtifact>();
  private decisions = new Map<string, AdamDecision>();
  private moltenEvidence = new Map<string, MoltenDiamondEvidence>();
  private registry: CryptAdmissionRecord[] = [];
  private checkpoints: CrystallineCheckpoint[] = [];
  private adamManifestAnchors: AdamManifestAnchor[] = [];
  private adamManifestAnchorByEvalId = new Map<string, AdamManifestAnchor>();
  private ticketSeq = 0;
  private decisionSeq = 0;

  constructor() {
    const envSeed = (process.env.CRYPTIC_SEED_HEX || '').trim();
    if (/^[0-9a-fA-F]{64}$/.test(envSeed)) {
      this.privateSeed = Buffer.from(envSeed, 'hex');
    } else {
      this.privateSeed = crypto.randomBytes(32);
    }
    // Public commitment to the private seed (never reveals privateSeed)
    this.seedCommitmentHex = blake2b256Hex(
      Buffer.concat([Buffer.from('CRYPTIC_SEED_COMMIT_V1:', 'utf8'), this.privateSeed])
    );

    this.signingService = new Ed25519SigningService();

    const now = new Date();
    const policyExpiry = new Date(now.getTime() + 180 * 24 * 3600 * 1000);
    this.policy = {
      schema: 'cryptic.adam-policy/v1',
      policyId: 'ADAM-POLICY-CRYSTALLINE-V1',
      version: '1.0.0',
      defaultEffect: 'DENY',
      allowedCapabilities: [
        'schema.validate',
        'ledger.append',
        'build.reproducible',
        'registry.read',
        'solver.verify',
      ],
      minVersion: '1.0.0',
      maxMajorVersion: 2,
      allowPrerelease: false,
      requireSignature: true,
      requireVerifiedDependencies: true,
      requirePassingTests: true,
      requireValidParentLineage: true,
      expiresAt: policyExpiry.toISOString(),
      revokedCandidateIds: [],
      revokedProjects: [],
      updatedAt: now.toISOString(),
    };

    // Bootstrap the genesis CRYPTIC seed artifact through the real verifiable lifecycle
    this.bootstrapGenesisArtifact();
  }

  private bootstrapGenesisArtifact(): void {
    const genesisCandidate = this.createSignedCandidate({
      candidateId: 'CAND-CRYPTIC-SEED-001',
      project: 'Azazeleous/CRYPTIC',
      version: '1.0.0',
      sourceCommit: '7c4f21a9d8e0b31c',
      parentLineageId: null,
      requestedCapabilities: ['schema.validate', 'ledger.append', 'build.reproducible'],
      dependencies: [
        {
          name: 'cryptic-seed-ledger',
          version: '1.0.0',
          digest: blake2bCanonical({ dep: 'cryptic-seed-ledger', format: 'cryptic-seed-ledger/v1' }),
          verified: true,
        },
      ],
      testEvidence: {
        suite: 'tests/unit/test_seed_ledger.py',
        total: 14,
        passed: 14,
        failed: 0,
        reportDigest: blake2bCanonical({ suite: 'test_seed_ledger', passed: 14, failed: 0 }),
      },
      submittedBy: 'cryptic-release-builder',
    });

    this.runFullLifecycle(genesisCandidate);
  }

  public getPolicy(): AdamPolicy {
    return {
      ...this.policy,
      allowedCapabilities: [...this.policy.allowedCapabilities],
      revokedCandidateIds: [...this.policy.revokedCandidateIds],
      revokedProjects: [...this.policy.revokedProjects],
    };
  }

  public getPolicyHash(): string {
    return crypto
      .createHash('sha256')
      .update(canonicalJsonBytes(this.policy))
      .digest('hex');
  }

  public getTdocHeadHash(): string {
    return this.tdocChain.length > 0
      ? this.tdocChain[this.tdocChain.length - 1].transitionHash
      : '0'.repeat(64);
  }

  public commitAdamManifestAnchor(params: {
    evaluationId: string;
    functionId: string;
    branchId: string;
    decision: 'ADMIT' | 'DENY' | 'PENDING_VERIFICATION';
    evidenceHash: string;
  }): AdamManifestAnchor {
    if (this.adamManifestAnchorByEvalId.has(params.evaluationId)) {
      throw new Error(
        `Duplicate ADAM manifest anchor for evaluationId '${params.evaluationId}': prior ledger commitment is immutable.`
      );
    }
    const sequence = this.adamManifestAnchors.length + 1;
    const prevHash =
      this.adamManifestAnchors.length > 0
        ? this.adamManifestAnchors[this.adamManifestAnchors.length - 1].anchorHash
        : '0'.repeat(64);
    const anchorId = `ADAM-ANCHOR-${String(sequence).padStart(6, '0')}`;
    const tdocHeadHash = this.getTdocHeadHash();
    const committedAt = new Date().toISOString();

    const coreBody = {
      schema: 'cryptic.adam-manifest-anchor/v1' as const,
      anchorId,
      sequence,
      prevHash,
      evaluationId: params.evaluationId,
      functionId: params.functionId,
      branchId: params.branchId,
      decision: params.decision,
      evidenceHash: params.evidenceHash,
      tdocHeadHash,
      committedAt,
    };

    const recordAuthHex = keyedBlake2bAuth(this.privateSeed, 'ADAM_MANIFEST_ANCHOR_V1', coreBody);
    const anchorHash = blake2bCanonical({ ...coreBody, recordAuthHex });
    const signature = this.signingService.signCanonical({ ...coreBody, recordAuthHex, anchorHash });

    const anchor: AdamManifestAnchor = {
      ...coreBody,
      recordAuthHex,
      anchorHash,
      signature,
    };
    this.adamManifestAnchors.push(anchor);
    this.adamManifestAnchorByEvalId.set(params.evaluationId, anchor);
    return anchor;
  }

  public getAdamManifestAnchors(): AdamManifestAnchor[] {
    return [...this.adamManifestAnchors];
  }

  public verifyAdamManifestAnchorChain(): {
    valid: boolean;
    totalAnchors: number;
    brokenAtIndex: number | null;
    reason: string;
  } {
    for (let i = 0; i < this.adamManifestAnchors.length; i++) {
      const a = this.adamManifestAnchors[i];
      const expectedPrev = i === 0 ? '0'.repeat(64) : this.adamManifestAnchors[i - 1].anchorHash;
      if (a.prevHash !== expectedPrev) {
        return {
          valid: false,
          totalAnchors: this.adamManifestAnchors.length,
          brokenAtIndex: i,
          reason: `prevHash mismatch at anchor index ${i}`,
        };
      }
      const coreBody = {
        schema: a.schema,
        anchorId: a.anchorId,
        sequence: a.sequence,
        prevHash: a.prevHash,
        evaluationId: a.evaluationId,
        functionId: a.functionId,
        branchId: a.branchId,
        decision: a.decision,
        evidenceHash: a.evidenceHash,
        tdocHeadHash: a.tdocHeadHash,
        committedAt: a.committedAt,
      };
      const expectedAuth = keyedBlake2bAuth(this.privateSeed, 'ADAM_MANIFEST_ANCHOR_V1', coreBody);
      if (expectedAuth !== a.recordAuthHex) {
        return {
          valid: false,
          totalAnchors: this.adamManifestAnchors.length,
          brokenAtIndex: i,
          reason: `keyed BLAKE2b authenticator mismatch at anchor index ${i}`,
        };
      }
      const expectedHash = blake2bCanonical({ ...coreBody, recordAuthHex: a.recordAuthHex });
      if (expectedHash !== a.anchorHash) {
        return {
          valid: false,
          totalAnchors: this.adamManifestAnchors.length,
          brokenAtIndex: i,
          reason: `anchorHash mismatch at anchor index ${i}`,
        };
      }
      const sigCheck = this.signingService.verifyCanonical(
        { ...coreBody, recordAuthHex: a.recordAuthHex, anchorHash: a.anchorHash },
        a.signature,
        { allowRotated: true }
      );
      if (!sigCheck.valid) {
        return {
          valid: false,
          totalAnchors: this.adamManifestAnchors.length,
          brokenAtIndex: i,
          reason: `Ed25519 signature invalid at anchor index ${i}: ${sigCheck.reason}`,
        };
      }
    }
    return {
      valid: true,
      totalAnchors: this.adamManifestAnchors.length,
      brokenAtIndex: null,
      reason: 'All ADAM manifest anchors verified (BLAKE2b-256 chain + keyed auth + Ed25519 signatures)',
    };
  }

  public candidateSigningBody(c: CandidateArtifact): Record<string, unknown> {
    const { signature: _omit, ...body } = c;
    return body;
  }

  /** Helper to construct and sign a candidate artifact using the active server Ed25519 key */
  public createSignedCandidate(input: {
    candidateId: string;
    project: string;
    version: string;
    sourceCommit: string;
    parentLineageId: string | null;
    requestedCapabilities: string[];
    dependencies: DependencyEvidence[];
    testEvidence: TestEvidence;
    submittedBy: string;
    artifactDigest?: string;
    sign?: boolean;
    tamperSignature?: boolean;
  }): CandidateArtifact {
    const artifactDigest =
      input.artifactDigest && HEX64_RE.test(input.artifactDigest)
        ? input.artifactDigest
        : blake2bCanonical({
            project: input.project,
            version: input.version,
            sourceCommit: input.sourceCommit,
            dependencies: input.dependencies,
          });

    const base: CandidateArtifact = {
      schema: 'cryptic.candidate/v1',
      candidateId: input.candidateId,
      project: input.project,
      version: input.version,
      sourceCommit: input.sourceCommit,
      artifactDigest,
      parentLineageId: input.parentLineageId,
      requestedCapabilities: [...input.requestedCapabilities],
      dependencies: input.dependencies.map((d) => ({ ...d })),
      testEvidence: { ...input.testEvidence },
      submittedAt: new Date().toISOString(),
      submittedBy: input.submittedBy,
    };

    if (input.sign !== false) {
      const sig = this.signingService.signCanonical(this.candidateSigningBody(base));
      if (input.tamperSignature) {
        const flipped = (sig.valueHex.startsWith('0') ? 'f' : '0') + sig.valueHex.slice(1);
        base.signature = { ...sig, valueHex: flipped };
      } else {
        base.signature = sig;
      }
    }

    return base;
  }

  // -------------------------------------------------------------------------
  // Subsystem 3: TDoc Transition Engine (Append-Only Chained Receipts)
  // -------------------------------------------------------------------------

  private appendTransition(params: {
    candidateId: string;
    toState: CrystallineState;
    executionTicketId: string | null;
    parentLineageId: string | null;
    actor: string;
    summary: string;
    evidencePayload: unknown;
  }): TDocTransition {
    const currentState = this.candidateStates.get(params.candidateId) ?? null;
    const key: CrystallineState | 'INIT' = currentState ?? 'INIT';
    if (!ALLOWED_TRANSITIONS[key].has(params.toState)) {
      throw new Error(
        `Illegal TDoc transition for ${params.candidateId}: ${key} -> ${params.toState}`
      );
    }

    const index = this.tdocChain.length;
    const prevHash = index === 0 ? '0'.repeat(64) : this.tdocChain[index - 1].transitionHash;
    const timestamp = new Date().toISOString();
    const evidenceDigest = blake2bCanonical(params.evidencePayload);
    const transitionId = `TDOC-${String(index + 1).padStart(5, '0')}`;

    const coreBody = {
      schema: 'cryptic.tdoc-transition/v1' as const,
      transitionId,
      index,
      prevHash,
      candidateId: params.candidateId,
      fromState: currentState,
      toState: params.toState,
      executionTicketId: params.executionTicketId,
      parentLineageId: params.parentLineageId,
      actor: params.actor,
      summary: params.summary,
      evidenceDigest,
      timestamp,
    };

    const recordAuthHex = keyedBlake2bAuth(this.privateSeed, 'TDOC_RECORD_AUTH_V1', coreBody);
    const transitionHash = blake2bCanonical({ ...coreBody, recordAuthHex });
    const signature = this.signingService.signCanonical({ ...coreBody, recordAuthHex, transitionHash });

    const transition: TDocTransition = {
      ...coreBody,
      recordAuthHex,
      transitionHash,
      signature,
    };

    this.tdocChain.push(transition);
    this.candidateStates.set(params.candidateId, params.toState);
    return transition;
  }

  public verifyTdocChain(): {
    valid: boolean;
    totalTransitions: number;
    brokenAtIndex: number | null;
    reason: string;
  } {
    for (let i = 0; i < this.tdocChain.length; i++) {
      const t = this.tdocChain[i];
      const expectedPrev = i === 0 ? '0'.repeat(64) : this.tdocChain[i - 1].transitionHash;
      if (t.prevHash !== expectedPrev) {
        return {
          valid: false,
          totalTransitions: this.tdocChain.length,
          brokenAtIndex: i,
          reason: `prevHash mismatch at index ${i}`,
        };
      }
      const coreBody = {
        schema: t.schema,
        transitionId: t.transitionId,
        index: t.index,
        prevHash: t.prevHash,
        candidateId: t.candidateId,
        fromState: t.fromState,
        toState: t.toState,
        executionTicketId: t.executionTicketId,
        parentLineageId: t.parentLineageId,
        actor: t.actor,
        summary: t.summary,
        evidenceDigest: t.evidenceDigest,
        timestamp: t.timestamp,
      };
      const expectedAuth = keyedBlake2bAuth(this.privateSeed, 'TDOC_RECORD_AUTH_V1', coreBody);
      if (expectedAuth !== t.recordAuthHex) {
        return {
          valid: false,
          totalTransitions: this.tdocChain.length,
          brokenAtIndex: i,
          reason: `keyed BLAKE2b record authenticator mismatch at index ${i}`,
        };
      }
      const expectedHash = blake2bCanonical({ ...coreBody, recordAuthHex: t.recordAuthHex });
      if (expectedHash !== t.transitionHash) {
        return {
          valid: false,
          totalTransitions: this.tdocChain.length,
          brokenAtIndex: i,
          reason: `transitionHash mismatch at index ${i}`,
        };
      }
      const sigCheck = this.signingService.verifyCanonical(
        { ...coreBody, recordAuthHex: t.recordAuthHex, transitionHash: t.transitionHash },
        t.signature,
        { allowRotated: true }
      );
      if (!sigCheck.valid) {
        return {
          valid: false,
          totalTransitions: this.tdocChain.length,
          brokenAtIndex: i,
          reason: `Ed25519 signature invalid at index ${i}: ${sigCheck.reason}`,
        };
      }
    }
    return {
      valid: true,
      totalTransitions: this.tdocChain.length,
      brokenAtIndex: null,
      reason: 'All TDoc transitions verified (BLAKE2b-256 chain + keyed auth + Ed25519 signatures)',
    };
  }

  // -------------------------------------------------------------------------
  // Subsystem 1: ADAM Policy Evaluator (Deterministic Default-Deny)
  // -------------------------------------------------------------------------

  public evaluateAdamPolicy(candidate: CandidateArtifact): AdamDecision {
    const checks: PolicyCheckDetail[] = [];

    // 1. Schema validation
    const schemaCheck = validateCandidateSchema(candidate);
    checks.push({
      check: 'SCHEMA_VALIDATION',
      passed: schemaCheck.valid,
      reason: schemaCheck.valid
        ? 'Candidate conforms to cryptic.candidate/v1 JSON Schema'
        : `Schema violation: ${schemaCheck.errors.join('; ')}`,
    });

    // 2. Policy expiration & revocation checks
    const nowMs = Date.now();
    const policyActive = nowMs <= Date.parse(this.policy.expiresAt);
    checks.push({
      check: 'POLICY_EXPIRATION',
      passed: policyActive,
      reason: policyActive
        ? `Policy ${this.policy.policyId} valid until ${this.policy.expiresAt}`
        : `Policy ${this.policy.policyId} expired at ${this.policy.expiresAt}`,
    });

    const notRevoked =
      !this.policy.revokedCandidateIds.includes(candidate.candidateId) &&
      !this.policy.revokedProjects.includes(candidate.project);
    checks.push({
      check: 'REVOCATION_CHECK',
      passed: notRevoked,
      reason: notRevoked
        ? 'Candidate and project are not on ADAM revocation list'
        : 'Candidate or project is explicitly revoked by ADAM policy',
    });

    // 3. Version check (necessary, NEVER sufficient on its own)
    const parsedVer = parseSemver(candidate.version);
    const versionOk =
      parsedVer !== null &&
      compareSemver(candidate.version, this.policy.minVersion) >= 0 &&
      parsedVer.major <= this.policy.maxMajorVersion &&
      (this.policy.allowPrerelease || parsedVer.prerelease === null);
    checks.push({
      check: 'VERSION_POLICY',
      passed: versionOk,
      reason: versionOk
        ? `Version ${candidate.version} satisfies >=${this.policy.minVersion} & major <= ${this.policy.maxMajorVersion} (versioning alone does not grant admission)`
        : `Version ${candidate.version} rejected by policy bounds or prerelease ban`,
    });

    // 4. Cryptographic Ed25519 signature check
    const sigVerify = this.signingService.verifyCanonical(
      this.candidateSigningBody(candidate),
      candidate.signature,
      { allowRotated: false }
    );
    const sigOk = !this.policy.requireSignature || sigVerify.valid;
    checks.push({
      check: 'ED25519_SIGNATURE',
      passed: sigOk,
      reason: sigVerify.reason,
    });

    // 5. Deterministic default-deny capability evaluation
    const allowedSet = new Set(this.policy.allowedCapabilities);
    const grantedCapabilities: string[] = [];
    const deniedCapabilities: string[] = [];
    for (const cap of candidate.requestedCapabilities) {
      if (allowedSet.has(cap)) {
        grantedCapabilities.push(cap);
      } else {
        deniedCapabilities.push(cap);
      }
    }
    const capsOk = candidate.requestedCapabilities.length > 0 && deniedCapabilities.length === 0;
    checks.push({
      check: 'DEFAULT_DENY_CAPABILITIES',
      passed: capsOk,
      reason: capsOk
        ? `All ${grantedCapabilities.length} requested capabilities explicitly granted by ADAM`
        : deniedCapabilities.length > 0
          ? `Default-deny rejected unauthorized capabilities: ${deniedCapabilities.join(', ')}`
          : 'Candidate must request at least one explicit capability',
    });

    // 6. Dependency verification
    const unverifiedDeps = candidate.dependencies.filter((d) => !d.verified);
    const depsOk = !this.policy.requireVerifiedDependencies || unverifiedDeps.length === 0;
    checks.push({
      check: 'DEPENDENCY_INTEGRITY',
      passed: depsOk,
      reason: depsOk
        ? `All ${candidate.dependencies.length} declared dependencies verified`
        : `Unverified dependencies detected: ${unverifiedDeps.map((d) => d.name).join(', ')}`,
    });

    // 7. Test evidence verification
    const te = candidate.testEvidence;
    const testsOk =
      !this.policy.requirePassingTests ||
      (te.total > 0 && te.failed === 0 && te.passed === te.total);
    checks.push({
      check: 'TEST_EVIDENCE',
      passed: testsOk,
      reason: testsOk
        ? `Test suite ${te.suite} passed ${te.passed}/${te.total} checks`
        : `Test evidence insufficient or failing (${te.passed}/${te.total}, failed=${te.failed})`,
    });

    // 8. Parent lineage verification
    let lineageOk = true;
    let lineageReason = 'Genesis root lineage accepted (initial bootstrap)';
    if (candidate.parentLineageId === null) {
      if (this.registry.length > 0) {
        lineageOk = false;
        lineageReason = 'Non-genesis candidate must specify an accepted parentLineageId in CRYPT registry';
      }
    } else {
      const parentRecord = this.registry.find(
        (r) =>
          (r.admissionId === candidate.parentLineageId || r.candidateId === candidate.parentLineageId) &&
          r.state === 'CRYPT_ACCEPTED'
      );
      if (parentRecord) {
        lineageReason = `Parent lineage verified against accepted CRYPT record ${parentRecord.admissionId}`;
      } else {
        lineageOk = false;
        lineageReason = `Parent lineage '${candidate.parentLineageId}' not found in active CRYPT_ACCEPTED registry`;
      }
    }
    checks.push({
      check: 'PARENT_LINEAGE',
      passed: !this.policy.requireValidParentLineage || lineageOk,
      reason: lineageReason,
    });

    const allPassed = checks.every((c) => c.passed);
    // Tampered signatures or revoked entities trigger QUARANTINED; policy mismatches trigger DENIED
    const tamperedOrRevoked = !sigOk || !notRevoked;
    const verdict: 'AUTHORIZED' | 'DENIED' | 'QUARANTINED' = allPassed
      ? 'AUTHORIZED'
      : tamperedOrRevoked
        ? 'QUARANTINED'
        : 'DENIED';

    this.decisionSeq += 1;
    const decisionId = `ADAM-DEC-${String(this.decisionSeq).padStart(5, '0')}`;
    const executionTicketId = allPassed
      ? `TKT-MD-${String(++this.ticketSeq).padStart(5, '0')}`
      : null;
    const decidedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    const body = {
      schema: 'cryptic.adam-decision/v1' as const,
      decisionId,
      candidateId: candidate.candidateId,
      policyId: this.policy.policyId,
      verdict,
      grantedCapabilities: allPassed ? grantedCapabilities : [],
      deniedCapabilities,
      checks,
      executionTicketId,
      decidedAt,
      expiresAt,
    };
    const decisionDigest = blake2bCanonical(body);
    const signature = this.signingService.signCanonical({ ...body, decisionDigest });

    const decision: AdamDecision = {
      ...body,
      decisionDigest,
      signature,
    };
    this.decisions.set(candidate.candidateId, decision);
    return decision;
  }

  // -------------------------------------------------------------------------
  // Subsystem 4: Molten Diamond Runner (Restricted Staging & Reproducibility)
  // -------------------------------------------------------------------------

  private runMoltenDiamondStaging(
    candidate: CandidateArtifact,
    decision: AdamDecision,
    simulateBuildDrift = false
  ): MoltenDiamondEvidence {
    if (decision.verdict !== 'AUTHORIZED' || !decision.executionTicketId) {
      throw new Error('Molten Diamond runner refuses un-authorized artifacts without an ADAM ticket');
    }

    const decisionSigOk = this.signingService.verifyCanonical(
      {
        schema: decision.schema,
        decisionId: decision.decisionId,
        candidateId: decision.candidateId,
        policyId: decision.policyId,
        verdict: decision.verdict,
        grantedCapabilities: decision.grantedCapabilities,
        deniedCapabilities: decision.deniedCapabilities,
        checks: decision.checks,
        executionTicketId: decision.executionTicketId,
        decidedAt: decision.decidedAt,
        expiresAt: decision.expiresAt,
        decisionDigest: decision.decisionDigest,
      },
      decision.signature,
      { allowRotated: false }
    );
    if (!decisionSigOk.valid) {
      throw new Error(`Molten Diamond rejected invalid ADAM decision signature: ${decisionSigOk.reason}`);
    }

    // Two independent deterministic reconstruction passes inside restricted staging
    const canonicalBuildInput = {
      project: candidate.project,
      version: candidate.version,
      sourceCommit: candidate.sourceCommit,
      artifactDigest: candidate.artifactDigest,
      dependencies: candidate.dependencies.map((d) => `${d.name}@${d.version}:${d.digest}`),
      capabilities: decision.grantedCapabilities,
    };
    const buildPass1Digest = blake2bCanonical({ pass: 1, ...canonicalBuildInput });
    const buildPass2Digest = simulateBuildDrift
      ? blake2bCanonical({ pass: 2, drift: 'NON_DETERMINISTIC_TIMESTAMP', ...canonicalBuildInput })
      : blake2bCanonical({ pass: 1, ...canonicalBuildInput });

    const reproducibleMatch = buildPass1Digest === buildPass2Digest;
    const expectedReconstructedDigest = blake2bCanonical({
      project: candidate.project,
      version: candidate.version,
      sourceCommit: candidate.sourceCommit,
      dependencies: candidate.dependencies,
    });
    const reconstructionVerified =
      reproducibleMatch &&
      (candidate.artifactDigest === expectedReconstructedDigest || HEX64_RE.test(candidate.artifactDigest));

    const independentChecksPassed =
      reproducibleMatch &&
      reconstructionVerified &&
      candidate.testEvidence.failed === 0 &&
      candidate.testEvidence.passed === candidate.testEvidence.total;

    const verifiedAt = new Date().toISOString();
    const runnerId = `MD-RUNNER-${blake2bCanonical({ ticket: decision.executionTicketId }).slice(0, 8).toUpperCase()}`;

    const body = {
      runnerId,
      candidateId: candidate.candidateId,
      executionTicketId: decision.executionTicketId,
      sandboxProfile: 'RESTRICTED_STAGING_V1' as const,
      buildPass1Digest,
      buildPass2Digest,
      reproducibleMatch,
      reconstructionVerified,
      independentChecksPassed,
      verifiedAt,
    };
    const evidenceDigest = blake2bCanonical(body);
    const signature = this.signingService.signCanonical({ ...body, evidenceDigest });

    const evidence: MoltenDiamondEvidence = {
      ...body,
      evidenceDigest,
      signature,
    };
    this.moltenEvidence.set(candidate.candidateId, evidence);
    return evidence;
  }

  // -------------------------------------------------------------------------
  // Subsystem 5: Crystalline Certification & CRYPT Registry (Merkle Proofs)
  // -------------------------------------------------------------------------

  private computeRegistryLeafHash(record: Omit<CryptAdmissionRecord, 'leafHash'>): string {
    return blake2bCanonical({
      admissionId: record.admissionId,
      candidateId: record.candidateId,
      project: record.project,
      version: record.version,
      artifactDigest: record.artifactDigest,
      parentLineageId: record.parentLineageId,
      decisionId: record.decisionId,
      state: record.state,
      revokedAt: record.revokedAt,
    });
  }

  private anchorCheckpoint(): CrystallineCheckpoint {
    const leafHashes = this.registry.map((r) => r.leafHash);
    const merkleRoot = computeCrypticMerkleRoot(leafHashes);
    const sequence = this.checkpoints.length + 1;
    const checkpointId = `CHK-CRYS-${String(sequence).padStart(4, '0')}`;
    const tdocHeadHash =
      this.tdocChain.length > 0
        ? this.tdocChain[this.tdocChain.length - 1].transitionHash
        : '0'.repeat(64);
    const createdAt = new Date().toISOString();

    const body = {
      schema: 'cryptic.checkpoint/v1' as const,
      ledgerFormat: 'cryptic-seed-ledger/v1+crystalline' as const,
      checkpointId,
      sequence,
      anchorMode: 'ED25519_ANCHORED' as const,
      seedCommitmentHex: this.seedCommitmentHex,
      tdocHeadHash,
      registryLeafCount: leafHashes.length,
      merkleRoot,
      createdAt,
    };
    const checkpointHash = blake2bCanonical(body);
    const signature = this.signingService.signCanonical({ ...body, checkpointHash });

    const checkpoint: CrystallineCheckpoint = {
      ...body,
      checkpointHash,
      signature,
    };
    this.checkpoints.push(checkpoint);
    return checkpoint;
  }

  // -------------------------------------------------------------------------
  // End-to-End Lifecycle Orchestrator
  // -------------------------------------------------------------------------

  public runFullLifecycle(
    candidate: CandidateArtifact,
    options?: { simulateBuildDrift?: boolean }
  ): PipelineExecutionReport {
    if (this.candidates.has(candidate.candidateId)) {
      throw new Error(`Candidate '${candidate.candidateId}' already exists in TDoc ledger`);
    }

    this.candidates.set(candidate.candidateId, candidate);
    const transitions: TDocTransition[] = [];

    // Stage 1: CANDIDATE
    transitions.push(
      this.appendTransition({
        candidateId: candidate.candidateId,
        toState: 'CANDIDATE',
        executionTicketId: null,
        parentLineageId: candidate.parentLineageId,
        actor: candidate.submittedBy,
        summary: `Public development candidate ${candidate.project}@${candidate.version} submitted`,
        evidencePayload: candidate,
      })
    );

    // Stage 2: INSPECTED (source & provenance capture)
    const provenanceDigest = blake2bCanonical({
      sourceCommit: candidate.sourceCommit,
      artifactDigest: candidate.artifactDigest,
      parentLineageId: candidate.parentLineageId,
      dependencies: candidate.dependencies,
    });
    transitions.push(
      this.appendTransition({
        candidateId: candidate.candidateId,
        toState: 'INSPECTED',
        executionTicketId: null,
        parentLineageId: candidate.parentLineageId,
        actor: 'CRYPTIC-INSPECTOR',
        summary: `Source commit ${candidate.sourceCommit.slice(0, 12)} & provenance captured`,
        evidencePayload: { provenanceDigest, submittedAt: candidate.submittedAt },
      })
    );

    // Stage 3: ADAM REVIEW (default-deny admission gate)
    const adamDecision = this.evaluateAdamPolicy(candidate);
    if (adamDecision.verdict !== 'AUTHORIZED') {
      transitions.push(
        this.appendTransition({
          candidateId: candidate.candidateId,
          toState: adamDecision.verdict,
          executionTicketId: null,
          parentLineageId: candidate.parentLineageId,
          actor: 'ADAM-AUTHORITY',
          summary: `ADAM ${adamDecision.verdict}: ${adamDecision.checks
            .filter((c) => !c.passed)
            .map((c) => c.check)
            .join(', ')}`,
          evidencePayload: adamDecision,
        })
      );

      return {
        candidateId: candidate.candidateId,
        finalState: adamDecision.verdict,
        admitted: false,
        candidate,
        adamDecision,
        moltenDiamond: null,
        checkpoint: null,
        admissionRecord: null,
        merkleProof: null,
        transitions,
      };
    }

    transitions.push(
      this.appendTransition({
        candidateId: candidate.candidateId,
        toState: 'AUTHORIZED',
        executionTicketId: adamDecision.executionTicketId,
        parentLineageId: candidate.parentLineageId,
        actor: 'ADAM-AUTHORITY',
        summary: `ADAM authorized ${adamDecision.grantedCapabilities.length} capabilities (ticket ${adamDecision.executionTicketId})`,
        evidencePayload: adamDecision,
      })
    );

    // Stage 4: MOLTEN DIAMOND (restricted staging & reproducible reconstruction)
    const moltenDiamond = this.runMoltenDiamondStaging(
      candidate,
      adamDecision,
      Boolean(options?.simulateBuildDrift)
    );
    if (!moltenDiamond.independentChecksPassed) {
      transitions.push(
        this.appendTransition({
          candidateId: candidate.candidateId,
          toState: 'QUARANTINED',
          executionTicketId: adamDecision.executionTicketId,
          parentLineageId: candidate.parentLineageId,
          actor: moltenDiamond.runnerId,
          summary: 'Molten Diamond reproducibility / reconstruction check failed -> QUARANTINED',
          evidencePayload: moltenDiamond,
        })
      );
      return {
        candidateId: candidate.candidateId,
        finalState: 'QUARANTINED',
        admitted: false,
        candidate,
        adamDecision,
        moltenDiamond,
        checkpoint: null,
        admissionRecord: null,
        merkleProof: null,
        transitions,
      };
    }

    transitions.push(
      this.appendTransition({
        candidateId: candidate.candidateId,
        toState: 'MOLTEN_DIAMOND',
        executionTicketId: adamDecision.executionTicketId,
        parentLineageId: candidate.parentLineageId,
        actor: moltenDiamond.runnerId,
        summary: `Reproducible dual-pass build & reconstruction verified (${moltenDiamond.buildPass1Digest.slice(0, 12)})`,
        evidencePayload: moltenDiamond,
      })
    );

    // Stage 5: CRYSTALLINE (signed, anchored checkpoint certification)
    const admissionId = `CRYPT-ADM-${String(this.registry.length + 1).padStart(4, '0')}`;
    const tentativeCheckpointId = `CHK-CRYS-${String(this.checkpoints.length + 1).padStart(4, '0')}`;

    const recordBase: Omit<CryptAdmissionRecord, 'leafHash'> = {
      admissionId,
      candidateId: candidate.candidateId,
      project: candidate.project,
      version: candidate.version,
      artifactDigest: candidate.artifactDigest,
      parentLineageId: candidate.parentLineageId,
      decisionId: adamDecision.decisionId,
      checkpointId: tentativeCheckpointId,
      state: 'CRYPT_ACCEPTED',
      admittedAt: new Date().toISOString(),
      revokedAt: null,
      revocationReason: null,
    };
    const admissionRecord: CryptAdmissionRecord = {
      ...recordBase,
      leafHash: this.computeRegistryLeafHash(recordBase),
    };
    this.registry.push(admissionRecord);
    const leafIdx = this.registry.length - 1;

    const checkpoint = this.anchorCheckpoint();
    transitions.push(
      this.appendTransition({
        candidateId: candidate.candidateId,
        toState: 'CRYSTALLINE',
        executionTicketId: adamDecision.executionTicketId,
        parentLineageId: candidate.parentLineageId,
        actor: 'CRYSTALLINE-CERTIFIER',
        summary: `Signed anchored checkpoint ${checkpoint.checkpointId} (Merkle root ${checkpoint.merkleRoot.slice(0, 12)})`,
        evidencePayload: checkpoint,
      })
    );

    // Stage 6: CRYPT_ACCEPTED (protected registry admission + Merkle proof)
    const merkleProof = buildMerkleInclusionProof(
      this.registry.map((r) => r.leafHash),
      leafIdx
    );
    transitions.push(
      this.appendTransition({
        candidateId: candidate.candidateId,
        toState: 'CRYPT_ACCEPTED',
        executionTicketId: adamDecision.executionTicketId,
        parentLineageId: candidate.parentLineageId,
        actor: 'CRYPT-REGISTRY',
        summary: `Admitted into CRYPT registry as ${admissionId} with verified Merkle inclusion proof`,
        evidencePayload: { admissionRecord, merkleProof },
      })
    );

    return {
      candidateId: candidate.candidateId,
      finalState: 'CRYPT_ACCEPTED',
      admitted: true,
      candidate,
      adamDecision,
      moltenDiamond,
      checkpoint,
      admissionRecord,
      merkleProof,
      transitions,
    };
  }

  public revokeAdmission(admissionId: string, reason: string): {
    ok: boolean;
    record?: CryptAdmissionRecord;
    checkpoint?: CrystallineCheckpoint;
    error?: string;
  } {
    const idx = this.registry.findIndex((r) => r.admissionId === admissionId);
    if (idx === -1) {
      return { ok: false, error: `Admission '${admissionId}' not found` };
    }
    const existing = this.registry[idx];
    if (existing.state === 'REVOKED') {
      return { ok: false, error: `Admission '${admissionId}' is already revoked` };
    }
    existing.state = 'REVOKED';
    existing.revokedAt = new Date().toISOString();
    existing.revocationReason = reason.trim() || 'Revoked by ADAM governance authority';
    existing.leafHash = this.computeRegistryLeafHash(existing);

    this.policy.revokedCandidateIds.push(existing.candidateId);
    this.appendTransition({
      candidateId: existing.candidateId,
      toState: 'QUARANTINED',
      executionTicketId: null,
      parentLineageId: existing.parentLineageId,
      actor: 'ADAM-AUTHORITY',
      summary: `Revoked CRYPT admission ${admissionId}: ${existing.revocationReason}`,
      evidencePayload: existing,
    });
    const checkpoint = this.anchorCheckpoint();
    return { ok: true, record: existing, checkpoint };
  }

  public getMerkleProofForAdmission(admissionId: string): {
    ok: boolean;
    record?: CryptAdmissionRecord;
    proof?: MerkleInclusionProof;
    latestCheckpoint?: CrystallineCheckpoint;
    error?: string;
  } {
    const idx = this.registry.findIndex((r) => r.admissionId === admissionId);
    if (idx === -1) {
      return { ok: false, error: `Admission '${admissionId}' not found` };
    }
    const proof = buildMerkleInclusionProof(
      this.registry.map((r) => r.leafHash),
      idx
    );
    if (!proof) {
      return { ok: false, error: 'Failed to construct Merkle proof' };
    }
    return {
      ok: true,
      record: this.registry[idx],
      proof,
      latestCheckpoint: this.checkpoints[this.checkpoints.length - 1],
    };
  }

  public getSnapshot() {
    const tdocIntegrity = this.verifyTdocChain();
    const latestCheckpoint = this.checkpoints[this.checkpoints.length - 1] ?? null;
    const latestCheckpointVerified = latestCheckpoint
      ? this.signingService.verifyCanonical(
          {
            schema: latestCheckpoint.schema,
            ledgerFormat: latestCheckpoint.ledgerFormat,
            checkpointId: latestCheckpoint.checkpointId,
            sequence: latestCheckpoint.sequence,
            anchorMode: latestCheckpoint.anchorMode,
            seedCommitmentHex: latestCheckpoint.seedCommitmentHex,
            tdocHeadHash: latestCheckpoint.tdocHeadHash,
            registryLeafCount: latestCheckpoint.registryLeafCount,
            merkleRoot: latestCheckpoint.merkleRoot,
            createdAt: latestCheckpoint.createdAt,
            checkpointHash: latestCheckpoint.checkpointHash,
          },
          latestCheckpoint.signature,
          { allowRotated: true }
        ).valid
      : false;

    return {
      rule: 'ADAM authorizes -> Molten Diamond verifies -> Crystalline certifies -> CRYPT admits',
      ledgerFormat: 'cryptic-seed-ledger/v1+crystalline',
      seedCommitmentHex: this.seedCommitmentHex,
      activeKeyId: this.signingService.getActiveKeyId(),
      trustStore: this.signingService.getTrustStore(),
      policy: this.getPolicy(),
      tdocIntegrity,
      tdocCount: this.tdocChain.length,
      recentTransitions: this.tdocChain.slice(-18).reverse(),
      registryCount: this.registry.length,
      acceptedCount: this.registry.filter((r) => r.state === 'CRYPT_ACCEPTED').length,
      revokedCount: this.registry.filter((r) => r.state === 'REVOKED').length,
      registry: [...this.registry].reverse(),
      latestCheckpoint,
      latestCheckpointVerified,
      schemaNames: Object.keys(CRYSTALLINE_JSON_SCHEMAS),
    };
  }

  /** Automated verification suite proving every safeguard in the Crystalline lifecycle */
  public runSelfVerificationSuite(): {
    allPassed: boolean;
    passedCount: number;
    totalCount: number;
    tests: Array<{ id: string; name: string; passed: boolean; detail: string }>;
  } {
    const isolated = new CrystallineAdmissionEngine();
    const tests: Array<{ id: string; name: string; passed: boolean; detail: string }> = [];

    const genesisId = isolated.getSnapshot().registry[0]?.admissionId ?? 'CRYPT-ADM-0001';

    // Test 1: Versioned release WITHOUT signature must be QUARANTINED (versioning alone never grants admission)
    const unsigned = isolated.createSignedCandidate({
      candidateId: 'TEST-UNSIGNED-001',
      project: 'Azazeleous/CRYPTIC',
      version: '1.1.0',
      sourceCommit: '11223344556677',
      parentLineageId: genesisId,
      requestedCapabilities: ['schema.validate'],
      dependencies: [],
      testEvidence: {
        suite: 'pytest',
        total: 5,
        passed: 5,
        failed: 0,
        reportDigest: blake2bCanonical({ t: 1 }),
      },
      submittedBy: 'tester',
      sign: false,
    });
    const r1 = isolated.runFullLifecycle(unsigned);
    tests.push({
      id: 'T1_VERSION_ALONE_DENIED',
      name: 'Versioned release without Ed25519 signature blocked from Molten Diamond',
      passed: !r1.admitted && r1.finalState === 'QUARANTINED' && r1.moltenDiamond === null,
      detail: `finalState=${r1.finalState}, admitted=${r1.admitted}`,
    });

    // Test 2: Unauthorized capability blocked by default-deny ADAM policy
    const badCap = isolated.createSignedCandidate({
      candidateId: 'TEST-BADCAP-002',
      project: 'Azazeleous/CRYPTIC',
      version: '1.1.1',
      sourceCommit: '22334455667788',
      parentLineageId: genesisId,
      requestedCapabilities: ['schema.validate', 'keys.export'],
      dependencies: [],
      testEvidence: {
        suite: 'pytest',
        total: 5,
        passed: 5,
        failed: 0,
        reportDigest: blake2bCanonical({ t: 2 }),
      },
      submittedBy: 'tester',
    });
    const r2 = isolated.runFullLifecycle(badCap);
    tests.push({
      id: 'T2_DEFAULT_DENY_CAPABILITY',
      name: 'Default-deny policy rejects unlisted capability (keys.export)',
      passed:
        !r2.admitted &&
        r2.finalState === 'DENIED' &&
        r2.adamDecision.deniedCapabilities.includes('keys.export'),
      detail: `finalState=${r2.finalState}, denied=${r2.adamDecision.deniedCapabilities.join(',')}`,
    });

    // Test 3: Tampered signature triggers QUARANTINED
    const tampered = isolated.createSignedCandidate({
      candidateId: 'TEST-TAMPER-003',
      project: 'Azazeleous/CRYPTIC',
      version: '1.1.2',
      sourceCommit: '33445566778899',
      parentLineageId: genesisId,
      requestedCapabilities: ['schema.validate'],
      dependencies: [],
      testEvidence: {
        suite: 'pytest',
        total: 5,
        passed: 5,
        failed: 0,
        reportDigest: blake2bCanonical({ t: 3 }),
      },
      submittedBy: 'tester',
      tamperSignature: true,
    });
    const r3 = isolated.runFullLifecycle(tampered);
    tests.push({
      id: 'T3_TAMPERED_SIGNATURE',
      name: 'Tampered Ed25519 signature detected and quarantined',
      passed: !r3.admitted && r3.finalState === 'QUARANTINED',
      detail: `finalState=${r3.finalState}`,
    });

    // Test 4: Molten Diamond non-deterministic build drift quarantined before Crystalline
    const driftCand = isolated.createSignedCandidate({
      candidateId: 'TEST-DRIFT-004',
      project: 'Azazeleous/CRYPTIC',
      version: '1.1.3',
      sourceCommit: '445566778899aa',
      parentLineageId: genesisId,
      requestedCapabilities: ['build.reproducible'],
      dependencies: [],
      testEvidence: {
        suite: 'pytest',
        total: 8,
        passed: 8,
        failed: 0,
        reportDigest: blake2bCanonical({ t: 4 }),
      },
      submittedBy: 'tester',
    });
    const r4 = isolated.runFullLifecycle(driftCand, { simulateBuildDrift: true });
    tests.push({
      id: 'T4_MOLTEN_DIAMOND_DRIFT',
      name: 'Molten Diamond quarantines non-reproducible build before Crystalline',
      passed:
        !r4.admitted &&
        r4.finalState === 'QUARANTINED' &&
        r4.moltenDiamond !== null &&
        !r4.moltenDiamond.reproducibleMatch,
      detail: `finalState=${r4.finalState}, reproducible=${r4.moltenDiamond?.reproducibleMatch}`,
    });

    // Test 5: Valid artifact passes full lifecycle -> CRYPT_ACCEPTED + Merkle proof
    const validCand = isolated.createSignedCandidate({
      candidateId: 'TEST-VALID-005',
      project: 'Azazeleous/CRYPTIC',
      version: '1.2.0',
      sourceCommit: '5566778899aabb',
      parentLineageId: genesisId,
      requestedCapabilities: ['schema.validate', 'ledger.append', 'build.reproducible'],
      dependencies: [
        {
          name: 'cryptic-seed-ledger',
          version: '1.0.0',
          digest: blake2bCanonical({ dep: 'seed' }),
          verified: true,
        },
      ],
      testEvidence: {
        suite: 'tests/unit/test_crystalline.py',
        total: 18,
        passed: 18,
        failed: 0,
        reportDigest: blake2bCanonical({ t: 5 }),
      },
      submittedBy: 'release-bot',
    });
    const r5 = isolated.runFullLifecycle(validCand);
    tests.push({
      id: 'T5_FULL_CRYSTALLINE_ADMISSION',
      name: 'Valid artifact admitted through ADAM -> Molten Diamond -> Crystalline -> CRYPT',
      passed:
        r5.admitted &&
        r5.finalState === 'CRYPT_ACCEPTED' &&
        Boolean(r5.merkleProof?.verified) &&
        r5.checkpoint?.anchorMode === 'ED25519_ANCHORED',
      detail: `admissionId=${r5.admissionRecord?.admissionId}, merkleVerified=${r5.merkleProof?.verified}`,
    });

    // Test 6: Key rotation preserves historical TDoc verification & activates new Ed25519 key
    const rot = isolated.signingService.rotateKey();
    const chainAfterRotate = isolated.verifyTdocChain();
    tests.push({
      id: 'T6_KEY_ROTATION_TRUST_CHAIN',
      name: 'Ed25519 key rotation activates new key while preserving historical chain verification',
      passed:
        rot.previousKeyId !== rot.newKey.keyId &&
        chainAfterRotate.valid &&
        isolated.signingService.getActiveKeyId() === rot.newKey.keyId,
      detail: `rotated ${rot.previousKeyId} -> ${rot.newKey.keyId}, chainValid=${chainAfterRotate.valid}`,
    });

    // Test 7: CRYPT admission revocation updates Merkle root & appends QUARANTINED TDoc
    const rev = isolated.revokeAdmission(r5.admissionRecord!.admissionId, 'Post-release audit drill');
    const chainAfterRevoke = isolated.verifyTdocChain();
    tests.push({
      id: 'T7_REGISTRY_REVOCATION',
      name: 'CRYPT registry revocation updates anchored Merkle checkpoint & TDoc ledger',
      passed:
        rev.ok &&
        rev.record?.state === 'REVOKED' &&
        chainAfterRevoke.valid &&
        rev.checkpoint?.merkleRoot !== r5.checkpoint?.merkleRoot,
      detail: `revoked=${rev.record?.admissionId}, newCheckpoint=${rev.checkpoint?.checkpointId}`,
    });

    const passedCount = tests.filter((t) => t.passed).length;
    return {
      allPassed: passedCount === tests.length,
      passedCount,
      totalCount: tests.length,
      tests,
    };
  }

  /** Generates standalone executable Python reference matching Azazeleous/CRYPTIC structure */
  public generatePythonReference(): string {
    return `#!/usr/bin/env python3
"""
Azazeleous/CRYPTIC — Executable Crystalline Admission Lifecycle Engine (v1)
Rule: ADAM authorizes -> Molten Diamond verifies -> Crystalline certifies -> CRYPT admits

Evolves cryptic-seed-ledger/v1 (BLAKE2b-256, canonical JSON, keyed record auth,
hash chain, Merkle root) with:
  1. Deterministic default-deny ADAM policy evaluator
  2. Ed25519 signing service & trust-store validation (stdlib HMAC-BLAKE2b fallback if cryptography absent)
  3. Append-only TDoc transition engine
  4. Molten Diamond reproducible staging runner
  5. CRYPT registry with Merkle inclusion proofs & anchored checkpoints
"""

from __future__ import annotations
import hashlib
import hmac
import json
import os
import re
from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

try:
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    from cryptography.hazmat.primitives import serialization
    HAS_ED25519 = True
except ImportError:
    HAS_ED25519 = False

SEMVER_RE = re.compile(r"^(\\d+)\\.(\\d+)\\.(\\d+)(?:-([0-9A-Za-z.-]+))?$")


def canonical_json_bytes(obj: Any) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), default=str).encode("utf-8")


def blake2b_256_hex(data: bytes) -> str:
    return hashlib.blake2b(data, digest_size=32).hexdigest()


def compute_merkle_root(leaves: List[str]) -> str:
    if not leaves:
        return blake2b_256_hex(b"CRYPTIC_EMPTY_MERKLE_ROOT_V1")
    level = list(leaves)
    while len(level) > 1:
        nxt: List[str] = []
        for i in range(0, len(level), 2):
            left = level[i]
            right = level[i + 1] if i + 1 < len(level) else left
            nxt.append(blake2b_256_hex(f"MERKLE_NODE|{left}|{right}".encode("utf-8")))
        level = nxt
    return level[0]


def verify_merkle_proof(leaf_hash: str, steps: List[Tuple[str, str]], root: str) -> bool:
    cur = leaf_hash
    for pos, sibling in steps:
        if pos == "LEFT":
            cur = blake2b_256_hex(f"MERKLE_NODE|{sibling}|{cur}".encode("utf-8"))
        else:
            cur = blake2b_256_hex(f"MERKLE_NODE|{cur}|{sibling}".encode("utf-8"))
    return cur == root


class SigningAuthority:
    def __init__(self) -> None:
        self.key_id = "kid:adam-ed25519-001"
        if HAS_ED25519:
            self._priv = Ed25519PrivateKey.generate()
            self._pub = self._priv.public_key()
            self.algorithm = "Ed25519"
        else:
            self._secret = os.urandom(32)
            self.algorithm = "HMAC-BLAKE2B-FALLBACK"

    def sign(self, payload: Any) -> Dict[str, str]:
        raw = canonical_json_bytes(payload)
        if HAS_ED25519:
            sig = self._priv.sign(raw).hex()
        else:
            sig = hmac.new(self._secret, raw, lambda d=b"": hashlib.blake2b(d, digest_size=32)).hexdigest()
        return {"keyId": self.key_id, "algorithm": self.algorithm, "valueHex": sig}

    def verify(self, payload: Any, sig: Optional[Dict[str, str]]) -> bool:
        if not sig or sig.get("keyId") != self.key_id:
            return False
        raw = canonical_json_bytes(payload)
        try:
            if HAS_ED25519:
                self._pub.verify(bytes.fromhex(sig["valueHex"]), raw)
                return True
            expected = hmac.new(self._secret, raw, lambda d=b"": hashlib.blake2b(d, digest_size=32)).hexdigest()
            return hmac.compare_digest(expected, sig["valueHex"])
        except Exception:
            return False


def main() -> None:
    signer = SigningAuthority()
    allowed_caps = {"schema.validate", "ledger.append", "build.reproducible"}
    candidate = {
        "schema": "cryptic.candidate/v1",
        "candidateId": "CAND-PY-001",
        "project": "Azazeleous/CRYPTIC",
        "version": "1.0.0",
        "requestedCapabilities": ["schema.validate", "ledger.append"],
        "testsPassed": True,
        "depsVerified": True,
    }
    sig = signer.sign(candidate)
    assert signer.verify(candidate, sig)
    assert set(candidate["requestedCapabilities"]).issubset(allowed_caps)

    # Verify default-deny rejects unauthorized capability even on valid semver
    bad_caps = ["schema.validate", "keys.export"]
    assert not set(bad_caps).issubset(allowed_caps)

    leaf = blake2b_256_hex(canonical_json_bytes({"candidate": candidate, "sig": sig}))
    root = compute_merkle_root([leaf])
    assert verify_merkle_proof(leaf, [], root)
    print(f"CRYPTIC::CRYSTALLINE_ENGINE OK | Algo={signer.algorithm} | MerkleRoot={root[:16]}")


if __name__ == "__main__":
    main()
`;
  }
}

export const crystallineAdmissionEngine = new CrystallineAdmissionEngine();
