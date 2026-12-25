/**
 * ADAM Evidence Bridge & Integrated GAIA / NEXUS / ANIMA Stack — v1.0
 *
 * Collects live host/runtime observations and operational provider attestations,
 * validates cryptographic evidence bindings, persists hash-chained ANIMA ledger
 * records on disk, and enforces fail-closed admission across all 5 predicates.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CreedAdmittanceService,
  creedAdmittanceService,
  DuplicateEvaluationIdError,
  type AdamAdmissionDecision,
  type CanonicalPredicateStatus,
  type OperationCategory,
} from './creedAdmittance.ts';
import {
  CrystallineAdmissionEngine,
  crystallineAdmissionEngine,
} from './crystallineAdmissionEngine.ts';
import {
  ADAM_AUTHORITY_NUMERAL,
  ADAM_MANIFEST_TDOC,
  AdamManifestRegistry,
  adamManifestRegistry,
  evaluateGodNetworkGate,
  sha256Canonical,
  type AdamGateAdmissionManifest,
  type AuthorizationEvidenceInput,
  type CapacityProviderOverrides,
  type ExecutionBoundaryInput,
  type ProvenancePrivacyInput,
  type VerificationEvidenceInput,
} from './adamGateAdmissionManifest.ts';

export type EvidenceStatus = 'PASS' | 'FAIL' | 'NOT_VERIFIED';
export type AdmissionDecision = 'ADMIT' | 'DENY' | 'PENDING_VERIFICATION';
export type EvidencePredicateName =
  | 'AUTHORIZATION'
  | 'CAPACITY'
  | 'VERIFICATION'
  | 'BOUNDARY'
  | 'PROVENANCE_PRIVACY';

// ---------------------------------------------------------------------------
// Core Evidence Bridge Types & Standalone Helpers (used by bridge tests)
// ---------------------------------------------------------------------------

export interface RuntimeCapacityEvidence {
  measuredAt: string;
  source: 'node-runtime';
  platform: string;
  architecture: string;
  cpuCount: number;
  loadAverage1m: number | null;
  loadPerCpu: number | null;
  freeMemMB: number | null;
  processRssMB: number | null;
  vaultPath: string;
  vaultFreeMB: number | null;
  workerSlotsFree: null;
  entropyBits: null;
  writeQuotaRemaining: null;
  unavailableMeasurements: string[];
  evidenceHash: string;
}

export interface PredicateEvidenceStatus {
  status: EvidenceStatus;
  reportedState: 'PASS' | 'INCOMPLETE' | 'FAIL' | 'NOT_VERIFIED';
  reason: string;
  evidenceReference: {
    source: string | null;
    evidenceHash: string | null;
    observedAt: string | null;
    verifier: string | null;
  };
}

export interface AdmissionPredicateStatuses {
  authorization: EvidenceStatus;
  capacity: EvidenceStatus;
  verification: EvidenceStatus;
  boundary: EvidenceStatus;
  provenancePrivacy: EvidenceStatus;
}

export function canonicalEvidenceJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalEvidenceJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalEvidenceJson(record[key])}`)
    .join(',')}}`;
}

export function sha256Evidence(value: unknown): string {
  return crypto.createHash('sha256').update(canonicalEvidenceJson(value), 'utf8').digest('hex');
}

export function normalizeUpstreamPredicateState(
  state: unknown
): { status: EvidenceStatus; reportedState: PredicateEvidenceStatus['reportedState']; reason: string } {
  if (state === 'FAIL') {
    return {
      status: 'FAIL',
      reportedState: 'FAIL',
      reason: 'The upstream admission evaluator reported a failed predicate.',
    };
  }
  if (state === 'PASS') {
    return {
      status: 'NOT_VERIFIED',
      reportedState: 'PASS',
      reason: 'Upstream reported PASS, but this bridge has not independently verified the supporting evidence.',
    };
  }
  return {
    status: 'NOT_VERIFIED',
    reportedState: state === 'INCOMPLETE' ? 'INCOMPLETE' : 'NOT_VERIFIED',
    reason: 'Required evidence is missing, incomplete, or not independently verified.',
  };
}

export function deriveAdmissionDecision(statuses: AdmissionPredicateStatuses): {
  decision: AdmissionDecision;
  verdict: 'GREEN' | 'YELLOW' | 'RED';
  admitted: boolean;
} {
  const values = Object.values(statuses);
  if (values.some((status) => status === 'FAIL')) {
    return { decision: 'DENY', verdict: 'RED', admitted: false };
  }
  if (values.every((status) => status === 'PASS')) {
    return { decision: 'ADMIT', verdict: 'GREEN', admitted: true };
  }
  return { decision: 'PENDING_VERIFICATION', verdict: 'YELLOW', admitted: false };
}

export function collectRuntimeCapacityEvidence(
  configuredVaultPath = process.env.GAIA_EVIDENCE_VAULT_PATH || path.resolve(process.cwd(), 'workspace')
): RuntimeCapacityEvidence {
  const measuredAt = new Date().toISOString();
  const unavailableMeasurements: string[] = [];
  const cpus = os.cpus();
  const cpuCount = Math.max(1, cpus.length);
  const rawLoad = os.loadavg()[0];
  const loadAverage1m = process.platform === 'win32' || !Number.isFinite(rawLoad) ? null : rawLoad;
  const loadPerCpu = loadAverage1m === null ? null : loadAverage1m / cpuCount;
  const freeMemMB = Number.isFinite(os.freemem()) ? Math.round(os.freemem() / 1048576) : null;
  const processRssMB =
    typeof process.memoryUsage === 'function' ? Math.round(process.memoryUsage().rss / 1048576) : null;

  let vaultFreeMB: number | null = null;
  const vaultPath = path.resolve(configuredVaultPath);
  try {
    const stats = fs.statfsSync(vaultPath);
    const availableBytes = Number(stats.bavail) * Number(stats.bsize);
    if (Number.isFinite(availableBytes) && availableBytes >= 0) {
      vaultFreeMB = Math.floor(availableBytes / 1048576);
    }
  } catch {
    unavailableMeasurements.push('vaultFreeMB: configured vault path could not be measured');
  }

  if (loadAverage1m === null) unavailableMeasurements.push('loadAverage1m: unavailable on this platform');
  if (freeMemMB === null) unavailableMeasurements.push('freeMemMB: unavailable');
  if (processRssMB === null) unavailableMeasurements.push('processRssMB: unavailable');
  unavailableMeasurements.push(
    'workerSlotsFree: no worker-pool provider is connected',
    'entropyBits: entropy quantity is not exposed by the runtime provider',
    'writeQuotaRemaining: no quota provider is connected'
  );

  const snapshotWithoutHash = {
    measuredAt,
    source: 'node-runtime' as const,
    platform: process.platform,
    architecture: process.arch,
    cpuCount,
    loadAverage1m,
    loadPerCpu,
    freeMemMB,
    processRssMB,
    vaultPath,
    vaultFreeMB,
    workerSlotsFree: null,
    entropyBits: null,
    writeQuotaRemaining: null,
    unavailableMeasurements,
  };

  return {
    ...snapshotWithoutHash,
    evidenceHash: sha256Evidence(snapshotWithoutHash),
  };
}

// ---------------------------------------------------------------------------
// Operational Provider Interfaces
// ---------------------------------------------------------------------------

export interface EvidenceProviderDescriptor {
  providerId: string;
  predicate: EvidencePredicateName;
  name: string;
  configured: boolean;
  mode: 'LIVE_PLATFORM' | 'CONFIGURED_EXTERNAL' | 'UNCONFIGURED_FAIL_CLOSED';
  capabilities: string[];
  limitations: string[];
}

export interface EnrolledDeviceRecord {
  deviceId: string;
  enrolled: boolean;
  revoked?: boolean;
  dhcpStaticLease?: string | null;
  tailscaleDeviceKey?: string | null;
  tags: string[];
  attestationPublicKeyFingerprint?: string | null;
}

export interface DeviceEnrollmentProvider {
  providerId: string;
  configured: boolean;
  lookupDevice(deviceId: string): EnrolledDeviceRecord | null;
  listDevices(): unknown[];
  describe(): EvidenceProviderDescriptor;
}

export interface WorkerPoolSnapshot {
  workerSlotsFree: number;
  workerSlotsTotal: number;
  queueDepth: number;
  observedAt: string;
  unit: 'slots';
  source: string;
}

export interface WorkerPoolProvider {
  providerId: string;
  configured: boolean;
  measure(): WorkerPoolSnapshot;
  describe(): EvidenceProviderDescriptor;
}

export interface NetworkBoundaryAttestationProvider {
  providerId: string;
  configured: boolean;
  getBoundaryAttestation(): ExecutionBoundaryInput | null;
  describe(): EvidenceProviderDescriptor;
}

export interface SideChannelTestAttestation {
  assessed: boolean;
  closed: boolean;
  testSuiteId: string;
  boundedScope: string;
  executedAt: string;
  expiresAt: string;
  detail: string;
}

export interface SideChannelVerificationProvider {
  providerId: string;
  configured: boolean;
  getAttestation(nowMs?: number): SideChannelTestAttestation | null;
  describe(): EvidenceProviderDescriptor;
}

// ---------------------------------------------------------------------------
// Runtime Host Boundary Observation & SSRF / Traversal Guard
// ---------------------------------------------------------------------------

export interface RuntimeHostBoundaryObservation {
  hostname: string;
  platform: NodeJS.Platform;
  arch: string;
  kernelRelease: string;
  pid: number;
  gvisorDetected: boolean;
  cgroupContainerPath: string | null;
  loopbackInterfaces: string[];
  nonLoopbackInterfaces: Array<{
    name: string;
    family: string;
    address: string;
    cidr: string | null;
  }>;
  listeningHost: string;
  listeningPort: number;
  kService: string | null;
  localOriginEnforced: boolean;
  observedAt: string;
}

export function observeRuntimeHostBoundary(options?: {
  listeningHost?: string;
  listeningPort?: number;
  localOriginEnforced?: boolean;
}): RuntimeHostBoundaryObservation {
  const kernelRelease = os.release();
  const gvisorDetected = /gvisor/i.test(kernelRelease);
  let cgroupContainerPath: string | null = null;
  try {
    if (fs.existsSync('/proc/self/cgroup')) {
      const text = fs.readFileSync('/proc/self/cgroup', 'utf8');
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      for (const line of lines) {
        const parts = line.split(':');
        if (parts.length >= 3 && parts[2] && parts[2] !== '/') {
          cgroupContainerPath = parts[2];
          break;
        }
      }
      if (!cgroupContainerPath && gvisorDetected) {
        cgroupContainerPath = '/container0';
      }
    }
  } catch {
    // ignore unreadable /proc/self/cgroup
  }

  const loopbackInterfaces: string[] = [];
  const nonLoopbackInterfaces: RuntimeHostBoundaryObservation['nonLoopbackInterfaces'] = [];
  const netIfs = os.networkInterfaces();
  for (const [name, entries] of Object.entries(netIfs)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.internal) {
        loopbackInterfaces.push(`${name}:${entry.address}`);
      } else {
        nonLoopbackInterfaces.push({
          name,
          family: String(entry.family),
          address: entry.address,
          cidr: entry.cidr ?? null,
        });
      }
    }
  }

  return {
    hostname: os.hostname(),
    platform: process.platform,
    arch: process.arch,
    kernelRelease,
    pid: process.pid,
    gvisorDetected,
    cgroupContainerPath,
    loopbackInterfaces,
    nonLoopbackInterfaces,
    listeningHost: options?.listeningHost ?? '0.0.0.0',
    listeningPort: options?.listeningPort ?? 3000,
    kService: process.env.K_SERVICE || null,
    localOriginEnforced: options?.localOriginEnforced ?? true,
    observedAt: new Date().toISOString(),
  };
}

export function assessDestinationSafety(destination: string): { safe: boolean; reason: string } {
  if (!destination || typeof destination !== 'string') {
    return { safe: false, reason: 'EMPTY_OR_INVALID_DESTINATION' };
  }
  const raw = destination.trim();
  if (!raw || raw.length > 512) {
    return { safe: false, reason: 'DESTINATION_LENGTH_INVALID' };
  }
  if (raw.includes('..') || /%2e%2e/i.test(raw) || raw.includes('\\') || raw.includes('@')) {
    return { safe: false, reason: 'PATH_TRAVERSAL_OR_USERINFO_REJECTED' };
  }

  // Allow explicit local host:port allowlist entries such as 127.0.0.1:8785 or localhost:3000
  if (/^(?:127\.0\.0\.1|localhost):[1-9]\d{0,4}$/i.test(raw)) {
    return { safe: true, reason: 'LOCAL_HOST_PORT_ALLOWED' };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { safe: false, reason: 'UNPARSEABLE_DESTINATION_URL' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { safe: false, reason: `DISALLOWED_PROTOCOL(${parsed.protocol})` };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host.startsWith('169.254.') ||
    host === 'metadata.google.internal' ||
    host === 'metadata.goog' ||
    host === '0.0.0.0' ||
    host === 'fd00:ec2::254' ||
    host.endsWith('.internal')
  ) {
    return { safe: false, reason: `SSRF_METADATA_OR_LINK_LOCAL_BLOCKED(${host})` };
  }

  if (parsed.protocol === 'http:' && host !== 'localhost' && host !== '127.0.0.1') {
    return { safe: false, reason: `PLAINTEXT_HTTP_REMOTE_BLOCKED(${host})` };
  }

  return { safe: true, reason: 'DESTINATION_SAFETY_VERIFIED' };
}

// ---------------------------------------------------------------------------
// Evidence Records & Validation
// ---------------------------------------------------------------------------

export interface EvidenceRecord {
  evidenceId: string;
  evaluationId: string;
  predicate: EvidencePredicateName;
  status: CanonicalPredicateStatus;
  source: string;
  observedAt: string;
  expiresAt: string | null;
  measurement: Record<string, unknown>;
  unit: string | null;
  verificationMethod: string;
  verifier: string;
  limitations: string[];
  boundFunctionId: string;
  boundBranchId: string;
  boundCategory: string;
  evidenceHash: string;
}

export interface EvidencePacket {
  schema: 'gaia.adam-evidence-packet/v1';
  tdoc: typeof ADAM_MANIFEST_TDOC;
  originReference: typeof ADAM_AUTHORITY_NUMERAL;
  evaluationId: string;
  functionId: string;
  branchId: string;
  category: OperationCategory;
  collectedAt: string;
  records: EvidenceRecord[];
  packetSha256: string;
}

export function createEvidenceRecord(params: {
  evaluationId: string;
  predicate: EvidencePredicateName;
  status: CanonicalPredicateStatus;
  source: string;
  measurement: Record<string, unknown>;
  verificationMethod: string;
  verifier: string;
  boundFunctionId: string;
  boundBranchId: string;
  boundCategory: string;
  observedAt?: string;
  expiresAt?: string | null;
  unit?: string | null;
  limitations?: string[];
}): EvidenceRecord {
  const prefix = params.predicate.slice(0, 4).toUpperCase();
  const evidenceId = `EVID-${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}-${crypto.randomBytes(2).toString('hex').slice(0, 3).toUpperCase()}`;
  const core = {
    evidenceId,
    evaluationId: params.evaluationId,
    predicate: params.predicate,
    status: params.status,
    source: params.source,
    observedAt: params.observedAt ?? new Date().toISOString(),
    expiresAt: params.expiresAt ?? null,
    measurement: params.measurement,
    unit: params.unit ?? null,
    verificationMethod: params.verificationMethod,
    verifier: params.verifier,
    limitations: params.limitations ?? [],
    boundFunctionId: params.boundFunctionId,
    boundBranchId: params.boundBranchId,
    boundCategory: params.boundCategory,
  };
  const evidenceHash = sha256Canonical(core);
  return { ...core, evidenceHash };
}

export function validateEvidenceRecord(
  record: EvidenceRecord,
  expected?: {
    expectedEvaluationId?: string;
    expectedFunctionId?: string;
    expectedBranchId?: string;
    nowMs?: number;
  }
): { valid: boolean; ok: boolean; violations: string[]; reason: string } {
  const violations: string[] = [];
  if (!record || typeof record !== 'object') {
    return { valid: false, ok: false, violations: ['INVALID_RECORD_OBJECT'], reason: 'Invalid evidence record object' };
  }

  const { evidenceHash, ...core } = record;
  const expectedHash = sha256Canonical(core);
  if (typeof evidenceHash !== 'string' || evidenceHash !== expectedHash) {
    violations.push('EVIDENCE_HASH_MISMATCH_OR_TAMPERED');
  }

  if (expected?.expectedEvaluationId && record.evaluationId !== expected.expectedEvaluationId) {
    violations.push(`EVALUATION_ID_MISMATCH(${record.evaluationId}!=${expected.expectedEvaluationId})`);
  }
  if (expected?.expectedFunctionId && record.boundFunctionId !== expected.expectedFunctionId) {
    violations.push(`FUNCTION_ID_MISMATCH(${record.boundFunctionId}!=${expected.expectedFunctionId})`);
  }
  if (expected?.expectedBranchId && record.boundBranchId !== expected.expectedBranchId) {
    violations.push(`BRANCH_ID_MISMATCH(${record.boundBranchId}!=${expected.expectedBranchId})`);
  }
  if (record.expiresAt) {
    const expMs = Date.parse(record.expiresAt);
    const nowMs = expected?.nowMs ?? Date.now();
    if (!Number.isFinite(expMs) || expMs <= nowMs) {
      violations.push('EVIDENCE_RECORD_EXPIRED');
    }
  }

  const valid = violations.length === 0;
  return {
    valid,
    ok: valid,
    violations,
    reason: valid ? 'Evidence record hash and scope binding verified' : `Evidence validation failed: ${violations.join(', ')}`,
  };
}

// ---------------------------------------------------------------------------
// Persisted ANIMA Hash-Chained Ledger
// ---------------------------------------------------------------------------

export interface AnimaHistoricalBaselineAudit {
  reportedEvaluationId: string | null;
  reportedEvidenceHash: string | null;
  reportedAnchorId: string | null;
  reportedAnchorHash: string | null;
  reportedTdocHead: string | null;
  verifiedOnDiskAtBoot: boolean;
  auditNote: string;
}

export interface PersistedAnimaRecord {
  schema: 'anima.adam-evaluation-record/v1';
  sequence: number;
  prevAnimaHash: string;
  evaluationId: string;
  timestamp: string;
  functionId: string;
  branchId: string;
  category: OperationCategory;
  decision: AdamAdmissionDecision;
  gateOpen: boolean;
  admittedExpiresAt: string | null;
  policyHash: string;
  evaluatorId: string;
  predicateResults: AdamGateAdmissionManifest['predicateResults'];
  evidencePacketSha256: string;
  evidenceHash: string;
  manifest: AdamGateAdmissionManifest;
  evidencePacket: EvidencePacket;
  animaRecordHash: string;
}

interface AnimaDiskFormat {
  schema: 'anima.adam-ledger/v1';
  tdoc: typeof ADAM_MANIFEST_TDOC;
  originReference: typeof ADAM_AUTHORITY_NUMERAL;
  createdAt: string;
  updatedAt: string;
  historicalBaselineAudit: AnimaHistoricalBaselineAudit;
  records: PersistedAnimaRecord[];
}

const DEFAULT_BASELINE_AUDIT: AnimaHistoricalBaselineAudit = {
  reportedEvaluationId: null,
  reportedEvidenceHash: null,
  reportedAnchorId: null,
  reportedAnchorHash: null,
  reportedTdocHead: null,
  verifiedOnDiskAtBoot: false,
  auditNote: 'ANIMA ledger initialized with no prior unverified baseline records.',
};

export class AnimaPersistentLedger {
  private readonly persistPath: string;
  private createdAt: string;
  private updatedAt: string;
  private historicalBaselineAudit: AnimaHistoricalBaselineAudit;
  private records: PersistedAnimaRecord[] = [];
  private byEvalId = new Map<string, PersistedAnimaRecord>();

  constructor(persistPath?: string) {
    this.persistPath =
      persistPath ||
      process.env.GAIA_ANIMA_LEDGER_FILE ||
      path.resolve(process.cwd(), 'workspace', 'anima_adam_ledger.json');
    const now = new Date().toISOString();
    this.createdAt = now;
    this.updatedAt = now;
    this.historicalBaselineAudit = { ...DEFAULT_BASELINE_AUDIT };
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!fs.existsSync(this.persistPath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.persistPath, 'utf8')) as Partial<AnimaDiskFormat>;
      if (typeof raw.createdAt === 'string') this.createdAt = raw.createdAt;
      if (typeof raw.updatedAt === 'string') this.updatedAt = raw.updatedAt;
      if (raw.historicalBaselineAudit && typeof raw.historicalBaselineAudit === 'object') {
        this.historicalBaselineAudit = raw.historicalBaselineAudit;
      }
      if (Array.isArray(raw.records)) {
        this.records = raw.records;
        for (const r of this.records) {
          if (r && typeof r.evaluationId === 'string') {
            this.byEvalId.set(r.evaluationId, r);
          }
        }
      }
    } catch {
      // Preserve empty in-memory view if unreadable without overwriting disk file
    }
  }

  private persistToDisk(): void {
    const dir = path.dirname(this.persistPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const payload: AnimaDiskFormat = {
      schema: 'anima.adam-ledger/v1',
      tdoc: ADAM_MANIFEST_TDOC,
      originReference: ADAM_AUTHORITY_NUMERAL,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      historicalBaselineAudit: this.historicalBaselineAudit,
      records: this.records,
    };
    const tmpPath = `${this.persistPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.persistPath);
    try {
      fs.chmodSync(this.persistPath, 0o600);
    } catch {
      // ignore chmod errors on restricted filesystems
    }
  }

  public hasEvaluationId(evaluationId: string): boolean {
    return this.byEvalId.has(evaluationId);
  }

  public getLatest(): PersistedAnimaRecord | null {
    return this.records.length > 0 ? this.records[this.records.length - 1] : null;
  }

  public listRecent(limit = 10): PersistedAnimaRecord[] {
    const n = Math.max(1, Math.min(100, limit));
    return this.records.slice(-n).reverse();
  }

  public getByEvaluationId(evaluationId: string): PersistedAnimaRecord | null {
    return this.byEvalId.get(evaluationId) ?? null;
  }

  public getHistoricalBaselineAudit(): AnimaHistoricalBaselineAudit {
    return { ...this.historicalBaselineAudit };
  }

  public appendRecord(params: {
    manifest: AdamGateAdmissionManifest;
    evidencePacket: EvidencePacket;
    policyHash: string;
    admittedExpiresAt: string | null;
  }): PersistedAnimaRecord {
    const { manifest, evidencePacket } = params;
    if (this.byEvalId.has(manifest.evaluationId)) {
      throw new DuplicateEvaluationIdError(manifest.evaluationId);
    }
    const sequence = this.records.length + 1;
    const prevAnimaHash =
      this.records.length > 0
        ? this.records[this.records.length - 1].animaRecordHash
        : '0'.repeat(64);

    const body = {
      schema: 'anima.adam-evaluation-record/v1' as const,
      sequence,
      prevAnimaHash,
      evaluationId: manifest.evaluationId,
      timestamp: manifest.timestamp,
      functionId: manifest.functionId,
      branchId: manifest.branchId,
      category: manifest.category,
      decision: manifest.decision,
      gateOpen: manifest.decision === 'ADMIT',
      admittedExpiresAt: params.admittedExpiresAt,
      policyHash: params.policyHash,
      evaluatorId: 'ADAM-VERIFIER-V1',
      predicateResults: manifest.predicateResults,
      evidencePacketSha256: evidencePacket.packetSha256,
      evidenceHash: manifest.evidenceHash,
      manifest,
      evidencePacket,
    };

    const animaRecordHash = sha256Canonical(body);
    const fullRecord: PersistedAnimaRecord = { ...body, animaRecordHash };
    this.records.push(fullRecord);
    this.byEvalId.set(fullRecord.evaluationId, fullRecord);
    this.updatedAt = new Date().toISOString();
    this.persistToDisk();
    return fullRecord;
  }

  public verifyChain(): {
    valid: boolean;
    totalRecords: number;
    headHash: string;
    brokenAtIndex: number | null;
    reason: string;
  } {
    const genesis = '0'.repeat(64);
    for (let i = 0; i < this.records.length; i++) {
      const rec = this.records[i];
      const expectedPrev = i === 0 ? genesis : this.records[i - 1].animaRecordHash;
      if (rec.prevAnimaHash !== expectedPrev) {
        return {
          valid: false,
          totalRecords: this.records.length,
          headHash: this.records[this.records.length - 1]?.animaRecordHash ?? genesis,
          brokenAtIndex: i,
          reason: `ANIMA prevAnimaHash mismatch at index ${i} (${rec.evaluationId})`,
        };
      }
      const { animaRecordHash, ...body } = rec;
      const computed = sha256Canonical(body);
      if (computed !== animaRecordHash) {
        return {
          valid: false,
          totalRecords: this.records.length,
          headHash: this.records[this.records.length - 1]?.animaRecordHash ?? genesis,
          brokenAtIndex: i,
          reason: `ANIMA record hash mismatch at index ${i} (${rec.evaluationId})`,
        };
      }
    }
    return {
      valid: true,
      totalRecords: this.records.length,
      headHash: this.records.length > 0 ? this.records[this.records.length - 1].animaRecordHash : genesis,
      brokenAtIndex: null,
      reason:
        this.records.length > 0
          ? `All ${this.records.length} persisted ANIMA record(s) verified (SHA-256 hash chain intact)`
          : 'ANIMA ledger empty (genesis state valid)',
    };
  }
}

// ---------------------------------------------------------------------------
// Integrated GAIA / NEXUS / ADAM / ANIMA / Crystalline Stack
// ---------------------------------------------------------------------------

export interface GaiaBridgeDependencies {
  creed?: CreedAdmittanceService;
  crystalline?: CrystallineAdmissionEngine;
  manifestRegistry?: AdamManifestRegistry;
  deviceProvider?: DeviceEnrollmentProvider;
  workerPoolProvider?: WorkerPoolProvider;
  networkBoundaryProvider?: NetworkBoundaryAttestationProvider;
  sideChannelProvider?: SideChannelVerificationProvider;
  getWriteQuotaRemaining?: () => { writeQuotaRemaining: number | null; source: string };
  listeningHost?: string;
  listeningPort?: number;
}

export interface SubmitAdmissionEvaluationInput {
  evaluationId?: string;
  functionId: string;
  functionName?: string;
  branchId: string;
  category: OperationCategory;
  principal?: AuthorizationEvidenceInput['principal'];
  device?: AuthorizationEvidenceInput['device'];
  capability?: AuthorizationEvidenceInput['capability'];
  godCapability?: string;
  godDestination?: string | null;
  quarantined?: boolean;
  numeralClaimOnly?: boolean;
  capacityOverride?: CapacityProviderOverrides;
  inputPayload?: unknown;
  expectedInputSha256?: string;
  signature?: VerificationEvidenceInput['signature'];
  previousLedgerRoot?: string;
  expectedRulesetHash?: string;
  expectedLastKnownGoodManifestHash?: string | null;
  boundary?: ExecutionBoundaryInput;
  provenancePrivacy?: ProvenancePrivacyInput;
  externalRecords?: EvidenceRecord[];
  externalLedgerCommit?: (summary: {
    evaluationId: string;
    functionId: string;
    branchId: string;
    decision: AdamAdmissionDecision;
    evidenceHash: string;
  }) => { entryId: string; entryHash: string } | null;
}

export function createIntegratedGaiaStack(options?: {
  vaultPath?: string;
  animaPersistPath?: string;
  bridgeDeps?: GaiaBridgeDependencies;
}) {
  const deps = options?.bridgeDeps ?? {};
  const creed = deps.creed ?? creedAdmittanceService;
  const crystalline = deps.crystalline ?? crystallineAdmissionEngine;
  const manifestRegistry = deps.manifestRegistry ?? adamManifestRegistry;
  const anima = new AnimaPersistentLedger(options?.animaPersistPath);
  const listeningHost = deps.listeningHost ?? '0.0.0.0';
  const listeningPort = deps.listeningPort ?? 3000;

  const listProviderDescriptors = (): EvidenceProviderDescriptor[] => {
    const out: EvidenceProviderDescriptor[] = [];

    if (deps.deviceProvider) {
      out.push(deps.deviceProvider.describe());
    } else {
      out.push({
        providerId: 'provider:device-enrollment-registry',
        predicate: 'AUTHORIZATION',
        name: 'Device Enrollment & Revocation Registry',
        configured: false,
        mode: 'UNCONFIGURED_FAIL_CLOSED',
        capabilities: ['device.enrolledLookup'],
        limitations: ['No device enrollment provider bound; remains NOT_VERIFIED.'],
      });
    }

    if (deps.workerPoolProvider) {
      out.push(deps.workerPoolProvider.describe());
    } else {
      out.push({
        providerId: 'provider:worker-pool',
        predicate: 'CAPACITY',
        name: 'Worker Slot & Queue Depth Provider',
        configured: false,
        mode: 'UNCONFIGURED_FAIL_CLOSED',
        capabilities: ['worker.slotsFree', 'worker.queueDepth'],
        limitations: ['No worker-pool provider bound; remains NOT_VERIFIED.'],
      });
    }

    out.push({
      providerId: 'provider:host-runtime-capacity',
      predicate: 'CAPACITY',
      name: 'Node Runtime OS & Vault Capacity Probe',
      configured: true,
      mode: 'LIVE_PLATFORM',
      capabilities: ['host.cpuLoad', 'host.freeMemMB', 'host.vaultFreeMB', 'host.entropyBits'],
      limitations: fs.existsSync('/proc/sys/kernel/random/entropy_avail')
        ? []
        : ['/proc/sys/kernel/random/entropy_avail absent on this host; entropyBits remains NOT_VERIFIED.'],
    });

    out.push({
      providerId: 'provider:crystalline-ed25519-verifier',
      predicate: 'VERIFICATION',
      name: 'Crystalline Ed25519 + BLAKE2b-256 + SHA-256 Verifier',
      configured: true,
      mode: 'LIVE_PLATFORM',
      capabilities: ['crypto.sha256', 'crypto.ed25519', 'ledger.tdocChain', 'ledger.anchorChain'],
      limitations: [],
    });

    if (deps.networkBoundaryProvider) {
      out.push(deps.networkBoundaryProvider.describe());
    } else {
      out.push({
        providerId: 'provider:boundary-runtime-probe',
        predicate: 'BOUNDARY',
        name: 'Runtime Host & Network Boundary Probe',
        configured: false,
        mode: 'UNCONFIGURED_FAIL_CLOSED',
        capabilities: ['boundary.hostInspect', 'boundary.cgroupDetect'],
        limitations: ['No external network/VLAN boundary policy provider bound; remains NOT_VERIFIED.'],
      });
    }

    if (deps.sideChannelProvider) {
      out.push(deps.sideChannelProvider.describe());
    } else {
      out.push({
        providerId: 'provider:side-channel-verification',
        predicate: 'PROVENANCE_PRIVACY',
        name: 'Side-Channel Closure Probe Suite',
        configured: false,
        mode: 'UNCONFIGURED_FAIL_CLOSED',
        capabilities: ['sideChannel.boundedSuite'],
        limitations: ['No side-channel verification provider bound; remains NOT_VERIFIED.'],
      });
    }

    return out;
  };

  const submitAdmissionEvaluation = (params: SubmitAdmissionEvaluationInput) => {
    const evaluationId =
      params.evaluationId && params.evaluationId.trim().length > 0
        ? params.evaluationId.trim()
        : `ADAM-BRIDGE-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    if (anima.hasEvaluationId(evaluationId) || manifestRegistry.getByEvaluationId(evaluationId)) {
      throw new DuplicateEvaluationIdError(evaluationId);
    }

    const nowMs = Date.now();
    const collectedAt = new Date(nowMs).toISOString();
    const records: EvidenceRecord[] = [];
    const predicateOverrides: Partial<Record<EvidencePredicateName, { status: CanonicalPredicateStatus; reason: string }>> = {};

    // Validate any external evidence records first (tampered/mismatched -> FAIL)
    if (Array.isArray(params.externalRecords)) {
      for (const extRec of params.externalRecords) {
        const check = validateEvidenceRecord(extRec, {
          expectedEvaluationId: evaluationId,
          expectedFunctionId: params.functionId,
          expectedBranchId: params.branchId,
          nowMs,
        });
        records.push(extRec);
        if (!check.valid) {
          const targetPred: EvidencePredicateName = extRec?.predicate || 'VERIFICATION';
          predicateOverrides[targetPred] = {
            status: 'FAIL',
            reason: `External evidence record rejected: ${check.reason}`,
          };
        }
      }
    }

    // 1. Resolve Authorization (Device lookup against ManagedDeviceEnrollmentProvider)
    const godGate = evaluateGodNetworkGate(
      params.godCapability ?? 'local.creed.evaluate',
      params.godDestination ?? null
    );

    let resolvedDevice = params.device ? { ...params.device } : undefined;
    if (resolvedDevice?.deviceId && deps.deviceProvider) {
      const enrolledRec = deps.deviceProvider.lookupDevice(resolvedDevice.deviceId);
      if (!enrolledRec) {
        resolvedDevice = { ...resolvedDevice, enrolled: false };
      } else {
        const leaseMatch =
          !resolvedDevice.dhcpStaticLease ||
          !enrolledRec.dhcpStaticLease ||
          resolvedDevice.dhcpStaticLease === enrolledRec.dhcpStaticLease;
        const tsMatch =
          !resolvedDevice.tailscaleDeviceKey ||
          !enrolledRec.tailscaleDeviceKey ||
          resolvedDevice.tailscaleDeviceKey === enrolledRec.tailscaleDeviceKey;
        resolvedDevice = {
          ...resolvedDevice,
          enrolled: enrolledRec.enrolled && !enrolledRec.revoked && leaseMatch && tsMatch,
          revoked: Boolean(enrolledRec.revoked),
          dhcpStaticLease: enrolledRec.dhcpStaticLease ?? resolvedDevice.dhcpStaticLease,
          tailscaleDeviceKey: enrolledRec.tailscaleDeviceKey ?? resolvedDevice.tailscaleDeviceKey,
          actualTags: enrolledRec.tags ?? resolvedDevice.actualTags ?? [],
        };
      }
    }

    records.push(
      createEvidenceRecord({
        evaluationId,
        predicate: 'AUTHORIZATION',
        status: params.principal?.authenticated ? 'PASS' : 'NOT_VERIFIED',
        source: 'provider:session-principal',
        observedAt: collectedAt,
        expiresAt:
          typeof params.principal?.expiresAt === 'number'
            ? new Date(params.principal.expiresAt).toISOString()
            : null,
        measurement: {
          authenticated: Boolean(params.principal?.authenticated),
          subject: params.principal?.subject ?? null,
          authMethod: params.principal?.authMethod ?? null,
          numeralClaimOnly: Boolean(params.numeralClaimOnly),
          godNetworkGate: godGate,
        },
        verificationMethod: 'SERVER_BEARER_TOKEN_VERIFICATION',
        verifier: 'ADAM-AUTH-VERIFIER',
        limitations: ['Principal session alone does not prove device enrollment or capability scope.'],
        boundFunctionId: params.functionId,
        boundBranchId: params.branchId,
        boundCategory: params.category,
      })
    );

    // 2. Resolve Capacity (live worker pool + write quota + optional overrides)
    const capacityProvider: CapacityProviderOverrides = {
      ...(params.capacityOverride ?? {}),
    };
    let workerSnap: WorkerPoolSnapshot | null = null;
    if (deps.workerPoolProvider && !capacityProvider.getWorkerSlotsFree) {
      workerSnap = deps.workerPoolProvider.measure();
      const captured = workerSnap;
      capacityProvider.getWorkerSlotsFree = () => ({
        workerSlotsFree: captured.workerSlotsFree,
        source: captured.source,
      });
    }
    if (deps.getWriteQuotaRemaining && !capacityProvider.getWriteQuotaRemaining) {
      capacityProvider.getWriteQuotaRemaining = deps.getWriteQuotaRemaining;
    }

    if (workerSnap) {
      records.push(
        createEvidenceRecord({
          evaluationId,
          predicate: 'CAPACITY',
          status: workerSnap.workerSlotsFree >= 1 ? 'PASS' : 'FAIL',
          source: workerSnap.source,
          observedAt: workerSnap.observedAt,
          expiresAt: new Date(nowMs + 30_000).toISOString(),
          measurement: {
            scope: 'WORKER_POOL_CAPACITY',
            workerSlotsFree: workerSnap.workerSlotsFree,
            workerSlotsTotal: workerSnap.workerSlotsTotal,
          },
          unit: 'slots',
          verificationMethod: 'LIVE_BOUNDED_WORKER_POOL_PROBE',
          verifier: 'WORKER-POOL-PROBE',
          boundFunctionId: params.functionId,
          boundBranchId: params.branchId,
          boundCategory: params.category,
        })
      );
      records.push(
        createEvidenceRecord({
          evaluationId,
          predicate: 'CAPACITY',
          status: 'PASS',
          source: workerSnap.source,
          observedAt: workerSnap.observedAt,
          expiresAt: new Date(nowMs + 30_000).toISOString(),
          measurement: {
            scope: 'WORKER_POOL_QUEUE',
            queueDepth: workerSnap.queueDepth,
          },
          unit: 'jobs',
          verificationMethod: 'LIVE_BOUNDED_WORKER_POOL_QUEUE_PROBE',
          verifier: 'WORKER-POOL-PROBE',
          boundFunctionId: params.functionId,
          boundBranchId: params.branchId,
          boundCategory: params.category,
        })
      );
    }

    // 3. Resolve Execution Boundary (policy provider merged with explicit request boundary)
    const runtimeBoundary = observeRuntimeHostBoundary({
      listeningHost,
      listeningPort,
      localOriginEnforced: true,
    });
    const providerBoundary = deps.networkBoundaryProvider?.getBoundaryAttestation() ?? null;
    const mergedBoundary: ExecutionBoundaryInput = {
      executionHost: runtimeBoundary.hostname,
      ...(providerBoundary ?? {}),
      ...(params.boundary ?? {}),
    };
    if (mergedBoundary.requestedDestination) {
      const destSafety = assessDestinationSafety(mergedBoundary.requestedDestination);
      if (!destSafety.safe) {
        predicateOverrides.BOUNDARY = {
          status: 'FAIL',
          reason: `Requested destination rejected by SSRF/traversal guard: ${destSafety.reason}`,
        };
      }
    }

    records.push(
      createEvidenceRecord({
        evaluationId,
        predicate: 'BOUNDARY',
        status: providerBoundary ? 'PASS' : 'NOT_VERIFIED',
        source: deps.networkBoundaryProvider?.providerId ?? 'provider:boundary-runtime-probe',
        observedAt: runtimeBoundary.observedAt,
        expiresAt: new Date(nowMs + 60_000).toISOString(),
        measurement: {
          ...runtimeBoundary,
          networkZoneAttested: Boolean(mergedBoundary.networkZone && mergedBoundary.vlan),
          loopbackDoesNotProveVlanIsolation: true,
        },
        verificationMethod: 'RUNTIME_KERNEL_CGROUP_NETIF_INSPECTION',
        verifier: 'BOUNDARY-RUNTIME-PROBE',
        limitations: providerBoundary
          ? []
          : ['Network zone / VLAN attestation unavailable.'],
        boundFunctionId: params.functionId,
        boundBranchId: params.branchId,
        boundCategory: params.category,
      })
    );

    // 4. Resolve Side-Channel Attestation (BoundedSideChannelVerificationProvider merged with input)
    const scAtt = deps.sideChannelProvider?.getAttestation(nowMs) ?? null;
    const mergedProvenance: ProvenancePrivacyInput = {
      ...(scAtt
        ? {
            sideChannelAssessed: scAtt.assessed,
            sideChannelClosed: scAtt.closed,
            sideChannelDetail: scAtt.detail,
          }
        : {}),
      ...(params.provenancePrivacy ?? {}),
    };

    records.push(
      createEvidenceRecord({
        evaluationId,
        predicate: 'PROVENANCE_PRIVACY',
        status: mergedProvenance.sideChannelAssessed
          ? mergedProvenance.sideChannelClosed
            ? 'PASS'
            : 'FAIL'
          : 'NOT_VERIFIED',
        source: deps.sideChannelProvider?.providerId ?? 'provider:side-channel-verification',
        observedAt: collectedAt,
        expiresAt: scAtt?.expiresAt ?? null,
        measurement: {
          sideChannelAssessed: Boolean(mergedProvenance.sideChannelAssessed),
          sideChannelClosed: mergedProvenance.sideChannelClosed ?? null,
          detail: mergedProvenance.sideChannelDetail ?? 'No bounded side-channel closure test attestation registered.',
        },
        unit: 'boolean',
        verificationMethod: scAtt ? 'BOUNDED_SOFTWARE_PROBE_SUITE' : 'UNCONFIGURED_PROVIDER',
        verifier: 'ADAM-PRIVACY-VERIFIER',
        limitations: scAtt ? [] : ['Bounded side-channel closure test not established; remains NOT_VERIFIED.'],
        boundFunctionId: params.functionId,
        boundBranchId: params.branchId,
        boundCategory: params.category,
      })
    );

    // 5. Execute canonical five-predicate evaluation and Crystalline ledger commit
    const evalRes = manifestRegistry.evaluateAndCommit({
      evaluationId,
      functionId: params.functionId,
      functionName: params.functionName,
      branchId: params.branchId,
      category: params.category,
      authorization: {
        principal: params.principal,
        device: resolvedDevice,
        capability: params.capability,
        godNetworkGate: godGate,
        quarantined: params.quarantined,
        numeralClaimOnly: params.numeralClaimOnly,
      },
      capacityProvider,
      verification: {
        inputPayload: params.inputPayload,
        expectedInputSha256: params.expectedInputSha256,
        signature: params.signature,
        previousLedgerRoot: params.previousLedgerRoot,
        expectedRulesetHash: params.expectedRulesetHash,
        expectedLastKnownGoodManifestHash: params.expectedLastKnownGoodManifestHash,
      },
      boundary: mergedBoundary,
      provenancePrivacy: mergedProvenance,
      predicateOverrides,
      externalLedgerCommit: params.externalLedgerCommit,
    });

    const packetCore = {
      schema: 'gaia.adam-evidence-packet/v1' as const,
      tdoc: ADAM_MANIFEST_TDOC,
      originReference: ADAM_AUTHORITY_NUMERAL,
      evaluationId,
      functionId: params.functionId,
      branchId: params.branchId,
      category: params.category,
      collectedAt,
      records,
    };
    const evidencePacket: EvidencePacket = {
      ...packetCore,
      packetSha256: sha256Canonical(packetCore),
    };

    let admittedExpiresAt: string | null = null;
    if (evalRes.manifest.decision === 'ADMIT') {
      const candidateExpiries = [
        nowMs + 5 * 60_000,
        typeof params.principal?.expiresAt === 'number' ? params.principal.expiresAt : Number.POSITIVE_INFINITY,
        typeof params.capability?.expiresAt === 'number' ? params.capability.expiresAt : Number.POSITIVE_INFINITY,
      ].filter((t) => Number.isFinite(t));
      admittedExpiresAt = new Date(Math.min(...candidateExpiries)).toISOString();
    }

    const persisted = anima.appendRecord({
      manifest: evalRes.manifest,
      evidencePacket,
      policyHash: crystalline.getPolicyHash(),
      admittedExpiresAt,
    });

    return {
      evaluationId,
      manifest: evalRes.manifest,
      manifestText: evalRes.manifestText,
      evidencePacket,
      persisted,
    };
  };

  const executeIfAdmitted = <T>(
    scope: { evaluationId: string; functionId: string; branchId: string },
    executor: () => T
  ): { executed: boolean; value: T | null; reason: string } => {
    const rec = anima.getByEvaluationId(scope.evaluationId);
    if (!rec) {
      return { executed: false, value: null, reason: `No persisted admission record for '${scope.evaluationId}'` };
    }
    if (rec.decision !== 'ADMIT' || !rec.gateOpen) {
      return { executed: false, value: null, reason: `Admission decision is '${rec.decision}', not ADMIT` };
    }
    if (rec.functionId !== scope.functionId || rec.branchId !== scope.branchId) {
      return {
        executed: false,
        value: null,
        reason: `Exact scope mismatch: admitted (${rec.functionId} @ ${rec.branchId}), requested (${scope.functionId} @ ${scope.branchId})`,
      };
    }
    if (rec.admittedExpiresAt && Date.now() >= Date.parse(rec.admittedExpiresAt)) {
      return { executed: false, value: null, reason: `Admission window expired at ${rec.admittedExpiresAt}` };
    }
    return {
      executed: true,
      value: executor(),
      reason: 'Exact-scope ADMIT gate verified',
    };
  };

  const getSystemStatus = () => {
    const ledgerIntegrity = manifestRegistry.verifyLedgerIntegrity();
    const animaChain = anima.verifyChain();
    const latest = anima.getLatest();
    return {
      schema: 'gaia.system-status/v1',
      tdoc: ADAM_MANIFEST_TDOC,
      originReference: ADAM_AUTHORITY_NUMERAL,
      policyHash: crystalline.getPolicyHash(),
      tdocHeadHash: crystalline.getTdocHeadHash(),
      rootVerdict: creed.getRootVerdict(),
      allChainsValid:
        ledgerIntegrity.tdocChain.valid &&
        ledgerIntegrity.anchorChain.valid &&
        animaChain.valid,
      ledgerIntegrity,
      animaChain,
      historicalBaselineAudit: anima.getHistoricalBaselineAudit(),
      providers: listProviderDescriptors(),
      runtimeBoundary: observeRuntimeHostBoundary({
        listeningHost,
        listeningPort,
        localOriginEnforced: true,
      }),
      latestEvaluation: latest
        ? {
            evaluationId: latest.evaluationId,
            timestamp: latest.timestamp,
            functionId: latest.functionId,
            branchId: latest.branchId,
            decision: latest.decision,
            gateOpen: latest.gateOpen,
            predicateResults: latest.predicateResults,
            evidenceHash: latest.evidenceHash,
          }
        : null,
    };
  };

  return {
    vaultPath: options?.vaultPath || process.cwd(),
    anima,
    bridge: {
      collectCapacity: collectRuntimeCapacityEvidence,
      listProviderDescriptors,
    },
    nexus: {
      submitAdmissionEvaluation,
      executeIfAdmitted,
    },
    gaia: {
      getSystemStatus,
    },
  };
}
