/**
 * ADAM Gate Admission Manifest Generator — Evidence Bridge v1.0
 *
 * The manifest records upstream claims separately from independently verified
 * evidence. This generator deliberately refuses to turn an upstream PASS into
 * an admission PASS until a trusted verifier is connected.
 */
import type { FunctionAdmissionResult, PredicateKey } from './creedAdmittance.ts';
import {
  collectRuntimeCapacityEvidence,
  deriveAdmissionDecision,
  normalizeUpstreamPredicateState,
  sha256Evidence,
  type PredicateEvidenceStatus,
} from './adamEvidenceBridge.ts';

export type MeasuredCapacitySnapshot = ReturnType<typeof collectRuntimeCapacityEvidence>;
export const collectLiveCapacityMetrics = collectRuntimeCapacityEvidence;

function safeEvidenceReference(value: unknown): PredicateEvidenceStatus['evidenceReference'] {
  if (!value || typeof value !== 'object') {
    return { source: null, evidenceHash: null, observedAt: null, verifier: null };
  }
  const record = value as Record<string, unknown>;
  const safeString = (candidate: unknown): string | null =>
    typeof candidate === 'string' && candidate.length <= 512 ? candidate : null;
  return {
    source: safeString(record.source),
    evidenceHash: safeString(record.evidenceHash),
    observedAt: safeString(record.observedAt ?? record.measuredAt),
    verifier: safeString(record.verifier),
  };
}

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
      evidenceReference: safeEvidenceReference(upstream?.evidence),
    };
  };

  const authorization = mapPredicate('authorization');
  const verification = mapPredicate('verification');
  const boundary = mapPredicate('boundary');
  const provenancePrivacy = mapPredicate('provenancePrivacy');

  // Capacity is only partially observable in a generic Node process. The
  // bridge reports actual host observations but leaves missing providers null.
  const capacityStatus = capacity.unavailableMeasurements.length === 0
    ? 'NOT_VERIFIED'
    : 'NOT_VERIFIED';

  const predicateStatuses = {
    authorization: authorization.status,
    capacity: capacityStatus as 'NOT_VERIFIED',
    verification: verification.status,
    boundary: boundary.status,
    provenancePrivacy: provenancePrivacy.status,
  };
  const decision = deriveAdmissionDecision(predicateStatuses);

  const manifestJson = {
    documentType: 'ADAM-GATE-ADMISSION-MANIFEST',
    schema: 'adam.gate.evidence-manifest/v1',
    tdoc: 'adam-gate-admission-0001',
    numeral: '137451921129154222',
    numeralSemantics: 'origin reference only; not authentication or authorization',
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
      authorization: {
        symbol: 'A',
        ...authorization,
      },
      capacity: {
        symbol: 'C',
        status: capacityStatus,
        reason: 'Host observations are recorded, but worker slots, entropy quantity, and write quota have no connected providers.',
        measurements: capacity,
      },
      verification: {
        symbol: 'V',
        ...verification,
      },
      boundary: {
        symbol: 'B',
        ...boundary,
        reason: boundary.reason + ' Host/VLAN/sandbox/network isolation providers are not independently connected by this bridge.',
      },
      provenancePrivacy: {
        symbol: 'P',
        ...provenancePrivacy,
        reason: provenancePrivacy.reason + ' Ledger commitment, redaction scan, and side-channel test receipts require independent verification.',
      },
    },
    decision: decision.decision,
    verdict: decision.verdict,
    admitted: decision.admitted,
    policy: {
      formula: 'A ∧ C ∧ V ∧ B ∧ P',
      missingEvidence: 'NOT_VERIFIED',
      upstreamPassRequiresIndependentVerification: true,
      failClosed: true,
    },
    evidenceBridge: {
      version: '1.0.0',
      source: 'src/adamEvidenceBridge.ts',
      capacityEvidenceHash: capacity.evidenceHash,
      independentVerifierConfigured: false,
    },
    closingStatement: decision.admitted
      ? 'All five predicates independently verified PASS. ADAM admission granted for this functionId and evaluationId.'
      : decision.decision === 'DENY'
        ? 'At least one predicate failed. ADAM denies admission for this functionId and evaluationId.'
        : 'Admission remains PENDING_VERIFICATION. Evidence collection is permitted; protected execution and promotion remain held.',
  };

  const packetSha256 = sha256Evidence(manifestJson);
  const sealedManifest = { ...manifestJson, packetSha256 };
  const manifestText = [
    'ADAM-GATE-ADMISSION-MANIFEST',
    `evaluationId: ${evaluationResult.evaluationId}`,
    `functionId: ${evaluationResult.functionId}`,
    `branchId: ${evaluationResult.branchId}`,
    `decision: ${decision.decision}`,
    `packetSha256: ${packetSha256}`,
    '',
    JSON.stringify(sealedManifest, null, 2),
  ].join('\n');

  return {
    manifestText,
    manifestJson: sealedManifest,
    packetSha256,
  };
}
