/**
 * Client UI controller for the CRYPTIC Crystalline Admission Authority panel
 * inside #tab-cryptics. Communicates with /v1/crystalline/* endpoints using
 * safe DOM textContent bindings (no raw HTML injection).
 */

interface PublicTrustKeyView {
  keyId: string;
  status: 'ACTIVE' | 'ROTATED' | 'REVOKED';
  fingerprintHex: string;
}

interface CryptRegistryRecordView {
  admissionId: string;
  candidateId: string;
  project: string;
  version: string;
  state: 'CRYPT_ACCEPTED' | 'REVOKED';
  checkpointId: string;
  leafHash: string;
}

interface TDocTransitionView {
  transitionId: string;
  candidateId: string;
  fromState: string | null;
  toState: string;
  actor: string;
  summary: string;
  transitionHash: string;
}

interface CrystallineSnapshotView {
  ledgerFormat: string;
  seedCommitmentHex: string;
  activeKeyId: string;
  trustStore: PublicTrustKeyView[];
  tdocIntegrity: { valid: boolean; totalTransitions: number; reason: string };
  tdocCount: number;
  recentTransitions: TDocTransitionView[];
  registryCount: number;
  acceptedCount: number;
  revokedCount: number;
  registry: CryptRegistryRecordView[];
  latestCheckpoint: {
    checkpointId: string;
    anchorMode: string;
    merkleRoot: string;
    sequence: number;
  } | null;
  latestCheckpointVerified: boolean;
}

const LIFECYCLE_STAGES = [
  'CANDIDATE',
  'INSPECTED',
  'AUTHORIZED',
  'MOLTEN_DIAMOND',
  'CRYSTALLINE',
  'CRYPT_ACCEPTED',
] as const;

function highlightLifecycleStage(finalState: string | null): void {
  const stageIdx = finalState ? LIFECYCLE_STAGES.indexOf(finalState as (typeof LIFECYCLE_STAGES)[number]) : -1;
  const isRejected = finalState === 'DENIED' || finalState === 'QUARANTINED';

  for (let i = 0; i < LIFECYCLE_STAGES.length; i++) {
    const el = document.getElementById(`crys-stage-${LIFECYCLE_STAGES[i]}`);
    if (!el) continue;
    el.className = 'px-1 py-0.5 rounded text-center border text-[8px] font-semibold transition-colors ';
    if (stageIdx >= 0 && i <= stageIdx) {
      el.className += 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50';
    } else if (isRejected && i <= 1) {
      el.className += 'bg-amber-500/20 text-amber-200 border-amber-400/40';
    } else {
      el.className += 'bg-slate-950 text-slate-500 border-slate-800';
    }
  }

  const rejectEl = document.getElementById('crys-stage-REJECT');
  if (rejectEl) {
    rejectEl.textContent = isRejected ? finalState! : 'DENIED / QUARANTINED';
    rejectEl.className = isRejected
      ? 'px-1.5 py-0.5 rounded text-center border text-[8px] font-semibold bg-rose-500/25 text-rose-200 border-rose-400/60'
      : 'px-1.5 py-0.5 rounded text-center border text-[8px] font-semibold bg-slate-950 text-slate-500 border-slate-800';
  }
}

export function initCrystallineAdmissionUi(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const readoutEl = document.getElementById('crys-readout');
  if (!readoutEl) return;

  const badgeEl = document.getElementById('crys-anchor-badge');
  const keyUiEl = document.getElementById('crys-active-key');
  const merkleUiEl = document.getElementById('crys-merkle-root');
  const countsUiEl = document.getElementById('crys-registry-counts');
  const tdocUiEl = document.getElementById('crys-tdoc-status');

  const versionInput = document.getElementById('crys-input-version') as HTMLInputElement | null;
  const capSelect = document.getElementById('crys-select-caps') as HTMLSelectElement | null;
  const chkSign = document.getElementById('crys-chk-sign') as HTMLInputElement | null;
  const chkDeps = document.getElementById('crys-chk-deps') as HTMLInputElement | null;
  const chkTests = document.getElementById('crys-chk-tests') as HTMLInputElement | null;
  const chkTamper = document.getElementById('crys-chk-tamper') as HTMLInputElement | null;
  const chkDrift = document.getElementById('crys-chk-drift') as HTMLInputElement | null;

  let latestSnapshot: CrystallineSnapshotView | null = null;

  function renderSnapshot(snap: CrystallineSnapshotView, detailLines?: string[]): void {
    latestSnapshot = snap;
    if (badgeEl) {
      badgeEl.textContent = snap.latestCheckpointVerified
        ? `${snap.latestCheckpoint?.anchorMode || 'ED25519_ANCHORED'} ✓`
        : 'UNVERIFIED';
    }
    if (keyUiEl) {
      const activeCount = snap.trustStore.filter((k) => k.status === 'ACTIVE').length;
      const rotCount = snap.trustStore.filter((k) => k.status === 'ROTATED').length;
      const revCount = snap.trustStore.filter((k) => k.status === 'REVOKED').length;
      keyUiEl.textContent = `${snap.activeKeyId} (${activeCount}A/${rotCount}R/${revCount}X)`;
    }
    if (merkleUiEl) {
      merkleUiEl.textContent = snap.latestCheckpoint
        ? `${snap.latestCheckpoint.checkpointId} · ${snap.latestCheckpoint.merkleRoot.slice(0, 16)}…`
        : '—';
    }
    if (countsUiEl) {
      countsUiEl.textContent = `${snap.acceptedCount} ACCEPTED · ${snap.revokedCount} REVOKED`;
    }
    if (tdocUiEl) {
      tdocUiEl.textContent = snap.tdocIntegrity.valid
        ? `TDoc CHAIN OK (${snap.tdocCount})`
        : `TDoc CHAIN BROKEN`;
    }

    const lines: string[] = [];
    if (detailLines && detailLines.length > 0) {
      lines.push(...detailLines, '');
    }
    lines.push(
      `FORMAT: ${snap.ledgerFormat} | SEED_COMMIT: ${snap.seedCommitmentHex.slice(0, 18)}…`,
      `RECENT CRYPT REGISTRY (${snap.registry.length}):`
    );
    for (const r of snap.registry.slice(0, 4)) {
      lines.push(`  • ${r.admissionId} | ${r.project}@${r.version} | ${r.state} | leaf=${r.leafHash.slice(0, 12)}…`);
    }
    lines.push(`RECENT TDOC TRANSITIONS (${snap.tdocCount}):`);
    for (const t of snap.recentTransitions.slice(0, 5)) {
      lines.push(`  • ${t.transitionId} [${t.fromState ?? 'INIT'} → ${t.toState}] ${t.summary}`);
    }
    if (readoutEl) {
      readoutEl.textContent = lines.join('\n');
    }
  }

  async function refreshState(): Promise<void> {
    try {
      const res = await fetch('/v1/crystalline/state');
      const data = await res.json();
      if (data.ok) {
        renderSnapshot(data as CrystallineSnapshotView);
        highlightLifecycleStage(data.registry?.[0]?.state === 'CRYPT_ACCEPTED' ? 'CRYPT_ACCEPTED' : null);
      }
    } catch (err) {
      if (readoutEl) {
        readoutEl.textContent = `Unable to reach /v1/crystalline/state: ${String(err)}`;
      }
    }
  }

  function getCrystallineAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const sessionApi = (window as unknown as {
      __gaiaAuthSession?: { getAuthHeaders?: () => Record<string, string> };
    }).__gaiaAuthSession;
    if (sessionApi?.getAuthHeaders) {
      Object.assign(headers, sessionApi.getAuthHeaders());
    }
    return headers;
  }

  document.getElementById('btn-crys-admit')?.addEventListener('click', async () => {
    const version = (versionInput?.value || '1.2.0').trim();
    const capMode = capSelect?.value || 'SAFE';
    const requestedCapabilities =
      capMode === 'UNAUTH'
        ? ['schema.validate', 'ledger.append', 'keys.export']
        : capMode === 'MINIMAL'
          ? ['schema.validate']
          : ['schema.validate', 'ledger.append', 'build.reproducible'];

    try {
      const res = await fetch('/v1/crystalline/pipeline', {
        method: 'POST',
        headers: getCrystallineAuthHeaders(),
        body: JSON.stringify({
          project: 'Azazeleous/CRYPTIC',
          version,
          requestedCapabilities,
          signArtifact: chkSign ? chkSign.checked : true,
          depsVerified: chkDeps ? chkDeps.checked : true,
          testsPassed: chkTests ? chkTests.checked : true,
          tamperSignature: chkTamper ? chkTamper.checked : false,
          simulateBuildDrift: chkDrift ? chkDrift.checked : false,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        if (readoutEl) readoutEl.textContent = `Pipeline rejected (${res.status}): ${data.error || 'Authentication required'}`;
        return;
      }
      const rep = data.report;
      highlightLifecycleStage(rep.finalState);
      const summaryLines: string[] = [
        `RESULT: ${rep.candidateId} -> ${rep.finalState} (admitted=${rep.admitted})`,
        `ADAM DECISION: ${rep.adamDecision.decisionId} [${rep.adamDecision.verdict}] signed=${rep.adamDecision.signature.keyId}`,
      ];
      for (const chk of rep.adamDecision.checks) {
        summaryLines.push(`  [${chk.passed ? 'PASS' : 'FAIL'}] ${chk.check}: ${chk.reason}`);
      }
      if (rep.moltenDiamond) {
        summaryLines.push(
          `MOLTEN DIAMOND: ${rep.moltenDiamond.runnerId} | reproducible=${rep.moltenDiamond.reproducibleMatch} | pass1=${rep.moltenDiamond.buildPass1Digest.slice(0, 12)}…`
        );
      }
      if (rep.merkleProof) {
        summaryLines.push(
          `CRYPT MERKLE PROOF: leafIdx=${rep.merkleProof.leafIndex} | steps=${rep.merkleProof.steps.length} | verified=${rep.merkleProof.verified}`
        );
      }
      renderSnapshot(data.snapshot, summaryLines);
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Pipeline error: ${String(err)}`;
    }
  });

  document.getElementById('btn-crys-suite')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/crystalline/verify-suite', {
        method: 'POST',
        headers: getCrystallineAuthHeaders(),
        body: '{}',
      });
      const data = await res.json();
      if (!data.ok) {
        if (readoutEl) readoutEl.textContent = `Suite rejected (${res.status}): ${data.error || 'Authentication required'}`;
        return;
      }
      const lines = [
        `7-GATE CRYSTALLINE VERIFICATION SUITE: ${data.suite.passedCount}/${data.suite.totalCount} PASSED`,
        ...data.suite.tests.map(
          (t: { id: string; passed: boolean; name: string; detail: string }) =>
            `  [${t.passed ? 'PASS' : 'FAIL'}] ${t.id}: ${t.name} (${t.detail})`
        ),
      ];
      renderSnapshot(data.snapshot, lines);
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Suite error: ${String(err)}`;
    }
  });

  document.getElementById('btn-crys-rotate')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/crystalline/keys/rotate', {
        method: 'POST',
        headers: getCrystallineAuthHeaders(),
        body: '{}',
      });
      const data = await res.json();
      if (!data.ok) {
        if (readoutEl) readoutEl.textContent = `Key rotation rejected (${res.status}): ${data.error || 'Authentication required'}`;
        return;
      }
      renderSnapshot(data.snapshot, [
        `KEY ROTATED: ${data.rotation.previousKeyId} (ROTATED) -> ${data.rotation.newKey.keyId} (ACTIVE)`,
        `NEW PUBLIC FINGERPRINT: ${data.rotation.newKey.fingerprintHex.slice(0, 24)}…`,
      ]);
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Key rotation error: ${String(err)}`;
    }
  });

  document.getElementById('btn-crys-proof')?.addEventListener('click', async () => {
    const target = latestSnapshot?.registry[0];
    if (!target) return;
    try {
      const res = await fetch(`/v1/crystalline/proof/${encodeURIComponent(target.admissionId)}`);
      const data = await res.json();
      if (data.ok && latestSnapshot) {
        const lines = [
          `MERKLE INCLUSION PROOF FOR ${target.admissionId} (${target.project}@${target.version})`,
          `  Leaf Index: ${data.proof.leafIndex} | Verified: ${data.proof.verified}`,
          `  Leaf Hash : ${data.proof.leafHash}`,
          `  MerkleRoot: ${data.proof.merkleRoot}`,
          `  Proof Path: ${data.proof.steps.length} sibling hashes`,
          ...data.proof.steps.map(
            (s: { position: string; siblingHash: string }, i: number) =>
              `    [${i}] ${s.position} ${s.siblingHash.slice(0, 20)}…`
          ),
        ];
        renderSnapshot(latestSnapshot, lines);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Merkle proof error: ${String(err)}`;
    }
  });

  document.getElementById('btn-crys-revoke')?.addEventListener('click', async () => {
    const activeRec = latestSnapshot?.registry.find((r) => r.state === 'CRYPT_ACCEPTED');
    if (!activeRec) {
      if (readoutEl) readoutEl.textContent = 'No active CRYPT_ACCEPTED admission available to revoke.';
      return;
    }
    try {
      const res = await fetch('/v1/crystalline/registry/revoke', {
        method: 'POST',
        headers: getCrystallineAuthHeaders(),
        body: JSON.stringify({
          admissionId: activeRec.admissionId,
          reason: 'Operator governance revocation from CRYPTICS panel',
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        if (readoutEl) readoutEl.textContent = `Revocation rejected (${res.status}): ${data.error || 'Authentication required'}`;
        return;
      }
      highlightLifecycleStage('QUARANTINED');
      renderSnapshot(data.snapshot, [
        `REVOKED ADMISSION: ${data.revocation.record.admissionId} (${data.revocation.record.project}@${data.revocation.record.version})`,
        `RE-ANCHORED CHECKPOINT: ${data.revocation.checkpoint.checkpointId} · root=${data.revocation.checkpoint.merkleRoot.slice(0, 16)}…`,
      ]);
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Revocation error: ${String(err)}`;
    }
  });

  document.getElementById('btn-crys-python')?.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = '/v1/crystalline/python';
    a.download = 'cryptic_crystalline_engine.py';
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  void refreshState();
}
