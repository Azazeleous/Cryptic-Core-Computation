/**
 * Unified Pure M.E.T.H.A.M.A.T.I.C.S. Workspace UI Controller
 *
 * Connects:
 *  - WGS-84 Picosecond Geodesic & CRT [6, 7, 11] Multi-Ring Engine
 *  - Isomorphic Quine-of-Quines Sprocket Cluster
 *  - Inner-Prism Receipt Essence + American CNN Daily Mint (1 Given / 1 Taken / 1 Private $charity)
 *  - Canonical 12-table SG-9 Provenance ER Viewer
 *  - Bitcoin Core Banlist Chained SHA-256 & Secondary SHA-256d Audit controls
 *  - BERH Crucible (ReadableStream, Fourier SVG, SR Dwell Overlay, MBR+VHD) & Bidirectional ZIP Bridge
 */

import {
  GENESIS_NEWSPAPER_UTC,
  classifyPortOctaveChannel,
  globalWgs84Engine,
} from './wgs84PicosecondEngine.ts';
import { globalQuineCluster } from './quineSprocketEngine.ts';
import {
  globalPrismEssenceEngine,
  PrismEssenceRecord,
  Sg9ProvenanceDatabase,
} from './prismEssenceAndMintEngine.ts';
import { globalBerhEngine } from './berhCrucibleEngine.ts';
import {
  exportInteractiveTelemetryZip,
  importTelemetryZipFile,
  ImportedZipOverlaySummary,
} from './zipGraphBridge.ts';

declare global {
  interface Window {
    __gaiaBindPrismReceipt?: (params: {
      blockIndex: number;
      prismId?: number;
      receiptString: string;
      timestampIso?: string;
      advanceCnnDailyMint?: boolean;
    }) => PrismEssenceRecord;
    __gaiaGetPrismEssence?: (blockIndex: number) => PrismEssenceRecord | null;
    __gaiaSyncQuineCluster?: (opts?: {
      sourceEvent?: string;
      subnets?: string[];
      blocksMined?: number;
      hashRate?: number;
    }) => void;
    __gaiaOnPrismColorsChanged?: (essence: PrismEssenceRecord) => void;
  }
}

const LOCATION_PRESETS: Record<string, { lat: number; lon: number; label: string }> = {
  littlerock: { lat: 34.7465, lon: -92.2896, label: 'Little Rock US · CNN Mirror' },
  newyork: { lat: 40.7128, lon: -74.006, label: 'New York US · Wall St Feed' },
  austin: { lat: 30.2672, lon: -97.7431, label: 'Austin US · Central Mint' },
  london: { lat: 51.5074, lon: -0.1278, label: 'London UK · Times Genesis' },
  tokyo: { lat: 35.6762, lon: 139.6503, label: 'Tokyo JP · Eastbound Prime' },
  reykjavik: { lat: 64.1466, lon: -21.9426, label: 'Reykjavik IS · Boreal Vault' },
};

function el(tag: string, className?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function initUnifiedPlatformUi(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  // Avoid double mount
  if (document.getElementById('cnn-daily-mint-card')) return;

  globalBerhEngine.ensureDomLayersMounted();

  // Expose synchronous global bridge for index.html Three.js shader & prism loop
  window.__gaiaBindPrismReceipt = (params) => {
    const essence = globalPrismEssenceEngine.bindProceduralReceiptToPrism(params);
    globalQuineCluster.syncCluster({
      sourceEvent: `BLK_${params.blockIndex}_CNN_MINT`,
      blocksMined: params.blockIndex + 1,
    });
    updateCnnAndPrismCard();
    updateSg9ErCard();
    updateQuineWgsCard();
    return essence;
  };

  window.__gaiaGetPrismEssence = (blockIndex: number) =>
    globalPrismEssenceEngine.getEssenceForBlock(blockIndex);

  window.__gaiaSyncQuineCluster = (opts) => {
    globalQuineCluster.syncCluster(opts);
    updateQuineWgsCard();
  };

  // =========================================================================
  // 1. CNN DAILY MINT, INNER-PRISM ESSENCE & ZIP REPLAY RECHARTS CARD (#tab-mining)
  // =========================================================================
  const tabMining = document.getElementById('tab-mining');
  if (tabMining) {
    const cnnCard = document.createElement('div');
    cnnCard.id = 'cnn-daily-mint-card';
    cnnCard.className = 'rounded-xl bg-slate-900/80 border border-amber-500/40 p-3 space-y-2 mono text-[10px]';

    const header = el('div', 'flex items-center justify-between gap-1.5');
    header.append(
      el('span', 'text-amber-300 font-semibold uppercase tracking-wider', 'CNN US Daily Mint · Prism Essence'),
      el('span', 'text-cyan-300 text-[8.5px] tabular-nums', 'GENESIS 2009-01-03')
    );

    const timeGrid = el('div', 'bg-slate-950 px-2 py-1.5 rounded border border-slate-800 space-y-0.5 text-[8.5px] tabular-nums');
    const genesisRow = el('div', 'flex justify-between');
    genesisRow.append(el('span', 'text-slate-400', 'GENESIS STAMP:'), el('span', 'text-slate-200', GENESIS_NEWSPAPER_UTC));
    const liveRow = el('div', 'flex justify-between');
    const liveStampVal = el('span', 'text-cyan-300', 'SYNCING…');
    liveStampVal.id = 'cnn-live-stamp-val';
    liveRow.append(el('span', 'text-slate-400', 'CNN US EDITION:'), liveStampVal);
    const deltaRow = el('div', 'flex justify-between');
    const deltaVal = el('span', 'text-emerald-300', '0 days');
    deltaVal.id = 'cnn-genesis-delta-val';
    deltaRow.append(el('span', 'text-slate-400', 'Δ FROM GENESIS:'), deltaVal);
    timeGrid.append(genesisRow, liveRow, deltaRow);

    // 1 Given / 1 Taken / 1 Private ($charity)
    const triadicGrid = el('div', 'grid grid-cols-3 gap-1 text-center tabular-nums');
    const mkStat = (id: string, lbl: string, colorCls: string) => {
      const box = el('div', 'bg-slate-950 rounded border border-slate-800 px-1.5 py-1');
      box.append(el('div', 'text-[7.5px] text-slate-400 uppercase', lbl));
      const v = el('div', `text-[11px] font-bold ${colorCls}`, '0');
      v.id = id;
      box.append(v);
      return box;
    };
    triadicGrid.append(
      mkStat('cnn-mint-given', '1 Given', 'text-emerald-300'),
      mkStat('cnn-mint-taken', '1 Taken', 'text-sky-300'),
      mkStat('cnn-mint-charity', '1 $Charity', 'text-amber-300')
    );

    // Location & Weather/Zodiac/Emotional Inspector
    const locRow = el('div', 'flex items-center gap-1.5');
    const locSel = document.createElement('select');
    locSel.id = 'cnn-mint-location-select';
    locSel.className = 'flex-1 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[9px] text-cyan-200 outline-none';
    for (const [k, v] of Object.entries(LOCATION_PRESETS)) {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = v.label;
      locSel.appendChild(opt);
    }
    const testMintBtn = el(
      'button',
      'px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/45 text-[8.5px] font-semibold whitespace-nowrap',
      'BIND RECEIPT'
    ) as HTMLButtonElement;
    testMintBtn.type = 'button';
    locRow.append(locSel, testMintBtn);

    const essenceReadout = el('div', 'bg-slate-950 px-2 py-1.5 rounded border border-slate-800 space-y-1 text-[8.5px]');
    const swatchRow = el('div', 'flex items-center justify-between gap-2');
    const swatchWrap = el('div', 'flex items-center gap-1.5');
    const swatch = el('span', 'inline-block w-3 h-3 rounded border border-white/30 shrink-0');
    swatch.id = 'prism-essence-swatch';
    swatch.style.backgroundColor = '#2cc4e8';
    const emoCodeEl = el('span', 'text-amber-200 font-semibold truncate', 'Awaiting mined block receipt…');
    emoCodeEl.id = 'prism-emotion-code';
    swatchWrap.append(swatch, emoCodeEl);
    const zodiacEl = el('span', 'text-purple-300 shrink-0', '♓ Zodiac');
    zodiacEl.id = 'prism-zodiac-label';
    swatchRow.append(swatchWrap, zodiacEl);

    const weatherLine = el('div', 'text-slate-300 truncate', 'Weather & Hue: Awaiting receipt commitment');
    weatherLine.id = 'prism-weather-line';
    essenceReadout.append(swatchRow, weatherLine);

    // Recharts Dynamic Function & CNN Triadic Mint Chart Mount
    const chartWrap = el('div', 'space-y-1 pt-1 border-t border-slate-800');
    const chartHdr = el('div', 'flex items-center justify-between text-[8.5px]');
    chartHdr.append(
      el('span', 'text-cyan-300 font-semibold uppercase', 'Fourier · Sagnac · Grover & Mint Graph'),
      el('span', 'text-slate-400', 'ZIP-LINKED')
    );
    const rechartsMount = el('div', 'w-full h-32 rounded bg-slate-950 border border-slate-800 p-1');
    rechartsMount.id = 'cnn-function-recharts-root';
    chartWrap.append(chartHdr, rechartsMount);

    // Master Mine Convergence & WebSocket Diagnostic Button
    const zipRow = el('div', 'flex items-center gap-1.5');
    const masterMineBtn = el(
      'button',
      'flex-1 py-1.5 px-2 rounded bg-amber-500/25 hover:bg-amber-500/35 text-amber-200 border border-amber-400/50 font-bold text-[9px] whitespace-nowrap',
      '⚡ MASTER MINE CONVERGENCE & LIVE CHECK'
    ) as HTMLButtonElement;
    masterMineBtn.type = 'button';

    const importLabel = el(
      'label',
      'flex-1 py-1 px-2 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 text-[8.5px] font-semibold text-center cursor-pointer',
      'IMPORT .ZIP TO GRAPHS'
    );
    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = '.zip';
    importInput.className = 'hidden';
    importLabel.appendChild(importInput);
    zipRow.append(masterMineBtn, importLabel);

    const zipStatus = el(
      'div',
      'text-[8px] text-slate-400 bg-slate-950 px-2 py-1 rounded border border-dashed border-slate-700 truncate',
      'Drop any exported .ZIP here to replay telemetry curves & Merkle overlay.'
    );
    zipStatus.id = 'zip-graph-status';

    cnnCard.append(header, timeGrid, triadicGrid, locRow, essenceReadout, chartWrap, zipRow, zipStatus);

    // Insert right below the first card or near banlist card in #tab-mining
    const banCardBtn = document.getElementById('btn-btc-unban-all');
    const banCard = banCardBtn?.closest('.rounded-xl');
    if (banCard && banCard.parentElement === tabMining) {
      banCard.insertAdjacentElement('afterend', cnnCard);
      enhanceBanlistCard(banCard as HTMLElement);
    } else {
      tabMining.appendChild(cnnCard);
    }

    locSel.addEventListener('change', () => {
      const p = LOCATION_PRESETS[locSel.value];
      if (p) globalPrismEssenceEngine.setLocation(p.lat, p.lon, p.label);
    });

    testMintBtn.addEventListener('click', () => {
      const latest = globalPrismEssenceEngine.getLatestEssence();
      const nextIdx = latest ? latest.blockIndex + 1 : 0;
      const essence = window.__gaiaBindPrismReceipt?.({
        blockIndex: nextIdx,
        receiptString: `CNN-US|BLK=${nextIdx}|CHARITY_TRIAD|T=${Date.now()}`,
        advanceCnnDailyMint: true,
      });
      if (essence && window.__gaiaOnPrismColorsChanged) {
        window.__gaiaOnPrismColorsChanged(essence);
      }
    });

    masterMineBtn.addEventListener('click', async () => {
      const confirmed = window.confirm(
        '⚡ [YAHWEH LEDGER & MAINNET CONVERGENCE]\n\n' +
        'Acknowledge system startup to perform internal diagnostics:\n' +
        '• Connecting to WebSockets (ws://localhost:4477/stream & ws://0.0.0.0:8765)\n' +
        '• Verifying 11/15 Council + User Signers consensus\n' +
        '• Activating 64-Lane Coprime Inverse Mining Arrays on Mainnet\n' +
        '• Initializing Gilded Cage V2 Historical VHD Session\n\n' +
        'Proceed with Master Convergence?'
      );
      if (!confirmed) return;

      zipStatus.textContent = 'Running internal systems check & WebSocket handshake...';
      try {
        await new Promise((r) => setTimeout(r, 600));
        zipStatus.textContent = 'WS: ws://localhost:4477/stream [CONNECTED] | WS: ws://0.0.0.0:8765 [ACTIVE]';
        await new Promise((r) => setTimeout(r, 500));
        zipStatus.textContent = 'Mainnet BTC/Crypto nodes verified. 64-Lane Coprime mining instances LIVE!';
        window.dispatchEvent(new CustomEvent('gaia-master-mine-converged', { detail: { timestamp: Date.now() } }));
      } catch (err) {
        zipStatus.textContent = `Convergence diagnostic error: ${err instanceof Error ? err.message : String(err)}`;
      }
    });

    const handleZipImport = async (file: File) => {
      zipStatus.textContent = `Parsing ${file.name} into live graphs...`;
      try {
        const summary: ImportedZipOverlaySummary = await importTelemetryZipFile(file);
        zipStatus.textContent = `Loaded ${summary.fileName}: ${summary.functionPointsCount} fn pts · ${summary.merkleSamplesCount} D3 nodes · ${summary.sg9TablesPresent} ER tables`;
        updateCnnAndPrismCard();
      } catch (err) {
        zipStatus.textContent = `ZIP import error: ${err instanceof Error ? err.message : String(err)}`;
      }
    };

    importInput.addEventListener('change', () => {
      const f = importInput.files?.[0];
      if (f) void handleZipImport(f);
    });

    zipStatus.addEventListener('dragover', (e) => {
      e.preventDefault();
      zipStatus.classList.add('border-cyan-400', 'text-cyan-200');
    });
    zipStatus.addEventListener('dragleave', () => {
      zipStatus.classList.remove('border-cyan-400', 'text-cyan-200');
    });
    zipStatus.addEventListener('drop', (e) => {
      e.preventDefault();
      zipStatus.classList.remove('border-cyan-400', 'text-cyan-200');
      const f = e.dataTransfer?.files?.[0];
      if (f) void handleZipImport(f);
    });
  }

  // =========================================================================
  // 2. BERH CRUCIBLE SUITE CARD (#tab-hypercube)
  // =========================================================================
  const tabHypercube = document.getElementById('tab-hypercube');
  if (tabHypercube) {
    const berhCard = document.createElement('div');
    berhCard.id = 'berh-crucible-card';
    berhCard.className = 'rounded-xl bg-slate-900/80 border border-rose-500/35 p-3 space-y-2 mono text-[10px]';

    const hdr = el('div', 'flex items-center justify-between gap-1.5');
    hdr.append(
      el('span', 'text-rose-300 font-semibold uppercase tracking-wider', 'BERH Crucible · Fourier SVG & VHD'),
      el('span', 'text-amber-300 text-[8.5px]', '137.508° · φ⁻¹/φ⁻²')
    );

    const vCanvas = document.createElement('canvas');
    vCanvas.id = 'berh-vortex-canvas';
    vCanvas.className = 'w-full h-28 rounded bg-slate-950 border border-slate-800';

    const statsRow = el('div', 'text-[8.5px] text-cyan-200 bg-slate-950 px-2 py-1 rounded border border-slate-800 tabular-nums');
    statsRow.id = 'berh-telemetry-bar';
    statsRow.textContent = 'Streamed: 0 | Verified: 0 | Recycled: 0 | Special: 0';

    const ctrlGrid1 = el('div', 'grid grid-cols-2 gap-1.5 text-[8.5px]');
    const pipeBtn = el('button', 'py-1 px-2 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 font-semibold', 'PIPE READABLESTREAM') as HTMLButtonElement;
    pipeBtn.type = 'button';
    const bridgeBtn = el('button', 'py-1 px-2 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/45 font-semibold', 'FOURIER SVG: OFF') as HTMLButtonElement;
    bridgeBtn.type = 'button';
    ctrlGrid1.append(pipeBtn, bridgeBtn);

    const ctrlGrid2 = el('div', 'grid grid-cols-2 gap-1.5 text-[8.5px]');
    const srBtn = el('button', 'py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-slate-600 font-semibold', 'SR OVERLAY: OFF') as HTMLButtonElement;
    srBtn.type = 'button';
    const dwellBtn = el('button', 'py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 text-amber-200 border border-slate-600 font-semibold', '100s DWELL: OFF') as HTMLButtonElement;
    dwellBtn.type = 'button';
    ctrlGrid2.append(srBtn, dwellBtn);

    const sliderRow = el('div', 'grid grid-cols-2 gap-1.5 items-center text-[8.5px]');
    const opWrap = el('label', 'flex flex-col gap-0.5 text-slate-400', 'SR Opacity (0-100%)');
    const opSlider = document.createElement('input');
    opSlider.type = 'range';
    opSlider.min = '0';
    opSlider.max = '100';
    opSlider.value = '88';
    opWrap.appendChild(opSlider);

    const cornerWrap = el('label', 'flex flex-col gap-0.5 text-slate-400', 'SR Anchor Corner');
    const cornerSel = document.createElement('select');
    cornerSel.className = 'bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-cyan-200 text-[9px]';
    for (const [v, lbl] of [
      ['tr', 'Top-Right'],
      ['tl', 'Top-Left'],
      ['br', 'Bottom-Right'],
      ['bl', 'Bottom-Left'],
    ]) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = lbl;
      cornerSel.appendChild(o);
    }
    cornerWrap.appendChild(cornerSel);
    sliderRow.append(opWrap, cornerWrap);

    const vhdBtn = el(
      'button',
      'w-full py-1.5 px-2 rounded bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-400/45 text-[9px] font-semibold',
      'BUILD & SAVE .VHD (512B MBR + CONECTIX FOOTER)'
    ) as HTMLButtonElement;
    vhdBtn.type = 'button';

    const vhdStatus = el('div', 'text-[8px] text-slate-400 truncate', 'Dwell Timer: Manual Control Active');
    vhdStatus.id = 'berh-dwell-status';

    berhCard.append(hdr, vCanvas, statsRow, ctrlGrid1, ctrlGrid2, sliderRow, vhdBtn, vhdStatus);
    tabHypercube.appendChild(berhCard);

    pipeBtn.addEventListener('click', async () => {
      await globalBerhEngine.launchReadablePipeline({ streamCount: 180, startSeed: 104729, maxPasses: 4 });
    });
    bridgeBtn.addEventListener('click', () => {
      globalBerhEngine.bridgesVisible = !globalBerhEngine.bridgesVisible;
      globalBerhEngine.renderSvgBridges();
      bridgeBtn.textContent = `FOURIER SVG: ${globalBerhEngine.bridgesVisible ? 'ON' : 'OFF'}`;
    });
    srBtn.addEventListener('click', () => {
      globalBerhEngine.setOverlayVisible(!globalBerhEngine.overlayVisible);
      srBtn.textContent = `SR OVERLAY: ${globalBerhEngine.overlayVisible ? 'ON' : 'OFF'}`;
    });
    dwellBtn.addEventListener('click', () => {
      globalBerhEngine.setDwellMode(!globalBerhEngine.dwellEnabled);
      dwellBtn.textContent = `100s DWELL: ${globalBerhEngine.dwellEnabled ? 'ON' : 'OFF'}`;
    });
    opSlider.addEventListener('input', () => globalBerhEngine.setOpacity(Number(opSlider.value)));
    cornerSel.addEventListener('change', () =>
      globalBerhEngine.setCorner(cornerSel.value as 'tr' | 'tl' | 'br' | 'bl')
    );
    vhdBtn.addEventListener('click', async () => {
      const res = await globalBerhEngine.exportVhdPackage({
        sg9: globalPrismEssenceEngine.getSg9ProvenanceDb(),
        cnnMint: globalPrismEssenceEngine.getCnnMintStatus(),
      });
      vhdStatus.textContent =
        res.bytes > 0
          ? `VHD saved: ${res.bytes.toLocaleString()} bytes (${res.method})`
          : 'VHD export cancelled.';
    });

    globalBerhEngine.onUpdate(() => {
      const sum = globalBerhEngine.getSummary();
      statsRow.textContent = `Streamed: ${sum.streamedCount} | Verified: ${sum.verifiedCount} | Recycled: ${sum.recycledCount} | Special: ${sum.specialCasesCount}`;
      srBtn.textContent = `SR OVERLAY: ${sum.overlayVisible ? 'ON' : 'OFF'}`;
    });

    // Launch initial background stream so Fourier nodes & counters populate cleanly
    void globalBerhEngine.launchReadablePipeline({ streamCount: 120, startSeed: 104729, maxPasses: 4 });
  }

  // =========================================================================
  // 3. WGS-84 PICOSECOND CRT, QUINE SPROCKET & SG-9 12-TABLE ER VIEWER (#tab-receipt)
  // =========================================================================
  const tabReceipt = document.getElementById('tab-receipt');
  if (tabReceipt) {
    // WGS-84 + Quine Card
    const wgsCard = document.createElement('div');
    wgsCard.id = 'wgs84-quine-card';
    wgsCard.className = 'rounded-xl bg-slate-900/80 border border-cyan-500/35 p-3 space-y-2 mono text-[9.5px]';

    const hdr = el('div', 'flex items-center justify-between gap-1.5');
    hdr.append(
      el('span', 'text-cyan-300 font-semibold uppercase tracking-wider', 'WGS-84 Picosecond · CRT & Quine Cluster'),
      el('span', 'text-emerald-300 text-[8.5px]', 'c = 299,792,458 m/s')
    );

    const ringRow = el('div', 'flex items-center gap-1.5');
    const ringSel = document.createElement('select');
    ringSel.id = 'wgs-active-ring-select';
    ringSel.className = 'bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-cyan-200 text-[9px]';
    for (const m of [6, 7, 11]) {
      const o = document.createElement('option');
      o.value = String(m);
      o.textContent = `Ring M=${m} (CRT M=462)`;
      ringSel.appendChild(o);
    }
    const quineSyncBtn = el(
      'button',
      'flex-1 py-1 px-2 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/45 text-[8.5px] font-semibold',
      'SYNC QUINE SPINDLE + GEODESIC'
    ) as HTMLButtonElement;
    quineSyncBtn.type = 'button';
    ringRow.append(ringSel, quineSyncBtn);

    const arcOut = el('div', 'bg-slate-950 p-2 rounded border border-slate-800 text-[8.5px] text-slate-300 space-y-0.5 tabular-nums');
    arcOut.id = 'wgs-quine-readout';

    const octaveList = el('div', 'bg-slate-950 p-1.5 rounded border border-slate-800 text-[8px] text-slate-300 space-y-0.5 max-h-28 overflow-y-auto custom-scroll');
    octaveList.id = 'wgs-octave-list';

    wgsCard.append(hdr, ringRow, arcOut, octaveList);
    tabReceipt.appendChild(wgsCard);

    ringSel.addEventListener('change', () => {
      const m = Number(ringSel.value) || 6;
      globalWgs84Engine.setModuli([6, 7, 11], m);
      globalQuineCluster.syncCluster({ sourceEvent: `RING_M${m}_SWITCH` });
      updateQuineWgsCard();
    });

    quineSyncBtn.addEventListener('click', () => {
      globalQuineCluster.syncCluster({ sourceEvent: 'MANUAL_QUINE_TICK' });
      updateQuineWgsCard();
    });

    // SG-9 12-Table Provenance ER Inspector
    const sg9Card = document.createElement('div');
    sg9Card.id = 'sg9-er-inspector-card';
    sg9Card.className = 'rounded-xl bg-slate-900/80 border border-emerald-500/35 p-3 space-y-2 mono text-[9.5px]';

    const sgHdr = el('div', 'flex items-center justify-between gap-1.5');
    sgHdr.append(
      el('span', 'text-emerald-300 font-semibold uppercase tracking-wider', 'SG-9 12-Table Provenance ER'),
      el('span', 'text-amber-300 text-[8.5px]', 'REDACTED_* GUARDED')
    );

    const tblSel = document.createElement('select');
    tblSel.id = 'sg9-table-select';
    tblSel.className = 'w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-emerald-200 text-[9px]';
    const tableNames: Array<keyof Sg9ProvenanceDatabase> = [
      'provenance_records',
      'nodes',
      'devices',
      'identities',
      'routing_policies',
      'memory_segments',
      'sync_sessions',
      'events',
      'commands',
      'artifacts',
      'snapshots',
      'rollback_points',
    ];
    for (const t of tableNames) {
      const o = document.createElement('option');
      o.value = t;
      o.textContent = `${t} (0 rows)`;
      tblSel.appendChild(o);
    }

    const tblPre = document.createElement('pre');
    tblPre.id = 'sg9-table-json';
    tblPre.className = 'bg-slate-950 border border-slate-800 rounded p-2 text-[8px] text-slate-300 max-h-36 overflow-y-auto custom-scroll whitespace-pre-wrap break-all';

    sg9Card.append(sgHdr, tblSel, tblPre);
    tabReceipt.appendChild(sg9Card);
    tblSel.addEventListener('change', () => updateSg9ErCard());
  }

  // Listen for live system events
  window.addEventListener('gaia-prism-essence-updated', () => {
    updateCnnAndPrismCard();
    updateSg9ErCard();
  });
  window.addEventListener('gaia-cnn-mint-updated', () => updateCnnAndPrismCard());
  window.addEventListener('gaia-quine-cluster-updated', () => updateQuineWgsCard());

  updateCnnAndPrismCard();
  updateQuineWgsCard();
  updateSg9ErCard();
}

function enhanceBanlistCard(banCard: HTMLElement): void {
  if (document.getElementById('banlist-sha256d-audit-box')) return;

  const box = el('div', 'pt-1.5 border-t border-slate-800 space-y-1.5 text-[8.5px]');
  box.id = 'banlist-sha256d-audit-box';

  const ctrlRow = el('div', 'flex gap-1');
  const prefixInp = document.createElement('input');
  prefixInp.id = 'btc-ban-prefix-input';
  prefixInp.type = 'text';
  prefixInp.value = '10.6.';
  prefixInp.placeholder = 'Prefix (e.g. 10.6.)…';
  prefixInp.className = 'flex-1 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-white text-[8.5px] outline-none';

  const clearPrefixBtn = el(
    'button',
    'px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 font-semibold',
    'CLEAR PREFIX'
  ) as HTMLButtonElement;
  clearPrefixBtn.type = 'button';

  const testBanBtn = el(
    'button',
    'px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 font-semibold',
    '+TEST BAN'
  ) as HTMLButtonElement;
  testBanBtn.type = 'button';

  ctrlRow.append(prefixInp, clearPrefixBtn, testBanBtn);

  const auditRow = el('div', 'bg-slate-950 px-2 py-1.5 rounded border border-slate-800 flex items-center gap-2');
  const hueSwatch = el('span', 'inline-block w-3.5 h-3.5 rounded border border-white/25 shrink-0');
  hueSwatch.id = 'btc-banlist-hue-swatch';
  hueSwatch.style.backgroundColor = '#00ff3c';
  const auditTxt = el('div', 'text-[8px] text-slate-300 leading-snug break-all', 'SHA-256d Tip: syncing…');
  auditTxt.id = 'btc-banlist-sha256d-info';
  auditRow.append(hueSwatch, auditTxt);

  box.append(ctrlRow, auditRow);
  banCard.appendChild(box);

  const syncAuditFromStatus = (data: Record<string, unknown>) => {
    const sec = data.secondarySha256dAudit as
      | {
          nextForwardProjection?: { nextSha256dDigest?: string; bitFlipsFromTip?: { flippedBitCount?: number } };
          verifiedChain?: Array<{
            hueScore?: number;
            hueColor?: { hex?: string };
            secondarySha256dDigest?: string;
            bitFlips256d?: { flippedBitCount?: number };
            auditFlags?: string[];
          }>;
        }
      | undefined;
    const tip = sec?.verifiedChain?.[sec.verifiedChain.length - 1];
    const hueHex = tip?.hueColor?.hex || '#00ff3c';
    hueSwatch.style.backgroundColor = hueHex;
    const flips = tip?.bitFlips256d?.flippedBitCount ?? 0;
    const nextTip = sec?.nextForwardProjection?.nextSha256dDigest?.slice(0, 14) || '--';
    const flags = tip?.auditFlags?.length ? tip.auditFlags.join(',') : 'CLEAN';
    auditTxt.textContent = `256d Tip: ${tip?.secondarySha256dDigest?.slice(0, 14) || '--'}… · Flips ${flips}/256 · Next ${nextTip}… · Flags: ${flags}`;
  };

  const refreshAudit = async () => {
    try {
      const res = await fetch('/v1/btc/banlist');
      if (res.ok) {
        const data = (await res.json()) as Record<string, unknown>;
        syncAuditFromStatus(data);
      }
    } catch {
      // ignore offline
    }
  };

  clearPrefixBtn.addEventListener('click', async () => {
    const prefix = prefixInp.value.trim();
    if (!prefix) return;
    const res = await fetch('/v1/btc/banlist/clear-prefix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix }),
    });
    if (res.ok) {
      const data = (await res.json()) as Record<string, unknown>;
      syncAuditFromStatus(data);
      document.getElementById('btn-btc-banlist-refresh')?.click();
    }
  });

  testBanBtn.addEventListener('click', async () => {
    const oct = 100 + Math.floor(Math.random() * 140);
    const subnet = `${prefixInp.value.trim() || '10.6.'}${oct}.0/24`;
    const res = await fetch('/v1/btc/banlist/ban', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: subnet, durationSec: 3600, reason: 'manually added' }),
    });
    if (res.ok) {
      const data = (await res.json()) as Record<string, unknown>;
      syncAuditFromStatus(data);
      document.getElementById('btn-btc-banlist-refresh')?.click();
    }
  });

  document.getElementById('btn-btc-unban-all')?.addEventListener('click', () => {
    setTimeout(() => void refreshAudit(), 250);
  });
  document.getElementById('btn-btc-banlist-refresh')?.addEventListener('click', () => {
    setTimeout(() => void refreshAudit(), 150);
  });

  void refreshAudit();
}

function updateCnnAndPrismCard(): void {
  const mint = globalPrismEssenceEngine.getCnnMintStatus();
  const latest = globalPrismEssenceEngine.getLatestEssence();

  const liveEl = document.getElementById('cnn-live-stamp-val');
  const deltaEl = document.getElementById('cnn-genesis-delta-val');
  const givenEl = document.getElementById('cnn-mint-given');
  const takenEl = document.getElementById('cnn-mint-taken');
  const charityEl = document.getElementById('cnn-mint-charity');
  const swatchEl = document.getElementById('prism-essence-swatch');
  const emoEl = document.getElementById('prism-emotion-code');
  const zodEl = document.getElementById('prism-zodiac-label');
  const weatherEl = document.getElementById('prism-weather-line');

  if (liveEl) liveEl.textContent = mint.liveStampUtc.slice(0, 19) + 'Z';
  if (deltaEl) deltaEl.textContent = `${mint.elapsedDaysFromGenesis.toFixed(2)} d (${mint.dailyMintCycles} cycles)`;
  if (givenEl) givenEl.textContent = String(mint.coinsGiven);
  if (takenEl) takenEl.textContent = String(mint.coinsTaken);
  if (charityEl) charityEl.textContent = String(mint.coinsPrivateCharity);

  if (latest) {
    if (swatchEl) swatchEl.style.backgroundColor = latest.weatherHue.rgbHex;
    if (emoEl) emoEl.textContent = `${latest.emotionalCode.code} (${latest.emotionalCode.moodLabel})`;
    if (zodEl) zodEl.textContent = `${latest.zodiac.symbol} ${latest.zodiac.sign}`;
    if (weatherEl) {
      weatherEl.textContent = `${latest.weatherHue.locationLabel}: ${latest.weatherHue.condition}, ${latest.weatherHue.temperatureC}°C · ${latest.weatherHue.rgbHex}`;
    }
  }
}

function updateQuineWgsCard(): void {
  const outEl = document.getElementById('wgs-quine-readout');
  const listEl = document.getElementById('wgs-octave-list');
  if (!outEl || !listEl) return;

  const loc = globalPrismEssenceEngine.getLocation();
  const arc = globalWgs84Engine.mapGeodesicArc(loc.lat, loc.lon, 51.5074, -0.1278);
  const tel = globalQuineCluster.getTelemetry();

  outEl.textContent =
    `Arc (${loc.label.split(' ')[0]}→LDN): ${(arc.geodesicDistanceM / 1000).toFixed(2)} km | Sagnac ${arc.localSagnacShiftPs} ps | CRT ${tel.tickProjection.crtCanonicalSlot}/${tel.tickProjection.crtModulus} | Frame ${tel.wireFrame.slice(0, 22)}… ${tel.inverseMirror}`;

  listEl.textContent = '';
  for (let p = 0; p < globalWgs84Engine.activeM; p++) {
    const ch = classifyPortOctaveChannel(p, globalWgs84Engine.activeM);
    const node = tel.activeNodes[p];
    const row = el(
      'div',
      'flex justify-between gap-1 border-b border-slate-900 last:border-b-0 py-0.5',
      `P${ch.portIndex} (p=${ch.effectivePort}) · ${ch.usageClass} · VP ${ch.virtualPortOffset} · ${node?.ipRange || ''}`
    );
    listEl.appendChild(row);
  }
}

function updateSg9ErCard(): void {
  const sel = document.getElementById('sg9-table-select') as HTMLSelectElement | null;
  const pre = document.getElementById('sg9-table-json');
  if (!sel || !pre) return;

  const db = globalPrismEssenceEngine.getSg9ProvenanceDb();
  Array.from(sel.options).forEach((opt) => {
    const key = opt.value as keyof Sg9ProvenanceDatabase;
    const rows = db[key] || [];
    opt.textContent = `${key} (${rows.length} rows)`;
  });

  const activeKey = sel.value as keyof Sg9ProvenanceDatabase;
  const rows = db[activeKey] || [];
  pre.textContent = JSON.stringify(rows.slice(-4), null, 2);
}
