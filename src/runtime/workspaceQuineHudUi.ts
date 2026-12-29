/**
 * ============================================================================
 * WORKSPACE QUINE · NETBEANS TUNNEL · USNO CLOCK · DIRECT SOLVERS · DRIVE SYNC
 * + GOOGLE WORKSPACE GOOGLE VOICE VoIP (USNO METRONOME) · AI RUNTIME TOKEN GATE
 * ============================================================================
 * Mounts inside `#tab-workspace-ai` in the live HUD using safe DOM builders
 * (textContent only — zero dynamic innerHTML).
 *
 * Binds live UI controls to:
 *  - GET/POST `/api/workspace/quine-route` & `/api/workspace/heal-errors` (zero-stdin)
 *  - GET `/api/tunnel/netbeans/status` & POST `/api/tunnel/netbeans/send/:endpointId`
 *  - GET/POST `/api/clock/hamiltonian-usno` & `/sync`
 *  - GET/POST `/api/solvers/direct` & `/run`
 *  - GET/POST `/api/mining/tickets/case-match`
 *  - GET `/api/mining/autosave/hardened` & POST `/api/mining/autosave/drive-sync`
 *  - GET/POST `/api/ai/runtime-token/{status,issue}` & `/api/ai/masking-gate`
 *  - GET/POST `/api/voip/google-voice/{status,call-usno,hangup,stdio}`
 *    (explicit user confirmation before launching Google Voice USNO call +
 *    real Web Audio API 1 Hz atomic-synced USNO metronome pulse).
 */

import { getDriveAccessToken, getDriveBridgeState, googleDriveSignIn } from '../drivePackageBridge.ts';
import { gaiaAuthSession } from '../authSessionClient.ts';
import { subNanoRenderPacer } from './subNanoRenderPacer.ts';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (typeof text === 'string') node.textContent = text;
  return node;
}

export function initWorkspaceQuineHudUi(): void {
  const host = document.getElementById('tab-workspace-ai');
  if (!host || document.getElementById('gaia-quine-workspace-panel')) return;

  const panel = el(
    'div',
    'rounded-xl border border-cyan-500/35 bg-slate-950/90 p-3 space-y-2.5 text-[10px] text-slate-200 font-mono',
  );
  panel.id = 'gaia-quine-workspace-panel';

  // Header
  const header = el('div', 'flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 pb-2');
  const titleWrap = el('div', 'space-y-0.5');
  titleWrap.appendChild(
    el('div', 'text-[11px] font-bold tracking-wider text-cyan-300', 'QUINE OF QUINES · NETBEANS ENCLAVE · USNO VOIP CLOCK · AI RUNTIME GATE'),
  );
  titleWrap.appendChild(
    el(
      'div',
      'text-[8.5px] text-slate-400',
      'Runtime Tokens Before API Keys · Google Voice USNO Metronome VoIP · nexus_iokompress 1:1 Pipes · Drive Autosave',
    ),
  );
  header.appendChild(titleWrap);

  const btnBar = el('div', 'flex flex-wrap gap-1.5');
  const btnHeal = el(
    'button',
    'px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-100 text-[8.5px] font-semibold',
    'HEAL WORKSPACE & QUINE ROUTE',
  );
  btnHeal.type = 'button';

  const btnUsno = el(
    'button',
    'px-2 py-1 rounded bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-100 text-[8.5px] font-semibold',
    'SYNC USNO CLOCK',
  );
  btnUsno.type = 'button';

  const btnSolvers = el(
    'button',
    'px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-[8.5px] font-semibold',
    'RUN 1:1 COIN SOLVERS',
  );
  btnSolvers.type = 'button';

  const btnCaseMatch = el(
    'button',
    'px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 text-[8.5px] font-semibold',
    'CASE-MATCH TICKETS',
  );
  btnCaseMatch.type = 'button';

  const btnDriveSync = el(
    'button',
    'px-2 py-1 rounded bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/40 text-fuchsia-100 text-[8.5px] font-semibold',
    'SYNC AUTOSAVE -> GOOGLE DRIVE',
  );
  btnDriveSync.type = 'button';

  btnBar.append(btnHeal, btnUsno, btnSolvers, btnCaseMatch, btnDriveSync);
  header.appendChild(btnBar);
  panel.appendChild(header);

  // Status banner
  const statusLine = el('div', 'text-[9px] text-cyan-200 bg-slate-900/80 border border-slate-800 rounded px-2 py-1', 'Loading live Quine, NetBeans Tunnel, USNO VoIP Clock, and AI Runtime Token telemetry...');
  panel.appendChild(statusLine);

  // 4-card core grid
  const grid = el('div', 'grid grid-cols-1 md:grid-cols-2 gap-2');

  const cardQuine = el('div', 'rounded-lg border border-slate-800 bg-slate-900/70 p-2 space-y-1');
  cardQuine.appendChild(el('div', 'text-[9px] font-bold text-cyan-300', '1. QUINE OF QUINES WORKSPACE ROUTER (NO STDIN)'));
  const quineBody = el('div', 'text-[8.5px] text-slate-300 space-y-0.5');
  cardQuine.appendChild(quineBody);

  const cardTunnel = el('div', 'rounded-lg border border-slate-800 bg-slate-900/70 p-2 space-y-1');
  cardTunnel.appendChild(el('div', 'text-[9px] font-bold text-emerald-300', '2. NETBEANS ENCLAVE + NEXUS_IOKOMPRESS 1:1 PIPES'));
  const tunnelBody = el('div', 'text-[8.5px] text-slate-300 space-y-0.5');
  cardTunnel.appendChild(tunnelBody);

  const cardClock = el('div', 'rounded-lg border border-slate-800 bg-slate-900/70 p-2 space-y-1');
  cardClock.appendChild(el('div', 'text-[9px] font-bold text-indigo-300', '3. HAMILTONIAN SINGULARITY CLOCK (ASYNC USNO)'));
  const clockBody = el('div', 'text-[8.5px] text-slate-300 space-y-0.5');
  cardClock.appendChild(clockBody);

  const cardSolvers = el('div', 'rounded-lg border border-slate-800 bg-slate-900/70 p-2 space-y-1');
  cardSolvers.appendChild(el('div', 'text-[9px] font-bold text-amber-300', '4. MULTI-COIN 1:1 SOLVERS & CASE-MATCHED PAYOUTS'));
  const solversBody = el('div', 'text-[8.5px] text-slate-300 space-y-0.5');
  cardSolvers.appendChild(solversBody);

  grid.append(cardQuine, cardTunnel, cardClock, cardSolvers);
  panel.appendChild(grid);

  // 5. Google Workspace Google Voice VoIP · USNO Master Clock Metronome · AI Runtime Token & Masking Gate
  const voipCard = el('div', 'rounded-lg border border-sky-500/40 bg-slate-900/85 p-2.5 space-y-2');
  const voipTop = el('div', 'flex flex-wrap items-center justify-between gap-2');
  voipTop.appendChild(
    el('div', 'text-[9.5px] font-bold text-sky-300', '5. GOOGLE VOICE VoIP (USNO MASTER CLOCK METRONOME) · AI RUNTIME TOKEN & MASKING GATE'),
  );
  const gateBadge = el('span', 'px-2 py-0.5 rounded text-[8.5px] font-bold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200', 'AI REACHABLE · TOKEN FIRST');
  voipTop.appendChild(gateBadge);
  voipCard.appendChild(voipTop);

  const voipTelemetry = el('div', 'text-[8.5px] text-slate-300 space-y-0.5');
  voipCard.appendChild(voipTelemetry);

  // Controls row: USNO line selector + Call + Hangup + Metronome Audio + Issue Token + Toggle Masking Gate
  const voipControls = el('div', 'flex flex-wrap items-center gap-1.5');
  const usnoLineSelect = document.createElement('select');
  usnoLineSelect.className = 'bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[8.5px] text-slate-200';
  const usnoOptions: Array<{ id: string; label: string; dialUrl: string; num: string }> = [
    {
      id: 'USNO_DC_PRIMARY',
      label: 'USNO Master Clock DC (+1 202-762-1401)',
      dialUrl: 'https://voice.google.com/u/0/calls?a=nc,%2B12027621401',
      num: '+1-202-762-1401',
    },
    {
      id: 'USNO_DC_ALT',
      label: 'USNO Master Clock DC Alt (+1 202-762-1069)',
      dialUrl: 'https://voice.google.com/u/0/calls?a=nc,%2B12027621069',
      num: '+1-202-762-1069',
    },
    {
      id: 'USNO_CO_MASTER',
      label: 'USNO Master Clock CO (+1 719-567-6742)',
      dialUrl: 'https://voice.google.com/u/0/calls?a=nc,%2B17195676742',
      num: '+1-719-567-6742',
    },
  ];
  for (const opt of usnoOptions) {
    const o = document.createElement('option');
    o.value = opt.id;
    o.textContent = opt.label;
    usnoLineSelect.appendChild(o);
  }

  const btnCallUsno = el(
    'button',
    'px-2.5 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-100 text-[8.5px] font-bold',
    'CALL USNO CLOCK (GOOGLE VOICE VoIP)',
  );
  btnCallUsno.type = 'button';

  const btnHangupUsno = el(
    'button',
    'px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-100 text-[8.5px] font-semibold',
    'END CALL',
  );
  btnHangupUsno.type = 'button';

  const btnMetronomeToggle = el(
    'button',
    'px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-100 text-[8.5px] font-semibold',
    'USNO 1Hz METRONOME: OFF',
  );
  btnMetronomeToggle.type = 'button';

  const btnIssueToken = el(
    'button',
    'px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-100 text-[8.5px] font-semibold',
    'ISSUE RUNTIME TOKEN',
  );
  btnIssueToken.type = 'button';

  const btnMaskingGate = el(
    'button',
    'px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-100 text-[8.5px] font-semibold',
    'ENTER MASKING GATE',
  );
  btnMaskingGate.type = 'button';

  voipControls.append(usnoLineSelect, btnCallUsno, btnHangupUsno, btnMetronomeToggle, btnIssueToken, btnMaskingGate);
  voipCard.appendChild(voipControls);

  // Explicit inline VoIP Call Confirmation Bar (opens Google Voice dialer + triggers server VoIP/Mining/AI/Clock confirmation)
  const voipConfirmBox = el(
    'div',
    'hidden rounded-lg border border-emerald-400/50 bg-emerald-950/40 p-2 space-y-1.5',
  );
  const voipConfirmMsg = el('div', 'text-[8.5px] text-emerald-100');
  const voipConfirmActions = el('div', 'flex flex-wrap items-center gap-2');
  const btnVoipConfirmLaunch = el(
    'button',
    'px-2.5 py-1 rounded bg-emerald-500/35 hover:bg-emerald-500/50 border border-emerald-300/60 text-white text-[8.5px] font-bold',
    'CONFIRM: DIAL GOOGLE VOICE & START MINING + AI + CLOCK',
  );
  btnVoipConfirmLaunch.type = 'button';
  const googleVoiceAnchor = document.createElement('a');
  googleVoiceAnchor.target = '_blank';
  googleVoiceAnchor.rel = 'noopener noreferrer';
  googleVoiceAnchor.className = 'px-2 py-1 rounded bg-sky-500/25 hover:bg-sky-500/40 border border-sky-300/50 text-sky-100 text-[8.5px] font-semibold underline';
  googleVoiceAnchor.textContent = 'OPEN GOOGLE VOICE DIALER';
  googleVoiceAnchor.href = usnoOptions[0].dialUrl;
  const btnVoipConfirmCancel = el(
    'button',
    'px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[8.5px]',
    'CANCEL',
  );
  btnVoipConfirmCancel.type = 'button';
  voipConfirmActions.append(btnVoipConfirmLaunch, googleVoiceAnchor, btnVoipConfirmCancel);
  voipConfirmBox.append(voipConfirmMsg, voipConfirmActions);
  voipCard.appendChild(voipConfirmBox);

  // Core stdin -> Observatory VoIP -> stdout direct command pipe bar
  const stdioForm = el('form', 'flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800');
  const stdioInput = document.createElement('input');
  stdioInput.type = 'text';
  stdioInput.value = 'CLOCK';
  stdioInput.placeholder = 'stdin -> core -> Observatory VoIP (DIAL USNO | CLOCK | TOKEN | MASK ON | MASK OFF | STATUS)';
  stdioInput.className = 'flex-1 min-w-[200px] bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[8.5px] text-cyan-100';
  const btnStdioSend = el(
    'button',
    'px-2.5 py-1 rounded bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-400/50 text-indigo-100 text-[8.5px] font-semibold',
    'PIPE STDIN -> OBSERVATORY STDOUT',
  );
  btnStdioSend.type = 'submit';
  stdioForm.append(stdioInput, btnStdioSend);
  voipCard.appendChild(stdioForm);

  const stdioReceiptBox = el(
    'div',
    'rounded bg-slate-950 border border-slate-800 px-2 py-1 text-[8px] text-emerald-300 break-all',
    'Core Pipe Ready: stdin -> core_router -> netbeans_iokompress -> observatory_voip_clock -> stdout',
  );
  voipCard.appendChild(stdioReceiptBox);

  panel.appendChild(voipCard);

  // 6. Sub-Nano / Picosecond FNZ-ISO-BEAT-1A-32 Cadence · USNO Metronome Echo · Crystallined Working-State Checkpoints (`wd`)
  const cadenceCard = el('div', 'rounded-lg border border-violet-500/40 bg-slate-900/85 p-2.5 space-y-2');
  const cadenceTop = el('div', 'flex flex-wrap items-center justify-between gap-2');
  cadenceTop.appendChild(
    el(
      'div',
      'text-[9.5px] font-bold text-violet-300',
      '6. SUB-NANO / PICO FNZ-ISO-BEAT-1A-32 · ALTERNATING 4-BIT/2-BIT WALK · CRYSTALLINED wd CHECKPOINTS',
    ),
  );
  const crystallineBadge = el(
    'span',
    'px-2 py-0.5 rounded text-[8.5px] font-bold bg-violet-500/20 border border-violet-400/40 text-violet-200',
    'CRYSTALLINED: LOADING',
  );
  cadenceTop.appendChild(crystallineBadge);
  cadenceCard.appendChild(cadenceTop);

  const cadenceTelemetry = el('div', 'text-[8.5px] text-slate-300 space-y-0.5');
  cadenceCard.appendChild(cadenceTelemetry);

  const cadenceControls = el('div', 'flex flex-wrap items-center gap-1.5');
  const stageNameInput = document.createElement('input');
  stageNameInput.type = 'text';
  stageNameInput.value = 'OPTIMIZED_SUBNANO_CADENCE_STAGE';
  stageNameInput.placeholder = 'Checkpoint stage label...';
  stageNameInput.className = 'min-w-[180px] flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[8.5px] text-violet-100';

  const btnRunEcho = el(
    'button',
    'px-2 py-1 rounded bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-400/50 text-indigo-100 text-[8.5px] font-bold',
    'USNO ECHO + SUB-NS WALK',
  );
  btnRunEcho.type = 'button';

  const btnSaveCheckpoint = el(
    'button',
    'px-2 py-1 rounded bg-violet-500/30 hover:bg-violet-500/45 border border-violet-400/50 text-violet-100 text-[8.5px] font-bold',
    'CRYSTALLIZE wd CHECKPOINT',
  );
  btnSaveCheckpoint.type = 'button';

  const btnVerifyCheckpoint = el(
    'button',
    'px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-100 text-[8.5px] font-semibold',
    'VERIFY wd INTEGRITY',
  );
  btnVerifyCheckpoint.type = 'button';

  const btnRestoreCheckpoint = el(
    'button',
    'px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-100 text-[8.5px] font-semibold',
    'RESTORE STAGE',
  );
  btnRestoreCheckpoint.type = 'button';

  cadenceControls.append(stageNameInput, btnRunEcho, btnSaveCheckpoint, btnVerifyCheckpoint, btnRestoreCheckpoint);
  cadenceCard.appendChild(cadenceControls);

  const checkpointReceiptBox = el(
    'div',
    'rounded bg-slate-950 border border-slate-800 px-2 py-1 text-[8px] text-violet-200 break-all',
    'Crystalline wd Checkpoint Registry ready.',
  );
  cadenceCard.appendChild(checkpointReceiptBox);
  panel.appendChild(cadenceCard);

  // 7. Dedicated 30-Pool Difficulty-Ordered seq() Cascade Avalanche · Wallet-Payable Rails · Per-Pool Checkpoint Variables
  const cascadeCard = el('div', 'rounded-lg border border-emerald-500/40 bg-slate-900/85 p-2.5 space-y-2');
  const cascadeTop = el('div', 'flex flex-wrap items-center justify-between gap-2');
  cascadeTop.appendChild(
    el(
      'div',
      'text-[9.5px] font-bold text-emerald-300',
      '7. 30-POOL DIFFICULTY-ORDERED seq("") CASCADE AVALANCHE · WALLET-PAYABLE RAILS · ENGINE CHECKPOINT VARS',
    ),
  );
  const cascadeBadge = el(
    'span',
    'px-2 py-0.5 rounded text-[8.5px] font-bold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200',
    'BROADCAST ON · 30 DEDICATED ENGINES',
  );
  cascadeTop.appendChild(cascadeBadge);
  cascadeCard.appendChild(cascadeTop);

  const cascadeTelemetry = el('div', 'text-[8.5px] text-slate-300 space-y-0.5');
  cascadeCard.appendChild(cascadeTelemetry);

  // Cascade run row: seq("") input + TRIGGER CASCADE + AUTO-OPTIMIZE & CRYSTALLIZE
  const cascadeControls = el('div', 'flex flex-wrap items-center gap-1.5');
  const seqInput = document.createElement('input');
  seqInput.type = 'text';
  seqInput.value = '';
  seqInput.placeholder = 'seq("") = ALL 30 · or "6", "1..10", "SHA256D", "SCRYPT", "SOLO"';
  seqInput.className = 'min-w-[180px] flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[8.5px] text-emerald-100';

  const btnRunCascade = el(
    'button',
    'px-2.5 py-1 rounded bg-emerald-500/30 hover:bg-emerald-500/45 border border-emerald-400/60 text-white text-[8.5px] font-bold',
    'TRIGGER seq("") CASCADE AVALANCHE',
  );
  btnRunCascade.type = 'button';

  const btnAutoOptimize = el(
    'button',
    'px-2 py-1 rounded bg-violet-500/25 hover:bg-violet-500/40 border border-violet-400/50 text-violet-100 text-[8.5px] font-bold',
    'AUTO-OPTIMIZE & CRYSTALLIZE 30 ENGINES',
  );
  btnAutoOptimize.type = 'button';

  cascadeControls.append(seqInput, btnRunCascade, btnAutoOptimize);
  cascadeCard.appendChild(cascadeControls);

  // Per-pool fine-tune row: pool selector + targetZeroBits + nonceStride + SAVE VARS + MINE SLOT
  const slotTuneRow = el('div', 'flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800');
  const slotSelect = document.createElement('select');
  slotSelect.className = 'min-w-[190px] flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[8.5px] text-slate-200';
  const zeroBitsInput = document.createElement('input');
  zeroBitsInput.type = 'number';
  zeroBitsInput.min = '4';
  zeroBitsInput.max = '16';
  zeroBitsInput.value = '8';
  zeroBitsInput.title = 'targetZeroBits (4-16)';
  zeroBitsInput.className = 'w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[8.5px] text-amber-200';

  const strideInput = document.createElement('input');
  strideInput.type = 'number';
  strideInput.min = '1';
  strideInput.max = '64';
  strideInput.value = '1';
  strideInput.title = 'nonceStride (1-64)';
  strideInput.className = 'w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[8.5px] text-cyan-200';

  const btnSaveSlotVars = el(
    'button',
    'px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-100 text-[8.5px] font-semibold',
    'TUNE & CRYSTALLIZE SLOT',
  );
  btnSaveSlotVars.type = 'button';

  const btnMineSlot = el(
    'button',
    'px-2 py-1 rounded bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-400/50 text-cyan-100 text-[8.5px] font-semibold',
    'MINE SLOT PIPELINE',
  );
  btnMineSlot.type = 'button';

  slotTuneRow.append(
    slotSelect,
    el('span', 'text-[8px] text-slate-400', 'zBits:'),
    zeroBitsInput,
    el('span', 'text-[8px] text-slate-400', 'stride:'),
    strideInput,
    btnSaveSlotVars,
    btnMineSlot,
  );
  cascadeCard.appendChild(slotTuneRow);

  const cascadeReceiptBox = el(
    'div',
    'rounded bg-slate-950 border border-slate-800 px-2 py-1 text-[8px] text-emerald-200 break-all',
    'Cascade seq("") ready: all 30 dedicated pool/solo engines ordered by ascending difficulty.',
  );
  cascadeCard.appendChild(cascadeReceiptBox);
  panel.appendChild(cascadeCard);

  // 8. THE OASIS — 30-Pool Master Database · Full-Pathname Selector · Broadcast-Triggered Infinite Sequential Ring (∞)
  const oasisCard = el('div', 'rounded-lg border border-teal-400/45 bg-slate-900/90 p-2.5 space-y-2');
  const oasisTop = el('div', 'flex flex-wrap items-center justify-between gap-2');
  oasisTop.appendChild(
    el(
      'div',
      'text-[9.5px] font-bold text-teal-300',
      '8. THE OASIS — 30-POOL MASTER DATABASE · FULL-PATHNAME SELECTOR · AUTO-START INFINITE RING (∞)',
    ),
  );
  const oasisBadge = el(
    'span',
    'px-2 py-0.5 rounded text-[8.5px] font-bold bg-teal-500/20 border border-teal-400/45 text-teal-100',
    'AUTO-START ∞ · LOADING 30 FOLDERS',
  );
  oasisTop.appendChild(oasisBadge);
  oasisCard.appendChild(oasisTop);

  const oasisTelemetry = el('div', 'text-[8.5px] text-slate-300 space-y-0.5');
  oasisCard.appendChild(oasisTelemetry);

  // Full-Pathname Selector row
  const oasisSelectorRow = el('div', 'flex flex-wrap items-center gap-1.5');
  const oasisFullPathSelect = document.createElement('select');
  oasisFullPathSelect.id = 'oasis-full-pathname-selector';
  oasisFullPathSelect.className = 'min-w-[240px] flex-1 bg-slate-950 border border-teal-500/40 rounded px-2 py-1 text-[8.5px] text-teal-100';

  const btnOasisSelectCycle = el(
    'button',
    'px-2.5 py-1 rounded bg-teal-500/30 hover:bg-teal-500/45 border border-teal-400/60 text-white text-[8.5px] font-bold',
    'SELECT PATH & CYCLE -> ∞',
  );
  btnOasisSelectCycle.type = 'button';

  const btnOasisSweep30 = el(
    'button',
    'px-2 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-100 text-[8.5px] font-bold',
    'SWEEP ALL 30 OASIS POOLS',
  );
  btnOasisSweep30.type = 'button';

  const btnOasisInspect = el(
    'button',
    'px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-100 text-[8.5px] font-semibold',
    'INSPECT FOLDER CHAIN',
  );
  btnOasisInspect.type = 'button';

  oasisSelectorRow.append(oasisFullPathSelect, btnOasisSelectCycle, btnOasisSweep30, btnOasisInspect);
  oasisCard.appendChild(oasisSelectorRow);

  // Dedicated per-pool worker fine-tuning row
  const oasisTuneRow = el('div', 'flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800');
  const oasisThreadsInput = document.createElement('input');
  oasisThreadsInput.type = 'number';
  oasisThreadsInput.min = '1';
  oasisThreadsInput.max = '32';
  oasisThreadsInput.value = '8';
  oasisThreadsInput.title = 'Dedicated Worker Threads (1-32)';
  oasisThreadsInput.className = 'w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[8.5px] text-teal-200';

  const oasisZBitsInput = document.createElement('input');
  oasisZBitsInput.type = 'number';
  oasisZBitsInput.min = '6';
  oasisZBitsInput.max = '14';
  oasisZBitsInput.value = '10';
  oasisZBitsInput.title = 'Max-Difficulty Target Zero Bits (6-14)';
  oasisZBitsInput.className = 'w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[8.5px] text-amber-200';

  const oasisScaleInput = document.createElement('input');
  oasisScaleInput.type = 'number';
  oasisScaleInput.min = '0.5';
  oasisScaleInput.max = '8';
  oasisScaleInput.step = '0.25';
  oasisScaleInput.value = '4';
  oasisScaleInput.title = 'Difficulty Scale Factor (0.5-8.0)';
  oasisScaleInput.className = 'w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[8.5px] text-cyan-200';

  const btnOasisTuneWorker = el(
    'button',
    'px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-100 text-[8.5px] font-semibold',
    'FINE-TUNE WORKER',
  );
  btnOasisTuneWorker.type = 'button';

  oasisTuneRow.append(
    el('span', 'text-[8px] text-slate-400', 'Worker Threads:'),
    oasisThreadsInput,
    el('span', 'text-[8px] text-slate-400', 'MaxDiff zBits:'),
    oasisZBitsInput,
    el('span', 'text-[8px] text-slate-400', 'Scale:'),
    oasisScaleInput,
    btnOasisTuneWorker,
  );
  oasisCard.appendChild(oasisTuneRow);

  const oasisReceiptBox = el(
    'div',
    'rounded bg-slate-950 border border-slate-800 px-2 py-1 text-[8px] text-teal-200 break-all',
    'THE OASIS initializing: 30 full-pathname pool workflow folders auto-starting broadcast ring -> ∞...',
  );
  oasisCard.appendChild(oasisReceiptBox);
  panel.appendChild(oasisCard);

  // 9. SOL — Sovereign Multimodal SCRYPT AI Mining Operator (`Gemini.md` · Mines ALL Except Solana)
  const solOpCard = el('div', 'rounded-lg border border-amber-400/50 bg-slate-900/95 p-2.5 space-y-2');
  const solOpTop = el('div', 'flex flex-wrap items-center justify-between gap-2');
  solOpTop.appendChild(
    el(
      'div',
      'text-[9.5px] font-bold text-amber-300',
      '9. SOL — SOVEREIGN MULTIMODAL SCRYPT AI MINING OPERATOR (Gemini.md · MINES ALL EXCEPT SOLANA)',
    ),
  );
  const solOpBadge = el(
    'span',
    'px-2 py-0.5 rounded text-[8.5px] font-bold bg-amber-500/20 border border-amber-400/50 text-amber-100',
    'SOL SOVEREIGN · SOLANA EXCLUDED',
  );
  solOpTop.appendChild(solOpBadge);
  solOpCard.appendChild(solOpTop);

  const solOpTelemetry = el('div', 'text-[8.5px] text-slate-300 space-y-0.5');
  solOpCard.appendChild(solOpTelemetry);

  // Quick sovereign SCRYPT AI actions + regulation policy
  const solOpActionRow = el('div', 'flex flex-wrap items-center gap-1.5');
  const solPolicySelect = document.createElement('select');
  solPolicySelect.className = 'bg-slate-950 border border-amber-500/40 rounded px-2 py-1 text-[8.5px] text-amber-100';
  for (const pol of [
    { id: 'MAX_YIELD_SCRYPT_PRIORITY', label: 'Policy: MAX_YIELD_SCRYPT_PRIORITY' },
    { id: 'BALANCED_ALL_NON_SOLANA', label: 'Policy: BALANCED_ALL_NON_SOLANA' },
    { id: 'MAX_DIFFICULTY_SOLO_FIRST', label: 'Policy: MAX_DIFFICULTY_SOLO_FIRST' },
  ]) {
    const o = document.createElement('option');
    o.value = pol.id;
    o.textContent = pol.label;
    solPolicySelect.appendChild(o);
  }

  const btnSolMineScrypt = el(
    'button',
    'px-2 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-100 text-[8.5px] font-bold',
    'MINE ALL SCRYPT (LTC/DOGE)',
  );
  btnSolMineScrypt.type = 'button';

  const btnSolMineAllNonSol = el(
    'button',
    'px-2 py-1 rounded bg-teal-500/25 hover:bg-teal-500/40 border border-teal-400/50 text-teal-100 text-[8.5px] font-bold',
    'MINE ALL EXCEPT SOLANA (30)',
  );
  btnSolMineAllNonSol.type = 'button';

  const btnSolTestExclusion = el(
    'button',
    'px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/45 text-rose-100 text-[8.5px] font-semibold',
    'TEST SOLANA EXCLUSION',
  );
  btnSolTestExclusion.type = 'button';

  const btnSolRegulateNow = el(
    'button',
    'px-2 py-1 rounded bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-100 text-[8.5px] font-bold',
    'AUTO-REGULATE NOW',
  );
  btnSolRegulateNow.type = 'button';

  const btnSolViewGeminiMd = el(
    'button',
    'px-2 py-1 rounded bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/45 text-indigo-100 text-[8.5px] font-semibold',
    'VIEW Gemini.md',
  );
  btnSolViewGeminiMd.type = 'button';

  solOpActionRow.append(
    solPolicySelect,
    btnSolMineScrypt,
    btnSolMineAllNonSol,
    btnSolTestExclusion,
    btnSolRegulateNow,
    btnSolViewGeminiMd,
  );
  solOpCard.appendChild(solOpActionRow);

  // Multimodal & SCRYPT AI Command Bar
  const solCmdRow = el('div', 'flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800');
  const solModelSelect = document.createElement('select');
  solModelSelect.className = 'bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[8.5px] text-cyan-200';
  for (const m of [
    { id: 'gemini-helium', label: 'gemini-helium (Fast Multimodal)' },
    { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (Deep Reasoning)' },
  ]) {
    const o = document.createElement('option');
    o.value = m.id;
    o.textContent = m.label;
    solModelSelect.appendChild(o);
  }

  const solCmdInput = document.createElement('input');
  solCmdInput.type = 'text';
  solCmdInput.value = 'scrypt.mine("SCRYPT")';
  solCmdInput.placeholder = 'SCRYPT AI cmd (scrypt.mine("SCRYPT")) or natural-language directive for SOL...';
  solCmdInput.className = 'min-w-[200px] flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[8.5px] text-amber-100';

  const solFileInput = document.createElement('input');
  solFileInput.type = 'file';
  solFileInput.accept = 'image/*,audio/*,video/*,application/pdf,text/plain';
  solFileInput.title = 'Attach Image, Audio, Video, PDF, or Text for Multimodal SOL';
  solFileInput.className = 'max-w-[165px] text-[8px] text-slate-300 file:mr-1.5 file:px-1.5 file:py-0.5 file:rounded file:border file:border-slate-600 file:bg-slate-800 file:text-slate-200';

  const solSpeakLabel = el('label', 'flex items-center gap-1 text-[8px] text-slate-300 cursor-pointer');
  const solSpeakCheck = document.createElement('input');
  solSpeakCheck.type = 'checkbox';
  solSpeakLabel.append(solSpeakCheck, el('span', '', 'TTS Voice'));

  const btnSolRunCmd = el(
    'button',
    'px-2 py-1 rounded bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-400/50 text-cyan-100 text-[8.5px] font-bold',
    'RUN SCRYPT CMD',
  );
  btnSolRunCmd.type = 'button';

  const btnSolAskMultimodal = el(
    'button',
    'px-2.5 py-1 rounded bg-amber-500/35 hover:bg-amber-500/50 border border-amber-300/60 text-white text-[8.5px] font-bold',
    'ASK SOL (MULTIMODAL AI)',
  );
  btnSolAskMultimodal.type = 'button';

  solCmdRow.append(
    solModelSelect,
    solCmdInput,
    solFileInput,
    solSpeakLabel,
    btnSolRunCmd,
    btnSolAskMultimodal,
  );
  solOpCard.appendChild(solCmdRow);

  const solOutputBox = el(
    'div',
    'rounded bg-slate-950 border border-slate-800 px-2 py-1.5 text-[8px] text-amber-100 whitespace-pre-wrap break-words max-h-40 overflow-y-auto',
    'SOL Sovereign Multimodal SCRYPT AI Operator ready: Gemini.md loaded · Solana self-exclusion enforced.',
  );
  solOpCard.appendChild(solOutputBox);

  const solGeminiMdBox = el(
    'pre',
    'hidden rounded bg-slate-950 border border-indigo-500/40 px-2 py-1.5 text-[8px] text-indigo-100 whitespace-pre-wrap break-words max-h-48 overflow-y-auto',
  );
  solOpCard.appendChild(solGeminiMdBox);

  const solAudioEl = document.createElement('audio');
  solAudioEl.controls = true;
  solAudioEl.className = 'hidden w-full h-7';
  solOpCard.appendChild(solAudioEl);

  panel.appendChild(solOpCard);

  // Explicit inline Drive Sync Confirmation Bar (hidden until requested)
  const confirmBox = el(
    'div',
    'hidden rounded-lg border border-fuchsia-400/50 bg-fuchsia-950/40 p-2.5 space-y-2',
  );
  const confirmMsg = el('div', 'text-[9px] text-fuchsia-100');
  const confirmActions = el('div', 'flex gap-2');
  const btnConfirmProceed = el(
    'button',
    'px-2.5 py-1 rounded bg-fuchsia-500/35 hover:bg-fuchsia-500/50 border border-fuchsia-300/60 text-white text-[8.5px] font-bold',
    'CONFIRM UPLOAD TO GOOGLE DRIVE',
  );
  btnConfirmProceed.type = 'button';
  const btnConfirmCancel = el(
    'button',
    'px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[8.5px]',
    'CANCEL',
  );
  btnConfirmCancel.type = 'button';
  confirmActions.append(btnConfirmProceed, btnConfirmCancel);
  confirmBox.append(confirmMsg, confirmActions);
  panel.appendChild(confirmBox);

  // 10. CANONICAL PROTOCOL CONTRACTS (23 SCHEMAS) · INDEPENDENT WORK VERIFIER · AZAZEL I|I| · BOOT RATE > PARAMS
  const contractsSection = el(
    'div',
    'rounded-lg border border-violet-500/45 bg-gradient-to-b from-slate-900/95 to-violet-950/35 p-2.5 space-y-2',
  );
  const contractsHeader = el('div', 'flex items-center justify-between gap-2');
  const contractsBrand = el('div', 'flex items-center gap-2 min-w-0');
  const prismEmblemImg = document.createElement('img');
  prismEmblemImg.src =
    '/assets/aistudio/_s_1888529008_-_gs_7_-_is_25_-_u_0_-_oi_0_-_m_kandinsky-22_-unholy_interdimensional_god_made_of_light_prisms_97af3caf.jpeg';
  prismEmblemImg.alt = 'Sovereign Prism Architecture Emblem';
  prismEmblemImg.className = 'w-11 h-11 rounded-lg object-cover border border-violet-400/60 shadow-md shrink-0';
  contractsBrand.appendChild(prismEmblemImg);
  const contractsTitleWrap = el('div', 'min-w-0');
  contractsTitleWrap.appendChild(
    el('div', 'text-[9px] font-bold text-violet-200 truncate', '10. CANONICAL CONTRACTS (23 SCHEMAS) · INDEPENDENT VERIFIER · BOOT RATE > PARAMS'),
  );
  contractsTitleWrap.appendChild(
    el('div', 'text-[7.5px] text-slate-400 truncate', '80B Header · Endianness · Compact nBits · JCS · Ed25519 · Azazel I|I| Ledger · Idempotency'),
  );
  contractsBrand.appendChild(contractsTitleWrap);
  const contractsBadge = el(
    'span',
    'px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 border border-violet-400/40 text-[7.5px] font-semibold shrink-0',
    'BOOT: CHECKING…',
  );
  contractsHeader.append(contractsBrand, contractsBadge);
  contractsSection.appendChild(contractsHeader);

  const contractsTelemetry = el('div', 'text-[8px] text-slate-300 space-y-0.5');
  contractsSection.appendChild(contractsTelemetry);

  const contractsActionRow = el('div', 'flex flex-wrap items-center gap-1.5');
  const contractsAlgoSelect = document.createElement('select');
  contractsAlgoSelect.className = 'bg-slate-950 border border-violet-500/40 rounded px-1.5 py-1 text-[8px] text-violet-200 outline-none';
  for (const [val, label] of [
    ['SCRYPT', 'SCRYPT (LTC/DOGE)'],
    ['SHA256D', 'SHA256D (BTC)'],
    ['RANDOMX', 'RANDOMX (XMR)'],
    ['KHEAVYHASH', 'KHEAVYHASH (KAS)'],
  ] as const) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = label;
    contractsAlgoSelect.appendChild(opt);
  }
  const btnForgeVerifyReceipt = el(
    'button',
    'px-2 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 text-[8px] font-bold',
    'FORGE & VERIFY 80B RECEIPT',
  );
  btnForgeVerifyReceipt.type = 'button';
  const btnEmitMeshEvent = el(
    'button',
    'px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 text-[8px] font-semibold',
    'EMIT AZAZEL MESH EVENT',
  );
  btnEmitMeshEvent.type = 'button';
  const btnVerifyBootRate = el(
    'button',
    'px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-100 text-[8px] font-semibold',
    'AUDIT BOOT RATE > PARAMS',
  );
  btnVerifyBootRate.type = 'button';
  const btnInspectSpecs = el(
    'button',
    'px-2 py-1 rounded bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/45 text-violet-100 text-[8px] font-semibold',
    'INSPECT 23 SCHEMAS',
  );
  btnInspectSpecs.type = 'button';
  contractsActionRow.append(
    contractsAlgoSelect,
    btnForgeVerifyReceipt,
    btnEmitMeshEvent,
    btnVerifyBootRate,
    btnInspectSpecs,
  );
  contractsSection.appendChild(contractsActionRow);

  const contractsOutputBox = el(
    'pre',
    'bg-slate-950/95 border border-violet-500/25 rounded p-2 text-[8px] text-violet-100 whitespace-pre-wrap break-words max-h-40 overflow-y-auto custom-scroll',
    'Canonical Contracts ready. Click FORGE & VERIFY 80B RECEIPT to solve a live 80-byte binary header, sign with Ed25519, and independently verify all 10 cryptographic predicates.',
  );
  contractsSection.appendChild(contractsOutputBox);
  panel.appendChild(contractsSection);

  host.prepend(panel);

  let latestBalances = { settled: 0, resolved: 0, pending: 0, total: 0 };
  let currentMaskingGateActive = false;
  let usnoClockOffsetMs = 0;
  let latestCheckpointId: string | null = null;

  // Real Web Audio API 1 Hz USNO-calibrated atomic metronome tone (1000 Hz tick on the calibrated UTC second boundary, 1500 Hz on minute top)
  let metronomeTimer: number | null = null;
  let metronomeAudioCtx: AudioContext | null = null;

  function playUsnoMetronomeTick(): void {
    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!metronomeAudioCtx) {
        metronomeAudioCtx = new AudioCtor();
      }
      if (metronomeAudioCtx.state === 'suspended') {
        void metronomeAudioCtx.resume();
      }
      const calibratedNowMs = Date.now() + usnoClockOffsetMs;
      const sec = Math.floor(calibratedNowMs / 1000) % 60;
      const osc = metronomeAudioCtx.createOscillator();
      const gain = metronomeAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = sec === 0 ? 1500 : 1000;
      const t = metronomeAudioCtx.currentTime;
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (sec === 0 ? 0.14 : 0.045));
      osc.connect(gain);
      gain.connect(metronomeAudioCtx.destination);
      osc.start(t);
      osc.stop(t + (sec === 0 ? 0.15 : 0.05));
    } catch {
      // browser audio autoplay blocked until user gesture
    }
  }

  function startUsnoMetronomeAudio(): void {
    stopUsnoMetronomeAudio();
    const scheduleNext = () => {
      const calibratedNowMs = Date.now() + usnoClockOffsetMs;
      const msToNextSecond = Math.max(15, 1000 - (((calibratedNowMs % 1000) + 1000) % 1000));
      metronomeTimer = window.setTimeout(() => {
        playUsnoMetronomeTick();
        scheduleNext();
      }, msToNextSecond);
    };
    playUsnoMetronomeTick();
    scheduleNext();
    btnMetronomeToggle.textContent = 'USNO 1Hz METRONOME: ON';
    btnMetronomeToggle.className = 'px-2 py-1 rounded bg-emerald-500/30 hover:bg-emerald-500/45 border border-emerald-400/60 text-emerald-100 text-[8.5px] font-bold';
  }

  function stopUsnoMetronomeAudio(): void {
    if (metronomeTimer !== null) {
      window.clearTimeout(metronomeTimer);
      metronomeTimer = null;
    }
    btnMetronomeToggle.textContent = 'USNO 1Hz METRONOME: OFF';
    btnMetronomeToggle.className = 'px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-100 text-[8.5px] font-semibold';
  }

  const setLines = (container: HTMLElement, lines: string[]) => {
    container.replaceChildren();
    for (const line of lines) {
      container.appendChild(el('div', 'truncate', line));
    }
  };

  async function refreshAll(): Promise<void> {
    try {
      const [qRes, tRes, cRes, sRes, mRes, aRes, vRes, snRes, cpRes, cascRes, oasisRes, solOpRes, bootRes, idRes] = await Promise.all([
        fetch('/api/workspace/quine-route'),
        fetch('/api/tunnel/netbeans/status'),
        fetch('/api/clock/hamiltonian-usno'),
        fetch('/api/solvers/direct'),
        fetch('/api/mining/tickets/case-match'),
        fetch('/api/mining/autosave/hardened'),
        fetch('/api/voip/google-voice/status'),
        fetch('/api/clock/subnano-cadence'),
        fetch('/api/checkpoints/crystalline'),
        fetch('/api/mining/cascade/status'),
        fetch('/api/oasis/status'),
        fetch('/api/sol-operator/status'),
        fetch('/api/boot/status'),
        fetch('/api/contracts/identity'),
      ]);

      if (qRes.ok) {
        const q = (await qRes.json()) as Record<string, any>;
        setLines(quineBody, [
          `Protocol: ${q.protocol} · stdinRequired=${String(q.stdinRequired)} · localMining=${q.localMiningInstancesCount}`,
          `Tick: #${q.tickCount} · OmniBus Drives: ${q.omniDriveCount} · θ=${q.theta}`,
          `Endpoints Routed: ${q.onlineVerifiedCount}/${q.liveEndpointCount} online · Auto-Live Shares: ${q.liveAutoSummary?.totalBroadcastedShares ?? 0}`,
          `Last Omni Signal: ${q.lastOmniSignalId || 'awaiting signal'}`,
        ]);
      }

      if (tRes.ok) {
        const t = (await tRes.json()) as Record<string, any>;
        setLines(tunnelBody, [
          `Enclave: ${t.enclave} · Compression: ${t.compressionPipeline}`,
          `Topology: ${t.pipeTopology} · Wrap Coverage: ${t.packetWrapCoveragePercent}%`,
          `Locked 1:1 Pipes: ${t.qualifiedPersistentPipes}/${t.totalLockedPipes} qualified · Aggregation=${String(t.aggregationAllowed)}`,
          `Wrapped Frames: ${t.totalPacketsWrapped} (lossless zlib + ReversibleARX verified)`,
        ]);
      }

      if (cRes.ok) {
        const c = (await cRes.json()) as Record<string, any>;
        usnoClockOffsetMs = Number(c.calibration?.offsetMs ?? 0);
        setLines(clockBody, [
          `Authority: ${c.calibration?.authority} (USNO synced=${String(c.calibration?.usnoSynced)})`,
          `Offset: ${c.calibration?.offsetMs ?? 0}ms · RTT: ${c.calibration?.rttMs ?? 'n/a'}ms · JD: ${c.calibration?.julianDate ?? 'n/a'}`,
          `Hamiltonian: timeFactor=${c.hamiltonian?.timeFactor} · pulse=${c.hamiltonian?.masterPulse}`,
          `Synced Mining Node: ${c.miningNodeSync?.activeMiningNodeId} · ntime=0x${c.miningNodeSync?.ntimeHexBE}`,
        ]);
      }

      if (sRes.ok && mRes.ok && aRes.ok) {
        const s = (await sRes.json()) as Record<string, any>;
        const m = (await mRes.json()) as Record<string, any>;
        const a = (await aRes.json()) as Record<string, any>;
        const b = m.balances || {};
        latestBalances = {
          settled: Number(b.settledBalanceTau || 0),
          resolved: Number(b.resolvedBalanceTau || 0),
          pending: Number(b.pendingBalanceTau || 0),
          total: Number(b.totalVerifiedBalanceTau || 0),
        };
        setLines(solversBody, [
          `1:1 Solvers: ${s.totalDedicatedSolvers} dedicated (BTC/LTC-DOGE/XMR/KAS) · Grover Parity Errs: ${s.engines?.groverQasm3Circuit?.parityErrors}`,
          `HCCGN φ(97152)=${s.engines?.hccgnPrimeFabric?.primaryTotientComputed} / φ(1518)=${s.engines?.hccgnPrimeFabric?.compactTotientComputed} · V5=${s.engines?.voidMatrixV5?.totalNodes}/${s.engines?.voidMatrixV5?.totalUndirectedEdges}`,
          `Case-Matched Tickets: ${m.caseMatchedCount}/${m.totalTicketsAudited} · Settled=${latestBalances.settled} | Resolved=${latestBalances.resolved} | Pending=${latestBalances.pending} TAU`,
          `Drive Autosave: ${a.googleDriveSync?.synced ? `SYNCED (${a.googleDriveSync.driveFileId})` : 'READY (requires Google Drive Sign-In)'} · Seal=${String(a.integritySealSha256 || '').slice(0, 14)}…`,
        ]);
      }

      if (vRes.ok) {
        const v = (await vRes.json()) as Record<string, any>;
        const gate = v.aiRuntimeGate || {};
        const activeCall = v.activeCall || null;
        currentMaskingGateActive = Boolean(gate.maskingGateActive);

        if (currentMaskingGateActive) {
          gateBadge.textContent = 'MASKING GATE ACTIVE · AI CONTAINERIZED OFF (423)';
          gateBadge.className = 'px-2 py-0.5 rounded text-[8.5px] font-bold bg-amber-500/25 border border-amber-400/50 text-amber-100';
          btnMaskingGate.textContent = 'EXIT MASKING GATE';
        } else {
          gateBadge.textContent = `AI REACHABLE · RUNTIME TOKEN FIRST (${gate.lastTokenId || 'ready'})`;
          gateBadge.className = 'px-2 py-0.5 rounded text-[8.5px] font-bold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200';
          btnMaskingGate.textContent = 'ENTER MASKING GATE';
        }

        setLines(voipTelemetry, [
          `VoIP Provider: ${v.provider} · Calls Initiated: ${v.totalCallsInitiated} · Active: ${activeCall ? `${activeCall.callId} (${activeCall.targetLine?.displayNumber})` : 'STANDBY (ready to dial USNO)'}`,
          `Start-Time Clock: ${activeCall?.startTimeClock?.startUtcIso || v.liveClock?.calibration?.calibratedUtcIso || 'syncing'} · USNO synced=${String(v.liveClock?.calibration?.usnoSynced)} · 60 BPM Metronome`,
          `AI Runtime Policy: ${gate.tokenOrderPolicy} · Tokens Issued: ${gate.tokensIssuedCount ?? 0} · Pipes Verified: ${String(gate.pipeVerification?.verified)} (${gate.pipeVerification?.checks?.netbeansEnclavePipesQualified ?? 0}/${gate.pipeVerification?.checks?.netbeansTotalPipes ?? 0})`,
          `Mining Confirmed via VoIP: ${activeCall ? `YES (running=${String(activeCall.miningConfirmation?.automatedMiningRunning)}, localMining=0)` : 'Click CALL USNO CLOCK to confirm live start'}`,
        ]);

        const latestFrame = Array.isArray(v.stdioLog) && v.stdioLog.length > 0 ? v.stdioLog[0] : null;
        if (latestFrame) {
          stdioReceiptBox.textContent = `[#${latestFrame.sequence} ${latestFrame.direction}] ${latestFrame.text} · SHA=${String(latestFrame.frameSha256 || '').slice(0, 14)}… ARX=${String(latestFrame.arxRoundtripVerified)}`;
        }
      }

      if (snRes.ok || cpRes.ok) {
        const sn = snRes.ok ? ((await snRes.json()) as Record<string, any>) : null;
        const cp = cpRes.ok ? ((await cpRes.json()) as Record<string, any>) : null;
        const pacer = subNanoRenderPacer.getTelemetry();
        const fnz = sn?.fnzIsoBeat1a32 || {};
        const walk = sn?.alternatingNibbleWalk || {};
        const lj = sn?.latencyAndJitter || {};
        const latestCp = cp?.latestCheckpoint || null;
        latestCheckpointId = latestCp?.checkpointId || latestCheckpointId;

        if (cp) {
          crystallineBadge.textContent = `${cp.crystallinedStatus} · #${cp.totalCheckpoints} (CHAIN=${String(cp.chainIntegrityValid)})`;
        }

        setLines(cadenceTelemetry, [
          `Time Word: ${fnz.code || 'syncing'} · HalfTick=${fnz.halfTickPhase || 'n/a'} · HalfFrame=${fnz.halfFrameHz || 120}Hz (${fnz.halfFramePhase || 'n/a'})`,
          `Full Step Walk: ${walk.nibble4BitSteps ?? 0}×4-bit(1000ps) ↔ ${walk.halfNibble2BitSteps ?? 0}×2-bit(500ps) · Span=${walk.totalWalkSpanPs ?? 0}ps · Bijective=${String(walk.bijectiveInverseVerified)} (errBits=${walk.bitErrorCount ?? 0})`,
          `Latency & Jitter: Server=${lj.latestServerComputeNs ?? 0}ns (${lj.latestServerComputePs ?? 0}ps) · Jitter=${lj.smoothedJitterNs ?? 0}ns · Client rAF=${pacer.measuredFps}fps / ${pacer.smoothedJitterNs}ns (${pacer.smoothedJitterPs}ps)`,
          `Crystallined wd: ${latestCp ? `${latestCp.checkpointId} [${latestCp.stageName}] · ${latestCp.wdFilesCount} wd files · ${latestCp.railSlicesCount ?? 6} rail slices · ${latestCp.naturalTicketsCount ?? 0} tickets · ${latestCp.poolCheckpointVarsCount ?? 30} pool vars` : 'Ready to save checkpoint'}`,
        ]);
      }

      if (cascRes.ok) {
        const casc = (await cascRes.json()) as Record<string, any>;
        const w = casc.configuredWallets || {};
        const lastRep = casc.lastCascadeReport || null;
        const slots = Array.isArray(casc.orderedPoolRow) ? (casc.orderedPoolRow as Array<Record<string, any>>) : [];
        if (slotSelect.options.length === 0 && slots.length > 0) {
          for (const sl of slots) {
            const opt = document.createElement('option');
            opt.value = String(sl.endpointId);
            opt.textContent = `${sl.seqTag} ${sl.poolName} [${sl.algorithm} · diff=${sl.difficultyRank} · ${sl.walletCorrelation?.primaryCoin}]`;
            slotSelect.appendChild(opt);
          }
        }
        cascadeBadge.textContent = `BROADCAST=${casc.broadcastFunctionActionEnabled ? 'ON' : 'OFF'} · ${casc.totalTicketsVerified7of7}/${casc.totalTicketsMined} 7/7 VERIFIED`;
        setLines(cascadeTelemetry, [
          `Ordered Row: ${casc.totalDedicatedPoolEngines} dedicated TLS/TCP engines (${casc.seqCatalogExpression}) · Auto-Cascade=${String(casc.autoCascadeLoopRunning)} · localMining=0`,
          `Configured Wallets: BTC=${String(w.BTC || 'unset').slice(0, 14)}… · LTC=${String(w.LTC || 'unset').slice(0, 14)}… · DOGE=${String(w.DOGE || 'unset').slice(0, 14)}… · ETH/SOL/USDC bound`,
          `Payable Yield: ${casc.totalPayableRewardTau ?? 0} TAU across ${casc.guaranteedRailManifest?.sliceCount ?? 6} guaranteed rail slices · Cascades Run: ${casc.totalCascadesExecuted ?? 0}`,
          `Last Cascade: ${lastRep ? `${lastRep.seqExpression} matched ${lastRep.seqMatchedCount}/${lastRep.seqTotalCatalog} (exact=${String(lastRep.seqCountMatchExact)}) · 7/7=${lastRep.ticketsVerified7of7} · avg Δps=${lastRep.avgTimeChainSliceDeltaPs}ps` : 'Click TRIGGER seq("") CASCADE AVALANCHE to sweep all 30 engines'}`,
        ]);
      }

      if (oasisRes.ok) {
        const oa = (await oasisRes.json()) as Record<string, any>;
        const orderList = Array.isArray(oa.fullPathnameSelectorOrder)
          ? (oa.fullPathnameSelectorOrder as Array<Record<string, any>>)
          : [];
        if (oasisFullPathSelect.options.length === 0 && orderList.length > 0) {
          for (const item of orderList) {
            const opt = document.createElement('option');
            opt.value = String(item.pipeflowFullPath);
            opt.textContent = `${item.pipeflowFullPath} [diff=${item.maxDifficultyRank} · ${item.algorithm} · ${item.workerId} · ${item.signerId}]`;
            oasisFullPathSelect.appendChild(opt);
          }
        }
        if (
          document.activeElement !== oasisFullPathSelect &&
          typeof oa.activeSelectorFullPath === 'string' &&
          oasisFullPathSelect.options.length > 0
        ) {
          oasisFullPathSelect.value = oa.activeSelectorFullPath;
        }
        const latestRcpt = Array.isArray(oa.recentReceipts) && oa.recentReceipts.length > 0 ? oa.recentReceipts[0] : null;
        oasisBadge.textContent = `AUTO ∞=${String(oa.loopedTillInfinity)} · #${(Number(oa.activeCursorIndex) || 0) + 1}/${oa.totalPools} · ${oa.totalLedgerReceipts} RECEIPTS`;
        setLines(oasisTelemetry, [
          `Active Full Path: ${oa.activeSelectorFullPath} -> Next: ${oa.nextSelectorFullPath}`,
          `Master DB: ${oa.masterDatabaseFilePath} · Ledger: ${oa.masterLedgerFilePath} · Cycles(∞): ${oa.infinityCyclesCompleted} · Step=${oa.stepDelayMs}ms`,
          `Verified Totals: ${oa.totalVerified7of7}/${oa.totalExecutions} 7/7 · Checkpoints=${oa.totalPoolCheckpoints} · Payable=${oa.totalPayableRewardTau} TAU · localMining=0`,
          `Latest Signer Receipt: ${latestRcpt ? `${latestRcpt.receiptId} · ${latestRcpt.signerId}(Ed25519=${String(latestRcpt.ed25519Verified)}) · ${latestRcpt.payableCoin} · rail=${latestRcpt.railSlice?.railId} · ARX=${String(latestRcpt.arxRoundtripVerified)}` : 'Auto-starting first Oasis folder...'}`,
        ]);
      }

      if (solOpRes.ok) {
        const so = (await solOpRes.json()) as Record<string, any>;
        const ex = so.solanaSelfExclusionInvariant || {};
        const gm = so.geminiMd || {};
        if (document.activeElement !== solPolicySelect && typeof so.regulationPolicy === 'string') {
          solPolicySelect.value = so.regulationPolicy;
        }
        solOpBadge.textContent = `SOL SOVEREIGN · SOLANA=0 (BLOCKED:${ex.totalBlockedSolanaAttempts ?? 0}) · ${so.regulationPolicy}`;
        setLines(solOpTelemetry, [
          `Charter: /${gm.relativePath || 'Gemini.md'} (${gm.sizeBytes ?? 0} bytes · SHA=${String(gm.sha256 || '').slice(0, 14)}…) · Autonomous Loop=${String(so.autonomousLoopRunning)} (${so.autonomousLoopIntervalMs}ms)`,
          `Permitted Scope: ${(Array.isArray(ex.permittedAlgorithms) ? ex.permittedAlgorithms.join(', ') : 'SCRYPT, SHA256D, RANDOMX, KHEAVYHASH')} (${ex.permittedPoolCount ?? 30} pools · ${ex.scryptPoolCount ?? 5} SCRYPT) · FORBIDDEN: ${ex.forbiddenTarget || 'SOL / SOLANA'}`,
          `Multimodal Models: ${(Array.isArray(so.multimodalModels) ? so.multimodalModels.join(', ') : 'gemini-helium, gemini-4-hydrogen')} · Modalities: text, image, audio, video, document`,
          `Activity: Commands=${so.totalCommandsExecuted ?? 0} · RegCycles=${so.totalRegulationCycles ?? 0} · MultimodalTurns=${so.totalMultimodalTurns ?? 0} · ServerKeyReady=${String(so.geminiApiKeyConfiguredOnServer)}`,
        ]);
      }

      if (bootRes.ok) {
        const bt = (await bootRes.json()) as Record<string, any>;
        const idData = idRes.ok ? ((await idRes.json()) as Record<string, any>) : null;
        const benches = Array.isArray(bt.rateBenchmarks) ? (bt.rateBenchmarks as Array<Record<string, any>>) : [];
        const benchText = benches
          .map((b) => `${String(b.id).replace(/_RATE$/, '')}=${b.measuredRate}${b.unit}(${b.exceedanceRatio}x)`)
          .join(' · ');
        const fp = String(bt.nodeIdentity?.ed25519PublicKeyFingerprint || '').slice(0, 14);
        const azSigil = String(bt.azazelMicrodotSigil || idData?.azazelBeacon?.meta_taint_microdot?.sigil || 'μDot:INIT');
        contractsBadge.textContent =
          bt.rateExceedsParams && bt.allContractsVerified
            ? `23/23 VERIFIED · RATE > PARAMS`
            : `CHECK REQUIRED`;
        setLines(contractsTelemetry, [
          `Boot Gate: booted=${String(bt.booted)} · Contracts=${String(bt.allContractsVerified)} · Rate>Params=${String(bt.rateExceedsParams)} · BTC Genesis #0=${String(bt.bitcoinGenesisVectorVerified)}`,
          `Live Rates: ${benchText || 'Running benchmarks…'}`,
          `Node Identity: ${String(bt.nodeIdentity?.nodeId || '').slice(0, 18)}… · Ed25519=${fp}… · Azazel=${azSigil} (Lineage=${String(bt.azazelLineageValid)})`,
          `Oasis Scaling: ${bt.oasisPoolsReady ?? 30}/30 non-Solana pools (Solana=0) · Auto-Scaled=${bt.autoScaledPoolsCount ?? 0}`,
        ]);
      }

      statusLine.textContent = `Live sync OK (${new Date().toLocaleTimeString()}) · 23 Canonical Contracts + Boot Rate > Params + SOL + THE OASIS active.`;
    } catch (err) {
      statusLine.textContent = `Sync notice: ${err instanceof Error ? err.message : 'Unable to reach local runtime API'}`;
    }
  }

  usnoLineSelect.addEventListener('change', () => {
    const sel = usnoOptions.find((o) => o.id === usnoLineSelect.value) || usnoOptions[0];
    googleVoiceAnchor.href = sel.dialUrl;
  });

  btnCallUsno.addEventListener('click', () => {
    const sel = usnoOptions.find((o) => o.id === usnoLineSelect.value) || usnoOptions[0];
    googleVoiceAnchor.href = sel.dialUrl;
    voipConfirmMsg.textContent =
      `Initiate Google Workspace Google Voice VoIP call to ${sel.label} (${sel.num})? ` +
      `This routes directly through stdin/stdout -> core router -> USNO Observatory, locks the start-time clock, starts the 1 Hz USNO metronome, issues an AI Runtime Token before API keys, and confirms automated mining start.`;
    voipConfirmBox.classList.remove('hidden');
  });

  btnVoipConfirmCancel.addEventListener('click', () => {
    voipConfirmBox.classList.add('hidden');
    statusLine.textContent = 'Google Voice USNO call cancelled.';
  });

  btnVoipConfirmLaunch.addEventListener('click', async () => {
    voipConfirmBox.classList.add('hidden');
    const sel = usnoOptions.find((o) => o.id === usnoLineSelect.value) || usnoOptions[0];
    const bridgeState = getDriveBridgeState();
    statusLine.textContent = `Dialing ${sel.num} via Google Voice VoIP & syncing U.S. Naval Observatory start clock...`;
    try {
      const res = await fetch('/api/voip/google-voice/call-usno', {
        method: 'POST',
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          targetLine: sel.id,
          operatorEmail: bridgeState.email || gaiaAuthSession.getState().email || null,
        }),
      });
      const data = (await res.json()) as Record<string, any>;
      if (!res.ok || !data.ok) {
        statusLine.textContent = `USNO VoIP call blocked (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
        await refreshAll();
        return;
      }
      if (data.aiRuntimeToken?.token && data.aiRuntimeToken?.tokenId) {
        gaiaAuthSession.setRuntimeToken(
          data.aiRuntimeToken.token,
          data.aiRuntimeToken.tokenId,
          data.aiRuntimeToken.expiresAt || Date.now() + 4 * 3600 * 1000,
        );
      }
      usnoClockOffsetMs = Number(data.callSession?.startTimeClock?.offsetMs ?? 0);
      startUsnoMetronomeAudio();
      statusLine.textContent =
        `CONFIRMED: ${sel.num} · Start Clock=${data.callSession?.startTimeClock?.startUtcIso} · ` +
        `Mining Running=${String(data.callSession?.miningConfirmation?.automatedMiningRunning)} · ` +
        `AI Token=${data.aiRuntimeToken?.tokenId} (click "OPEN GOOGLE VOICE DIALER" for live PSTN handset audio).`;
      voipConfirmMsg.textContent = `Call confirmed (${data.callSession?.callId}). Open Google Voice handset directly if desired:`;
      voipConfirmBox.classList.remove('hidden');
    } catch (err) {
      statusLine.textContent = `USNO VoIP error: ${err instanceof Error ? err.message : String(err)}`;
    }
    await refreshAll();
  });

  btnHangupUsno.addEventListener('click', async () => {
    stopUsnoMetronomeAudio();
    voipConfirmBox.classList.add('hidden');
    const res = await fetch('/api/voip/google-voice/hangup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'HUD_OPERATOR_HANGUP' }),
    });
    const data = (await res.json()) as Record<string, any>;
    statusLine.textContent = `VoIP call ended: ${data.stdoutReceipt || 'STANDBY'}`;
    await refreshAll();
  });

  btnMetronomeToggle.addEventListener('click', () => {
    if (metronomeTimer !== null) {
      stopUsnoMetronomeAudio();
    } else {
      startUsnoMetronomeAudio();
    }
  });

  btnIssueToken.addEventListener('click', async () => {
    statusLine.textContent = 'Issuing server-signed AI Runtime Token strictly before API keys...';
    const tok = await gaiaAuthSession.ensureRuntimeToken(true);
    const st = gaiaAuthSession.getState();
    statusLine.textContent = tok
      ? `Issued fresh AI Runtime Token (${st.runtimeTokenId}) before API keys — all AI endpoints ready.`
      : `Token issuance gated (${st.lastError || 'Masking Gate active'}).`;
    await refreshAll();
  });

  btnMaskingGate.addEventListener('click', async () => {
    const nextActive = !currentMaskingGateActive;
    statusLine.textContent = nextActive
      ? 'Engaging Masking Gate secure containerization segment (AI gated off, verifying pipes)...'
      : 'Exiting Masking Gate segment & restoring immediate AI Hub reachability...';
    const res = await fetch('/api/ai/masking-gate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        active: nextActive,
        reason: nextActive ? 'HUD_SECURE_CONTAINERIZATION_SEGMENT' : 'HUD_PIPES_VERIFIED_EXIT',
      }),
    });
    const data = (await res.json()) as Record<string, any>;
    if (!nextActive) {
      await gaiaAuthSession.ensureRuntimeToken(true);
    }
    statusLine.textContent = data.maskingGateActive
      ? `MASKING GATE ACTIVE: AI endpoints locked (HTTP 423) · Pipes verified=${String(data.pipeVerification?.verified)}.`
      : `MASKING GATE EXITED: AI endpoints immediately reachable again · Runtime token refreshed.`;
    await refreshAll();
  });

  stdioForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const cmd = stdioInput.value.trim();
    if (!cmd) return;
    statusLine.textContent = `Piping stdin "${cmd}" -> core router -> Observatory VoIP...`;
    const res = await fetch('/api/voip/google-voice/stdio', {
      method: 'POST',
      credentials: 'include',
      headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stdin: cmd }),
    });
    const data = (await res.json()) as Record<string, any>;
    if (data.data?.aiRuntimeToken?.token && data.data?.aiRuntimeToken?.tokenId) {
      gaiaAuthSession.setRuntimeToken(
        data.data.aiRuntimeToken.token,
        data.data.aiRuntimeToken.tokenId,
        data.data.aiRuntimeToken.expiresAt || Date.now() + 4 * 3600 * 1000,
      );
    }
    stdioReceiptBox.textContent = `STDOUT (${res.status}): ${data.stdout || 'empty'} · ARX=${String(data.arxRoundtripVerified)}`;
    statusLine.textContent = res.ok
      ? `Core stdio pipe verified (ARX=${String(data.arxRoundtripVerified)}) -> ${data.stdout}`
      : `Core stdio returned HTTP ${res.status}: ${data.stdout}`;
    await refreshAll();
  });

  btnHeal.addEventListener('click', async () => {
    statusLine.textContent = 'Healing workspace errors & updating Quine of Quines routing table...';
    const res = await fetch('/api/workspace/heal-errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = (await res.json()) as Record<string, any>;
    statusLine.textContent = res.ok
      ? `Workspace healed: ${data.healReport?.resolvedErrorCount ?? 0} error fields resolved · ${data.ticketCaseMatch?.caseMatchedCount ?? 0} tickets case-matched.`
      : `Heal failed: ${data.error || res.status}`;
    await refreshAll();
  });

  btnUsno.addEventListener('click', async () => {
    statusLine.textContent = 'Calibrating Hamiltonian Singularity Clock against U.S. Naval Observatory...';
    const res = await fetch('/api/clock/hamiltonian-usno/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = (await res.json()) as Record<string, any>;
    statusLine.textContent = res.ok
      ? `USNO Clock calibrated (${data.calibration?.authority}) · offset=${data.calibration?.offsetMs}ms · ntime=0x${data.miningNodeSync?.ntimeHexBE}`
      : `USNO sync error (${res.status})`;
    await refreshAll();
  });

  btnSolvers.addEventListener('click', async () => {
    statusLine.textContent = 'Running dedicated 1:1 solvers for every coin, pool, and solo mainnet...';
    const res = await fetch('/api/solvers/direct/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = (await res.json()) as Record<string, any>;
    statusLine.textContent = res.ok
      ? `Completed ${data.newlySolvedCount} isolated 1:1 solver passes -> piped directly via NetBeans nexus_iokompress.`
      : `Solver error (${res.status})`;
    await refreshAll();
  });

  btnCaseMatch.addEventListener('click', async () => {
    statusLine.textContent = 'Case-matching settled & legacy local tickets for verified payout...';
    const res = await fetch('/api/mining/tickets/case-match', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = (await res.json()) as Record<string, any>;
    statusLine.textContent = res.ok
      ? `Case-matched ${data.summary?.caseMatchedCount}/${data.summary?.totalTicketsAudited} tickets · Merkle=${String(data.summary?.crystallineMerkleRoot || '').slice(0, 16)}…`
      : `Case-match error (${res.status})`;
    await refreshAll();
  });

  btnDriveSync.addEventListener('click', () => {
    confirmMsg.textContent =
      `Create or update "mining_session_autosave.json" in your Google Drive with verified balances ` +
      `(Settled: ${latestBalances.settled} TAU · Resolved: ${latestBalances.resolved} TAU · Pending: ${latestBalances.pending} TAU)?`;
    confirmBox.classList.remove('hidden');
  });

  btnConfirmCancel.addEventListener('click', () => {
    confirmBox.classList.add('hidden');
    statusLine.textContent = 'Google Drive autosave upload cancelled.';
  });

  btnConfirmProceed.addEventListener('click', async () => {
    confirmBox.classList.add('hidden');
    let token = getDriveAccessToken();
    if (!token) {
      statusLine.textContent = 'Opening Google Sign-In to authorize Google Drive autosave sync...';
      try {
        await googleDriveSignIn();
        token = getDriveAccessToken();
      } catch (err) {
        statusLine.textContent = `Google Sign-In required: ${err instanceof Error ? err.message : 'cancelled'}`;
        return;
      }
    }
    if (!token) {
      statusLine.textContent = 'Google Drive OAuth access token not available. Please sign in with Google first.';
      return;
    }

    const bridgeState = getDriveBridgeState();
    statusLine.textContent = 'Uploading hardened mining_session_autosave.json directly to Google Drive...';
    const res = await fetch('/api/mining/autosave/drive-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ownerEmail: bridgeState.email || null }),
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      statusLine.textContent = `Google Drive synced! File ID: ${data.driveSync?.driveFileId || 'ok'} · Verified balances sealed & broadcast on OMNI SIGNAL BUS.`;
    } else {
      statusLine.textContent = `Drive sync rejected (HTTP ${res.status}): ${data.message || data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  btnRunEcho.addEventListener('click', async () => {
    statusLine.textContent = 'Running USNO Metronome Echo + Alternating Nano(4-bit)/Half-Pico(2-bit) Paired-Inverse Walk...';
    const data = (await subNanoRenderPacer.triggerEchoNow(true)) as Record<string, any> | null;
    if (data?.ok && data.echo) {
      checkpointReceiptBox.textContent =
        `ECHO #${data.echo.echoSequence} · ${data.echo.fnzIsoBeatCode} · Compute=${data.echo.serverComputeNs}ns (${data.echo.serverComputePs}ps) · ` +
        `Jitter=${data.echo.smoothedJitterNs}ns · NextHalfTick=${data.echo.nextHalfTickInMs}ms · ARX=${String(data.echo.arxRoundtripVerified)}`;
      statusLine.textContent = `USNO Echo locked (${data.echo.usnoAuthority}) · ${data.echo.fnzIsoBeatCode}`;
    } else {
      statusLine.textContent = 'USNO Echo request failed.';
    }
    await refreshAll();
  });

  btnSaveCheckpoint.addEventListener('click', async () => {
    const stageName = stageNameInput.value.trim() || 'OPTIMIZED_SUBNANO_CADENCE_STAGE';
    statusLine.textContent = `Crystallizing working-state checkpoint "${stageName}" across live wd...`;
    const res = await fetch('/api/checkpoints/crystalline/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stageName,
        notes: 'Saved from Workspace HUD after verifying sub-nano FNZ-ISO-BEAT-1A-32 cadence and optimized runtime stages.',
      }),
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok && data.checkpoint) {
      latestCheckpointId = data.checkpoint.checkpointId;
      checkpointReceiptBox.textContent =
        `CRYSTALLINED ${data.checkpoint.checkpointId} · ${data.checkpoint.wdFilesCount} wd files (${data.checkpoint.wdTotalBytes} bytes) · ` +
        `Merkle=${String(data.checkpoint.blake2bMerkleRoot).slice(0, 16)}… · Ed25519=${String(data.checkpoint.ed25519Verified)} · Saved to ${data.checkpoint.artifactRelativePath}`;
      statusLine.textContent = `Working state CRYSTALLINED (${data.checkpoint.checkpointId}) & sealed on disk.`;
    } else {
      statusLine.textContent = `Checkpoint save failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  btnVerifyCheckpoint.addEventListener('click', async () => {
    if (!latestCheckpointId) {
      statusLine.textContent = 'No crystallized checkpoint saved yet. Click CRYSTALLIZE wd CHECKPOINT first.';
      return;
    }
    statusLine.textContent = `Verifying crystallized checkpoint ${latestCheckpointId} against live wd files...`;
    const res = await fetch(`/api/checkpoints/crystalline/${encodeURIComponent(latestCheckpointId)}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      checkpointReceiptBox.textContent =
        `VERIFY ${data.checkpointId}: ${data.crystallinedStatus} · SealValid=${String(data.sealIntegrityValid)} · ` +
        `Matched=${data.matchedFiles}/${data.totalFilesChecked} wd files · Changed=${Array.isArray(data.changedFiles) ? data.changedFiles.length : 0}`;
      statusLine.textContent = `wd Verification complete: ${data.crystallinedStatus} (${data.matchedFiles}/${data.totalFilesChecked} files matched).`;
    } else {
      statusLine.textContent = `Verify failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
  });

  btnRestoreCheckpoint.addEventListener('click', async () => {
    if (!latestCheckpointId) {
      statusLine.textContent = 'No crystallized checkpoint available to restore.';
      return;
    }
    statusLine.textContent = `Restoring crystallized optimization stage ${latestCheckpointId}...`;
    const res = await fetch(`/api/checkpoints/crystalline/${encodeURIComponent(latestCheckpointId)}/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      checkpointReceiptBox.textContent =
        `RESTORED ${data.restoredCheckpointId} [${data.stageName}] · frameHz=${data.restoredCadenceConfig?.targetFrameHz} · ` +
        `echoMs=${data.restoredCadenceConfig?.echoIntervalMs} · mode=${data.restoredCadenceConfig?.cadenceMode}`;
      statusLine.textContent = `Restored crystallized stage ${data.restoredCheckpointId}.`;
    } else {
      statusLine.textContent = `Restore failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  btnRunCascade.addEventListener('click', async () => {
    const seqVal = seqInput.value.trim();
    statusLine.textContent = `Executing sequential time-alternating seq("${seqVal}") Cascade Avalanche across difficulty-ordered engines...`;
    const res = await fetch('/api/mining/cascade/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seq: seqVal }),
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      cascadeReceiptBox.textContent =
        `CASCADE ${data.cascadeId} · ${data.seqExpression} matched=${data.seqMatchedCount}/${data.seqTotalCatalog} (exact=${String(data.seqCountMatchExact)}) · ` +
        `7/7 Verified=${data.ticketsVerified7of7}/${data.ticketsMined} · Payable=${data.totalPayableRewardTau} TAU · Elapsed=${data.totalElapsedNs}ns (${data.totalElapsedPs}ps) · avg Δps=${data.avgTimeChainSliceDeltaPs}ps`;
      statusLine.textContent = `Cascade complete: ${data.ticketsVerified7of7}/${data.ticketsMined} tickets verified 7/7, wallet-payable, and piped via stdin/stdout.`;
    } else {
      statusLine.textContent = `Cascade failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  btnAutoOptimize.addEventListener('click', async () => {
    statusLine.textContent = 'Auto-optimizing & scaling all 30 dedicated engine checkpoint variables and crystallizing working state...';
    const res = await fetch('/api/mining/cascade/auto-optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      cascadeReceiptBox.textContent =
        `AUTO-OPTIMIZED ${data.optimizedCount} engines (jitter=${data.smoothedJitterNs}ns · ${data.fnzIsoBeatCode}) · ` +
        `Crystallined Checkpoint=${data.checkpoint?.checkpointId || 'saved'}`;
      statusLine.textContent = `Auto-optimized all ${data.optimizedCount} pool engines and crystallized working state.`;
    } else {
      statusLine.textContent = `Auto-optimize failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  btnSaveSlotVars.addEventListener('click', async () => {
    const endpointId = slotSelect.value;
    if (!endpointId) return;
    const zBits = Number(zeroBitsInput.value) || 8;
    const stride = Number(strideInput.value) || 1;
    statusLine.textContent = `Fine-tuning checkpoint variables for ${endpointId} (zBits=${zBits}, stride=${stride}) & crystallizing...`;
    const res = await fetch(`/api/mining/cascade/slot/${encodeURIComponent(endpointId)}/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetZeroBits: zBits, nonceStride: stride, crystallize: true }),
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      cascadeReceiptBox.textContent =
        `TUNED ${endpointId}: zBits=${data.checkpointVars?.targetZeroBits} · stride=${data.checkpointVars?.nonceStride} · ` +
        `slicePs=${data.checkpointVars?.timeChainSlicePs}ps · Checkpoint=${data.checkpoint?.checkpointId || 'ok'}`;
      statusLine.textContent = `Saved & crystallized checkpoint variables for ${endpointId}.`;
    } else {
      statusLine.textContent = `Tune failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  btnMineSlot.addEventListener('click', async () => {
    const endpointId = slotSelect.value;
    if (!endpointId) return;
    statusLine.textContent = `Running dedicated pipeline for ${endpointId} (PoW -> 7/7 Verify -> Rail Slice -> stdin/stdout -> Broadcast)...`;
    const res = await fetch(`/api/mining/cascade/slot/${encodeURIComponent(endpointId)}/mine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok && data.ticket) {
      const t = data.ticket;
      cascadeReceiptBox.textContent =
        `MINED ${t.seqTag} ${t.ticketId} (${t.endpointId}) · nonce=${t.nonce} · ${t.zeroBits}z · 7/7=${String(t.verified7of7)} · ` +
        `Payable=${t.payableUri} · Rail=${t.railSliceId} · ARX=${String(t.arxRoundtripVerified)}`;
      statusLine.textContent = `Verified 7/7 ticket ${t.ticketId} delivered to ${t.payableCoin} wallet rail & broadcast.`;
    } else {
      statusLine.textContent = `Slot mine failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  btnOasisSelectCycle.addEventListener('click', async () => {
    const selectedFullPath = oasisFullPathSelect.value;
    if (!selectedFullPath) return;
    statusLine.textContent = `Triggering Oasis full pathname ${selectedFullPath} -> broadcast triggers next pool until ∞...`;
    const res = await fetch('/api/oasis/selector/select', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectorFullPath: selectedFullPath }),
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok && data.execution) {
      const ex = data.execution;
      oasisReceiptBox.textContent =
        `EXECUTED ${ex.selectorFullPath} · Receipt=${ex.receipt?.receiptId} · Signer=${ex.receipt?.signerId}(Ed25519=${String(ex.receipt?.ed25519Verified)}) · ` +
        `Checkpoint=${ex.checkpoint?.checkpointId} · 7/7=${String(ex.receipt?.verified7of7)} · NEXT BROADCAST -> ${ex.nextPoolPipeflowFullPath}`;
      statusLine.textContent = `Oasis executed ${ex.folderName} and triggered next full pathname ${ex.nextPoolPipeflowFullPath}.`;
    } else {
      statusLine.textContent = `Oasis select failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  btnOasisSweep30.addEventListener('click', async () => {
    const startFullPath = oasisFullPathSelect.value || undefined;
    statusLine.textContent = 'Sweeping all 30 Oasis pool folders sequentially (broadcast of each triggers the next)...';
    const res = await fetch('/api/oasis/sweep-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startSelectorFullPath: startFullPath }),
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      oasisReceiptBox.textContent =
        `OASIS 30-POOL SWEEP ${data.sweepId}: ${data.poolsExecuted}/30 pools · 7/7=${data.verified7of7Count}/30 · ` +
        `Ed25519 Signed=${data.ed25519SignedCount}/30 · Payable=${data.totalRewardTau} TAU · ` +
        `${data.firstSelectorFullPath} -> ... -> ${data.lastSelectorFullPath} -> NEXT ${data.nextSelectorFullPath}`;
      statusLine.textContent = `Completed full 30-pool Oasis sweep (Cycles ∞ = ${data.infinityCyclesCompleted}).`;
    } else {
      statusLine.textContent = `Oasis sweep failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  btnOasisInspect.addEventListener('click', async () => {
    const selectedFullPath = oasisFullPathSelect.value;
    if (!selectedFullPath) return;
    const res = await fetch(`/api/oasis/pool/${encodeURIComponent(selectedFullPath)}`);
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      const chain = Array.isArray(data.paths?.sourceLinkChain)
        ? (data.paths.sourceLinkChain as Array<Record<string, any>>)
            .map((c) => `${c.fullPath} -> ${c.nextCodeFullPath}`)
            .join(' | ')
        : '';
      oasisReceiptBox.textContent =
        `FOLDER ${data.paths?.sourceFolderFullPath} · Worker=${data.workerParams?.workerId} (threads=${data.workerParams?.dedicatedThreads}, z=${data.workerParams?.targetZeroBits}, scale=${data.workerParams?.difficultyScaleFactor}) · ` +
        `Ledger=${data.paths?.ledgerFilePath} (${data.metrics?.receiptsRecordedCount} receipts) · Log=${data.paths?.instanceLogFilePath} · CHAIN: ${chain}`;
      statusLine.textContent = `Inspected Oasis folder ${data.folderName} (${data.metrics?.checkpointsSavedCount} checkpoints, ${data.metrics?.receiptsRecordedCount} receipts).`;
    } else {
      statusLine.textContent = `Inspect failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
  });

  btnOasisTuneWorker.addEventListener('click', async () => {
    const selectedFullPath = oasisFullPathSelect.value;
    if (!selectedFullPath) return;
    const dedicatedThreads = Number(oasisThreadsInput.value) || 8;
    const targetZeroBits = Number(oasisZBitsInput.value) || 10;
    const difficultyScaleFactor = Number(oasisScaleInput.value) || 4;
    const res = await fetch(`/api/oasis/pool/${encodeURIComponent(selectedFullPath)}/worker/tune`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dedicatedThreads, targetZeroBits, difficultyScaleFactor }),
    });
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      oasisReceiptBox.textContent =
        `TUNED WORKER ${data.workerParams?.workerId}: threads=${data.workerParams?.dedicatedThreads} · zBits=${data.workerParams?.targetZeroBits} · ` +
        `scale=${data.workerParams?.difficultyScaleFactor} · stride=${data.workerParams?.nonceStride} · maxIters=${data.workerParams?.maxNonceIterations}`;
      statusLine.textContent = `Fine-tuned dedicated Oasis worker ${data.workerParams?.workerId}.`;
    } else {
      statusLine.textContent = `Worker tune failed (HTTP ${res.status}): ${data.error || 'Unknown error'}`;
    }
    await refreshAll();
  });

  async function runSolScryptCommand(commandText: string): Promise<void> {
    statusLine.textContent = `SOL executing SCRYPT AI command: ${commandText}...`;
    const res = await fetch('/api/sol-operator/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: commandText }),
    });
    const data = (await res.json()) as Record<string, any>;
    const cmd = data.command || {};
    if (data.blockedBySolanaExclusion) {
      solOutputBox.textContent = `[SOLANA SELF-EXCLUSION ENFORCED — HTTP ${res.status}]\n${cmd.summary || 'Blocked Solana mining target.'}`;
      statusLine.textContent = `Constitutional Guard Active: SOL refused to mine Solana (${cmd.commandId || 'blocked'}).`;
    } else if (res.ok && data.ok) {
      solOutputBox.textContent = `[SOL SCRYPT AI OK · ${cmd.toolName} · ${cmd.elapsedNs}ns]\n${cmd.summary}\n${JSON.stringify(cmd.result, null, 2).slice(0, 900)}`;
      statusLine.textContent = `SOL completed ${cmd.toolName}: ${cmd.summary}`;
    } else {
      solOutputBox.textContent = `[SOL CMD ERROR HTTP ${res.status}] ${cmd.summary || data.error || 'Unknown error'}`;
      statusLine.textContent = `SOL command failed (HTTP ${res.status}).`;
    }
    await refreshAll();
  }

  btnSolMineScrypt.addEventListener('click', () => {
    void runSolScryptCommand('scrypt.mine("SCRYPT")');
  });

  btnSolMineAllNonSol.addEventListener('click', () => {
    void runSolScryptCommand('scrypt.mine("ALL_EXCEPT_SOLANA")');
  });

  btnSolTestExclusion.addEventListener('click', () => {
    void runSolScryptCommand('scrypt.mine("SOLANA")');
  });

  btnSolRegulateNow.addEventListener('click', async () => {
    const policy = solPolicySelect.value;
    statusLine.textContent = `SOL sovereign auto-regulation executing policy ${policy}...`;
    const res = await fetch('/api/sol-operator/regulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ policy }),
    });
    const data = (await res.json()) as Record<string, any>;
    solOutputBox.textContent = res.ok
      ? `[SOL AUTO-REGULATION OK]\n${data.record?.summary || 'Regulated all 30 non-Solana pools.'}`
      : `[SOL REGULATE ERROR HTTP ${res.status}] ${data.error || 'Unknown error'}`;
    statusLine.textContent = res.ok
      ? `SOL regulated all 30 non-Solana pools (${policy}).`
      : `SOL regulation failed (HTTP ${res.status}).`;
    await refreshAll();
  });

  btnSolViewGeminiMd.addEventListener('click', async () => {
    if (!solGeminiMdBox.classList.contains('hidden')) {
      solGeminiMdBox.classList.add('hidden');
      btnSolViewGeminiMd.textContent = 'VIEW Gemini.md';
      return;
    }
    const res = await fetch('/api/sol-operator/gemini-md');
    const data = (await res.json()) as Record<string, any>;
    if (res.ok && data.ok) {
      solGeminiMdBox.textContent = `# /${data.relativePath} (SHA-256: ${data.sha256})\n\n${data.content || ''}`;
      solGeminiMdBox.classList.remove('hidden');
      btnSolViewGeminiMd.textContent = 'HIDE Gemini.md';
    } else {
      solOutputBox.textContent = `Unable to load /Gemini.md (HTTP ${res.status}).`;
    }
  });

  btnSolRunCmd.addEventListener('click', () => {
    const cmd = solCmdInput.value.trim();
    if (!cmd) return;
    void runSolScryptCommand(cmd);
  });

  btnSolAskMultimodal.addEventListener('click', async () => {
    const prompt = solCmdInput.value.trim();
    const file = solFileInput.files && solFileInput.files[0] ? solFileInput.files[0] : null;
    if (!prompt && !file) return;

    statusLine.textContent = `SOL multimodal reasoning (${solModelSelect.value}) with live SCRYPT AI tool execution...`;
    const attachments: Array<{ type: string; mimeType: string; base64Data: string; fileName: string }> = [];

    if (file) {
      const b64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const str = typeof reader.result === 'string' ? reader.result : '';
          resolve(str.replace(/^data:[^;]+;base64,/i, ''));
        };
        reader.onerror = () => reject(new Error('FILE_READ_FAILED'));
        reader.readAsDataURL(file);
      });
      const mime = file.type || 'text/plain';
      const attType = mime.startsWith('image/')
        ? 'image'
        : mime.startsWith('audio/')
          ? 'audio'
          : mime.startsWith('video/')
            ? 'video'
            : 'document';
      attachments.push({ type: attType, mimeType: mime, base64Data: b64, fileName: file.name });
    }

    try {
      const res = await fetch('/api/sol-operator/multimodal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          model: solModelSelect.value,
          attachments,
          speakResponse: solSpeakCheck.checked,
        }),
      });
      const data = (await res.json()) as Record<string, any>;
      if (res.ok && data.ok) {
        const toolsNote = Array.isArray(data.executedToolCalls) && data.executedToolCalls.length > 0
          ? `\n\n[EXECUTED SCRYPT AI TOOLS (${data.executedToolCalls.length})]\n` +
            (data.executedToolCalls as Array<Record<string, any>>)
              .map((t) => `- ${t.toolName} (ok=${String(t.ok)}, solanaBlocked=${String(t.blockedBySolanaExclusion)}): ${t.summary}`)
              .join('\n')
          : '';
        solOutputBox.textContent = `[SOL ${data.model} · Gemini.md=${String(data.geminiMdSha256 || '').slice(0, 12)}…]\n${data.outputText || ''}${toolsNote}`;
        if (data.audioReply?.base64Data) {
          solAudioEl.src = `data:${data.audioReply.mimeType || 'audio/wav'};base64,${data.audioReply.base64Data}`;
          solAudioEl.classList.remove('hidden');
          void solAudioEl.play().catch(() => {});
        } else {
          solAudioEl.classList.add('hidden');
        }
        statusLine.textContent = `SOL multimodal turn completed (${Array.isArray(data.executedToolCalls) ? data.executedToolCalls.length : 0} live tools executed).`;
      } else {
        solOutputBox.textContent = `[SOL MULTIMODAL HTTP ${res.status}] ${data.error || 'ERROR'}: ${data.message || 'Check Settings > Secrets for GEMINI_API_KEY.'}`;
        statusLine.textContent = `SOL multimodal error (HTTP ${res.status}): ${data.error || 'Check GEMINI_API_KEY'}`;
      }
    } catch (err) {
      solOutputBox.textContent = `SOL multimodal request error: ${err instanceof Error ? err.message : String(err)}`;
    }
    await refreshAll();
  });

  btnForgeVerifyReceipt.addEventListener('click', async () => {
    const algo = contractsAlgoSelect.value;
    const poolMap: Record<string, string> = {
      SCRYPT: 'viabtc-scrypt',
      SHA256D: 'ckpool-solo-global',
      RANDOMX: 'nanopool-randomx',
      KHEAVYHASH: '2miners-kaspa',
    };
    statusLine.textContent = `Forging live 80-byte binary header PoW receipt (${algo}) & running stateless independent verifier...`;
    try {
      const forgeRes = await fetch('/api/contracts/work-receipt/forge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ algorithm: algo, poolId: poolMap[algo] || 'viabtc-scrypt' }),
      });
      const forgeData = (await forgeRes.json()) as Record<string, any>;
      if (!forgeRes.ok || !forgeData.ok || !forgeData.receipt) {
        contractsOutputBox.textContent = `[FORGE ERROR HTTP ${forgeRes.status}] ${forgeData.message || forgeData.error || 'Unknown error'}`;
        return;
      }
      const verifyRes = await fetch('/api/contracts/work-receipt/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipt: forgeData.receipt }),
      });
      const verifyData = (await verifyRes.json()) as Record<string, any>;
      const r = forgeData.receipt;
      const v = verifyData.verification || {};
      contractsOutputBox.textContent = [
        `[WORK RECEIPT FORGED & INDEPENDENTLY VERIFIED: ${String(v.valid)} (${v.checksPassed}/${v.checksTotal} predicates)]`,
        `ReceiptId: ${r.receiptId} · Algo: ${r.algorithm} · Pool: ${r.poolId} · Nonce: ${r.nonceUint32} (LE: ${r.nonceHexLE})`,
        `80B Header: ${String(r.headerHex80B).slice(0, 64)}… (160 hex chars)`,
        `Digest (BE): ${r.digest?.displayDigestHexBE}`,
        `Target (BE): ${r.targetHex64BE} (nBits=0x${r.nBitsHex} · meetsTarget=${String(r.targetResult?.meetsTarget)} · headroom=${r.targetResult?.headroomRatio}x)`,
        `Commitment:  ${r.commitment?.commitmentHash}`,
        `Ed25519 Sig: ${String(r.commitment?.ed25519SignatureHex || '').slice(0, 48)}… · Azazel: ${r.azazelMicrodotSigil}`,
        `Idempotency: ${r.idempotencyKey} · Iterations=${forgeData.iterationsExecuted} (${forgeData.elapsedMs}ms)`,
      ].join('\n');
      statusLine.textContent = `Work receipt ${r.receiptId} verified ${v.checksPassed}/${v.checksTotal} independently.`;
    } catch (err) {
      contractsOutputBox.textContent = `Work receipt error: ${err instanceof Error ? err.message : String(err)}`;
    }
    await refreshAll();
  });

  btnEmitMeshEvent.addEventListener('click', async () => {
    statusLine.textContent = 'Emitting signed Azazel I|I| Canonical Mesh Event...';
    try {
      const res = await fetch('/api/contracts/mesh-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'AZAZEL_CANONICAL_MESH_SYNC',
          channel: 'gaia_azazel_signal',
          payload: { source: 'HUD_SECTION_10', ts: Date.now() },
        }),
      });
      const data = (await res.json()) as Record<string, any>;
      const ev = data.event || {};
      contractsOutputBox.textContent = [
        `[CANONICAL MESH EVENT EMITTED · commitmentVerified=${String(data.commitmentVerified)} · replay=${String(data.idempotentReplay)}]`,
        `EventId: ${ev.eventId} · Type: ${ev.eventType} · Channel: ${ev.channel}`,
        `Azazel Microdot: ${ev.azazelMicrodotSigil} · Swatch: ${ev.swatchBeat} · FNV1a32: ${ev.fnv1a32}`,
        `IdempotencyKey: ${ev.idempotencyKey}`,
        `Commitment: ${ev.commitment?.commitmentHash}`,
      ].join('\n');
      statusLine.textContent = `Mesh event ${ev.eventId} signed & broadcast.`;
    } catch (err) {
      contractsOutputBox.textContent = `Mesh event error: ${err instanceof Error ? err.message : String(err)}`;
    }
    await refreshAll();
  });

  btnVerifyBootRate.addEventListener('click', async () => {
    statusLine.textContent = 'Running Boot Startup & Rate-Exceeding-Params live crypto benchmarks...';
    try {
      const res = await fetch('/api/boot/verify-rate-params', { method: 'POST' });
      const data = (await res.json()) as Record<string, any>;
      const benches = Array.isArray(data.rateBenchmarks) ? (data.rateBenchmarks as Array<Record<string, any>>) : [];
      const checks = Array.isArray(data.contractSelfChecks) ? (data.contractSelfChecks as Array<Record<string, any>>) : [];
      contractsOutputBox.textContent = [
        `[BOOT RATE > PARAMS AUDIT: ok=${String(data.ok)} · rateExceedsParams=${String(data.rateExceedsParams)} · duration=${data.bootDurationMs}ms]`,
        ...benches.map(
          (b) => `  • ${b.label}: ${b.measuredRate} ${b.unit} >= ${b.requiredParamRate} ${b.unit} (${b.exceedanceRatio}x · PASS=${String(b.exceedsParams)})`,
        ),
        ...checks.map((c) => `  ✓ ${c.id}: ${c.actual} (PASS=${String(c.passed)})`),
      ].join('\n');
      statusLine.textContent = `Boot audit complete: rateExceedsParams=${String(data.rateExceedsParams)} (${data.bootDurationMs}ms).`;
    } catch (err) {
      contractsOutputBox.textContent = `Boot rate audit error: ${err instanceof Error ? err.message : String(err)}`;
    }
    await refreshAll();
  });

  btnInspectSpecs.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/contracts/spec');
      const data = (await res.json()) as Record<string, any>;
      const keys = data.specs ? Object.keys(data.specs) : [];
      contractsOutputBox.textContent = [
        `[CANONICAL PROTOCOL SPECIFICATION · ${data.contractVersion} · ${keys.length}/23 SCHEMAS ACTIVE]`,
        `Schemas: ${keys.join(', ')}`,
        `NodeId: ${data.specs?.nodeIdentity?.nodeId} · Ed25519 Fingerprint: ${data.specs?.nodeIdentity?.ed25519PublicKeyFingerprint}`,
        `JCS: ${data.specs?.canonicalSerialization?.standard} · Header: ${data.specs?.headerEncoding?.totalBytes}B · Field M31: ${data.specs?.fieldParameters?.mersenne31?.primeP}`,
        `Genesis #0 Verified: ${String(data.bootRateParamsAudit?.bitcoinGenesisVectorVerified)} · Idempotency Keys: ${data.specs?.idempotency?.liveJournal?.totalKeys ?? 0}`,
      ].join('\n');
    } catch (err) {
      contractsOutputBox.textContent = `Spec fetch error: ${err instanceof Error ? err.message : String(err)}`;
    }
  });

  void refreshAll();
  window.setInterval(() => {
    if (!host.classList.contains('hidden')) {
      void refreshAll();
    }
  }, 5_000);
}
