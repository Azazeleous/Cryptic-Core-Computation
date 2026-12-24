/**
 * Neural Heartbeat Service
 *
 * Computes real-time, audio-reactive BPM telemetry and biological QRS cardiac
 * pulse waveforms synchronized to the system's `neuralityAuto` adaptation mode,
 * NeuralSelfie arousal/valence state, and live Web Audio spectral flux.
 */

import { SentimentType } from '../types';

export type HeartbeatCadenceZone = 'calm' | 'nominal' | 'elevated' | 'surge' | 'locked';

export interface AudioFluxMetrics {
  rms: number;
  spectralCentroidNorm: number;
  peakEnergy: number;
}

export interface HeartbeatCalculationInput {
  neuralityAuto: boolean;
  baseBpm?: number;
  arousal: number;
  valence: number;
  sentiment: SentimentType;
  speed: number;
  audioRms: number;
  audioReactiveLevel: number;
  isSpeaking: boolean;
}

export interface HeartbeatTelemetry {
  targetBpm: number;
  cadenceZone: HeartbeatCadenceZone;
  coherencePct: number;
  beatIntervalMs: number;
}

const SENTIMENT_BPM_BIAS: Record<string, number> = {
  calm: -16,
  tranquil: -18,
  nature: -10,
  analytical: -4,
  'in-session': 0,
  creative: 6,
  cyberpunk: 14,
  cosmic: 8,
  energetic: 18,
  chaos: 24,
  alarm: 30,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Extracts normalized RMS loudness, high-frequency spectral centroid, and peak bin energy
 * from combined Web Audio / voice / microphone FFT frames.
 */
export function computeAudioFlux(
  frequencyData: Uint8Array | null | undefined,
  voiceVolume = 0
): AudioFluxMetrics {
  if (!frequencyData || frequencyData.length === 0) {
    const fallbackRms = clamp(voiceVolume, 0, 1);
    return {
      rms: fallbackRms,
      spectralCentroidNorm: fallbackRms * 0.45,
      peakEnergy: fallbackRms,
    };
  }

  let sumSq = 0;
  let weightedIdx = 0;
  let totalMag = 0;
  let peak = 0;

  for (let i = 0; i < frequencyData.length; i++) {
    const norm = frequencyData[i] / 255;
    sumSq += norm * norm;
    weightedIdx += i * norm;
    totalMag += norm;
    if (norm > peak) peak = norm;
  }

  const fftRms = Math.sqrt(sumSq / frequencyData.length);
  const rms = clamp(Math.max(fftRms * 1.45, voiceVolume), 0, 1);
  const spectralCentroidNorm =
    totalMag > 1e-4 ? clamp(weightedIdx / (totalMag * frequencyData.length), 0, 1) : 0;

  return {
    rms,
    spectralCentroidNorm,
    peakEnergy: clamp(Math.max(peak, voiceVolume), 0, 1),
  };
}

/**
 * Computes target BPM and coherence metrics.
 * - When `neuralityAuto` is true: continuously adapts BPM from cognitive arousal,
 *   conversational sentiment, simulation speed, and live audio reactivity.
 * - When `neuralityAuto` is false: holds steady at the RavenEye baseline BPM (default 96)
 *   while preserving amplitude responsiveness in visuals.
 */
export function computeTargetHeartbeatBpm(input: HeartbeatCalculationInput): HeartbeatTelemetry {
  const base = clamp(input.baseBpm ?? 96, 40, 190);
  const safeArousal = clamp(input.arousal, 0, 1);
  const safeValence = clamp(input.valence, -1, 1);
  const safeAudioRms = clamp(input.audioRms, 0, 1);
  const safeReactive = clamp(input.audioReactiveLevel, 0, 3);
  const safeSpeed = clamp(input.speed, 0.25, 3.0);

  if (!input.neuralityAuto) {
    return {
      targetBpm: Math.round(base),
      cadenceZone: 'locked',
      coherencePct: Math.round(clamp(78 + safeValence * 12, 45, 99)),
      beatIntervalMs: Math.round(60000 / Math.round(base)),
    };
  }

  const sentimentShift = SENTIMENT_BPM_BIAS[input.sentiment] ?? 0;
  const arousalShift = (safeArousal - 0.45) * 44;
  const speedShift = (safeSpeed - 1.0) * 14;
  const valenceStabilizer = safeValence < 0 ? Math.abs(safeValence) * 10 : -safeValence * 4;
  const audioDrive = safeAudioRms * (14 + safeReactive * 9) + (input.isSpeaking ? 5 : 0);

  const rawBpm = base + sentimentShift + arousalShift + speedShift + valenceStabilizer + audioDrive;
  const targetBpm = Math.round(clamp(rawBpm, 48, 176));

  let cadenceZone: HeartbeatCadenceZone = 'nominal';
  if (targetBpm < 72) {
    cadenceZone = 'calm';
  } else if (targetBpm >= 132) {
    cadenceZone = 'surge';
  } else if (targetBpm >= 106) {
    cadenceZone = 'elevated';
  }

  const coherenceBase = 88 - Math.abs(targetBpm - 84) * 0.22 + (safeValence > 0 ? 6 : -8);
  const coherencePct = Math.round(clamp(coherenceBase, 38, 99));

  return {
    targetBpm,
    cadenceZone,
    coherencePct,
    beatIntervalMs: Math.round(60000 / targetBpm),
  };
}

/**
 * Evaluates a synthetic P-Q-R-S-T cardiac action potential at normalized beat phase [0, 1),
 * scaling QRS spike sharpness and amplitude with neural arousal & incoming audio flux.
 */
export function sampleNeuralQrsWaveform(
  phase: number,
  arousal: number,
  audioFlux: number
): number {
  const p = ((phase % 1) + 1) % 1;
  const ampScale = 0.85 + clamp(arousal, 0, 1) * 0.25 + clamp(audioFlux, 0, 1) * 0.45;

  const gaussian = (center: number, width: number, height: number) => {
    const d = (p - center) / width;
    return height * Math.exp(-0.5 * d * d);
  };

  // Biological P-wave, Q-dip, sharp R-peak, S-dip, and T-repolarization wave
  const pWave = gaussian(0.16, 0.028, 0.14);
  const qDip = gaussian(0.245, 0.011, -0.18);
  const rPeak = gaussian(0.275, 0.012, 1.0);
  const sDip = gaussian(0.305, 0.013, -0.28);
  const tWave = gaussian(0.46, 0.044, 0.26);

  return clamp((pWave + qDip + rPeak + sDip + tWave) * ampScale, -0.55, 1.45);
}

export interface HeartbeatThresholdConfig {
  lowBpm: number;
  highBpm: number;
  alertsEnabled: boolean;
  soundEnabled: boolean;
}

export type HeartbeatThresholdStatus = 'normal' | 'warning_low' | 'warning_high';

export interface HeartbeatThresholdEvaluation {
  status: HeartbeatThresholdStatus;
  isWarning: boolean;
  bpm: number;
  lowBpm: number;
  highBpm: number;
  deltaBpm: number;
  label: string;
  glyph: string;
}

export const DEFAULT_HEARTBEAT_THRESHOLDS: HeartbeatThresholdConfig = {
  lowBpm: 55,
  highBpm: 125,
  alertsEnabled: true,
  soundEnabled: true,
};

const THRESHOLD_STORAGE_KEY = 'gaia_neural_heartbeat_thresholds_v1';

export function normalizeHeartbeatThresholds(
  partial?: Partial<HeartbeatThresholdConfig> | null
): HeartbeatThresholdConfig {
  const rawLow = Number.isFinite(partial?.lowBpm) ? Number(partial?.lowBpm) : DEFAULT_HEARTBEAT_THRESHOLDS.lowBpm;
  const lowBpm = Math.round(clamp(rawLow, 30, 160));
  const rawHigh = Number.isFinite(partial?.highBpm) ? Number(partial?.highBpm) : DEFAULT_HEARTBEAT_THRESHOLDS.highBpm;
  const highBpm = Math.round(clamp(rawHigh, Math.max(50, lowBpm + 5), 200));
  return {
    lowBpm,
    highBpm,
    alertsEnabled: partial?.alertsEnabled ?? DEFAULT_HEARTBEAT_THRESHOLDS.alertsEnabled,
    soundEnabled: partial?.soundEnabled ?? DEFAULT_HEARTBEAT_THRESHOLDS.soundEnabled,
  };
}

export function loadHeartbeatThresholdConfig(): HeartbeatThresholdConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_HEARTBEAT_THRESHOLDS };
  }
  try {
    const raw = window.localStorage.getItem(THRESHOLD_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HEARTBEAT_THRESHOLDS };
    return normalizeHeartbeatThresholds(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_HEARTBEAT_THRESHOLDS };
  }
}

export function saveHeartbeatThresholdConfig(
  cfg: Partial<HeartbeatThresholdConfig>
): HeartbeatThresholdConfig {
  const normalized = normalizeHeartbeatThresholds(cfg);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(THRESHOLD_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota errors
    }
    window.dispatchEvent(
      new CustomEvent('gaia:heartbeat-thresholds', { detail: normalized })
    );
  }
  return normalized;
}

export function evaluateHeartbeatThresholds(
  bpm: number,
  config: HeartbeatThresholdConfig
): HeartbeatThresholdEvaluation {
  const normalized = normalizeHeartbeatThresholds(config);
  const roundedBpm = Math.round(bpm);

  if (!normalized.alertsEnabled) {
    return {
      status: 'normal',
      isWarning: false,
      bpm: roundedBpm,
      lowBpm: normalized.lowBpm,
      highBpm: normalized.highBpm,
      deltaBpm: 0,
      label: 'Alerts Muted',
      glyph: '○',
    };
  }

  if (roundedBpm > normalized.highBpm) {
    const delta = roundedBpm - normalized.highBpm;
    return {
      status: 'warning_high',
      isWarning: true,
      bpm: roundedBpm,
      lowBpm: normalized.lowBpm,
      highBpm: normalized.highBpm,
      deltaBpm: delta,
      label: `HIGH BPM WARNING (+${delta} > ${normalized.highBpm})`,
      glyph: '▲',
    };
  }

  if (roundedBpm < normalized.lowBpm) {
    const delta = normalized.lowBpm - roundedBpm;
    return {
      status: 'warning_low',
      isWarning: true,
      bpm: roundedBpm,
      lowBpm: normalized.lowBpm,
      highBpm: normalized.highBpm,
      deltaBpm: delta,
      label: `LOW BPM WARNING (-${delta} < ${normalized.lowBpm})`,
      glyph: '▼',
    };
  }

  return {
    status: 'normal',
    isWarning: false,
    bpm: roundedBpm,
    lowBpm: normalized.lowBpm,
    highBpm: normalized.highBpm,
    deltaBpm: 0,
    label: `Within Bounds (${normalized.lowBpm}–${normalized.highBpm})`,
    glyph: '●',
  };
}

