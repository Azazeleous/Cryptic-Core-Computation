/**
 * Backup & Fallback Quine-of-Quines Maintainer UI + Port-Knock Canvas
 *
 * Anchors:
 *  - WebSocket: /ws/quine-backup (auto-reconnect + HTTP POST /quine/loop fallback)
 *  - HTTP Endpoints: /listen, /quine/loop, /v1/btc/quine-backup/*
 *  - High-DPI Canvas (#canvas-so2-root): Forward Ports, —‍⁣— Spine, ><--- Inverse Mirror
 *  - Secured Personal Digest Gate (uses gaiaAuthSession Bearer memory token)
 *  - <remark>fealty Tamper Recovery & Paired Twisted Data URL Inspector
 */

import { gaiaAuthSession } from './authSessionClient.ts';

export interface PortRowSnapshot {
  port: number;
  octaveIndex: number;
  locationId: string;
  anchorJoiner: string;
  usageClass: 'PRIVATE_USE' | 'STANDARD_USE';
  ruleTag: string;
  matched: boolean;
  directive: string;
  percentile: number;
  hueDeg: number;
  hslGradient: string;
  forwardLabel: string;
  inverseMirrorLabel: string;
  telemetryPortUri: string;
}

export interface BackupQuineSnapshot {
  engine: string;
  appendOnlyLedgerSize: number;
  wireDelimiter: string;
  anchorJoiner: string;
  inverseArrow: string;
  pendingRecovery: {
    recoveryId: string;
    triggeredAt: string;
    errorLoc: string;
    bitwiseShift: {
      xorMaskHex: string;
      flippedBitCount: number;
      shiftedErrorOffset: number;
      shiftedBackOrderSlot: number;
      redirectedSolverTarget: string;
    };
    emotionHueDelta: {
      expectedHex: string;
      observedHex: string;
      hueDeltaDeg: number;
      moodLabel: string;
      umetaCode: string;
    };
    fealtyChallenge: {
      remarkTag: string;
      genesisRootAnchor: string;
      operatorSubject: string | null;
      operatorWalletAddress: string;
      cleanPeerWalletAddress: string;
      cleanPeerVerified: boolean;
      fealtyProofHash: string;
      status: string;
    };
    twistedDataUrls?: {
      forwardTwistedDataUrl: string;
      inverseTwistedDataUrl: string;
      anchoredErrorLoc: string;
    };
    ownerDeliveryMetadata: {
      deliveryStatus: string;
      nextCyclePrepared: boolean;
      realignedFillOrder: string;
    };
  } | null;
  latestEntry: {
    seq: number;
    recordedAt: string;
    receiptId: string;
    entryLedgerHash: string;
    locInput: string;
    locOutput: string;
    locConsole: string;
    gateKnock: {
      seq: number;
      signal: string;
      chain: string;
      port: number;
      ack: boolean;
      passMode: string;
      inversePass: boolean;
      resortedPorts: number[];
    };
    btcVerification: {
      matched: boolean;
      primarySha256: string;
      secondarySha256d: string;
      backupKernelDigest: string;
      backupSecondPassSha256d: string;
      bitDriftCount: number;
      verdict: string;
      flags: string[];
    };
    mathematicalPowerProof: {
      timingPicoseconds: string;
      timingTicks: number;
      waveLawVerified: boolean;
      piTailXorComplement: string;
      piTailZParity: number;
      weylExpectationOt: number;
      strangeLoops: number;
      cassiniExact: boolean;
      cassiniErrorSci: string;
      spectralVerified: boolean;
      stage2CrystalCongruent: boolean;
      goldenhookLifoTop: string;
    };
    recoveryBundle?: BackupQuineSnapshot['pendingRecovery'];
  } | null;
  ledgerTail: Array<{
    seq: number;
    receiptId: string;
    entryLedgerHash: string;
    btcVerification: { verdict: string; bitDriftCount: number };
    recordedAt: string;
  }>;
  portMatch: {
    rows: PortRowSnapshot[];
    sumMatch: number;
    matchedCount: number;
    forwardDirectiveSummary: string;
  };
  directional: {
    rawPhrase: string;
    precisionStep: string;
    pivotDelimiter: string | null;
    isExactMirror: boolean;
    goldenhookLifoTop: string;
    goldenhookStackDepth: number;
    windows: Array<{
      windowRange: [number, number];
      substring: string;
      tag: string;
      boundTelemetryPortId: string;
      boundVhdSlot: number;
    }>;
  };
  spectralAudit: {
    palindromicA1Hermitian: boolean;
    palindromicMaxRecipConjDist: number;
    hamiltonianMaxNegConjDist: number;
    cayleyJUnitarityError: number;
    caseBInverseIdentityErr: number;
    caseCWeylCubicPhaseErr: number;
    allVerified: boolean;
  };
  cassiniAudit: {
    cassiniIdentityExact: boolean;
    cassiniBinetErrorSci: string;
  };
}

declare global {
  interface Window {
    __gaiaGetBackupDigestSnapshot?: () => {
      authenticated: boolean;
      subject: string | null;
      verdict: string;
      ledgerSize: number;
      latestHash: string;
      goldenhookTop: string;
      operatorWallet: string;
      cleanPeerWallet: string;
      errorLoc: string | null;
      twistedLocked: boolean;
      wsConnected: boolean;
      activePort: number;
    };
    __gaiaEnterOasisPortal?: () => void;
    __gaiaExitOasisPortal?: () => void;
  }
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

function fitTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + ellipsis).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return text.slice(0, Math.max(1, lo)) + ellipsis;
}

export function initBackupQuineUi(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (document.getElementById('backup-quine-maintainer-card')) return;

  let snapshot: BackupQuineSnapshot | null = null;
  let ws: WebSocket | null = null;
  let wsConnected = false;
  let reconnectTimer: number | null = null;
  let fallbackPollTimer: number | null = null;
  let activeKnockPort = 0;
  let activeKnockSignal = 'KNOCK -> PORT[0]';
  let lastWireSummary = 'Awaiting /ws/quine-backup or POST /quine/loop…';
  let isFetching = false;

  // =========================================================================
  // 1. BUILD AUDIT TAB (#tab-receipt) BACKUP QUINE MAINTAINER CARD
  // =========================================================================
  const tabReceipt = document.getElementById('tab-receipt');
  const card = el(
    'div',
    'rounded-xl bg-slate-900/90 border border-cyan-500/45 p-3 space-y-2.5 mono text-[9.5px]'
  );
  card.id = 'backup-quine-maintainer-card';

  // Header
  const hdr = el('div', 'flex items-center justify-between gap-1.5');
  hdr.append(
    el('span', 'text-cyan-300 font-semibold uppercase tracking-wider', 'Backup Quine BTC Receipt Maintainer'),
    (() => {
      const b = el(
        'span',
        'px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 border border-emerald-500/40 text-[8px] font-semibold tabular-nums',
        'LOCKSTEP'
      );
      b.id = 'bqm-verdict-badge';
      return b;
    })()
  );
  card.appendChild(hdr);

  // Metrics Grid
  const statsBox = el(
    'div',
    'bg-slate-950 px-2 py-1.5 rounded border border-slate-800 space-y-0.5 text-[8.5px] tabular-nums'
  );
  const makeStatRow = (label: string, valId: string, initVal: string, colorClass: string) => {
    const row = el('div', 'flex justify-between gap-2');
    row.append(el('span', 'text-slate-400 shrink-0', label));
    const v = el('span', `${colorClass} truncate text-right`, initVal);
    v.id = valId;
    row.append(v);
    return row;
  };
  statsBox.append(
    makeStatRow('CHANNEL / BRIDGE:', 'bqm-ws-state', 'CONNECTING /ws/quine-backup…', 'text-amber-300'),
    makeStatRow('LOCKSTEP VERDICT:', 'bqm-lockstep-verdict', 'NOMINAL_LOCKSTEP (0 drift)', 'text-emerald-300'),
    makeStatRow('APPEND-ONLY LEDGER:', 'bqm-ledger-count', '1 IMMUTABLE ENTRY', 'text-cyan-300'),
    makeStatRow('GATE KNOCK CHAIN:', 'bqm-knock-chain', 'KNOCK -> PORT[0]', 'text-purple-300'),
    makeStatRow('INPUT/OUTPUT LOC:', 'bqm-loc-pair', 'pipeid#0+element(boot)', 'text-slate-300')
  );
  card.appendChild(statsBox);

  // High-DPI Canvas (#canvas-so2-root)
  const canvasWrap = el('div', 'space-y-1');
  const canvasHdr = el('div', 'flex items-center justify-between text-[8px] text-slate-400');
  const canvasTitle = el('span', 'uppercase text-sky-300 font-semibold', 'Port-Knock —‍⁣— Mirror Trace (#canvas-so2-root)');
  const canvasDirectiveLbl = el('span', 'text-cyan-200 tabular-nums', 'passthrough.all[if_matched]');
  canvasDirectiveLbl.id = 'bqm-canvas-directive';
  canvasHdr.append(canvasTitle, canvasDirectiveLbl);

  const canvas = document.createElement('canvas');
  canvas.id = 'canvas-so2-root';
  canvas.className = 'w-full h-44 rounded-lg bg-slate-950 border border-slate-800 block';
  canvasWrap.append(canvasHdr, canvas);
  card.appendChild(canvasWrap);

  // Primary Action Buttons
  const btnRow1 = el('div', 'grid grid-cols-3 gap-1 text-[8.5px]');
  const btnVerify = el(
    'button',
    'py-1.5 px-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 font-semibold',
    'VERIFY PRINT'
  );
  btnVerify.type = 'button';
  const btnTamper = el(
    'button',
    'py-1.5 px-1.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/45 font-semibold',
    'SIMULATE TAMPER'
  );
  btnTamper.type = 'button';
  const btnOasis = el(
    'button',
    'py-1.5 px-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/45 font-semibold',
    'GAIA OASIS (6s)'
  );
  btnOasis.type = 'button';
  btnRow1.append(btnVerify, btnTamper, btnOasis);
  card.appendChild(btnRow1);

  const btnRow2 = el('div', 'grid grid-cols-3 gap-1 text-[8px]');
  const btnHttpLoop = el(
    'button',
    'py-1 px-1.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-slate-600 font-semibold',
    'POST /quine/loop'
  );
  btnHttpLoop.type = 'button';
  const btnListen = el(
    'button',
    'py-1 px-1.5 rounded bg-slate-800 hover:bg-slate-700 text-purple-200 border border-slate-600 font-semibold',
    'GET /listen'
  );
  btnListen.type = 'button';
  const btnDownloadPy = el(
    'button',
    'py-1 px-1.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-200 border border-slate-600 font-semibold',
    'standalone.py'
  );
  btnDownloadPy.type = 'button';
  btnRow2.append(btnHttpLoop, btnListen, btnDownloadPy);
  card.appendChild(btnRow2);

  // Wire Echo Summary
  const wireReadout = el(
    'div',
    'bg-slate-950 px-2 py-1 rounded border border-slate-800 text-[8px] text-cyan-200/90 truncate tabular-nums',
    lastWireSummary
  );
  wireReadout.id = 'bqm-wire-summary';
  card.appendChild(wireReadout);

  // <remark>fealty Quarantine & Dual-Wallet Recovery Box (shown when tampered or recovering)
  const fealtyBox = el(
    'div',
    'hidden rounded-lg bg-rose-950/35 border border-rose-500/50 p-2.5 space-y-1.5 text-[8.5px]'
  );
  fealtyBox.id = 'bqm-fealty-box';
  const fealtyHdr = el('div', 'flex items-center justify-between');
  fealtyHdr.append(
    el('span', 'text-rose-300 font-semibold uppercase', 'Tamper Quarantine · <remark>fealty'),
    el('span', 'text-amber-300 text-[8px]', 'BITWISE -> back_order')
  );
  const fealtyDetail = el('div', 'text-slate-300 space-y-0.5 tabular-nums break-words');
  fealtyDetail.id = 'bqm-fealty-detail';

  const walletOpInput = el('input', 'w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white text-[8.5px] outline-none');
  walletOpInput.type = 'text';
  walletOpInput.placeholder = 'Operator BTC Wallet (auto-filled from registry or custom)…';

  const walletPeerInput = el('input', 'w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white text-[8.5px] outline-none');
  walletPeerInput.type = 'text';
  walletPeerInput.placeholder = 'Non-Errored Peer BTC Wallet…';

  const btnConfirmFealty = el(
    'button',
    'w-full py-1.5 rounded bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/50 font-semibold',
    'CONFIRM <remark>fealty & REALIGN NEXT CYCLE'
  );
  btnConfirmFealty.type = 'button';

  fealtyBox.append(fealtyHdr, fealtyDetail, walletOpInput, walletPeerInput, btnConfirmFealty);
  card.appendChild(fealtyBox);

  // Secured Personal Digest & Paired Twisted Data URL Gate
  const digestBox = el(
    'div',
    'rounded-lg bg-slate-950/90 border border-amber-500/35 p-2 space-y-1.5 text-[8.5px]'
  );
  const digestHdr = el('div', 'flex items-center justify-between gap-1');
  const digestStatusLbl = el('span', 'text-amber-300 font-semibold uppercase', 'Personal Digest · Session Gate');
  const btnUnlockDigest = el(
    'button',
    'px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/45 text-[8px] font-semibold',
    'UNLOCK DIGEST'
  );
  btnUnlockDigest.type = 'button';
  digestHdr.append(digestStatusLbl, btnUnlockDigest);
  const digestBody = el('div', 'text-slate-300 space-y-0.5 break-all tabular-nums');
  digestBody.id = 'bqm-personal-digest-body';
  digestBox.append(digestHdr, digestBody);
  card.appendChild(digestBox);

  // Mathematical Power Proof + Directional ('န') + Spectral Audit Readout
  const mathDetails = el('details', 'pt-1 border-t border-slate-800/80');
  const mathSummary = el(
    'summary',
    'cursor-pointer text-[8.5px] text-cyan-300 font-semibold uppercase select-none',
    'Pure M.E.T.H.A.M.A.T.I.C.S. Proofs & Directional (န) LIFO'
  );
  const mathReadout = el('div', 'mt-1.5 bg-slate-950 p-2 rounded border border-slate-800 text-[8px] text-slate-300 space-y-1 tabular-nums');
  mathReadout.id = 'bqm-math-proof-body';
  mathDetails.append(mathSummary, mathReadout);
  card.appendChild(mathDetails);

  // Append-Only Ledger History Tail
  const ledgerDetails = el('details', 'pt-1 border-t border-slate-800/80');
  const ledgerSummary = el(
    'summary',
    'cursor-pointer text-[8.5px] text-emerald-300 font-semibold uppercase select-none',
    'Immutable Append-Only Ledger Tail'
  );
  const ledgerList = el('div', 'mt-1.5 space-y-1 max-h-32 overflow-y-auto custom-scroll text-[8px] tabular-nums');
  ledgerList.id = 'bqm-ledger-list';
  ledgerDetails.append(ledgerSummary, ledgerList);
  card.appendChild(ledgerDetails);

  if (tabReceipt) {
    tabReceipt.prepend(card);
  }

  // =========================================================================
  // 2. LINKED LOCKSTEP STRIP ON MINING TAB BTC BANLIST CARD
  // =========================================================================
  const banDetails = document.getElementById('btc-banlist-details');
  let miningStripStatus: HTMLElement | null = null;
  if (banDetails?.parentElement) {
    const strip = el(
      'div',
      'pt-1.5 border-t border-slate-800 flex items-center justify-between gap-1.5 text-[8px]'
    );
    strip.id = 'bqm-mining-lockstep-strip';
    miningStripStatus = el('span', 'text-cyan-300 truncate tabular-nums', 'Backup Quine: LOCKSTEP');
    const btnJumpAudit = el(
      'button',
      'px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 font-semibold shrink-0',
      'VERIFY QUINE'
    );
    btnJumpAudit.type = 'button';
    btnJumpAudit.addEventListener('click', () => {
      const auditTabBtn = document.querySelector<HTMLButtonElement>('button[data-tab="receipt"]');
      auditTabBtn?.click();
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    strip.append(miningStripStatus, btnJumpAudit);
    banDetails.parentElement.appendChild(strip);
  }

  // =========================================================================
  // 3. CANVAS RENDERER (#canvas-so2-root)
  // =========================================================================
  function renderPortKnockCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(280, Math.round(rect.width || 320));
    const cssH = Math.max(170, Math.round(rect.height || 176));
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // Subtle dark slate background with crisp border ticks
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, cssW, cssH);

    const rows = snapshot?.portMatch.rows ?? [];
    const midX = cssW * 0.5;

    // Vertical center spine + literal joiner anchor —‍⁣—
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(midX, 18);
    ctx.lineTo(midX, cssH - 8);
    ctx.stroke();

    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'left';
    ctx.fillText('FWD PORTS', 6, 11);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.fillText('—\u200D\u2063—', midX, 11);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('><--- MIRROR', cssW - 6, 11);

    const count = Math.max(1, rows.length || 6);
    const topY = 18;
    const rowH = Math.max(20, Math.floor((cssH - topY - 8) / count));
    const colWidth = midX - 24;

    for (let i = 0; i < count; i++) {
      const row = rows[i];
      const y = topY + i * rowH;
      const centerY = y + rowH * 0.5 + 3;
      const portId = row ? row.port : i;
      const isActive = portId === activeKnockPort;
      const isPrivate = row ? row.usageClass === 'PRIVATE_USE' : i % 2 === 1;

      const accent = isPrivate ? '#a855f7' : '#06b6d4';
      const fillBg = isActive
        ? 'rgba(16, 185, 129, 0.16)'
        : isPrivate
          ? 'rgba(168, 85, 247, 0.08)'
          : 'rgba(6, 182, 212, 0.08)';

      // Left row box
      ctx.fillStyle = fillBg;
      ctx.fillRect(4, y + 1, colWidth + 6, rowH - 3);
      ctx.strokeStyle = isActive ? '#34d399' : accent;
      ctx.lineWidth = isActive ? 1.2 : 0.6;
      ctx.strokeRect(4, y + 1, colWidth + 6, rowH - 3);

      // Right mirrored box
      ctx.fillStyle = fillBg;
      ctx.fillRect(midX + 14, y + 1, colWidth + 6, rowH - 3);
      ctx.strokeStyle = isActive ? '#34d399' : 'rgba(244, 114, 182, 0.55)';
      ctx.strokeRect(midX + 14, y + 1, colWidth + 6, rowH - 3);

      // Spine node dot + em-dash anchor
      ctx.fillStyle = isActive ? '#34d399' : accent;
      ctx.beginPath();
      ctx.arc(midX, y + rowH * 0.5, isActive ? 3.5 : 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Forward label fitted to box
      ctx.font = '500 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = isActive ? '#ecfdf5' : '#e2e8f0';
      ctx.textAlign = 'left';
      const fwdTxt = row
        ? `${row.forwardLabel} · ${row.matched ? 'PASS' : 'NULL'}`
        : `P${i}:OCT${i}`;
      ctx.fillText(fitTextToWidth(ctx, fwdTxt, colWidth - 4), 8, centerY);

      // Inverse mirror ><--- label
      ctx.textAlign = 'right';
      ctx.fillStyle = isActive ? '#6ee7b7' : '#cbd5e1';
      const invTxt = row ? row.inverseMirrorLabel : `><--- ${i}TCO:${i}P`;
      ctx.fillText(fitTextToWidth(ctx, invTxt, colWidth - 4), cssW - 8, centerY);
    }

    ctx.restore();
  }

  // =========================================================================
  // 4. DOM RENDERING FROM SNAPSHOT
  // =========================================================================
  function renderSnapshot(): void {
    if (!snapshot) return;
    const latest = snapshot.latestEntry;
    const authState = gaiaAuthSession.getState();

    const wsEl = document.getElementById('bqm-ws-state');
    if (wsEl) {
      wsEl.textContent = wsConnected
        ? 'LIVE WS (/ws/quine-backup) + HTTP'
        : 'HTTP FALLBACK (/quine/loop)';
      wsEl.className = `${wsConnected ? 'text-emerald-300' : 'text-amber-300'} truncate text-right`;
    }

    if (latest) {
      activeKnockPort = latest.gateKnock.port;
      activeKnockSignal = latest.gateKnock.chain;

      const verdictBadge = document.getElementById('bqm-verdict-badge');
      const verdictTxt = document.getElementById('bqm-lockstep-verdict');
      const ledgerCnt = document.getElementById('bqm-ledger-count');
      const knockChain = document.getElementById('bqm-knock-chain');
      const locPair = document.getElementById('bqm-loc-pair');

      const v = latest.btcVerification.verdict;
      const isTamper = v === 'TAMPER_QUARANTINED';
      if (verdictBadge) {
        verdictBadge.textContent = v;
        verdictBadge.className = isTamper
          ? 'px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-400/50 text-[8px] font-semibold tabular-nums'
          : 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/45 text-[8px] font-semibold tabular-nums';
      }
      if (verdictTxt) {
        verdictTxt.textContent = `${v} (${latest.btcVerification.bitDriftCount} bit drift)`;
        verdictTxt.className = `${isTamper ? 'text-rose-300' : 'text-emerald-300'} truncate text-right`;
      }
      if (ledgerCnt) {
        ledgerCnt.textContent = `${snapshot.appendOnlyLedgerSize} IMMUTABLE (#${latest.seq})`;
      }
      if (knockChain) {
        knockChain.textContent = `${latest.gateKnock.chain} · ${latest.gateKnock.passMode}`;
      }
      if (locPair) {
        locPair.textContent = `${latest.locInput} -> ${latest.locOutput}`;
      }
      if (miningStripStatus) {
        miningStripStatus.textContent = `Backup Quine #${latest.seq}: ${v} · P${latest.gateKnock.port}`;
        miningStripStatus.className = `${isTamper ? 'text-rose-300' : 'text-emerald-300'} truncate tabular-nums`;
      }
    }

    const dirEl = document.getElementById('bqm-canvas-directive');
    if (dirEl) {
      dirEl.textContent = snapshot.portMatch.forwardDirectiveSummary;
    }

    // Fealty quarantine panel
    const rec = snapshot.pendingRecovery ?? latest?.recoveryBundle ?? null;
    if (snapshot.pendingRecovery) {
      fealtyBox.classList.remove('hidden');
      fealtyDetail.replaceChildren(
        el('div', 'text-rose-200', `ERROR LOC: ${snapshot.pendingRecovery.errorLoc}`),
        el(
          'div',
          'text-amber-200',
          `SHIFTED -> back_order slot #${snapshot.pendingRecovery.bitwiseShift.shiftedBackOrderSlot} (offset 0x${snapshot.pendingRecovery.bitwiseShift.shiftedErrorOffset.toString(16)})`
        ),
        el('div', 'text-cyan-200 truncate', snapshot.pendingRecovery.bitwiseShift.redirectedSolverTarget),
        el(
          'div',
          'text-emerald-200',
          `Mood Hue Δ ${snapshot.pendingRecovery.emotionHueDelta.hueDeltaDeg}° (${snapshot.pendingRecovery.emotionHueDelta.moodLabel} · ${snapshot.pendingRecovery.emotionHueDelta.umetaCode})`
        ),
        el('div', 'text-slate-400 truncate', `Genesis Anchor: ${snapshot.pendingRecovery.fealtyChallenge.genesisRootAnchor}`)
      );
      if (!walletOpInput.value) {
        walletOpInput.value = snapshot.pendingRecovery.fealtyChallenge.operatorWalletAddress;
      }
      if (!walletPeerInput.value) {
        walletPeerInput.value = snapshot.pendingRecovery.fealtyChallenge.cleanPeerWalletAddress;
      }
    } else {
      fealtyBox.classList.add('hidden');
    }

    // Personal Digest Gate
    digestBody.replaceChildren();
    if (!authState.authenticated) {
      btnUnlockDigest.textContent = 'UNLOCK DIGEST';
      btnUnlockDigest.classList.remove('hidden');
      digestBody.append(
        el('div', 'text-amber-200/90', 'LOCKED — Unlock operator session to reveal Personal Digest & Paired Twisted Data URLs.'),
        el('div', 'text-slate-400', `Ledger Head: ${latest?.entryLedgerHash?.slice(0, 24) ?? 'BOOT'}…`),
        el('div', 'text-slate-400', `Goldenhook LIFO: ${snapshot.directional.goldenhookLifoTop.slice(0, 24)}…`)
      );
    } else {
      btnUnlockDigest.textContent = `UNLOCKED (${authState.subject || 'operator'})`;
      digestBody.append(
        el('div', 'text-emerald-300', `Subject: ${authState.subject || 'operator@gaia'} · ${authState.authMethod || 'SESSION'}`),
        el('div', 'text-cyan-200', `Kernel Digest: ${latest?.btcVerification.backupKernelDigest ?? 'pending'}`),
        el('div', 'text-sky-200', `2nd-Pass SHA256d: ${latest?.btcVerification.backupSecondPassSha256d ?? 'pending'}`),
        el('div', 'text-purple-200', `Genesis Anchored: 2009-01-03T18:15:05Z`)
      );
      if (rec?.twistedDataUrls) {
        digestBody.append(
          el('div', 'text-amber-200', `Anchored Error Loc: ${rec.twistedDataUrls.anchoredErrorLoc}`),
          el('div', 'text-rose-200 truncate', `FWD Twist URL: ${rec.twistedDataUrls.forwardTwistedDataUrl}`),
          el('div', 'text-cyan-200 truncate', `INV Twist URL: ${rec.twistedDataUrls.inverseTwistedDataUrl}`)
        );
      } else {
        digestBody.append(
          el('div', 'text-slate-400', 'Twisted Data URLs: Nominal lockstep (none quarantined; simulate tamper to inspect).')
        );
      }
    }

    // Mathematical Power & Directional Proof Box
    mathReadout.replaceChildren();
    if (latest) {
      const m = latest.mathematicalPowerProof;
      const spec = snapshot.spectralAudit;
      mathReadout.append(
        el('div', 'text-emerald-300', `1:1:1:1 Timing: ${m.timingPicoseconds} ps · ${m.timingTicks} ticks · c=f·λ ${m.waveLawVerified ? 'PASS' : 'FAIL'}`),
        el('div', 'text-cyan-300', `Pi-Tail XOR=${m.piTailXorComplement} · Z=${m.piTailZParity} · F(5520) Exact=${m.cassiniExact} (${m.cassiniErrorSci})`),
        el('div', 'text-purple-300', `Spectral (*-Palindromic/H=JM/(pq)^3=A): ${spec.allVerified ? 'ALL PASS' : 'DRIFT'} · CayleyErr ${spec.cayleyJUnitarityError}`),
        el('div', 'text-amber-300', `Directional '${snapshot.directional.rawPhrase}' (${snapshot.directional.precisionStep}): ${snapshot.directional.windows.length} windows · Mirror=${snapshot.directional.isExactMirror}`),
        el('div', 'text-sky-300 truncate', `Goldenhook LIFO Top: ${m.goldenhookLifoTop}`)
      );
    }

    // Ledger Tail
    ledgerList.replaceChildren();
    for (const item of snapshot.ledgerTail.slice(0, 8)) {
      const row = el('div', 'bg-slate-950 px-2 py-1 rounded border border-slate-800 flex items-center justify-between gap-2');
      const left = el(
        'span',
        item.btcVerification.verdict === 'TAMPER_QUARANTINED'
          ? 'text-rose-300 truncate'
          : item.btcVerification.verdict === 'FEALTY_RECOVERED'
            ? 'text-amber-300 truncate'
            : 'text-emerald-300 truncate',
        `#${item.seq} ${item.receiptId} · ${item.btcVerification.verdict}`
      );
      const right = el('span', 'text-slate-400 shrink-0', item.entryLedgerHash.slice(0, 10));
      row.append(left, right);
      ledgerList.appendChild(row);
    }

    renderPortKnockCanvas();
  }

  // =========================================================================
  // 5. NETWORKING: WEBSOCKET + HTTP FALLBACK
  // =========================================================================
  async function fetchStatus(): Promise<void> {
    try {
      const res = await fetch('/v1/btc/quine-backup/status', {
        headers: gaiaAuthSession.getAuthHeaders(),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; backupQuine?: BackupQuineSnapshot };
      if (data.ok && data.backupQuine) {
        snapshot = data.backupQuine;
        renderSnapshot();
      }
    } catch {
      // ignore transient network errors
    }
  }

  async function triggerHttpLoop(): Promise<void> {
    if (isFetching) return;
    isFetching = true;
    try {
      const res = await fetch('/quine/loop', {
        method: 'POST',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ stepOnly: true }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          knock?: { chain: string; port: number };
          wireFrame?: string;
        };
        if (data.knock) {
          activeKnockPort = data.knock.port;
          activeKnockSignal = data.knock.chain;
          lastWireSummary = `POST /quine/loop: ${data.knock.chain} · ${data.wireFrame?.slice(0, 64) ?? ''}`;
          wireReadout.textContent = lastWireSummary;
        }
        await fetchStatus();
      }
    } finally {
      isFetching = false;
    }
  }

  function connectWebSocket(): void {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/quine-backup`;
    try {
      ws = new WebSocket(wsUrl);
      ws.addEventListener('open', () => {
        wsConnected = true;
        if (fallbackPollTimer !== null) {
          window.clearInterval(fallbackPollTimer);
          fallbackPollTimer = null;
        }
        lastWireSummary = `Connected to ${wsUrl}`;
        wireReadout.textContent = lastWireSummary;
        renderSnapshot();
      });

      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            knock?: { port: number; chain: string };
            portMatch?: BackupQuineSnapshot['portMatch'];
            entry?: BackupQuineSnapshot['latestEntry'];
            wireFrame?: string;
            ledgerSize?: number;
          };
          if (msg.knock) {
            activeKnockPort = msg.knock.port;
            activeKnockSignal = msg.knock.chain;
          }
          if (snapshot && msg.portMatch) {
            snapshot.portMatch = msg.portMatch;
          }
          if (snapshot && msg.entry) {
            snapshot.latestEntry = msg.entry;
            if (typeof msg.ledgerSize === 'number') {
              snapshot.appendOnlyLedgerSize = msg.ledgerSize;
            }
          }
          if (msg.type === 'quine_knock_tick' || msg.type === 'quine_knock_ack') {
            lastWireSummary = `WS ${msg.type}: ${activeKnockSignal} · ${msg.wireFrame?.slice(0, 58) ?? ''}`;
            wireReadout.textContent = lastWireSummary;
          }
          if (msg.type === 'btc_ledger_entry') {
            void fetchStatus();
          } else {
            renderSnapshot();
          }
        } catch {
          // ignore unparseable frames
        }
      });

      ws.addEventListener('close', () => {
        wsConnected = false;
        renderSnapshot();
        if (fallbackPollTimer === null) {
          fallbackPollTimer = window.setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            void fetchStatus();
          }, 20000);
        }
        if (reconnectTimer === null) {
          const prevDelay = (window as unknown as { __quineWsBackoffMs?: number }).__quineWsBackoffMs || 5000;
          const nextDelay = Math.min(30000, Math.round(prevDelay * 1.6));
          (window as unknown as { __quineWsBackoffMs?: number }).__quineWsBackoffMs = nextDelay;
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            if (typeof document !== 'undefined' && document.hidden) {
              return;
            }
            connectWebSocket();
          }, prevDelay);
        }
      });

      ws.addEventListener('error', () => {
        wsConnected = false;
        renderSnapshot();
      });
    } catch {
      wsConnected = false;
    }
  }

  // =========================================================================
  // 6. BUTTON & EVENT BINDINGS
  // =========================================================================
  btnVerify.addEventListener('click', async () => {
    btnVerify.disabled = true;
    try {
      const res = await fetch('/v1/btc/quine-backup/verify', {
        method: 'POST',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          action: 'MANUAL_PRINT_VERIFICATION',
          simulateTamper: false,
        }),
      });
      if (res.ok) {
        await fetchStatus();
      }
    } finally {
      btnVerify.disabled = false;
    }
  });

  btnTamper.addEventListener('click', async () => {
    btnTamper.disabled = true;
    try {
      const res = await fetch('/v1/btc/quine-backup/verify', {
        method: 'POST',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          action: 'TAMPER_DIAGNOSTIC_TEST',
          simulateTamper: true,
        }),
      });
      if (res.ok) {
        await fetchStatus();
      }
    } finally {
      btnTamper.disabled = false;
    }
  });

  btnConfirmFealty.addEventListener('click', async () => {
    btnConfirmFealty.disabled = true;
    try {
      const res = await fetch('/v1/btc/quine-backup/fealty-recover', {
        method: 'POST',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          remarkConfirmation: '<remark>fealty',
          operatorWalletAddress: walletOpInput.value.trim(),
          cleanPeerWalletAddress: walletPeerInput.value.trim(),
        }),
      });
      if (res.ok) {
        lastWireSummary = '<remark>fealty verified · Paired Twisted Data URLs anchored & next cycle realigned';
        wireReadout.textContent = lastWireSummary;
        await fetchStatus();
      }
    } finally {
      btnConfirmFealty.disabled = false;
    }
  });

  btnHttpLoop.addEventListener('click', () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ action: 'step_knock', ts: Date.now() }));
    }
    void triggerHttpLoop();
  });

  btnListen.addEventListener('click', async () => {
    const res = await fetch('/listen?phrase=militumitulu%E1%80%94ulutimutilim&dir=forward', {
      headers: gaiaAuthSession.getAuthHeaders(),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        knock?: { chain: string; port: number };
        portMatch?: { forwardDirectiveSummary: string };
      };
      if (data.knock) {
        activeKnockPort = data.knock.port;
        activeKnockSignal = data.knock.chain;
      }
      lastWireSummary = `GET /listen fill-back: ${data.portMatch?.forwardDirectiveSummary ?? 'OK'}`;
      wireReadout.textContent = lastWireSummary;
      renderPortKnockCanvas();
    }
  });

  btnDownloadPy.addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = '/v1/btc/quine-backup/standalone.py';
    link.download = 'gaia_backup_quine_maintainer.py';
    document.body.appendChild(link);
    link.click();
    link.remove();
  });

  btnOasis.addEventListener('click', () => {
    window.__gaiaEnterOasisPortal?.();
  });

  btnUnlockDigest.addEventListener('click', async () => {
    if (gaiaAuthSession.getState().authenticated) return;
    try {
      await gaiaAuthSession.authenticateOperatorPreview('operator@gaia');
      await fetchStatus();
    } catch {
      const toggleBtn = document.getElementById('btn-ai-auth-toggle');
      toggleBtn?.click();
    }
  });

  window.addEventListener('gaia-auth-session-changed', () => {
    renderSnapshot();
    void fetchStatus();
  });

  window.addEventListener('resize', () => {
    renderPortKnockCanvas();
  });

  // Expose live snapshot bridge for the 3D Eye of Sumahale Oasis Personal Digest HUD
  window.__gaiaGetBackupDigestSnapshot = () => {
    const auth = gaiaAuthSession.getState();
    const latest = snapshot?.latestEntry ?? null;
    const rec = snapshot?.pendingRecovery ?? latest?.recoveryBundle ?? null;
    return {
      authenticated: auth.authenticated,
      subject: auth.subject,
      verdict: latest?.btcVerification.verdict ?? 'BOOTING',
      ledgerSize: snapshot?.appendOnlyLedgerSize ?? 0,
      latestHash: latest?.entryLedgerHash ?? '0'.repeat(64),
      goldenhookTop: snapshot?.directional.goldenhookLifoTop ?? '0'.repeat(64),
      operatorWallet: auth.authenticated
        ? rec?.fealtyChallenge.operatorWalletAddress ?? '34pRm1LCVwrswvE4Qa6XXta5GYdkxNc9zu'
        : 'LOCKED (Unlock Session)',
      cleanPeerWallet: auth.authenticated
        ? rec?.fealtyChallenge.cleanPeerWalletAddress ?? 'CLEAN_PEER_QUINE_ACTIVE'
        : 'LOCKED',
      errorLoc: auth.authenticated ? rec?.errorLoc ?? null : null,
      twistedLocked: !auth.authenticated,
      wsConnected,
      activePort: activeKnockPort,
    };
  };

  // Boot sequence
  void fetchStatus();
  connectWebSocket();
}
