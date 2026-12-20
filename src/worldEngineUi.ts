/**
 * High-DPI World Engine Renderer & Interactive Console (#tab-cryptics)
 * Renders:
 *  1. Retina-DPI Cubic Fractal Lattice + Cosmic Web Filaments + Diamond (◉) Symplectic Phase-Space Portrait
 *  2. Retina-DPI Hardened Dual-Lane Hash-Rate Waveform with Midway Hash Check marker pin
 *  3. Seven-Module World Engine Product & 35-TDoc Midway Proof Inspector (safe textContent bindings)
 */

interface WeModuleView {
  moduleIndex: number;
  key: string;
  nomenclature: string;
  linkedFunction: string;
  factors: {
    intent: number;
    context: number;
    tools: number;
    memory: number;
    time: number;
    product: number;
  };
  phaseAngleRad: number;
  symplecticEnergy: number;
  platinumSealHex: string;
}

interface WeHashrateSeriesPoint {
  step: number;
  hps: number;
  emaHps: number;
  isMidway: boolean;
  phaseCoherence: number;
}

interface WeHashrateView {
  iterations: number;
  midwayIteration: number;
  elapsedMs: number;
  midwayCheckMs: number;
  rawSha256Hps: number;
  dualLaneBlake2bSha256Hps: number;
  platinumWeightedScoreHps: number;
  midwayHashHex: string;
  midwayVerified: boolean;
  jitterRatio: number;
  series: WeHashrateSeriesPoint[];
}

interface WeRenderFrameView {
  diamondRadius: number;
  symplecticPoints: Array<{ q: number; p: number; energy: number; moduleIndex: number }>;
  fractalNodes: Array<{ x: number; y: number; z: number; depth: number; weight: number }>;
  cosmicFilaments: Array<{ from: number; to: number; strength: number }>;
  dreamPhaseRad: number;
  coherenceScore: number;
}

interface WeCycleView {
  cycleId: string;
  equation: string;
  worldProductScore: number;
  normalizedCoherence: number;
  midwayCheck: {
    passed: boolean;
    midwayArtifactIndex: number;
    midwayTdocIndex: number;
    midwayCheckpointBlake2b: string;
    fullMergedSha256: string;
    platinumHardenedSealHex: string;
  };
  modules: WeModuleView[];
  hashrate: WeHashrateView;
  renderFrame: WeRenderFrameView;
  tdoc35Root: string;
  tdoc35Count: number;
  signature: { keyId: string; valueHex: string };
}

const SHORT_MODULE_LABELS = ['RAVEN', 'FRACTAL', 'COSMIC', 'SYMP', '@DREAM', 'HERMES', 'ADAM'];

function formatHps(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)} MH/s`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)} kH/s`;
  return `${Math.round(val)} H/s`;
}

function setupHiDpiCanvas(canvas: HTMLCanvasElement): {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
} | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(240, Math.round(rect.width || canvas.clientWidth || 300));
  const h = Math.max(96, Math.round(rect.height || canvas.clientHeight || 130));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function initWorldEngineUi(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const readoutEl = document.getElementById('we-readout');
  const phaseCanvas = document.getElementById('we-phase-canvas') as HTMLCanvasElement | null;
  const hashCanvas = document.getElementById('we-hashrate-canvas') as HTMLCanvasElement | null;
  if (!readoutEl || !phaseCanvas || !hashCanvas) return;

  const midwayBadgeEl = document.getElementById('we-midway-badge');
  const productUiEl = document.getElementById('we-product-kpi');
  const dualHpsUiEl = document.getElementById('we-dual-hps-kpi');
  const ptScoreUiEl = document.getElementById('we-pt-score-kpi');
  const tdocRootUiEl = document.getElementById('we-tdoc35-kpi');

  let activeCycle: WeCycleView | null = null;
  let animTheta = 0.4;

  function drawPhaseSpaceLattice(): void {
    if (!phaseCanvas || !activeCycle) return;
    const setup = setupHiDpiCanvas(phaseCanvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    const frame = activeCycle.renderFrame;

    // Deep obsidian-platinum gradient backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const scale = Math.min(w, h) * 0.255;

    // Subtle concentric phase-space symplectic rings
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 0.8;
    for (const rMul of [0.65, 1.05, 1.42]) {
      ctx.beginPath();
      ctx.arc(cx, cy, scale * rMul, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3D rotation for Cubic Fractal Lattice + Cosmic Web Filaments
    const cosY = Math.cos(animTheta);
    const sinY = Math.sin(animTheta);
    const cosX = Math.cos(0.42 + Math.sin(animTheta * 0.5) * 0.14);
    const sinX = Math.sin(0.42 + Math.sin(animTheta * 0.5) * 0.14);

    const projected = frame.fractalNodes.map((n) => {
      const rx = n.x * cosY - n.z * sinY;
      const rz1 = n.x * sinY + n.z * cosY;
      const ry = n.y * cosX - rz1 * sinX;
      const rz = n.y * sinX + rz1 * cosX;
      const persp = 3.2 / (3.2 - rz * 0.55);
      return {
        sx: cx + rx * scale * 0.78 * persp,
        sy: cy + ry * scale * 0.78 * persp,
        rz,
        weight: n.weight,
      };
    });

    // Draw Cosmic Web Filaments
    ctx.lineCap = 'round';
    for (const f of frame.cosmicFilaments) {
      const a = projected[f.from];
      const b = projected[f.to];
      if (!a || !b) continue;
      const depthAlpha = Math.max(0.12, Math.min(0.65, 0.22 + ((a.rz + b.rz) * 0.12 + f.strength * 0.3)));
      ctx.strokeStyle = `rgba(125, 211, 252, ${depthAlpha.toFixed(2)})`;
      ctx.lineWidth = 0.85 + f.strength * 0.55;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }

    // Draw Diamond Dust / Molten Platinum lattice vertices
    for (const pt of projected) {
      const isPtCorner = pt.weight > 1.5;
      const r = isPtCorner ? 2.6 : 1.7;
      ctx.fillStyle = isPtCorner ? '#e2e8f0' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Central Diamond (◉) Geometry
    const dR = scale * 0.44;
    ctx.strokeStyle = activeCycle.midwayCheck.passed ? 'rgba(52, 211, 153, 0.85)' : 'rgba(251, 113, 133, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - dR);
    ctx.lineTo(cx + dR, cy);
    ctx.lineTo(cx, cy + dR);
    ctx.lineTo(cx - dR, cy);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = activeCycle.midwayCheck.passed ? '#34d399' : '#fb7185';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Draw 7 Named Module Symplectic Orbit Nodes
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < frame.symplecticPoints.length; i++) {
      const sp = frame.symplecticPoints[i];
      const ang = Math.atan2(sp.p, sp.q) + animTheta * 0.35;
      const orbitR = scale * 1.42;
      const mx = cx + Math.cos(ang) * orbitR;
      const my = cy + Math.sin(ang) * orbitR * 0.88;

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.stroke();

      ctx.fillStyle = i === 0 ? '#f472b6' : i === 4 ? '#c084fc' : '#22d3ee';
      ctx.beginPath();
      ctx.arc(mx, my, 3.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(SHORT_MODULE_LABELS[i] || `M${i + 1}`, mx, my - 5);
    }

    // Crisp HUD overlay text
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`DIAMOND (◉) · 20-NODE FRACTAL · ${frame.cosmicFilaments.length} FILAMENTS`, 6, 11);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`Pt/C=2.145× · @dream ${(frame.dreamPhaseRad).toFixed(2)}rad`, w - 6, 11);
  }

  function drawHashrateGraph(): void {
    if (!hashCanvas || !activeCycle) return;
    const setup = setupHiDpiCanvas(hashCanvas);
    if (!setup) return;
    const { ctx, w, h } = setup;
    const hr = activeCycle.hashrate;
    const pts = hr.series;
    if (!pts || pts.length < 2) return;

    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);

    const padL = 42;
    const padR = 8;
    const padT = 14;
    const padB = 16;
    const plotW = Math.max(40, w - padL - padR);
    const plotH = Math.max(30, h - padT - padB);

    const maxY = Math.max(...pts.map((p) => Math.max(p.hps, p.emaHps)), 1) * 1.15;
    const minY = 0;

    const toX = (i: number) => padL + (i / (pts.length - 1)) * plotW;
    const toY = (v: number) => padT + plotH - ((v - minY) / Math.max(1, maxY - minY)) * plotH;

    // Horizontal gridlines + Y labels
    ctx.font = '500 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    for (let g = 0; g <= 3; g++) {
      const frac = g / 3;
      const y = padT + plotH * frac;
      const val = maxY * (1 - frac);
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.55)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillText(formatHps(val), padL - 4, y + 2.5);
    }

    // Raw throughput gradient fill
    const areaGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    areaGrad.addColorStop(0, 'rgba(34, 211, 238, 0.28)');
    areaGrad.addColorStop(1, 'rgba(34, 211, 238, 0.01)');

    ctx.beginPath();
    ctx.moveTo(toX(0), padT + plotH);
    for (let i = 0; i < pts.length; i++) {
      ctx.lineTo(toX(i), toY(pts[i].hps));
    }
    ctx.lineTo(toX(pts.length - 1), padT + plotH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Dual-lane instantaneous H/s line
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = toX(i);
      const y = toY(pts[i].hps);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Platinum-smoothed EMA curve
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = toX(i);
      const y = toY(pts[i].emaHps);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Vertical MIDWAY HASH CHECK marker pin
    const midIdx = Math.max(1, pts.findIndex((p) => p.isMidway));
    const mx = toX(midIdx >= 0 ? midIdx : Math.floor(pts.length / 2));
    ctx.save();
    ctx.setLineDash([3, 2]);
    ctx.strokeStyle = hr.midwayVerified && activeCycle.midwayCheck.passed ? '#34d399' : '#fb7185';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(mx, padT);
    ctx.lineTo(mx, padT + plotH);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = hr.midwayVerified && activeCycle.midwayCheck.passed ? '#34d399' : '#fb7185';
    ctx.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      hr.midwayVerified && activeCycle.midwayCheck.passed ? 'MIDWAY HASH ✓' : 'MIDWAY TAMPER !',
      mx,
      padT + plotH + 11
    );

    // Header stats
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      `SHA256+BLAKE2b: ${formatHps(hr.dualLaneBlake2bSha256Hps)} · Pt-Weighted: ${formatHps(hr.platinumWeightedScoreHps)}`,
      padL,
      10
    );
  }

  function renderCycle(cycle: WeCycleView, extraHeader?: string[]): void {
    activeCycle = cycle;
    if (midwayBadgeEl) {
      midwayBadgeEl.textContent = cycle.midwayCheck.passed
        ? 'MIDWAY HASH PASS ✓'
        : 'MIDWAY HASH TAMPERED';
      midwayBadgeEl.className = cycle.midwayCheck.passed
        ? 'text-emerald-300 text-[9px] font-semibold'
        : 'text-rose-300 text-[9px] font-semibold';
    }
    if (productUiEl) {
      productUiEl.textContent = `${cycle.worldProductScore.toFixed(4)} (coh ${cycle.normalizedCoherence.toFixed(3)})`;
    }
    if (dualHpsUiEl) {
      dualHpsUiEl.textContent = formatHps(cycle.hashrate.dualLaneBlake2bSha256Hps);
    }
    if (ptScoreUiEl) {
      ptScoreUiEl.textContent = `${formatHps(cycle.hashrate.platinumWeightedScoreHps)} (2.145×)`;
    }
    if (tdocRootUiEl) {
      tdocRootUiEl.textContent = `${cycle.tdoc35Count} TDOCS · ${cycle.tdoc35Root.slice(0, 12)}…`;
    }

    const lines: string[] = [];
    if (extraHeader && extraHeader.length > 0) {
      lines.push(...extraHeader, '');
    }
    lines.push(
      `CYCLE ${cycle.cycleId} | ${cycle.equation}`,
      `MIDWAY CHECK (Artifact 3/5 · TDOC 18/35): ${cycle.midwayCheck.passed ? 'VERIFIED' : 'FAILED'}`,
      `  midway_blake2b : ${cycle.midwayCheck.midwayCheckpointBlake2b.slice(0, 28)}…`,
      `  merged_sha256  : ${cycle.midwayCheck.fullMergedSha256.slice(0, 28)}…`,
      `  platinum_seal  : ${cycle.midwayCheck.platinumHardenedSealHex.slice(0, 28)}…`,
      `SEVEN NAMED MODULES (LINKED EXECUTABLE FUNCTIONS):`
    );
    for (const m of cycle.modules) {
      lines.push(
        `  [${m.moduleIndex}] ${m.nomenclature} -> ${m.linkedFunction} | ∏=${m.factors.product.toFixed(4)} | Pt=${m.platinumSealHex.slice(0, 10)}`
      );
    }
    if (readoutEl) {
      readoutEl.textContent = lines.join('\n');
    }

    drawPhaseSpaceLattice();
    drawHashrateGraph();
  }

  // Smooth HiDPI animation loop when CRYPTICS tab is visible
  let rafId = 0;
  function tick(): void {
    const tabEl = document.getElementById('tab-cryptics');
    if (activeCycle && tabEl && !tabEl.classList.contains('hidden')) {
      animTheta += 0.012;
      drawPhaseSpaceLattice();
    }
    rafId = window.requestAnimationFrame(tick);
  }
  rafId = window.requestAnimationFrame(tick);
  void rafId;

  async function loadInitial(): Promise<void> {
    try {
      const res = await fetch('/v1/world-engine/state');
      const data = await res.json();
      if (data.ok && data.latestCycle) {
        renderCycle(data.latestCycle as WeCycleView);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `World Engine offline: ${String(err)}`;
    }
  }

  document.getElementById('btn-we-cycle')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/world-engine/cycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intentBoost: 1.04, benchmarkIterations: 2800 }),
      });
      const data = await res.json();
      if (data.ok && data.cycle) {
        renderCycle(data.cycle as WeCycleView);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Cycle error: ${String(err)}`;
    }
  });

  document.getElementById('btn-we-bench')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/world-engine/hashrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iterations: 6000 }),
      });
      const data = await res.json();
      if (data.ok && data.benchmark && activeCycle) {
        const updated: WeCycleView = { ...activeCycle, hashrate: data.benchmark as WeHashrateView };
        renderCycle(updated, [
          `HARDENED HASHRATE BENCHMARK (${data.benchmark.iterations} dual-lane SHA256+BLAKE2b iters in ${data.benchmark.elapsedMs}ms)`,
          `  Midway Gate @ iter ${data.benchmark.midwayIteration}: verified=${data.benchmark.midwayVerified} (${data.benchmark.midwayCheckMs}ms)`,
          `  Raw SHA-256 equiv: ${formatHps(data.benchmark.rawSha256Hps)} | Jitter: ${data.benchmark.jitterRatio}`,
        ]);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Benchmark error: ${String(err)}`;
    }
  });

  document.getElementById('btn-we-tamper')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/world-engine/cycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ benchmarkIterations: 1600, simulateMidwayTamper: true }),
      });
      const data = await res.json();
      if (data.ok && data.cycle) {
        renderCycle(data.cycle as WeCycleView, [
          `MIDWAY TAMPER DRILL: RAVENEYE caught hash mismatch at midway gate (Artifact 3/5 · TDOC 18/35)!`,
        ]);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Tamper drill error: ${String(err)}`;
    }
  });

  document.getElementById('btn-we-tdocs35')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/world-engine/tdocs35');
      const data = await res.json();
      if (data.ok && activeCycle && readoutEl) {
        const lines: string[] = [
          `FULL 35-TDOC LINEAGE (Merkle Root: ${data.merkleRoot.slice(0, 24)}…)`,
          `TDOC-18 MIDWAY MERKLE PROOF: verified=${data.midwayMerkleProof?.verified} (${data.midwayMerkleProof?.steps?.length ?? 0} sibling steps)`,
          '',
          ...data.entries.map(
            (e: { tdocId: string; phase: string; nomenclature: string; title: string; tdocHash: string }) =>
              `  ${e.tdocId} [${e.phase}] ${e.nomenclature} — ${e.title} (${e.tdocHash.slice(0, 8)})`
          ),
        ];
        readoutEl.textContent = lines.join('\n');
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `TDoc-35 fetch error: ${String(err)}`;
    }
  });

  void loadInitial();
}
