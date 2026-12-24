/**
 * ADAM Evidence Bridge — v1.0
 *
 * Collects only observations available to this Node process and explicitly
 * separates observations from independently verified admission evidence.
 * This module is fail-closed: it never upgrades an upstream PASS without a
 * verifier receipt that this bridge can independently validate.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type EvidenceStatus = 'PASS' | 'FAIL' | 'NOT_VERIFIED';
export type AdmissionDecision = 'ADMIT' | 'DENY' | 'PENDING_VERIFICATION';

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
  return `{${Object.keys(record).sort().map((key) =>
    `${JSON.stringify(key)}:${canonicalEvidenceJson(record[key])}`
  ).join(',')}}`;
}

export function sha256Evidence(value: unknown): string {
  return crypto.createHash('sha256').update(canonicalEvidenceJson(value), 'utf8').digest('hex');
}

/**
 * A PASS reported by an upstream component is not an independently verified
 * PASS. A concrete FAIL remains a FAIL; all other states remain NOT_VERIFIED.
 */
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

/**
 * Observe host/runtime metrics without inventing values. Load average is not
 * labelled CPU utilization. Worker slots, entropy bits, and write quota remain
 * null until real platform-specific providers are connected.
 */
export function collectRuntimeCapacityEvidence(
  configuredVaultPath = process.env.GAIA_EVIDENCE_VAULT_PATH || path.resolve(process.cwd(), 'workspace')
): RuntimeCapacityEvidence {
  const measuredAt = new Date().toISOString();
  const unavailableMeasurements: string[] = [];
  const cpus = os.cpus();
  const cpuCount = Math.max(1, cpus.length);
  const rawLoad = os.loadavg()[0];
  const loadAverage1m = process.platform === 'win32' || !Number.isFinite(rawLoad)
    ? null
    : rawLoad;
  const loadPerCpu = loadAverage1m === null ? null : loadAverage1m / cpuCount;
  const freeMemMB = Number.isFinite(os.freemem()) ? Math.round(os.freemem() / 1048576) : null;
  const processRssMB = typeof process.memoryUsage === 'function'
    ? Math.round(process.memoryUsage().rss / 1048576)
    : null;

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
