/**
 * AI Synthesized Voice <-> Visual Renderer Synchronization Interface
 *
 * Bridges the AI's synthesized speech lifecycle (utterance start, rolling word windows,
 * utterance completion) directly to the VisualRenderer3D background environment,
 * computing unified Color Palette, Topology Geometry, and Motion Intensity shifts
 * from real-time sentiment & tonal cadence analysis.
 */

import React from 'react';
import { EnvironmentState, SentimentType, TopologyType } from '../types';
import { computeSentimentRenderProfile, VoiceWaveStyle } from './commandRoutingEngine';
import { neuralityEngine } from './neuralityEngine';
import { visualOutputBus } from './visualOutputBus';

export type VoiceTonalRegister =
  | 'calm_analytical'
  | 'warm_biophilic'
  | 'ethereal_cosmic'
  | 'expressive_creative'
  | 'kinetic_energetic'
  | 'urgent_alert';

export interface VoiceTonalAnalysis {
  sentiment: SentimentType;
  valence: number;
  arousal: number;
  toneLabel: string;
  tonalRegister: VoiceTonalRegister;
  cadenceRhythm: 'measured' | 'flowing' | 'rapid' | 'staccato';
  harmonicStability: number; // 0..1
  recommendedTopology: TopologyType;
  confidence: number;
}

export interface VoiceColorShift {
  primaryHex: string;
  secondaryHex: string;
  ambientHex: string;
  fogHex: string;
  themeLabel: string;
}

export interface VoiceGeometryShift {
  topology: TopologyType;
  scale: number;
  morphDepth: number;
  waveformMode: VoiceWaveStyle;
  wireframeRecommended: boolean;
}

export interface VoiceMotionShift {
  speed: number;
  gravity: number;
  turbulence: number;
  solenoidalFlux: number;
  bloomIntensity: number;
  breathingFrequency: number;
  echoDriftSpeed: number;
  intensityScore: number; // 0..1 normalized intensity meter
  impulse: 'harmonic' | 'calm' | 'burst' | 'shatter';
}

export interface VoiceVisualShiftRecord {
  id: string;
  phase: 'start' | 'word' | 'end';
  spokenText: string;
  activeWord: string;
  wordIndex: number;
  totalWords: number;
  analysis: VoiceTonalAnalysis;
  colorShift: VoiceColorShift;
  geometryShift: VoiceGeometryShift;
  motionShift: VoiceMotionShift;
  timestamp: number;
}

export interface VoiceVisualSyncSnapshot {
  enabled: boolean;
  autoGeometryShift: boolean;
  isSpeaking: boolean;
  spokenText: string;
  activeWord: string;
  wordIndex: number;
  totalWords: number;
  currentAnalysis: VoiceTonalAnalysis;
  currentColor: VoiceColorShift;
  currentGeometry: VoiceGeometryShift;
  currentMotion: VoiceMotionShift;
  history: VoiceVisualShiftRecord[];
  lastUpdatedAt: number;
}

export interface VoiceSyncOptions {
  explicitSentiment?: SentimentType;
  explicitTone?: string;
  profile?: string;
  force?: boolean;
  autoGeometryShift?: boolean;
}

export interface IVoiceVisualSynchronizer {
  synchronizeSpeechStart(
    spokenText: string,
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    options?: VoiceSyncOptions
  ): VoiceVisualShiftRecord;
  synchronizeWordProgress(
    fullText: string,
    activeWord: string,
    wordIndex: number,
    totalWords: number,
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    options?: VoiceSyncOptions
  ): VoiceVisualShiftRecord | null;
  synchronizeSpeechEnd(
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>
  ): VoiceVisualShiftRecord;
  getSnapshot(): VoiceVisualSyncSnapshot;
  setEnabled(enabled: boolean): void;
  setAutoGeometryShift(enabled: boolean): void;
  subscribe(listener: (snapshot: VoiceVisualSyncSnapshot) => void): () => void;
  clearHistory(): void;
}

const MAX_SYNC_HISTORY = 24;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function buildVisualShifts(analysis: VoiceTonalAnalysis): {
  colorShift: VoiceColorShift;
  geometryShift: VoiceGeometryShift;
  motionShift: VoiceMotionShift;
} {
  const profile = computeSentimentRenderProfile(
    analysis.sentiment,
    analysis.valence,
    analysis.arousal,
    analysis.toneLabel
  );

  // Differentiate calmer analytical / biophilic registers cleanly from energetic / urgent surges
  const registerFluxBase: Record<VoiceTonalRegister, number> = {
    calm_analytical: 0.44,
    warm_biophilic: 0.36,
    ethereal_cosmic: 0.72,
    expressive_creative: 0.88,
    kinetic_energetic: 1.32,
    urgent_alert: 1.68,
  };

  const registerSpeedMult: Record<VoiceTonalRegister, number> = {
    calm_analytical: 0.82,
    warm_biophilic: 0.68,
    ethereal_cosmic: 0.96,
    expressive_creative: 1.05,
    kinetic_energetic: 1.22,
    urgent_alert: 1.38,
  };

  const registerGravity: Record<VoiceTonalRegister, number> = {
    calm_analytical: 1.0,
    warm_biophilic: 0.85,
    ethereal_cosmic: 1.28,
    expressive_creative: 1.02,
    kinetic_energetic: 1.24,
    urgent_alert: 1.62,
  };

  const baseFlux = registerFluxBase[analysis.tonalRegister];
  const solenoidalFlux = Number(
    clamp(baseFlux * (0.82 + analysis.arousal * 0.42), 0.28, 2.2).toFixed(3)
  );

  const speed = Number(
    clamp(profile.orbitalVelocity * registerSpeedMult[analysis.tonalRegister], 0.35, 2.5).toFixed(3)
  );

  const turbulence = Number(
    clamp(
      analysis.tonalRegister === 'calm_analytical'
        ? Math.min(0.45, profile.motionTurbulence * 0.72)
        : analysis.tonalRegister === 'warm_biophilic'
          ? Math.min(0.32, profile.motionTurbulence * 0.68)
          : profile.motionTurbulence,
      0.14,
      2.2
    ).toFixed(3)
  );

  const bloomIntensity = Number(
    clamp(
      analysis.tonalRegister === 'urgent_alert'
        ? 1.72
        : analysis.tonalRegister === 'kinetic_energetic'
          ? 1.5
          : analysis.tonalRegister === 'ethereal_cosmic'
            ? 1.44
            : 1.18,
      0.9,
      2.1
    ).toFixed(3)
  );

  const impulse: VoiceMotionShift['impulse'] =
    analysis.tonalRegister === 'urgent_alert'
      ? 'shatter'
      : analysis.tonalRegister === 'kinetic_energetic'
        ? 'burst'
        : analysis.tonalRegister === 'warm_biophilic'
          ? 'calm'
          : 'harmonic';

  const intensityScore = Number(
    clamp(
      0.24 * (speed / 2.2) + 0.36 * (turbulence / 1.8) + 0.4 * (solenoidalFlux / 2.0),
      0.08,
      1.0
    ).toFixed(3)
  );

  return {
    colorShift: {
      primaryHex: profile.primaryHex,
      secondaryHex: profile.secondaryHex,
      ambientHex: profile.ambientHex,
      fogHex: profile.fogHex,
      themeLabel: profile.label,
    },
    geometryShift: {
      topology: analysis.recommendedTopology,
      scale: profile.geometryScale,
      morphDepth: profile.geometryMorphDepth,
      waveformMode: profile.voiceWaveStyle,
      wireframeRecommended:
        analysis.tonalRegister === 'calm_analytical' ||
        analysis.recommendedTopology === 'tesseract' ||
        analysis.recommendedTopology === 'sierpinski_hypercube',
    },
    motionShift: {
      speed,
      gravity: registerGravity[analysis.tonalRegister],
      turbulence,
      solenoidalFlux,
      bloomIntensity,
      breathingFrequency: profile.breathingFrequency,
      echoDriftSpeed: profile.voiceEchoDriftSpeed,
      intensityScore,
      impulse,
    },
  };
}

/**
 * Pure sentiment & tonal cadence analyzer for AI synthesized voice text.
 */
export function analyzeSpokenTextAndTone(
  text: string,
  explicitSentiment?: SentimentType,
  explicitTone?: string
): VoiceTonalAnalysis {
  const clean = (text || '').trim();
  const lower = clean.toLowerCase();
  const toneLower = (explicitTone || '').toLowerCase();

  const words = clean.split(/\s+/).filter(Boolean);
  const exclamationCount = (clean.match(/!/g) || []).length;
  const avgWordLen =
    words.length > 0 ? words.reduce((acc, w) => acc + w.length, 0) / words.length : 5;

  const isUrgentLex =
    /\b(warning|critical|alert|danger|error|breach|urgent|alarm|failure|abort|threat|emergency)\b/.test(lower) ||
    /urgent|alert|critical|alarm/.test(toneLower);
  const isCalmAnalyticalLex =
    /\b(analytical|analysis|verify|verification|coherent|coherence|measured|matrix|steady|calibration|invariant|protocol|theorem|structured|baseline|diagnostic)\b/.test(
      lower
    ) || /lucid|analytical|measured|calm analytical/.test(toneLower);
  const isBiophilicLex =
    /\b(calm|tranquil|gentle|harmony|harmonic|serene|peace|breathe|forest|nature|organic|equilibrium|432)\b/.test(
      lower
    ) || /calm|tranquil|serene|harmonic|grounded/.test(toneLower);
  const isCosmicLex =
    /\b(cosmic|galaxy|nebula|singularity|orbit|orbital|relativity|horizon|universe|963|starlight|celestial|spacetime)\b/.test(
      lower
    ) || /ethereal|cosmic|celestial/.test(toneLower);
  const isCreativeLex =
    /\b(creative|imagine|design|resonance|synthesis|dream|color|melody|art|vision|aesthetic)\b/.test(lower) ||
    /creative|fluid/.test(toneLower);
  const isEnergeticLex =
    exclamationCount > 0 ||
    /\b(surge|accelerate|activate|ignite|burst|hyper|kinetic|power|maximum|high-energy|boost|momentum)\b/.test(
      lower
    ) ||
    /energetic|intense|kinetic/.test(toneLower);

  // Run NeuralityEngine baseline semantic analysis when text is non-trivial
  const nResult = clean.length >= 6 ? neuralityEngine.analyze(clean) : null;

  let sentiment: SentimentType = explicitSentiment || 'analytical';
  let tonalRegister: VoiceTonalRegister = 'calm_analytical';
  let valence = nResult?.valence ?? 0.38;
  let arousal = nResult?.arousal ?? 0.4;
  let toneLabel = explicitTone || 'Lucid & Analytical';
  let cadenceRhythm: VoiceTonalAnalysis['cadenceRhythm'] = 'measured';
  let recommendedTopology: TopologyType = 'neural';
  let confidence = 0.84;

  if (explicitSentiment === 'alarm' || (!explicitSentiment && isUrgentLex)) {
    sentiment = 'alarm';
    tonalRegister = 'urgent_alert';
    valence = -0.68;
    arousal = clamp(0.86 + Math.min(0.12, exclamationCount * 0.04), 0.78, 0.98);
    toneLabel = explicitTone || 'Alert & Urgent';
    cadenceRhythm = 'staccato';
    recommendedTopology = 'singularity';
    confidence = 0.93;
  } else if (explicitSentiment === 'tranquil' || explicitSentiment === 'nature' || (!explicitSentiment && isBiophilicLex)) {
    sentiment = explicitSentiment || (/\b(forest|nature|dna|organic)\b/.test(lower) ? 'nature' : 'tranquil');
    tonalRegister = 'warm_biophilic';
    valence = 0.74;
    arousal = 0.24;
    toneLabel = explicitTone || 'Calm & Harmonic';
    cadenceRhythm = 'flowing';
    recommendedTopology = /\bdna\b/.test(lower) ? 'dna' : 'forest';
    confidence = 0.9;
  } else if (explicitSentiment === 'cosmic' || (!explicitSentiment && isCosmicLex)) {
    sentiment = 'cosmic';
    tonalRegister = 'ethereal_cosmic';
    valence = 0.56;
    arousal = 0.52;
    toneLabel = explicitTone || 'Resonant & Ethereal';
    cadenceRhythm = 'flowing';
    recommendedTopology = lower.includes('singularity') ? 'singularity' : 'galaxy';
    confidence = 0.89;
  } else if (explicitSentiment === 'energetic' || explicitSentiment === 'chaos' || explicitSentiment === 'cyberpunk' || (!explicitSentiment && isEnergeticLex)) {
    sentiment = explicitSentiment || 'energetic';
    tonalRegister = 'kinetic_energetic';
    valence = 0.62;
    arousal = clamp(0.76 + Math.min(0.15, exclamationCount * 0.05), 0.7, 0.94);
    toneLabel = explicitTone || 'Energetic & Kinetic';
    cadenceRhythm = 'rapid';
    recommendedTopology = 'sierpinski_hypercube';
    confidence = 0.88;
  } else if (explicitSentiment === 'creative' || (!explicitSentiment && isCreativeLex && !isCalmAnalyticalLex)) {
    sentiment = 'creative';
    tonalRegister = 'expressive_creative';
    valence = 0.66;
    arousal = 0.56;
    toneLabel = explicitTone || 'Creative & Fluid';
    cadenceRhythm = 'flowing';
    recommendedTopology = 'spindle';
    confidence = 0.85;
  } else if (isCalmAnalyticalLex || explicitSentiment === 'analytical' || explicitSentiment === 'in-session') {
    sentiment = explicitSentiment || 'analytical';
    tonalRegister = 'calm_analytical';
    valence = 0.42;
    arousal = avgWordLen >= 5.5 ? 0.3 : 0.36;
    toneLabel = explicitTone || 'Lucid & Analytical';
    cadenceRhythm = 'measured';
    recommendedTopology = lower.includes('tesseract') || lower.includes('4d') ? 'tesseract' : 'neural';
    confidence = 0.9;
  } else if (nResult) {
    sentiment = nResult.sentiment;
    valence = nResult.valence;
    arousal = nResult.arousal;
    toneLabel = explicitTone || nResult.speechTone;
    recommendedTopology = nResult.topology;
    tonalRegister =
      sentiment === 'alarm'
        ? 'urgent_alert'
        : sentiment === 'energetic' || sentiment === 'chaos' || sentiment === 'cyberpunk'
          ? 'kinetic_energetic'
          : sentiment === 'cosmic'
            ? 'ethereal_cosmic'
            : sentiment === 'tranquil' || sentiment === 'nature'
              ? 'warm_biophilic'
              : sentiment === 'creative'
                ? 'expressive_creative'
                : 'calm_analytical';
    confidence = nResult.confidence;
  }

  const harmonicStability = Number(clamp(1 - arousal * 0.55 + Math.max(0, valence) * 0.25, 0.15, 0.98).toFixed(3));

  return {
    sentiment,
    valence: Number(clamp(valence, -1, 1).toFixed(3)),
    arousal: Number(clamp(arousal, 0.1, 1).toFixed(3)),
    toneLabel,
    tonalRegister,
    cadenceRhythm,
    harmonicStability,
    recommendedTopology,
    confidence,
  };
}

const DEFAULT_VOICE_ANALYSIS: VoiceTonalAnalysis = {
  sentiment: 'analytical',
  valence: 0.42,
  arousal: 0.36,
  toneLabel: 'Lucid & Analytical',
  tonalRegister: 'calm_analytical',
  cadenceRhythm: 'measured',
  harmonicStability: 0.9,
  recommendedTopology: 'neural',
  confidence: 0.9,
};

class VoiceVisualSyncService implements IVoiceVisualSynchronizer {
  private enabled = true;
  private autoGeometryShift = true;
  private isSpeaking = false;
  private spokenText = '';
  private activeWord = '';
  private wordIndex = -1;
  private totalWords = 0;
  private currentAnalysis: VoiceTonalAnalysis = DEFAULT_VOICE_ANALYSIS;
  private currentShifts = buildVisualShifts(DEFAULT_VOICE_ANALYSIS);
  private history: VoiceVisualShiftRecord[] = [];
  private listeners: Set<(snapshot: VoiceVisualSyncSnapshot) => void> = new Set();
  private lastUpdatedAt = Date.now();

  public synchronizeSpeechStart(
    spokenText: string,
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    options: VoiceSyncOptions = {}
  ): VoiceVisualShiftRecord {
    const clean = (spokenText || '').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    const analysis = analyzeSpokenTextAndTone(
      clean,
      options.explicitSentiment,
      options.explicitTone
    );
    const shifts = buildVisualShifts(analysis);

    this.isSpeaking = true;
    this.spokenText = clean;
    this.activeWord = words[0] || '';
    this.wordIndex = 0;
    this.totalWords = words.length;
    this.currentAnalysis = analysis;
    this.currentShifts = shifts;
    this.lastUpdatedAt = Date.now();

    const record: VoiceVisualShiftRecord = {
      id: `vvs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      phase: 'start',
      spokenText: clean,
      activeWord: this.activeWord,
      wordIndex: 0,
      totalWords: words.length,
      analysis,
      ...shifts,
      timestamp: this.lastUpdatedAt,
    };

    if (this.enabled) {
      this.applyVisualState(record, setEnvState, options);
    }

    this.recordShift(record);
    this.notify();
    return record;
  }

  public synchronizeWordProgress(
    fullText: string,
    activeWord: string,
    wordIndex: number,
    totalWords: number,
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    options: VoiceSyncOptions = {}
  ): VoiceVisualShiftRecord | null {
    const words = fullText.trim().split(/\s+/).filter(Boolean);
    const windowText = words
      .slice(Math.max(0, wordIndex - 4), Math.min(words.length, wordIndex + 3))
      .join(' ');

    this.isSpeaking = true;
    this.activeWord = activeWord;
    this.wordIndex = wordIndex;
    this.totalWords = totalWords || words.length;
    this.lastUpdatedAt = Date.now();

    // Re-evaluate tonal window every 3 words or when strong lexical inflection appears
    const windowAnalysis = analyzeSpokenTextAndTone(
      windowText || activeWord,
      options.explicitSentiment
    );

    const blendedValence = Number(
      clamp(this.currentAnalysis.valence * 0.65 + windowAnalysis.valence * 0.35, -1, 1).toFixed(3)
    );
    const blendedArousal = Number(
      clamp(this.currentAnalysis.arousal * 0.62 + windowAnalysis.arousal * 0.38, 0.1, 1).toFixed(3)
    );

    const shouldShiftRegister =
      windowAnalysis.tonalRegister === 'urgent_alert' ||
      wordIndex % 3 === 0;

    const nextAnalysis: VoiceTonalAnalysis = shouldShiftRegister
      ? {
          ...windowAnalysis,
          valence: blendedValence,
          arousal: blendedArousal,
        }
      : {
          ...this.currentAnalysis,
          valence: blendedValence,
          arousal: blendedArousal,
        };

    const shifts = buildVisualShifts(nextAnalysis);
    this.currentAnalysis = nextAnalysis;
    this.currentShifts = shifts;

    const record: VoiceVisualShiftRecord = {
      id: `vvs-${Date.now().toString(36)}-${wordIndex}`,
      phase: 'word',
      spokenText: fullText,
      activeWord,
      wordIndex,
      totalWords: this.totalWords,
      analysis: nextAnalysis,
      ...shifts,
      timestamp: this.lastUpdatedAt,
    };

    if (this.enabled) {
      visualOutputBus.updateTranscription({
        activeWord,
        wordIndex,
        isSpeaking: true,
        tone: nextAnalysis.toneLabel,
        sentiment: nextAnalysis.sentiment,
        valence: nextAnalysis.valence,
        arousal: nextAnalysis.arousal,
      });

      if (setEnvState) {
        const allowAutoTopo =
          options.autoGeometryShift !== undefined ? options.autoGeometryShift : this.autoGeometryShift;
        setEnvState((prev) => {
          const patch: Partial<EnvironmentState> = {
            activeSpeechWord: activeWord,
            activeSpeechTone: nextAnalysis.toneLabel,
          };
          if (prev.neuralityAuto !== false || options.force) {
            patch.sentiment = nextAnalysis.sentiment;
            patch.primaryColor = shifts.colorShift.primaryHex;
            patch.secondaryColor = shifts.colorShift.secondaryHex;
            patch.speed = shifts.motionShift.speed;
            patch.turbulence = shifts.motionShift.turbulence;
            patch.gravity = shifts.motionShift.gravity;
            patch.bloomIntensity = shifts.motionShift.bloomIntensity;
            if (allowAutoTopo && wordIndex > 0 && wordIndex % 6 === 0) {
              patch.topology = shifts.geometryShift.topology;
            }
          }
          return { ...prev, ...patch };
        });
      }

      this.dispatchSyncEvent(record);
    }

    if (wordIndex === 0 || wordIndex % 4 === 0) {
      this.recordShift(record);
    }
    this.notify();
    return record;
  }

  public synchronizeSpeechEnd(
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>
  ): VoiceVisualShiftRecord {
    this.isSpeaking = false;
    this.activeWord = '';
    this.lastUpdatedAt = Date.now();

    visualOutputBus.updateTranscription({
      isSpeaking: false,
      activeWord: '',
    });

    if (setEnvState) {
      setEnvState((prev) => ({
        ...prev,
        activeSpeechWord: '',
      }));
    }

    const record: VoiceVisualShiftRecord = {
      id: `vvs-end-${Date.now().toString(36)}`,
      phase: 'end',
      spokenText: this.spokenText,
      activeWord: '',
      wordIndex: this.wordIndex,
      totalWords: this.totalWords,
      analysis: this.currentAnalysis,
      ...this.currentShifts,
      timestamp: this.lastUpdatedAt,
    };

    this.dispatchSyncEvent(record);
    this.notify();
    return record;
  }

  private applyVisualState(
    record: VoiceVisualShiftRecord,
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    options: VoiceSyncOptions = {}
  ): void {
    const allowAutoTopo =
      options.autoGeometryShift !== undefined ? options.autoGeometryShift : this.autoGeometryShift;

    visualOutputBus.updateTranscription({
      text: record.spokenText,
      activeWord: record.activeWord,
      wordIndex: record.wordIndex,
      isSpeaking: true,
      tone: record.analysis.toneLabel,
      sentiment: record.analysis.sentiment,
      valence: record.analysis.valence,
      arousal: record.analysis.arousal,
      profile: options.profile || 'gemini_female',
    });

    if (setEnvState) {
      setEnvState((prev) => {
        const next: EnvironmentState = {
          ...prev,
          activeSpeechText: record.spokenText,
          activeSpeechWord: record.activeWord,
          activeSpeechTone: record.analysis.toneLabel,
        };
        if (prev.neuralityAuto !== false || options.force) {
          next.sentiment = record.analysis.sentiment;
          next.primaryColor = record.colorShift.primaryHex;
          next.secondaryColor = record.colorShift.secondaryHex;
          next.speed = record.motionShift.speed;
          next.gravity = record.motionShift.gravity;
          next.turbulence = record.motionShift.turbulence;
          next.bloomIntensity = record.motionShift.bloomIntensity;
          if (allowAutoTopo) {
            next.topology = record.geometryShift.topology;
          }
        }
        return next;
      });
    }

    this.dispatchSyncEvent(record);
  }

  private dispatchSyncEvent(record: VoiceVisualShiftRecord): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:voice-visual-sync', { detail: record }));
    }
  }

  private recordShift(record: VoiceVisualShiftRecord): void {
    this.history = [record, ...this.history].slice(0, MAX_SYNC_HISTORY);
  }

  public getSnapshot(): VoiceVisualSyncSnapshot {
    return {
      enabled: this.enabled,
      autoGeometryShift: this.autoGeometryShift,
      isSpeaking: this.isSpeaking,
      spokenText: this.spokenText,
      activeWord: this.activeWord,
      wordIndex: this.wordIndex,
      totalWords: this.totalWords,
      currentAnalysis: { ...this.currentAnalysis },
      currentColor: { ...this.currentShifts.colorShift },
      currentGeometry: { ...this.currentShifts.geometryShift },
      currentMotion: { ...this.currentShifts.motionShift },
      history: this.history.slice(),
      lastUpdatedAt: this.lastUpdatedAt,
    };
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.notify();
  }

  public setAutoGeometryShift(enabled: boolean): void {
    this.autoGeometryShift = enabled;
    this.notify();
  }

  public clearHistory(): void {
    this.history = [];
    this.notify();
  }

  public subscribe(listener: (snapshot: VoiceVisualSyncSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch (err) {
        console.error('VoiceVisualSyncService listener error:', err);
      }
    });
  }
}

export const voiceVisualSyncService = new VoiceVisualSyncService();
