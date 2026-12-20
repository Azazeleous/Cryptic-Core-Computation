/**
 * Pure M.E.T.H.A.M.A.T.I.C.S. × UMETA — Link-Sourced Hue Gradients,
 * Ceerara Sprocket/Inverse-Sump VHD Cache, Dual-Endian Pi-Tail,
 * 58-Bit Weyl–Hermite–Gödel Golden Braid & Cassini–Binet Fibonacci Suite
 *
 * Also serves as the unified Master Clock, Speed, Fill-Order Mode,
 * and URL-Param Synchronization Bus across Three.js Blocks/Prisms/Merkle,
 * Quine-of-Quines Sprockets, D3 Charts, and Recharts.
 */

export const TELEMETRY_SCALAR = Math.sqrt(1e-12); // 1e-6 microsecond alignment scalar
export const C_LIGHT_KMS = 299792.458;
export const T_TICK_MS = 21.184;
export const KM_PER_TICK = 6350.8;
export const AXIAL_TILT_DEG = 23.44;
export const CYCLE_SEC = 360;
export const MIDPOINT_SEC = 180;

export const PHI = (1.0 + Math.sqrt(5.0)) / 2.0;
export const GOLDEN_ANGLE = Math.PI * (3.0 - Math.sqrt(5.0));
export const GODEL_THETA_BASE = Math.PI / Math.pow(PHI, 3);
export const MASK_58 = (1n << 58n) - 1n;

export const UMETA_G = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const UMETA_P =
  'ACRSY|ELUOV|IARGD|TINCX|AALMN|LNEUP| SERH|EREMO|SOUOR|EPRGI|NHTIA|AIIAN|NCANT|CEICY|E   |    ';
export const UMETA_S = [
  'AJSIAAQAA', // 00%..18%: Cryo Serenity     | Hue 240° | cryo-dissolve
  'EGTHBBPBB', // 18%..38%: Lucid Equilibrium | Hue 197° | harmonic-wave
  'KEUICCOCC', // 38%..60%: Vital Resonance   | Hue 149° | resonant-phase
  'PCVJDDODD', // 60%..82%: Radiant Urgency   | Hue 096° | solar-flush
  'VAYKEEQEE', // 82%..100%: Critical Euphoria| Hue 043° | plasma-implosion
] as const;
export const UMETA_ANIMS = [
  'cryo-dissolve',
  'harmonic-wave',
  'resonant-phase',
  'solar-flush',
  'plasma-implosion',
] as const;

export type QuineFillOrderMode =
  | 'sequential'
  | 'forwardAlternating'
  | 'inverseMirror'
  | 'inverseMirrorInverse'
  | 'inverseOfInversedForward';

export const QUINE_FILL_MODE_LABELS: Record<QuineFillOrderMode, string> = {
  sequential: 'Sequential Forward',
  forwardAlternating: 'Forward Alternating (Lo/Hi)',
  inverseMirror: 'Inverse Mirror (180°)',
  inverseMirrorInverse: 'Inverse-Mirror-Inverse (Alt)',
  inverseOfInversedForward: 'Inverse-of-Inversed Forward (Tail→0)',
};

export interface UmetaFrame {
  s: number;
  x: number;
  p: number;
  f: number;
  h: number;
  u: number;
  l: number;
  hex: string;
  meta: string;
  emo: string;
  anim: string;
}

export interface AlignedHueLinkSpec {
  params: Record<string, string>;
  linkHref: string;
  gradientFill: string;
  inverseGradientFill: string;
}

export interface CeeraraSprocketNode {
  tick: number;
  emo: string;
  meta: string;
  hue: number;
  sat: number;
  lit: number;
  hex: string;
  linkHref: string;
  alignedParams: Record<string, string>;
  gradientFill: string;
}

export interface CeeraraInverseSumpNode extends CeeraraSprocketNode {
  sumpRole: 'INVERSE_OVERFLOW';
  inverseHue: number;
  inverseGradientFill: string;
}

export interface CeeraraVhdSnapshot {
  source: string;
  timingScalar: number;
  gatheredCycles: number;
  totalSectors: number;
  activeLinkHref: string;
  sprocketForward: CeeraraSprocketNode[];
  inverseSump: CeeraraInverseSumpNode[];
  sequentialForwardVhd: Array<{
    band: number;
    sector: number;
    tick: number;
    linkHref: string;
    frame: UmetaFrame;
  }>;
  cliSyncTail: string[];
}

export interface MasterSyncState {
  simTimeSec: number;
  speedMultiplier: number; // 1..64x burst / playback scalar
  dThetaSign: 1 | -1;
  dThetaMag: number; // e.g. 0.0157 rad
  fillOrderMode: QuineFillOrderMode;
  godelActive: boolean;
  cVal: number; // 0..100 UMETA thermal %
  activeTick: number;
  h: number;
  u: number;
  l: number;
  invH: number;
  hex: string;
  meta: string;
  emo: string;
  anim: string;
  activeLinkHref: string;
  gradientFill: string;
  inverseGradientFill: string;
  directionMode: 'FORWARD' | 'INVERSE_RETURN';
}

export function hslToHexCss(hDeg: number, sPct: number, lPct: number): string {
  const h = ((Math.round(hDeg) % 360) + 360) % 360;
  const u = Math.max(0, Math.min(100, Math.round(sPct)));
  const l = Math.max(0, Math.min(100, Math.round(lPct)));
  const chan = (q: number): string => {
    const w = (q + h / 30) % 12;
    const y = (u / 100) * Math.min(l / 100, 1 - l / 100);
    const r = l / 100 - y * Math.max(-1, Math.min(w - 3, 9 - w, 1));
    return Math.round(r * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${chan(0)}${chan(8)}${chan(4)}`.toUpperCase();
}

export function hslToNormalizedRgb(hDeg: number, sPct: number, lPct: number): [number, number, number] {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const chan = (q: number): number => {
    const w = (q + h / 30) % 12;
    const y = s * Math.min(l, 1 - l);
    return Math.max(0, Math.min(1, l - y * Math.max(-1, Math.min(w - 3, 9 - w, 1))));
  };
  return [chan(0), chan(8), chan(4)];
}

/**
 * TypeScript parity implementation of UMETA alphabet-packed emotional & thermal decoder.
 */
export function umetaDecode(t: number, dt: number, c: number): UmetaFrame {
  const n = t + dt * 6;
  const x = n >= 360 ? 1 : 0;
  const s = Number((((n % 360) + 360) % 360).toFixed(4));
  const p = Number(Math.max(0, Math.min(100, Number.isFinite(c) ? c : 50)).toFixed(2));
  const f = Number((p * 1.8 + 32).toFixed(1));

  let k: string = UMETA_S[0];
  for (const candidate of UMETA_S) {
    if (p >= UMETA_G.indexOf(candidate[0]) * 4) {
      k = candidate;
    }
  }

  const h = Math.round(((240 - p * 2.4) % 360 + 360) % 360);
  const u = Math.round(72 + p * 0.26);
  const l = Math.round(44 + Math.sin((p / 100) * Math.PI) * 14);
  const hex = hslToHexCss(h, u, l);

  const col = UMETA_G.indexOf(k[5]);
  const length = UMETA_G.indexOf(k[6]);
  const rows = UMETA_P.split('|');
  let emo = '';
  for (let i = 0; i < length; i++) {
    const row = rows[i];
    if (row && col >= 0 && col < row.length) {
      emo += row[col];
    }
  }
  emo = emo.trim() || 'SERENITY';
  const animIdx = Math.max(0, Math.min(UMETA_ANIMS.length - 1, UMETA_G.indexOf(k[4])));
  const anim = UMETA_ANIMS[animIdx];

  return { s, x, p, f, h, u, l, hex, meta: k, emo, anim };
}

export function buildAlignedHueLink(
  frame: UmetaFrame,
  alignedTick: number,
  forcedInvHue: number | null = null,
  fillMode: QuineFillOrderMode = 'sequential',
  speedMultiplier = 8
): AlignedHueLinkSpec {
  const h = ((Math.round(frame.h) % 360) + 360) % 360;
  const u = Math.max(0, Math.min(100, Math.round(frame.u)));
  const l = Math.max(0, Math.min(100, Math.round(frame.l)));
  const invH =
    forcedInvHue !== null
      ? ((Math.round(forcedInvHue) % 360) + 360) % 360
      : (h + 180) % 360;

  const paramsObj: Record<string, string> = {
    c: Number(frame.p).toFixed(2),
    t: Number(frame.s).toFixed(2),
    tick: Number(alignedTick).toFixed(9),
    h: String(h),
    u: String(u),
    l: String(l),
    inv_h: String(invH),
    meta: frame.meta,
    emo: frame.emo,
    hex: frame.hex,
    mode: fillMode,
    burst: String(speedMultiplier),
  };

  const sp = new URLSearchParams(paramsObj);
  const linkHref = `?${sp.toString()}`;
  return {
    params: paramsObj,
    linkHref,
    gradientFill: `linear-gradient(135deg, hsl(${h}, ${u}%, ${l}%), ${frame.hex})`,
    inverseGradientFill: `linear-gradient(315deg, hsl(${invH}, 82%, 48%), hsl(${h}, 70%, 35%))`,
  };
}

export function parseLinkGradientParams(searchStr: string): Partial<MasterSyncState> {
  const query = searchStr.startsWith('?') ? searchStr.slice(1) : searchStr;
  const sp = new URLSearchParams(query);
  const out: Partial<MasterSyncState> = {};

  const cNum = Number(sp.get('c'));
  if (sp.has('c') && Number.isFinite(cNum)) out.cVal = Math.max(0, Math.min(100, cNum));

  const tNum = Number(sp.get('t'));
  if (sp.has('t') && Number.isFinite(tNum)) out.simTimeSec = ((tNum % 360) + 360) % 360;

  const tickNum = Number(sp.get('tick'));
  if (sp.has('tick') && Number.isFinite(tickNum)) out.activeTick = tickNum;

  const hNum = Number(sp.get('h'));
  if (sp.has('h') && Number.isFinite(hNum)) out.h = ((Math.round(hNum) % 360) + 360) % 360;

  const uNum = Number(sp.get('u'));
  if (sp.has('u') && Number.isFinite(uNum)) out.u = Math.max(0, Math.min(100, Math.round(uNum)));

  const lNum = Number(sp.get('l'));
  if (sp.has('l') && Number.isFinite(lNum)) out.l = Math.max(0, Math.min(100, Math.round(lNum)));

  const invHNum = Number(sp.get('inv_h'));
  if (sp.has('inv_h') && Number.isFinite(invHNum)) out.invH = ((Math.round(invHNum) % 360) + 360) % 360;

  const meta = sp.get('meta');
  if (meta) out.meta = meta;

  const emo = sp.get('emo');
  if (emo) out.emo = emo;

  const hex = sp.get('hex');
  if (hex && /^#[0-9A-Fa-f]{6}$/.test(hex)) out.hex = hex.toUpperCase();

  const mode = sp.get('mode') as QuineFillOrderMode | null;
  if (
    mode &&
    ['sequential', 'forwardAlternating', 'inverseMirror', 'inverseMirrorInverse', 'inverseOfInversedForward'].includes(mode)
  ) {
    out.fillOrderMode = mode;
  }

  const burst = Number(sp.get('burst'));
  if (sp.has('burst') && Number.isFinite(burst) && burst >= 1 && burst <= 64) {
    out.speedMultiplier = Math.round(burst);
  }

  return out;
}

export function applyLinkGradientToCss(linkHref: string, pushHistory = false): MasterSyncState {
  const parsed = parseLinkGradientParams(linkHref);
  const nextState = setMasterSyncParams(parsed, false);

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.style.setProperty('--h', String(nextState.h));
    root.style.setProperty('--u', `${nextState.u}%`);
    root.style.setProperty('--l', `${nextState.l}%`);
    root.style.setProperty('--inv-h', String(nextState.invH));
    root.style.setProperty('--hex', nextState.hex);
    root.style.setProperty('--active-gradient', nextState.gradientFill);
    root.style.setProperty('--inverse-gradient', nextState.inverseGradientFill);
    if (document.body) {
      document.body.dataset.meta = nextState.meta;
      document.body.dataset.emotion = nextState.emo;
    }
  }

  if (pushHistory && typeof window !== 'undefined' && window.history && window.location.protocol !== 'about:') {
    try {
      const q = nextState.activeLinkHref.startsWith('?')
        ? nextState.activeLinkHref
        : `?${nextState.activeLinkHref}`;
      window.history.replaceState(null, '', q);
    } catch {
      // Ignore sandboxed iframe history restriction
    }
  }

  return nextState;
}

// ============================================================================
// MASTER SYNCHRONIZED CLOCK, SPEED & URL PARAMS BUS
// ============================================================================

const initialFrame = umetaDecode(74.5, 0.04, 52.0);
const initialLink = buildAlignedHueLink(initialFrame, TELEMETRY_SCALAR * 74, null, 'sequential', 8);

let masterState: MasterSyncState = {
  simTimeSec: 74.5,
  speedMultiplier: 8,
  dThetaSign: 1,
  dThetaMag: 0.0157,
  fillOrderMode: 'sequential',
  godelActive: true,
  cVal: initialFrame.p,
  activeTick: Number((74 * TELEMETRY_SCALAR).toFixed(9)),
  h: initialFrame.h,
  u: initialFrame.u,
  l: initialFrame.l,
  invH: (initialFrame.h + 180) % 360,
  hex: initialFrame.hex,
  meta: initialFrame.meta,
  emo: initialFrame.emo,
  anim: initialFrame.anim,
  activeLinkHref: initialLink.linkHref,
  gradientFill: initialLink.gradientFill,
  inverseGradientFill: initialLink.inverseGradientFill,
  directionMode: 'FORWARD',
};

const syncListeners = new Set<(state: MasterSyncState) => void>();

function emitMasterSync(): void {
  const snapshot = getMasterSyncState();
  for (const listener of syncListeners) {
    try {
      listener(snapshot);
    } catch {
      // keep bus resilient
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gaia-ultimate-sync', { detail: snapshot }));
  }
}

export function getMasterSyncState(): MasterSyncState {
  return { ...masterState };
}

export function subscribeMasterSync(cb: (state: MasterSyncState) => void): () => void {
  syncListeners.add(cb);
  return () => {
    syncListeners.delete(cb);
  };
}

export function setMasterSyncParams(partial: Partial<MasterSyncState>, pushHistory = false): MasterSyncState {
  const nextTime =
    partial.simTimeSec !== undefined
      ? (((partial.simTimeSec % 360) + 360) % 360)
      : masterState.simTimeSec;
  const nextC =
    partial.cVal !== undefined
      ? Math.max(0, Math.min(100, partial.cVal))
      : masterState.cVal;
  const nextSpeed =
    partial.speedMultiplier !== undefined
      ? Math.max(1, Math.min(64, Math.round(partial.speedMultiplier)))
      : masterState.speedMultiplier;
  const nextSign = partial.dThetaSign ?? masterState.dThetaSign;
  const nextMag = partial.dThetaMag ?? masterState.dThetaMag;
  const nextMode = partial.fillOrderMode ?? masterState.fillOrderMode;
  const nextGodel = partial.godelActive ?? masterState.godelActive;

  const decoded = umetaDecode(nextTime, nextMag * nextSign * nextSpeed, nextC);
  const finalH = partial.h !== undefined ? ((Math.round(partial.h) % 360) + 360) % 360 : decoded.h;
  const finalU = partial.u !== undefined ? Math.max(0, Math.min(100, Math.round(partial.u))) : decoded.u;
  const finalL = partial.l !== undefined ? Math.max(0, Math.min(100, Math.round(partial.l))) : decoded.l;
  const finalInvH =
    partial.invH !== undefined
      ? ((Math.round(partial.invH) % 360) + 360) % 360
      : (finalH + 180) % 360;
  const finalHex = partial.hex ?? hslToHexCss(finalH, finalU, finalL);
  const nextTick = partial.activeTick ?? Number((masterState.activeTick + TELEMETRY_SCALAR).toFixed(9));

  const alignedFrame: UmetaFrame = {
    ...decoded,
    h: finalH,
    u: finalU,
    l: finalL,
    hex: finalHex,
    meta: partial.meta ?? decoded.meta,
    emo: partial.emo ?? decoded.emo,
  };
  const link = buildAlignedHueLink(alignedFrame, nextTick, finalInvH, nextMode, nextSpeed);

  masterState = {
    simTimeSec: Number(nextTime.toFixed(4)),
    speedMultiplier: nextSpeed,
    dThetaSign: nextSign,
    dThetaMag: nextMag,
    fillOrderMode: nextMode,
    godelActive: nextGodel,
    cVal: alignedFrame.p,
    activeTick: nextTick,
    h: finalH,
    u: finalU,
    l: finalL,
    invH: finalInvH,
    hex: finalHex,
    meta: alignedFrame.meta,
    emo: alignedFrame.emo,
    anim: alignedFrame.anim,
    activeLinkHref: link.linkHref,
    gradientFill: link.gradientFill,
    inverseGradientFill: link.inverseGradientFill,
    directionMode: nextTime > MIDPOINT_SEC || nextSign < 0 ? 'INVERSE_RETURN' : 'FORWARD',
  };

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.style.setProperty('--h', String(masterState.h));
    root.style.setProperty('--u', `${masterState.u}%`);
    root.style.setProperty('--l', `${masterState.l}%`);
    root.style.setProperty('--inv-h', String(masterState.invH));
    root.style.setProperty('--hex', masterState.hex);
    root.style.setProperty('--active-gradient', masterState.gradientFill);
    root.style.setProperty('--inverse-gradient', masterState.inverseGradientFill);
  }

  if (pushHistory && typeof window !== 'undefined' && window.history && window.location.protocol !== 'about:') {
    try {
      window.history.replaceState(null, '', masterState.activeLinkHref);
    } catch {
      // ignore iframe restriction
    }
  }

  emitMasterSync();
  return getMasterSyncState();
}

export function advanceMasterClock(dtSec: number): MasterSyncState {
  const scaledDelta = dtSec * masterState.speedMultiplier * 0.25 * masterState.dThetaSign;
  const nextTime = (((masterState.simTimeSec + scaledDelta) % CYCLE_SEC) + CYCLE_SEC) % CYCLE_SEC;
  const nextC = ((nextTime / CYCLE_SEC) * 100 + 18) % 100;
  return setMasterSyncParams({
    simTimeSec: nextTime,
    cVal: Number(nextC.toFixed(2)),
    activeTick: Number((masterState.activeTick + TELEMETRY_SCALAR * masterState.speedMultiplier).toFixed(9)),
  });
}

// ============================================================================
// CORRELATED BLOCK / MERKLE / PRISM SPROCKET HUE MAPPER
// ============================================================================

export interface HueGradientProfile {
  slotPosition: number;
  forwardHueDeg: number;
  inverseHueDeg: number;
  saturationPct: number;
  lightnessPct: number;
  forwardHex: string;
  inverseHex: string;
  forwardRgb: [number, number, number];
  inverseRgb: [number, number, number];
  percentile: number;
  fillMode: QuineFillOrderMode;
}

/**
 * Maps an item index inside `total` elements according to the active Quine-of-Quines
 * fill order mode (`sequential`, `forwardAlternating`, `inverseMirror`, `inverseMirrorInverse`,
 * `inverseOfInversedForward`), producing synchronized forward & inverse HSL/RGB gradients
 * anchored to the current Master Clock, Speed, Link Params, and optional receipt essence hue.
 */
export function computeBlockPrismMerkleHueProfile(opts: {
  index: number;
  total: number;
  level?: number; // 0..14 for Merkle
  mode?: QuineFillOrderMode;
  simTimeSec?: number;
  speed?: number;
  receiptHex?: string | null;
  essenceHue?: number | null;
}): HueGradientProfile {
  const total = Math.max(1, opts.total);
  const idx = ((Math.trunc(opts.index) % total) + total) % total;
  const mode = opts.mode ?? masterState.fillOrderMode;
  const simT = opts.simTimeSec ?? masterState.simTimeSec;
  const spd = opts.speed ?? masterState.speedMultiplier;

  // Map logical slot position under each of the 5 Quine fill modes
  let slotPosition = idx;
  let isMirrored = false;

  if (mode === 'sequential') {
    slotPosition = idx;
  } else if (mode === 'forwardAlternating') {
    // Interleave lo, hi, lo+1, hi-1
    slotPosition = idx % 2 === 0 ? Math.floor(idx / 2) : total - 1 - Math.floor(idx / 2);
  } else if (mode === 'inverseMirror') {
    slotPosition = total - 1 - idx;
    isMirrored = true;
  } else if (mode === 'inverseMirrorInverse') {
    // Restored forward orientation filled alternatingly lo/hi
    const restoredIdx = total - 1 - idx;
    slotPosition =
      restoredIdx % 2 === 0 ? Math.floor(restoredIdx / 2) : total - 1 - Math.floor(restoredIdx / 2);
  } else if (mode === 'inverseOfInversedForward') {
    // Back-order fill: tail index down to 0
    slotPosition = Math.max(0, total - 1 - idx);
    isMirrored = true;
  }

  const ratio = total > 1 ? slotPosition / (total - 1) : 0;
  const percentile = Math.round((isMirrored ? 1 - ratio : ratio) * 100);

  const lvlShift = typeof opts.level === 'number' ? opts.level * 16.5 : 0;
  const timeShift = (simT / 360) * 120 + (spd - 1) * 2.2;
  const baseHue = typeof opts.essenceHue === 'number' ? opts.essenceHue : masterState.h;

  // Correlate Green↔Cyan↔Gold↔Crimson Sprocket gradient with link & essence hue
  const rawFwdHue = baseHue + ratio * 150 + lvlShift + timeShift * 0.35;
  const forwardHueDeg = ((Math.round(rawFwdHue) % 360) + 360) % 360;
  const inverseHueDeg = (forwardHueDeg + 180) % 360;

  const saturationPct = Math.max(68, Math.min(98, Math.round(masterState.u * 0.65 + percentile * 0.32)));
  const lightnessPct = Math.max(38, Math.min(68, Math.round(42 + Math.sin(ratio * Math.PI) * 18)));

  const forwardRgb = hslToNormalizedRgb(forwardHueDeg, saturationPct, lightnessPct);
  const inverseRgb = hslToNormalizedRgb(inverseHueDeg, Math.min(96, saturationPct + 6), lightnessPct);
  const forwardHex = hslToHexCss(forwardHueDeg, saturationPct, lightnessPct);
  const inverseHex = hslToHexCss(inverseHueDeg, Math.min(96, saturationPct + 6), lightnessPct);

  return {
    slotPosition,
    forwardHueDeg,
    inverseHueDeg,
    saturationPct,
    lightnessPct,
    forwardHex,
    inverseHex,
    forwardRgb,
    inverseRgb,
    percentile,
    fillMode: mode,
  };
}

/**
 * Generates an ordered fill permutation array of indices [0..length-1] matching any of the 5 Quine fill modes.
 */
export function buildQuineFillOrderIndices(length: number, mode: QuineFillOrderMode): number[] {
  const n = Math.max(0, Math.trunc(length));
  const seq = Array.from({ length: n }, (_, i) => i);
  if (mode === 'sequential') return seq;

  if (mode === 'forwardAlternating') {
    const out: number[] = [];
    let lo = 0;
    let hi = n - 1;
    while (lo <= hi) {
      out.push(seq[lo++]);
      if (lo <= hi) out.push(seq[hi--]);
    }
    return out;
  }

  if (mode === 'inverseMirror') {
    return seq.slice().reverse();
  }

  if (mode === 'inverseMirrorInverse') {
    const reversed = seq.slice().reverse();
    const restored = reversed.slice().reverse();
    const out: number[] = [];
    let lo = 0;
    let hi = restored.length - 1;
    while (lo <= hi) {
      out.push(restored[lo++]);
      if (lo <= hi) out.push(restored[hi--]);
    }
    return out;
  }

  // inverseOfInversedForward: tail-down-to-0 back_order fill
  return seq.slice().reverse();
}

// ============================================================================
// CEERARA SPROCKET CACHE + 180° INVERSE OVERFLOW SUMP + SPARSEBUNDLE VHD
// ============================================================================

export class CeeraraSprocketVhdEngine {
  private readonly sprocketCapacity: number;
  private readonly maxBands: number;
  private readonly bandCapacity: number;
  public forwardSprocket: CeeraraSprocketNode[] = [];
  public inverseSump: CeeraraInverseSumpNode[] = [];
  public bands = new Map<
    number,
    Array<{ band: number; sector: number; tick: number; linkHref: string; frame: UmetaFrame }>
  >();
  public cliSyncLog: string[] = [];
  public totalSectors = 0;
  public gatheredCycles = 0;

  constructor(sprocketCapacity = 24, maxBands = 64, bandCapacity = 16) {
    this.sprocketCapacity = sprocketCapacity;
    this.maxBands = maxBands;
    this.bandCapacity = bandCapacity;
  }

  public gatherAndPipe(simTime: number, emoChannels: Array<number | string>): CeeraraVhdSnapshot {
    const arr = Array.isArray(emoChannels) && emoChannels.length > 0 ? emoChannels : [masterState.cVal];
    const mode = masterState.fillOrderMode;
    const speed = masterState.speedMultiplier;

    arr.forEach((val, idx) => {
      const c =
        typeof val === 'number'
          ? val
          : Array.from(String(val)).reduce((a, ch) => a + ch.charCodeAt(0), 0) % 101;
      const rawDt = (0.05 + idx * 0.01) * masterState.dThetaSign;
      this.gatheredCycles += 1;
      const alignedTick = Number((this.gatheredCycles * TELEMETRY_SCALAR).toFixed(9));
      const frame = umetaDecode((((simTime + rawDt) % 360) + 360) % 360, rawDt, c);
      const linkSpec = buildAlignedHueLink(frame, alignedTick, null, mode, speed);

      const node: CeeraraSprocketNode = {
        tick: alignedTick,
        emo: frame.emo,
        meta: frame.meta,
        hue: frame.h,
        sat: frame.u,
        lit: frame.l,
        hex: frame.hex,
        linkHref: linkSpec.linkHref,
        alignedParams: linkSpec.params,
        gradientFill: linkSpec.gradientFill,
      };

      if (this.forwardSprocket.length >= this.sprocketCapacity) {
        const spilled = this.forwardSprocket.shift()!;
        const invHue = (spilled.hue + 180) % 360;
        const invParams: Record<string, string> = {
          ...spilled.alignedParams,
          inv_h: String(invHue),
          mode: 'inverseMirror',
        };
        const invHref = `?${new URLSearchParams(invParams).toString()}`;
        this.inverseSump.push({
          ...spilled,
          sumpRole: 'INVERSE_OVERFLOW',
          inverseHue: invHue,
          linkHref: invHref,
          alignedParams: invParams,
          inverseGradientFill: `linear-gradient(315deg, hsl(${invHue}, 82%, 48%), hsl(${spilled.hue}, 70%, 35%))`,
        });
        if (this.inverseSump.length > this.sprocketCapacity * 2) {
          this.inverseSump.shift();
        }
      }

      this.forwardSprocket.push(node);

      // Also seed an inverse mirror companion when inverseSump is still sparse so UI shows live dual strips immediately
      if (this.inverseSump.length < 6) {
        const invHue = (node.hue + 180) % 360;
        const invParams: Record<string, string> = {
          ...node.alignedParams,
          inv_h: String(invHue),
          mode: 'inverseMirror',
        };
        this.inverseSump.push({
          ...node,
          sumpRole: 'INVERSE_OVERFLOW',
          inverseHue: invHue,
          linkHref: `?${new URLSearchParams(invParams).toString()}`,
          alignedParams: invParams,
          inverseGradientFill: `linear-gradient(315deg, hsl(${invHue}, 82%, 48%), hsl(${node.hue}, 70%, 35%))`,
        });
        if (this.inverseSump.length > this.sprocketCapacity * 2) {
          this.inverseSump.shift();
        }
      }

      const bandId = Math.floor(frame.p / 1.6) % this.maxBands;
      const bandList = this.bands.get(bandId) ?? [];
      if (bandList.length >= this.bandCapacity) bandList.shift();
      const sector = this.totalSectors++;
      bandList.push({ band: bandId, sector, tick: alignedTick, linkHref: linkSpec.linkHref, frame });
      this.bands.set(bandId, bandList);

      this.cliSyncLog.push(
        `httpdfs-cli --host 0.0.0.0 --vhd ephemeral.vhd --write-band ${bandId} --sector ${sector} --meta ${frame.meta} --link "${linkSpec.linkHref}"`
      );
      if (this.cliSyncLog.length > 48) {
        this.cliSyncLog.shift();
      }
    });

    const latest = this.forwardSprocket[this.forwardSprocket.length - 1];
    if (latest) {
      setMasterSyncParams({
        cVal: Number(latest.alignedParams.c ?? masterState.cVal),
        simTimeSec: Number(latest.alignedParams.t ?? masterState.simTimeSec),
        activeTick: latest.tick,
        h: latest.hue,
        u: latest.sat,
        l: latest.lit,
        hex: latest.hex,
        meta: latest.meta,
        emo: latest.emo,
      });
    }

    const snap = this.snapshot();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia-ceerara-updated', { detail: snap }));
    }
    return snap;
  }

  public snapshot(): CeeraraVhdSnapshot {
    const timeline: Array<{
      band: number;
      sector: number;
      tick: number;
      linkHref: string;
      frame: UmetaFrame;
    }> = [];
    for (const items of this.bands.values()) {
      for (const r of items) timeline.push(r);
    }
    timeline.sort((a, b) => a.sector - b.sector);
    const active = this.forwardSprocket[this.forwardSprocket.length - 1];

    return {
      source: '0.0.0.0 -> httpdfs://0.0.0.0:8080/scratchpad/ephemeral.vhd',
      timingScalar: TELEMETRY_SCALAR,
      gatheredCycles: this.gatheredCycles,
      totalSectors: this.totalSectors,
      activeLinkHref: active ? active.linkHref : masterState.activeLinkHref,
      sprocketForward: this.forwardSprocket.slice(-16),
      inverseSump: this.inverseSump.slice(-16),
      sequentialForwardVhd: timeline.slice(-12),
      cliSyncTail: this.cliSyncLog.slice(-6),
    };
  }
}

export const globalCeeraraEngine = new CeeraraSprocketVhdEngine(24, 64, 16);
// Seed initial sprocket spectrum
globalCeeraraEngine.gatherAndPipe(74.5, [12.0, 28.5, 52.0, 74.5, 94.0]);

// ============================================================================
// 2. DUAL-ENDIAN PAIR DUALITY (|0101> <-> |1010>) & PALINDROMIC PI-TAIL
// ============================================================================

export interface PalindromicPiTailStep {
  step: number;
  direction: 'FWD_EXP' | 'INV_PAL';
  k: number;
  exactRatio: string;
  amplitude: number;
  percent: number;
  piHalfTailDelta: number;
}

export interface PalindromicPiTailAudit {
  registerOrderBe: string;
  bigEndian0101: { bin: string; hex: string; dec: number };
  registerOrderLe: string;
  littleEndian1010: { bin: string; hex: string; dec: number };
  complementXor: string;
  zParityInvariant: number;
  piCeiling: number;
  sequence: PalindromicPiTailStep[];
}

export function computePalindromicPiTail(): PalindromicPiTailAudit {
  const beState = 0b0101; // 5 (0x5)
  const leState = 0b1010; // 10 (0xA)
  const xorComplement = beState ^ leState; // 0b1111 = 15
  const xorParityBit = 0; // popcount(0101) = 2 -> & 1 = 0

  const theta = Math.asin(0.25);
  const kSeq = [0, 1, 2, 3, 3, 2, 1, 0];
  const sequence: PalindromicPiTailStep[] = kSeq.map((k, step) => {
    const direction = step < 4 ? 'FWD_EXP' : 'INV_PAL';
    const denom = Math.pow(16, k + 1);
    const angle = (2 * k + 1) * theta;
    const amp = Math.sin(angle);
    const num = Math.round(amp * amp * denom);
    const percent = Number(((num / denom) * 100).toFixed(8));
    const piHalfTailDelta = Number((Math.PI / 2 - angle).toFixed(10));
    return {
      step,
      direction,
      k,
      exactRatio: `${num}/${denom}`,
      amplitude: Number(amp.toFixed(10)),
      percent,
      piHalfTailDelta,
    };
  });

  return {
    registerOrderBe: 'q[0]q[1]q[2]q[3]',
    bigEndian0101: { bin: '0b0101', hex: '0x5', dec: beState },
    registerOrderLe: 'q[3]q[2]q[1]q[0]',
    littleEndian1010: { bin: '0b1010', hex: '0xA', dec: leState },
    complementXor: `0b${xorComplement.toString(2).padStart(4, '0')} (${xorComplement})`,
    zParityInvariant: xorParityBit,
    piCeiling: Number(Math.PI.toFixed(15)),
    sequence,
  };
}

// ============================================================================
// 3. 1:1:1:1 PICOSECOND INTERVAL & NETWORK WAVE TIMING ENGINE
// ============================================================================

export interface NetworkWaveTiming {
  elapsedS: number;
  phaseDirection: 'FORWARD' | 'INVERSE_RETURN';
  effectiveS: number;
  picoseconds: string;
  minutes: number;
  ticks: number;
  distanceKm: number;
  frequencyHz: number;
  wavelengthKm: number;
  cEqFlambdaVerified: boolean;
}

export function computeNetworkTiming(elapsedSeconds: number): NetworkWaveTiming {
  const safeT = Math.max(0, Math.min(CYCLE_SEC, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0));
  const isInverse = safeT > MIDPOINT_SEC;
  const effSec = isInverse ? CYCLE_SEC - safeT : safeT;
  const psBig = BigInt(Math.round(effSec * 1_000_000)) * 1_000_000n;
  const ticks = effSec / (T_TICK_MS / 1000);
  const distKm = ticks * KM_PER_TICK;
  const freqHz = C_LIGHT_KMS / KM_PER_TICK;
  const waveError = Math.abs(freqHz * KM_PER_TICK - C_LIGHT_KMS);

  return {
    elapsedS: Number(safeT.toFixed(4)),
    phaseDirection: isInverse ? 'INVERSE_RETURN' : 'FORWARD',
    effectiveS: Number(effSec.toFixed(4)),
    picoseconds: psBig.toString(),
    minutes: Number((effSec / 60).toFixed(6)),
    ticks: Number(ticks.toFixed(6)),
    distanceKm: Number(distKm.toFixed(3)),
    frequencyHz: Number(freqHz.toFixed(8)),
    wavelengthKm: KM_PER_TICK,
    cEqFlambdaVerified: waveError < 1e-8,
  };
}

// ============================================================================
// 4. 58-BIT WEYL -> HERMITE -> LIE-BCH -> TROTTER -> KURT GÖDEL GOLDEN BRAID
// ============================================================================

export interface WeylNode {
  a: bigint;
  b: bigint;
  coeff: number;
  label: string;
}

export function popcount58(x: bigint): number {
  let v = x & MASK_58;
  let c = 0;
  while (v > 0n) {
    v &= v - 1n;
    c++;
  }
  return c;
}

export function rotl58(x: bigint, r: number): bigint {
  const v = x & MASK_58;
  const shift = BigInt(((r % 58) + 58) % 58);
  if (shift === 0n) return v;
  return ((v << shift) | (v >> (58n - shift))) & MASK_58;
}

export function rotr58(x: bigint, r: number): bigint {
  const v = x & MASK_58;
  const shift = BigInt(((r % 58) + 58) % 58);
  if (shift === 0n) return v;
  return ((v >> shift) | (v << (58n - shift))) & MASK_58;
}

export function hermannWeylPack(a: bigint, b: bigint, coeff: number, label = ''): WeylNode {
  return { a: a & MASK_58, b: b & MASK_58, coeff, label };
}

export function lagrangeDarbouxSymplectic(u: WeylNode, v: WeylNode): number {
  const cross = ((u.a & v.b) ^ (u.b & v.a)) & MASK_58;
  return popcount58(cross) & 1;
}

export function hermiteBuildGraph(nodes: WeylNode[]): Array<[number, number, number]> {
  const edges: Array<[number, number, number]> = [];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (lagrangeDarbouxSymplectic(nodes[i], nodes[j]) === 1) {
        const phaseSign = popcount58(nodes[i].b & nodes[j].a) & 1 ? -1 : 1;
        edges.push([i, j, phaseSign]);
      }
    }
  }
  return edges;
}

export function lieBchTwist(u: WeylNode, v: WeylNode, amp: number, theta: number): [WeylNode, number] {
  const parity = popcount58((u.b & v.a) ^ (u.a & v.b)) & 1;
  const sign = parity ? -1.0 : 1.0;
  const fused: WeylNode = {
    a: (u.a ^ v.a) & MASK_58,
    b: (u.b ^ v.b) & MASK_58,
    coeff: 1.0,
    label: 'SYMP',
  };
  return [fused, amp * Math.sin(2.0 * theta) * sign];
}

export function bioluminescentRgb(
  amp: number,
  strand: string,
  pulsePhase = 0.0,
  aMask = 0n
): [number, number, number] {
  const mag = Math.min(1.0, Math.sqrt(Math.abs(amp)));
  const breath = 0.78 + 0.22 * Math.sin(pulsePhase + popcount58(aMask) * 0.45);
  const intensity = Math.min(1.0, (0.35 + 0.65 * mag) * breath);
  let r = 0;
  let g = 0;
  let b = 0;
  if (strand === 'GODEL') {
    r = 1.0;
    g = 0.88 + 0.12 * mag;
    b = 0.22 + 0.35 * mag;
  } else if (amp >= 0) {
    r = 0.05 + 0.25 * mag;
    g = 0.96 + 0.04 * mag;
    b = 0.86 + 0.14 * mag;
  } else {
    r = 0.92 + 0.08 * mag;
    g = 0.18 + 0.22 * mag;
    b = 0.98;
  }
  return [
    Math.max(0, Math.min(255, Math.floor(r * intensity * 255))),
    Math.max(0, Math.min(255, Math.floor(g * intensity * 255))),
    Math.max(0, Math.min(255, Math.floor(b * intensity * 255))),
  ];
}

export function kurtGodelGoldenBraid(
  a: bigint,
  b: bigint,
  amp: number,
  dtScale = 1.0
): [bigint, bigint, number, number] {
  const genA = (rotl58(a, 34) ^ b) & MASK_58;
  const genB = (rotr58(b, 21) ^ a) & MASK_58;
  const omega = popcount58((a & genB) ^ (b & genA)) & 1;
  if (omega === 0) return [a, b, amp, 0.0];

  const godelParity = popcount58(a ^ b) & 1;
  const theta = (godelParity ? -1.0 : 1.0) * GODEL_THETA_BASE * dtScale;
  const braidA = (a ^ genA) & MASK_58;
  const braidB = (b ^ genB) & MASK_58;
  const sign = popcount58((b & genA) ^ (a & genB)) & 1 ? -1.0 : 1.0;
  const keepAmp = amp * Math.cos(2.0 * theta);
  const branchAmp = amp * Math.sin(2.0 * theta) * sign;
  return [braidA, braidB, keepAmp, branchAmp];
}

export interface WeylGodelEvolutionResult {
  expectationOt: number;
  activeWeylNodes: number;
  strangeLoops: number;
  hermiteFrustrationEdges: number;
  topNodes: Array<{
    aHex: string;
    bHex: string;
    amp: number;
    strand: string;
    rgb: [number, number, number];
  }>;
}

export function heisenbergVonNeumannEvolve(
  dt = 0.04,
  steps = 6,
  godelActive = true,
  pulsePhase = 0.0,
  maxNodes = 360
): WeylGodelEvolutionResult {
  const fibs = [1, 2, 3, 5, 8, 13, 21, 34, 55];
  const hamiltonian: WeylNode[] = fibs.map((f, i) =>
    hermannWeylPack(
      1n << BigInt(f % 58),
      1n << BigInt((f + 21) % 58),
      (i % 2 === 0 ? 1 : -1) / PHI,
      `Fib_${f}`
    )
  );
  const frustrationEdges = hermiteBuildGraph(hamiltonian);
  const probe = hermannWeylPack(0x055555555555555n, 0x0aaaaaaaaaaaaaan, 1.0, 'Probe_0101');
  const cutoff = 1e-6;

  const packKey = (a: bigint, b: bigint) => `${a.toString(16)}:${b.toString(16)}`;
  let paths = new Map<string, { a: bigint; b: bigint; amp: number; strand: string }>([
    [packKey(probe.a, probe.b), { a: probe.a, b: probe.b, amp: 1.0, strand: 'WEYL' }],
  ]);

  let strangeLoops = 0;
  for (let s = 0; s < steps; s++) {
    for (const gate of hamiltonian) {
      const nextPaths = new Map<string, { a: bigint; b: bigint; amp: number; strand: string }>();
      const theta = gate.coeff * dt;
      const cVal = Math.cos(2.0 * theta);

      for (const entry of paths.values()) {
        const curr: WeylNode = { a: entry.a, b: entry.b, coeff: 1.0, label: entry.strand };
        if (lagrangeDarbouxSymplectic(curr, gate) === 0) {
          const k = packKey(entry.a, entry.b);
          const prev = nextPaths.get(k);
          nextPaths.set(k, {
            a: entry.a,
            b: entry.b,
            amp: (prev?.amp ?? 0) + entry.amp,
            strand: prev?.strand ?? entry.strand,
          });
        } else {
          const keepAmp = entry.amp * cVal;
          if (Math.abs(keepAmp) >= cutoff) {
            const k = packKey(entry.a, entry.b);
            const prev = nextPaths.get(k);
            nextPaths.set(k, {
              a: entry.a,
              b: entry.b,
              amp: (prev?.amp ?? 0) + keepAmp,
              strand: prev?.strand ?? entry.strand,
            });
          }
          const [twisted, branchAmp] = lieBchTwist(curr, gate, entry.amp, theta);
          if (Math.abs(branchAmp) >= cutoff) {
            const tk = packKey(twisted.a, twisted.b);
            const prev = nextPaths.get(tk);
            nextPaths.set(tk, {
              a: twisted.a,
              b: twisted.b,
              amp: (prev?.amp ?? 0) + branchAmp,
              strand: prev?.strand ?? 'SYMP',
            });
          }
        }
      }
      paths = nextPaths;
    }

    if (godelActive) {
      const braided = new Map<string, { a: bigint; b: bigint; amp: number; strand: string }>();
      for (const entry of paths.values()) {
        const [ba, bb, keepAmp, branchAmp] = kurtGodelGoldenBraid(entry.a, entry.b, entry.amp, dt * 6.0);
        if (branchAmp === 0.0) {
          const k = packKey(entry.a, entry.b);
          const prev = braided.get(k);
          braided.set(k, {
            a: entry.a,
            b: entry.b,
            amp: (prev?.amp ?? 0) + entry.amp,
            strand: prev?.strand ?? entry.strand,
          });
        } else {
          strangeLoops += 1;
          if (Math.abs(keepAmp) >= cutoff) {
            const k = packKey(entry.a, entry.b);
            const prev = braided.get(k);
            braided.set(k, {
              a: entry.a,
              b: entry.b,
              amp: (prev?.amp ?? 0) + keepAmp,
              strand: prev?.strand ?? entry.strand,
            });
          }
          if (Math.abs(branchAmp) >= cutoff) {
            const bk = packKey(ba, bb);
            const prev = braided.get(bk);
            braided.set(bk, {
              a: ba,
              b: bb,
              amp: (prev?.amp ?? 0) + branchAmp,
              strand: 'GODEL',
            });
          }
        }
      }
      paths = braided;
    }

    if (paths.size > maxNodes) {
      const trimmed = Array.from(paths.entries())
        .sort((x, y) => Math.abs(y[1].amp) - Math.abs(x[1].amp))
        .slice(0, maxNodes);
      paths = new Map(trimmed);
    }
  }

  let zExpectation = 0;
  for (const entry of paths.values()) {
    if (entry.a === 0n) zExpectation += entry.amp;
  }

  const ranked = Array.from(paths.values()).sort((x, y) => Math.abs(y.amp) - Math.abs(x.amp));
  return {
    expectationOt: Number(zExpectation.toFixed(12)),
    activeWeylNodes: paths.size,
    strangeLoops,
    hermiteFrustrationEdges: frustrationEdges.length,
    topNodes: ranked.slice(0, 16).map((item, idx) => ({
      aHex: `0x${item.a.toString(16).toUpperCase().padStart(15, '0')}`,
      bHex: `0x${item.b.toString(16).toUpperCase().padStart(15, '0')}`,
      amp: Number(item.amp.toFixed(10)),
      strand: item.strand,
      rgb: bioluminescentRgb(item.amp, item.strand, pulsePhase + idx * 0.15, item.a),
    })),
  };
}

// ============================================================================
// 5. EXACT CASSINI–BINET FIBONACCI VERIFICATION (DEFAULT n = 5520)
// ============================================================================

export interface CassiniBinetVerification {
  n: number;
  fnDigits: number;
  approxMatchingDecimals: number;
  cassiniIdentityExact: boolean;
  cassiniRhs: number;
  cassiniBinetErrorSci: string;
}

export function verifyCassiniBinetFibonacci(n = 5520): CassiniBinetVerification {
  function fibPair(k: number): [bigint, bigint] {
    if (k === 0) return [0n, 1n];
    const [a, b] = fibPair(k >> 1);
    const c = a * ((b << 1n) - a);
    const d = a * a + b * b;
    return k & 1 ? [d, c + d] : [c, d];
  }

  const [fPrev, fN] = fibPair(n - 1);
  const fNext = fPrev + fN;
  const cassiniLhs = fNext * fPrev - fN * fN;
  const cassiniRhs = n & 1 ? -1n : 1n;
  const fnStr = fN.toString();
  const digits = fnStr.length;

  // Approximate log10 error exponent: -log10(F_n * (F_n*phi + F_{n-1})) ≈ -(2 * digits * ln10 / ln10)
  const leading = Number(fnStr.slice(0, 12)) / Math.pow(10, Math.min(11, digits - 1));
  const denomMant = leading * (leading * PHI + leading / PHI);
  const expOffset = (digits - 1) * 2;
  const scaledMant = 1 / denomMant;
  const adjExp = scaledMant < 1 ? expOffset + 1 : expOffset;
  const normMant = scaledMant < 1 ? scaledMant * 10 : scaledMant;

  return {
    n,
    fnDigits: digits,
    approxMatchingDecimals: digits * 2,
    cassiniIdentityExact: cassiniLhs === cassiniRhs,
    cassiniRhs: Number(cassiniRhs),
    cassiniBinetErrorSci: `${normMant.toFixed(6)}E-${adjExp}`,
  };
}

// Install window.GAIA_CONSOLE hooks in browser context
if (typeof window !== 'undefined') {
  const w = window as unknown as Record<string, unknown>;
  const existing = (w.GAIA_CONSOLE as Record<string, unknown>) || {};
  w.GAIA_CONSOLE = {
    ...existing,
    UMETA: umetaDecode,
    applyLinkGradientState: applyLinkGradientToCss,
    getCeeraraCache: (emo: Array<number | string> | number | string = [18.5, 52.0, 84.0]) => {
      const arr = Array.isArray(emo) ? emo : [emo];
      return globalCeeraraEngine.gatherAndPipe(masterState.simTimeSec, arr);
    },
    getMasterSyncState,
    setMasterSyncParams,
    computeBlockPrismMerkleHueProfile,
  };
}
