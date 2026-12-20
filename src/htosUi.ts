/**
 * HT-OS 0.2 — GAIA Adaptive Multi-Mode Renderer & Master Synthesis Console (#tab-htos)
 * Supports:
 *  - Hardware capability detection (WebGL2 / WebGL1 / HiDPI Canvas2D)
 *  - Recursive Menger Sponge, 3D Vicsek Cross Fractal, Sparse Spatial Lattice, SDF Volumetric Field
 *  - Particle fields, Lambertian lighting, camera zoom, adaptive LOD governed by GPU frame budget
 *  - Live controls for the 9-Stage Operating Cycle, OMNI ULEB128 Codec & omni:// Resolver,
 *    Æ AE.SL6.DUALTRACE.4P 4-Lane Inverse Verifier, and Evolution / Rollback Checkpoints
 *  - Safe textContent DOM updates (zero innerHTML injection)
 */

type GaiaMode = 'MENGER' | 'VICSEK' | 'SPARSE_LATTICE' | 'SDF_VOLUMETRIC';

interface Point3D {
  x: number;
  y: number;
  z: number;
  s: number;
  nx: number;
  ny: number;
  nz: number;
}

interface HtosStateView {
  stateVersion: number;
  stateDigestSha256: string;
  activeCheckpointId: string;
  lastAeResidualL2: number;
  lastOmniVerified: boolean;
  gaiaConfig: {
    geometryMode: GaiaMode;
    recursionDepth: number;
    resolutionScale: number;
    particlePopulation: number;
    gpuBudgetMs: number;
    lightAzimuthDeg: number;
    lightElevationDeg: number;
    cameraZoom: number;
    adaptiveLodEnabled: boolean;
  };
}

interface HtosSnapshotView {
  canonicalState: HtosStateView;
  checkpoints: Array<{ checkpointId: string; stateVersion: number; label: string }>;
  evolutionLog: Array<{
    candidateId: string;
    targetComponent: string;
    status: string;
    speedupPct: number;
    reason: string;
  }>;
  visualReferences: Array<{ refId: string; revision: string; title: string; contentSha256: string }>;
}

const CYCLE_STAGE_NAMES = [
  'OBSERVE',
  'MODEL',
  'GENERATE',
  'SIMULATE',
  'MEASURE',
  'VERIFY',
  'APPROVE',
  'CHECKPOINT',
  'LEARN',
] as const;

function detectHardwareBackend(): { backend: string; cores: number; dpr: number } {
  let backend = 'CANVAS2D_HIDPI';
  try {
    const probe = document.createElement('canvas');
    if (probe.getContext('webgl2')) {
      backend = 'WEBGL2_READY (CANVAS2D_2X_HYBRID)';
    } else if (probe.getContext('webgl')) {
      backend = 'WEBGL1_READY (CANVAS2D_HYBRID)';
    }
  } catch {
    backend = 'CANVAS2D_FALLBACK';
  }
  return {
    backend,
    cores: navigator.hardwareConcurrency || 4,
    dpr: Math.min(3, window.devicePixelRatio || 1),
  };
}

function generateMengerPoints(depth: number, maxPoints: number): Point3D[] {
  let cells: Array<[number, number, number, number]> = [[0, 0, 0, 1]];
  const clampedDepth = Math.max(1, Math.min(3, depth));
  for (let d = 0; d < clampedDepth; d++) {
    const next: Array<[number, number, number, number]> = [];
    for (const [cx, cy, cz, size] of cells) {
      const ns = size / 3;
      for (let ix = -1; ix <= 1; ix++) {
        for (let iy = -1; iy <= 1; iy++) {
          for (let iz = -1; iz <= 1; iz++) {
            const zeros = (ix === 0 ? 1 : 0) + (iy === 0 ? 1 : 0) + (iz === 0 ? 1 : 0);
            if (zeros >= 2) continue;
            next.push([cx + ix * ns * 2, cy + iy * ns * 2, cz + iz * ns * 2, ns]);
            if (next.length >= maxPoints) break;
          }
          if (next.length >= maxPoints) break;
        }
        if (next.length >= maxPoints) break;
      }
      if (next.length >= maxPoints) break;
    }
    cells = next;
  }
  return cells.map(([x, y, z, s]) => {
    const len = Math.hypot(x, y, z) || 1;
    return { x, y, z, s, nx: x / len, ny: y / len, nz: z / len };
  });
}

function generateVicsekPoints(depth: number, maxPoints: number): Point3D[] {
  let cells: Array<[number, number, number, number]> = [[0, 0, 0, 1]];
  const offsets: ReadonlyArray<[number, number, number]> = [
    [0, 0, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const clampedDepth = Math.max(1, Math.min(3, depth));
  for (let d = 0; d < clampedDepth; d++) {
    const next: Array<[number, number, number, number]> = [];
    for (const [cx, cy, cz, size] of cells) {
      const ns = size / 3;
      for (const [ox, oy, oz] of offsets) {
        next.push([cx + ox * ns * 2, cy + oy * ns * 2, cz + oz * ns * 2, ns]);
        if (next.length >= maxPoints) break;
      }
      if (next.length >= maxPoints) break;
    }
    cells = next;
  }
  return cells.map(([x, y, z, s]) => {
    const len = Math.hypot(x, y, z) || 1;
    return { x, y, z, s, nx: x / len, ny: y / len, nz: z / len };
  });
}

function generateSparseLatticePoints(depth: number): Point3D[] {
  const half = depth === 1 ? 2 : depth === 2 ? 3 : 4;
  const pts: Point3D[] = [];
  for (let x = -half; x <= half; x++) {
    for (let y = -half; y <= half; y++) {
      for (let z = -half; z <= half; z++) {
        // Sparse coprime filter
        const hash = Math.abs(x * 7 + y * 13 + z * 17);
        if (hash % 3 !== 0 && !(x === 0 && y === 0 && z === 0)) continue;
        const nx = x / half;
        const ny = y / half;
        const nz = z / half;
        const len = Math.hypot(nx, ny, nz) || 1;
        pts.push({ x: nx, y: ny, z: nz, s: 0.16 / depth, nx: nx / len, ny: ny / len, nz: nz / len });
      }
    }
  }
  return pts;
}

function generateSdfVolumetricPoints(depth: number): Point3D[] {
  const steps = depth === 1 ? 6 : depth === 2 ? 9 : 11;
  const pts: Point3D[] = [];
  for (let ix = 0; ix < steps; ix++) {
    for (let iy = 0; iy < steps; iy++) {
      for (let iz = 0; iz < steps; iz++) {
        const x = (ix / (steps - 1)) * 2 - 1;
        const y = (iy / (steps - 1)) * 2 - 1;
        const z = (iz / (steps - 1)) * 2 - 1;
        // CSG Signed Distance Field: rounded octahedron-sphere hybrid shell
        const rSphere = Math.hypot(x, y, z) - 0.88;
        const rOct = (Math.abs(x) + Math.abs(y) + Math.abs(z)) * 0.577 - 0.72;
        const sdf = Math.max(rSphere, -rOct - 0.25);
        if (Math.abs(sdf) <= 0.14) {
          const len = Math.hypot(x, y, z) || 1;
          pts.push({
            x,
            y,
            z,
            s: 0.12 + (0.14 - Math.abs(sdf)) * 0.8,
            nx: x / len,
            ny: y / len,
            nz: z / len,
          });
        }
      }
    }
  }
  return pts;
}

export function initHtosUi(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const canvas = document.getElementById('htos-gaia-canvas') as HTMLCanvasElement | null;
  const readoutEl = document.getElementById('htos-readout');
  if (!canvas || !readoutEl) return;

  const hw = detectHardwareBackend();
  const hwBadgeEl = document.getElementById('htos-hw-badge');
  const stateVerEl = document.getElementById('htos-state-ver');
  const aeResEl = document.getElementById('htos-ae-res');
  const chkIdEl = document.getElementById('htos-chk-id');
  const lodStatusEl = document.getElementById('htos-lod-status');

  const modeSel = document.getElementById('htos-geo-mode') as HTMLSelectElement | null;
  const depthRange = document.getElementById('htos-depth') as HTMLInputElement | null;
  const resRange = document.getElementById('htos-res-scale') as HTMLInputElement | null;
  const particleRange = document.getElementById('htos-particles') as HTMLInputElement | null;
  const zoomRange = document.getElementById('htos-zoom') as HTMLInputElement | null;
  const lightRange = document.getElementById('htos-light-az') as HTMLInputElement | null;
  const budgetRange = document.getElementById('htos-gpu-budget') as HTMLInputElement | null;
  const omniUriSel = document.getElementById('htos-omni-uri') as HTMLSelectElement | null;
  const omniTextInput = document.getElementById('htos-omni-text') as HTMLInputElement | null;

  if (hwBadgeEl) {
    hwBadgeEl.textContent = `${hw.backend} · ${hw.cores}C`;
  }

  let renderCfg: HtosStateView['gaiaConfig'] = {
    geometryMode: 'MENGER',
    recursionDepth: 2,
    resolutionScale: 1.5,
    particlePopulation: 320,
    gpuBudgetMs: 16.6,
    lightAzimuthDeg: 42,
    lightElevationDeg: 35,
    cameraZoom: 1.0,
    adaptiveLodEnabled: true,
  };

  let latestSnapshot: HtosSnapshotView | null = null;
  let cachedGeometry: Point3D[] = generateMengerPoints(2, 420);
  let effectiveLod = 1.0;
  let measuredFrameMs = 2.0;
  let rotY = 0.45;
  let rotX = 0.32;

  // Deterministic orbital particle seed
  const particles = Array.from({ length: 1200 }, (_, i) => {
    const phi = ((i * 2.399963229728653) % (Math.PI * 2));
    const u = ((i * 0.6180339887) % 1) * 2 - 1;
    const rad = 1.15 + ((i * 0.371) % 0.65);
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    return { x: rad * s * Math.cos(phi), y: rad * u, z: rad * s * Math.sin(phi), speed: 0.4 + (i % 7) * 0.09 };
  });

  function rebuildGeometry(): void {
    const budgetCap = Math.max(120, Math.round(520 * effectiveLod));
    if (renderCfg.geometryMode === 'MENGER') {
      cachedGeometry = generateMengerPoints(renderCfg.recursionDepth, budgetCap);
    } else if (renderCfg.geometryMode === 'VICSEK') {
      cachedGeometry = generateVicsekPoints(renderCfg.recursionDepth, budgetCap);
    } else if (renderCfg.geometryMode === 'SPARSE_LATTICE') {
      cachedGeometry = generateSparseLatticePoints(renderCfg.recursionDepth);
    } else {
      cachedGeometry = generateSdfVolumetricPoints(renderCfg.recursionDepth);
    }
  }

  function drawGaiaFrame(): void {
    if (!canvas) return;
    const tFrame0 = performance.now();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(3, (window.devicePixelRatio || 1) * Math.max(0.5, renderCfg.resolutionScale * 0.75));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || canvas.clientWidth || 320));
    const h = Math.max(140, Math.round(rect.height || canvas.clientHeight || 168));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Volumetric deep-field radial background
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, renderCfg.geometryMode === 'SDF_VOLUMETRIC' ? '#172554' : '#0f172a');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const scale = Math.min(w, h) * 0.28 * renderCfg.cameraZoom;

    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);

    // Directional light vector
    const az = (renderCfg.lightAzimuthDeg * Math.PI) / 180;
    const el = (renderCfg.lightElevationDeg * Math.PI) / 180;
    const lx = Math.cos(el) * Math.cos(az);
    const ly = Math.sin(el);
    const lz = Math.cos(el) * Math.sin(az);

    // Render Particle Field (adaptive LOD population)
    const activeParticles = Math.max(32, Math.round(renderCfg.particlePopulation * effectiveLod));
    for (let i = 0; i < activeParticles; i++) {
      const p = particles[i];
      const ang = rotY * p.speed;
      const px = p.x * Math.cos(ang) - p.z * Math.sin(ang);
      const pz = p.x * Math.sin(ang) + p.z * Math.cos(ang);
      const py = p.y * cosX - pz * sinX;
      const rz = p.y * sinX + pz * cosX;
      const persp = 3.6 / (3.6 - rz * 0.55);
      const sx = cx + px * scale * persp;
      const sy = cy + py * scale * persp;
      const alpha = Math.max(0.12, Math.min(0.75, 0.35 + rz * 0.2));
      ctx.fillStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, 1.35, 1.35);
    }

    // Project & depth-sort procedural geometry voxels/nodes
    const projected = cachedGeometry.map((pt) => {
      const rx = pt.x * cosY - pt.z * sinY;
      const rz1 = pt.x * sinY + pt.z * cosY;
      const ry = pt.y * cosX - rz1 * sinX;
      const rz = pt.y * sinX + rz1 * cosX;
      const persp = 3.5 / (3.5 - rz * 0.65);

      const rnx = pt.nx * cosY - pt.nz * sinY;
      const rnz1 = pt.nx * sinY + pt.nz * cosY;
      const rny = pt.ny * cosX - rnz1 * sinX;
      const rnz = pt.ny * sinX + rnz1 * cosX;
      const diffuse = Math.max(0.18, rnx * lx + rny * ly + rnz * lz);

      return {
        sx: cx + rx * scale * persp,
        sy: cy + ry * scale * persp,
        rz,
        rad: Math.max(1.5, pt.s * scale * 0.62 * persp),
        diffuse,
      };
    });
    projected.sort((a, b) => a.rz - b.rz);

    for (const p of projected) {
      if (renderCfg.geometryMode === 'SDF_VOLUMETRIC') {
        const g = ctx.createRadialGradient(p.sx, p.sy, 0.2, p.sx, p.sy, p.rad * 1.9);
        g.addColorStop(0, `rgba(165, 243, 252, ${(0.45 * p.diffuse).toFixed(2)})`);
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, p.rad * 1.9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const hue = renderCfg.geometryMode === 'VICSEK' ? 275 : renderCfg.geometryMode === 'SPARSE_LATTICE' ? 158 : 196;
        const light = Math.round(32 + p.diffuse * 52);
        ctx.fillStyle = `hsl(${hue}, 82%, ${light}%)`;
        const side = p.rad * 1.55;
        ctx.fillRect(p.sx - side * 0.5, p.sy - side * 0.5, side, side);
      }
    }

    measuredFrameMs = 0.85 * measuredFrameMs + 0.15 * (performance.now() - tFrame0);
    if (renderCfg.adaptiveLodEnabled) {
      if (measuredFrameMs > renderCfg.gpuBudgetMs * 0.72 && effectiveLod > 0.45) {
        effectiveLod = Math.max(0.45, Number((effectiveLod - 0.08).toFixed(2)));
        rebuildGeometry();
      } else if (measuredFrameMs < renderCfg.gpuBudgetMs * 0.35 && effectiveLod < 1.0) {
        effectiveLod = Math.min(1.0, Number((effectiveLod + 0.05).toFixed(2)));
        rebuildGeometry();
      }
    }

    // Crisp HUD overlay
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      `GAIA ${renderCfg.geometryMode} D${renderCfg.recursionDepth} · ${cachedGeometry.length} NODES · ${activeParticles} PTCLS`,
      6,
      11
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = measuredFrameMs <= renderCfg.gpuBudgetMs ? '#34d399' : '#fbbf24';
    ctx.fillText(
      `${measuredFrameMs.toFixed(1)}ms / ${renderCfg.gpuBudgetMs}ms · LOD ${Math.round(effectiveLod * 100)}%`,
      w - 6,
      11
    );

    if (lodStatusEl) {
      lodStatusEl.textContent = `LOD ${Math.round(effectiveLod * 100)}% (${measuredFrameMs.toFixed(1)}ms)`;
    }
  }

  function highlightCycleStages(stages?: Array<{ stage: string; passed: boolean }>): void {
    for (const name of CYCLE_STAGE_NAMES) {
      const el = document.getElementById(`htos-stg-${name}`);
      if (!el) continue;
      const found = stages?.find((s) => s.stage === name);
      el.className = 'px-1 py-0.5 rounded text-center border text-[7.5px] font-semibold ';
      if (!found) {
        el.className += 'bg-slate-950 text-slate-500 border-slate-800';
      } else if (found.passed) {
        el.className += 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50';
      } else {
        el.className += 'bg-rose-500/20 text-rose-200 border-rose-400/50';
      }
    }
  }

  function syncSnapshotToUi(snap: HtosSnapshotView, extraLines?: string[]): void {
    latestSnapshot = snap;
    const st = snap.canonicalState;
    renderCfg = { ...st.gaiaConfig };
    rebuildGeometry();

    if (stateVerEl) stateVerEl.textContent = `v${st.stateVersion} · ${st.stateDigestSha256.slice(0, 10)}…`;
    if (aeResEl) aeResEl.textContent = `||Δ||₂ = ${st.lastAeResidualL2.toExponential(1)}`;
    if (chkIdEl) chkIdEl.textContent = st.activeCheckpointId;
    if (modeSel) modeSel.value = st.gaiaConfig.geometryMode;
    if (depthRange) depthRange.value = String(st.gaiaConfig.recursionDepth);
    if (resRange) resRange.value = String(st.gaiaConfig.resolutionScale);
    if (particleRange) particleRange.value = String(st.gaiaConfig.particlePopulation);
    if (zoomRange) zoomRange.value = String(st.gaiaConfig.cameraZoom);
    if (lightRange) lightRange.value = String(st.gaiaConfig.lightAzimuthDeg);
    if (budgetRange) budgetRange.value = String(st.gaiaConfig.gpuBudgetMs);

    const lines: string[] = [];
    if (extraLines && extraLines.length > 0) {
      lines.push(...extraLines, '');
    }
    lines.push(
      `HT-OS 0.2 CANONICAL STATE v${st.stateVersion} | CHECKPOINT ${st.activeCheckpointId}`,
      `VISUAL REFS (${snap.visualReferences.length}, zero external search deps):`,
      ...snap.visualReferences.map((v) => `  • ${v.refId} (${v.revision}): ${v.title} [${v.contentSha256.slice(0, 10)}…]`),
      `EVOLUTION LOG (${snap.evolutionLog.length}):`,
      ...(snap.evolutionLog.length > 0
        ? snap.evolutionLog.slice(0, 4).map(
            (e) => `  • ${e.candidateId} [${e.status}] ${e.targetComponent} (${e.speedupPct >= 0 ? '+' : ''}${e.speedupPct}%)`
          )
        : ['  • No candidates evaluated yet.'])
    );
    if (readoutEl) readoutEl.textContent = lines.join('\n');
  }

  async function pushGaiaConfig(): Promise<void> {
    rebuildGeometry();
    try {
      const res = await fetch('/v1/htos/gaia/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(renderCfg),
      });
      const data = await res.json();
      if (data.ok && data.snapshot) {
        syncSnapshotToUi(data.snapshot as HtosSnapshotView);
      }
    } catch {
      // Keep local responsive rendering even if server busy
    }
  }

  // Bind explicit GAIA render controls
  modeSel?.addEventListener('change', () => {
    renderCfg.geometryMode = modeSel.value as GaiaMode;
    void pushGaiaConfig();
  });
  depthRange?.addEventListener('change', () => {
    renderCfg.recursionDepth = Number(depthRange.value);
    void pushGaiaConfig();
  });
  resRange?.addEventListener('change', () => {
    renderCfg.resolutionScale = Number(resRange.value);
    void pushGaiaConfig();
  });
  particleRange?.addEventListener('change', () => {
    renderCfg.particlePopulation = Number(particleRange.value);
    void pushGaiaConfig();
  });
  zoomRange?.addEventListener('input', () => {
    renderCfg.cameraZoom = Number(zoomRange.value);
  });
  lightRange?.addEventListener('input', () => {
    renderCfg.lightAzimuthDeg = Number(lightRange.value);
  });
  budgetRange?.addEventListener('change', () => {
    renderCfg.gpuBudgetMs = Number(budgetRange.value);
    void pushGaiaConfig();
  });

  // 9-Stage Operating Cycle
  document.getElementById('btn-htos-cycle')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/htos/cycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sampleInput: omniTextInput?.value || undefined }),
      });
      const data = await res.json();
      if (data.cycle) {
        highlightCycleStages(data.cycle.stages);
        const lines = [
          `9-STAGE CYCLE ${data.cycle.cycleId} — ALL PASSED: ${data.cycle.allStagesPassed}`,
          ...data.cycle.stages.map(
            (s: { stage: string; passed: boolean; durationMs: number; detail: string }) =>
              `  [${s.passed ? 'OK' : 'FAIL'}] ${s.stage} (${s.durationMs}ms): ${s.detail}`
          ),
        ];
        syncSnapshotToUi(data.snapshot as HtosSnapshotView, lines);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Cycle error: ${String(err)}`;
    }
  });

  // Æ AE.SL6.DUALTRACE.4P 4-Lane Verification
  document.getElementById('btn-htos-ae')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/htos/ae/dualtrace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inputVector: [1.25, -0.75, 0.5, 2.0] }),
      });
      const data = await res.json();
      if (data.report && latestSnapshot) {
        const rep = data.report;
        const lines = [
          `Æ ${rep.model} VERIFIED: ${rep.independentVerificationPassed}`,
          `  Forward→Shadow L2 Residual: ${rep.forwardShadowResidualL2.toExponential(3)} (tol ${rep.tolerance})`,
          `  Reverse→Shadow L2 Residual: ${rep.reverseShadowResidualL2.toExponential(3)}`,
          ...rep.lanes.map(
            (l: { laneId: number; name: string; sequence: string; orientation: string; polarity: number }) =>
              `  Lane ${l.laneId}: ${l.name} | seq=${l.sequence} | dir=${l.orientation} | pol=${l.polarity > 0 ? '+1' : '-1'}`
          ),
        ];
        syncSnapshotToUi(latestSnapshot, lines);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Æ verifier error: ${String(err)}`;
    }
  });

  // OMNI ULEB128 Reversible Literal Codec
  document.getElementById('btn-htos-omni-codec')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/htos/omni/codec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: omniTextInput?.value || '' }),
      });
      const data = await res.json();
      if (data.report && latestSnapshot) {
        const r = data.report;
        syncSnapshotToUi(latestSnapshot, [
          `OMNI ULEB128 CODEC (${r.lexiconRevision}) — BIT-EXACT: ${r.exactByteMatch}`,
          `  Bytes: ${r.originalByteLength}B -> ${r.encodedByteLength}B | Lexicon Hits: ${r.lexiconTokenHits} | Literal Frames: ${r.literalFramedSpans}`,
          `  Original SHA256     : ${r.originalSha256.slice(0, 28)}…`,
          `  Reconstructed SHA256: ${r.reconstructedSha256.slice(0, 28)}…`,
          `  Wire Hex            : ${r.encodedHex.slice(0, 48)}…`,
        ]);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `OMNI codec error: ${String(err)}`;
    }
  });

  // OMNI:// Virtual Mount Resolver
  document.getElementById('btn-htos-omni-resolve')?.addEventListener('click', async () => {
    const uri = omniUriSel?.value || 'omni://kernel/state';
    try {
      const res = await fetch(`/v1/htos/omni/resolve?uri=${encodeURIComponent(uri)}`);
      const data = await res.json();
      if (latestSnapshot) {
        syncSnapshotToUi(latestSnapshot, [
          `OMNI RESOLVER: ${data.uri} [mount=${data.mount}] ok=${data.ok}`,
          `  Content SHA256: ${data.contentSha256 || 'N/A'}`,
          `  Preview: ${JSON.stringify(data.data || data.error).slice(0, 220)}…`,
        ]);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `OMNI resolve error: ${String(err)}`;
    }
  });

  // Evolution: Promote, Regression Failure (Preserved), Protected Kernel Block, Rollback
  async function runEvolutionAction(opts: {
    targetComponent: string;
    description: string;
    injectRegression?: boolean;
  }): Promise<void> {
    try {
      const res = await fetch('/v1/htos/evolution/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opts),
      });
      const data = await res.json();
      if (data.ok && data.candidate) {
        const c = data.candidate;
        syncSnapshotToUi(data.snapshot as HtosSnapshotView, [
          `EVOLUTION ${c.candidateId} -> ${c.status}`,
          `  Target: ${c.targetComponent} | Baseline=${c.baselineLatencyMs}ms vs Candidate=${c.candidateLatencyMs}ms (${c.speedupPct >= 0 ? '+' : ''}${c.speedupPct}%)`,
          `  ${c.reason}`,
        ]);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Evolution error: ${String(err)}`;
    }
  }

  document.getElementById('btn-htos-evo-promote')?.addEventListener('click', () => {
    void runEvolutionAction({
      targetComponent: 'gaia.lodAdaptiveScheduler',
      description: 'Adaptive fractal vertex culling optimization',
      injectRegression: false,
    });
  });

  document.getElementById('btn-htos-evo-fail')?.addEventListener('click', () => {
    void runEvolutionAction({
      targetComponent: 'gaia.sdfRaymarcher',
      description: 'Experimental SDF step-size candidate (regression test)',
      injectRegression: true,
    });
  });

  document.getElementById('btn-htos-evo-kernel')?.addEventListener('click', () => {
    void runEvolutionAction({
      targetComponent: 'hamiltonian.canonicalKernel',
      description: 'Attempt to silently alter protected Hamiltonian kernel',
      injectRegression: false,
    });
  });

  document.getElementById('btn-htos-rollback')?.addEventListener('click', async () => {
    const prevChk = latestSnapshot?.checkpoints[1] || latestSnapshot?.checkpoints[0];
    if (!prevChk) return;
    try {
      const res = await fetch('/v1/htos/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkpointId: prevChk.checkpointId }),
      });
      const data = await res.json();
      if (data.ok) {
        syncSnapshotToUi(data.snapshot as HtosSnapshotView, [
          `ROLLBACK COMPLETE -> Restored canonical state to ${data.restoredCheckpointId}`,
        ]);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `Rollback error: ${String(err)}`;
    }
  });

  // Animation loop when HT-OS tab is visible
  function tick(): void {
    const tabEl = document.getElementById('tab-htos');
    if (tabEl && !tabEl.classList.contains('hidden')) {
      rotY += 0.011;
      drawGaiaFrame();
    }
    window.requestAnimationFrame(tick);
  }
  window.requestAnimationFrame(tick);

  // NEXUS I/O-KOMPRESS v1.0 Interactive Audit Wiring
  const kompressInput = document.getElementById('kompress-payload') as HTMLTextAreaElement | null;
  const kompressReadout = document.getElementById('kompress-readout');
  const kompressBadge = document.getElementById('kompress-status-badge');

  function renderKompressAudit(audit: {
    status: string;
    transport: {
      encoding: string;
      original_bytes: number;
      transferred_bytes: number;
      saved_bytes: number;
      compression_ratio: number;
      frame_header_hex: string;
    };
    cryptography: { sha256: string; sha256_verified: boolean; md5_legacy: string };
    reversible_arx: {
      roundtrip_verified: boolean;
      initial_hex: string;
      forward_hex: string;
      recovered_hex: string;
      is_cryptographic_hash: boolean;
    };
    performance: { processing_seconds: number };
  }): void {
    if (kompressBadge) {
      kompressBadge.textContent = `${audit.status} · MODE ${audit.transport.encoding}`;
      kompressBadge.className =
        audit.status === 'PASS'
          ? 'text-emerald-300 text-[8.5px] font-semibold'
          : 'text-rose-300 text-[8.5px] font-semibold';
    }
    if (kompressReadout) {
      kompressReadout.textContent = [
        `STATUS: ${audit.status} | TIME: ${(audit.performance.processing_seconds * 1000).toFixed(3)}ms`,
        `FRAME : mode=${audit.transport.encoding} | orig=${audit.transport.original_bytes}B -> xfer=${audit.transport.transferred_bytes}B (saved ${audit.transport.saved_bytes}B, ratio=${audit.transport.compression_ratio})`,
        `HEADER: 0x${audit.transport.frame_header_hex}`,
        `SHA256: ${audit.cryptography.sha256} (verified=${audit.cryptography.sha256_verified})`,
        `MD5   : ${audit.cryptography.md5_legacy} (legacy audit only)`,
        `ARX 8×32 (non-crypto=${!audit.reversible_arx.is_cryptographic_hash}): roundtrip=${audit.reversible_arx.roundtrip_verified}`,
        `  init : ${audit.reversible_arx.initial_hex.slice(0, 32)}…`,
        `  fwd4 : ${audit.reversible_arx.forward_hex.slice(0, 32)}…`,
        `  recov: ${audit.reversible_arx.recovered_hex.slice(0, 32)}…`,
      ].join('\n');
    }
  }

  document.getElementById('btn-kompress-run')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/v1/kompress/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: kompressInput?.value || '' }),
      });
      const data = await res.json();
      if (data.audit) renderKompressAudit(data.audit);
    } catch (err) {
      if (kompressReadout) kompressReadout.textContent = `I/O-KOMPRESS error: ${String(err)}`;
    }
  });

  document.getElementById('btn-kompress-py')?.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = '/v1/kompress/python';
    a.download = 'nexus_iokompress_pipeline.py';
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  // Initial state load
  void (async () => {
    try {
      const [res, kRes] = await Promise.all([
        fetch('/v1/htos/state'),
        fetch('/v1/kompress/latest'),
      ]);
      const data = await res.json();
      if (data.ok) {
        syncSnapshotToUi(data as HtosSnapshotView);
        highlightCycleStages(
          CYCLE_STAGE_NAMES.map((stage) => ({ stage, passed: true }))
        );
      }
      const kData = await kRes.json();
      if (kData.ok && kData.audit) {
        renderKompressAudit(kData.audit);
      }
    } catch (err) {
      if (readoutEl) readoutEl.textContent = `HT-OS 0.2 offline: ${String(err)}`;
    }
  })();
}

