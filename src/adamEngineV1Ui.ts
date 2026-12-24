/**
 * ADAM_ENGINE_v1 — Governance, Six-Voice Star, 720-Slot Hamiltonian & Audit Registry UI
 * Specification: ADAM CANONICAL DOCUMENTATION v1.0 · Canonical Origin: NEXUS://0.0.0
 *
 * Mounts inside #tab-receipt (AUDIT tab) immediately below #adam-acceptance-dashboard.
 * Uses safe DOM construction (document.createElement + textContent; zero raw innerHTML).
 * Presentation-only (GAIA plane): never stores secrets or tokens in browser storage
 * and never triggers unauthenticated POST requests that emit spurious 401 errors.
 */

import { gaiaAuthSession } from './authSessionClient.ts';

interface EntityRoleRow {
  voice: string;
  triangle: string;
  location: string;
  authorityType: string;
  directExecution: boolean;
  traversalPermitted: boolean;
  summary: string;
}

interface WatchTickSnapshot {
  timestamp_utc: string;
  degree: number;
  direction: 'FWD' | 'REV';
  slot_id: string;
  slot_class: 'LOGICAL' | 'VIRTUAL' | 'PHYSICAL';
  nexus_origin: string;
  telemetry_source: 'SYNTHETIC' | 'MEASURED';
  telemetry_trust_class: string;
  authorizes_action: false;
}

interface HamiltonianSlotRow {
  slot: string;
  direction: 'FWD' | 'REV';
  degree: number;
  class: 'LOGICAL' | 'VIRTUAL' | 'PHYSICAL';
  device_id: string | null;
  attestation: string;
  telemetry_source: string;
  health_state: string;
  evidence_level: string;
  receipt_id: string | null;
}

interface AuditedArtifactRow {
  artifact_id: string;
  filename: string;
  classification: string;
  registry_state: string;
  evidence_level: string;
  risk: string;
  ip_status: string;
  representation_class: string;
  quarantined: boolean;
  notes: string;
}

interface LedgerEntrySummary {
  identity: {
    event_id: string;
    receipt_id: string;
    actor_id: string;
    actor_type: string;
  };
  time: {
    timestamp_utc: string;
    hamiltonian_slot: string;
  };
  action: {
    module: string;
    action: string;
    stage: string;
  };
  evidence: {
    evidence_level: string;
    verification_status: string;
  };
  risk: {
    risk: string;
    policy_decision: string;
  };
  chain: {
    ledger_sequence: number;
    event_hash: string;
  };
}

interface GovernanceStatusPayload {
  engine: string;
  spec_version: string;
  canonical_origin: string;
  canonical_origin_uri: string;
  governing_invariant: string;
  entity_roles: EntityRoleRow[];
  watch_tick: WatchTickSnapshot;
  hamiltonian_slots: {
    total: number;
    counts: { LOGICAL: number; VIRTUAL: number; PHYSICAL: number };
  };
  ledger: {
    valid: boolean;
    total_entries: number;
    head_hash: string;
    reason: string;
    persist_file: string;
  };
  artifacts: {
    total: number;
    quarantined_count: number;
    evidence_level_counts: Record<string, number>;
    items: AuditedArtifactRow[];
  };
  eve_verifications_count: number;
  remedies_count: number;
}

interface AdamApiEnvelope<T> {
  ok: boolean;
  status: string;
  event_id: string | null;
  receipt_id: string | null;
  evidence_level: string;
  policy: string;
  result: T;
  errors: string[];
  warnings: string[];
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

function shortId(val: string | null | undefined, len = 18): string {
  if (!val) return '—';
  return val.length > len ? `${val.slice(0, len)}…` : val;
}

/**
 * Section 16 operational palette classes — always paired with explicit text labels (never color alone).
 */
function toneBadgeClass(kind: 'PASS' | 'WARN' | 'FAIL' | 'INFO' | 'NEUTRAL' | 'ARCH'): string {
  switch (kind) {
    case 'PASS':
      return 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50';
    case 'WARN':
      return 'bg-amber-500/20 text-amber-200 border border-amber-400/50';
    case 'FAIL':
      return 'bg-rose-500/20 text-rose-200 border border-rose-400/50';
    case 'INFO':
      return 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50';
    case 'ARCH':
      return 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/50';
    default:
      return 'bg-slate-700/40 text-slate-300 border border-slate-600/60';
  }
}

function riskTone(risk: string, quarantined = false): 'PASS' | 'WARN' | 'FAIL' | 'NEUTRAL' {
  if (quarantined || risk === 'CRITICAL' || risk === 'HIGH') return 'FAIL';
  if (risk === 'MEDIUM') return 'WARN';
  if (risk === 'LOW') return 'PASS';
  return 'NEUTRAL';
}

function policyTone(policy: string): 'PASS' | 'WARN' | 'FAIL' | 'INFO' {
  if (policy === 'ALLOW') return 'PASS';
  if (policy === 'QUARANTINE' || policy === 'DENY') return 'FAIL';
  return 'WARN';
}

export function initAdamEngineV1Ui(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById('adam-engine-v1-panel')) return;

  const tabReceipt = document.getElementById('tab-receipt');
  if (!tabReceipt) return;

  const root = el(
    'section',
    'rounded-xl bg-slate-900/95 border border-indigo-500/40 p-3 space-y-3 mono text-[10.5px] text-slate-200'
  );
  root.id = 'adam-engine-v1-panel';
  root.setAttribute('aria-label', 'ADAM_ENGINE_v1 Canonical Governance Panel');

  // --- Header ---
  const header = el('div', 'flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2');
  const titleWrap = el('div', 'space-y-0.5');
  titleWrap.appendChild(
    el('h3', 'text-indigo-300 font-semibold uppercase tracking-wider text-[11px]', 'ADAM_ENGINE_v1 · Canonical Governance & Evidence Spine')
  );
  titleWrap.appendChild(
    el(
      'div',
      'text-[9.5px] text-slate-400',
      'Spec: ADAM CANONICAL DOCUMENTATION v1.0 · Origin: NEXUS://0.0.0 (non-auth) · Read-Only Presentation Plane (GAIA)'
    )
  );
  const ledgerBadge = el('span', 'text-[9.5px] px-2 py-0.5 rounded font-semibold ' + toneBadgeClass('INFO'), 'LOADING LEDGER');
  ledgerBadge.id = 'adam-v1-ledger-badge';
  header.append(titleWrap, ledgerBadge);
  root.appendChild(header);

  // Governing Invariant strip
  const invariantStrip = el(
    'div',
    'rounded-lg bg-slate-950/90 border border-slate-800 px-2.5 py-1.5 text-[9.5px] text-slate-300',
    'Invariant: No claim without artifact. No artifact without provenance. No privileged action without authorization. No production promotion without executable evidence. No history rewrite.'
  );
  root.appendChild(invariantStrip);

  // --- Action Controls & Receipt Readout ---
  const controlsBox = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-2');
  const btnRow = el('div', 'flex flex-wrap items-center gap-1.5');

  const refreshBtn = el(
    'button',
    'px-2.5 py-1 rounded bg-cyan-600/25 hover:bg-cyan-600/40 text-cyan-100 border border-cyan-400/45 font-semibold text-[9.5px] cursor-pointer',
    'Refresh ADAM_ENGINE_v1'
  );
  refreshBtn.type = 'button';

  const testBlockedBtn = el(
    'button',
    'px-2.5 py-1 rounded bg-rose-600/25 hover:bg-rose-600/40 text-rose-100 border border-rose-400/45 font-semibold text-[9.5px] cursor-pointer',
    'Test Blocked Crossing (GOD → GAIA)'
  );
  testBlockedBtn.type = 'button';

  const testAllowedBtn = el(
    'button',
    'px-2.5 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-100 border border-emerald-400/45 font-semibold text-[9.5px] cursor-pointer',
    'Test Controlled Crossing (ADAM → EVE)'
  );
  testAllowedBtn.type = 'button';

  const runEveVerifyBtn = el(
    'button',
    'px-2.5 py-1 rounded bg-indigo-600/25 hover:bg-indigo-600/40 text-indigo-100 border border-indigo-400/45 font-semibold text-[9.5px] cursor-pointer',
    'Run EVE Independent Verify'
  );
  runEveVerifyBtn.type = 'button';

  btnRow.append(refreshBtn, testBlockedBtn, testAllowedBtn, runEveVerifyBtn);

  const actionStatus = el(
    'div',
    'text-[9.5px] text-slate-400 border-t border-slate-800/80 pt-1.5',
    'Read-only inspection active. Sign in via the Operator Acceptance Dashboard above to run authenticated traversal or EVE verification checks.'
  );
  actionStatus.id = 'adam-v1-action-status';

  controlsBox.append(btnRow, actionStatus);
  root.appendChild(controlsBox);

  // --- Section 1: Six-Voice Star Role & Duality Law ---
  const rolesBox = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-1.5');
  const rolesHeader = el('div', 'flex flex-wrap items-center justify-between gap-2');
  rolesHeader.appendChild(
    el('div', 'text-[10px] font-semibold text-indigo-300 uppercase tracking-wider', 'Six-Voice Star Role & Duality Law')
  );
  rolesHeader.appendChild(
    el('span', 'text-[9px] text-amber-200', 'GOD ↔ GAIA: BLOCKED · ADAM ↔ EVE: POLICY-CONTROLLED')
  );
  const rolesTableWrap = el('div', 'overflow-x-auto');
  const rolesTable = el('table', 'w-full text-left border-collapse text-[9.5px]');
  const rolesThead = el('thead', 'text-slate-400 border-b border-slate-800');
  const rolesHeadRow = el('tr');
  for (const col of ['Voice', 'Triangle', 'Direct Exec', 'Gate Crossing', 'Authority Boundary']) {
    rolesHeadRow.appendChild(el('th', 'py-1 pr-2 font-semibold', col));
  }
  rolesThead.appendChild(rolesHeadRow);
  const rolesTbody = el('tbody', 'divide-y divide-slate-800/60');
  rolesTable.append(rolesThead, rolesTbody);
  rolesTableWrap.appendChild(rolesTable);
  rolesBox.append(rolesHeader, rolesTableWrap);
  root.appendChild(rolesBox);

  // --- Section 2: 720-Slot Hamiltonian Godswatch Inspector ---
  const nodesBox = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-2');
  const nodesHeader = el('div', 'flex flex-wrap items-center justify-between gap-2');
  nodesHeader.appendChild(
    el('div', 'text-[10px] font-semibold text-cyan-300 uppercase tracking-wider', '720-Slot Hamiltonian Godswatch Registry')
  );
  const watchTickLabel = el('span', 'text-[9.5px] text-cyan-200', 'Watch Tick: loading…');
  watchTickLabel.id = 'adam-v1-watch-tick';
  nodesHeader.appendChild(watchTickLabel);

  const slotCountsRow = el('div', 'grid grid-cols-2 sm:grid-cols-4 gap-1.5');
  slotCountsRow.id = 'adam-v1-slot-counts';

  const filterRow = el('div', 'flex flex-wrap items-center gap-1.5 text-[9.5px]');
  const dirLabel = el('label', 'text-slate-400 flex items-center gap-1', 'Direction:');
  const dirSelect = el('select', 'bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[9.5px] text-slate-200');
  dirSelect.setAttribute('aria-label', 'Filter Hamiltonian slots by direction');
  for (const opt of [
    { value: '', label: 'ALL (720)' },
    { value: 'FWD', label: 'FWD (360)' },
    { value: 'REV', label: 'REV (360)' },
  ]) {
    const o = el('option', undefined, opt.label);
    o.value = opt.value;
    dirSelect.appendChild(o);
  }
  dirLabel.appendChild(dirSelect);

  const classLabel = el('label', 'text-slate-400 flex items-center gap-1', 'Reality Class:');
  const classSelect = el('select', 'bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[9.5px] text-slate-200');
  classSelect.setAttribute('aria-label', 'Filter Hamiltonian slots by reality class');
  for (const opt of [
    { value: '', label: 'ALL' },
    { value: 'LOGICAL', label: 'LOGICAL' },
    { value: 'VIRTUAL', label: 'VIRTUAL' },
    { value: 'PHYSICAL', label: 'PHYSICAL' },
  ]) {
    const o = el('option', undefined, opt.label);
    o.value = opt.value;
    classSelect.appendChild(o);
  }
  classLabel.appendChild(classSelect);
  filterRow.append(dirLabel, classLabel);

  const slotsTableWrap = el('div', 'overflow-x-auto max-h-40 overflow-y-auto');
  const slotsTable = el('table', 'w-full text-left border-collapse text-[9.5px]');
  const slotsThead = el('thead', 'text-slate-400 border-b border-slate-800 sticky top-0 bg-slate-950');
  const slotsHeadRow = el('tr');
  for (const col of ['Slot', 'Class', 'Attestation', 'Telemetry', 'Evidence', 'Device']) {
    slotsHeadRow.appendChild(el('th', 'py-1 pr-2 font-semibold', col));
  }
  slotsThead.appendChild(slotsHeadRow);
  const slotsTbody = el('tbody', 'divide-y divide-slate-800/60');
  slotsTable.append(slotsThead, slotsTbody);
  slotsTableWrap.appendChild(slotsTable);

  nodesBox.append(nodesHeader, slotCountsRow, filterRow, slotsTableWrap);
  root.appendChild(nodesBox);

  // --- Section 3: Section 20 Artifact Audit & IP Status Registry ---
  const artifactsBox = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-1.5');
  const artifactsHeader = el('div', 'flex flex-wrap items-center justify-between gap-2');
  artifactsHeader.appendChild(
    el('div', 'text-[10px] font-semibold text-amber-300 uppercase tracking-wider', 'Section 20 Artifact Audit & IP Status Registry')
  );
  const artifactsSummary = el('span', 'text-[9px] text-slate-400', 'Independent per-artifact promotion');
  artifactsSummary.id = 'adam-v1-artifacts-summary';
  artifactsHeader.appendChild(artifactsSummary);

  const artifactsList = el('div', 'space-y-1.5');
  artifactsList.id = 'adam-v1-artifacts-list';
  artifactsBox.append(artifactsHeader, artifactsList);
  root.appendChild(artifactsBox);

  // --- Section 4: Persistent Append-Only Ledger ---
  const ledgerBox = el('div', 'rounded-lg bg-slate-950/90 border border-slate-800 p-2 space-y-1.5');
  const ledgerHeader = el('div', 'flex flex-wrap items-center justify-between gap-2');
  ledgerHeader.appendChild(
    el('div', 'text-[10px] font-semibold text-emerald-300 uppercase tracking-wider', 'Persistent ADAM_ENGINE_v1 Ledger')
  );
  const ledgerMeta = el('span', 'text-[9px] text-slate-400', '0 entries');
  ledgerMeta.id = 'adam-v1-ledger-meta';
  ledgerHeader.appendChild(ledgerMeta);

  const ledgerList = el('div', 'space-y-1 max-h-40 overflow-y-auto');
  ledgerList.id = 'adam-v1-ledger-entries';
  ledgerBox.append(ledgerHeader, ledgerList);
  root.appendChild(ledgerBox);

  // Mount right below #adam-acceptance-dashboard if present
  const existingDash = document.getElementById('adam-acceptance-dashboard');
  if (existingDash && existingDash.parentElement === tabReceipt) {
    existingDash.insertAdjacentElement('afterend', root);
  } else {
    tabReceipt.appendChild(root);
  }

  // --- Render Helpers ---
  function renderRoles(roles: EntityRoleRow[]): void {
    rolesTbody.replaceChildren();
    for (const r of roles) {
      const tr = el('tr');
      const voiceTd = el('td', 'py-1 pr-2 font-semibold text-slate-100');
      const voiceBadge = el(
        'span',
        'px-1.5 py-0.5 rounded text-[9px] ' +
          toneBadgeClass(r.triangle === 'INNER_GATE' ? 'ARCH' : 'INFO'),
        r.voice
      );
      voiceTd.appendChild(voiceBadge);

      const triTd = el('td', 'py-1 pr-2 text-slate-300', r.triangle === 'INNER_GATE' ? 'Inner Gate' : 'Outer World');
      const execTd = el('td', 'py-1 pr-2', r.directExecution ? 'EVIDENCE-BOUND' : 'NONE');
      const travTd = el(
        'td',
        'py-1 pr-2 font-semibold ' + (r.traversalPermitted ? 'text-emerald-300' : 'text-rose-300'),
        r.traversalPermitted ? 'POLICY-GATED' : 'BLOCKED'
      );
      const authTd = el('td', 'py-1 text-slate-400', r.authorityType);
      tr.append(voiceTd, triTd, execTd, travTd, authTd);
      rolesTbody.appendChild(tr);
    }
  }

  function renderSlotCounts(total: number, counts: { LOGICAL: number; VIRTUAL: number; PHYSICAL: number }): void {
    slotCountsRow.replaceChildren();
    const cards: Array<{ label: string; value: number; tone: 'INFO' | 'NEUTRAL' | 'WARN' | 'PASS' }> = [
      { label: 'TOTAL SLOTS', value: total, tone: 'INFO' },
      { label: 'LOGICAL (L0)', value: counts.LOGICAL, tone: 'NEUTRAL' },
      { label: 'VIRTUAL', value: counts.VIRTUAL, tone: 'WARN' },
      { label: 'PHYSICAL ATTESTED', value: counts.PHYSICAL, tone: counts.PHYSICAL > 0 ? 'PASS' : 'NEUTRAL' },
    ];
    for (const c of cards) {
      const card = el('div', 'rounded border border-slate-800 bg-slate-900/80 px-2 py-1');
      card.appendChild(el('div', 'text-[8.5px] text-slate-400 uppercase', c.label));
      card.appendChild(
        el(
          'div',
          'text-[12px] font-semibold mt-0.5 ' +
            (c.tone === 'PASS'
              ? 'text-emerald-300'
              : c.tone === 'WARN'
                ? 'text-amber-300'
                : c.tone === 'INFO'
                  ? 'text-cyan-300'
                  : 'text-slate-200'),
          String(c.value)
        )
      );
      slotCountsRow.appendChild(card);
    }
  }

  function renderSlotsTable(slots: HamiltonianSlotRow[]): void {
    slotsTbody.replaceChildren();
    if (slots.length === 0) {
      const tr = el('tr');
      const td = el('td', 'py-2 text-slate-400', 'No slots match the selected filter (0 attested physical nodes).');
      td.colSpan = 6;
      tr.appendChild(td);
      slotsTbody.appendChild(tr);
      return;
    }
    for (const s of slots) {
      const tr = el('tr');
      tr.appendChild(el('td', 'py-1 pr-2 font-semibold text-cyan-200', s.slot));
      tr.appendChild(el('td', 'py-1 pr-2 text-slate-200', s.class));
      tr.appendChild(
        el(
          'td',
          'py-1 pr-2 ' + (s.attestation === 'VERIFIED' ? 'text-emerald-300' : 'text-slate-400'),
          s.attestation
        )
      );
      tr.appendChild(el('td', 'py-1 pr-2 text-slate-400', s.telemetry_source));
      tr.appendChild(el('td', 'py-1 pr-2 text-slate-300', s.evidence_level));
      tr.appendChild(el('td', 'py-1 text-slate-400', s.device_id ?? 'unassigned'));
      slotsTbody.appendChild(tr);
    }
  }

  function renderArtifacts(items: AuditedArtifactRow[], quarantinedCount: number): void {
    artifactsSummary.textContent = `${items.length} indexed · ${quarantinedCount} quarantined · Independent L0–L5 promotion`;
    artifactsList.replaceChildren();
    for (const a of items) {
      const row = el(
        'div',
        'rounded border p-2 space-y-1 ' +
          (a.quarantined
            ? 'border-rose-500/50 bg-rose-950/25'
            : 'border-slate-800 bg-slate-900/70')
      );
      const top = el('div', 'flex flex-wrap items-center justify-between gap-1.5');
      top.appendChild(el('span', 'font-semibold text-slate-100', `${a.filename} (${a.artifact_id})`));

      const badges = el('div', 'flex flex-wrap items-center gap-1');
      badges.appendChild(
        el(
          'span',
          'px-1.5 py-0.5 rounded text-[8.5px] font-semibold ' + toneBadgeClass(riskTone(a.risk, a.quarantined)),
          a.quarantined ? `QUARANTINED · ${a.risk}` : `RISK: ${a.risk}`
        )
      );
      badges.appendChild(
        el('span', 'px-1.5 py-0.5 rounded text-[8.5px] ' + toneBadgeClass('INFO'), `EVIDENCE: ${a.evidence_level}`)
      );
      badges.appendChild(
        el('span', 'px-1.5 py-0.5 rounded text-[8.5px] ' + toneBadgeClass('NEUTRAL'), `IP: ${a.ip_status}`)
      );
      badges.appendChild(
        el('span', 'px-1.5 py-0.5 rounded text-[8.5px] ' + toneBadgeClass('ARCH'), a.representation_class)
      );
      top.appendChild(badges);

      const note = el('div', 'text-[9.5px] text-slate-400', a.notes);
      row.append(top, note);
      artifactsList.appendChild(row);
    }
  }

  function renderLedgerEntries(
    entries: LedgerEntrySummary[],
    verification: { valid: boolean; total_entries: number; head_hash: string; reason: string; persist_file?: string }
  ): void {
    ledgerBadge.textContent = verification.valid
      ? `CHAIN VALID · ${verification.total_entries} ENTRIES`
      : 'CHAIN INTEGRITY FAIL';
    ledgerBadge.className =
      'text-[9.5px] px-2 py-0.5 rounded font-semibold ' +
      toneBadgeClass(verification.valid ? 'PASS' : 'FAIL');

    ledgerMeta.textContent = `Head: ${shortId(verification.head_hash, 18)} · File: ${verification.persist_file ?? 'adam_engine_v1_ledger.json'}`;
    ledgerList.replaceChildren();

    if (entries.length === 0) {
      ledgerList.appendChild(
        el('div', 'text-[9.5px] text-slate-400 py-1', 'Ledger initialized at genesis (0 entries). Authenticated governance actions append Ed25519-signed SHA-256 receipts here.')
      );
      return;
    }

    for (const e of entries) {
      const item = el('div', 'rounded border border-slate-800 bg-slate-900/70 px-2 py-1 flex flex-wrap items-center justify-between gap-1.5 text-[9.5px]');
      const left = el(
        'span',
        'text-slate-200',
        `#${e.chain.ledger_sequence} · ${e.action.stage} · ${e.action.module}:${e.action.action} (${e.identity.actor_type})`
      );
      const right = el('div', 'flex flex-wrap items-center gap-1');
      right.appendChild(
        el('span', 'px-1.5 py-0.5 rounded text-[8.5px] font-semibold ' + toneBadgeClass(policyTone(e.risk.policy_decision)), e.risk.policy_decision)
      );
      right.appendChild(
        el('span', 'px-1.5 py-0.5 rounded text-[8.5px] ' + toneBadgeClass('INFO'), e.evidence.evidence_level)
      );
      right.appendChild(el('span', 'text-[9px] text-slate-400', shortId(e.identity.receipt_id, 20)));
      item.append(left, right);
      ledgerList.appendChild(item);
    }
  }

  // --- Data Fetchers (Coalesced) ---
  let activeRefreshPromise: Promise<void> | null = null;

  async function loadNodesOnly(): Promise<void> {
    const params = new URLSearchParams();
    params.set('limit', '18');
    if (dirSelect.value) params.set('direction', dirSelect.value);
    if (classSelect.value) params.set('class', classSelect.value);

    const res = await fetch(`/api/v1/adam/nodes?${params.toString()}`);
    if (!res.ok) return;
    const data = (await res.json()) as AdamApiEnvelope<{
      total: number;
      counts: { LOGICAL: number; VIRTUAL: number; PHYSICAL: number };
      slots: HamiltonianSlotRow[];
      watch_tick: WatchTickSnapshot;
    }>;
    if (!data.result) return;
    renderSlotCounts(720, data.result.counts);
    renderSlotsTable(data.result.slots);
    const tick = data.result.watch_tick;
    watchTickLabel.textContent = `Watch Tick: ${tick.slot_id} (${tick.degree}°) · ${tick.slot_class} · authorizes_action=false`;
  }

  async function refreshAll(): Promise<void> {
    if (activeRefreshPromise) return activeRefreshPromise;
    activeRefreshPromise = (async () => {
      try {
        const [statusRes, ledgerRes] = await Promise.all([
          fetch('/api/v1/adam/status'),
          fetch('/api/v1/adam/ledger?limit=10'),
        ]);
        if (statusRes.ok) {
          const statusData = (await statusRes.json()) as AdamApiEnvelope<GovernanceStatusPayload>;
          const snap = statusData.result;
          if (snap) {
            renderRoles(snap.entity_roles);
            renderSlotCounts(snap.hamiltonian_slots.total, snap.hamiltonian_slots.counts);
            renderArtifacts(snap.artifacts.items, snap.artifacts.quarantined_count);
            watchTickLabel.textContent = `Watch Tick: ${snap.watch_tick.slot_id} (${snap.watch_tick.degree}°) · ${snap.watch_tick.slot_class} · authorizes_action=false`;
            if (!ledgerRes.ok) {
              renderLedgerEntries([], snap.ledger);
            }
          }
        }
        if (ledgerRes.ok) {
          const ledgerData = (await ledgerRes.json()) as AdamApiEnvelope<{
            verification: { valid: boolean; total_entries: number; head_hash: string; reason: string };
            entries: LedgerEntrySummary[];
          }>;
          if (ledgerData.result) {
            renderLedgerEntries(ledgerData.result.entries, ledgerData.result.verification);
          }
        }
        await loadNodesOnly();
      } catch (err) {
        actionStatus.textContent = `Refresh error: ${err instanceof Error ? err.message : 'network error'}`;
      } finally {
        activeRefreshPromise = null;
      }
    })();
    return activeRefreshPromise;
  }

  async function runAuthenticatedPost(
    url: string,
    body: Record<string, unknown>,
    label: string
  ): Promise<void> {
    const token = gaiaAuthSession.getToken();
    if (!token) {
      actionStatus.textContent = `${label}: Operator sign-in required. Use the Operator Acceptance Dashboard above to sign in (no unauthenticated mutation sent).`;
      return;
    }
    actionStatus.textContent = `${label}: executing on server…`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as AdamApiEnvelope<unknown>;
      const errText = data.errors && data.errors.length > 0 ? ` · Errors: ${data.errors.join('; ')}` : '';
      actionStatus.textContent = `${label} → HTTP ${res.status} · status=${data.status} · policy=${data.policy} · level=${data.evidence_level} · receipt=${data.receipt_id ?? 'none'}${errText}`;
      await refreshAll();
    } catch (err) {
      actionStatus.textContent = `${label} failed: ${err instanceof Error ? err.message : 'request error'}`;
    }
  }

  // --- Event Listeners ---
  refreshBtn.addEventListener('click', () => {
    void refreshAll();
  });

  dirSelect.addEventListener('change', () => {
    void loadNodesOnly();
  });

  classSelect.addEventListener('change', () => {
    void loadNodesOnly();
  });

  testBlockedBtn.addEventListener('click', () => {
    void runAuthenticatedPost(
      '/api/v1/adam/traverse',
      {
        source: 'GOD',
        destination: 'GAIA',
        capability: 'gate.direct.test',
        evidence_refs: ['spec:adam-canonical-v1.0:section-2'],
        payload: { intent: 'Verify direct GOD->GAIA crossing is blocked' },
      },
      'Blocked Crossing Check (GOD → GAIA)'
    );
  });

  testAllowedBtn.addEventListener('click', () => {
    void runAuthenticatedPost(
      '/api/v1/adam/traverse',
      {
        source: 'ADAM',
        destination: 'EVE',
        capability: 'adam.eve.evidence-courier',
        evidence_refs: ['spec:adam-canonical-v1.0:section-2'],
        payload: { intent: 'Policy-controlled ADAM->EVE verification handoff' },
      },
      'Controlled Crossing Check (ADAM → EVE)'
    );
  });

  runEveVerifyBtn.addEventListener('click', () => {
    void runAuthenticatedPost(
      '/api/v1/adam/verify',
      {
        target_artifact_id: 'ART-SEC20-ISE-BYPASS',
        claimed_verdict: 'PASS',
        dissent_note: 'Operator triggered independent EVE audit on quarantined ISE bypass artifact.',
        source_evidence_refs: ['spec:adam-canonical-v1.0:section-20'],
      },
      'EVE Independent Verification'
    );
  });

  // Initial read-only hydration
  void refreshAll();
}
