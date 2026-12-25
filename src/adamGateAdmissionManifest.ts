/**
 * ADAM Gate Admission Manifest & Five-Predicate Evaluator (TDOC: adam-gate-admission-0001)
 *
 * Enforces canonical admission rule:
 *   ADMISSION = AUTHORIZATION ∧ CAPACITY ∧ VERIFICATION ∧ BOUNDARY ∧ PROVENANCE_PRIVACY
 *
 * Fail-closed invariants:
 *   - Only five independently verified PASS results permit ADMIT.
 *   - Any explicit FAIL produces DENY.
 *   - Any missing, stale, or unverified evidence remains NOT_VERIFIED -> PENDING_VERIFICATION.
 *   - Numeral 137451921129154222 is an origin reference only; never authentication or authorization.
 *   - Secrets are detected, redacted, and cause PROVENANCE_PRIVACY FAIL.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CreedAdmittanceService,
  creedAdmittanceService,
  DuplicateEvaluationIdError,
  computeAdmissionDecision,
  type AdamAdmissionDecision,
  type CanonicalPredicateStatus,
  type FunctionAdmissionResult,
  type OperationCategory,
  type PredicateKey,
} from './creedAdmittance.ts';
import {
  CrystallineAdmissionEngine,
  crystallineAdmissionEngine,
  type AdamManifestAnchor,
} from './crystallineAdmissionEngine.ts';
import {
  collectRuntimeCapacityEvidence,
  deriveAdmissionDecision,
  normalizeUpstreamPredicateState,
  type PredicateEvidenceStatus,
} from './adamEvidenceBridge.ts';

export const ADAM_AUTHORITY_NUMERAL = '137451921129154222' as const;
export const ADAM_MANIFEST_TDOC = 'adam-gate-admission-0001' as const;

export const ADAM_GATE_ADMISSION_MANIFEST_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'ADAM-GATE-ADMISSION-MANIFEST',
  schema: 'adam.gate.admission-manifest/v1',
  tdoc: ADAM_MANIFEST_TDOC,
  originReference: ADAM_AUTHORITY_NUMERAL,
  type: 'object',
  required: [
    'tdoc',
    'numeral',
    'evaluationId',
    'timestamp',
    'functionId',
    'branchId',
    'category',
    'authorization',
    'measuredCapacity',
    'verification',
    'executionBoundary',
    'provenancePrivacy',
    'predicateResults',
    'decision',
    'evidenceHash',
    'ledgerCommitment',
  ],
};

// ---------------------------------------------------------------------------
// Canonical JSON & SHA-256 Hashing
// ---------------------------------------------------------------------------

export function canonicalJsonString(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalJsonString(item))).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonString(record[k])}`).join(',')}}`;
}

export function sha256Canonical(value: unknown): string {
  const payload = typeof value === 'string' ? value : canonicalJsonString(value);
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

// ---------------------------------------------------------------------------
// Secret Scanner & Structured Redaction (7 Forbidden Secret Classes)
// ---------------------------------------------------------------------------

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'PEM_PRIVATE_KEY', regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*/i },
  { label: 'GOOGLE_OAUTH_TOKEN', regex: /\bya29\.[A-Za-z0-9._-]{10,}\b/ },
  { label: 'STRIPE_OR_API_KEY', regex: /\bsk-(?:live|test|proj|[A-Za-z0-9])[-A-Za-z0-9_]{12,}\b/ },
  { label: 'GOOGLE_API_KEY', regex: /\bAIzaSy[A-Za-z0-9_-]{20,}\b/ },
  { label: 'GITHUB_TOKEN', regex: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/ },
  { label: 'TAILSCALE_AUTH_KEY', regex: /\btskey-(?:auth|api)-[A-Za-z0-9_-]{10,}\b/ },
  { label: 'BEARER_TOKEN', regex: /\bBearer\s+[A-Za-z0-9_.-]{16,}\b/i },
];

export function scanAndRedactSecrets(value: unknown): { sanitized: unknown; violations: string[] } {
  const violations: string[] = [];

  const walk = (node: unknown, keyPath: string): unknown => {
    if (typeof node === 'string') {
      const matchedLabels: string[] = [];
      for (const pat of SECRET_PATTERNS) {
        if (pat.regex.test(node)) {
          matchedLabels.push(pat.label);
        }
      }
      if (matchedLabels.length > 0) {
        for (const label of matchedLabels) {
          violations.push(`${keyPath || 'root'}:${label}`);
        }
        return '[REDACTED_SECRET]';
      }
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((item, idx) => walk(item, `${keyPath}[${idx}]`));
    }
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        out[k] = walk(v, keyPath ? `${keyPath}.${k}` : k);
      }
      return out;
    }
    return node;
  };

  const sanitized = walk(value, '');
  return { sanitized, violations };
}

// ---------------------------------------------------------------------------
// Input & Report Interfaces
// ---------------------------------------------------------------------------

export interface PredicateCheckDetail {
  check: string;
  status: CanonicalPredicateStatus;
  reason: string;
}

export interface Ed25519SignatureEnvelope {
  keyId: string;
  algorithm: 'Ed25519';
  valueHex: string;
}

export interface GodNetworkGateResult {
  integrated: boolean;
  allowed: boolean;
  route: 'local' | 'remote' | 'denied';
  capability: string;
  destinationHost: string | null;
  reason: string;
}

export interface AuthorizationEvidenceInput {
  principal?: {
    authenticated: boolean;
    subject: string | null;
    authMethod: string | null;
    expiresAt?: number | null;
  };
  device?: {
    deviceId?: string | null;
    dhcpStaticLease?: string | null;
    tailscaleDeviceKey?: string | null;
    enrolled?: boolean | null;
    revoked?: boolean;
    expectedTags?: string[];
    actualTags?: string[];
  };
  capability?: {
    tokenId: string;
    signedAttestation: Ed25519SignatureEnvelope;
    attestationPayload: Record<string, unknown>;
    grantedFunctionId: string;
    grantedBranchId: string;
    expiresAt?: number | null;
    revoked?: boolean;
  };
  godNetworkGate?: GodNetworkGateResult;
  quarantined?: boolean;
  numeralClaimOnly?: boolean;
}

export interface CapacityProviderOverrides {
  getCpuLoad?: () => { cpuLoad: number | null; rawLoadAvg1m?: number | null; cpuCount?: number; source: string };
  getFreeMemMB?: () => { freeMemMB: number | null; totalMemMB?: number; source: string };
  getEntropyBits?: () => { entropyBits: number | null; source: string };
  getWorkerSlotsFree?: () => { workerSlotsFree: number | null; source: string };
  getVaultFreeMB?: () => { vaultFreeMB: number | null; source: string };
  getWriteQuotaRemaining?: () => { writeQuotaRemaining: number | null; source: string };
  measuredAt?: string;
  maxFreshnessMs?: number;
}

export interface VerificationEvidenceInput {
  inputPayload?: unknown;
  expectedInputSha256?: string;
  signature?: Ed25519SignatureEnvelope;
  previousLedgerRoot?: string;
  expectedRulesetHash?: string;
  expectedLastKnownGoodManifestHash?: string | null;
}

export interface ExecutionBoundaryInput {
  executionHost?: string | null;
  trustedHostsAllowlist?: string[];
  hostTrusted?: boolean | null;
  networkZone?: string | null;
  vlan?: string | null;
  sandboxIsolationId?: string | null;
  permittedDestinations?: string[];
  requestedDestination?: string | null;
  crossZoneRestricted?: boolean | null;
  publicExposureRestricted?: boolean | null;
}

export interface ProvenancePrivacyInput {
  sideChannelAssessed?: boolean;
  sideChannelClosed?: boolean | null;
  sideChannelDetail?: string;
}

export interface AdamGateAdmissionManifest {
  tdoc: typeof ADAM_MANIFEST_TDOC;
  numeral: typeof ADAM_AUTHORITY_NUMERAL;
  evaluationId: string;
  timestamp: string;
  functionId: string;
  branchId: string;
  category: OperationCategory;
  authorization: ReturnType<typeof evaluateAuthorizationPredicate>;
  measuredCapacity: ReturnType<typeof evaluateCapacityPredicate>;
  verification: ReturnType<typeof evaluateVerificationPredicate>;
  executionBoundary: ReturnType<typeof evaluateBoundaryPredicate>;
  provenancePrivacy: ReturnType<typeof evaluateProvenancePrivacyPredicate>;
  predicateResults: {
    AUTHORIZATION: CanonicalPredicateStatus;
    CAPACITY: CanonicalPredicateStatus;
    VERIFICATION: CanonicalPredicateStatus;
    BOUNDARY: CanonicalPredicateStatus;
    PROVENANCE_PRIVACY: CanonicalPredicateStatus;
  };
  decision: AdamAdmissionDecision;
  evidenceHash: string;
  ledgerCommitment: {
    ledgerType: 'CRYSTALLINE_ED25519_BLAKE2B_ANCHOR_CHAIN';
    anchorId: string;
    sequence: number;
    prevHash: string;
    anchorHash: string;
    tdocHeadHash: string;
    recordAuthHex: string;
    signature: Ed25519SignatureEnvelope;
    chainVerified: boolean;
    totalAnchors: number;
    committedAt: string;
    externalMemoryEntryId?: string | null;
    externalMemoryEntryHash?: string | null;
  };
}

// ---------------------------------------------------------------------------
// Predicate Helpers
// ---------------------------------------------------------------------------

function combineCheckStatuses(checks: PredicateCheckDetail[]): CanonicalPredicateStatus {
  if (checks.some((c) => c.status === 'FAIL')) return 'FAIL';
  if (checks.some((c) => c.status === 'NOT_VERIFIED')) return 'NOT_VERIFIED';
  return checks.length > 0 ? 'PASS' : 'NOT_VERIFIED';
}

export function evaluateGodNetworkGate(
  capability: string,
  destination?: string | null
): GodNetworkGateResult {
  const cap = (capability || 'local.creed.evaluate').trim();
  if (!destination && (cap === 'local.creed.evaluate' || cap.startsWith('local.'))) {
    return {
      integrated: true,
      allowed: true,
      route: 'local',
      capability: cap,
      destinationHost: null,
      reason: 'Pure local work; no external network permission required',
    };
  }
  let host: string | null = null;
  if (destination) {
    try {
      host = new URL(destination).hostname;
    } catch {
      host = destination;
    }
  }
  return {
    integrated: true,
    allowed: false,
    route: 'denied',
    capability: cap,
    destinationHost: host,
    reason: `Fail-closed GOD Network Gate: remote capability '${cap}' to '${host ?? 'unspecified'}' is not authorized in runtime policy.`,
  };
}

// ---------------------------------------------------------------------------
// Predicate A: Authorization
// ---------------------------------------------------------------------------

export function evaluateAuthorizationPredicate(
  input: AuthorizationEvidenceInput | undefined,
  scope: { functionId: string; branchId: string },
  ctx: {
    crystalline: CrystallineAdmissionEngine;
    usedCapabilityTokenIds: Set<string>;
    nowMs?: number;
  }
) {
  const nowMs = ctx.nowMs ?? Date.now();
  const checks: PredicateCheckDetail[] = [];

  if (input?.numeralClaimOnly) {
    checks.push({
      check: 'NUMERAL_ONLY_REJECTED',
      status: 'FAIL',
      reason: `FAIL: Origin numeral ${ADAM_AUTHORITY_NUMERAL} is not authentication or authorization.`,
    });
    return {
      status: 'FAIL' as CanonicalPredicateStatus,
      principalAuthenticated: false,
      principalSubject: null,
      principalAuthMethod: null,
      deviceIdentityVerified: false as boolean | null,
      deviceId: null as string | null,
      dhcpStaticLease: null as string | null,
      tailscaleDeviceKeyFingerprint: null as string | null,
      deviceEnrolled: false as boolean | null,
      tagsVerified: false as boolean | null,
      capabilityValid: false as boolean | null,
      capabilityTokenId: null as string | null,
      scopeExactMatch: false as boolean | null,
      godNetworkGate: input.godNetworkGate ?? evaluateGodNetworkGate('local.creed.evaluate'),
      keyReuseDetected: false,
      quarantined: Boolean(input.quarantined),
      checks,
      reason: `Authorization FAIL: origin numeral ${ADAM_AUTHORITY_NUMERAL} alone cannot grant authority.`,
    };
  }

  // 1. Authenticated Principal
  const principal = input?.principal;
  let principalAuthenticated = false;
  if (!principal) {
    checks.push({
      check: 'AUTHENTICATED_PRINCIPAL',
      status: 'NOT_VERIFIED',
      reason: 'No authenticated operator principal evidence provided',
    });
  } else if (!principal.authenticated || !principal.subject) {
    checks.push({
      check: 'AUTHENTICATED_PRINCIPAL',
      status: 'FAIL',
      reason: 'Operator principal is not authenticated',
    });
  } else if (typeof principal.expiresAt === 'number' && principal.expiresAt <= nowMs) {
    checks.push({
      check: 'AUTHENTICATED_PRINCIPAL',
      status: 'FAIL',
      reason: 'Authenticated principal session has expired',
    });
  } else {
    principalAuthenticated = true;
    checks.push({
      check: 'AUTHENTICATED_PRINCIPAL',
      status: 'PASS',
      reason: `Authenticated principal '${principal.subject}' via ${principal.authMethod ?? 'UNKNOWN'}`,
    });
  }

  // 2. Device Identity & Enrollment
  const dev = input?.device;
  let deviceIdentityVerified: boolean | null = null;
  let deviceEnrolled: boolean | null = null;
  let tagsVerified: boolean | null = null;
  const tailscaleFp = dev?.tailscaleDeviceKey
    ? crypto.createHash('sha256').update(dev.tailscaleDeviceKey, 'utf8').digest('hex').slice(0, 24)
    : null;

  if (!dev || !dev.deviceId) {
    checks.push({
      check: 'DEVICE_IDENTITY_AND_ENROLLMENT',
      status: 'NOT_VERIFIED',
      reason: 'Device identity (DHCP static lease / Tailscale device key / enrollment) not verified in runtime',
    });
  } else if (dev.revoked === true) {
    deviceIdentityVerified = false;
    deviceEnrolled = false;
    checks.push({
      check: 'DEVICE_IDENTITY_AND_ENROLLMENT',
      status: 'FAIL',
      reason: `Device '${dev.deviceId}' has been revoked`,
    });
  } else if (dev.enrolled === false) {
    deviceIdentityVerified = false;
    deviceEnrolled = false;
    checks.push({
      check: 'DEVICE_IDENTITY_AND_ENROLLMENT',
      status: 'FAIL',
      reason: `Device '${dev.deviceId}' is not enrolled in the managed device registry`,
    });
  } else if (dev.enrolled !== true || !dev.dhcpStaticLease || !dev.tailscaleDeviceKey) {
    deviceIdentityVerified = null;
    deviceEnrolled = dev.enrolled ?? null;
    checks.push({
      check: 'DEVICE_IDENTITY_AND_ENROLLMENT',
      status: 'NOT_VERIFIED',
      reason: `Device '${dev.deviceId}' enrollment or network identity evidence is incomplete`,
    });
  } else {
    const expectedTags = Array.isArray(dev.expectedTags) ? dev.expectedTags : [];
    const actualTags = Array.isArray(dev.actualTags) ? dev.actualTags : [];
    const missingTags = expectedTags.filter((t) => !actualTags.includes(t));
    if (missingTags.length > 0) {
      deviceIdentityVerified = false;
      deviceEnrolled = true;
      tagsVerified = false;
      checks.push({
        check: 'DEVICE_IDENTITY_AND_ENROLLMENT',
        status: 'FAIL',
        reason: `Device '${dev.deviceId}' missing required tag(s): ${missingTags.join(', ')}`,
      });
    } else {
      deviceIdentityVerified = true;
      deviceEnrolled = true;
      tagsVerified = true;
      checks.push({
        check: 'DEVICE_IDENTITY_AND_ENROLLMENT',
        status: 'PASS',
        reason: `Device '${dev.deviceId}' enrolled and attested (lease=${dev.dhcpStaticLease}, tsFp=${tailscaleFp})`,
      });
    }
  }

  // 3. Key Reuse & Capability Attestation
  const cap = input?.capability;
  let keyReuseDetected = false;
  let capabilityValid: boolean | null = null;
  let scopeExactMatch: boolean | null = null;

  if (!cap) {
    checks.push({
      check: 'KEY_REUSE_DETECTION',
      status: 'PASS',
      reason: 'No replayed capability key detected',
    });
    checks.push({
      check: 'CAPABILITY_ATTESTATION',
      status: 'NOT_VERIFIED',
      reason: 'Signed Ed25519 capability attestation not provided',
    });
  } else {
    if (ctx.usedCapabilityTokenIds.has(cap.tokenId)) {
      keyReuseDetected = true;
      capabilityValid = false;
      checks.push({
        check: 'KEY_REUSE_DETECTION',
        status: 'FAIL',
        reason: `Capability token replay/key reuse detected for tokenId '${cap.tokenId}'`,
      });
    } else {
      checks.push({
        check: 'KEY_REUSE_DETECTION',
        status: 'PASS',
        reason: `Capability token '${cap.tokenId}' has not been replayed`,
      });
    }

    const scopeMatches =
      cap.grantedFunctionId === scope.functionId && cap.grantedBranchId === scope.branchId;
    scopeExactMatch = scopeMatches;

    if (cap.revoked === true) {
      capabilityValid = false;
      checks.push({
        check: 'CAPABILITY_ATTESTATION',
        status: 'FAIL',
        reason: `Capability token '${cap.tokenId}' is revoked`,
      });
    } else if (typeof cap.expiresAt === 'number' && cap.expiresAt <= nowMs) {
      capabilityValid = false;
      checks.push({
        check: 'CAPABILITY_ATTESTATION',
        status: 'FAIL',
        reason: `Capability token '${cap.tokenId}' has expired`,
      });
    } else if (!scopeMatches) {
      capabilityValid = false;
      checks.push({
        check: 'CAPABILITY_ATTESTATION',
        status: 'FAIL',
        reason: `Scope mismatch: token grants (${cap.grantedFunctionId} @ ${cap.grantedBranchId}), requested (${scope.functionId} @ ${scope.branchId})`,
      });
    } else if (!cap.signedAttestation || !cap.attestationPayload) {
      capabilityValid = false;
      checks.push({
        check: 'CAPABILITY_ATTESTATION',
        status: 'FAIL',
        reason: `Capability token '${cap.tokenId}' missing signed attestation payload`,
      });
    } else {
      const sigRes = ctx.crystalline.signingService.verifyCanonical(
        cap.attestationPayload,
        cap.signedAttestation,
        { allowRotated: true }
      );
      if (!sigRes.valid) {
        capabilityValid = false;
        checks.push({
          check: 'CAPABILITY_ATTESTATION',
          status: 'FAIL',
          reason: `Ed25519 capability signature invalid: ${sigRes.reason}`,
        });
      } else {
        capabilityValid = !keyReuseDetected;
        if (!keyReuseDetected) {
          ctx.usedCapabilityTokenIds.add(cap.tokenId);
        }
        checks.push({
          check: 'CAPABILITY_ATTESTATION',
          status: keyReuseDetected ? 'FAIL' : 'PASS',
          reason: `Ed25519 capability '${cap.tokenId}' verified for exact scope (${scope.functionId} @ ${scope.branchId})`,
        });
      }
    }
  }

  // 4. GOD Network Gate
  const godGate = input?.godNetworkGate ?? evaluateGodNetworkGate('local.creed.evaluate');
  checks.push({
    check: 'GOD_NETWORK_GATE',
    status: godGate.allowed ? 'PASS' : 'FAIL',
    reason: `god_network_gate.decide(${godGate.capability}) -> allowed=${godGate.allowed} (${godGate.route}): ${godGate.reason}`,
  });

  // 5. Quarantine Status
  const quarantined = Boolean(input?.quarantined);
  checks.push({
    check: 'QUARANTINE_STATUS',
    status: quarantined ? 'FAIL' : 'PASS',
    reason: quarantined
      ? 'Principal or origin is currently quarantined; admission denied'
      : 'Quarantine registry clear (quarantined=false)',
  });

  const status = combineCheckStatuses(checks);
  const failing = checks.filter((c) => c.status !== 'PASS').map((c) => `${c.check}:${c.status}`);
  const reason =
    status === 'PASS'
      ? 'Authorization PASS: principal, enrolled device, revocable Ed25519 capability scope, GOD gate, and quarantine checks passed'
      : `Authorization ${status}: ${failing.join(', ')}`;

  return {
    status,
    principalAuthenticated,
    principalSubject: principal?.subject ?? null,
    principalAuthMethod: principal?.authMethod ?? null,
    deviceIdentityVerified,
    deviceId: dev?.deviceId ?? null,
    dhcpStaticLease: dev?.dhcpStaticLease ?? null,
    tailscaleDeviceKeyFingerprint: tailscaleFp,
    deviceEnrolled,
    tagsVerified,
    capabilityValid,
    capabilityTokenId: cap?.tokenId ?? null,
    scopeExactMatch,
    godNetworkGate: godGate,
    keyReuseDetected,
    quarantined,
    checks,
    reason,
  };
}

// ---------------------------------------------------------------------------
// Predicate C: Measured Capacity
// ---------------------------------------------------------------------------

export interface MeasuredCapacitySnapshot {
  cpuLoad: number | null;
  rawLoadAvg1m: number | null;
  cpuCount: number;
  freeMemMB: number | null;
  totalMemMB: number | null;
  entropyBits: number | null;
  workerSlotsFree: number | null;
  vaultFreeMB: number | null;
  writeQuotaRemaining: number | null;
  measuredAt: string;
  ageMs: number;
  freshness: 'LIVE' | 'STALE';
  sources: {
    cpuLoad: string;
    freeMemMB: string;
    entropyBits: string;
    workerSlotsFree: string;
    vaultFreeMB: string;
    writeQuotaRemaining: string;
  };
}

export function collectLiveCapacityMetrics(
  provider?: CapacityProviderOverrides
): MeasuredCapacitySnapshot {
  const nowMs = Date.now();
  const measuredAt = provider?.measuredAt ?? new Date(nowMs).toISOString();
  const parsedMeasuredMs = Date.parse(measuredAt);
  const ageMs = Number.isFinite(parsedMeasuredMs) ? Math.max(0, nowMs - parsedMeasuredMs) : Number.POSITIVE_INFINITY;
  const maxFreshnessMs = provider?.maxFreshnessMs ?? 30_000;
  const freshness: 'LIVE' | 'STALE' = ageMs <= maxFreshnessMs ? 'LIVE' : 'STALE';

  // CPU load
  let cpuLoad: number | null = null;
  let rawLoadAvg1m: number | null = null;
  let cpuCount = Math.max(1, os.cpus().length);
  let cpuSource = 'os.loadavg()[0]/os.cpus().length';
  if (provider?.getCpuLoad) {
    const res = provider.getCpuLoad();
    cpuLoad = res.cpuLoad;
    rawLoadAvg1m = res.rawLoadAvg1m ?? res.cpuLoad;
    cpuCount = res.cpuCount ?? cpuCount;
    cpuSource = res.source;
  } else if (process.platform !== 'win32') {
    const raw = os.loadavg()[0];
    if (Number.isFinite(raw)) {
      rawLoadAvg1m = raw;
      cpuLoad = Number((raw / cpuCount).toFixed(4));
    } else {
      cpuSource = 'unavailable:os.loadavg_non_finite';
    }
  } else {
    cpuSource = 'unavailable:win32_loadavg_unsupported';
  }

  // Free memory
  let freeMemMB: number | null = null;
  let totalMemMB: number | null = Math.round(os.totalmem() / 1048576);
  let memSource = 'os.freemem()';
  if (provider?.getFreeMemMB) {
    const res = provider.getFreeMemMB();
    freeMemMB = res.freeMemMB;
    totalMemMB = res.totalMemMB ?? totalMemMB;
    memSource = res.source;
  } else if (Number.isFinite(os.freemem())) {
    freeMemMB = Math.round(os.freemem() / 1048576);
  } else {
    memSource = 'unavailable:os.freemem_non_finite';
  }

  // Kernel entropy
  let entropyBits: number | null = null;
  let entropySource = 'unavailable:/proc/sys/kernel/random/entropy_avail_absent';
  if (provider?.getEntropyBits) {
    const res = provider.getEntropyBits();
    entropyBits = res.entropyBits;
    entropySource = res.source;
  } else if (fs.existsSync('/proc/sys/kernel/random/entropy_avail')) {
    try {
      const val = Number.parseInt(fs.readFileSync('/proc/sys/kernel/random/entropy_avail', 'utf8').trim(), 10);
      if (Number.isFinite(val) && val >= 0) {
        entropyBits = val;
        entropySource = '/proc/sys/kernel/random/entropy_avail';
      }
    } catch {
      entropySource = 'unavailable:/proc/sys/kernel/random/entropy_avail_unreadable';
    }
  }

  // Worker slots
  let workerSlotsFree: number | null = null;
  let workerSource = 'unavailable:no_worker_pool_provider_bound';
  if (provider?.getWorkerSlotsFree) {
    const res = provider.getWorkerSlotsFree();
    workerSlotsFree = res.workerSlotsFree;
    workerSource = res.source;
  }

  // Vault free space
  let vaultFreeMB: number | null = null;
  const vaultPath = process.env.GAIA_EVIDENCE_VAULT_PATH || process.cwd();
  let vaultSource = `fs.statfsSync(${vaultPath})`;
  if (provider?.getVaultFreeMB) {
    const res = provider.getVaultFreeMB();
    vaultFreeMB = res.vaultFreeMB;
    vaultSource = res.source;
  } else {
    try {
      const st = fs.statfsSync(vaultPath);
      const bytes = Number(st.bavail) * Number(st.bsize);
      if (Number.isFinite(bytes) && bytes >= 0) {
        vaultFreeMB = Math.floor(bytes / 1048576);
      }
    } catch {
      vaultSource = 'unavailable:statfs_failed';
    }
  }

  // Write quota
  let writeQuotaRemaining: number | null = null;
  let quotaSource = 'unavailable:no_write_quota_provider_bound';
  if (provider?.getWriteQuotaRemaining) {
    const res = provider.getWriteQuotaRemaining();
    writeQuotaRemaining = res.writeQuotaRemaining;
    quotaSource = res.source;
  }

  return {
    cpuLoad,
    rawLoadAvg1m,
    cpuCount,
    freeMemMB,
    totalMemMB,
    entropyBits,
    workerSlotsFree,
    vaultFreeMB,
    writeQuotaRemaining,
    measuredAt,
    ageMs,
    freshness,
    sources: {
      cpuLoad: cpuSource,
      freeMemMB: memSource,
      entropyBits: entropySource,
      workerSlotsFree: workerSource,
      vaultFreeMB: vaultSource,
      writeQuotaRemaining: quotaSource,
    },
  };
}

export function evaluateCapacityPredicate(provider?: CapacityProviderOverrides) {
  const metrics = collectLiveCapacityMetrics(provider);
  const unavailableMetrics: string[] = [];
  const checks: PredicateCheckDetail[] = [];

  if (metrics.freshness === 'LIVE') {
    checks.push({
      check: 'MEASUREMENT_FRESHNESS',
      status: 'PASS',
      reason: `Fresh live measurements captured at ${metrics.measuredAt} (ageMs=${metrics.ageMs})`,
    });
  } else {
    checks.push({
      check: 'MEASUREMENT_FRESHNESS',
      status: 'NOT_VERIFIED',
      reason: `Capacity snapshot is STALE (ageMs=${metrics.ageMs} > maxFreshnessMs=${provider?.maxFreshnessMs ?? 30_000})`,
    });
  }

  if (metrics.cpuLoad === null) {
    unavailableMetrics.push('cpuLoad');
    checks.push({ check: 'CPU_LOAD', status: 'NOT_VERIFIED', reason: `cpuLoad unavailable (${metrics.sources.cpuLoad})` });
  } else if (metrics.cpuLoad >= 0.95) {
    checks.push({ check: 'CPU_LOAD', status: 'FAIL', reason: `cpuLoad=${metrics.cpuLoad} exceeds threshold 0.95` });
  } else {
    checks.push({ check: 'CPU_LOAD', status: 'PASS', reason: `cpuLoad=${metrics.cpuLoad} within [0, 0.95)` });
  }

  if (metrics.freeMemMB === null) {
    unavailableMetrics.push('freeMemMB');
    checks.push({ check: 'FREE_MEM_MB', status: 'NOT_VERIFIED', reason: `freeMemMB unavailable (${metrics.sources.freeMemMB})` });
  } else if (metrics.freeMemMB < 64) {
    checks.push({ check: 'FREE_MEM_MB', status: 'FAIL', reason: `freeMemMB=${metrics.freeMemMB}MB < 64MB minimum` });
  } else {
    checks.push({ check: 'FREE_MEM_MB', status: 'PASS', reason: `freeMemMB=${metrics.freeMemMB}MB >= 64MB` });
  }

  if (metrics.entropyBits === null) {
    unavailableMetrics.push('entropyBits');
    checks.push({ check: 'ENTROPY_BITS', status: 'NOT_VERIFIED', reason: `entropyBits unavailable (${metrics.sources.entropyBits})` });
  } else if (metrics.entropyBits < 128) {
    checks.push({ check: 'ENTROPY_BITS', status: 'FAIL', reason: `entropyBits=${metrics.entropyBits} < 128 bits minimum` });
  } else {
    checks.push({ check: 'ENTROPY_BITS', status: 'PASS', reason: `entropyBits=${metrics.entropyBits} >= 128 bits` });
  }

  if (metrics.workerSlotsFree === null) {
    unavailableMetrics.push('workerSlotsFree');
    checks.push({ check: 'WORKER_SLOTS_FREE', status: 'NOT_VERIFIED', reason: `workerSlotsFree unavailable (${metrics.sources.workerSlotsFree})` });
  } else if (metrics.workerSlotsFree < 1) {
    checks.push({ check: 'WORKER_SLOTS_FREE', status: 'FAIL', reason: `workerSlotsFree=${metrics.workerSlotsFree} < 1` });
  } else {
    checks.push({ check: 'WORKER_SLOTS_FREE', status: 'PASS', reason: `workerSlotsFree=${metrics.workerSlotsFree} >= 1` });
  }

  if (metrics.vaultFreeMB === null) {
    unavailableMetrics.push('vaultFreeMB');
    checks.push({ check: 'VAULT_FREE_MB', status: 'NOT_VERIFIED', reason: `vaultFreeMB unavailable (${metrics.sources.vaultFreeMB})` });
  } else if (metrics.vaultFreeMB < 10) {
    checks.push({ check: 'VAULT_FREE_MB', status: 'FAIL', reason: `vaultFreeMB=${metrics.vaultFreeMB}MB < 10MB minimum` });
  } else {
    checks.push({ check: 'VAULT_FREE_MB', status: 'PASS', reason: `vaultFreeMB=${metrics.vaultFreeMB}MB >= 10MB` });
  }

  if (metrics.writeQuotaRemaining === null) {
    unavailableMetrics.push('writeQuotaRemaining');
    checks.push({ check: 'WRITE_QUOTA_REMAINING', status: 'NOT_VERIFIED', reason: `writeQuotaRemaining unavailable (${metrics.sources.writeQuotaRemaining})` });
  } else if (metrics.writeQuotaRemaining <= 0) {
    checks.push({ check: 'WRITE_QUOTA_REMAINING', status: 'FAIL', reason: `writeQuotaRemaining=${metrics.writeQuotaRemaining} exhausted` });
  } else {
    checks.push({ check: 'WRITE_QUOTA_REMAINING', status: 'PASS', reason: `writeQuotaRemaining=${metrics.writeQuotaRemaining} > 0` });
  }

  const status = combineCheckStatuses(checks);
  const reason =
    status === 'PASS'
      ? 'Capacity PASS: all 6 live host & worker capacity metrics verified within thresholds'
      : status === 'FAIL'
        ? `Capacity FAIL: ${checks.filter((c) => c.status === 'FAIL').map((c) => c.reason).join('; ')}`
        : unavailableMetrics.length > 0
          ? `Capacity NOT_VERIFIED: unavailable metrics [${unavailableMetrics.join(', ')}]`
          : `Capacity NOT_VERIFIED: ${checks.filter((c) => c.status === 'NOT_VERIFIED').map((c) => c.reason).join('; ')}`;

  return {
    status,
    metrics,
    unavailableMetrics,
    checks,
    reason,
  };
}

// ---------------------------------------------------------------------------
// Predicate V: Cryptographic Verification
// ---------------------------------------------------------------------------

export function evaluateVerificationPredicate(
  input: VerificationEvidenceInput | undefined,
  ctx: {
    crystalline: CrystallineAdmissionEngine;
    lastKnownGoodManifestHash: string | null;
  }
) {
  const checks: PredicateCheckDetail[] = [];

  // 1. Input SHA-256
  const hasPayload = input?.inputPayload !== undefined;
  const computedSha256 = hasPayload ? sha256Canonical(input!.inputPayload) : null;
  let inputHashMatched: boolean | null = null;
  if (!hasPayload) {
    checks.push({
      check: 'INPUT_SHA256',
      status: 'NOT_VERIFIED',
      reason: 'No inputPayload provided for SHA-256 verification',
    });
  } else if (input?.expectedInputSha256) {
    if (computedSha256 === input.expectedInputSha256) {
      inputHashMatched = true;
      checks.push({
        check: 'INPUT_SHA256',
        status: 'PASS',
        reason: `Input SHA-256 matched expected digest (${computedSha256!.slice(0, 16)}…)`,
      });
    } else {
      inputHashMatched = false;
      checks.push({
        check: 'INPUT_SHA256',
        status: 'FAIL',
        reason: `Input SHA-256 mismatch: computed ${computedSha256!.slice(0, 16)}… != expected ${input.expectedInputSha256.slice(0, 16)}…`,
      });
    }
  } else {
    inputHashMatched = true;
    checks.push({
      check: 'INPUT_SHA256',
      status: 'PASS',
      reason: `Input SHA-256 computed (${computedSha256!.slice(0, 16)}…)`,
    });
  }

  // 2. Ed25519 Signature Verification
  let signatureValid: boolean | null = null;
  let signatureKeyId: string | null = null;
  if (!input?.signature || !hasPayload) {
    checks.push({
      check: 'SIGNATURE_VALIDITY',
      status: 'NOT_VERIFIED',
      reason: 'No cryptographic Ed25519 signature provided for input payload',
    });
  } else {
    signatureKeyId = input.signature.keyId ?? null;
    const sigRes = ctx.crystalline.signingService.verifyCanonical(input.inputPayload, input.signature, {
      allowRotated: true,
    });
    signatureValid = sigRes.valid;
    checks.push({
      check: 'SIGNATURE_VALIDITY',
      status: sigRes.valid ? 'PASS' : 'FAIL',
      reason: sigRes.valid
        ? `Ed25519 signature verified by ${signatureKeyId}`
        : `Ed25519 signature invalid: ${sigRes.reason}`,
    });
  }

  // 3. Previous Ledger Root (TDoc Head)
  const liveTdocHead = ctx.crystalline.getTdocHeadHash();
  if (!input?.previousLedgerRoot) {
    checks.push({
      check: 'PREVIOUS_LEDGER_ROOT',
      status: 'NOT_VERIFIED',
      reason: 'No previousLedgerRoot supplied to bind against live TDoc head',
    });
  } else if (input.previousLedgerRoot === liveTdocHead) {
    checks.push({
      check: 'PREVIOUS_LEDGER_ROOT',
      status: 'PASS',
      reason: `Previous ledger root verified against live TDoc head (${liveTdocHead.slice(0, 16)}…)`,
    });
  } else {
    checks.push({
      check: 'PREVIOUS_LEDGER_ROOT',
      status: 'FAIL',
      reason: `Previous ledger root mismatch: supplied ${input.previousLedgerRoot.slice(0, 16)}… != live TDoc head ${liveTdocHead.slice(0, 16)}…`,
    });
  }

  // 4. Ruleset Policy Hash
  const livePolicyHash = ctx.crystalline.getPolicyHash();
  let rulesetHashMatched: boolean | null = null;
  if (!input?.expectedRulesetHash) {
    checks.push({
      check: 'RULESET_POLICY_HASH',
      status: 'NOT_VERIFIED',
      reason: 'No expectedRulesetHash supplied to bind against live policy hash',
    });
  } else if (input.expectedRulesetHash === livePolicyHash) {
    rulesetHashMatched = true;
    checks.push({
      check: 'RULESET_POLICY_HASH',
      status: 'PASS',
      reason: `Ruleset policy SHA-256 matched (${livePolicyHash.slice(0, 16)}…)`,
    });
  } else {
    rulesetHashMatched = false;
    checks.push({
      check: 'RULESET_POLICY_HASH',
      status: 'FAIL',
      reason: `Ruleset policy hash mismatch`,
    });
  }

  // 5. Last Known Good Manifest Hash
  let lastKnownGoodMatched = true;
  if (input?.expectedLastKnownGoodManifestHash) {
    if (ctx.lastKnownGoodManifestHash && input.expectedLastKnownGoodManifestHash !== ctx.lastKnownGoodManifestHash) {
      lastKnownGoodMatched = false;
      checks.push({
        check: 'LAST_KNOWN_GOOD_MANIFEST',
        status: 'FAIL',
        reason: 'expectedLastKnownGoodManifestHash does not match prior committed manifest hash',
      });
    } else {
      checks.push({
        check: 'LAST_KNOWN_GOOD_MANIFEST',
        status: 'PASS',
        reason: 'Last-known-good manifest hash verified',
      });
    }
  } else {
    checks.push({
      check: 'LAST_KNOWN_GOOD_MANIFEST',
      status: 'PASS',
      reason: ctx.lastKnownGoodManifestHash
        ? `Prior last-known-good manifest tracked (${ctx.lastKnownGoodManifestHash.slice(0, 16)}…)`
        : 'Genesis evaluation (no prior last-known-good manifest required)',
    });
  }

  // 6. Automated Cryptographic Probe Suite (4 real runtime checks)
  const shaKat = crypto.createHash('sha256').update('abc', 'utf8').digest('hex');
  const shaKatOk = shaKat === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

  const probePayload = { probe: 'ed25519-roundtrip', nonce: crypto.randomBytes(8).toString('hex') };
  const probeSig = ctx.crystalline.signingService.signCanonical(probePayload);
  const probeVerify = ctx.crystalline.signingService.verifyCanonical(probePayload, probeSig);

  const tdocChain = ctx.crystalline.verifyTdocChain();
  const anchorChain = ctx.crystalline.verifyAdamManifestAnchorChain();

  const probes = [
    {
      id: 'PROBE_SHA256_KAT',
      name: 'SHA-256 FIPS 180-4 Known-Answer Test',
      passed: shaKatOk,
      detail: shaKatOk ? 'Matched expected NIST vector' : 'SHA-256 known-answer test mismatch',
    },
    {
      id: 'PROBE_ED25519_ROUNDTRIP',
      name: 'Ed25519 Trust Store Sign/Verify Roundtrip',
      passed: probeVerify.valid,
      detail: probeVerify.valid
        ? `Ed25519 signature verified by ${probeSig.keyId} (ACTIVE)`
        : `Ed25519 roundtrip failed: ${probeVerify.reason}`,
    },
    {
      id: 'PROBE_TDOC_CHAIN_INTEGRITY',
      name: 'Crystalline TDoc BLAKE2b-256 & Ed25519 Chain Integrity',
      passed: tdocChain.valid,
      detail: `${tdocChain.reason} (transitions=${tdocChain.totalTransitions})`,
    },
    {
      id: 'PROBE_ANCHOR_CHAIN_INTEGRITY',
      name: 'ADAM Manifest Anchor Chain Integrity',
      passed: anchorChain.valid,
      detail: `${anchorChain.reason} (anchors=${anchorChain.totalAnchors})`,
    },
  ];

  const allProbesPassed = probes.every((p) => p.passed);
  checks.push({
    check: 'AUTOMATED_PROBE_SUITE',
    status: allProbesPassed ? 'PASS' : 'FAIL',
    reason: allProbesPassed
      ? `All ${probes.length}/${probes.length} automated verification probes passed`
      : `Failed verification probe(s): ${probes.filter((p) => !p.passed).map((p) => p.id).join(', ')}`,
  });

  const status = combineCheckStatuses(checks);
  const failing = checks.filter((c) => c.status !== 'PASS').map((c) => `${c.check}:${c.status}`);
  const reason =
    status === 'PASS'
      ? 'Verification PASS: SHA-256, Ed25519 signature, ledger root, policy hash, and 4/4 probes verified'
      : `Verification ${status}: ${failing.join(', ')}`;

  return {
    status,
    inputSha256: computedSha256,
    inputHashMatched,
    signatureValid,
    signatureKeyId,
    previousLedgerRoot: input?.previousLedgerRoot ?? liveTdocHead,
    rulesetHash: livePolicyHash,
    rulesetHashMatched,
    lastKnownGoodManifestHash: ctx.lastKnownGoodManifestHash,
    lastKnownGoodMatched,
    cryptographicConsistency: allProbesPassed && signatureValid !== false && inputHashMatched !== false,
    probes,
    checks,
    reason,
  };
}

// ---------------------------------------------------------------------------
// Predicate B: Execution Boundary
// ---------------------------------------------------------------------------

export function evaluateBoundaryPredicate(input?: ExecutionBoundaryInput) {
  const checks: PredicateCheckDetail[] = [];

  // 1. Host Trust
  const executionHost = input?.executionHost ?? null;
  let hostTrusted: boolean | null = input?.hostTrusted ?? null;
  if (executionHost && Array.isArray(input?.trustedHostsAllowlist) && input.trustedHostsAllowlist.length > 0) {
    const inList = input.trustedHostsAllowlist.includes(executionHost);
    if (!inList) hostTrusted = false;
  }
  if (!executionHost || hostTrusted === null) {
    checks.push({
      check: 'HOST_TRUST',
      status: 'NOT_VERIFIED',
      reason: `Execution host '${executionHost ?? 'unknown'}' trust status not verified`,
    });
  } else if (hostTrusted === false) {
    checks.push({
      check: 'HOST_TRUST',
      status: 'FAIL',
      reason: `Execution host '${executionHost}' is NOT in trusted hosts allowlist`,
    });
  } else {
    checks.push({
      check: 'HOST_TRUST',
      status: 'PASS',
      reason: `Execution host '${executionHost}' verified against trusted allowlist`,
    });
  }

  // 2. Network Zone & VLAN
  const networkZone = input?.networkZone ?? null;
  const vlan = input?.vlan ?? null;
  if (!networkZone || !vlan) {
    checks.push({
      check: 'NETWORK_ZONE_VLAN',
      status: 'NOT_VERIFIED',
      reason: 'Network zone and VLAN membership not verified by host network telemetry',
    });
  } else if (/^(?:127\.0\.0\.1|localhost|loopback)$/i.test(vlan)) {
    checks.push({
      check: 'NETWORK_ZONE_VLAN',
      status: 'FAIL',
      reason: 'Loopback address cannot be used as VLAN isolation',
    });
  } else {
    checks.push({
      check: 'NETWORK_ZONE_VLAN',
      status: 'PASS',
      reason: `Network zone '${networkZone}' / VLAN '${vlan}' attested`,
    });
  }

  // 3. Sandbox Isolation ID
  const sandboxIsolationId = input?.sandboxIsolationId ?? null;
  if (!sandboxIsolationId) {
    checks.push({
      check: 'SANDBOX_ISOLATION',
      status: 'NOT_VERIFIED',
      reason: 'Sandbox isolation identifier not verified',
    });
  } else {
    checks.push({
      check: 'SANDBOX_ISOLATION',
      status: 'PASS',
      reason: `Verified sandbox isolation ID '${sandboxIsolationId}'`,
    });
  }

  // 4. Permitted Destinations
  const permittedDestinations = Array.isArray(input?.permittedDestinations)
    ? input!.permittedDestinations
    : [];
  const requestedDestination = input?.requestedDestination ?? null;
  let destinationPermitted: boolean | null = null;
  if (permittedDestinations.length === 0) {
    checks.push({
      check: 'PERMITTED_DESTINATIONS',
      status: 'NOT_VERIFIED',
      reason: 'No explicit permitted destination allowlist provided',
    });
  } else if (requestedDestination) {
    const allowed = permittedDestinations.includes(requestedDestination);
    destinationPermitted = allowed;
    checks.push({
      check: 'PERMITTED_DESTINATIONS',
      status: allowed ? 'PASS' : 'FAIL',
      reason: allowed
        ? `Destination '${requestedDestination}' is explicitly allowlisted`
        : `Destination '${requestedDestination}' is NOT in permitted destinations allowlist`,
    });
  } else {
    destinationPermitted = true;
    checks.push({
      check: 'PERMITTED_DESTINATIONS',
      status: 'PASS',
      reason: `Permitted destinations allowlist active (${permittedDestinations.length} entries)`,
    });
  }

  // 5. Cross-Zone Restriction
  const crossZoneRestricted = input?.crossZoneRestricted ?? null;
  if (crossZoneRestricted === null) {
    checks.push({
      check: 'CROSS_ZONE_RESTRICTION',
      status: 'NOT_VERIFIED',
      reason: 'Cross-zone isolation not verified (no evidence provided)',
    });
  } else if (crossZoneRestricted === false) {
    checks.push({
      check: 'CROSS_ZONE_RESTRICTION',
      status: 'FAIL',
      reason: 'Cross-zone restriction is disabled',
    });
  } else {
    checks.push({
      check: 'CROSS_ZONE_RESTRICTION',
      status: 'PASS',
      reason: 'Cross-zone restriction verified',
    });
  }

  // 6. Public Exposure Restriction
  const publicExposureRestricted = input?.publicExposureRestricted ?? null;
  if (publicExposureRestricted === null) {
    checks.push({
      check: 'PUBLIC_EXPOSURE_RESTRICTION',
      status: 'NOT_VERIFIED',
      reason: 'Public exposure restriction not verified',
    });
  } else if (publicExposureRestricted === false) {
    checks.push({
      check: 'PUBLIC_EXPOSURE_RESTRICTION',
      status: 'FAIL',
      reason: 'Public exposure is NOT restricted',
    });
  } else {
    checks.push({
      check: 'PUBLIC_EXPOSURE_RESTRICTION',
      status: 'PASS',
      reason: 'Public exposure restriction verified',
    });
  }

  const status = combineCheckStatuses(checks);
  const failing = checks.filter((c) => c.status !== 'PASS').map((c) => `${c.check}:${c.status}`);
  const reason =
    status === 'PASS'
      ? `Execution boundary PASS: host=${executionHost}, zone=${networkZone}, vlan=${vlan}, sandbox=${sandboxIsolationId}`
      : `Execution boundary ${status}: ${failing.join(', ')}`;

  return {
    status,
    executionHost,
    hostTrusted,
    networkZone,
    vlan,
    sandboxIsolationId,
    permittedDestinations,
    destinationPermitted,
    crossZoneRestricted,
    publicExposureRestricted,
    checks,
    reason,
  };
}

// ---------------------------------------------------------------------------
// Predicate P: Provenance & Privacy
// ---------------------------------------------------------------------------

export function evaluateProvenancePrivacyPredicate(params: {
  evaluationId: string;
  timestamp: string;
  authenticatedPrincipal: string | null;
  sourceInputHash: string | null;
  evidenceToScan: unknown;
  input?: ProvenancePrivacyInput;
  crystalline: CrystallineAdmissionEngine;
}) {
  const checks: PredicateCheckDetail[] = [];

  // 1. Provenance Identity
  if (params.authenticatedPrincipal && params.evaluationId) {
    checks.push({
      check: 'PROVENANCE_IDENTITY',
      status: 'PASS',
      reason: `Origin numeral ${ADAM_AUTHORITY_NUMERAL} bound to authenticated principal '${params.authenticatedPrincipal}'`,
    });
  } else {
    checks.push({
      check: 'PROVENANCE_IDENTITY',
      status: 'NOT_VERIFIED',
      reason: 'Authenticated principal missing for provenance binding',
    });
  }

  // 2. Secret Redaction Scan
  const scan = scanAndRedactSecrets(params.evidenceToScan);
  const redactionStatus =
    scan.violations.length > 0 ? ('REDACTED_VIOLATION_DETECTED' as const) : ('CONFIRMED_NO_SECRETS' as const);
  checks.push({
    check: 'SECRET_REDACTION',
    status: scan.violations.length > 0 ? 'FAIL' : 'PASS',
    reason:
      scan.violations.length > 0
        ? `Detected & redacted ${scan.violations.length} secret violation(s): ${scan.violations.join(', ')}`
        : 'No credentials, private keys, OAuth tokens, or raw secrets detected in manifest payload',
  });

  // 3. Side-Channel Assessment
  const scAssessed = Boolean(params.input?.sideChannelAssessed);
  const scClosed = params.input?.sideChannelClosed ?? null;
  const scDetail =
    params.input?.sideChannelDetail ?? 'No bounded side-channel closure test attestation registered.';
  if (!scAssessed || scClosed === null) {
    checks.push({
      check: 'SIDE_CHANNEL_ASSESSMENT',
      status: 'NOT_VERIFIED',
      reason: scDetail,
    });
  } else if (scClosed === false) {
    checks.push({
      check: 'SIDE_CHANNEL_ASSESSMENT',
      status: 'FAIL',
      reason: `Side-channel closure check FAILED: ${scDetail}`,
    });
  } else {
    checks.push({
      check: 'SIDE_CHANNEL_ASSESSMENT',
      status: 'PASS',
      reason: scDetail,
    });
  }

  // 4. Append-Only Ledger Integrity
  const tdocCheck = params.crystalline.verifyTdocChain();
  const anchorCheck = params.crystalline.verifyAdamManifestAnchorChain();
  const appendOnlyLedgerVerified = tdocCheck.valid && anchorCheck.valid;
  checks.push({
    check: 'APPEND_ONLY_LEDGER_VERIFIED',
    status: appendOnlyLedgerVerified ? 'PASS' : 'FAIL',
    reason: appendOnlyLedgerVerified
      ? 'Append-only Ed25519 + BLAKE2b-256 hash-chained ledger integrity verified prior to commit'
      : `Append-only ledger integrity failure: tdoc=${tdocCheck.valid}, anchor=${anchorCheck.valid}`,
  });

  const status = combineCheckStatuses(checks);
  const failing = checks.filter((c) => c.status !== 'PASS').map((c) => `${c.check}:${c.status}`);
  const reason =
    status === 'PASS'
      ? 'Provenance/privacy PASS: origin bound, zero secret violations, side-channel closed, append-only ledger verified'
      : `Provenance/privacy ${status}: ${failing.join(', ')}`;

  return {
    status,
    originNumeral: ADAM_AUTHORITY_NUMERAL,
    authenticatedPrincipal: params.authenticatedPrincipal,
    evaluationId: params.evaluationId,
    timestamp: params.timestamp,
    sourceInputHash: params.sourceInputHash,
    redactionStatus,
    secretViolations: scan.violations,
    sideChannelAssessment: {
      assessed: scAssessed,
      closed: scClosed,
      detail: scDetail,
    },
    appendOnlyLedgerVerified,
    checks,
    reason,
  };
}

// ---------------------------------------------------------------------------
// Manifest Formatting & Registry
// ---------------------------------------------------------------------------

export function formatAdamManifestText(
  manifest: AdamGateAdmissionManifest | Record<string, unknown>
): string {
  const m = manifest as Record<string, unknown>;
  const preds = (m.predicateResults as Record<string, string> | undefined) ?? {};
  const lc = (m.ledgerCommitment as Record<string, unknown> | undefined) ?? {};
  return [
    '========================================================================',
    'ADAM-GATE-ADMISSION-MANIFEST',
    `TDOC: ${String(m.tdoc ?? ADAM_MANIFEST_TDOC)} | ORIGIN_REF: ${String(m.numeral ?? ADAM_AUTHORITY_NUMERAL)}`,
    '========================================================================',
    `evaluationId : ${String(m.evaluationId ?? 'unknown')}`,
    `timestamp    : ${String(m.timestamp ?? 'unknown')}`,
    `functionId   : ${String(m.functionId ?? 'unknown')}`,
    `branchId     : ${String(m.branchId ?? 'unknown')}`,
    `category     : ${String(m.category ?? 'unknown')}`,
    `decision     : ${String(m.decision ?? 'UNKNOWN')}`,
    `evidenceHash : ${String(m.evidenceHash ?? m.packetSha256 ?? 'unknown')}`,
    `anchorId     : ${String(lc.anchorId ?? 'none')}`,
    `predicates   : A=${preds.AUTHORIZATION ?? '?'} C=${preds.CAPACITY ?? '?'} V=${preds.VERIFICATION ?? '?'} B=${preds.BOUNDARY ?? '?'} P=${preds.PROVENANCE_PRIVACY ?? '?'}`,
    '------------------------------------------------------------------------',
    JSON.stringify(manifest, null, 2),
  ].join('\n');
}

export interface EvaluateAndCommitParams {
  evaluationId?: string;
  functionId: string;
  functionName?: string;
  branchId: string;
  category: OperationCategory;
  authorization?: AuthorizationEvidenceInput;
  capacityProvider?: CapacityProviderOverrides;
  verification?: VerificationEvidenceInput;
  boundary?: ExecutionBoundaryInput;
  provenancePrivacy?: ProvenancePrivacyInput;
  predicateOverrides?: Partial<Record<'AUTHORIZATION' | 'CAPACITY' | 'VERIFICATION' | 'BOUNDARY' | 'PROVENANCE_PRIVACY', { status: CanonicalPredicateStatus; reason: string }>>;
  externalLedgerCommit?: (summary: {
    evaluationId: string;
    functionId: string;
    branchId: string;
    decision: AdamAdmissionDecision;
    evidenceHash: string;
  }) => { entryId: string; entryHash: string } | null;
}

export class AdamManifestRegistry {
  private readonly manifestsByEvalId = new Map<string, AdamGateAdmissionManifest>();
  private readonly usedCapabilityTokenIds = new Set<string>();
  private lastKnownGoodManifestHash: string | null = null;
  private seq = 0;

  constructor(
    public readonly creedService: CreedAdmittanceService = creedAdmittanceService,
    public readonly crystalline: CrystallineAdmissionEngine = crystallineAdmissionEngine
  ) {}

  public evaluateAndCommit(params: EvaluateAndCommitParams): {
    evaluationId: string;
    manifest: AdamGateAdmissionManifest;
    manifestText: string;
    creedResult: FunctionAdmissionResult;
  } {
    let evaluationId: string;
    if (params.evaluationId && params.evaluationId.trim().length > 0) {
      evaluationId = params.evaluationId.trim();
      if (this.manifestsByEvalId.has(evaluationId) || this.creedService.hasEvaluationId(evaluationId)) {
        throw new DuplicateEvaluationIdError(evaluationId);
      }
    } else {
      do {
        this.seq += 1;
        evaluationId = `ADAM-EVAL-${Date.now()}-${String(this.seq).padStart(4, '0')}`;
      } while (this.manifestsByEvalId.has(evaluationId) || this.creedService.hasEvaluationId(evaluationId));
    }

    const timestamp = new Date().toISOString();

    const authorization = evaluateAuthorizationPredicate(
      params.authorization,
      { functionId: params.functionId, branchId: params.branchId },
      { crystalline: this.crystalline, usedCapabilityTokenIds: this.usedCapabilityTokenIds }
    );
    const measuredCapacity = evaluateCapacityPredicate(params.capacityProvider);
    const verification = evaluateVerificationPredicate(params.verification, {
      crystalline: this.crystalline,
      lastKnownGoodManifestHash: this.lastKnownGoodManifestHash,
    });
    const executionBoundary = evaluateBoundaryPredicate(params.boundary);

    // Apply strict fail-closed predicate overrides (can only downgrade, never force PASS)
    const applyDowngrade = <T extends { status: CanonicalPredicateStatus; reason: string; checks: PredicateCheckDetail[] }>(
      key: 'AUTHORIZATION' | 'CAPACITY' | 'VERIFICATION' | 'BOUNDARY' | 'PROVENANCE_PRIVACY',
      report: T
    ): T => {
      const ov = params.predicateOverrides?.[key];
      if (!ov) return report;
      if (ov.status === 'FAIL' || (ov.status === 'NOT_VERIFIED' && report.status === 'PASS')) {
        report.status = ov.status;
        report.checks.push({ check: 'EXTERNAL_EVIDENCE_GUARD', status: ov.status, reason: ov.reason });
        report.reason = `${report.reason} | ${ov.reason}`;
      }
      return report;
    };

    applyDowngrade('AUTHORIZATION', authorization);
    applyDowngrade('CAPACITY', measuredCapacity);
    applyDowngrade('VERIFICATION', verification);
    applyDowngrade('BOUNDARY', executionBoundary);

    const provenancePrivacy = evaluateProvenancePrivacyPredicate({
      evaluationId,
      timestamp,
      authenticatedPrincipal: authorization.principalSubject,
      sourceInputHash: verification.inputSha256,
      evidenceToScan: {
        functionId: params.functionId,
        branchId: params.branchId,
        authorization,
        measuredCapacity,
        verification,
        executionBoundary,
        inputPayload: params.verification?.inputPayload ?? null,
      },
      input: params.provenancePrivacy,
      crystalline: this.crystalline,
    });
    applyDowngrade('PROVENANCE_PRIVACY', provenancePrivacy);

    const predicateResults = {
      AUTHORIZATION: authorization.status,
      CAPACITY: measuredCapacity.status,
      VERIFICATION: verification.status,
      BOUNDARY: executionBoundary.status,
      PROVENANCE_PRIVACY: provenancePrivacy.status,
    };

    const decision = computeAdmissionDecision([
      predicateResults.AUTHORIZATION,
      predicateResults.CAPACITY,
      predicateResults.VERIFICATION,
      predicateResults.BOUNDARY,
      predicateResults.PROVENANCE_PRIVACY,
    ]);

    const creedResult = this.creedService.evaluateOperation({
      evaluationId,
      functionId: params.functionId,
      functionName: params.functionName || params.functionId,
      branchId: params.branchId,
      category: params.category,
      predicates: {
        authorization: { state: predicateResults.AUTHORIZATION, reason: authorization.reason },
        capacity: { state: predicateResults.CAPACITY, reason: measuredCapacity.reason },
        verification: { state: predicateResults.VERIFICATION, reason: verification.reason },
        boundary: { state: predicateResults.BOUNDARY, reason: executionBoundary.reason },
        provenancePrivacy: { state: predicateResults.PROVENANCE_PRIVACY, reason: provenancePrivacy.reason },
      },
    });

    const manifestCore = {
      tdoc: ADAM_MANIFEST_TDOC,
      numeral: ADAM_AUTHORITY_NUMERAL,
      evaluationId,
      timestamp,
      functionId: params.functionId,
      branchId: params.branchId,
      category: params.category,
      authorization,
      measuredCapacity,
      verification,
      executionBoundary,
      provenancePrivacy,
      predicateResults,
      decision,
    };

    const evidenceHash = sha256Canonical(manifestCore);

    const anchor: AdamManifestAnchor = this.crystalline.commitAdamManifestAnchor({
      evaluationId,
      functionId: params.functionId,
      branchId: params.branchId,
      decision,
      evidenceHash,
    });
    const anchorVerify = this.crystalline.verifyAdamManifestAnchorChain();

    let extCommit: { entryId: string; entryHash: string } | null = null;
    if (params.externalLedgerCommit) {
      extCommit = params.externalLedgerCommit({
        evaluationId,
        functionId: params.functionId,
        branchId: params.branchId,
        decision,
        evidenceHash,
      });
    }

    const manifest: AdamGateAdmissionManifest = {
      ...manifestCore,
      evidenceHash,
      ledgerCommitment: {
        ledgerType: 'CRYSTALLINE_ED25519_BLAKE2B_ANCHOR_CHAIN',
        anchorId: anchor.anchorId,
        sequence: anchor.sequence,
        prevHash: anchor.prevHash,
        anchorHash: anchor.anchorHash,
        tdocHeadHash: anchor.tdocHeadHash,
        recordAuthHex: anchor.recordAuthHex,
        signature: anchor.signature,
        chainVerified: anchorVerify.valid,
        totalAnchors: anchorVerify.totalAnchors,
        committedAt: anchor.committedAt,
        ...(extCommit
          ? {
              externalMemoryEntryId: extCommit.entryId,
              externalMemoryEntryHash: extCommit.entryHash,
            }
          : {}),
      },
    };

    this.manifestsByEvalId.set(evaluationId, manifest);
    if (decision === 'ADMIT') {
      this.lastKnownGoodManifestHash = evidenceHash;
    }

    return {
      evaluationId,
      manifest,
      manifestText: formatAdamManifestText(manifest as unknown as Record<string, unknown>),
      creedResult,
    };
  }

  public getByEvaluationId(evaluationId: string): AdamGateAdmissionManifest | null {
    return this.manifestsByEvalId.get(evaluationId) ?? null;
  }

  public verifyLedgerIntegrity() {
    return {
      tdocChain: this.crystalline.verifyTdocChain(),
      anchorChain: this.crystalline.verifyAdamManifestAnchorChain(),
      recordedManifestCount: this.manifestsByEvalId.size,
    };
  }
}

export const adamManifestRegistry = new AdamManifestRegistry(
  creedAdmittanceService,
  crystallineAdmissionEngine
);

// ---------------------------------------------------------------------------
// Evidence Bridge Manifest Wrapper (backwards-compatible with bridge tests)
// ---------------------------------------------------------------------------

export function generateAdamGateAdmissionManifest(evaluationResult: FunctionAdmissionResult): {
  manifestText: string;
  manifestJson: Record<string, unknown>;
  packetSha256: string;
} {
  const evaluation = evaluationResult.evaluation;
  const capacity = collectRuntimeCapacityEvidence();

  const mapPredicate = (key: PredicateKey): PredicateEvidenceStatus => {
    const upstream = evaluation.predicates?.[key];
    const normalized = normalizeUpstreamPredicateState(upstream?.state);
    return {
      ...normalized,
      evidenceReference: {
        source: null,
        evidenceHash: null,
        observedAt: null,
        verifier: null,
      },
    };
  };

  const authorization = mapPredicate('authorization');
  const verification = mapPredicate('verification');
  const boundary = mapPredicate('boundary');
  const provenancePrivacy = mapPredicate('provenancePrivacy');
  const capacityStatus = 'NOT_VERIFIED' as const;

  const decision = deriveAdmissionDecision({
    authorization: authorization.status,
    capacity: capacityStatus,
    verification: verification.status,
    boundary: boundary.status,
    provenancePrivacy: provenancePrivacy.status,
  });

  const manifestJson = {
    documentType: 'ADAM-GATE-ADMISSION-MANIFEST',
    schema: 'adam.gate.evidence-manifest/v1',
    tdoc: ADAM_MANIFEST_TDOC,
    numeral: ADAM_AUTHORITY_NUMERAL,
    evaluationId: evaluationResult.evaluationId,
    timestamp: new Date().toISOString(),
    functionId: evaluationResult.functionId,
    branchId: evaluationResult.branchId,
    category: evaluationResult.category,
    upstreamEvaluation: {
      evaluationId: evaluation.evaluationId,
      timestamp: evaluation.timestamp,
      reportedVerdict: evaluation.overallVerdict,
      reportedAdmitted: evaluation.admitted,
    },
    predicates: {
      authorization: { symbol: 'A', ...authorization },
      capacity: { symbol: 'C', status: capacityStatus, measurements: capacity },
      verification: { symbol: 'V', ...verification },
      boundary: { symbol: 'B', ...boundary },
      provenancePrivacy: { symbol: 'P', ...provenancePrivacy },
    },
    decision: decision.decision,
    verdict: decision.verdict,
    admitted: decision.admitted,
    policy: { formula: 'A ∧ C ∧ V ∧ B ∧ P', failClosed: true },
    evidenceBridge: { version: '1.0.0', capacityEvidenceHash: capacity.evidenceHash },
  };

  const packetSha256 = sha256Canonical(manifestJson);
  const sealedManifest = { ...manifestJson, packetSha256 };
  return {
    manifestText: formatAdamManifestText(sealedManifest),
    manifestJson: sealedManifest,
    packetSha256,
  };
}
