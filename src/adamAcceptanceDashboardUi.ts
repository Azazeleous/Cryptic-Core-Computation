/**
 * GAIA / NEXUS / ADAM — Phase 3 Operator Acceptance Dashboard UI
 * Spec: [SS][TDOC-CREED-ACCEPTANCE-COMPLETION-v1.0]
 * Policy: adam-gate-admission-0001
 *
 * Mounts inside #tab-receipt (AUDIT tab) using safe DOM construction (no raw HTML injection).
 * Never stores bearer tokens or passcodes in localStorage/sessionStorage and never exports secrets.
 */

import { gaiaAuthSession } from './authSessionClient.ts';

type PredicateKey =
  | 'AUTHORIZATION'
  | 'CAPACITY'
  | 'VERIFICATION'
  | 'BOUNDARY'
  | 'PROVENANCE_PRIVACY';

interface PredicateCheck {
  check: string;
  status: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  reason: string;
}

interface EvidenceRecordSummary {
  evidenceId: string;
  predicate: PredicateKey;
  status: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  source: string;
  observedAt: string;
  expiresAt: string | null;
  evidenceHash: string;
  verificationMethod: string;
  limitations: string[];
}

interface ProviderDescriptor {
  providerId: string;
  predicate: PredicateKey;
  name: string;
  configured: boolean;
  mode: string;
  capabilities: string[];
  limitations: string[];
}

interface ManifestView {
  evaluationId: string;
  timestamp: string;
  functionId: string;
  branchId: string;
  category: string;
  decision: 'ADMIT' | 'DENY' | 'PENDING_VERIFICATION';
  evidenceHash: string;
  predicateResults: Record<PredicateKey, 'PASS' | 'FAIL' | 'NOT_VERIFIED'>;
  authorization?: { status: string; reason: string; checks?: PredicateCheck[] };
  measuredCapacity?: { status: string; reason: string; unavailableMetrics?: string[]; checks?: PredicateCheck[] };
  verification?: { status: string; reason: string; checks?: PredicateCheck[] };
  executionBoundary?: { status: string; reason: string; checks?: PredicateCheck[] };
  provenancePrivacy?: { status: string; reason: string; redactionStatus?: string; checks?: PredicateCheck[] };
  ledgerCommitment?: {
    anchorId?: string;
    sequence?: number;
    anchorHash?: string;
    tdocHeadHash?: string;
    signature?: { keyId?: string; algorithm?: string };
    chainVerified?: boolean;
  };
}

interface LedgerVerifyResponse {
  ok: boolean;
  verification?: {
    tdocChain?: { valid: boolean; totalTransitions?: number; reason?: string };
    anchorChain?: { valid: boolean; totalAnchors?: number; reason?: string };
    animaChain?: { valid: boolean; totalRecords?: number; headHash?: string; reason?: string };
    historicalBaselineAudit?: {
      reportedEvaluationId?: string;
      verifiedOnDiskAtBoot?: boolean;
    };
  };
}

const PREDICATE_ORDER: Array<{ key: PredicateKey; code: string; label: string; manifestField: keyof ManifestView }> = [
  { key: 'AUTHORIZATION', code: 'A', label: 'Authorization', manifestField: 'authorization' },
  { key: 'CAPACITY', code: 'C', label: 'Measured Capacity', manifestField: 'measuredCapacity' },
  { key: 'VERIFICATION', code: 'V', label: 'Verification', manifestField: 'verification' },
  { key: 'BOUNDARY', code: 'B', label: 'Execution Boundary', manifestField: 'executionBoundary' },
  { key: 'PROVENANCE_PRIVACY', code: 'P', label: 'Provenance & Privacy', manifestField: 'provenancePrivacy' },
];

function badgeClasses(status: string): string {
  if (status === 'PASS' || status === 'ADMIT' || status === 'VERIFIED' || status === 'VALID') {
    return 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50';
  }
  if (status === 'FAIL' || status === 'DENY' || status === 'INVALID' || status === 'ERROR') {
    return 'bg-rose-500/20 text-rose-200 border border-rose-400/50';
  }
  return 'bg-amber-500/20 text-amber-200 border border-amber-400/50';
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function shortHash(hash: string | null | undefined, len = 16): string {
  if (!hash) return '—';
  return hash.length > len ? `${hash.slice(0, len)}…` : hash;
}

export function initAdamAcceptanceDashboardUi(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById('adam-acceptance-dashboard')) return;

  const tabReceipt = document.getElementById('tab-receipt');
  if (!tabReceipt) return;

  const root = el(
    'div',
    'rounded-xl bg-slate-900/95 border border-cyan-500/40 p-3 space-y-3 mono text-[10.5px] text-slate-200'
  );
  root.id = 'adam-acceptance-dashboard';

  // Header
  const header = el('div', 'flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2');
  const titleWrap = el('div', 'space-y-0.5');
  titleWrap.appendChild(
    el('div', 'text-cyan-300 font-semibold uppercase tracking-wider text-[11px]', 'ADAM Operator Acceptance Dashboard')
  );
  titleWrap.appendChild(
    el(
      'div',
      'text-[9.5px] text-slate-400',
      'TDOC: adam-gate-admission-0001 · Rule: ADMISSION = A ∧ C ∧ V ∧ B ∧ P · Origin Ref: 137451921129154222 (non-auth)'
    )
  );
  const gateBadge = el('span', 'text-[9.5px] px-2 py-0.5 rounded font-semibold ' + badgeClasses('PENDING_VERIFICATION'), 'GATE CLOSED · PENDING');
  gateBadge.id = 'adam-dash-gate-badge';
  header.append(titleWrap, gateBadge);
  root.appendChild(header);

  // Operator Auth Session Bar
  const authBar = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-2');
  const authTop = el('div', 'flex flex-wrap items-center justify-between gap-2');
  const authStatusText = el('div', 'text-[10px] text-slate-300', 'Operator Session: LOCKED (sign in for live ADAM evaluation & receipt export)');
  authStatusText.id = 'adam-dash-auth-status';
  const signOutBtn = el('button', 'hidden px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[9.5px] border border-slate-700 cursor-pointer', 'Sign Out');
  signOutBtn.type = 'button';
  authTop.append(authStatusText, signOutBtn);

  const authForm = el('form', 'flex flex-wrap items-center gap-1.5');
  const opNameInput = el('input', 'bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[10px] text-white w-44');
  opNameInput.type = 'text';
  opNameInput.value = 'Brandon Demeiso Hamilton';
  opNameInput.placeholder = 'Operator name';
  opNameInput.setAttribute('aria-label', 'Operator name');

  const passcodeInput = el('input', 'bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[10px] text-white flex-1 min-w-[120px]');
  passcodeInput.type = 'password';
  passcodeInput.placeholder = 'Operator passcode (in-memory only)';
  passcodeInput.autocomplete = 'off';
  passcodeInput.setAttribute('aria-label', 'Operator passcode');

  const signInBtn = el('button', 'px-2.5 py-1 rounded bg-cyan-600/30 hover:bg-cyan-600/45 text-cyan-100 border border-cyan-400/45 font-semibold text-[9.5px] cursor-pointer', 'Sign In');
  signInBtn.type = 'submit';
  authForm.append(opNameInput, passcodeInput, signInBtn);
  authBar.append(authTop, authForm);
  root.appendChild(authBar);

  // Action Bar + Live Evaluation Scope Inputs
  const actionBox = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-2');
  const scopeRow = el('div', 'grid grid-cols-1 sm:grid-cols-3 gap-1.5');
  const fnInput = el('input', 'bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[10px] text-white');
  fnInput.value = 'creed.acceptance.check';
  fnInput.placeholder = 'functionId';
  fnInput.setAttribute('aria-label', 'Evaluation functionId');

  const brInput = el('input', 'bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[10px] text-white');
  brInput.value = 'main';
  brInput.placeholder = 'branchId';
  brInput.setAttribute('aria-label', 'Evaluation branchId');

  const catSelect = el('select', 'bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[10px] text-white');
  catSelect.setAttribute('aria-label', 'Operation category');
  for (const cat of ['EVIDENCE', 'GOVERNANCE', 'SOLVER', 'MEMORY_WRITE', 'SCHEDULER', 'MINING', 'DEPLOYMENT']) {
    const opt = el('option', '', cat);
    opt.value = cat;
    catSelect.appendChild(opt);
  }
  scopeRow.append(fnInput, brInput, catSelect);

  const btnRow = el('div', 'flex flex-wrap gap-1.5');
  const btnRefresh = el('button', 'px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[9.5px] cursor-pointer', 'Refresh Dashboard');
  const btnVerifyLedger = el('button', 'px-2 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-400/40 text-[9.5px] cursor-pointer', 'Verify 3-Chain Ledger');
  const btnRunSideChannel = el('button', 'px-2 py-1 rounded bg-violet-600/25 hover:bg-violet-600/40 text-violet-200 border border-violet-400/40 text-[9.5px] cursor-pointer', 'Run Side-Channel Probe');
  const btnRunEval = el('button', 'px-2 py-1 rounded bg-cyan-600/30 hover:bg-cyan-600/45 text-cyan-100 border border-cyan-400/45 font-semibold text-[9.5px] cursor-pointer', 'Run Live Evaluation');
  const btnExportReceipt = el('button', 'px-2 py-1 rounded bg-amber-600/25 hover:bg-amber-600/40 text-amber-200 border border-amber-400/40 font-semibold text-[9.5px] cursor-pointer', 'Export Acceptance Receipt (.JSON)');
  for (const b of [btnRefresh, btnVerifyLedger, btnRunSideChannel, btnRunEval, btnExportReceipt]) {
    b.type = 'button';
    btnRow.appendChild(b);
  }

  const feedbackLine = el('div', 'text-[9.5px] text-slate-400 min-h-[14px]', 'Ready. Public 3-chain ledger status loaded; authenticate for live ADAM evaluations.');
  feedbackLine.id = 'adam-dash-feedback';
  actionBox.append(scopeRow, btnRow, feedbackLine);
  root.appendChild(actionBox);

  // Final Decision Summary Box
  const decisionSummary = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-1');
  decisionSummary.id = 'adam-dash-decision-summary';
  root.appendChild(decisionSummary);

  // Five Predicate Cards Container
  const predicatesGrid = el('div', 'grid grid-cols-1 gap-2');
  predicatesGrid.id = 'adam-dash-predicates';
  root.appendChild(predicatesGrid);

  // Providers Table Container
  const providersBox = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-1.5');
  providersBox.id = 'adam-dash-providers';
  root.appendChild(providersBox);

  // Ledger 3-Chain Integrity Container
  const ledgerBox = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-1.5');
  ledgerBox.id = 'adam-dash-ledger';
  root.appendChild(ledgerBox);

  tabReceipt.prepend(root);

  // In-memory state (never persisted to browser storage)
  let currentManifest: ManifestView | null = null;
  let currentEvidenceRecords: EvidenceRecordSummary[] = [];
  let currentEvidencePacketSha256: string | null = null;
  let currentAdmittedExpiresAt: string | null = null;
  let currentProviders: ProviderDescriptor[] = [];
  let currentLedgerVerify: LedgerVerifyResponse | null = null;

  const setFeedback = (msg: string, isError = false) => {
    feedbackLine.textContent = msg;
    feedbackLine.className = `text-[9.5px] min-h-[14px] ${isError ? 'text-rose-300' : 'text-cyan-300'}`;
  };

  const renderAuthBar = () => {
    const st = gaiaAuthSession.getState();
    const hasTok = Boolean(gaiaAuthSession.getToken());
    if (st.authenticated && hasTok) {
      authStatusText.textContent = `Operator Session: AUTHENTICATED (${st.subject || 'operator'} · ${st.authMethod || 'SESSION'})`;
      authStatusText.className = 'text-[10px] text-emerald-300 font-semibold';
      authForm.classList.add('hidden');
      signOutBtn.classList.remove('hidden');
    } else {
      authStatusText.textContent = 'Operator Session: LOCKED (sign in for live ADAM evaluations, providers & receipt export)';
      authStatusText.className = 'text-[10px] text-amber-300';
      authForm.classList.remove('hidden');
      signOutBtn.classList.add('hidden');
    }
  };

  const renderDecisionSummary = () => {
    decisionSummary.replaceChildren();
    const top = el('div', 'flex flex-wrap items-center justify-between gap-2');
    const title = el('span', 'text-slate-300 font-semibold uppercase text-[10px]', 'Latest Computed Admission Decision');
    const decisionLabel = currentManifest ? currentManifest.decision : 'NO_EVALUATION';
    const gateOpen = currentManifest?.decision === 'ADMIT';
    gateBadge.textContent = gateOpen ? 'GATE OPEN · ADMIT' : `GATE CLOSED · ${decisionLabel}`;
    gateBadge.className = 'text-[9.5px] px-2 py-0.5 rounded font-semibold ' + badgeClasses(decisionLabel);

    const statusPill = el('span', 'text-[9.5px] px-1.5 py-0.5 rounded font-semibold ' + badgeClasses(decisionLabel), decisionLabel);
    top.append(title, statusPill);
    decisionSummary.appendChild(top);

    if (!currentManifest) {
      decisionSummary.appendChild(
        el(
          'div',
          'text-[9.5px] text-slate-400',
          gaiaAuthSession.getToken()
            ? 'No evaluation loaded yet. Click "Run Live Evaluation" or "Refresh Dashboard".'
            : 'Sign in above to inspect the persisted ADAM manifest, five-predicate evidence records, and live providers.'
        )
      );
      return;
    }

    const metaGrid = el('div', 'grid grid-cols-2 gap-x-3 gap-y-1 text-[9.5px] text-slate-300 pt-1');
    const pairs: Array<[string, string]> = [
      ['Evaluation ID', currentManifest.evaluationId],
      ['Timestamp', currentManifest.timestamp],
      ['Scope', `${currentManifest.functionId} @ ${currentManifest.branchId} (${currentManifest.category})`],
      ['Admission Expiry', currentAdmittedExpiresAt ?? 'N/A (not admitted)'],
      ['Evidence SHA-256', shortHash(currentManifest.evidenceHash, 24)],
      ['Packet SHA-256', shortHash(currentEvidencePacketSha256, 24)],
    ];
    for (const [k, v] of pairs) {
      const row = el('div', 'truncate');
      row.append(el('span', 'text-slate-500', `${k}: `), el('span', 'text-slate-200', v));
      metaGrid.appendChild(row);
    }
    decisionSummary.appendChild(metaGrid);
  };

  const renderPredicates = () => {
    predicatesGrid.replaceChildren();
    for (const spec of PREDICATE_ORDER) {
      const status = currentManifest?.predicateResults?.[spec.key] ?? 'NOT_VERIFIED';
      const section = currentManifest?.[spec.manifestField] as
        | { status?: string; reason?: string; checks?: PredicateCheck[]; unavailableMetrics?: string[] }
        | undefined;
      const boundRecords = currentEvidenceRecords.filter((r) => r.predicate === spec.key);

      const card = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-1.5');
      const head = el('div', 'flex items-center justify-between gap-2');
      head.append(
        el('span', 'font-semibold text-slate-200 text-[10px]', `${spec.code} — ${spec.label}`),
        el('span', 'text-[9px] px-1.5 py-0.5 rounded font-semibold ' + badgeClasses(status), status)
      );
      card.appendChild(head);

      const reasonText =
        section?.reason ||
        (currentManifest ? 'No detail returned.' : 'Awaiting authenticated evaluation.');
      card.appendChild(el('div', 'text-[9.5px] text-slate-300 leading-snug', reasonText));

      if (Array.isArray(section?.checks) && section.checks.length > 0) {
        const checksWrap = el('div', 'space-y-0.5 pl-2 border-l border-slate-800');
        for (const ch of section.checks) {
          const line = el('div', 'text-[9px] flex items-start justify-between gap-2');
          const left = el('span', 'text-slate-400', `${ch.check}: ${ch.reason}`);
          const right = el('span', 'shrink-0 px-1 rounded text-[8.5px] ' + badgeClasses(ch.status), ch.status);
          line.append(left, right);
          checksWrap.appendChild(line);
        }
        card.appendChild(checksWrap);
      }

      if (boundRecords.length > 0) {
        const recWrap = el('div', 'pt-1 border-t border-slate-800/70 space-y-0.5');
        for (const r of boundRecords) {
          const recLine = el(
            'div',
            'text-[8.5px] text-slate-400 break-all',
            `[${r.evidenceId}] ${r.source} · ${r.verificationMethod} · obs=${r.observedAt}${r.expiresAt ? ` · exp=${r.expiresAt}` : ''} · sha256=${shortHash(r.evidenceHash, 14)}`
          );
          recWrap.appendChild(recLine);
        }
        card.appendChild(recWrap);
      }

      predicatesGrid.appendChild(card);
    }
  };

  const renderProviders = () => {
    providersBox.replaceChildren();
    providersBox.appendChild(
      el('div', 'text-slate-300 font-semibold uppercase text-[10px]', 'Evidence Providers & Verification Methods')
    );

    if (currentProviders.length === 0) {
      providersBox.appendChild(
        el(
          'div',
          'text-[9.5px] text-slate-400',
          gaiaAuthSession.getToken()
            ? 'No providers returned.'
            : 'Sign in above to inspect live evidence provider states and limitations.'
        )
      );
      return;
    }

    const list = el('div', 'space-y-1');
    for (const p of currentProviders) {
      const row = el('div', 'p-1.5 rounded bg-slate-900/70 border border-slate-800/80 space-y-0.5');
      const top = el('div', 'flex items-center justify-between gap-2');
      top.append(
        el('span', 'text-slate-200 font-semibold text-[9.5px]', `[${p.predicate}] ${p.name}`),
        el(
          'span',
          'text-[8.5px] px-1.5 py-0.5 rounded ' +
            badgeClasses(p.configured ? 'PASS' : 'NOT_VERIFIED'),
          p.configured ? p.mode : 'UNCONFIGURED_FAIL_CLOSED'
        )
      );
      row.appendChild(top);
      row.appendChild(
        el('div', 'text-[8.5px] text-slate-400', `ID: ${p.providerId} · Capabilities: ${p.capabilities.join(', ')}`)
      );
      if (p.limitations.length > 0) {
        row.appendChild(el('div', 'text-[8.5px] text-amber-300/90', `Limitation: ${p.limitations.join(' ')}`));
      }
      list.appendChild(row);
    }
    providersBox.appendChild(list);
  };

  const renderLedger = () => {
    ledgerBox.replaceChildren();
    const head = el('div', 'flex items-center justify-between gap-2');
    head.appendChild(
      el('div', 'text-slate-300 font-semibold uppercase text-[10px]', '3-Chain Ledger Commitment & Integrity')
    );
    const allOk = Boolean(currentLedgerVerify?.ok);
    head.appendChild(
      el(
        'span',
        'text-[8.5px] px-1.5 py-0.5 rounded font-semibold ' +
          badgeClasses(currentLedgerVerify ? (allOk ? 'VALID' : 'INVALID') : 'PENDING'),
        currentLedgerVerify ? (allOk ? '3/3 CHAINS VALID' : 'CHAIN ERROR') : 'CHECKING'
      )
    );
    ledgerBox.appendChild(head);

    const v = currentLedgerVerify?.verification;
    if (!v) {
      ledgerBox.appendChild(el('div', 'text-[9px] text-slate-400', 'Click "Verify 3-Chain Ledger" to check TDoc, Crystalline Anchor, and ANIMA disk chains.'));
      return;
    }

    const lines: Array<[string, string]> = [
      [
        'TDoc Hash Chain',
        `${v.tdocChain?.valid ? 'VALID' : 'INVALID'} · transitions=${v.tdocChain?.totalTransitions ?? 0}`,
      ],
      [
        'Crystalline Ed25519 Anchors',
        `${v.anchorChain?.valid ? 'VALID' : 'INVALID'} · anchors=${v.anchorChain?.totalAnchors ?? 0}`,
      ],
      [
        'ANIMA Persisted Disk Chain',
        `${v.animaChain?.valid ? 'VALID' : 'INVALID'} · records=${v.animaChain?.totalRecords ?? 0} · head=${shortHash(v.animaChain?.headHash, 18)}`,
      ],
      [
        'Historical Baseline Reference',
        `${v.historicalBaselineAudit?.reportedEvaluationId ?? '—'} · onDiskAtBoot=${String(v.historicalBaselineAudit?.verifiedOnDiskAtBoot ?? false)}`,
      ],
    ];
    if (currentManifest?.ledgerCommitment) {
      const lc = currentManifest.ledgerCommitment;
      lines.push([
        'Latest Anchor Commitment',
        `anchor=${lc.anchorId ?? '—'} · key=${lc.signature?.keyId ?? '—'} · alg=${lc.signature?.algorithm ?? 'Ed25519'}`,
      ]);
    }
    for (const [k, val] of lines) {
      const row = el('div', 'text-[9px] text-slate-300 flex flex-wrap justify-between gap-1 border-t border-slate-800/60 pt-1');
      row.append(el('span', 'text-slate-500', k), el('span', 'text-slate-200', val));
      ledgerBox.appendChild(row);
    }
  };

  const renderAll = () => {
    renderAuthBar();
    renderDecisionSummary();
    renderPredicates();
    renderProviders();
    renderLedger();
  };

  const fetchLedgerVerify = async () => {
    try {
      const res = await fetch('/v1/creed/adam-manifest/ledger/verify');
      const data = (await res.json()) as LedgerVerifyResponse;
      currentLedgerVerify = data;
      renderLedger();
    } catch (err) {
      setFeedback(`Ledger verify failed: ${err instanceof Error ? err.message : String(err)}`, true);
    }
  };

  let activeRefreshPromise: Promise<void> | null = null;

  const refreshAuthenticatedData = async (): Promise<void> => {
    if (activeRefreshPromise) return activeRefreshPromise;
    activeRefreshPromise = (async () => {
      renderAuthBar();
      if (!gaiaAuthSession.getToken()) {
        await fetchLedgerVerify();
        renderAll();
        return;
      }
      try {
        const headers = gaiaAuthSession.getAuthHeaders();
        const [ledgerRes, manifestRes, providersRes] = await Promise.all([
          fetch('/v1/creed/adam-manifest/ledger/verify'),
          fetch('/v1/creed/adam-manifest', { headers }),
          fetch('/v1/creed/evidence-providers', { headers }),
        ]);
        if (ledgerRes.ok) {
          currentLedgerVerify = (await ledgerRes.json()) as LedgerVerifyResponse;
        }
        if (manifestRes.ok) {
          const mData = (await manifestRes.json()) as {
            recorded?: boolean;
            manifest?: ManifestView | null;
            evidencePacket?: { records?: EvidenceRecordSummary[]; packetSha256?: string } | null;
            admittedExpiresAt?: string | null;
          };
          currentManifest = mData.manifest ?? null;
          currentEvidenceRecords = mData.evidencePacket?.records ?? [];
          currentEvidencePacketSha256 = mData.evidencePacket?.packetSha256 ?? null;
          currentAdmittedExpiresAt = mData.admittedExpiresAt ?? null;
        }
        if (providersRes.ok) {
          const pData = (await providersRes.json()) as { providers?: ProviderDescriptor[] };
          currentProviders = pData.providers ?? [];
        }
        renderAll();
        setFeedback(`Dashboard synchronized at ${new Date().toISOString()}`);
      } catch (err) {
        setFeedback(`Refresh error: ${err instanceof Error ? err.message : String(err)}`, true);
      }
    })();
    try {
      await activeRefreshPromise;
    } finally {
      activeRefreshPromise = null;
    }
  };

  authForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const opName = opNameInput.value.trim() || 'operator@gaia';
    const pass = passcodeInput.value;
    passcodeInput.value = '';
    try {
      setFeedback('Authenticating operator session...');
      await gaiaAuthSession.authenticateOperatorPreview(opName, pass);
      setFeedback('Operator authenticated. Loading live ADAM evidence & manifests...');
      await refreshAuthenticatedData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Sign-in failed', true);
    }
  });

  signOutBtn.addEventListener('click', () => {
    gaiaAuthSession.signOut(null);
    currentManifest = null;
    currentEvidenceRecords = [];
    currentProviders = [];
    renderAll();
    setFeedback('Signed out. In-memory session token cleared.');
  });

  btnRefresh.addEventListener('click', () => {
    void refreshAuthenticatedData();
  });

  btnVerifyLedger.addEventListener('click', async () => {
    setFeedback('Verifying TDoc, Crystalline Anchor, and ANIMA disk chains...');
    await fetchLedgerVerify();
    setFeedback(
      currentLedgerVerify?.ok
        ? '3-chain ledger verification PASSED.'
        : '3-chain ledger verification reported an integrity issue.',
      !currentLedgerVerify?.ok
    );
  });

  btnRunSideChannel.addEventListener('click', async () => {
    if (!gaiaAuthSession.getToken()) {
      setFeedback('Sign in first to execute bounded side-channel verification probes.', true);
      return;
    }
    try {
      setFeedback('Executing bounded 4-check side-channel & leak-closure suite...');
      const res = await fetch('/v1/creed/side-channel/run', {
        method: 'POST',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        execution?: { testSuiteId: string; passed: boolean; expiresAt: string };
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setFeedback(
        `Side-channel probe ${data.execution?.testSuiteId} ${data.execution?.passed ? 'PASSED (4/4)' : 'FAILED'} (expires ${data.execution?.expiresAt}).`
      );
      await refreshAuthenticatedData();
    } catch (err) {
      setFeedback(`Side-channel probe error: ${err instanceof Error ? err.message : String(err)}`, true);
    }
  });

  btnRunEval.addEventListener('click', async () => {
    if (!gaiaAuthSession.getToken()) {
      setFeedback('Sign in first to execute a live ADAM admission evaluation.', true);
      return;
    }
    const functionId = fnInput.value.trim() || 'creed.acceptance.check';
    const branchId = brInput.value.trim() || 'main';
    const category = catSelect.value || 'EVIDENCE';
    try {
      setFeedback(`Running live five-predicate ADAM evaluation for ${functionId} @ ${branchId}...`);
      const res = await fetch('/v1/creed/adam-manifest', {
        method: 'POST',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ functionId, branchId, category }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        decision?: string;
        evaluationId?: string;
        manifest?: ManifestView;
        evidencePacket?: { records?: EvidenceRecordSummary[]; packetSha256?: string };
        admittedExpiresAt?: string | null;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.manifest) {
        throw new Error(data.error || `Evaluation failed (HTTP ${res.status})`);
      }
      currentManifest = data.manifest;
      currentEvidenceRecords = data.evidencePacket?.records ?? [];
      currentEvidencePacketSha256 = data.evidencePacket?.packetSha256 ?? null;
      currentAdmittedExpiresAt = data.admittedExpiresAt ?? null;
      await fetchLedgerVerify();
      renderAll();
      setFeedback(`Evaluation ${data.evaluationId} committed to ANIMA & Crystalline: decision=${data.decision}`);
    } catch (err) {
      setFeedback(`Live evaluation error: ${err instanceof Error ? err.message : String(err)}`, true);
    }
  });

  btnExportReceipt.addEventListener('click', async () => {
    if (!gaiaAuthSession.getToken()) {
      setFeedback('Sign in first to export a verified Acceptance Receipt (.JSON).', true);
      return;
    }
    try {
      const targetUrl = currentManifest?.evaluationId
        ? `/v1/creed/acceptance-receipt/${encodeURIComponent(currentManifest.evaluationId)}`
        : '/v1/creed/acceptance-receipt';
      const res = await fetch(targetUrl, { headers: gaiaAuthSession.getAuthHeaders() });
      const data = (await res.json()) as { ok?: boolean; receipt?: Record<string, unknown>; error?: string };
      if (!res.ok || !data.ok || !data.receipt) {
        throw new Error(data.error || `Receipt export failed (HTTP ${res.status})`);
      }
      const blob = new Blob([JSON.stringify(data.receipt, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const evalId = String(data.receipt.evaluationId || 'latest').replace(/[^a-zA-Z0-9_-]/g, '_');
      a.download = `adam-acceptance-receipt-${evalId}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedback(`Exported secret-verified Acceptance Receipt JSON for ${evalId}.`);
    } catch (err) {
      setFeedback(`Export error: ${err instanceof Error ? err.message : String(err)}`, true);
    }
  });

  window.addEventListener('gaia-auth-session-changed', () => {
    void refreshAuthenticatedData();
  });

  renderAll();
  void fetchLedgerVerify();
}
