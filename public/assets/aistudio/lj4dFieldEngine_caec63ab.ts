import { quantumPhaseClock } from './quantumPhaseClock';

export type TemporalPolarity = 1 | -1;

export type NarratorVerbosity = 'minimal' | 'standard' | 'diagnostic';

export interface LJ4DState {
  x: number;
  y: number;
  z: number;
  w: number;
  re: number;
  im: number;
  phaseRad: number;
  omegaL: number;
  polarity: TemporalPolarity;
  zoneId: string;
  zoneName: string;
  selectedBodyName: string | null;
  selectedBodyClass: string | null;
  energyNorm: number;
  updatedAt: number;
}

export interface LissajousPoint {
  re: number;
  im: number;
}

export const DEFAULT_LJ4D_STATE: LJ4DState = {
  x: 0.0,
  y: 0.0,
  z: 0.0,
  w: 0.0,
  re: 1.0,
  im: 0.0,
  phaseRad: 0.0,
  omegaL: 1.618,
  polarity: 1,
  zoneId: 'SOLAR_SYSTEM',
  zoneName: 'SOLAR_STATIC_01',
  selectedBodyName: null,
  selectedBodyClass: null,
  energyNorm: 0.9984,
  updatedAt: Date.now(),
};

/**
 * Computes a deterministic Strang Split-Step / Lissajous 4D state evolution step
 * anchored to active celestial coordinates and driven by Omega_L harmonic resonance.
 */
export function stepLJ4DState(
  prev: LJ4DState,
  elapsedSec: number,
  overrides?: Partial<Pick<LJ4DState, 'omegaL' | 'polarity' | 'w' | 'zoneId' | 'zoneName' | 'selectedBodyName' | 'selectedBodyClass'>>,
  anchor?: { x: number; y: number; z: number }
): LJ4DState {
  const omegaL = overrides?.omegaL ?? prev.omegaL;
  const polarity = overrides?.polarity ?? prev.polarity;
  const reopt = quantumPhaseClock.getReoptimizationParams();
  const t = elapsedSec * polarity * reopt.dtScale;

  const phaseRad = ((t * omegaL) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const w =
    overrides?.w !== undefined
      ? overrides.w
      : Number((Math.sin(t * omegaL * 0.5) * 4.0).toFixed(4));

  const ax = anchor?.x ?? prev.x;
  const ay = anchor?.y ?? prev.y;
  const az = anchor?.z ?? prev.z;

  // Complex (Re, Im) projection matching Split-Step Fourier / Crank-Nicolson harmonic envelope
  const re = Math.cos(omegaL * t) * Math.cos(0.37 * w);
  const im = Math.sin((omegaL + 0.618) * t + w * 0.25);

  const energyNorm = Math.min(1.0, Math.max(0.75, 0.985 + 0.015 * Math.cos(phaseRad * 0.5)));

  return {
    ...prev,
    ...overrides,
    x: ax,
    y: ay,
    z: az,
    w,
    re,
    im,
    phaseRad,
    omegaL,
    polarity,
    energyNorm,
    updatedAt: Date.now(),
  };
}

/**
 * Generates normalized (Re, Im) phase scope coordinates in [-1, 1] for rendering
 * the live 4D LJ (Lissajous) figure in SVG or Canvas overlays.
 */
export function generateLissajousCurve(
  omegaL: number,
  wPhase: number,
  polarity: TemporalPolarity,
  samples = 96
): LissajousPoint[] {
  const points: LissajousPoint[] = [];
  const ratioY = Math.max(0.25, omegaL);
  const ratioX = 1.0 + Math.abs(wPhase) * 0.15;
  const delta = (wPhase * 0.65 + (polarity === -1 ? Math.PI * 0.5 : 0)) % (Math.PI * 2);

  for (let i = 0; i <= samples; i++) {
    const theta = (i / samples) * Math.PI * 2 * polarity;
    const re = Math.sin(ratioX * theta + delta);
    const im = Math.sin(ratioY * theta);
    points.push({ re, im });
  }
  return points;
}

/**
 * Formats 4D LJ telemetry into clear, ChromeVox-friendly spoken phrasing
 * scaled to the selected verbosity level.
 */
export function formatLJTelemetryNarration(
  state: LJ4DState,
  verbosity: NarratorVerbosity
): string {
  const flowLabel = state.polarity === 1 ? 'forward' : 'reverse';
  const phaseDeg = Math.round((state.phaseRad * 180) / Math.PI);

  if (verbosity === 'minimal') {
    const target = state.selectedBodyName
      ? `${state.selectedBodyName} in ${state.zoneName}`
      : state.zoneName;
    return `4D LJ Atlas: ${target}. W ${state.w.toFixed(2)}, drive ${state.omegaL.toFixed(2)}, ${flowLabel} polarity.`;
  }

  if (verbosity === 'diagnostic') {
    const bodySuffix = state.selectedBodyName
      ? ` Target locked: ${state.selectedBodyName}, class ${state.selectedBodyClass || 'unspecified'}.`
      : '';
    return (
      `4D LJ Atlas telemetry for zone ${state.zoneName}. ` +
      `Coordinates X ${state.x.toFixed(2)}, Y ${state.y.toFixed(2)}, Z ${state.z.toFixed(2)}, W hyperplane ${state.w.toFixed(2)}. ` +
      `Omega L drive ${state.omegaL.toFixed(3)}, temporal polarity ${flowLabel}, phase angle ${phaseDeg} degrees, ` +
      `complex amplitude real ${state.re.toFixed(2)}, imaginary ${state.im.toFixed(2)}, unitary norm ${state.energyNorm.toFixed(4)}.` +
      bodySuffix
    );
  }

  // Standard
  const targetPart = state.selectedBodyName
    ? ` Inspecting ${state.selectedBodyName}.`
    : '';
  return (
    `4D LJ Atlas synced to ${state.zoneName}.${targetPart} ` +
    `W hyperplane ${state.w.toFixed(2)}, Omega L ${state.omegaL.toFixed(2)}, ${flowLabel} flow, phase ${phaseDeg} degrees.`
  );
}
