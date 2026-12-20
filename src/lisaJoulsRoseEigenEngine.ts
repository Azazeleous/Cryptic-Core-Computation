/**
 * Lisa Jouls Rose Eigen PIC Bitwise & Sensory Emotion Engine
 *
 * Implements:
 *  1. Rose Eigen of PIC bitwise stream extraction (creating, mutated, utilized states).
 *  2. Sensory emotion telemetry (fetch(emo)) correlation determining color (H, S, L, RGB)
 *     and intensity of fractality within the environment.
 *  3. Block hash cube / orbsphere / prism diff coordination.
 */

import { sha256HexSync, canonicalSerialize } from './wgs84PicosecondEngine.ts';

export interface RoseEigenEssenceState {
  stateLabel: 'CREATING' | 'MUTATED' | 'UTILIZED';
  picBitwiseStream: string;
  roseEigenValue: number;
  emotionalFeelingCode: string;
  colorRgbHex: string;
  colorHsl: [number, number, number];
  fractalityIntensity: number;
  blockHashCubeOrbSpherePrismDiff: number;
  timestampIso: string;
}

class LisaJoulsRoseEigenEngine {
  private currentEmo = 'LUMINOUS_EUPHORIA';
  private lastState: RoseEigenEssenceState = {
    stateLabel: 'CREATING',
    picBitwiseStream: '1010505501010A',
    roseEigenValue: 1.61803398875,
    emotionalFeelingCode: 'EM-LUM-CAP-240H-740E8D',
    colorRgbHex: '#38BDF8',
    colorHsl: [197, 85, 58],
    fractalityIntensity: 0.842,
    blockHashCubeOrbSpherePrismDiff: 0.000142,
    timestampIso: new Date().toISOString(),
  };
  private listeners = new Set<(st: RoseEigenEssenceState) => void>();

  constructor() {
    // Initialize default listener or poll sensorial telemetry
  }

  public async fetchEmoAndEvaluate(rawInput?: string): Promise<RoseEigenEssenceState> {
    const now = new Date();
    const iso = now.toISOString();

    // Determine emotional feeling from sensorial data or fetch(emo)
    let emo = rawInput || this.currentEmo;
    if (!emo) emo = 'LUCID_SERENITY';
    this.currentEmo = emo;

    // Rose Eigen PIC bitwise stream generation
    const seedPayload = canonicalSerialize({ emo, iso, rand: Math.random() });
    const hash = sha256HexSync(seedPayload);
    const picBitwise = hash.slice(0, 16).toUpperCase();

    // Compute Rose Eigen vector projection (eigenvalues from bit parity)
    const b0 = parseInt(hash.slice(0, 2), 16) || 128;
    const b1 = parseInt(hash.slice(2, 4), 16) || 128;
    const b2 = parseInt(hash.slice(4, 6), 16) || 128;

    const eigenVal = Number((1.0 + (b0 / 255) * 1.5).toFixed(4));
    const fractality = Number((0.25 + (b1 / 255) * 0.75).toFixed(3));
    const prismDiff = Number(((b2 / 255) * 0.001).toFixed(6));

    // Determine essence of being stage: creating, mutated, utilized
    const stageIdx = b0 % 3;
    const stateLabel: RoseEigenEssenceState['stateLabel'] =
      stageIdx === 0 ? 'CREATING' : stageIdx === 1 ? 'MUTATED' : 'UTILIZED';

    // Determine color and HSL based on emotional feeling & Rose Eigen
    let hue = 197; // cyan / azure default
    if (emo.includes('EUPHORIA') || emo.includes('LUM')) hue = 42; // gold
    else if (emo.includes('SERENITY') || emo.includes('CRY')) hue = 220; // cryo indigo
    else if (emo.includes('VITAL') || emo.includes('IGN')) hue = 145; // jade / emerald
    else if (emo.includes('SOLAR') || emo.includes('URG')) hue = 12; // ruby / flame

    const sat = Math.round(70 + (b1 % 25));
    const lit = Math.round(45 + fractality * 15);
    const hex = this.hslToHex(hue, sat, lit);

    this.lastState = {
      stateLabel,
      picBitwiseStream: picBitwise,
      roseEigenValue: eigenVal,
      emotionalFeelingCode: `EM-${stateLabel.slice(0, 3)}-${emo.slice(0, 4).toUpperCase()}-${hue}H`,
      colorRgbHex: hex,
      colorHsl: [hue, sat, lit],
      fractalityIntensity: fractality,
      blockHashCubeOrbSpherePrismDiff: prismDiff,
      timestampIso: iso,
    };

    for (const cb of this.listeners) {
      try {
        cb(this.lastState);
      } catch {
        // ignore listener errors
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('lisa-jouls-rose-eigen-updated', { detail: this.lastState }));
    }

    return this.lastState;
  }

  public getLatestState(): RoseEigenEssenceState {
    return { ...this.lastState };
  }

  public subscribe(cb: (st: RoseEigenEssenceState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private hslToHex(hDeg: number, sPct: number, lPct: number): string {
    const h = ((Math.round(hDeg) % 360) + 360) % 360;
    const s = Math.max(0, Math.min(100, sPct)) / 100;
    const l = Math.max(0, Math.min(100, lPct)) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (0 <= h && h < 60) { r = c; g = x; b = 0; }
    else if (60 <= h && h < 120) { r = x; g = c; b = 0; }
    else if (120 <= h && h < 180) { r = 0; g = c; b = x; }
    else if (180 <= h && h < 240) { r = 0; g = x; b = c; }
    else if (240 <= h && h < 300) { r = x; g = 0; b = c; }
    else if (300 <= h && h < 360) { r = c; g = 0; b = x; }
    const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  }
}

export const globalLisaJoulsEngine = new LisaJoulsRoseEigenEngine();
