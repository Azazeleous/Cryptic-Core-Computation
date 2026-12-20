/**
 * BERH Fourier Stream Cascade, Screen Reader Dwell Overlay & Browser MBR + Fixed VHD Packager
 *
 * Implements the full BERH Crucible suite:
 *  1. Bijective ARX Forward/Inverse mixing + (2k + 1)^2 odd-square residual correction
 *  2. Full Digit-Space + Multilingual Unicode GLYPH_POOLS mapper
 *  3. Web Streams API (ReadableStream -> TransformStream -> WritableStream)
 *  4. Conveyor Multi-Pass Inverse Redirect, Bottom-Horizon Pairing & Special Cases Sink
 *  5. W3C SVG drawBERHBridge / generateFourierPath ("10, 5, 2, 5" dash, R*phi^-2 / R*phi^-1 / 137.508 deg)
 *  6. Resizable, corner-anchored Screen Reader Cascade Overlay with 0-100% opacity & 100s dwell trigger
 *  7. Browser-native 512B MBR (0x55AA, 0x1BE) + Fixed .VHD ("conectix") disk image builder
 */

export const BERH_PHI = (1 + Math.sqrt(5)) / 2;
export const BERH_INV_PHI = 1 / BERH_PHI; // ~0.618034
export const BERH_INV_PHI_SQ = (3 - Math.sqrt(5)) / 2; // ~0.381966
export const BERH_GOLDEN_ANGLE = 2 * Math.PI * BERH_INV_PHI_SQ; // ~137.508 deg
export const BERH_SVG_NS = 'http://www.w3.org/2000/svg';

const K1 = 0x9e3779b9;
const K2 = 0x85ebca6b;
const COPRIME_MUL = 104729;
const COPRIME_INV = 2609034025;

export const rotl32 = (x: number, r: number): number => ((x << r) | (x >>> (32 - r))) >>> 0;
export const rotr32 = (x: number, r: number): number => ((x >>> r) | (x << (32 - r))) >>> 0;

export function forwardMix(x: number, passIdx: number): number {
  let s = (x ^ (K1 + passIdx)) >>> 0;
  s = rotl32(s, 13);
  s = Math.imul(s, COPRIME_MUL) >>> 0;
  return (s + K2) >>> 0;
}

export function inverseMix(y: number, passIdx: number): number {
  let s = (y - K2) >>> 0;
  s = Math.imul(s, COPRIME_INV) >>> 0;
  s = rotr32(s, 13);
  return (s ^ (K1 + passIdx)) >>> 0;
}

export function applyOddSquareCorrection(seed: number, passIdx: number): number {
  const root = (2 * passIdx + 1) >>> 0;
  return (seed + Math.imul(root, root)) >>> 0;
}

export const GLYPH_POOLS: ReadonlyArray<readonly [number, number]> = [
  [0x0030, 0x0039], // ASCII Digits
  [0x0660, 0x0669], // Arabic-Indic Digits
  [0x0966, 0x096f], // Devanagari Digits
  [0xff10, 0xff19], // Fullwidth Digits
  [0x1d7ce, 0x1d7ff], // Mathematical Digits
  [0x1f700, 0x1f773], // Alchemical Symbols
  [0x0391, 0x03c9], // Greek
  [0x0410, 0x044f], // Cyrillic
  [0x0621, 0x064a], // Arabic
  [0x0905, 0x0939], // Devanagari
  [0x3041, 0x3096], // Hiragana
  [0x4e00, 0x4f80], // CJK Ideographs
  [0xac00, 0xac80], // Hangul
  [0x16a0, 0x16ea], // Runic
];

export function mapMultilingualGlyph(val: number): string {
  const idx = Math.abs(Math.trunc(val)) % GLYPH_POOLS.length;
  const range = GLYPH_POOLS[idx];
  const span = range[1] - range[0] + 1;
  return String.fromCodePoint(range[0] + (Math.floor(Math.abs(val) / GLYPH_POOLS.length) % span));
}

export interface BerhStreamRecord {
  index: number;
  seed: number;
  state: number;
  hex: string;
  glyph: string;
  parity: 'EVEN' | 'ODD';
  pass: number;
}

export interface BerhVerifiedPair {
  fwdHex: string;
  invHex: string;
  glyph: string;
  parity: 'EVEN' | 'ODD';
  pass: number;
}

export interface BerhSpecialCase {
  finalHex: string;
  glyph: string;
  parity: 'EVEN' | 'ODD';
  passesExhausted: number;
}

export interface BerhFallingNode extends BerhStreamRecord {
  x: number;
  y: number;
  vy: number;
}

export interface BerhCrucibleState {
  fwdItems: BerhStreamRecord[];
  revItems: BerhStreamRecord[];
  verifiedPairs: BerhVerifiedPair[];
  specialCases: BerhSpecialCase[];
  fallingNodes: BerhFallingNode[];
  recycledCount: number;
  streamedCount: number;
  targetMask: number;
  maxPasses: number;
  lastRunAt: string | null;
}

export function generateFourierPath(s: { x: number; y: number }, e: { x: number; y: number }): string {
  const dx = e.x - s.x;
  const dy = e.y - s.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const steps = 48;
  let d = `M ${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const envelope = Math.sin(Math.PI * t);
    const harmonic =
      Math.sin(t * Math.PI * 4) * 18 +
      Math.sin(t * Math.PI * 10 * BERH_INV_PHI) * 9 +
      Math.cos(t * Math.PI * 16 * BERH_INV_PHI_SQ) * 4.5;
    const px = s.x + dx * t + nx * harmonic * envelope;
    const py = s.y + dy * t + ny * harmonic * envelope;
    d += ` L ${px.toFixed(1)} ${py.toFixed(1)}`;
  }
  return d;
}

export function drawBERHBridge(
  svgEl: SVGSVGElement,
  sNode: { x: number; y: number },
  eTarget: { x: number; y: number }
): void {
  const path = document.createElementNS(BERH_SVG_NS, 'path');
  path.setAttribute('d', generateFourierPath(sNode, eTarget));
  path.setAttribute('class', 'connector strange-loop');
  path.style.fill = 'none';
  path.style.stroke = 'url(#fourierGrad)';
  path.style.strokeWidth = '1.65';
  path.style.opacity = '0.72';
  path.style.strokeDasharray = '10, 5, 2, 5';
  svgEl.appendChild(path);
}

/**
 * Computes deterministic Fourier superposition curve samples for Recharts/D3/ZIP exports.
 */
export function computeFourierHarmonicCurve(steps = 48): Array<{
  t: number;
  fourierWave: number;
  sagnacEnvelope: number;
  goldenShell: number;
}> {
  const out: Array<{ t: number; fourierWave: number; sagnacEnvelope: number; goldenShell: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const env = Math.sin(Math.PI * t);
    const harmonic =
      Math.sin(t * Math.PI * 4) * 18 +
      Math.sin(t * Math.PI * 10 * BERH_INV_PHI) * 9 +
      Math.cos(t * Math.PI * 16 * BERH_INV_PHI_SQ) * 4.5;
    out.push({
      t: Number(t.toFixed(3)),
      fourierWave: Number((harmonic * env).toFixed(4)),
      sagnacEnvelope: Number((env * 24 * BERH_INV_PHI).toFixed(4)),
      goldenShell: Number((Math.cos(t * BERH_GOLDEN_ANGLE * 4) * 12 * BERH_INV_PHI_SQ).toFixed(4)),
    });
  }
  return out;
}

/**
 * Builds a valid 512-byte MBR + payload sectors + 512-byte Fixed VHD ("conectix") container.
 */
export function buildMbrAndVhdImage(payloadJsonString: string): ArrayBuffer {
  const encoder = new TextEncoder();
  const payloadBytes = encoder.encode(payloadJsonString);
  const dataSectors = Math.max(1, Math.ceil(payloadBytes.length / 512));
  const totalBytes = (1 + dataSectors + 1) * 512;
  const diskBuffer = new ArrayBuffer(totalBytes);
  const view = new DataView(diskBuffer);
  const u8 = new Uint8Array(diskBuffer);

  // Sector 0: MBR Partition Entry #1 at offset 0x1BE (446)
  view.setUint8(446 + 0, 0x80); // Bootable
  view.setUint8(446 + 4, 0x83); // Partition type Linux/Data
  view.setUint32(446 + 8, 1, true); // Start LBA = sector 1
  view.setUint32(446 + 12, dataSectors, true); // Sector count
  view.setUint8(510, 0x55);
  view.setUint8(511, 0xaa);

  // Sector 1..N: Serialized Verified + Special Cases + SG-9 Telemetry Payload
  u8.set(payloadBytes, 512);

  // Final Sector: Fixed VHD Footer ("conectix")
  const footerOffset = totalBytes - 512;
  const cookie = encoder.encode('conectix');
  u8.set(cookie, footerOffset);
  view.setUint32(footerOffset + 8, 0x00000002, false); // Features: Reserved
  view.setUint32(footerOffset + 12, 0x00010000, false); // File Format Version 1.0
  view.setBigUint64(footerOffset + 16, 0xffffffffffffffffn, false); // Fixed VHD Data Offset
  view.setBigUint64(footerOffset + 40, BigInt(totalBytes - 512), false); // Original Size
  view.setBigUint64(footerOffset + 48, BigInt(totalBytes - 512), false); // Current Size
  view.setUint32(footerOffset + 60, 2, false); // Disk Type = 2 (Fixed Hard Disk)

  return diskBuffer;
}

export class BerhCrucibleEngine {
  public state: BerhCrucibleState = {
    fwdItems: [],
    revItems: [],
    verifiedPairs: [],
    specialCases: [],
    fallingNodes: [],
    recycledCount: 0,
    streamedCount: 0,
    targetMask: 0x4fffffff,
    maxPasses: 4,
    lastRunAt: null,
  };

  public overlayVisible = false;
  public bridgesVisible = false;
  public opacityPct = 88;
  public corner: 'tr' | 'tl' | 'br' | 'bl' = 'tr';
  public dwellEnabled = false;

  private dwellTimeout: number | null = null;
  private rafStarted = false;
  private vortexPhase = 0;
  private onUpdateCallbacks: Array<() => void> = [];

  public onUpdate(cb: () => void): () => void {
    this.onUpdateCallbacks.push(cb);
    return () => {
      this.onUpdateCallbacks = this.onUpdateCallbacks.filter((x) => x !== cb);
    };
  }

  private emitUpdate(): void {
    for (const cb of this.onUpdateCallbacks) {
      try {
        cb();
      } catch {
        // ignore listener errors
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia-berh-updated', { detail: this.getSummary() }));
    }
  }

  public getSummary() {
    return {
      streamedCount: this.state.streamedCount,
      verifiedCount: this.state.verifiedPairs.length,
      recycledCount: this.state.recycledCount,
      specialCasesCount: this.state.specialCases.length,
      fallingCount: this.state.fallingNodes.length,
      overlayVisible: this.overlayVisible,
      bridgesVisible: this.bridgesVisible,
      dwellEnabled: this.dwellEnabled,
      opacityPct: this.opacityPct,
      corner: this.corner,
      lastRunAt: this.state.lastRunAt,
    };
  }

  public createSeedReadableStream(startSeed: number, totalCount: number): ReadableStream<BerhStreamRecord> {
    let index = 0;
    return new ReadableStream<BerhStreamRecord>({
      pull(controller) {
        if (index >= totalCount) {
          controller.close();
          return;
        }
        const batchEnd = Math.min(totalCount, index + 8);
        for (; index < batchEnd; index++) {
          const seed = (startSeed + Math.imul(index, 34)) >>> 0;
          const mixed = forwardMix(seed, 1);
          controller.enqueue({
            index,
            seed,
            state: mixed,
            hex: '0x' + mixed.toString(16).toUpperCase().padStart(8, '0'),
            glyph: mapMultilingualGlyph(mixed),
            parity: (mixed & 1) === 0 ? 'EVEN' : 'ODD',
            pass: 1,
          });
        }
      },
    });
  }

  public createSequentialTransformStream(): TransformStream<BerhStreamRecord, BerhStreamRecord> {
    const sequenceBuffer: BerhStreamRecord[] = [];
    return new TransformStream<BerhStreamRecord, BerhStreamRecord>({
      transform: (record, controller) => {
        sequenceBuffer.push(record);
        sequenceBuffer.sort((a, b) => a.index - b.index);
        this.state.fwdItems.push(record);
        this.state.revItems = [...this.state.fwdItems].reverse();
        this.state.streamedCount++;
        controller.enqueue(record);
      },
    });
  }

  public createScreenReaderWritableStream(canvasWidth = 320): WritableStream<BerhStreamRecord> {
    return new WritableStream<BerhStreamRecord>({
      write: (record) => {
        const srCanvas =
          typeof document !== 'undefined'
            ? (document.getElementById('srCascadeCanvas') as HTMLCanvasElement | null)
            : null;
        const w = srCanvas?.clientWidth || canvasWidth;
        if (this.overlayVisible) {
          this.state.fallingNodes.push({
            ...record,
            x: 14 + ((record.index * 37) % Math.max(48, w - 95)),
            y: 14,
            vy: 1.5 + (record.state % 5) * 0.35,
          });
        } else {
          // Overlay hidden: immediately settle horizon pass in stream pipeline so metrics stay live
          this.runConveyorMultiPass(record);
        }
      },
    });
  }

  public runConveyorMultiPass(record: BerhStreamRecord): void {
    const targetMask = this.state.targetMask >>> 0;
    const maxPasses = Math.max(1, Math.min(12, this.state.maxPasses));
    let current = { ...record };

    for (let p = 1; p <= maxPasses; p++) {
      const invSeed = inverseMix(current.state, current.pass);
      const invHex = '0x' + invSeed.toString(16).toUpperCase().padStart(8, '0');
      if (current.state <= targetMask) {
        this.state.verifiedPairs.push({
          fwdHex: current.hex,
          invHex,
          glyph: current.glyph,
          parity: current.parity,
          pass: p,
        });
        if (this.state.verifiedPairs.length > 512) this.state.verifiedPairs.shift();
        return;
      }
      this.state.recycledCount++;
      const correctedSeed = applyOddSquareCorrection(invSeed, p + 1);
      const nextState = forwardMix(correctedSeed, p + 1);
      current = {
        ...current,
        seed: correctedSeed,
        state: nextState,
        hex: '0x' + nextState.toString(16).toUpperCase().padStart(8, '0'),
        glyph: mapMultilingualGlyph(nextState),
        parity: (nextState & 1) === 0 ? 'EVEN' : 'ODD',
        pass: p + 1,
      };
    }

    this.state.specialCases.push({
      finalHex: current.hex,
      glyph: current.glyph,
      parity: current.parity,
      passesExhausted: maxPasses,
    });
    if (this.state.specialCases.length > 256) this.state.specialCases.shift();
  }

  public async launchReadablePipeline(opts?: {
    streamCount?: number;
    startSeed?: number;
    targetMaskHex?: string;
    maxPasses?: number;
  }): Promise<BerhCrucibleState> {
    const totalCount = Math.max(51, Math.min(4096, Math.trunc(opts?.streamCount ?? 180)));
    const startSeed = Math.max(1, Math.trunc(opts?.startSeed ?? 104729));
    const parsedMask = opts?.targetMaskHex ? parseInt(opts.targetMaskHex, 16) : this.state.targetMask;
    this.state.targetMask = (Number.isFinite(parsedMask) && parsedMask > 0 ? parsedMask : 0x4fffffff) >>> 0;
    this.state.maxPasses = Math.max(1, Math.min(12, Math.trunc(opts?.maxPasses ?? this.state.maxPasses)));

    this.state.fwdItems = [];
    this.state.revItems = [];
    this.state.verifiedPairs = [];
    this.state.specialCases = [];
    this.state.fallingNodes = [];
    this.state.recycledCount = 0;
    this.state.streamedCount = 0;
    this.state.lastRunAt = new Date().toISOString();

    const readable = this.createSeedReadableStream(startSeed, totalCount);
    const transformer = this.createSequentialTransformStream();
    const writable = this.createScreenReaderWritableStream();
    await readable.pipeThrough(transformer).pipeTo(writable);

    this.renderSvgBridges();
    this.emitUpdate();
    return this.state;
  }

  public renderSvgBridges(): void {
    if (typeof document === 'undefined') return;
    const svg = document.getElementById('berh-svg-layer') as SVGSVGElement | null;
    if (!svg) return;
    Array.from(svg.querySelectorAll('path')).forEach((p) => p.remove());
    if (!this.bridgesVisible) {
      svg.style.display = 'none';
      return;
    }
    svg.style.display = 'block';
    const w = svg.clientWidth || window.innerWidth;
    const h = svg.clientHeight || window.innerHeight;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) * 0.36;
    const count = Math.min(34, Math.max(12, this.state.fwdItems.length));

    for (let i = 0; i < count; i += 2) {
      const t1 = i * BERH_GOLDEN_ANGLE;
      const r1 = maxR * BERH_INV_PHI_SQ;
      const sNode = { x: cx + Math.cos(t1) * r1, y: cy + Math.sin(t1) * r1 };
      const t2 = (i + 1) * BERH_GOLDEN_ANGLE + Math.PI;
      const r2 = maxR * BERH_INV_PHI;
      const eTarget = { x: cx + Math.cos(t2) * r2, y: cy + Math.sin(t2) * r2 };
      drawBERHBridge(svg, sNode, eTarget);
    }
  }

  public buildVhdBuffer(extraPayload?: Record<string, unknown>): ArrayBuffer {
    const packageObj = {
      schema: 'BERH_CRUCIBLE_VHD_V1',
      timestamp: new Date().toISOString(),
      streamedCount: this.state.streamedCount,
      recycledCount: this.state.recycledCount,
      verifiedPairs: this.state.verifiedPairs.slice(-128),
      specialCases: this.state.specialCases.slice(-128),
      ...(extraPayload || {}),
    };
    return buildMbrAndVhdImage(JSON.stringify(packageObj, null, 2));
  }

  public async exportVhdPackage(extraPayload?: Record<string, unknown>): Promise<{
    bytes: number;
    method: 'fs_access' | 'blob_download';
  }> {
    const vhdBuffer = this.buildVhdBuffer(extraPayload);
    const win = window as unknown as {
      showSaveFilePicker?: (opts: unknown) => Promise<{
        createWritable: () => Promise<{ write: (data: ArrayBuffer) => Promise<void>; close: () => Promise<void> }>;
      }>;
    };
    if (win.showSaveFilePicker) {
      try {
        const handle = await win.showSaveFilePicker({
          suggestedName: 'crucible_vortex_package.vhd',
          types: [
            {
              description: 'Virtual Hard Disk Image (MBR + Fixed VHD)',
              accept: { 'application/octet-stream': ['.vhd', '.img'] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(vhdBuffer);
        await writable.close();
        return { bytes: vhdBuffer.byteLength, method: 'fs_access' };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { bytes: 0, method: 'fs_access' };
        }
      }
    }
    const blob = new Blob([vhdBuffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'crucible_vortex_package.vhd';
    a.click();
    URL.revokeObjectURL(url);
    return { bytes: vhdBuffer.byteLength, method: 'blob_download' };
  }

  public setOverlayVisible(visible: boolean): void {
    this.overlayVisible = visible;
    if (typeof document !== 'undefined') {
      const el = document.getElementById('srOverlay');
      if (el) el.classList.toggle('hidden-dwell', !visible);
    }
    this.emitUpdate();
  }

  public setOpacity(pct: number): void {
    this.opacityPct = Math.max(0, Math.min(100, Math.round(pct)));
    if (typeof document !== 'undefined') {
      const el = document.getElementById('srOverlay');
      if (el) el.style.opacity = (this.opacityPct / 100).toFixed(2);
    }
  }

  public setCorner(corner: 'tr' | 'tl' | 'br' | 'bl'): void {
    this.corner = corner;
    if (typeof document !== 'undefined') {
      const el = document.getElementById('srOverlay');
      if (el) {
        el.style.top = corner.startsWith('t') ? '64px' : 'auto';
        el.style.bottom = corner.startsWith('b') ? '14px' : 'auto';
        el.style.left = corner.endsWith('l') ? '392px' : 'auto';
        el.style.right = corner.endsWith('r') ? '14px' : 'auto';
      }
    }
  }

  public setDwellMode(enabled: boolean): void {
    this.dwellEnabled = enabled;
    if (enabled) {
      this.resetDwellTimer();
    } else if (this.dwellTimeout !== null) {
      window.clearTimeout(this.dwellTimeout);
      this.dwellTimeout = null;
    }
    this.emitUpdate();
  }

  public resetDwellTimer = (): void => {
    if (!this.dwellEnabled) return;
    this.setOverlayVisible(false);
    if (this.dwellTimeout !== null) window.clearTimeout(this.dwellTimeout);
    const statusEl = document.getElementById('berh-dwell-status');
    if (statusEl) statusEl.textContent = 'Dwell Timer: Active (waiting 100s idle...)';
    this.dwellTimeout = window.setTimeout(() => {
      this.setOverlayVisible(true);
      if (statusEl) statusEl.textContent = 'Dwell Timer: Triggered after 100s idle';
    }, 100_000);
  };

  public ensureDomLayersMounted(): void {
    if (typeof document === 'undefined') return;

    // 1. W3C SVG Layer (#berh-svg-layer)
    if (!document.getElementById('berh-svg-layer')) {
      const svg = document.createElementNS(BERH_SVG_NS, 'svg');
      svg.setAttribute('id', 'berh-svg-layer');
      svg.setAttribute('xmlns', BERH_SVG_NS);
      svg.style.position = 'fixed';
      svg.style.inset = '0';
      svg.style.width = '100%';
      svg.style.height = '100%';
      svg.style.pointerEvents = 'none';
      svg.style.zIndex = '5';
      svg.style.display = this.bridgesVisible ? 'block' : 'none';

      const defs = document.createElementNS(BERH_SVG_NS, 'defs');
      const grad = document.createElementNS(BERH_SVG_NS, 'linearGradient');
      grad.setAttribute('id', 'fourierGrad');
      grad.setAttribute('x1', '0%');
      grad.setAttribute('y1', '0%');
      grad.setAttribute('x2', '100%');
      grad.setAttribute('y2', '0%');

      const stops = [
        { offset: '0%', color: '#4fd1c5' },
        { offset: '50%', color: '#e53e3e' },
        { offset: '100%', color: '#ecc94b' },
      ];
      for (const s of stops) {
        const stop = document.createElementNS(BERH_SVG_NS, 'stop');
        stop.setAttribute('offset', s.offset);
        stop.setAttribute('stop-color', s.color);
        grad.appendChild(stop);
      }
      defs.appendChild(grad);
      svg.appendChild(defs);
      document.body.appendChild(svg);
    }

    // 2. Resizable Corner-Anchored Screen Reader Cascade Overlay (#srOverlay)
    if (!document.getElementById('srOverlay')) {
      const style = document.createElement('style');
      style.textContent = `
        #srOverlay {
          position: fixed; top: 64px; right: 14px; width: 320px; height: 340px;
          min-width: 230px; min-height: 180px; resize: both; overflow: hidden;
          background: rgba(9, 12, 20, 0.88); border: 1px solid rgba(229, 62, 62, 0.72);
          border-radius: 10px; box-shadow: 0 10px 32px rgba(0,0,0,0.82);
          display: flex; flex-direction: column; z-index: 40; transition: opacity 0.2s ease;
          font-family: 'JetBrains Mono', ui-monospace, monospace;
        }
        #srOverlay.hidden-dwell { display: none; }
      `;
      document.head.appendChild(style);

      const overlay = document.createElement('div');
      overlay.id = 'srOverlay';
      overlay.className = this.overlayVisible ? '' : 'hidden-dwell';
      overlay.setAttribute('role', 'region');
      overlay.setAttribute('aria-label', 'Screen Reader Cascade Scan Output');
      overlay.style.opacity = (this.opacityPct / 100).toFixed(2);

      const hdr = document.createElement('div');
      hdr.className = 'flex justify-between items-center px-2.5 py-1.5 text-[10px] text-rose-200 bg-rose-950/50 border-b border-rose-500/40';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = 'SR CASCADE SCANNER (BERH)';
      const badgeWrap = document.createElement('div');
      badgeWrap.className = 'flex items-center gap-2';
      const badgeSpan = document.createElement('span');
      badgeSpan.id = 'srHorizonBadge';
      badgeSpan.className = 'text-amber-300';
      badgeSpan.textContent = 'Horizon: 0 paired';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = '×';
      closeBtn.className = 'px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs leading-none';
      closeBtn.addEventListener('click', () => this.setOverlayVisible(false));
      badgeWrap.append(badgeSpan, closeBtn);
      hdr.append(titleSpan, badgeWrap);

      const canvas = document.createElement('canvas');
      canvas.id = 'srCascadeCanvas';
      canvas.className = 'w-full flex-1 block';

      const footer = document.createElement('div');
      footer.id = 'srSummaryFooter';
      footer.className = 'px-2 py-1 text-[9px] text-amber-300 bg-slate-950 border-t border-slate-800';
      footer.textContent = 'Awaiting ReadableStream pipe...';

      overlay.append(hdr, canvas, footer);
      document.body.appendChild(overlay);
    }

    if (!this.rafStarted) {
      this.rafStarted = true;
      ['mousemove', 'keydown', 'pointerdown', 'wheel'].forEach((evt) => {
        window.addEventListener(evt, this.resetDwellTimer, { passive: true });
      });
      this.startAnimationLoop();
    }
  }

  private startAnimationLoop(): void {
    const step = () => {
      // 1. Animate Screen Reader Cascade Canvas if visible
      if (this.overlayVisible) {
        const srCanvas = document.getElementById('srCascadeCanvas') as HTMLCanvasElement | null;
        if (srCanvas) {
          const w = srCanvas.clientWidth;
          const h = srCanvas.clientHeight;
          const ctx = srCanvas.getContext('2d');
          if (ctx && w > 0 && h > 0) {
            if (srCanvas.width !== w || srCanvas.height !== h) {
              srCanvas.width = w;
              srCanvas.height = h;
            }
            ctx.fillStyle = 'rgba(7, 9, 15, 0.28)';
            ctx.fillRect(0, 0, w, h);
            const horizonY = h - 18;
            ctx.strokeStyle = 'rgba(229, 62, 62, 0.72)';
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(0, horizonY);
            ctx.lineTo(w, horizonY);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = '10.5px monospace';

            const survivors: BerhFallingNode[] = [];
            for (const node of this.state.fallingNodes) {
              node.y += node.vy;
              ctx.fillStyle = node.parity === 'EVEN' ? '#4fd1c5' : '#ecc94b';
              ctx.fillText(`${node.hex} ${node.glyph}`, node.x, node.y);
              if (node.y >= horizonY) {
                this.runConveyorMultiPass(node);
              } else {
                survivors.push(node);
              }
            }
            this.state.fallingNodes = survivors;

            const badge = document.getElementById('srHorizonBadge');
            const footer = document.getElementById('srSummaryFooter');
            if (badge) badge.textContent = `Horizon: ${this.state.verifiedPairs.length} paired`;
            if (footer) {
              footer.textContent = `Falling: ${survivors.length} | Verified: ${this.state.verifiedPairs.length} | Special: ${this.state.specialCases.length}`;
            }
          }
        }
      }

      // 2. Animate embedded Mini Vortex Canvas if present in panel
      const vCanvas = document.getElementById('berh-vortex-canvas') as HTMLCanvasElement | null;
      if (vCanvas && vCanvas.offsetParent !== null) {
        const w = vCanvas.clientWidth || 300;
        const h = vCanvas.clientHeight || 130;
        const vCtx = vCanvas.getContext('2d');
        if (vCtx) {
          if (vCanvas.width !== w || vCanvas.height !== h) {
            vCanvas.width = w;
            vCanvas.height = h;
          }
          const cx = w / 2;
          const cy = h / 2;
          const maxR = Math.min(w, h) * 0.44;
          vCtx.clearRect(0, 0, w, h);
          vCtx.strokeStyle = 'rgba(236, 201, 75, 0.5)';
          vCtx.lineWidth = 1.25;
          vCtx.beginPath();
          vCtx.arc(cx, cy, maxR * BERH_INV_PHI, 0, Math.PI * 2);
          vCtx.stroke();

          vCtx.save();
          vCtx.strokeStyle = '#e53e3e';
          vCtx.lineWidth = 1.5;
          vCtx.setLineDash([5, 4]);
          vCtx.beginPath();
          vCtx.arc(cx, cy, maxR * BERH_INV_PHI_SQ, 0, Math.PI * 2);
          vCtx.stroke();
          vCtx.restore();

          const items = this.state.fwdItems;
          vCtx.font = '10px monospace';
          vCtx.textAlign = 'center';
          vCtx.textBaseline = 'middle';
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const frac = i / Math.max(1, items.length);
            const theta =
              i * BERH_GOLDEN_ANGLE +
              (it.parity === 'EVEN' ? this.vortexPhase : -this.vortexPhase * (21 / 34));
            const r = maxR * Math.sqrt(frac);
            vCtx.fillStyle = it.parity === 'EVEN' ? '#4fd1c5' : '#ecc94b';
            vCtx.fillText(it.glyph, cx + Math.cos(theta) * r, cy + Math.sin(theta) * r);
          }
          vCtx.fillStyle = '#ffffff';
          vCtx.font = 'bold 13px serif';
          vCtx.fillText('🜍‍☿‍🜔', cx, cy);
          this.vortexPhase += 0.004;
        }
      }

      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

export const globalBerhEngine = new BerhCrucibleEngine();
