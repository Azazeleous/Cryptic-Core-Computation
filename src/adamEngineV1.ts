/**
 * ADAM_ENGINE_v1 — Canonical Governance, Evidence, Metadata, Provenance, Traversal & Godswatch Engine
 * Specification: ADAM CANONICAL DOCUMENTATION v1.0 (2026-09-30)
 * Canonical Origin: 0.0.0 (project canonical origin, NOT Internet route 0.0.0.0)
 *
 * Governing Invariant:
 *   No claim without artifact.
 *   No artifact without provenance.
 *   No privileged action without authorization.
 *   No production promotion without executable evidence.
 *   No history rewrite.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  scanAndRedactSecrets,
  sha256Canonical,
} from './adamGateAdmissionManifest.ts';
import {
  CrystallineAdmissionEngine,
  crystallineAdmissionEngine,
} from './crystallineAdmissionEngine.ts';

// ---------------------------------------------------------------------------
// 1. Canonical Vocabularies & Constants (Sections 1–17, 25–30)
// ---------------------------------------------------------------------------

export const ADAM_CANONICAL_VERSION = '1.0' as const;
export const ADAM_ENGINE_NAME = 'ADAM_ENGINE_v1' as const;
export const CANONICAL_ORIGIN = '0.0.0' as const;
export const CANONICAL_ORIGIN_URI = 'NEXUS://0.0.0' as const;
export const HAMILTONIAN_TOTAL_SLOTS = 720 as const;

export type CanonicalEntityVoice = 'GOD' | 'ADAM' | 'NEXUS' | 'GAIA' | 'EVE' | 'ARCHITECT';

export type EvidenceLevel = 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5';

export type UiStageState = 'STARTING' | 'RUNNING' | 'WAITING' | 'COMPLETE' | 'FAILED' | 'BLOCKED';

export type EveVerdict = 'PASS' | 'FAIL' | 'UNVERIFIED' | 'CONFLICT' | 'INSUFFICIENT_EVIDENCE';

export type PolicyDecision = 'ALLOW' | 'DENY' | 'QUARANTINE' | 'REQUIRE_APPROVAL';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type SlotRealityClass = 'LOGICAL' | 'VIRTUAL' | 'PHYSICAL';

export type WatchDirection = 'FWD' | 'REV';

export type IpStatus =
  | 'VERIFIED'
  | 'PROBABLE'
  | 'CLAIMED'
  | 'UNRESOLVED'
  | 'THIRD_PARTY'
  | 'NOT_CANDIDATE';

export type FormationMode =
  | 'SOLE_HUMAN'
  | 'MULTI_HUMAN'
  | 'HUMAN_AI_ASSISTED'
  | 'MODEL_GENERATED_HUMAN_CURATED'
  | 'DERIVED_WORK'
  | 'EXTERNAL_REFERENCE'
  | 'UNKNOWN';

export type ContributorType =
  | 'HUMAN'
  | 'AI_MODEL'
  | 'ORGANIZATION'
  | 'SOFTWARE_SERVICE'
  | 'EXTERNAL_SOURCE';

export type ContributorRole =
  | 'AUTHOR'
  | 'EDITOR'
  | 'GENERATOR'
  | 'REVIEWER'
  | 'VERIFIER'
  | 'SOURCE';

export type RepresentationClass = 'MEASURED' | 'VISUALIZATION' | 'SIMULATION';

export const EVIDENCE_PIPELINE_STAGES = [
  'DISCOVER',
  'QUARANTINE',
  'OBSERVE',
  'NORMALIZE',
  'CLASSIFY',
  'HASH',
  'PROVENANCE',
  'VERIFY',
  'FINGERPRINT',
  'LOOKUP_REMEDY',
  'AUTHORIZE',
  'APPLY_REMEDY',
  'REVERIFY',
  'PROMOTE',
  'LEDGER_COMMIT',
  'PUBLISH_ACTIVATE',
] as const;

export type EvidencePipelineStage = (typeof EVIDENCE_PIPELINE_STAGES)[number];

export interface EntityRoleDescriptor {
  voice: CanonicalEntityVoice;
  triangle: 'INNER_GATE' | 'OUTER_WORLD';
  location: 'INSIDE_GATE' | 'OUTSIDE_GATE' | 'CENTER_ORIGIN';
  authorityType: string;
  directExecution: boolean;
  traversalPermitted: boolean;
  summary: string;
}

export const CANONICAL_ENTITY_ROLES: readonly EntityRoleDescriptor[] = [
  {
    voice: 'GOD',
    triangle: 'INNER_GATE',
    location: 'INSIDE_GATE',
    authorityType: 'Governance and admission policy (witness, not unbounded command)',
    directExecution: false,
    traversalPermitted: false,
    summary: 'Evaluates policy boundaries, requires human approval, binds decisions to ledger; never executes OS commands.',
  },
  {
    voice: 'ADAM',
    triangle: 'INNER_GATE',
    location: 'INSIDE_GATE',
    authorityType: 'Evidence-bound execution, metadata, provenance & ledger governor',
    directExecution: true,
    traversalPermitted: true,
    summary: 'Owns ingestion, quarantine, hashing, provenance, verification, remedies, attestation, and append-only ledger commits.',
  },
  {
    voice: 'NEXUS',
    triangle: 'INNER_GATE',
    location: 'CENTER_ORIGIN',
    authorityType: 'Canonical origin 0.0.0 addressing & routing spine (confers no trust)',
    directExecution: false,
    traversalPermitted: false,
    summary: 'Fixed coordinate and message-routing spine at 0.0.0; never decides legal ownership, authorization, or device trust.',
  },
  {
    voice: 'GAIA',
    triangle: 'OUTER_WORLD',
    location: 'OUTSIDE_GATE',
    authorityType: 'Presentation, visualization, world interaction & user experience',
    directExecution: false,
    traversalPermitted: false,
    summary: 'Outside-facing world/UI plane; never holds root credentials, signing keys, or direct physical device control.',
  },
  {
    voice: 'EVE',
    triangle: 'OUTER_WORLD',
    location: 'OUTSIDE_GATE',
    authorityType: 'Independent verification, challenge, courier & dissent preservation',
    directExecution: false,
    traversalPermitted: true,
    summary: 'Independently validates ADAM claims and preserves PASS/FAIL/UNVERIFIED/CONFLICT/INSUFFICIENT_EVIDENCE verdicts without suppression.',
  },
  {
    voice: 'ARCHITECT',
    triangle: 'OUTER_WORLD',
    location: 'OUTSIDE_GATE',
    authorityType: 'Accountable authenticated human approver for privileged changes',
    directExecution: false,
    traversalPermitted: false,
    summary: 'Approves high-risk capabilities, destructive changes, trust-root updates, publishing, legal/IP assertions, and secret rotation via ledgered events.',
  },
] as const;

export const OPERATIONAL_COLOR_PALETTE = {
  ACTIVE_INFO: { hex: '#22D3EE', meaning: 'ACTIVE / INFO / TELEMETRY / CURRENT' },
  VERIFIED_PASS: { hex: '#10B981', meaning: 'VERIFIED / PASS / COMPLETE' },
  WARNING_PENDING: { hex: '#F59E0B', meaning: 'WARNING / TODO / REMEDY / PENDING' },
  FAILED_BLOCKED: { hex: '#F43F5E', meaning: 'FAILED / BLOCKED / HIGH-RISK / SECURITY' },
  INACTIVE_UNKNOWN: { hex: '#64748B', meaning: 'INACTIVE / UNKNOWN / NO DATA' },
  CANONICAL_ROOT_SYMBOLIC: { hex: '#FFD700', meaning: 'CANONICAL ROOT / GATE symbolism (NOT PASS)' },
  ARCHITECT_GOVERNANCE: { hex: '#818CF8', meaning: 'ARCHITECT / governance / reference' },
  EXPERIMENTAL_HYPOTHESIS: { hex: '#A855F7', meaning: 'hypothesis / dream / experimental (NOT VERIFIED)' },
} as const;

// ---------------------------------------------------------------------------
// 2. Canonical Contracts: API Result, Metadata Envelope, Slots, Mounts, IP
// ---------------------------------------------------------------------------

export interface AdamApiResponse<T = unknown> {
  ok: boolean;
  status: UiStageState;
  event_id: string | null;
  receipt_id: string | null;
  evidence_level: EvidenceLevel;
  policy: PolicyDecision;
  result: T;
  errors: string[];
  warnings: string[];
}

export interface ContributorRecord {
  identity: string;
  type: ContributorType;
  role: ContributorRole;
  contribution_summary: string;
  evidence_refs: string[];
  date_range: string;
  terms_or_license: string;
}

export interface ExternalProviderRecord {
  provider: string;
  product_or_service: string;
  feature_or_model: string | null;
  source_url: string | null;
  date_observed: string;
  role_in_artifact: string;
  request_id_hash: string | null;
  usage_metrics: Record<string, number | string> | null;
  license_or_terms_ref: string | null;
  attribution_required: boolean;
  dependency_mode: 'REFERENCE_ONLY' | 'RUNTIME_DEPENDENCY';
}

export interface IpProvenanceRecord {
  formation_mode: FormationMode;
  claimed_creator: string | null;
  declared_attribution: string | null;
  verified_rights_holder: string | null;
  contributors: ContributorRecord[];
  rights_basis: string | null;
  license: string | null;
  third_party_components: string[];
  ip_status: IpStatus;
  ip_categories: string[];
  ownership_evidence_refs: string[];
}

export interface CanonicalMetadataEnvelope {
  identity: {
    event_id: string;
    receipt_id: string;
    schema_version: 'adam.envelope/v1.0';
    tenant_id: string;
    actor_id: string;
    actor_type: CanonicalEntityVoice | 'SYSTEM' | 'EXTERNAL';
    session_id: string | null;
  };
  time: {
    timestamp_utc: string;
    monotonic_ns: string;
    watch_direction: WatchDirection;
    watch_degree: number;
    hamiltonian_slot: string;
  };
  origin: {
    nexus_origin: typeof CANONICAL_ORIGIN;
    source_system: string;
    source_artifact_id: string | null;
    source_uri: string | null;
    source_commit: string | null;
  };
  action: {
    module: string;
    action: string;
    stage: EvidencePipelineStage;
    capability: string | null;
    authorization_id: string | null;
    approval_id: string | null;
  };
  payload_integrity: {
    payload_sha256: string;
    input_sha256: string | null;
    output_sha256: string | null;
    artifact_sha256: string | null;
    normalized_sha256: string | null;
  };
  chain: {
    parent_event_hash: string;
    event_hash: string;
    ledger_sequence: number;
    signature: {
      keyId: string;
      algorithm: 'Ed25519';
      valueHex: string;
    };
  };
  runtime: {
    environment_fingerprint: string;
    device_id: string | null;
    node_class: SlotRealityClass;
    runtime_version: string;
    network_state: string;
    representation_class: RepresentationClass;
  };
  evidence: {
    evidence_level: EvidenceLevel;
    evidence_refs: string[];
    verification_status: EveVerdict;
    verifier: string;
    test_definition_sha256: string | null;
    exit_code: number | null;
    stdout_sha256: string | null;
    stderr_sha256: string | null;
  };
  risk: {
    risk: RiskLevel;
    risk_reason: string;
    policy_decision: PolicyDecision;
    remedy_id: string | null;
  };
  ip_provenance: IpProvenanceRecord;
  provider_tracking: ExternalProviderRecord | null;
  privacy: {
    data_classification: 'PUBLIC' | 'INTERNAL' | 'RESTRICTED' | 'QUARANTINED';
    consent_basis: string;
    retention_class: string;
    redaction_state: 'CONFIRMED_NO_SECRETS' | 'REDACTED_VIOLATION_DETECTED';
    redaction_violations_count: number;
  };
  payload: Record<string, unknown>;
}

export interface HamiltonianNodeSlot {
  slot: string;
  direction: WatchDirection;
  degree: number;
  class: SlotRealityClass;
  device_id: string | null;
  hardware_id: string | null;
  os_fingerprint: string | null;
  public_key_fingerprint: string | null;
  attestation: 'UNVERIFIED' | 'VERIFIED' | 'REVOKED';
  capability_lease: string | null;
  telemetry_source: 'SYNTHETIC' | 'MEASURED';
  health_state: 'UNKNOWN' | 'HEALTHY' | 'DEGRADED' | 'OFFLINE';
  evidence_level: EvidenceLevel;
  last_verified: string | null;
  receipt_id: string | null;
}

export interface MountCell {
  mount_id: string;
  resource_kind:
    | 'GIT_REPOSITORY'
    | 'CLOUD_FOLDER'
    | 'LOCAL_FILESYSTEM'
    | 'API'
    | 'DATABASE'
    | 'JETSON_EDGE_NODE'
    | 'MEDIA_STREAM'
    | 'XR_WORLD'
    | 'LEDGER_SHARD'
    | 'USER_SOVEREIGN_REPOSITORY';
  resource_locator: string;
  owner_scope: string;
  read_scope: string[];
  write_scope: string[];
  attestation: 'UNVERIFIED' | 'VERIFIED' | 'REVOKED';
  capability_lease: string | null;
  encryption_state: 'AT_REST_AND_IN_TRANSIT' | 'IN_TRANSIT_ONLY' | 'UNVERIFIED';
  last_verified: string | null;
  content_root_hash: string | null;
  health: 'HEALTHY' | 'DEGRADED' | 'QUARANTINED' | 'UNKNOWN';
  revocation_state: 'ACTIVE' | 'REVOKED';
}

export interface RemedyCard {
  remedy_id: string;
  created_at: string;
  defect: string;
  evidence: string[];
  proposed_action: string;
  required_authorization: string;
  expected_observable_result: string;
  rollback: string;
  verification_command: string;
  result: 'PENDING' | 'APPLIED_UNVERIFIED' | 'VERIFIED' | 'FAILED' | 'ROLLED_BACK';
  receipt_id: string;
  post_state_hash: string | null;
}

export interface EveVerificationRecord {
  verification_id: string;
  target_event_id: string | null;
  target_artifact_id: string | null;
  verifier: 'EVE-INDEPENDENT-VERIFIER';
  verdict: EveVerdict;
  discrepancies: string[];
  negative_evidence: string[];
  dissent_note: string | null;
  source_evidence_refs: string[];
  retest_requested: boolean;
  receipt_id: string;
  timestamp_utc: string;
  immutable: true;
}

export interface AuditedArtifactRecord {
  artifact_id: string;
  filename: string;
  classification:
    | 'VISUAL_POLICY_REFERENCE_SHELL'
    | 'GAIA_VISUALIZATION_PROTOTYPE'
    | 'PROVENANCE_REGISTRY_INPUT'
    | 'QUARANTINED_FROM_PRODUCTION'
    | 'PROTOTYPE_EXPERIMENTAL_MEDIA'
    | 'INGESTED_ARTIFACT';
  registry_state: 'DECLARED' | 'INDEXED' | 'HASHED' | 'VERIFIED' | 'EXECUTED' | 'PROMOTED';
  evidence_level: EvidenceLevel;
  risk: RiskLevel;
  ip_status: IpStatus;
  representation_class: RepresentationClass;
  content_sha256: string | null;
  quarantined: boolean;
  notes: string;
  required_remedies: string[];
  last_observed_at: string;
  receipt_id: string | null;
}

export interface TraversalRequest {
  source: CanonicalEntityVoice;
  destination: CanonicalEntityVoice;
  capability: string;
  authorization_id: string;
  actor_id: string;
  payload: Record<string, unknown>;
  payload_sha256?: string;
  evidence_refs: string[];
  approval_id?: string | null;
}

export interface ProductionPromotionInput {
  artifact_id: string;
  actor_id: string;
  authorization_id: string;
  receipt_id: string;
  offline_required?: boolean;
  is_mock_or_simulation?: boolean;
  predicates: {
    SOURCE_VALID: boolean;
    HASH_VALID: boolean;
    PROVENANCE_VALID: boolean;
    DEPENDENCIES_RESOLVED: boolean;
    EXECUTION_VALID: boolean;
    SECURITY_VALID: boolean;
    AUTHORIZATION_VALID: boolean;
    REPRODUCIBLE: boolean;
    LEDGER_COMMITTED: boolean;
    OFFLINE_VALID?: boolean;
  };
}

export interface NodeAttestationInput {
  slot: string;
  target_class: 'VIRTUAL' | 'PHYSICAL';
  device_id: string;
  hardware_id: string;
  os_fingerprint: string;
  attestation_verified: boolean;
  public_key_pem: string;
  capability_lease: string;
  health_state: 'HEALTHY' | 'DEGRADED' | 'OFFLINE';
  actor_id: string;
  authorization_id: string;
}

export interface PandoraBootstrapInput {
  account_id: string;
  repo_name: string;
  github_auth_mode: 'GITHUB_APP' | 'PAT' | 'NONE';
  github_installation_id?: string | null;
  custom_domain?: string | null;
  include_workflows?: boolean;
  workflow_approved_by?: string | null;
  public_world_files?: Record<string, string>;
  actor_id: string;
  authorization_id: string;
}

// ---------------------------------------------------------------------------
// 3. Private File & Formatting Helpers
// ---------------------------------------------------------------------------

const GENESIS_EVENT_HASH = '0'.repeat(64);
const SLOT_ID_RE = /^H:(FWD|REV):([0-3][0-9]{2})$/;
const FAKE_LOCATOR_RE = /(?:fake|dummy|placeholder|example\.com|todo|mock_|test_fake|lorem)/i;

export function formatHamiltonianSlot(direction: WatchDirection, degree: number): string {
  const norm = ((Math.floor(degree) % 360) + 360) % 360;
  return `H:${direction}:${String(norm).padStart(3, '0')}`;
}

export function parseHamiltonianSlot(slot: string): { direction: WatchDirection; degree: number } | null {
  const m = SLOT_ID_RE.exec(slot.trim());
  if (!m) return null;
  const degree = Number(m[2]);
  if (!Number.isInteger(degree) || degree < 0 || degree > 359) return null;
  return { direction: m[1] as WatchDirection, degree };
}

function writePrivateJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmpPath = `${filePath}.${crypto.randomUUID().slice(0, 8)}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.chmodSync(tmpPath, 0o600);
  fs.renameSync(tmpPath, filePath);
  fs.chmodSync(filePath, 0o600);
}

function readSafePrivateJson<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  const st = fs.lstatSync(filePath);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`Unsafe ledger/registry file (symlink/non-file): ${path.basename(filePath)}`);
  }
  if ((st.mode & 0o022) !== 0) {
    throw new Error(`Insecure file permissions (group/world-writable): ${path.basename(filePath)}`);
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function computeEnvironmentFingerprint(): string {
  return sha256Canonical({
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    release: os.release(),
    nodeVersion: process.version,
  }).slice(0, 24);
}

// ---------------------------------------------------------------------------
// 4. Section 20 Default Snapshot Artifact Classifications (Zero Fabrication)
// ---------------------------------------------------------------------------

function createInitialSection20Artifacts(): AuditedArtifactRecord[] {
  const nowIso = new Date().toISOString();
  return [
    {
      artifact_id: 'ART-SEC20-GODSWATCH',
      filename: 'godswatch_parsect_tracker.html',
      classification: 'VISUAL_POLICY_REFERENCE_SHELL',
      registry_state: 'INDEXED',
      evidence_level: 'L2',
      risk: 'LOW',
      ip_status: 'CLAIMED',
      representation_class: 'VISUALIZATION',
      content_sha256: null,
      quarantined: false,
      notes: 'Visual/policy reference shell expressing Gate remembrance, ADAM evidence, EVE verification, and local read-only posture.',
      required_remedies: ['Preserve local read-only separation when mounting backend /api/v1/adam/* APIs.'],
      last_observed_at: nowIso,
      receipt_id: null,
    },
    {
      artifact_id: 'ART-SEC20-GODSGIFT',
      filename: 'gaia-nexus-godsgift (3).html',
      classification: 'GAIA_VISUALIZATION_PROTOTYPE',
      registry_state: 'INDEXED',
      evidence_level: 'L2',
      risk: 'MEDIUM',
      ip_status: 'CLAIMED',
      representation_class: 'SIMULATION',
      content_sha256: null,
      quarantined: false,
      notes: 'WebGL2 Hamiltonian visualization prototype containing synthetic Jetson slot labels and browser-memory ledger display.',
      required_remedies: [
        'Replace unconditional Rights Secured labels with verified IP status vocabulary.',
        'Distinguish synthetic audio/Fourier values from measured sensors.',
        'Bind ledger UI to canonical backend receipts and node slots to attestation records.',
      ],
      last_observed_at: nowIso,
      receipt_id: null,
    },
    {
      artifact_id: 'ART-SEC20-BIBLIOTHEQUE',
      filename: 'bibliotheque_v34_registry.json',
      classification: 'PROVENANCE_REGISTRY_INPUT',
      registry_state: 'INDEXED',
      evidence_level: 'L2',
      risk: 'MEDIUM',
      ip_status: 'UNRESOLVED',
      representation_class: 'MEASURED',
      content_sha256: null,
      quarantined: false,
      notes: 'Provenance registry snapshot declaring 139 computed objects (33 primary, 106 support); contains test/fake-looking source identifiers so global promotion is blocked.',
      required_remedies: ['Promote each artifact independently after resolving fake/test locators.'],
      last_observed_at: nowIso,
      receipt_id: null,
    },
    {
      artifact_id: 'ART-SEC20-ISE-BYPASS',
      filename: 'MASTER_AUTHORITY_ISE_BYPASS.docx',
      classification: 'QUARANTINED_FROM_PRODUCTION',
      registry_state: 'DECLARED',
      evidence_level: 'L0',
      risk: 'CRITICAL',
      ip_status: 'UNRESOLVED',
      representation_class: 'MEASURED',
      content_sha256: null,
      quarantined: true,
      notes: 'Quarantined from production baseline: enables File/Printer Sharing, RDP, forces DNS resolver, imports Local Machine Trusted Root certificate, and uses silent error handling.',
      required_remedies: [
        'Require explicit target adapter, reversible config snapshot, verified cert fingerprint, issuer validation, Architect approval, least-privilege firewall rules, and rollback.',
      ],
      last_observed_at: nowIso,
      receipt_id: null,
    },
    {
      artifact_id: 'ART-SEC20-GOLDEN-ARMY',
      filename: 'GoldenArmy_Continuous_Engine.py',
      classification: 'PROTOTYPE_EXPERIMENTAL_MEDIA',
      registry_state: 'DECLARED',
      evidence_level: 'L1',
      risk: 'MEDIUM',
      ip_status: 'CLAIMED',
      representation_class: 'SIMULATION',
      content_sha256: null,
      quarantined: false,
      notes: 'Prototype/experimental media engine containing placeholder shader path and simulated clip generation.',
      required_remedies: ['Implement and verify real clip-generation execution path prior to promotion.'],
      last_observed_at: nowIso,
      receipt_id: null,
    },
  ];
}

// ---------------------------------------------------------------------------
// 5. ADAM_ENGINE_v1 Core Class
// ---------------------------------------------------------------------------

interface PersistedLedgerDisk {
  schema: 'adam.engine.v1.ledger/1.0';
  canonical_origin: typeof CANONICAL_ORIGIN;
  updated_at: string;
  entries: CanonicalMetadataEnvelope[];
  eve_verifications: EveVerificationRecord[];
  remedies: RemedyCard[];
  artifacts: AuditedArtifactRecord[];
}

interface PersistedNodesDisk {
  schema: 'adam.engine.v1.nodes/1.0';
  updated_at: string;
  attested_slots: HamiltonianNodeSlot[];
}

export class AdamEngineV1 {
  private readonly ledgerPath: string | null;
  private readonly nodesPath: string | null;
  private readonly crystalline: CrystallineAdmissionEngine;
  private readonly envFingerprint: string;

  private entries: CanonicalMetadataEnvelope[] = [];
  private eveVerifications: EveVerificationRecord[] = [];
  private remedies: RemedyCard[] = [];
  private artifacts = new Map<string, AuditedArtifactRecord>();
  private slots = new Map<string, HamiltonianNodeSlot>();
  private mountCells = new Map<string, MountCell>();

  constructor(options?: {
    ledgerPath?: string | null;
    nodesPath?: string | null;
    crystalline?: CrystallineAdmissionEngine;
  }) {
    this.crystalline = options?.crystalline ?? crystallineAdmissionEngine;
    this.ledgerPath =
      options?.ledgerPath === undefined
        ? path.resolve(process.cwd(), 'workspace', 'adam_engine_v1_ledger.json')
        : options.ledgerPath;
    this.nodesPath =
      options?.nodesPath === undefined
        ? path.resolve(process.cwd(), 'workspace', 'adam_engine_nodes.json')
        : options.nodesPath;
    this.envFingerprint = computeEnvironmentFingerprint();

    this.initialize720LogicalSlots();
    this.initializeDefaultMountCells();
    for (const art of createInitialSection20Artifacts()) {
      this.artifacts.set(art.artifact_id, art);
    }
    this.loadFromDisk();
  }

  private initialize720LogicalSlots(): void {
    this.slots.clear();
    for (const direction of ['FWD', 'REV'] as const) {
      for (let deg = 0; deg < 360; deg++) {
        const slot = formatHamiltonianSlot(direction, deg);
        this.slots.set(slot, {
          slot,
          direction,
          degree: deg,
          class: 'LOGICAL',
          device_id: null,
          hardware_id: null,
          os_fingerprint: null,
          public_key_fingerprint: null,
          attestation: 'UNVERIFIED',
          capability_lease: null,
          telemetry_source: 'SYNTHETIC',
          health_state: 'UNKNOWN',
          evidence_level: 'L0',
          last_verified: null,
          receipt_id: null,
        });
      }
    }
  }

  private initializeDefaultMountCells(): void {
    this.mountCells.set('MOUNT-LEDGER-SHARD-001', {
      mount_id: 'MOUNT-LEDGER-SHARD-001',
      resource_kind: 'LEDGER_SHARD',
      resource_locator: this.ledgerPath ? `local://${path.basename(this.ledgerPath)}` : 'memory://adam_engine_v1',
      owner_scope: 'ADAM',
      read_scope: ['GOD', 'ADAM', 'EVE', 'ARCHITECT', 'GAIA:READ_ONLY'],
      write_scope: ['ADAM'],
      attestation: 'VERIFIED',
      capability_lease: 'lease:adam-ledger-append',
      encryption_state: 'AT_REST_AND_IN_TRANSIT',
      last_verified: new Date().toISOString(),
      content_root_hash: GENESIS_EVENT_HASH,
      health: 'HEALTHY',
      revocation_state: 'ACTIVE',
    });
  }

  private loadFromDisk(): void {
    if (this.ledgerPath && fs.existsSync(this.ledgerPath)) {
      const disk = readSafePrivateJson<PersistedLedgerDisk>(this.ledgerPath);
      if (disk && Array.isArray(disk.entries)) {
        this.entries = disk.entries;
      }
      if (disk && Array.isArray(disk.eve_verifications)) {
        this.eveVerifications = disk.eve_verifications;
      }
      if (disk && Array.isArray(disk.remedies)) {
        this.remedies = disk.remedies;
      }
      if (disk && Array.isArray(disk.artifacts)) {
        for (const a of disk.artifacts) {
          this.artifacts.set(a.artifact_id, a);
        }
      }
    }
    if (this.nodesPath && fs.existsSync(this.nodesPath)) {
      const nodesDisk = readSafePrivateJson<PersistedNodesDisk>(this.nodesPath);
      if (nodesDisk && Array.isArray(nodesDisk.attested_slots)) {
        for (const s of nodesDisk.attested_slots) {
          if (this.slots.has(s.slot)) {
            this.slots.set(s.slot, s);
          }
        }
      }
    }
    this.updateLedgerMountHash();
  }

  private persistLedger(): void {
    this.updateLedgerMountHash();
    if (!this.ledgerPath) return;
    const disk: PersistedLedgerDisk = {
      schema: 'adam.engine.v1.ledger/1.0',
      canonical_origin: CANONICAL_ORIGIN,
      updated_at: new Date().toISOString(),
      entries: this.entries,
      eve_verifications: this.eveVerifications,
      remedies: this.remedies,
      artifacts: Array.from(this.artifacts.values()),
    };
    writePrivateJsonAtomic(this.ledgerPath, disk);
  }

  private persistAttestedNodes(): void {
    if (!this.nodesPath) return;
    const attested = Array.from(this.slots.values()).filter((s) => s.class !== 'LOGICAL' || s.attestation !== 'UNVERIFIED');
    const disk: PersistedNodesDisk = {
      schema: 'adam.engine.v1.nodes/1.0',
      updated_at: new Date().toISOString(),
      attested_slots: attested,
    };
    writePrivateJsonAtomic(this.nodesPath, disk);
  }

  private updateLedgerMountHash(): void {
    const cell = this.mountCells.get('MOUNT-LEDGER-SHARD-001');
    if (cell) {
      cell.content_root_hash = this.getHeadHash();
      cell.last_verified = new Date().toISOString();
    }
  }

  public getHeadHash(): string {
    return this.entries.length > 0
      ? this.entries[this.entries.length - 1].chain.event_hash
      : GENESIS_EVENT_HASH;
  }

  public getWatchTick(direction: WatchDirection = 'FWD', degree?: number) {
    const now = new Date();
    const resolvedDeg =
      typeof degree === 'number' && Number.isFinite(degree)
        ? ((Math.floor(degree) % 360) + 360) % 360
        : (now.getUTCSeconds() * 6 + Math.floor(now.getUTCMilliseconds() / 167)) % 360;
    const slotId = formatHamiltonianSlot(direction, resolvedDeg);
    const slot = this.slots.get(slotId)!;
    return {
      timestamp_utc: now.toISOString(),
      monotonic_ns: process.hrtime.bigint().toString(),
      degree: resolvedDeg,
      direction,
      slot_id: slotId,
      slot_class: slot.class,
      nexus_origin: CANONICAL_ORIGIN,
      telemetry_source: slot.telemetry_source,
      telemetry_trust_class: slot.attestation,
      parent_event_hash: this.getHeadHash(),
      authorizes_action: false as const,
    };
  }

  // -------------------------------------------------------------------------
  // 5.1 Canonical Append-Only Ledger Event Writer (Section 12 & 18)
  // -------------------------------------------------------------------------

  public appendCanonicalEvent(params: {
    actor_id: string;
    actor_type: CanonicalEntityVoice | 'SYSTEM' | 'EXTERNAL';
    session_id?: string | null;
    tenant_id?: string;
    module: string;
    action: string;
    stage: EvidencePipelineStage;
    capability?: string | null;
    authorization_id?: string | null;
    approval_id?: string | null;
    source_system?: string;
    source_artifact_id?: string | null;
    source_uri?: string | null;
    source_commit?: string | null;
    payload: Record<string, unknown>;
    input_sha256?: string | null;
    output_sha256?: string | null;
    artifact_sha256?: string | null;
    device_id?: string | null;
    node_class?: SlotRealityClass;
    representation_class?: RepresentationClass;
    evidence_level: EvidenceLevel;
    evidence_refs?: string[];
    verification_status: EveVerdict;
    verifier: string;
    risk: RiskLevel;
    risk_reason: string;
    policy_decision: PolicyDecision;
    remedy_id?: string | null;
    ip_provenance?: Partial<IpProvenanceRecord>;
    provider_tracking?: ExternalProviderRecord | null;
    data_classification?: 'PUBLIC' | 'INTERNAL' | 'RESTRICTED' | 'QUARANTINED';
    watch_direction?: WatchDirection;
    watch_degree?: number;
  }): CanonicalMetadataEnvelope {
    // Secret scan & redaction BEFORE hashing and persistence (Section 12, 21)
    const scan = scanAndRedactSecrets(params.payload);
    const sanitizedPayload = (scan.sanitized && typeof scan.sanitized === 'object'
      ? scan.sanitized
      : { value: scan.sanitized }) as Record<string, unknown>;

    const tick = this.getWatchTick(params.watch_direction ?? 'FWD', params.watch_degree);
    const event_id = `evt_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const receipt_id = `rcpt_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const ledger_sequence = this.entries.length + 1;
    const parent_event_hash = this.getHeadHash();
    const payload_sha256 = sha256Canonical(sanitizedPayload);

    const ipStatus: IpStatus = params.ip_provenance?.ip_status ?? 'UNRESOLVED';
    const ipProvenance: IpProvenanceRecord = {
      formation_mode: params.ip_provenance?.formation_mode ?? 'UNKNOWN',
      claimed_creator: params.ip_provenance?.claimed_creator ?? null,
      declared_attribution: params.ip_provenance?.declared_attribution ?? null,
      verified_rights_holder: params.ip_provenance?.verified_rights_holder ?? null,
      contributors: params.ip_provenance?.contributors ?? [],
      rights_basis: params.ip_provenance?.rights_basis ?? null,
      license: params.ip_provenance?.license ?? null,
      third_party_components: params.ip_provenance?.third_party_components ?? [],
      ip_status: ipStatus,
      ip_categories: params.ip_provenance?.ip_categories ?? [],
      ownership_evidence_refs: params.ip_provenance?.ownership_evidence_refs ?? [],
    };

    const envelopeBody = {
      identity: {
        event_id,
        receipt_id,
        schema_version: 'adam.envelope/v1.0' as const,
        tenant_id: params.tenant_id || 'cryptic-news-llc',
        actor_id: params.actor_id,
        actor_type: params.actor_type,
        session_id: params.session_id ?? null,
      },
      time: {
        timestamp_utc: tick.timestamp_utc,
        monotonic_ns: tick.monotonic_ns,
        watch_direction: tick.direction,
        watch_degree: tick.degree,
        hamiltonian_slot: tick.slot_id,
      },
      origin: {
        nexus_origin: CANONICAL_ORIGIN,
        source_system: params.source_system || ADAM_ENGINE_NAME,
        source_artifact_id: params.source_artifact_id ?? null,
        source_uri: params.source_uri ?? null,
        source_commit: params.source_commit ?? null,
      },
      action: {
        module: params.module,
        action: params.action,
        stage: params.stage,
        capability: params.capability ?? null,
        authorization_id: params.authorization_id ?? null,
        approval_id: params.approval_id ?? null,
      },
      payload_integrity: {
        payload_sha256,
        input_sha256: params.input_sha256 ?? payload_sha256,
        output_sha256: params.output_sha256 ?? null,
        artifact_sha256: params.artifact_sha256 ?? null,
        normalized_sha256: payload_sha256,
      },
      runtime: {
        environment_fingerprint: this.envFingerprint,
        device_id: params.device_id ?? null,
        node_class: params.node_class ?? 'LOGICAL',
        runtime_version: `node-${process.version}`,
        network_state: 'LOCAL_OBSERVED_UNVERIFIED_EXTERNAL_VLAN',
        representation_class: params.representation_class ?? 'MEASURED',
      },
      evidence: {
        evidence_level: params.evidence_level,
        evidence_refs: params.evidence_refs ?? [],
        verification_status: params.verification_status,
        verifier: params.verifier,
        test_definition_sha256: null,
        exit_code: null,
        stdout_sha256: null,
        stderr_sha256: null,
      },
      risk: {
        risk: scan.violations.length > 0 ? 'HIGH' : params.risk,
        risk_reason:
          scan.violations.length > 0
            ? `${params.risk_reason} | Redacted ${scan.violations.length} secret violation(s).`
            : params.risk_reason,
        policy_decision: params.policy_decision,
        remedy_id: params.remedy_id ?? null,
      },
      ip_provenance: ipProvenance,
      provider_tracking: params.provider_tracking ?? null,
      privacy: {
        data_classification: params.data_classification ?? 'INTERNAL',
        consent_basis: 'OPERATOR_GOVERNED_AUDIT_TRAIL',
        retention_class: 'APPEND_ONLY_IMMUTABLE',
        redaction_state:
          scan.violations.length > 0
            ? ('REDACTED_VIOLATION_DETECTED' as const)
            : ('CONFIRMED_NO_SECRETS' as const),
        redaction_violations_count: scan.violations.length,
      },
      payload: sanitizedPayload,
    };

    const event_hash = sha256Canonical({
      parent_event_hash,
      ledger_sequence,
      ...envelopeBody,
    });
    const signature = this.crystalline.signingService.signCanonical({
      event_id,
      receipt_id,
      ledger_sequence,
      parent_event_hash,
      event_hash,
    });

    const fullEnvelope: CanonicalMetadataEnvelope = {
      ...envelopeBody,
      chain: {
        parent_event_hash,
        event_hash,
        ledger_sequence,
        signature,
      },
    };

    this.entries.push(fullEnvelope);
    this.persistLedger();
    return fullEnvelope;
  }

  public verifyLedgerChain(): {
    valid: boolean;
    total_entries: number;
    head_hash: string;
    broken_at_sequence: number | null;
    reason: string;
  } {
    let expectedPrev = GENESIS_EVENT_HASH;
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      if (entry.chain.ledger_sequence !== i + 1) {
        return {
          valid: false,
          total_entries: this.entries.length,
          head_hash: this.getHeadHash(),
          broken_at_sequence: i + 1,
          reason: `Sequence mismatch at index ${i}: expected ${i + 1}, got ${entry.chain.ledger_sequence}`,
        };
      }
      if (entry.chain.parent_event_hash !== expectedPrev) {
        return {
          valid: false,
          total_entries: this.entries.length,
          head_hash: this.getHeadHash(),
          broken_at_sequence: i + 1,
          reason: `Broken parent_event_hash link at sequence ${i + 1}`,
        };
      }
      const { chain, ...bodyWithoutChain } = entry;
      const recomputed = sha256Canonical({
        parent_event_hash: chain.parent_event_hash,
        ledger_sequence: chain.ledger_sequence,
        ...bodyWithoutChain,
      });
      if (recomputed !== chain.event_hash) {
        return {
          valid: false,
          total_entries: this.entries.length,
          head_hash: this.getHeadHash(),
          broken_at_sequence: i + 1,
          reason: `Tampered payload/metadata detected at sequence ${i + 1} (event_hash mismatch)`,
        };
      }
      expectedPrev = chain.event_hash;
    }

    return {
      valid: true,
      total_entries: this.entries.length,
      head_hash: expectedPrev,
      broken_at_sequence: null,
      reason:
        this.entries.length === 0
          ? 'ADAM_ENGINE_v1 ledger initialized at genesis (0 entries).'
          : `All ${this.entries.length} ADAM_ENGINE_v1 ledger entries verified (SHA-256 chain intact).`,
    };
  }

  public getLedgerEntry(id: string): CanonicalMetadataEnvelope | null {
    const key = id.trim();
    return (
      this.entries.find(
        (e) => e.identity.event_id === key || e.identity.receipt_id === key
      ) ?? null
    );
  }

  public listRecentLedgerEntries(limit = 25): CanonicalMetadataEnvelope[] {
    const n = Math.max(1, Math.min(200, Math.floor(limit)));
    return this.entries.slice(-n).reverse();
  }

  // -------------------------------------------------------------------------
  // 5.2 Section 2 — Duality & Traversal Law Gate
  // -------------------------------------------------------------------------

  public evaluateTraversal(req: TraversalRequest): AdamApiResponse<{
    permitted: boolean;
    route: string;
    checks: Array<{ rule: string; passed: boolean; detail: string }>;
  }> {
    const route = `${req.source} -> ${req.destination}`;
    const checks: Array<{ rule: string; passed: boolean; detail: string }> = [];
    const errors: string[] = [];

    // Canonical Duality Law: GOD <-> GAIA no direct crossing; only ADAM <-> EVE may traverse under policy
    const isDirectGodGaia =
      (req.source === 'GOD' && req.destination === 'GAIA') ||
      (req.source === 'GAIA' && req.destination === 'GOD');
    const isControlledAdamEve =
      (req.source === 'ADAM' && req.destination === 'EVE') ||
      (req.source === 'EVE' && req.destination === 'ADAM');

    if (isDirectGodGaia) {
      errors.push('DUALITY_VIOLATION: GOD <-> GAIA direct crossing is strictly forbidden by Canonical Traversal Law.');
    }
    if (!isControlledAdamEve) {
      errors.push(`TRAVERSAL_ROUTE_DENIED: Route '${route}' is not an authorized controlled crossing (only ADAM <-> EVE may traverse the Singularity Gate).`);
    }
    checks.push({
      rule: 'DUALITY_BOUNDARY',
      passed: isControlledAdamEve && !isDirectGodGaia,
      detail: isControlledAdamEve
        ? `Route '${route}' satisfies ADAM <-> EVE controlled traversal boundary.`
        : `Route '${route}' violates Gate duality boundary.`,
    });

    // 8 Traversal Conditions (Section 2)
    const computedHash = sha256Canonical(req.payload || {});
    const hashValid = !req.payload_sha256 || req.payload_sha256 === computedHash;
    const capValid = Boolean(req.capability && req.capability.trim().length >= 3);
    const authValid = Boolean(req.authorization_id && req.authorization_id.trim().length >= 4);
    const evValid = Array.isArray(req.evidence_refs) && req.evidence_refs.length > 0;

    checks.push({ rule: 'EXPLICIT_CAPABILITY', passed: capValid, detail: capValid ? `capability=${req.capability}` : 'Missing explicit capability.' });
    checks.push({ rule: 'VALID_AUTHORIZATION', passed: authValid, detail: authValid ? `authorization_id=${req.authorization_id}` : 'Missing server authorization ID.' });
    checks.push({ rule: 'EVIDENCE_REQUIREMENTS', passed: evValid, detail: evValid ? `${req.evidence_refs.length} evidence ref(s)` : 'No evidence_refs provided.' });
    checks.push({ rule: 'PAYLOAD_HASH_MATCH', passed: hashValid, detail: hashValid ? `sha256=${computedHash.slice(0, 16)}…` : 'Declared payload_sha256 does not match computed hash.' });

    if (!capValid) errors.push('MISSING_CAPABILITY');
    if (!authValid) errors.push('MISSING_AUTHORIZATION');
    if (!evValid) errors.push('INSUFFICIENT_EVIDENCE_REFS');
    if (!hashValid) errors.push('PAYLOAD_HASH_MISMATCH');

    const permitted = errors.length === 0;
    const policy: PolicyDecision = permitted ? 'ALLOW' : isDirectGodGaia ? 'QUARANTINE' : 'DENY';

    const env = this.appendCanonicalEvent({
      actor_id: req.actor_id,
      actor_type: req.source,
      module: 'singularity-gate',
      action: 'TRAVERSE',
      stage: permitted ? 'LEDGER_COMMIT' : 'QUARANTINE',
      capability: req.capability || null,
      authorization_id: req.authorization_id || null,
      approval_id: req.approval_id ?? null,
      payload: { route, checks, requested_payload_sha256: computedHash },
      input_sha256: computedHash,
      evidence_level: permitted ? 'L4' : 'L2',
      evidence_refs: req.evidence_refs,
      verification_status: permitted ? 'PASS' : 'FAIL',
      verifier: 'GOD-POLICY-GATE',
      risk: isDirectGodGaia ? 'CRITICAL' : permitted ? 'LOW' : 'HIGH',
      risk_reason: permitted
        ? `Controlled traversal '${route}' permitted under policy.`
        : `Traversal '${route}' blocked by Crossvoid/GOD policy: ${errors.join('; ')}`,
      policy_decision: policy,
      data_classification: permitted ? 'INTERNAL' : 'QUARANTINED',
    });

    return {
      ok: permitted,
      status: permitted ? 'COMPLETE' : 'BLOCKED',
      event_id: env.identity.event_id,
      receipt_id: env.identity.receipt_id,
      evidence_level: env.evidence.evidence_level,
      policy,
      result: { permitted, route, checks },
      errors,
      warnings: [],
    };
  }

  // -------------------------------------------------------------------------
  // 5.3 Section 9 & 19 — Artifact Ingestion (Discover -> Quarantine -> Hash -> Provenance)
  // -------------------------------------------------------------------------

  public ingestArtifact(params: {
    filename: string;
    source_locator: string;
    content: unknown;
    actor_id: string;
    authorization_id: string;
    representation_class?: RepresentationClass;
    ip_status?: IpStatus;
    formation_mode?: FormationMode;
    declared_attribution?: string | null;
    verified_rights_holder?: string | null;
    contributors?: ContributorRecord[];
    provider_tracking?: ExternalProviderRecord | null;
  }): AdamApiResponse<{
    artifact: AuditedArtifactRecord;
    stages_executed: EvidencePipelineStage[];
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Reject unconditional RIGHTS_SECURED string in ip_status
    const rawIp = String(params.ip_status || 'UNRESOLVED');
    if (rawIp === 'RIGHTS_SECURED') {
      errors.push('INVALID_IP_STATUS: RIGHTS_SECURED cannot be assigned as a legal conclusion without verified legal proof.');
    }

    const secretScan = scanAndRedactSecrets(params.content);
    const hasFakeLocator = FAKE_LOCATOR_RE.test(params.source_locator) || FAKE_LOCATOR_RE.test(params.filename);
    const quarantined = secretScan.violations.length > 0 || hasFakeLocator;

    if (secretScan.violations.length > 0) {
      warnings.push(`Crossvoid quarantined artifact: detected & redacted ${secretScan.violations.length} secret pattern(s).`);
    }
    if (hasFakeLocator) {
      warnings.push('Unresolved test/fake locator detected; artifact quarantined from production promotion.');
    }

    const contentHash = sha256Canonical(secretScan.sanitized);
    const artifact_id = `ART-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
    const stages_executed: EvidencePipelineStage[] = [
      'DISCOVER',
      'QUARANTINE',
      'OBSERVE',
      'NORMALIZE',
      'CLASSIFY',
      'HASH',
      'PROVENANCE',
    ];

    const env = this.appendCanonicalEvent({
      actor_id: params.actor_id,
      actor_type: 'ADAM',
      module: 'adam-artifact-ingestor',
      action: 'ARTIFACT_INGEST',
      stage: quarantined ? 'QUARANTINE' : 'PROVENANCE',
      capability: 'adam.artifact.ingest',
      authorization_id: params.authorization_id,
      source_artifact_id: artifact_id,
      source_uri: params.source_locator,
      payload: {
        artifact_id,
        filename: params.filename,
        source_locator: params.source_locator,
        stages_executed,
        quarantined,
        content_sha256: contentHash,
      },
      artifact_sha256: contentHash,
      representation_class: params.representation_class ?? 'MEASURED',
      evidence_level: quarantined ? 'L1' : 'L2',
      evidence_refs: [`sha256:${contentHash}`],
      verification_status: quarantined ? 'UNVERIFIED' : 'PASS',
      verifier: 'ADAM-INGESTOR',
      risk: quarantined ? 'HIGH' : 'LOW',
      risk_reason: quarantined
        ? 'Artifact quarantined by Crossvoid (secret pattern or fake/test locator).'
        : 'Artifact normalized, hashed, and provenance-indexed.',
      policy_decision: quarantined ? 'QUARANTINE' : 'ALLOW',
      ip_provenance: {
        formation_mode: params.formation_mode ?? 'UNKNOWN',
        declared_attribution: params.declared_attribution ?? null,
        verified_rights_holder: params.verified_rights_holder ?? null,
        contributors: params.contributors ?? [],
        ip_status:
          rawIp === 'RIGHTS_SECURED'
            ? 'UNRESOLVED'
            : ((params.ip_status ?? 'CLAIMED') as IpStatus),
      },
      provider_tracking: params.provider_tracking ?? null,
      data_classification: quarantined ? 'QUARANTINED' : 'INTERNAL',
    });

    const record: AuditedArtifactRecord = {
      artifact_id,
      filename: params.filename.trim(),
      classification: quarantined ? 'QUARANTINED_FROM_PRODUCTION' : 'INGESTED_ARTIFACT',
      registry_state: quarantined ? 'INDEXED' : 'HASHED',
      evidence_level: quarantined ? 'L1' : 'L2',
      risk: quarantined ? 'HIGH' : 'LOW',
      ip_status: rawIp === 'RIGHTS_SECURED' ? 'UNRESOLVED' : ((params.ip_status ?? 'CLAIMED') as IpStatus),
      representation_class: params.representation_class ?? 'MEASURED',
      content_sha256: contentHash,
      quarantined,
      notes: quarantined
        ? `Quarantined during ingestion (${warnings.join(' ')})`
        : `Hashed & indexed from ${params.source_locator}`,
      required_remedies: quarantined
        ? ['Resolve secret/locator defects and pass independent EVE verification before promotion.']
        : ['Run independent EVE verification (L3/L4) before production promotion.'],
      last_observed_at: env.time.timestamp_utc,
      receipt_id: env.identity.receipt_id,
    };

    this.artifacts.set(artifact_id, record);
    this.persistLedger();

    return {
      ok: errors.length === 0,
      status: errors.length > 0 ? 'FAILED' : quarantined ? 'BLOCKED' : 'COMPLETE',
      event_id: env.identity.event_id,
      receipt_id: env.identity.receipt_id,
      evidence_level: record.evidence_level,
      policy: quarantined ? 'QUARANTINE' : 'ALLOW',
      result: { artifact: record, stages_executed },
      errors,
      warnings,
    };
  }

  // -------------------------------------------------------------------------
  // 5.4 Section 1.3 — Independent EVE Verification & Dissent Preservation
  // -------------------------------------------------------------------------

  public runEveVerification(params: {
    target_event_id?: string | null;
    target_artifact_id?: string | null;
    claimed_verdict?: EveVerdict;
    discrepancies?: string[];
    negative_evidence?: string[];
    dissent_note?: string | null;
    source_evidence_refs?: string[];
    retest_requested?: boolean;
    actor_id: string;
    authorization_id: string;
  }): AdamApiResponse<EveVerificationRecord> {
    const discrepancies = [...(params.discrepancies ?? [])];
    const negativeEvidence = [...(params.negative_evidence ?? [])];
    let verdict: EveVerdict = params.claimed_verdict ?? 'UNVERIFIED';

    // Independent ledger & artifact cross-check by EVE
    if (params.target_event_id) {
      const targetEvt = this.getLedgerEntry(params.target_event_id);
      if (!targetEvt) {
        discrepancies.push(`Target event '${params.target_event_id}' not found in canonical ledger.`);
        verdict = 'FAIL';
      } else {
        const chain = this.verifyLedgerChain();
        if (!chain.valid) {
          discrepancies.push(`Ledger chain integrity failure: ${chain.reason}`);
          verdict = 'FAIL';
        }
      }
    }

    if (params.target_artifact_id) {
      const art = this.artifacts.get(params.target_artifact_id);
      if (!art) {
        discrepancies.push(`Target artifact '${params.target_artifact_id}' not found in registry.`);
        verdict = 'INSUFFICIENT_EVIDENCE';
      } else if (art.quarantined) {
        negativeEvidence.push(`Artifact '${art.filename}' is quarantined (${art.risk}); cannot be promoted.`);
        if (verdict === 'PASS') verdict = 'CONFLICT';
      }
    }

    if (discrepancies.length > 0 && verdict === 'PASS') {
      verdict = 'CONFLICT';
    }

    const env = this.appendCanonicalEvent({
      actor_id: params.actor_id,
      actor_type: 'EVE',
      module: 'eve-independent-verifier',
      action: 'EVE_VERIFY',
      stage: 'VERIFY',
      capability: 'eve.verify.independent',
      authorization_id: params.authorization_id,
      source_artifact_id: params.target_artifact_id ?? null,
      payload: {
        target_event_id: params.target_event_id ?? null,
        target_artifact_id: params.target_artifact_id ?? null,
        verdict,
        discrepancies,
        negative_evidence: negativeEvidence,
        dissent_note: params.dissent_note ?? null,
        retest_requested: Boolean(params.retest_requested),
      },
      evidence_level: verdict === 'PASS' ? 'L3' : 'L2',
      evidence_refs: params.source_evidence_refs ?? [],
      verification_status: verdict,
      verifier: 'EVE-INDEPENDENT-VERIFIER',
      risk: verdict === 'FAIL' || verdict === 'CONFLICT' ? 'HIGH' : verdict === 'PASS' ? 'LOW' : 'MEDIUM',
      risk_reason:
        params.dissent_note ||
        `Independent EVE verification verdict=${verdict} (preserved immutably; cannot be suppressed by ADAM).`,
      policy_decision: verdict === 'PASS' ? 'ALLOW' : 'DENY',
    });

    const eveRec: EveVerificationRecord = {
      verification_id: `eve_${crypto.randomUUID().slice(0, 12)}`,
      target_event_id: params.target_event_id ?? null,
      target_artifact_id: params.target_artifact_id ?? null,
      verifier: 'EVE-INDEPENDENT-VERIFIER',
      verdict,
      discrepancies,
      negative_evidence: negativeEvidence,
      dissent_note: params.dissent_note ?? null,
      source_evidence_refs: params.source_evidence_refs ?? [],
      retest_requested: Boolean(params.retest_requested),
      receipt_id: env.identity.receipt_id,
      timestamp_utc: env.time.timestamp_utc,
      immutable: true,
    };

    this.eveVerifications.push(eveRec);
    this.persistLedger();

    return {
      ok: true,
      status: 'COMPLETE',
      event_id: env.identity.event_id,
      receipt_id: env.identity.receipt_id,
      evidence_level: env.evidence.evidence_level,
      policy: env.risk.policy_decision,
      result: eveRec,
      errors: [],
      warnings: discrepancies.length > 0 ? discrepancies : [],
    };
  }

  public listEveVerifications(limit = 25): EveVerificationRecord[] {
    return this.eveVerifications.slice(-limit).reverse();
  }

  // -------------------------------------------------------------------------
  // 5.5 Section 9.1 — Remedy Card Engine (With Mandatory Rollback Metadata)
  // -------------------------------------------------------------------------

  public recordRemedyCard(params: {
    defect: string;
    evidence: string[];
    proposed_action: string;
    required_authorization: string;
    expected_observable_result: string;
    rollback: string;
    verification_command: string;
    actor_id: string;
    authorization_id: string;
  }): AdamApiResponse<RemedyCard> {
    const errors: string[] = [];
    if (!params.defect?.trim()) errors.push('MISSING_DEFECT');
    if (!Array.isArray(params.evidence) || params.evidence.length === 0) errors.push('MISSING_EVIDENCE');
    if (!params.rollback?.trim()) errors.push('MISSING_ROLLBACK_METADATA: Every privileged remedy requires rollback metadata.');
    if (!params.verification_command?.trim()) errors.push('MISSING_VERIFICATION_COMMAND');

    if (errors.length > 0) {
      return {
        ok: false,
        status: 'FAILED',
        event_id: null,
        receipt_id: null,
        evidence_level: 'L0',
        policy: 'DENY',
        result: null as unknown as RemedyCard,
        errors,
        warnings: [],
      };
    }

    const remedy_id = `REM-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
    const env = this.appendCanonicalEvent({
      actor_id: params.actor_id,
      actor_type: 'ADAM',
      module: 'adam-remedy-engine',
      action: 'LOOKUP_OR_REGISTER_REMEDY',
      stage: 'LOOKUP_REMEDY',
      capability: 'adam.remedy.register',
      authorization_id: params.authorization_id,
      remedy_id,
      payload: {
        remedy_id,
        defect: params.defect,
        proposed_action: params.proposed_action,
        required_authorization: params.required_authorization,
        rollback: params.rollback,
        verification_command: params.verification_command,
      },
      evidence_level: 'L2',
      evidence_refs: params.evidence,
      verification_status: 'UNVERIFIED',
      verifier: 'ADAM-REMEDY-ENGINE',
      risk: 'MEDIUM',
      risk_reason: `Remedy card ${remedy_id} registered with rollback plan; awaits authorization & re-verification.`,
      policy_decision: 'REQUIRE_APPROVAL',
    });

    const card: RemedyCard = {
      remedy_id,
      created_at: env.time.timestamp_utc,
      defect: params.defect.trim(),
      evidence: [...params.evidence],
      proposed_action: params.proposed_action.trim(),
      required_authorization: params.required_authorization.trim(),
      expected_observable_result: params.expected_observable_result.trim(),
      rollback: params.rollback.trim(),
      verification_command: params.verification_command.trim(),
      result: 'PENDING',
      receipt_id: env.identity.receipt_id,
      post_state_hash: null,
    };

    this.remedies.push(card);
    this.persistLedger();

    return {
      ok: true,
      status: 'COMPLETE',
      event_id: env.identity.event_id,
      receipt_id: env.identity.receipt_id,
      evidence_level: 'L2',
      policy: 'REQUIRE_APPROVAL',
      result: card,
      errors: [],
      warnings: [],
    };
  }

  public listRemedies(): RemedyCard[] {
    return [...this.remedies].reverse();
  }

  // -------------------------------------------------------------------------
  // 5.6 Section 4.2 & 25 — 720-Slot Hamiltonian Registry & Node Attestation
  // -------------------------------------------------------------------------

  public listNodeSlots(filter?: {
    direction?: WatchDirection;
    slotClass?: SlotRealityClass;
    limit?: number;
    offset?: number;
  }): {
    total: number;
    counts: Record<SlotRealityClass, number>;
    slots: HamiltonianNodeSlot[];
  } {
    const all = Array.from(this.slots.values());
    const counts: Record<SlotRealityClass, number> = { LOGICAL: 0, VIRTUAL: 0, PHYSICAL: 0 };
    for (const s of all) counts[s.class] += 1;

    let filtered = all;
    if (filter?.direction) filtered = filtered.filter((s) => s.direction === filter.direction);
    if (filter?.slotClass) filtered = filtered.filter((s) => s.class === filter.slotClass);

    const offset = Math.max(0, filter?.offset ?? 0);
    const limit = Math.max(1, Math.min(720, filter?.limit ?? 60));
    return {
      total: filtered.length,
      counts,
      slots: filtered.slice(offset, offset + limit),
    };
  }

  public attestNodeSlot(input: NodeAttestationInput): AdamApiResponse<HamiltonianNodeSlot | null> {
    const parsed = parseHamiltonianSlot(input.slot);
    const errors: string[] = [];
    if (!parsed) {
      errors.push(`INVALID_SLOT_ID: '${input.slot}' must match H:FWD:000..359 or H:REV:000..359.`);
    }
    if (!input.device_id?.trim()) errors.push('MISSING_DEVICE_ID');
    if (!input.hardware_id?.trim()) errors.push('MISSING_HARDWARE_IDENTIFIER');
    if (!input.os_fingerprint?.trim()) errors.push('MISSING_OS_FINGERPRINT');
    if (input.attestation_verified !== true) errors.push('ATTESTATION_NOT_VERIFIED');
    if (!input.capability_lease?.trim()) errors.push('MISSING_CAPABILITY_LEASE');

    let pubKeyFp: string | null = null;
    if (!input.public_key_pem?.trim()) {
      errors.push('MISSING_PUBLIC_KEY_PEM');
    } else if (/PRIVATE KEY/i.test(input.public_key_pem)) {
      errors.push('PRIVATE_KEY_REJECTED: Never submit private key for node attestation.');
    } else {
      try {
        const keyObj = crypto.createPublicKey(input.public_key_pem.trim());
        const spki = keyObj.export({ type: 'spki', format: 'der' });
        pubKeyFp = crypto.createHash('sha256').update(spki).digest('hex');
      } catch {
        errors.push('INVALID_PUBLIC_KEY_PEM');
      }
    }

    if (errors.length > 0 || !parsed) {
      const failEnv = this.appendCanonicalEvent({
        actor_id: input.actor_id,
        actor_type: 'ADAM',
        module: 'hamiltonian-node-attestor',
        action: 'NODE_ATTEST_REJECTED',
        stage: 'QUARANTINE',
        capability: 'adam.node.attest',
        authorization_id: input.authorization_id,
        payload: { slot: input.slot, target_class: input.target_class, errors },
        evidence_level: 'L0',
        verification_status: 'FAIL',
        verifier: 'ADAM-NODE-ATTESTOR',
        risk: 'HIGH',
        risk_reason: `Node slot attestation rejected: ${errors.join('; ')}`,
        policy_decision: 'DENY',
      });
      return {
        ok: false,
        status: 'FAILED',
        event_id: failEnv.identity.event_id,
        receipt_id: failEnv.identity.receipt_id,
        evidence_level: 'L0',
        policy: 'DENY',
        result: null,
        errors,
        warnings: [],
      };
    }

    const nowIso = new Date().toISOString();
    const env = this.appendCanonicalEvent({
      actor_id: input.actor_id,
      actor_type: 'ADAM',
      module: 'hamiltonian-node-attestor',
      action: 'NODE_ATTEST',
      stage: 'VERIFY',
      capability: input.capability_lease,
      authorization_id: input.authorization_id,
      device_id: input.device_id.trim(),
      node_class: input.target_class,
      watch_direction: parsed.direction,
      watch_degree: parsed.degree,
      payload: {
        slot: input.slot,
        class: input.target_class,
        device_id: input.device_id.trim(),
        hardware_id: input.hardware_id.trim(),
        os_fingerprint: input.os_fingerprint.trim(),
        public_key_fingerprint: pubKeyFp,
        health_state: input.health_state,
      },
      evidence_level: 'L4',
      evidence_refs: [`pubkey:${pubKeyFp}`, `lease:${input.capability_lease}`],
      verification_status: 'PASS',
      verifier: 'ADAM-NODE-ATTESTOR',
      risk: 'LOW',
      risk_reason: `Slot ${input.slot} attested as ${input.target_class} device '${input.device_id.trim()}'.`,
      policy_decision: 'ALLOW',
    });

    const updated: HamiltonianNodeSlot = {
      slot: input.slot,
      direction: parsed.direction,
      degree: parsed.degree,
      class: input.target_class,
      device_id: input.device_id.trim(),
      hardware_id: input.hardware_id.trim(),
      os_fingerprint: input.os_fingerprint.trim(),
      public_key_fingerprint: pubKeyFp,
      attestation: 'VERIFIED',
      capability_lease: input.capability_lease.trim(),
      telemetry_source: 'MEASURED',
      health_state: input.health_state,
      evidence_level: 'L4',
      last_verified: nowIso,
      receipt_id: env.identity.receipt_id,
    };
    this.slots.set(updated.slot, updated);
    this.persistAttestedNodes();

    return {
      ok: true,
      status: 'COMPLETE',
      event_id: env.identity.event_id,
      receipt_id: env.identity.receipt_id,
      evidence_level: 'L4',
      policy: 'ALLOW',
      result: updated,
      errors: [],
      warnings: [],
    };
  }

  // -------------------------------------------------------------------------
  // 5.7 Section 11 — Production Promotion Gate (L5)
  // -------------------------------------------------------------------------

  public evaluateProductionPromotion(input: ProductionPromotionInput): AdamApiResponse<{
    promoted: boolean;
    artifact_id: string;
    failed_predicates: string[];
  }> {
    const failed: string[] = [];
    const artifact = this.artifacts.get(input.artifact_id);
    if (!artifact) failed.push('ARTIFACT_NOT_IN_REGISTRY');
    if (artifact?.quarantined) failed.push('ARTIFACT_QUARANTINED');
    if (input.is_mock_or_simulation) failed.push('MOCK_OR_SIMULATION_FORBIDDEN_FOR_PRODUCTION');
    if (!input.receipt_id?.trim()) failed.push('MISSING_RECEIPT_ID');

    const requiredKeys: Array<keyof ProductionPromotionInput['predicates']> = [
      'SOURCE_VALID',
      'HASH_VALID',
      'PROVENANCE_VALID',
      'DEPENDENCIES_RESOLVED',
      'EXECUTION_VALID',
      'SECURITY_VALID',
      'AUTHORIZATION_VALID',
      'REPRODUCIBLE',
      'LEDGER_COMMITTED',
    ];
    for (const k of requiredKeys) {
      if (input.predicates[k] !== true) failed.push(k);
    }
    if (input.offline_required && input.predicates.OFFLINE_VALID !== true) {
      failed.push('OFFLINE_VALID');
    }

    const promoted = failed.length === 0;
    const env = this.appendCanonicalEvent({
      actor_id: input.actor_id,
      actor_type: 'ADAM',
      module: 'production-promotion-gate',
      action: promoted ? 'PROMOTE_TO_PRODUCTION' : 'PROMOTION_REFUSED',
      stage: promoted ? 'PROMOTE' : 'VERIFY',
      capability: 'adam.production.promote',
      authorization_id: input.authorization_id,
      source_artifact_id: input.artifact_id,
      payload: {
        artifact_id: input.artifact_id,
        receipt_id: input.receipt_id,
        promoted,
        failed_predicates: failed,
      },
      evidence_level: promoted ? 'L5' : artifact?.evidence_level ?? 'L0',
      evidence_refs: input.receipt_id ? [input.receipt_id] : [],
      verification_status: promoted ? 'PASS' : 'FAIL',
      verifier: 'GOD-PRODUCTION-GATE',
      risk: promoted ? 'LOW' : 'HIGH',
      risk_reason: promoted
        ? `Artifact ${input.artifact_id} promoted to L5 PRODUCTION with receipt ${input.receipt_id}.`
        : `Production promotion refused: failed [${failed.join(', ')}].`,
      policy_decision: promoted ? 'ALLOW' : 'DENY',
    });

    if (promoted && artifact) {
      artifact.registry_state = 'PROMOTED';
      artifact.evidence_level = 'L5';
      artifact.receipt_id = env.identity.receipt_id;
      this.persistLedger();
    }

    return {
      ok: promoted,
      status: promoted ? 'COMPLETE' : 'BLOCKED',
      event_id: env.identity.event_id,
      receipt_id: env.identity.receipt_id,
      evidence_level: promoted ? 'L5' : artifact?.evidence_level ?? 'L0',
      policy: promoted ? 'ALLOW' : 'DENY',
      result: { promoted, artifact_id: input.artifact_id, failed_predicates: failed },
      errors: promoted ? [] : failed,
      warnings: [],
    };
  }

  // -------------------------------------------------------------------------
  // 5.8 Section 7 — Sovereign Pandora Repository Bootstrap Contract
  // -------------------------------------------------------------------------

  public planSovereignPandoraBootstrap(input: PandoraBootstrapInput): AdamApiResponse<{
    remote_execution_status: 'BLOCKED_UNCONFIGURED_GITHUB_APP' | 'READY_FOR_GITHUB_APP';
    bootstrap_files: string[];
    manifest_preview: Record<string, unknown>;
    pages_boundary_verified: boolean;
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!input.account_id?.trim()) errors.push('MISSING_ACCOUNT_ID');
    if (!/^[a-zA-Z0-9._-]{2,80}$/.test(input.repo_name || '')) {
      errors.push('INVALID_REPO_NAME');
    }
    if (input.github_auth_mode === 'PAT') {
      errors.push('PAT_DISCOURAGED_BY_POLICY: Use installation-scoped GitHub App instead of Personal Access Tokens.');
    }
    if (input.include_workflows && !input.workflow_approved_by?.trim()) {
      errors.push('UNAPPROVED_WORKFLOWS: /.github/workflows/ requires explicit approval.');
    }

    // Section 7.2: GitHub Pages must NEVER contain secrets
    const pagesScan = scanAndRedactSecrets(input.public_world_files ?? {});
    if (pagesScan.violations.length > 0) {
      errors.push(`PAGES_SECRET_BOUNDARY_VIOLATION: Detected ${pagesScan.violations.length} secret(s) in public GitHub Pages payload.`);
    }

    const bootstrap_files = [
      '/.adam/manifest.json',
      '/.adam/provenance.jsonl',
      '/.adam/policy.json',
      '/world/',
      '/public/',
      '/README.md',
      ...(input.include_workflows && input.workflow_approved_by ? ['/.github/workflows/pages.yml'] : []),
      ...(input.custom_domain ? ['/CNAME'] : []),
    ];

    const hasGithubAppAuth =
      input.github_auth_mode === 'GITHUB_APP' &&
      Boolean(input.github_installation_id?.trim()) &&
      Boolean(process.env.GITHUB_APP_ID);

    if (!hasGithubAppAuth && errors.length === 0) {
      warnings.push(
        'GitHub App installation credentials (GITHUB_APP_ID + installation token) are not configured on this server; deterministic bootstrap plan generated without remote GitHub mutation.'
      );
    }

    const manifest_preview = {
      schema: 'adam.pandora-manifest/v1.0',
      canonical_origin: CANONICAL_ORIGIN,
      account_id: input.account_id,
      repo_name: input.repo_name,
      auth_model: 'GITHUB_APP',
      pages_public_only: true,
      private_state_backend_only: true,
      declared_attribution: 'Cryptic News LLC / GAIA / NEXUS / ADAM',
      verified_rights_holder: null,
    };

    const blocked = errors.length > 0 || !hasGithubAppAuth;
    const env = this.appendCanonicalEvent({
      actor_id: input.actor_id,
      actor_type: 'ADAM',
      module: 'pandora-github-bootstrap',
      action: 'GITHUB_BOOTSTRAP_PLAN',
      stage: errors.length > 0 ? 'QUARANTINE' : 'VERIFY',
      capability: 'adam.github.bootstrap',
      authorization_id: input.authorization_id,
      payload: {
        repo_name: input.repo_name,
        github_auth_mode: input.github_auth_mode,
        bootstrap_files,
        remote_ready: hasGithubAppAuth,
        errors,
      },
      evidence_level: errors.length > 0 ? 'L0' : 'L2',
      verification_status: errors.length > 0 ? 'FAIL' : hasGithubAppAuth ? 'PASS' : 'UNVERIFIED',
      verifier: 'ADAM-GITHUB-ADAPTER',
      risk: errors.length > 0 ? 'HIGH' : 'LOW',
      risk_reason:
        errors.length > 0
          ? `Pandora bootstrap rejected: ${errors.join('; ')}`
          : hasGithubAppAuth
            ? 'Pandora repository bootstrap validated for GitHub App execution.'
            : 'Pandora bootstrap blueprint validated; remote GitHub App push remains blocked until configured.',
      policy_decision: errors.length > 0 ? 'DENY' : hasGithubAppAuth ? 'ALLOW' : 'REQUIRE_APPROVAL',
    });

    return {
      ok: errors.length === 0,
      status: errors.length > 0 ? 'FAILED' : blocked ? 'BLOCKED' : 'COMPLETE',
      event_id: env.identity.event_id,
      receipt_id: env.identity.receipt_id,
      evidence_level: env.evidence.evidence_level,
      policy: env.risk.policy_decision,
      result: {
        remote_execution_status: hasGithubAppAuth
          ? 'READY_FOR_GITHUB_APP'
          : 'BLOCKED_UNCONFIGURED_GITHUB_APP',
        bootstrap_files,
        manifest_preview,
        pages_boundary_verified: pagesScan.violations.length === 0,
      },
      errors,
      warnings,
    };
  }

  // -------------------------------------------------------------------------
  // 5.9 Read-Only Governance Status Snapshot (Section 26)
  // -------------------------------------------------------------------------

  public getGovernanceSnapshot() {
    const ledgerCheck = this.verifyLedgerChain();
    const slotSummary = this.listNodeSlots({ limit: 12 });
    const artifacts = Array.from(this.artifacts.values());
    const levelCounts: Record<EvidenceLevel, number> = { L0: 0, L1: 0, L2: 0, L3: 0, L4: 0, L5: 0 };
    for (const a of artifacts) levelCounts[a.evidence_level] += 1;

    return {
      engine: ADAM_ENGINE_NAME,
      spec_version: ADAM_CANONICAL_VERSION,
      canonical_origin: CANONICAL_ORIGIN,
      canonical_origin_uri: CANONICAL_ORIGIN_URI,
      governing_invariant:
        'No claim without artifact. No artifact without provenance. No privileged action without authorization. No production promotion without executable evidence. No history rewrite.',
      entity_roles: CANONICAL_ENTITY_ROLES,
      pipeline_stages: EVIDENCE_PIPELINE_STAGES,
      color_palette: OPERATIONAL_COLOR_PALETTE,
      watch_tick: this.getWatchTick('FWD'),
      hamiltonian_slots: {
        total: HAMILTONIAN_TOTAL_SLOTS,
        counts: slotSummary.counts,
      },
      mount_cells: Array.from(this.mountCells.values()),
      ledger: {
        ...ledgerCheck,
        persist_file: this.ledgerPath ? path.basename(this.ledgerPath) : 'IN_MEMORY',
      },
      artifacts: {
        total: artifacts.length,
        quarantined_count: artifacts.filter((a) => a.quarantined).length,
        evidence_level_counts: levelCounts,
        items: artifacts,
      },
      eve_verifications_count: this.eveVerifications.length,
      recent_eve_verifications: this.listEveVerifications(5),
      remedies_count: this.remedies.length,
    };
  }
}

export const adamEngineV1 = new AdamEngineV1();
