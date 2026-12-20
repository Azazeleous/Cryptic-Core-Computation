/**
 * Ultimate Graphing & Quine-UMETA Studio UI Controller
 *
 * Bridges Master Synchronized Time/Speed/Fill-Mode/URL-Params across:
 *  - Three.js WebGL 16,384 Blocks, 65,536 Prisms, & 15-Level Merkle Pyramid
 *  - Ceerara Sprocket Cache & 180° Inverse Overflow Sump
 *  - Quine-of-Quines 5-Mode universalPortMatchWrapper
 *  - 4-Qubit Pauli-X Unitary Phase Torus & Basis Probabilities
 *  - Arbitrary-Precision Chudnovsky Pi + S(n) Pico->Nano Straddles & SAMD Codec
 *  - HAMK-100 Stage-2 100x100 -> 10 Golden Merkle-Crystalline Collapse
 */

import {
  TELEMETRY_SCALAR,
  QUINE_FILL_MODE_LABELS,
  type QuineFillOrderMode,
  type MasterSyncState,
  getMasterSyncState,
  setMasterSyncParams,
  advanceMasterClock,
  applyLinkGradientToCss,
  computeBlockPrismMerkleHueProfile,
  buildQuineFillOrderIndices,
  globalCeeraraEngine,
  computePalindromicPiTail,
  computeNetworkTiming,
  heisenbergVonNeumannEvolve,
  verifyCassiniBinetFibonacci,
} from './umetaSprocketEngine.ts';
import { globalQuineCluster, type QuineFilledPortRow } from './quineSprocketEngine.ts';
import {
  computeChudnovskyPi,
  evaluatePicoNanoStraddle,
  encodeSpaceAsData,
  decodeSpaceAsData,
  type SamdLanguageKey,
  globalPauliXEngine,
  globalStage2CrystalEngine,
} from './quantumSamdEngine.ts';

export interface GaiaUltimateBridge {
  getMasterState: () => MasterSyncState;
  setMasterParams: (partial: Partial<MasterSyncState>, pushHistory?: boolean) => MasterSyncState;
  advanceClock: (dtSec: number) => MasterSyncState;
  applyLink: (href: string, pushHistory?: boolean) => MasterSyncState;
  computeHueProfile: typeof computeBlockPrismMerkleHueProfile;
  getFillIndices: typeof buildQuineFillOrderIndices;
  getPauliXSnapshot: () => ReturnType<typeof globalPauliXEngine.recompute>;
  stepPauliX: (mult?: number) => ReturnType<typeof globalPauliXEngine.stepFromMaster>;
  getStage2Report: () => ReturnType<typeof globalStage2CrystalEngine.getLatestReport>;
  getCeeraraSnapshot: () => ReturnType<typeof globalCeeraraEngine.snapshot>;
  isPlaying: () => boolean;
}

declare global {
  interface Window {
    __gaiaUltimateGraph?: GaiaUltimateBridge;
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

let clockPlaying = true;
let pauliCanvasCtx: CanvasRenderingContext2D | null = null;
let cachedPiDigits = '';

export function initUltimateGraphUi(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  // Hydrate initial params from URL query string if present
  try {
    if (window.location.search && window.location.search.includes('c=')) {
      applyLinkGradientToCss(window.location.search, false);
    } else {
      applyLinkGradientToCss(getMasterSyncState().activeLinkHref, false);
    }
  } catch {
    applyLinkGradientToCss(getMasterSyncState().activeLinkHref, false);
  }

  // Expose synchronous WebGL/Three.js bridge
  window.__gaiaUltimateGraph = {
    getMasterState: getMasterSyncState,
    setMasterParams: setMasterSyncParams,
    advanceClock: (dtSec: number) => {
      if (!clockPlaying) return getMasterSyncState();
      return advanceMasterClock(dtSec);
    },
    applyLink: applyLinkGradientToCss,
    computeHueProfile: computeBlockPrismMerkleHueProfile,
    getFillIndices: buildQuineFillOrderIndices,
    getPauliXSnapshot: () => globalPauliXEngine.recompute(),
    stepPauliX: (mult?: number) => globalPauliXEngine.stepFromMaster(mult),
    getStage2Report: () => globalStage2CrystalEngine.getLatestReport(),
    getCeeraraSnapshot: () => globalCeeraraEngine.snapshot(),
    isPlaying: () => clockPlaying,
  };

  if (document.getElementById('ultimate-master-sync-bar')) return;

  // =========================================================================
  // 1. MASTER SYNCHRONIZED CLOCK, SPEED & URL PARAMS BAR (BELOW #main-hud NAV)
  // =========================================================================
  const hudNav = document.querySelector('#main-hud > nav');
  if (hudNav) {
    const syncBar = el(
      'div',
      'px-2.5 py-2 bg-slate-950/90 border-b border-sky-500/25 space-y-1.5 mono text-[9px]'
    );
    syncBar.id = 'ultimate-master-sync-bar';

    const topControls = el('div', 'flex items-center gap-1 flex-wrap');

    const playBtn = el(
      'button',
      'px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 font-semibold whitespace-nowrap shrink-0',
      'PAUSE SYNC'
    );
    playBtn.id = 'ult-btn-play-pause';
    playBtn.type = 'button';

    const speedSel = el(
      'select',
      'bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-cyan-200 outline-none shrink-0 tabular-nums'
    );
    speedSel.id = 'ult-speed-select';
    for (const sp of [1, 2, 4, 8, 16, 32, 64]) {
      const opt = el('option', undefined, `${sp}x`) as HTMLOptionElement;
      opt.value = String(sp);
      if (sp === getMasterSyncState().speedMultiplier) opt.selected = true;
      speedSel.appendChild(opt);
    }

    const invertBtn = el(
      'button',
      'px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 font-semibold whitespace-nowrap shrink-0',
      '±∂θ INV'
    );
    invertBtn.id = 'ult-btn-invert-theta';
    invertBtn.type = 'button';

    const modeSel = el(
      'select',
      'flex-1 min-w-[105px] bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-sky-200 outline-none truncate'
    );
    modeSel.id = 'ult-mode-select';
    (Object.keys(QUINE_FILL_MODE_LABELS) as QuineFillOrderMode[]).forEach((m) => {
      const opt = el('option', undefined, QUINE_FILL_MODE_LABELS[m]) as HTMLOptionElement;
      opt.value = m;
      if (m === getMasterSyncState().fillOrderMode) opt.selected = true;
      modeSel.appendChild(opt);
    });

    const copyLinkBtn = el(
      'button',
      'px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/40 font-semibold whitespace-nowrap shrink-0',
      'LINK'
    );
    copyLinkBtn.id = 'ult-btn-copy-link';
    copyLinkBtn.type = 'button';

    topControls.append(playBtn, speedSel, invertBtn, modeSel, copyLinkBtn);

    // Master telemetry line + clickable link preview
    const statusLine = el('div', 'flex items-center justify-between gap-2 text-[8.5px] tabular-nums');
    const swatchPair = el('div', 'flex items-center gap-1.5 shrink-0');
    const fwdSwatch = el('span', 'inline-block w-3 h-3 rounded-sm border border-white/25');
    fwdSwatch.id = 'ult-fwd-swatch';
    const invSwatch = el('span', 'inline-block w-3 h-3 rounded-sm border border-white/25');
    invSwatch.id = 'ult-inv-swatch';
    const metaLabel = el('span', 'text-slate-200 font-semibold', 'SERENITY');
    metaLabel.id = 'ult-meta-readout';
    swatchPair.append(fwdSwatch, invSwatch, metaLabel);

    const timeReadout = el('span', 'text-slate-400 truncate', 't=74.50s · H=115°/295°');
    timeReadout.id = 'ult-time-readout';
    statusLine.append(swatchPair, timeReadout);

    // Forward Sprocket Strip & 180° Inverse Sump Strip
    const sprocketRow = el('div', 'grid grid-cols-2 gap-1.5 pt-0.5');
    const fwdCol = el('div', 'space-y-0.5');
    fwdCol.append(el('div', 'text-[7.5px] text-slate-400', 'Ceerara Forward Sprocket'));
    const fwdStrip = el('div', 'flex gap-0.5 overflow-hidden h-3');
    fwdStrip.id = 'ult-sprocket-fwd-strip';
    fwdCol.appendChild(fwdStrip);

    const invCol = el('div', 'space-y-0.5');
    invCol.append(el('div', 'text-[7.5px] text-slate-400', '180° Inverse Overflow Sump'));
    const invStrip = el('div', 'flex gap-0.5 overflow-hidden h-3');
    invStrip.id = 'ult-sprocket-inv-strip';
    invCol.appendChild(invStrip);
    sprocketRow.append(fwdCol, invCol);

    syncBar.append(topControls, statusLine, sprocketRow);
    hudNav.insertAdjacentElement('afterend', syncBar);

    playBtn.addEventListener('click', () => {
      clockPlaying = !clockPlaying;
      playBtn.textContent = clockPlaying ? 'PAUSE SYNC' : 'PLAY SYNC';
      playBtn.classList.toggle('bg-emerald-500/20', clockPlaying);
      playBtn.classList.toggle('bg-rose-500/20', !clockPlaying);
      playBtn.classList.toggle('text-emerald-200', clockPlaying);
      playBtn.classList.toggle('text-rose-200', !clockPlaying);
    });

    speedSel.addEventListener('change', () => {
      setMasterSyncParams({ speedMultiplier: Number(speedSel.value) || 8 }, false);
    });

    invertBtn.addEventListener('click', () => {
      const cur = getMasterSyncState();
      setMasterSyncParams({ dThetaSign: cur.dThetaSign === 1 ? -1 : 1 }, false);
    });

    modeSel.addEventListener('change', () => {
      setMasterSyncParams({ fillOrderMode: modeSel.value as QuineFillOrderMode }, false);
      globalQuineCluster.syncCluster({ sourceEvent: `MODE_${modeSel.value}` });
    });

    copyLinkBtn.addEventListener('click', async () => {
      const st = getMasterSyncState();
      applyLinkGradientToCss(st.activeLinkHref, true);
      try {
        await navigator.clipboard?.writeText(window.location.href);
        copyLinkBtn.textContent = 'COPIED';
        setTimeout(() => {
          copyLinkBtn.textContent = 'LINK';
        }, 1200);
      } catch {
        copyLinkBtn.textContent = 'SYNCED';
        setTimeout(() => {
          copyLinkBtn.textContent = 'LINK';
        }, 1200);
      }
    });
  }

  // =========================================================================
  // 2. ULTIMATE GRAPHING & QUINE-UMETA STUDIO INSIDE #tab-math
  // =========================================================================
  const tabMath = document.getElementById('tab-math');
  if (tabMath) {
    const studio = el(
      'div',
      'rounded-xl bg-slate-900/85 border border-sky-500/35 p-3 space-y-3 mono text-[9.5px]'
    );
    studio.id = 'ultimate-graphing-studio-card';

    // Header
    const studioHdr = el('div', 'flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5');
    studioHdr.append(
      el('span', 'text-sky-300 font-semibold uppercase tracking-wider', 'Ultimate Graphing · Quine × UMETA'),
      el('span', 'text-[8px] text-slate-400 tabular-nums', 'LOCKED MASTER CLOCK')
    );

    // A. Recharts Synchronized Multi-Curve + 15-Level Merkle Gradient Strip
    const rechartsHost = el('div', 'space-y-1');
    rechartsHost.id = 'ultimate-graphing-recharts-root';

    // B. Quine-of-Quines 5-Mode Fill Matrix Inspector
    const quineBox = el('div', 'pt-2 border-t border-slate-800 space-y-1.5');
    const quineHdr = el('div', 'flex items-center justify-between text-[8.5px]');
    quineHdr.append(
      el('span', 'text-purple-300 font-semibold uppercase', 'Quine 5-Mode Fill & Inverse Matrix'),
      el('span', 'text-slate-400 tabular-nums', 'QuineA ↔ QuineB')
    );
    const quineModeBtns = el('div', 'flex flex-wrap gap-1');
    const modeShortLabels: Array<[QuineFillOrderMode, string]> = [
      ['sequential', 'Seq'],
      ['forwardAlternating', 'FwdAlt'],
      ['inverseMirror', 'InvMir'],
      ['inverseMirrorInverse', 'InvMir²'],
      ['inverseOfInversedForward', 'Tail→0'],
    ];
    modeShortLabels.forEach(([mKey, mLbl]) => {
      const b = el(
        'button',
        'px-1.5 py-0.5 rounded bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 text-[8px] font-semibold whitespace-nowrap shrink-0',
        mLbl
      );
      b.type = 'button';
      b.dataset.qmode = mKey;
      b.addEventListener('click', () => {
        setMasterSyncParams({ fillOrderMode: mKey }, false);
        const modeSelEl = document.getElementById('ult-mode-select') as HTMLSelectElement | null;
        if (modeSelEl) modeSelEl.value = mKey;
        globalQuineCluster.syncCluster({ sourceEvent: `QUINE_MODE_${mKey}` });
        renderQuineRows();
      });
      quineModeBtns.appendChild(b);
    });

    const quineRowsBox = el('div', 'bg-slate-950 border border-slate-800 rounded p-1.5 space-y-1 text-[8px] tabular-nums max-h-28 overflow-y-auto custom-scroll');
    quineRowsBox.id = 'ult-quine-rows-box';
    quineBox.append(quineHdr, quineModeBtns, quineRowsBox);

    // C. 4-Qubit Pauli-X Unitary Phase Torus & Basis Distribution
    const pauliBox = el('div', 'pt-2 border-t border-slate-800 space-y-1.5');
    const pauliHdr = el('div', 'flex items-center justify-between text-[8.5px]');
    const pauliThetaLbl = el('span', 'text-emerald-300 tabular-nums', 'θ = 0.000 rad · P(|1111⟩) = 0.00%');
    pauliThetaLbl.id = 'ult-pauli-readout';
    pauliHdr.append(
      el('span', 'text-emerald-300 font-semibold uppercase', 'Pauli-X |0101⟩ ↔ |1111⟩'),
      pauliThetaLbl
    );

    const pauliControls = el('div', 'flex items-center gap-1 flex-wrap');
    for (let q = 0; q < 4; q++) {
      const qb = el(
        'button',
        'px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[8px] font-semibold whitespace-nowrap shrink-0',
        `Q${q}:${globalPauliXEngine.activeGates[q] ? 'X' : 'I'}`
      );
      qb.type = 'button';
      qb.dataset.qidx = String(q);
      qb.addEventListener('click', () => {
        const snap = globalPauliXEngine.toggleGate(q);
        qb.textContent = `Q${q}:${snap.activeGates[q] ? 'X' : 'I'}`;
        renderPauliVisualizer();
      });
      pauliControls.appendChild(qb);
    }

    const snapPiHalf = el('button', 'px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 text-[8px] font-semibold whitespace-nowrap shrink-0', 'π/2');
    snapPiHalf.type = 'button';
    snapPiHalf.addEventListener('click', () => {
      globalPauliXEngine.setTheta(Math.PI / 2);
      renderPauliVisualizer();
    });

    const snapPi = el('button', 'px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/40 text-[8px] font-semibold whitespace-nowrap shrink-0', 'π TARGET');
    snapPi.type = 'button';
    snapPi.addEventListener('click', () => {
      globalPauliXEngine.setTheta(Math.PI);
      renderPauliVisualizer();
    });

    const stepPauli = el('button', 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 text-[8px] font-semibold whitespace-nowrap shrink-0', 'STEP');
    stepPauli.type = 'button';
    stepPauli.addEventListener('click', () => {
      globalPauliXEngine.stepFromMaster();
      renderPauliVisualizer();
    });

    pauliControls.append(snapPiHalf, snapPi, stepPauli);

    const pauliCanvas = el('canvas', 'w-full h-24 rounded bg-slate-950 border border-slate-800 block') as HTMLCanvasElement;
    pauliCanvas.id = 'ult-pauli-torus-canvas';
    pauliCanvas.width = 320;
    pauliCanvas.height = 96;
    pauliCanvasCtx = pauliCanvas.getContext('2d');

    const basisStrip = el('div', 'grid grid-cols-8 gap-0.5 text-[7px] tabular-nums');
    basisStrip.id = 'ult-pauli-basis-strip';
    pauliBox.append(pauliHdr, pauliControls, pauliCanvas, basisStrip);

    // D. Palindromic Pi-Tail (0x5 <-> 0xA) + 58-Bit Weyl-Hermite-Gödel + Cassini-Binet F(5520)
    const specBox = el('div', 'pt-2 border-t border-slate-800 space-y-1');
    specBox.append(el('div', 'text-amber-300 font-semibold uppercase text-[8.5px]', 'Dual-Endian Pi-Tail · 58-Bit Weyl-Gödel · Cassini F(5520)'));
    const specGrid = el('div', 'grid grid-cols-2 gap-1 bg-slate-950 border border-slate-800 rounded p-2 text-[8px] tabular-nums');
    specGrid.id = 'ult-spectral-summary';
    specBox.appendChild(specGrid);

    // E. Chudnovsky Pi + S(n) Pico->Nano Straddle & SAMD 5-Language Codec
    const samdBox = el('div', 'pt-2 border-t border-slate-800 space-y-1.5');
    samdBox.append(el('div', 'text-cyan-300 font-semibold uppercase text-[8.5px]', 'Chudnovsky π · S(n) Pico→Nano · SAMD 5-Lang Codec'));
    const samdInputRow = el('div', 'flex gap-1');
    const samdInput = el('input', 'flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[8.5px] text-slate-100 outline-none') as HTMLInputElement;
    samdInput.id = 'ult-samd-input';
    samdInput.value = 'HAMK-100|0101';
    const samdLangSel = el('select', 'bg-slate-950 border border-slate-700 rounded px-1 py-1 text-[8.5px] text-purple-200 outline-none') as HTMLSelectElement;
    (['RUNIC', 'DECIMAL_CUBIC', 'GEOMETRIC', 'KET_QUBIT', 'LATIN_HEX'] as SamdLanguageKey[]).forEach((lk) => {
      const opt = el('option', undefined, lk) as HTMLOptionElement;
      opt.value = lk;
      samdLangSel.appendChild(opt);
    });
    const samdRunBtn = el('button', 'px-2 py-1 rounded bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-400/40 text-[8px] font-semibold whitespace-nowrap shrink-0', 'ENCODE');
    samdRunBtn.type = 'button';
    samdInputRow.append(samdInput, samdLangSel, samdRunBtn);

    const samdOut = el('div', 'bg-slate-950 border border-slate-800 rounded p-1.5 text-[8px] space-y-1 tabular-nums');
    samdOut.id = 'ult-samd-output';
    samdBox.append(samdInputRow, samdOut);

    // F. HAMK-100 Stage-2 100x100 -> 10 Golden Merkle-Crystalline Collapse + AMK-100 Architecture Diagram
    const crystalBox = el('div', 'pt-2 border-t border-slate-800 space-y-1.5');
    const crystalHdr = el('div', 'flex items-center justify-between text-[8.5px]');
    crystalHdr.append(
      el('span', 'text-amber-300 font-semibold uppercase', 'Stage-2 Crystal (100×100 → 10) & Inverses'),
      el('span', 'text-emerald-300 text-[7.5px]', 'mod (2⁶⁴−59)')
    );
    const crystalCtrlRow = el('div', 'flex gap-1');
    const crystalSeedInput = el('input', 'flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[8.5px] text-amber-200 outline-none') as HTMLInputElement;
    crystalSeedInput.value = 'GAIA_ULTIMATE';
    const crystalBtn = el('button', 'px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 border border-amber-400/45 text-[8px] font-semibold whitespace-nowrap shrink-0', 'COLLAPSE 10K');
    crystalBtn.type = 'button';
    crystalCtrlRow.append(crystalSeedInput, crystalBtn);

    const crystalReadout = el('div', 'bg-slate-950 border border-slate-800 rounded p-1.5 text-[8px] space-y-1 tabular-nums max-h-40 overflow-y-auto custom-scroll');
    crystalReadout.id = 'ult-crystal-readout';

    const diagramWrap = el('div', 'rounded border border-slate-800 bg-slate-950 p-1.5 space-y-1');
    const diagramImg = el('img', 'w-full h-auto rounded object-contain border border-slate-800/80') as HTMLImageElement;
    diagramImg.src = '/assets/aistudio/mermaid-diagram_fcd50c6a.png';
    diagramImg.alt = 'AMK-100 Kernel 10-Pillar Architecture Diagram';
    diagramImg.referrerPolicy = 'no-referrer';
    diagramImg.onerror = () => {
      diagramImg.classList.add('hidden');
    };
    diagramWrap.append(
      el('div', 'text-[7.5px] text-slate-400', 'AMK-100 Kernel 10-Pillar Architecture'),
      diagramImg
    );

    crystalBox.append(crystalHdr, crystalCtrlRow, crystalReadout, diagramWrap);

    studio.append(studioHdr, rechartsHost, quineBox, pauliBox, specBox, samdBox, crystalBox);
    tabMath.prepend(studio);

    samdRunBtn.addEventListener('click', () => renderSamdAndStraddle());
    samdLangSel.addEventListener('change', () => renderSamdAndStraddle());
    crystalBtn.addEventListener('click', () => {
      globalStage2CrystalEngine.executeStage2Collapse(crystalSeedInput.value.trim() || 'GAIA_ULTIMATE');
      renderStage2Crystal();
    });
  }

  // =========================================================================
  // RENDER HELPERS
  // =========================================================================

  function renderSyncBar(): void {
    const st = getMasterSyncState();
    const fwdSwatch = document.getElementById('ult-fwd-swatch');
    const invSwatch = document.getElementById('ult-inv-swatch');
    const metaEl = document.getElementById('ult-meta-readout');
    const timeEl = document.getElementById('ult-time-readout');
    const modeSel = document.getElementById('ult-mode-select') as HTMLSelectElement | null;
    const speedSel = document.getElementById('ult-speed-select') as HTMLSelectElement | null;

    if (fwdSwatch) fwdSwatch.style.background = st.gradientFill;
    if (invSwatch) invSwatch.style.background = st.inverseGradientFill;
    if (metaEl) metaEl.textContent = `${st.emo} (${st.meta})`;
    if (timeEl) {
      timeEl.textContent = `t=${st.simTimeSec.toFixed(1)}s · H=${st.h}°/${st.invH}° · ${st.hex}`;
    }
    if (modeSel && modeSel.value !== st.fillOrderMode) modeSel.value = st.fillOrderMode;
    if (speedSel && speedSel.value !== String(st.speedMultiplier)) speedSel.value = String(st.speedMultiplier);
  }

  function renderSprocketStrips(): void {
    const snap = globalCeeraraEngine.snapshot();
    const fwdStrip = document.getElementById('ult-sprocket-fwd-strip');
    const invStrip = document.getElementById('ult-sprocket-inv-strip');
    if (fwdStrip) {
      fwdStrip.replaceChildren();
      snap.sprocketForward.slice(-10).forEach((n) => {
        const chip = el('button', 'flex-1 h-full rounded-[2px] border border-white/20 cursor-pointer');
        chip.type = 'button';
        chip.style.background = n.gradientFill;
        chip.title = `${n.emo} | H:${n.hue}° | Click to apply URL params`;
        chip.addEventListener('click', () => applyLinkGradientToCss(n.linkHref, true));
        fwdStrip.appendChild(chip);
      });
    }
    if (invStrip) {
      invStrip.replaceChildren();
      snap.inverseSump.slice(-10).forEach((n) => {
        const chip = el('button', 'flex-1 h-full rounded-[2px] border border-white/20 cursor-pointer');
        chip.type = 'button';
        chip.style.background = n.inverseGradientFill;
        chip.title = `INV H:${n.inverseHue}° | Click to apply URL params`;
        chip.addEventListener('click', () => applyLinkGradientToCss(n.linkHref, true));
        invStrip.appendChild(chip);
      });
    }
  }

  function renderQuineRows(): void {
    const box = document.getElementById('ult-quine-rows-box');
    if (!box) return;
    const master = getMasterSyncState();
    const tele = globalQuineCluster.getTelemetry();
    const suite = tele.portMatchSuite;

    let rows: QuineFilledPortRow[] = suite.filledContentTable;
    if (master.fillOrderMode === 'forwardAlternating') rows = suite.forwardAlternating.filledContentTable;
    else if (master.fillOrderMode === 'inverseMirror') rows = suite.inverseMirror.filledContentTable;
    else if (master.fillOrderMode === 'inverseMirrorInverse') rows = suite.inverseMirrorInverse.filledContentTable;
    else if (master.fillOrderMode === 'inverseOfInversedForward') rows = suite.inverseOfInversedForward.filledContentTable;

    // Highlight active mode button
    document.querySelectorAll<HTMLButtonElement>('#ultimate-graphing-studio-card [data-qmode]').forEach((btn) => {
      const isAct = btn.dataset.qmode === master.fillOrderMode;
      btn.classList.toggle('border-cyan-400', isAct);
      btn.classList.toggle('text-cyan-200', isAct);
      btn.classList.toggle('bg-cyan-500/20', isAct);
    });

    box.replaceChildren();
    rows.forEach((r) => {
      const line = el('div', 'flex items-center justify-between gap-1.5 border-b border-slate-900 pb-0.5 last:border-b-0');
      const left = el('div', 'flex items-center gap-1.5 min-w-0');
      const dot = el('span', 'inline-block w-2 h-2 rounded-sm shrink-0');
      dot.style.background = r.hslGradient;
      left.append(dot, el('span', 'text-slate-200 truncate', `P${r.port} → Slot ${r.alignedPosition} (${r.fillOrder})`));
      const right = el('span', r.lockStatus === 'green' ? 'text-emerald-300 shrink-0' : 'text-rose-300 shrink-0', `${r.lockStatus.toUpperCase()} ${r.percentile}%`);
      line.append(left, right);
      box.appendChild(line);
    });
  }

  function renderPauliVisualizer(): void {
    const snap = globalPauliXEngine.recompute();
    const master = getMasterSyncState();
    const lbl = document.getElementById('ult-pauli-readout');
    if (lbl) {
      lbl.textContent = `θ = ${snap.theta.toFixed(3)} · P(|1111⟩) = ${(snap.p1111 * 100).toFixed(1)}%`;
    }

    if (pauliCanvasCtx) {
      const w = 320;
      const h = 96;
      const ctx = pauliCanvasCtx;
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, h);

      // Phase grid
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();

      // Plot |0101> (fwd hex) vs |1111> (inv hue) phase torus ribbon
      const points = 64;
      ctx.strokeStyle = master.hex || '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        const u = (i / points) * Math.PI * 2;
        const x = (i / points) * w;
        const y = h * 0.5 - Math.sin(u + snap.theta) * (h * 0.34) * Math.cos(snap.theta * 0.5);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = `hsl(${master.invH}, 85%, 60%)`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        const u = (i / points) * Math.PI * 2;
        const x = (i / points) * w;
        const y = h * 0.5 - Math.cos(u - snap.theta) * (h * 0.36) * (0.25 + snap.p1111 * 0.75);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    const basisStrip = document.getElementById('ult-pauli-basis-strip');
    if (basisStrip) {
      basisStrip.replaceChildren();
      snap.states.forEach((st) => {
        const cell = el('div', 'bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-center');
        const highlight = st.index === 0b0101 || st.index === 0b1111;
        cell.append(
          el('div', highlight ? 'text-amber-300 font-bold' : 'text-slate-400', st.ket.slice(1, 5)),
          el('div', st.prob > 0.01 ? 'text-emerald-300' : 'text-slate-600', `${Math.round(st.prob * 100)}%`)
        );
        basisStrip.appendChild(cell);
      });
    }
  }

  function renderSpectralSummary(): void {
    const grid = document.getElementById('ult-spectral-summary');
    if (!grid) return;
    const master = getMasterSyncState();
    const piTail = computePalindromicPiTail();
    const net = computeNetworkTiming(master.simTimeSec);
    const weyl = heisenbergVonNeumannEvolve(0.04, 4, master.godelActive, master.simTimeSec * 0.1, 180);
    const fib = verifyCassiniBinetFibonacci(5520);

    grid.replaceChildren();
    const entries: Array<[string, string, string]> = [
      ['0x5 ^ 0xA XOR', `${piTail.complementXor} · Z=${piTail.zParityInvariant}`, 'text-emerald-300'],
      ['Pico→Tick Wave', `${net.ticks.toFixed(1)} tks · ${net.distanceKm.toFixed(0)} km`, 'text-cyan-300'],
      ['Weyl–Gödel O(t)', `${weyl.expectationOt.toFixed(4)} (${weyl.strangeLoops} loops)`, 'text-amber-300'],
      ['Cassini F(5520)', `${fib.cassiniIdentityExact ? 'EXACT ±1' : 'DRIFT'} · ${fib.cassiniBinetErrorSci}`, 'text-purple-300'],
    ];
    entries.forEach(([k, v, cls]) => {
      const box = el('div', 'space-y-0.5');
      box.append(el('div', 'text-slate-500 text-[7.5px]', k), el('div', cls, v));
      grid.appendChild(box);
    });
  }

  function renderSamdAndStraddle(): void {
    const out = document.getElementById('ult-samd-output');
    const txtEl = document.getElementById('ult-samd-input') as HTMLInputElement | null;
    const langSel = out?.parentElement?.querySelector('select') as HTMLSelectElement | null;
    if (!out) return;

    if (!cachedPiDigits) {
      cachedPiDigits = computeChudnovskyPi(120).piDigitsOnly;
    }
    const rawText = txtEl?.value || 'HAMK-100|0101';
    const langKey = (langSel?.value as SamdLanguageKey) || 'RUNIC';
    const encoded = encodeSpaceAsData(rawText, langKey, cachedPiDigits);
    const decoded = decodeSpaceAsData(encoded.encodedStream);
    const s1 = evaluatePicoNanoStraddle(1, cachedPiDigits);

    out.replaceChildren();
    out.append(
      el('div', 'text-cyan-200 truncate', `Stream (${langKey}): ${encoded.records.map((r) => r.tokenPair).join('')}`),
      el(
        'div',
        decoded === rawText ? 'text-emerald-300' : 'text-rose-300',
        `Roundtrip: "${decoded}" (${decoded === rawText ? 'EXACT 1:1' : 'MISMATCH'}) · Quanta=${encoded.totalSpaceQuanta}`
      ),
      el(
        'div',
        'text-amber-200',
        `S(1) Straddle: ${s1.nanoToPicoWindow} · ${s1.scaleTag} · π[1..12]=3.${cachedPiDigits.slice(1, 13)}`
      )
    );
  }

  function renderStage2Crystal(): void {
    const out = document.getElementById('ult-crystal-readout');
    if (!out) return;
    const rep = globalStage2CrystalEngine.getLatestReport();
    out.replaceChildren();
    out.append(
      el('div', 'text-amber-200 font-semibold truncate', `Crystal Root: ${rep.goldenMerkleCrystallineRoot.slice(0, 28)}…`),
      el(
        'div',
        'text-emerald-300',
        `${rep.dimensions.totalMatrixSteps.toLocaleString()} cells → ${rep.stagesAndInverses.length} stages · GCD=${rep.commonDenominatorSynthesis.mathematicalGcd} · ΔE=${rep.commonDenominatorSynthesis.totalResidualDeltaEnergy.toLocaleString()}`
      )
    );
    rep.stagesAndInverses.slice(0, 10).forEach((st) => {
      out.append(
        el(
          'div',
          'text-slate-300 flex justify-between gap-1 border-t border-slate-900 pt-0.5',
          `S${st.stageIndex} [D${st.domainRange[0]}..${st.domainRange[1]}] S=${st.state64Hex.slice(0, 10)} · Inv mod P=${st.inverseVerificationModP}`
        )
      );
    });
  }

  // Initial render pass
  renderSyncBar();
  renderSprocketStrips();
  renderQuineRows();
  renderPauliVisualizer();
  renderSpectralSummary();
  renderSamdAndStraddle();
  renderStage2Crystal();

  // Throttled live sync listener
  let lastUiUpdate = 0;
  window.addEventListener('gaia-ultimate-sync', () => {
    const now = performance.now();
    renderSyncBar();
    if (now - lastUiUpdate > 240) {
      lastUiUpdate = now;
      renderSprocketStrips();
      renderPauliVisualizer();
      renderSpectralSummary();
    }
  });
  window.addEventListener('gaia-quine-cluster-updated', () => renderQuineRows());
  window.addEventListener('gaia-stage2-crystal-updated', () => renderStage2Crystal());
  window.addEventListener('gaia-ceerara-updated', () => renderSprocketStrips());
  void TELEMETRY_SCALAR;
}
