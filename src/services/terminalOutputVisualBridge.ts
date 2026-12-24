/**
 * Terminal Output & Sentiment Visual Bridge
 *
 * Parses completed terminal command outputs (errors, warnings, pass reports,
 * JSON/table telemetry, domain cues, hex colors, and explicit sentiment metrics)
 * alongside live sentiment analysis data to drive coordinated visual state shifts
 * (palette, topology/geometry, motion intensity, Solenoidal flux, and shader impulses)
 * in VisualRenderer3D.
 */

import React from 'react';
import { EnvironmentState, SentimentType, TerminalLine, TopologyType } from '../types';
import { computeSentimentRenderProfile } from './commandRoutingEngine';
import { neuralityEngine } from './neuralityEngine';

export type TerminalOutputSignalKind =
  | 'error_trace'
  | 'warning_alert'
  | 'success_harmonic'
  | 'telemetry_json'
  | 'metric_surge'
  | 'network_stream'
  | 'cosmic_resonance'
  | 'biophilic_growth'
  | 'cyber_security'
  | 'analytical_report'
  | 'voice_transcript'
  | 'neutral';

export interface SentimentAnalysisInput {
  sentiment?: SentimentType;
  valence?: number;
  arousal?: number;
  tone?: string;
  topology?: TopologyType;
  primaryColor?: string;
  secondaryColor?: string;
  domain?: string;
  confidence?: number;
}

export interface ParseTerminalOutputOptions {
  lineType?: TerminalLine['type'];
  sourceCommand?: string;
  sentimentData?: SentimentAnalysisInput;
  currentEnv?: Partial<EnvironmentState>;
  autoTopologyOnOutput?: boolean;
}

export interface VisualStateChangeEvent {
  id: string;
  signalKind: TerminalOutputSignalKind;
  sentiment: SentimentType;
  primaryHex: string;
  secondaryHex: string;
  ambientHex: string;
  topology: TopologyType;
  topologyChanged: boolean;
  geometryScale: number;
  speed: number;
  gravity: number;
  turbulence: number;
  solenoidalFlux: number;
  bloomIntensity: number;
  impulse: 'burst' | 'calm' | 'shatter' | 'harmonic';
  accentColor: string;
  valence: number;
  arousal: number;
  tone: string;
  matchedSignals: string[];
  summary: string;
  timestamp: number;
}

export interface VisualOutputTriggerRecord {
  id: string;
  sourceCommand?: string;
  lineType: TerminalLine['type'];
  excerpt: string;
  signalKind: TerminalOutputSignalKind;
  event: VisualStateChangeEvent;
  applied: boolean;
  timestamp: number;
}

export interface TerminalOutputBridgeState {
  enabled: boolean;
  autoTopologyOnOutput: boolean;
  totalParsed: number;
  totalTriggered: number;
  lastEvent: VisualStateChangeEvent | null;
  history: VisualOutputTriggerRecord[];
}

export interface ProcessOutputOptions {
  sourceCommand?: string;
  sentimentData?: SentimentAnalysisInput;
  force?: boolean;
  autoTopologyOnOutput?: boolean;
}

export interface ITerminalOutputVisualBridge {
  processCommandOutput(
    outputText: string,
    lineType: TerminalLine['type'],
    envState?: Partial<EnvironmentState>,
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    options?: ProcessOutputOptions
  ): VisualStateChangeEvent | null;
  getState(): TerminalOutputBridgeState;
  setEnabled(enabled: boolean): void;
  setAutoTopologyOnOutput(enabled: boolean): void;
  subscribe(listener: (state: TerminalOutputBridgeState) => void): () => void;
  clearHistory(): void;
}

const VALID_TOPOLOGIES: TopologyType[] = [
  'torus',
  'tesseract',
  'singularity',
  'neural',
  'galaxy',
  'spindle',
  'dna',
  'galaxy_vfs',
  'robotics_lab',
  'protein_fold',
  'earth_nasa',
  'forest',
  'cybercity',
  'sierpinski_hypercube',
  'mathematical_resonance',
  'humandroid',
];

const IGNORED_PREFIXES = ['[OUTPUT-BRIDGE]', '[VOICE-SYNC]', '[ROUTING ARCHITECTURE]'];
const MAX_HISTORY = 30;
const DEFAULT_COOLDOWN_MS = 220;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isSimpleHex(token: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(token.trim());
}

/**
 * Pure parser mapping terminal command output text + sentiment data into
 * a deterministic VisualStateChangeEvent for the 3D background renderer.
 */
export function parseTerminalOutputForVisualState(
  outputText: string,
  options: ParseTerminalOutputOptions = {}
): VisualStateChangeEvent {
  const clean = (outputText || '').trim();
  const lower = clean.toLowerCase();
  const lineType = options.lineType || 'output';
  const currentTopology = options.currentEnv?.topology || 'torus';
  const explicit = options.sentimentData;

  const matchedSignals: string[] = [];
  let signalKind: TerminalOutputSignalKind = 'neutral';
  let detectedSentiment: SentimentType = explicit?.sentiment || options.currentEnv?.sentiment || 'analytical';
  let valence = explicit?.valence ?? 0.35;
  let arousal = explicit?.arousal ?? 0.45;
  let tone = explicit?.tone || options.currentEnv?.activeSpeechTone || 'Lucid & Analytical';
  let suggestedTopology: TopologyType = explicit?.topology || currentTopology;
  let impulse: VisualStateChangeEvent['impulse'] = 'harmonic';

  // Extract structured numerical cues if present (percentages, latency, packet loss, errors)
  const lossMatch = lower.match(/(?:packet\s*loss|loss)\s*[:=]\s*(\d+(?:\.\d+)?)\s*%?/);
  const packetLoss = lossMatch ? parseFloat(lossMatch[1]) : 0;

  const failCountMatch = lower.match(/\b([1-9]\d*)\s+(?:failed|errors?|violations?|critical)\b/);
  const passSummaryMatch = /\b(?:all\s+\d+\s+tests?\s+passed|0\s+errors?|100%\s+coherence|verified|healthy|pass(?:ed)?\s+\d+)\b/.test(lower);
  const hasJsonOrTable =
    lineType === 'table' ||
    (/^\s*[\[{]/.test(clean) && /"[^"]+"\s*:/.test(clean)) ||
    (/\b(?:latency|throughput|cpu|memory|bpm|coherence|fps|uptime)\b/.test(lower) && /\d/.test(lower));

  const isErrorPattern =
    lineType === 'error' ||
    Boolean(failCountMatch) ||
    /\b(error|exception|traceback|fatal|panic|segfault|denied|failed|unreachable|corrupt|breach|timeout|rejected)\b/.test(lower);

  const isWarnPattern =
    lineType === 'warn' ||
    packetLoss > 2 ||
    /\b(warning|warn|degraded|threshold|exceeded|throttled|retry|unstable|drift)\b/.test(lower);

  const isSuccessPattern =
    lineType === 'success' ||
    lineType === 'good' ||
    passSummaryMatch ||
    /\b(mounted|connected|synchronized|compiled|restored|completed|active|online|ready)\b/.test(lower);

  const isCosmicPattern =
    /\b(cosmic|singularity|galaxy|nebula|orbital|relativity|horizon|963\s*hz|satcom|quasar|tesseract|hypercube)\b/.test(lower);

  const isBiophilicPattern =
    /\b(biophilic|forest|dna|protein|earth|432\s*hz|harmonic|tranquil|serenity|chlorophyll|ecosystem)\b/.test(lower);

  const isSecurityPattern =
    /\b(cipher|merkle|zk-?proof|netsec|firewall|zero-?trust|sso|encryption|quantum\s*key|cyber)\b/.test(lower);

  const isNetworkPattern =
    /\b(ping|socket|icmp|packet|bandwidth|streamgraph|telemetry|d3|chord|webrtc|websocket)\b/.test(lower);

  // Determine dominant signal class with strict priority: error > warn > voice/speech > cyber/cosmic/bio > telemetry/net > success > fallback
  if (isErrorPattern && !/\b0\s+errors?\b/.test(lower)) {
    signalKind = 'error_trace';
    detectedSentiment = explicit?.sentiment || 'alarm';
    valence = explicit?.valence ?? -0.72;
    arousal = explicit?.arousal ?? 0.9;
    tone = explicit?.tone || 'Alert & Urgent';
    impulse = 'shatter';
    matchedSignals.push(lineType === 'error' ? 'line:error' : 'pattern:error_trace');
  } else if (isWarnPattern) {
    signalKind = 'warning_alert';
    detectedSentiment = explicit?.sentiment || 'energetic';
    valence = explicit?.valence ?? -0.22;
    arousal = explicit?.arousal ?? 0.78;
    tone = explicit?.tone || 'Elevated Caution';
    impulse = 'burst';
    matchedSignals.push(lineType === 'warn' ? 'line:warn' : 'pattern:warning_alert');
  } else if (lineType === 'speech' || lineType === 'ai') {
    signalKind = lineType === 'speech' ? 'voice_transcript' : 'analytical_report';
    if (!explicit?.sentiment) {
      const nResult = neuralityEngine.analyze(clean);
      detectedSentiment = nResult.sentiment;
      valence = nResult.valence;
      arousal = nResult.arousal;
      tone = nResult.speechTone;
      if (options.autoTopologyOnOutput) {
        suggestedTopology = nResult.topology;
      }
    }
    impulse = arousal > 0.72 ? 'burst' : 'harmonic';
    matchedSignals.push(`line:${lineType}`);
  } else if (isCosmicPattern) {
    signalKind = 'cosmic_resonance';
    detectedSentiment = explicit?.sentiment || 'cosmic';
    valence = explicit?.valence ?? 0.56;
    arousal = explicit?.arousal ?? 0.52;
    tone = explicit?.tone || 'Resonant & Ethereal';
    suggestedTopology = explicit?.topology || (lower.includes('singularity') ? 'singularity' : lower.includes('hypercube') ? 'sierpinski_hypercube' : 'galaxy');
    impulse = 'harmonic';
    matchedSignals.push('domain:cosmic_resonance');
  } else if (isSecurityPattern) {
    signalKind = 'cyber_security';
    detectedSentiment = explicit?.sentiment || 'cyberpunk';
    valence = explicit?.valence ?? 0.18;
    arousal = explicit?.arousal ?? 0.72;
    tone = explicit?.tone || 'Cybernetic Matrix';
    suggestedTopology = explicit?.topology || 'cybercity';
    impulse = 'burst';
    matchedSignals.push('domain:cyber_security');
  } else if (isBiophilicPattern) {
    signalKind = 'biophilic_growth';
    detectedSentiment = explicit?.sentiment || (isSuccessPattern ? 'tranquil' : 'nature');
    valence = explicit?.valence ?? 0.74;
    arousal = explicit?.arousal ?? 0.28;
    tone = explicit?.tone || 'Calm & Harmonic';
    suggestedTopology = explicit?.topology || (lower.includes('dna') ? 'dna' : lower.includes('protein') ? 'protein_fold' : 'forest');
    impulse = 'calm';
    matchedSignals.push('domain:biophilic_growth');
  } else if (lineType === 'success' || lineType === 'good' || passSummaryMatch) {
    signalKind = 'success_harmonic';
    detectedSentiment = explicit?.sentiment || 'tranquil';
    valence = explicit?.valence ?? 0.72;
    arousal = explicit?.arousal ?? 0.26;
    tone = explicit?.tone || 'Calm & Harmonic';
    impulse = 'calm';
    matchedSignals.push('pattern:success_harmonic');
  } else if (hasJsonOrTable || isNetworkPattern) {
    signalKind = isNetworkPattern ? 'network_stream' : 'telemetry_json';
    detectedSentiment = explicit?.sentiment || 'analytical';
    valence = explicit?.valence ?? 0.36;
    arousal = explicit?.arousal ?? 0.44;
    tone = explicit?.tone || 'Lucid & Analytical';
    suggestedTopology = explicit?.topology || (lower.includes('vfs') ? 'galaxy_vfs' : 'neural');
    impulse = isNetworkPattern ? 'burst' : 'harmonic';
    matchedSignals.push(isNetworkPattern ? 'domain:network_stream' : 'structure:telemetry_json');
  } else if (isSuccessPattern) {
    signalKind = 'success_harmonic';
    detectedSentiment = explicit?.sentiment || 'tranquil';
    valence = explicit?.valence ?? 0.72;
    arousal = explicit?.arousal ?? 0.26;
    tone = explicit?.tone || 'Calm & Harmonic';
    impulse = 'calm';
    matchedSignals.push('pattern:success_harmonic');
  } else if (!explicit?.sentiment && clean.length >= 16) {
    const nResult = neuralityEngine.analyze(clean);
    signalKind = 'analytical_report';
    detectedSentiment = nResult.sentiment;
    valence = nResult.valence;
    arousal = nResult.arousal;
    tone = nResult.speechTone;
    if (options.autoTopologyOnOutput) {
      suggestedTopology = nResult.topology;
    }
    matchedSignals.push(`neurality:${nResult.domain}`);
  } else {
    matchedSignals.push('default:steady');
  }

  // Honor explicit topology token embedded in command output if autoTopologyOnOutput is active
  if (options.autoTopologyOnOutput && !explicit?.topology) {
    for (const topo of VALID_TOPOLOGIES) {
      if (lower.includes(topo)) {
        suggestedTopology = topo;
        matchedSignals.push(`topology:${topo}`);
        break;
      }
    }
  }

  // Extract explicit hex color pairs from output if present (e.g., color status reports)
  const hexMatches = clean.match(/#[0-9a-f]{6}\b/gi) || [];
  const profile = computeSentimentRenderProfile(detectedSentiment, valence, arousal, tone);

  const primaryHex =
    (explicit?.primaryColor && isSimpleHex(explicit.primaryColor) && explicit.primaryColor) ||
    (hexMatches[0] && isSimpleHex(hexMatches[0]) && hexMatches[0]) ||
    profile.primaryHex;

  const secondaryHex =
    (explicit?.secondaryColor && isSimpleHex(explicit.secondaryColor) && explicit.secondaryColor) ||
    (hexMatches[1] && isSimpleHex(hexMatches[1]) && hexMatches[1]) ||
    profile.secondaryHex;

  if (hexMatches.length > 0) {
    matchedSignals.push(`hex:${hexMatches.slice(0, 2).join(',')}`);
  }

  const finalTopology =
    options.autoTopologyOnOutput || explicit?.topology ? suggestedTopology : currentTopology;
  const topologyChanged = finalTopology !== currentTopology;

  // Physics and Solenoidal flux scaling driven cleanly by signal & arousal
  const fluxBoost =
    signalKind === 'error_trace'
      ? 1.55
      : signalKind === 'warning_alert'
        ? 1.2
        : signalKind === 'success_harmonic' || signalKind === 'biophilic_growth'
          ? 0.42
          : signalKind === 'telemetry_json'
            ? 0.56
            : 0.4 + arousal * 0.95;

  const speed = Number(
    clamp(
      signalKind === 'error_trace'
        ? 1.85
        : signalKind === 'success_harmonic'
          ? 0.62
          : profile.orbitalVelocity,
      0.3,
      2.6
    ).toFixed(3)
  );

  const turbulence = Number(
    clamp(
      signalKind === 'error_trace'
        ? 1.48
        : signalKind === 'success_harmonic'
          ? 0.22
          : profile.motionTurbulence,
      0.12,
      2.2
    ).toFixed(3)
  );

  const gravity = Number(
    clamp(
      signalKind === 'error_trace'
        ? 1.65
        : signalKind === 'cosmic_resonance'
          ? 1.35
          : signalKind === 'success_harmonic'
            ? 0.85
            : 1.0,
      0.2,
      3.0
    ).toFixed(3)
  );

  const bloomIntensity = Number(
    clamp(
      signalKind === 'error_trace'
        ? 1.75
        : signalKind === 'cosmic_resonance'
          ? 1.5
          : signalKind === 'success_harmonic'
            ? 1.15
            : 1.25,
      0.8,
      2.2
    ).toFixed(3)
  );

  const solenoidalFlux = Number(clamp(fluxBoost, 0.25, 2.2).toFixed(3));

  const summary = `${signalKind.replace(/_/g, ' ')} -> ${detectedSentiment} (${primaryHex}) · speed=${speed} · flux=${solenoidalFlux}`;

  return {
    id: `ovb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    signalKind,
    sentiment: detectedSentiment,
    primaryHex,
    secondaryHex,
    ambientHex: profile.ambientHex,
    topology: finalTopology,
    topologyChanged,
    geometryScale: profile.geometryScale,
    speed,
    gravity,
    turbulence,
    solenoidalFlux,
    bloomIntensity,
    impulse,
    accentColor: primaryHex,
    valence: Number(clamp(valence, -1, 1).toFixed(3)),
    arousal: Number(clamp(arousal, 0, 1).toFixed(3)),
    tone,
    matchedSignals,
    summary,
    timestamp: Date.now(),
  };
}

class TerminalOutputVisualBridge implements ITerminalOutputVisualBridge {
  private enabled = true;
  private autoTopologyOnOutput = false;
  private totalParsed = 0;
  private totalTriggered = 0;
  private lastEvent: VisualStateChangeEvent | null = null;
  private history: VisualOutputTriggerRecord[] = [];
  private listeners: Set<(state: TerminalOutputBridgeState) => void> = new Set();
  private lastTriggeredAt = 0;
  private isProcessing = false;

  public processCommandOutput(
    outputText: string,
    lineType: TerminalLine['type'],
    envState?: Partial<EnvironmentState>,
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    options: ProcessOutputOptions = {}
  ): VisualStateChangeEvent | null {
    const trimmed = (outputText || '').trim();
    if (!trimmed) return null;
    if (this.isProcessing) return null;
    if (IGNORED_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
      return null;
    }

    this.isProcessing = true;
    try {
      this.totalParsed += 1;

      const event = parseTerminalOutputForVisualState(trimmed, {
        lineType,
        sourceCommand: options.sourceCommand,
        sentimentData: options.sentimentData,
        currentEnv: envState,
        autoTopologyOnOutput: options.autoTopologyOnOutput ?? this.autoTopologyOnOutput,
      });

      const autoAllowed = envState?.neuralityAuto !== false;
      const isUrgent = lineType === 'error' || lineType === 'warn' || event.signalKind === 'error_trace';
      const now = Date.now();
      const withinCooldown = now - this.lastTriggeredAt < DEFAULT_COOLDOWN_MS;
      const shouldApply =
        this.enabled &&
        (options.force === true || (autoAllowed && (!withinCooldown || isUrgent)));

      if (shouldApply) {
        this.lastTriggeredAt = now;
        this.totalTriggered += 1;
        this.lastEvent = event;

        if (setEnvState) {
          setEnvState((prev) => {
            if (prev.neuralityAuto === false && !options.force) return prev;
            return {
              ...prev,
              sentiment: event.sentiment,
              primaryColor: event.primaryHex,
              secondaryColor: event.secondaryHex,
              topology: event.topologyChanged ? event.topology : prev.topology,
              speed: event.speed,
              gravity: event.gravity,
              turbulence: event.turbulence,
              bloomIntensity: event.bloomIntensity,
              activeSpeechTone: event.tone,
            };
          });
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('gaia:terminal-output-visual-trigger', { detail: event }));
        }
      }

      const record: VisualOutputTriggerRecord = {
        id: event.id,
        sourceCommand: options.sourceCommand,
        lineType,
        excerpt: trimmed.replace(/\s+/g, ' ').slice(0, 110),
        signalKind: event.signalKind,
        event,
        applied: shouldApply,
        timestamp: now,
      };

      this.history = [record, ...this.history].slice(0, MAX_HISTORY);
      this.notify();

      return event;
    } finally {
      this.isProcessing = false;
    }
  }

  public getState(): TerminalOutputBridgeState {
    return {
      enabled: this.enabled,
      autoTopologyOnOutput: this.autoTopologyOnOutput,
      totalParsed: this.totalParsed,
      totalTriggered: this.totalTriggered,
      lastEvent: this.lastEvent ? { ...this.lastEvent } : null,
      history: this.history.slice(),
    };
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.notify();
  }

  public setAutoTopologyOnOutput(enabled: boolean): void {
    this.autoTopologyOnOutput = enabled;
    this.notify();
  }

  public subscribe(listener: (state: TerminalOutputBridgeState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public clearHistory(): void {
    this.history = [];
    this.lastEvent = null;
    this.notify();
  }

  private notify(): void {
    const snap = this.getState();
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch (err) {
        console.error('TerminalOutputVisualBridge listener error:', err);
      }
    });
  }
}

export const terminalOutputVisualBridge = new TerminalOutputVisualBridge();
