/**
 * Dynamic Polymorphic Neurality Engine (NeuralSelfie MoE + RoPE + LoRA Core)
 *
 * Analyzes user conversation sentiment & context via a real Pre-RMSNorm Transformer Block
 * with Causal RoPE Multi-Head Attention, Load-Balanced Top-K Sparse Mixture of Experts
 * (DynamicBrainRouter + SwiGLUExpert), Personal LoRA Glasses, and Subconscious Activation Steering.
 *
 * Dynamically alters the 100% background visual renderer (topologies, shaders, color palettes,
 * gravity, turbulence, particle physics, holographic banners) and delivers synchronized AI voice
 * responses projected directly inside the dynamic background visual environment.
 */

import React from 'react';
import { TopologyType, SentimentType, EnvironmentState } from '../types';
import { audioVoiceService } from './audioVoiceService';
import { visualOutputBus } from './visualOutputBus';
import { voiceVisualSyncService } from './voiceVisualSyncService';
import {
  NeuralSelfie,
  LoRAAdapter,
  encodeTextToTensor,
  countParameters,
  cosineSimilarity,
  clamp,
} from './neuralSelfieCore';

export type NeuralDomain =
  | 'nature'
  | 'technology'
  | 'cosmic'
  | 'quantum'
  | 'neural'
  | 'biology'
  | 'robotics'
  | 'security'
  | 'creative'
  | 'analytical'
  | 'inspection';

export interface TextStyleConfig {
  fontFamily: string;
  primaryColor: string;
  accentColor: string;
  glowColor: string;
  borderStyle: 'organic' | 'cyber' | 'stellar' | 'hazard' | 'crystalline';
  tag: string;
}

export interface NeuralSelfieTelemetry {
  dModel: number;
  nHeads: number;
  numExperts: number;
  expertsPerToken: number;
  totalParameters: number;
  forwardPasses: number;
  activeExperts: number[];
  activeExpertLabels: string[];
  expertProbs: number[];
  expertUsageCounts: number[];
  switchAuxLoss: number;
  attentionEnergy: number;
  loraDeltaNorm: number;
  loraAdaptationSteps: number;
  subconsciousMagnitude: number;
  wisdomAnchorCount: number;
  forwardLatencyMs: number;
}

export interface VisualStreamEvent {
  id: string;
  kind: 'message' | 'alteration' | 'voice' | 'vfs' | 'lora' | 'wisdom';
  title: string;
  detail: string;
  sentiment: SentimentType;
  topology?: TopologyType;
  accentColor: string;
  timestamp: number;
}

export interface ConversationContextTurn {
  role: 'user' | 'model' | 'system';
  text: string;
  timestamp?: number;
}

export interface ParticleDynamicsProfile {
  speedMod: number;
  dispersion: number;
  turbulence: number;
  swirlVelocity: number;
  bloomBoost: number;
  particleScale: number;
}

export interface AmbientGeometryProfile {
  topology: TopologyType;
  scaleMod: number;
  breathingRate: number;
  rotationVelocity: number;
}

export type EmotionalTrajectory = 'rising' | 'calming' | 'focused' | 'volatile' | 'steady';

export interface ContextMomentumSnapshot {
  contextDepth: number;
  rollingValence: number;
  rollingArousal: number;
  trajectory: EmotionalTrajectory;
  liveInputEnabled: boolean;
  recentTurns: ConversationContextTurn[];
}

export interface NeuralityState {
  domain: NeuralDomain;
  topology: TopologyType;
  sentiment: SentimentType;
  primaryColor: string;
  secondaryColor: string;
  speed: number;
  gravity: number;
  turbulence: number;
  voiceProfile: string;
  voicePitch: number;
  voiceRate: number;
  floatingGlyph: string;
  speechTone: string;
  deliveryTone: string;
  synthesisReply: string;
  matchedKeywords: string[];
  textStyle: TextStyleConfig;
  confidence: number;
  valence: number; // -1.0 (alarm/negative) to +1.0 (positive/harmonious)
  arousal: number; // 0.0 (calm) to 1.0 (intense)
  particleDynamics: ParticleDynamicsProfile;
  ambientGeometry: AmbientGeometryProfile;
  contextWindowDepth: number;
  emotionalTrajectory: EmotionalTrajectory;
  neuralTelemetry: NeuralSelfieTelemetry;
}

export const MOE_EXPERT_SPECIALIZATIONS: { id: number; label: string; domain: NeuralDomain; color: string }[] = [
  { id: 0, label: 'BIOPHILIC', domain: 'nature', color: '#10b981' },
  { id: 1, label: 'CYBERNETIC', domain: 'technology', color: '#00f2ff' },
  { id: 2, label: 'COSMIC', domain: 'cosmic', color: '#a855f7' },
  { id: 3, label: 'QUANTUM', domain: 'quantum', color: '#38bdf8' },
  { id: 4, label: 'GENOMIC', domain: 'biology', color: '#34d399' },
  { id: 5, label: 'KINEMATIC', domain: 'robotics', color: '#60a5fa' },
  { id: 6, label: 'SENTINEL', domain: 'security', color: '#ef4444' },
  { id: 7, label: 'CREATIVE', domain: 'creative', color: '#c084fc' },
];

type NeuralityListener = (state: NeuralityState) => void;

const D_MODEL = 16;
const N_HEADS = 4;
const NUM_EXPERTS = 8;
const EXPERTS_PER_TOKEN = 2;

class NeuralityEngine {
  private autoAdaptEnabled = true;
  private liveInputEnabled = true;
  private readonly neuralSelfie: NeuralSelfie;
  private readonly loraAdapter: LoRAAdapter;
  private readonly totalParameters: number;
  private readonly domainPrototypes: Record<NeuralDomain, number[]>;
  private recentEvents: VisualStreamEvent[] = [];
  private conversationBuffer: ConversationContextTurn[] = [];
  private listeners: Set<NeuralityListener> = new Set();
  private currentState: NeuralityState;

  constructor() {
    this.neuralSelfie = new NeuralSelfie(D_MODEL, N_HEADS, NUM_EXPERTS, EXPERTS_PER_TOKEN);
    this.loraAdapter = new LoRAAdapter(D_MODEL, 4, 8.0);
    this.totalParameters =
      countParameters(this.neuralSelfie.parameters()) + countParameters(this.loraAdapter.parameters());

    // Build deterministic semantic prototype vectors for cosine-similarity alignment
    this.domainPrototypes = {
      nature: encodeTextToTensor('nature forest tree river sunlight organic earth calm', D_MODEL, 8)[0][0],
      technology: encodeTextToTensor('technology code terminal cyber computer server network', D_MODEL, 8)[0][0],
      cosmic: encodeTextToTensor('cosmic galaxy universe stars gravity blackhole orbit', D_MODEL, 8)[0][0],
      quantum: encodeTextToTensor('quantum math physics tesseract manifold wave equation', D_MODEL, 8)[0][0],
      neural: encodeTextToTensor('neural synapse attention transformer expert mind', D_MODEL, 8)[0][0],
      biology: encodeTextToTensor('biology dna protein helix cell gene evolution', D_MODEL, 8)[0][0],
      robotics: encodeTextToTensor('robotics actuator servo drone sensor kinematics', D_MODEL, 8)[0][0],
      security: encodeTextToTensor('security alarm threat firewall breach critical error', D_MODEL, 8)[0][0],
      creative: encodeTextToTensor('creative art music poetry dream beauty imagination', D_MODEL, 8)[0][0],
      analytical: encodeTextToTensor('analytical logic precision matrix structure system', D_MODEL, 8)[0][0],
      inspection: encodeTextToTensor('inspection diagnostics telemetry audit status health', D_MODEL, 8)[0][0],
    };

    // Run an initial warmup forward pass so telemetry starts live and non-zero
    const initForward = this.neuralSelfie.forward(
      encodeTextToTensor('hyperterminal polymorphic neurality core online', D_MODEL, 6),
      this.loraAdapter,
      false
    );

    this.currentState = {
      domain: 'analytical',
      topology: 'sierpinski_hypercube',
      sentiment: 'analytical',
      primaryColor: '#00f2ff',
      secondaryColor: '#a855f7',
      speed: 1.0,
      gravity: 1.2,
      turbulence: 0.5,
      voiceProfile: 'gemini_female',
      voicePitch: 1.12,
      voiceRate: 1.02,
      floatingGlyph: '⨋',
      speechTone: 'Precise & Analytical',
      deliveryTone: 'Precise & Analytical',
      synthesisReply: 'Polymorphic NeuralSelfie core online with RoPE attention and sparse MoE routing.',
      matchedKeywords: ['analytical', 'neural'],
      textStyle: {
        fontFamily: '"JetBrains Mono", monospace',
        primaryColor: '#00f2ff',
        accentColor: '#a855f7',
        glowColor: 'rgba(0, 242, 255, 0.45)',
        borderStyle: 'crystalline',
        tag: 'NEURALSELFIE ANALYTICAL',
      },
      confidence: 0.94,
      valence: 0.4,
      arousal: 0.45,
      particleDynamics: {
        speedMod: 1.0,
        dispersion: 0.45,
        turbulence: 0.5,
        swirlVelocity: 0.95,
        bloomBoost: 1.0,
        particleScale: 1.0,
      },
      ambientGeometry: {
        topology: 'sierpinski_hypercube',
        scaleMod: 1.0,
        breathingRate: 0.85,
        rotationVelocity: 1.0,
      },
      contextWindowDepth: 0,
      emotionalTrajectory: 'steady',
      neuralTelemetry: this.buildTelemetry(initForward),
    };
  }

  private buildTelemetry(fwd: ReturnType<NeuralSelfie['forward']>): NeuralSelfieTelemetry {
    return {
      dModel: D_MODEL,
      nHeads: N_HEADS,
      numExperts: NUM_EXPERTS,
      expertsPerToken: EXPERTS_PER_TOKEN,
      totalParameters: this.totalParameters,
      forwardPasses: this.neuralSelfie.forwardPasses,
      activeExperts: fwd.activeExperts,
      activeExpertLabels: fwd.activeExperts.map((idx) => MOE_EXPERT_SPECIALIZATIONS[idx]?.label || `E${idx}`),
      expertProbs: fwd.expertProbs,
      expertUsageCounts: fwd.expertUsageCounts,
      switchAuxLoss: fwd.auxLoss,
      attentionEnergy: fwd.attentionEnergy,
      loraDeltaNorm: fwd.loraDeltaNorm,
      loraAdaptationSteps: this.loraAdapter.adaptationSteps,
      subconsciousMagnitude: fwd.subconsciousMagnitude,
      wisdomAnchorCount: this.neuralSelfie.wisdomAnchors.length,
      forwardLatencyMs: fwd.forwardLatencyMs,
    };
  }

  public isAutoEnabled(): boolean {
    return this.autoAdaptEnabled;
  }

  public setAutoEnabled(enabled: boolean): void {
    this.autoAdaptEnabled = enabled;
  }

  public isLiveInputEnabled(): boolean {
    return this.liveInputEnabled;
  }

  public setLiveInputEnabled(enabled: boolean): void {
    this.liveInputEnabled = enabled;
  }

  public recordContextTurn(text: string, role: 'user' | 'model' | 'system' = 'user'): void {
    const clean = text.trim();
    if (!clean) return;
    const prev = this.conversationBuffer[this.conversationBuffer.length - 1];
    if (prev && prev.text === clean && prev.role === role) return;
    this.conversationBuffer = [
      ...this.conversationBuffer.slice(-11),
      { role, text: clean.slice(0, 480), timestamp: Date.now() },
    ];
  }

  public setConversationContext(turns: ConversationContextTurn[]): void {
    this.conversationBuffer = turns
      .filter((t) => t && typeof t.text === 'string' && t.text.trim().length > 0)
      .slice(-12)
      .map((t) => ({ role: t.role, text: t.text.trim().slice(0, 480), timestamp: t.timestamp || Date.now() }));
  }

  public clearContext(): void {
    this.conversationBuffer = [];
  }

  public getContextSnapshot(): ContextMomentumSnapshot {
    return {
      contextDepth: this.conversationBuffer.length,
      rollingValence: this.currentState.valence,
      rollingArousal: this.currentState.arousal,
      trajectory: this.currentState.emotionalTrajectory,
      liveInputEnabled: this.liveInputEnabled,
      recentTurns: this.conversationBuffer.slice(-6),
    };
  }

  public getCurrentState(): NeuralityState {
    return this.currentState;
  }

  public getNeuralSelfieTelemetry(): NeuralSelfieTelemetry {
    return this.currentState.neuralTelemetry;
  }

  public getRecentVisualEvents(): VisualStreamEvent[] {
    return this.recentEvents.slice();
  }

  public pushVisualEvent(event: Omit<VisualStreamEvent, 'id' | 'timestamp'>): VisualStreamEvent {
    const full: VisualStreamEvent = {
      ...event,
      id: `vse-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    this.recentEvents = [full, ...this.recentEvents].slice(0, 12);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:visual-stream-event', { detail: full }));
    }
    return full;
  }

  public setDomain(domain: NeuralDomain): NeuralityState {
    const fwd = this.neuralSelfie.forward(encodeTextToTensor(domain, D_MODEL, 4), this.loraAdapter, false);
    const newState = this.createStateForDomain(domain, 4, this.buildTelemetry(fwd));
    this.currentState = newState;
    this.pushVisualEvent({
      kind: 'alteration',
      title: `DOMAIN SHIFT → ${domain.toUpperCase()}`,
      detail: `${newState.topology} · ${newState.sentiment} · ${newState.speechTone}`,
      sentiment: newState.sentiment,
      topology: newState.topology,
      accentColor: newState.primaryColor,
    });
    this.notify();
    return newState;
  }

  public subscribe(listener: NeuralityListener): () => void {
    this.listeners.add(listener);
    listener(this.currentState);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((listener) => {
      try {
        listener(this.currentState);
      } catch (e) {
        console.error('Error in neurality listener:', e);
      }
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:neurality-alteration', { detail: this.currentState }));
    }
  }

  /**
   * Adapts Personal LoRA Glasses weights online toward the context of the given prompt
   */
  public adaptLoRA(text: string, lr = 0.08): NeuralSelfieTelemetry {
    const tensor = encodeTextToTensor(text, D_MODEL, 8);
    const fwdBefore = this.neuralSelfie.forward(tensor, this.loraAdapter, true);
    const target = fwdBefore.pooledEmbedding.map((v, i) => Math.tanh(v * 1.4 + Math.sin(i + text.length) * 0.25));
    this.loraAdapter.updateWeights(target, tensor[0][0], lr);
    const fwdAfter = this.neuralSelfie.forward(tensor, this.loraAdapter, false);
    const telemetry = this.buildTelemetry(fwdAfter);
    this.currentState = { ...this.currentState, neuralTelemetry: telemetry };
    this.pushVisualEvent({
      kind: 'lora',
      title: `LORA GLASSES ADAPTED (#${telemetry.loraAdaptationSteps})`,
      detail: `Δ‖LoRA‖=${telemetry.loraDeltaNorm.toFixed(4)} · "${text.slice(0, 44)}"`,
      sentiment: this.currentState.sentiment,
      accentColor: '#c084fc',
    });
    this.notify();
    return telemetry;
  }

  /**
   * Distills conversational insight into persistent Era Wisdom Anchors via NeuralSelfie.deepIntegrate()
   */
  public deepIntegrateWisdom(text: string): NeuralSelfieTelemetry {
    const tensor = encodeTextToTensor(text, D_MODEL, 8);
    const fwd = this.neuralSelfie.forward(tensor, this.loraAdapter, false);
    const pureWisdom = fwd.pooledEmbedding.map((v) => clamp(v * 0.45, -0.5, 0.5));
    this.neuralSelfie.deepIntegrate(pureWisdom);
    const postFwd = this.neuralSelfie.forward(tensor, this.loraAdapter, false);
    const telemetry = this.buildTelemetry(postFwd);
    this.currentState = { ...this.currentState, neuralTelemetry: telemetry };
    this.pushVisualEvent({
      kind: 'wisdom',
      title: `ERA WISDOM ANCHORED (#${telemetry.wisdomAnchorCount})`,
      detail: `‖Subconscious‖=${telemetry.subconsciousMagnitude.toFixed(4)} · "${text.slice(0, 42)}"`,
      sentiment: this.currentState.sentiment,
      accentColor: '#f59e0b',
    });
    this.notify();
    return telemetry;
  }

  private computeParticleAndGeometryDynamics(
    state: Pick<NeuralityState, 'sentiment' | 'topology' | 'speed' | 'turbulence' | 'valence' | 'arousal'>
  ): { particleDynamics: ParticleDynamicsProfile; ambientGeometry: AmbientGeometryProfile } {
    const arousal = clamp(state.arousal, 0.05, 1.0);
    const valence = clamp(state.valence, -1.0, 1.0);
    const baseSpeed = clamp(state.speed * (0.75 + arousal * 0.65), 0.4, 2.8);
    const dispersion = clamp(0.28 + state.turbulence * 0.45 + (valence < 0 ? Math.abs(valence) * 0.35 : 0), 0.15, 1.85);
    const swirlVelocity = clamp(0.42 + arousal * 1.15 + (state.sentiment === 'cosmic' ? 0.25 : 0), 0.3, 2.4);
    const bloomBoost = clamp(0.88 + arousal * 0.42 + Math.max(0, valence) * 0.18, 0.75, 1.65);
    const particleScale = clamp(0.85 + arousal * 0.45 + Math.abs(valence) * 0.15, 0.75, 1.75);

    const scaleMod = clamp(0.92 + Math.max(0, valence) * 0.14 - Math.min(0, valence) * 0.08 + arousal * 0.1, 0.82, 1.28);
    const breathingRate = clamp(0.45 + arousal * 1.25, 0.35, 2.2);
    const rotationVelocity = clamp(0.5 + baseSpeed * 0.65, 0.35, 2.4);

    return {
      particleDynamics: {
        speedMod: parseFloat(baseSpeed.toFixed(3)),
        dispersion: parseFloat(dispersion.toFixed(3)),
        turbulence: parseFloat(state.turbulence.toFixed(3)),
        swirlVelocity: parseFloat(swirlVelocity.toFixed(3)),
        bloomBoost: parseFloat(bloomBoost.toFixed(3)),
        particleScale: parseFloat(particleScale.toFixed(3)),
      },
      ambientGeometry: {
        topology: state.topology,
        scaleMod: parseFloat(scaleMod.toFixed(3)),
        breathingRate: parseFloat(breathingRate.toFixed(3)),
        rotationVelocity: parseFloat(rotationVelocity.toFixed(3)),
      },
    };
  }

  private deriveTrajectory(prevValence: number, prevArousal: number, nextValence: number, nextArousal: number): EmotionalTrajectory {
    const dv = nextValence - prevValence;
    const da = nextArousal - prevArousal;
    if (nextArousal > 0.72 && nextValence < -0.2) return 'volatile';
    if (da > 0.08 || (dv > 0.1 && nextArousal >= 0.45)) return 'rising';
    if (da < -0.07 || (dv > 0.08 && nextArousal < 0.4)) return 'calming';
    if (Math.abs(dv) < 0.06 && Math.abs(da) < 0.06 && nextArousal <= 0.55) return 'focused';
    return 'steady';
  }

  private scoreTextDomains(rawText: string, weight = 1.0): {
    scores: Record<string, number>;
    posCues: number;
    negCues: number;
    exclamations: number;
    questions: number;
  } {
    const text = rawText.toLowerCase();
    const countMatches = (regex: RegExp) => {
      const m = text.match(regex);
      return m ? m.length : 0;
    };

    const scores: Record<string, number> = {
      nature: countMatches(/\b(nature|forest|tree|trees|plant|plants|garden|leaf|leaves|wood|woods|woodland|rainforest|jungle|earth|wildlife|animal|animals|flower|flowers|blossom|flora|fauna|biome|green|greenery|organic|river|lake|mountain|soil|meadow|environment|ecology|biophilic|ocean|sea|coral|breeze|seed|sunlight|sunrise|rain)\b/g) * 3.5 * weight,
      technology: countMatches(/\b(tech|technology|cyber|cyberpunk|cybercity|city|cityscape|skyscrapers?|futuristic|matrix|computer|computers|processor|cpu|gpu|code|coding|software|hardware|server|datacenter|network|packets?|protocol|terminal|linux|compiler|program|programming|ai|artificial|silicon|algorithm|hacker|virtual|digital|web|node|data|script|file|filesystem|directory|build|deploy|api)\b/g) * 3.2 * weight,
      cosmic: countMatches(/\b(space|cosmos|cosmic|galaxy|galaxies|stars?|stellar|nebula|astronomy|astrophysics|planet|planets|orbit|orbital|black\s*hole|singularity|universe|interstellar|supernova|quasar|meteor|comet|gravity|spacetime|awe|infinite|eternal|celestial|horizon)\b/g) * 3.4 * weight,
      quantum: countMatches(/\b(quantum|qubit|hadamard|superposition|entanglement|alphaqubit|physics|particle|wave|formula|equation|theorem|calculus|riemann|zeta|dimension|4d|tesseract|math|mathematics|eigen|schrodinger|manifold|entropy|resonance|hypercube|sierpinski)\b/g) * 3.4 * weight,
      biology: countMatches(/\b(dna|rna|gene|genes|genetic|genetics|protein|protein_fold|alphafold|enzyme|cellular|cells?|organism|mutation|evolution|helix|biochemistry|ribosome|bacteria|virus|genome|living|blooming)\b/g) * 3.2 * weight,
      robotics: countMatches(/\b(robot|robotics|robotic|arm|actuator|sensor|servo|mechatronics|servos|automata|automation|factory|assembly|motor|drone|payload|kinematics)\b/g) * 3.2 * weight,
      security: countMatches(/\b(security|firewall|exploit|cve|penetration|pentest|breach|vulnerability|malware|alert|intruder|intrusion|threat|attack|defense|kali|snort|suricata|guard|auth|token|lockdown)\b/g) * 3.2 * weight,
      creative: countMatches(/\b(creative|art|artist|painting|draw|music|harmony|melody|poetic|poetry|aesthetic|dream|dreams|beauty|vision|concept|imagination|vibrant|philosophy|story|wonder|feel|feeling|joy|joyful|love|inspired?|exciting|excited|happy|delight|magic|expressive)\b/g) * 3.0 * weight,
      alarm: countMatches(/\b(alarm|danger|warning|critical|emergency|shatter|panic|fatal|destroy|error|damage|crash|overheat|meltdown|urgent|broken|frustrat(ed|ing)|angry|furious|terrified|crisis|failing|broken|blocked|stuck|help!)\b/g) * 4.2 * weight,
      tranquil: countMatches(/\b(calm|peace|peaceful|relax|relaxation|relieved|zen|meditate|meditation|serene|tranquil|tranquility|breath|breathing|sleep|gentle|soft|quiet|solfeggio|still|stillness|warm|soothing|chill|steady|gratitude|grateful|thankful)\b/g) * 3.4 * weight,
      inspection: countMatches(/\b(inspect|inspection|diagnostics|telemetry|audit|sensors?|hardware|health|status|monitor|latency|curious|curiosity|explore|investigate)\b/g) * 3.3 * weight,
    };

    const posCues = countMatches(/\b(love|great|wonderful|beautiful|peace|peaceful|serene|sanctuary|nature|forest|lush|tranquil|calm|happy|excited|amazing|brilliant|thank|thanks|thankful|grateful|good|inspire|creative|harmony|radiant|joy|joyful|hope|hopeful|warm|gentle|delight|glad|relief|relieved|clarity)\b/g) * weight;
    const negCues = countMatches(/\b(error|fail|failed|failing|crash|danger|threat|broken|panic|critical|fear|afraid|anxious|anxiety|worried|angry|stressed|stress|frustrated|sad|grief|lonely|warn|alarm|loss|breach|emergency|meltdown|stuck|overwhelmed)\b/g) * weight;
    const exclamations = (rawText.match(/!/g) || []).length * weight;
    const questions = (rawText.match(/\?/g) || []).length * weight;

    return { scores, posCues, negCues, exclamations, questions };
  }

  private isPureShellNavigationInput(raw: string): boolean {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return true;
    const firstWord = trimmed.split(/\s+/)[0] || '';
    const shellCmds = new Set([
      'ls', 'll', 'la', 'dir', 'cd', 'pwd', 'cat', 'view', 'clear', 'cls',
      'mkdir', 'touch', 'rm', 'cp', 'mv', 'tree', 'stat', 'which', 'date', 'whoami',
    ]);
    if (!shellCmds.has(firstWord)) return false;
    // Only treat as pure navigation if it has short length or lacks explicit emotional words
    const { posCues, negCues, exclamations } = this.scoreTextDomains(trimmed, 1);
    return posCues === 0 && negCues === 0 && exclamations === 0 && trimmed.length < 38;
  }

  /**
   * Full Polymorphic Neurality Sentiment & Context Analyzer
   * Executes a real NeuralSelfie (RoPE Attention + Top-K Sparse MoE + LoRA) forward pass
   * and fuses neural routing activations with lexical & decaying conversation context analysis.
   */
  public analyze(
    input: string,
    options?: {
      conversationContext?: ConversationContextTurn[];
      isLiveDraft?: boolean;
      preserveTopology?: boolean;
    }
  ): NeuralityState {
    const isLiveDraft = Boolean(options?.isLiveDraft);
    const trimmedInput = input.trim();
    const text = trimmedInput.toLowerCase();

    const activeContext = (options?.conversationContext && options.conversationContext.length > 0
      ? options.conversationContext
      : this.conversationBuffer
    ).slice(-8);

    // Combine immediate text with trailing conversation context for NeuralSelfie tensor encoding
    const contextTail = activeContext
      .slice(-2)
      .map((t) => t.text)
      .join(' ');
    const neuralInput = contextTail ? `${trimmedInput} ${contextTail}` : trimmedInput || 'idle';

    const tensor = encodeTextToTensor(neuralInput, D_MODEL, 10);
    const fwd = this.neuralSelfie.forward(tensor, this.loraAdapter, !isLiveDraft);
    const telemetry = this.buildTelemetry(fwd);

    // 1. Primary lexical + affective score for active turn (weight = 1.0)
    const primaryLex = this.scoreTextDomains(trimmedInput, 1.0);
    const combinedScores: Record<string, number> = { ...primaryLex.scores };
    let totalPosCues = primaryLex.posCues;
    let totalNegCues = primaryLex.negCues;
    let totalExclamations = primaryLex.exclamations;

    // 2. Exponentially decayed conversation context weighting
    for (let i = activeContext.length - 1; i >= 0; i--) {
      const age = activeContext.length - 1 - i;
      const decayWeight = Math.pow(0.55, age + 1);
      const turnLex = this.scoreTextDomains(activeContext[i].text, decayWeight);
      for (const [domain, val] of Object.entries(turnLex.scores)) {
        combinedScores[domain] = (combinedScores[domain] || 0) + val;
      }
      totalPosCues += turnLex.posCues;
      totalNegCues += turnLex.negCues;
      totalExclamations += turnLex.exclamations * 0.5;
    }

    // 3. Blend MoE expert routing probabilities & cosine similarity with domain prototypes
    for (let eIdx = 0; eIdx < MOE_EXPERT_SPECIALIZATIONS.length; eIdx++) {
      const spec = MOE_EXPERT_SPECIALIZATIONS[eIdx];
      const moeBoost = (fwd.expertProbs[eIdx] || 0) * 1.45;
      const proto = this.domainPrototypes[spec.domain];
      const simBoost = proto ? Math.max(0, cosineSimilarity(fwd.pooledEmbedding, proto)) * 0.85 : 0;
      combinedScores[spec.domain] = (combinedScores[spec.domain] || 0) + moeBoost + simBoost;
    }

    // Check explicit emotional override cues when no stronger domain keyword dominated
    const rawValence = clamp(
      (totalPosCues - totalNegCues) * 0.28 + Math.tanh(fwd.pooledEmbedding[0] || 0) * 0.22,
      -1.0,
      1.0
    );
    const uppercaseRatio =
      trimmedInput.length >= 6
        ? (trimmedInput.match(/[A-Z]/g) || []).length / Math.max(1, trimmedInput.replace(/[^a-zA-Z]/g, '').length)
        : 0;
    const rawArousal = clamp(
      0.32 +
        fwd.attentionEnergy * 0.85 +
        totalExclamations * 0.14 +
        totalNegCues * 0.12 +
        (uppercaseRatio > 0.6 ? 0.18 : 0),
      0.1,
      1.0
    );

    // Pick highest scoring domain
    let topDomain = 'analytical';
    let maxScore = -Infinity;
    for (const [domain, score] of Object.entries(combinedScores)) {
      if (score > maxScore) {
        maxScore = score;
        topDomain = domain;
      }
    }

    const wantsVfsVisual = /\b(filesystem|file\s*system|directory\s*tree|galaxy_vfs|vfs\s*galaxy)\b/i.test(text);
    const prevState = this.currentState;
    const state = this.createStateForDomain(topDomain, maxScore, telemetry);

    if (wantsVfsVisual) {
      state.topology = 'galaxy_vfs';
    } else if (options?.preserveTopology && prevState) {
      state.topology = prevState.topology;
    }

    // Apply EMA hysteresis during live drafting to prevent rapid flicker across keystrokes
    const smoothFactor = isLiveDraft ? 0.45 : 0.72;
    const targetValence = clamp(state.valence * 0.45 + rawValence * 0.55, -1.0, 1.0);
    const finalValence = prevState
      ? clamp(prevState.valence * (1 - smoothFactor) + targetValence * smoothFactor, -1.0, 1.0)
      : targetValence;
    const finalArousal = prevState
      ? clamp(prevState.arousal * (1 - smoothFactor) + rawArousal * smoothFactor, 0.1, 1.0)
      : rawArousal;

    state.speed = parseFloat(clamp(state.speed * (0.85 + finalArousal * 0.45), 0.45, 2.6).toFixed(2));
    state.turbulence = parseFloat(clamp(state.turbulence * (0.8 + fwd.attentionEnergy * 0.65), 0.15, 2.2).toFixed(2));
    state.valence = parseFloat(finalValence.toFixed(3));
    state.arousal = parseFloat(finalArousal.toFixed(3));
    state.contextWindowDepth = activeContext.length;
    state.emotionalTrajectory = prevState
      ? this.deriveTrajectory(prevState.valence, prevState.arousal, state.valence, state.arousal)
      : 'steady';

    const { particleDynamics, ambientGeometry } = this.computeParticleAndGeometryDynamics(state);
    state.particleDynamics = particleDynamics;
    state.ambientGeometry = ambientGeometry;

    const matched = state.matchedKeywords.filter((k) => text.includes(k));
    if (matched.length > 0) {
      state.matchedKeywords = matched;
    }

    // Gently adapt LoRA glasses on rich conversational submissions (skip during rapid typing drafts)
    if (!isLiveDraft && trimmedInput.length > 18) {
      const target = fwd.pooledEmbedding.map((v) => Math.tanh(v * 1.15));
      this.loraAdapter.updateWeights(target, tensor[0][0], 0.025);
      state.neuralTelemetry.loraAdaptationSteps = this.loraAdapter.adaptationSteps;
    }

    if (!isLiveDraft && trimmedInput.length > 0) {
      this.recordContextTurn(trimmedInput, 'user');
      state.contextWindowDepth = Math.max(activeContext.length, this.conversationBuffer.length);
    }

    this.currentState = state;
    if (!isLiveDraft) {
      this.pushVisualEvent({
        kind: 'alteration',
        title: `NEURALITY [${state.sentiment.toUpperCase()} · ${state.topology.toUpperCase()}]`,
        detail: `Experts [${telemetry.activeExpertLabels.slice(0, 2).join('+')}] · AuxLoss ${telemetry.switchAuxLoss.toFixed(3)} · "${input.slice(0, 44)}"`,
        sentiment: state.sentiment,
        topology: state.topology,
        accentColor: state.primaryColor,
      });
    }
    return state;
  }

  /**
   * Real-time local keystroke & conversation-context sentiment stream analyzer.
   * Executes in <1ms without network/LLM calls so typing fluidly modulates palette,
   * particle dynamics, and ambient geometry in the 100% WebGPU renderer.
   */
  public analyzeLiveInput(
    draftText: string,
    conversationContext?: ConversationContextTurn[],
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    options?: { forceTopologyShift?: boolean }
  ): NeuralityState {
    if (!this.liveInputEnabled && !options?.forceTopologyShift) {
      return this.currentState;
    }

    const trimmed = draftText.trim();
    if (!trimmed) {
      return this.currentState;
    }

    // Pure short Unix file navigation commands keep current ambient scene stable
    // while giving a subtle focused particle modulation
    if (this.isPureShellNavigationInput(trimmed)) {
      const nextArousal = parseFloat(clamp(this.currentState.arousal * 0.85 + 0.36 * 0.15, 0.15, 0.85).toFixed(3));
      const patched: NeuralityState = {
        ...this.currentState,
        arousal: nextArousal,
        emotionalTrajectory: 'focused',
      };
      const dyn = this.computeParticleAndGeometryDynamics(patched);
      patched.particleDynamics = dyn.particleDynamics;
      patched.ambientGeometry = dyn.ambientGeometry;
      this.currentState = patched;
      this.notify();
      return patched;
    }

    // Check explicit live visual command previews while typing (e.g. "render forest", "sentiment cosmic", "calm", "shatter")
    const lowerDraft = trimmed.toLowerCase();
    const explicitRenderMatch = lowerDraft.match(/^(?:render|topology)\s+([a-z0-9_]+)/);
    const explicitSentimentMatch = lowerDraft.match(/^sentiment\s+([a-z0-9_-]+)/);

    const draftLex = this.scoreTextDomains(trimmed, 1.0);
    const maxLexScore = Math.max(0, ...Object.values(draftLex.scores));
    const shouldAllowTopologyShift =
      Boolean(options?.forceTopologyShift) ||
      Boolean(explicitRenderMatch) ||
      maxLexScore >= 3.2 ||
      trimmed.length >= 22;

    const analyzed = this.analyze(trimmed, {
      conversationContext,
      isLiveDraft: true,
      preserveTopology: !shouldAllowTopologyShift,
    });

    if (explicitRenderMatch) {
      const candidateTopo = explicitRenderMatch[1] as TopologyType;
      const validTopos = new Set<TopologyType>([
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
      ]);
      if (validTopos.has(candidateTopo)) {
        analyzed.topology = candidateTopo;
        analyzed.ambientGeometry = {
          ...analyzed.ambientGeometry,
          topology: candidateTopo,
        };
      }
    }

    if (explicitSentimentMatch) {
      const targetMood = explicitSentimentMatch[1];
      const domainHint =
        targetMood === 'nature'
          ? 'nature'
          : targetMood === 'cyberpunk'
            ? 'technology'
            : targetMood === 'alarm' || targetMood === 'chaos'
              ? 'alarm'
              : targetMood === 'tranquil'
                ? 'tranquil'
                : targetMood === 'cosmic'
                  ? 'cosmic'
                  : targetMood === 'creative'
                    ? 'creative'
                    : 'analytical';
      const mapped = this.createStateForDomain(domainHint, 4, analyzed.neuralTelemetry);
      analyzed.sentiment = (targetMood as SentimentType) || mapped.sentiment;
      analyzed.primaryColor = mapped.primaryColor;
      analyzed.secondaryColor = mapped.secondaryColor;
      analyzed.speed = mapped.speed;
      analyzed.turbulence = mapped.turbulence;
      analyzed.particleDynamics = mapped.particleDynamics;
      analyzed.ambientGeometry = mapped.ambientGeometry;
    }

    if (setEnvState) {
      setEnvState((prev) => {
        if (prev.neuralityAuto === false) return prev;
        return {
          ...prev,
          topology: shouldAllowTopologyShift ? analyzed.topology : prev.topology,
          sentiment: analyzed.sentiment,
          primaryColor: analyzed.primaryColor,
          secondaryColor: analyzed.secondaryColor,
          speed: analyzed.speed,
          gravity: analyzed.gravity,
          turbulence: analyzed.turbulence,
          bloomIntensity: parseFloat(clamp(analyzed.particleDynamics.bloomBoost, 0.8, 1.55).toFixed(2)),
          floatingGlyph: analyzed.floatingGlyph,
          activeSpeechTone: analyzed.speechTone,
        };
      });
    }

    this.notify();
    return analyzed;
  }

  /**
   * Analyzes every executed terminal command + recent conversational context in real time
   * and synchronizes sentiment metrics into the 3D background renderer without clobbering
   * explicit visual override commands (`render`, `color`, `sentiment`, `calm`, `shatter`, `burst`).
   */
  public analyzeCommandInput(
    rawCommand: string,
    conversationContext?: ConversationContextTurn[],
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    options?: { explicitVisualOverride?: boolean }
  ): NeuralityState {
    const clean = rawCommand.trim();
    if (!clean) return this.currentState;

    const firstToken = (clean.split(/\s+/)[0] || '').toLowerCase().replace(/^.*\//, '');
    const explicitVisualCmds = new Set([
      'render',
      'topology',
      'sentiment',
      'color',
      'theme',
      'gravity',
      'speed',
      'turbulence',
      'bloom',
      'burst',
      'calm',
      'shatter',
      'rgbled',
      'profile',
      'humandroid',
      'avatar',
    ]);
    const preserveExplicitVisual = Boolean(options?.explicitVisualOverride) || explicitVisualCmds.has(firstToken);

    if (this.isPureShellNavigationInput(clean) && !preserveExplicitVisual) {
      this.recordContextTurn(clean, 'user');
      const nextArousal = parseFloat(clamp(this.currentState.arousal * 0.8 + 0.38 * 0.2, 0.15, 0.9).toFixed(3));
      const patched: NeuralityState = {
        ...this.currentState,
        arousal: nextArousal,
        emotionalTrajectory: 'focused',
        contextWindowDepth: this.conversationBuffer.length,
      };
      const dyn = this.computeParticleAndGeometryDynamics(patched);
      patched.particleDynamics = dyn.particleDynamics;
      patched.ambientGeometry = dyn.ambientGeometry;
      this.currentState = patched;
      this.notify();
      return patched;
    }

    const lexProbe = this.scoreTextDomains(clean, 1.0);
    const maxLexScore = Math.max(0, ...Object.values(lexProbe.scores));
    const isCliToolPrefix =
      /^(netsec|scan|grep|find|awk|sed|curl|git|npm|node|python|bootos|bigsur|tether|desktop|env|status|help|sys|audio|voice|vfs|macro|install|chmod|mkdir|touch|cp|mv|rm|cat|ls|ll|la|tree|history|alias|export|stagehand|plugins|drivers|registry|vgs|atc|logs|transcribe|voicelive|palette|entropy|neurality)\b/i.test(
        firstToken
      );
    const isNaturalLanguageInput =
      !preserveExplicitVisual &&
      !isCliToolPrefix &&
      !clean.startsWith('/') &&
      !clean.startsWith('./') &&
      (clean.split(/\s+/).length >= 4 ||
        maxLexScore >= 3.2 ||
        lexProbe.posCues > 0 ||
        lexProbe.negCues > 0 ||
        lexProbe.exclamations > 0 ||
        lexProbe.questions > 0);

    const analyzed = this.analyze(clean, {
      conversationContext,
      isLiveDraft: false,
      preserveTopology: !isNaturalLanguageInput,
    });

    if (setEnvState && !preserveExplicitVisual) {
      setEnvState((prev) => {
        if (prev.neuralityAuto === false) return prev;
        return {
          ...prev,
          topology: isNaturalLanguageInput ? analyzed.topology : prev.topology,
          sentiment: analyzed.sentiment,
          primaryColor: analyzed.primaryColor,
          secondaryColor: analyzed.secondaryColor,
          speed: analyzed.speed,
          gravity: analyzed.gravity,
          turbulence: analyzed.turbulence,
          bloomIntensity: parseFloat(clamp(analyzed.particleDynamics.bloomBoost, 0.8, 1.6).toFixed(2)),
          floatingGlyph: analyzed.floatingGlyph,
          activeSpeechTone: analyzed.speechTone,
        };
      });
    }

    this.notify();
    return analyzed;
  }

  public createStateForDomain(
    domain: string,
    score = 3,
    telemetryOverride?: NeuralSelfieTelemetry
  ): NeuralityState {
    const neuralTelemetry = telemetryOverride || this.currentState?.neuralTelemetry || {
      dModel: D_MODEL,
      nHeads: N_HEADS,
      numExperts: NUM_EXPERTS,
      expertsPerToken: EXPERTS_PER_TOKEN,
      totalParameters: this.totalParameters,
      forwardPasses: this.neuralSelfie.forwardPasses,
      activeExperts: [1, 3],
      activeExpertLabels: ['CYBERNETIC', 'QUANTUM'],
      expertProbs: new Array(NUM_EXPERTS).fill(1 / NUM_EXPERTS),
      expertUsageCounts: this.neuralSelfie.moeRouter.expertUsageCounts.slice(),
      switchAuxLoss: 1.0,
      attentionEnergy: 0.25,
      loraDeltaNorm: 0.0,
      loraAdaptationSteps: this.loraAdapter.adaptationSteps,
      subconsciousMagnitude: 0.0,
      wisdomAnchorCount: this.neuralSelfie.wisdomAnchors.length,
      forwardLatencyMs: 0.4,
    };

    const buildBase = (): Omit<
      NeuralityState,
      'particleDynamics' | 'ambientGeometry' | 'contextWindowDepth' | 'emotionalTrajectory'
    > => {
      switch (domain) {
        case 'nature':
          return {
          domain: 'nature',
          topology: 'forest',
          sentiment: 'nature',
          primaryColor: '#10b981',
          secondaryColor: '#f59e0b',
          speed: 0.8,
          gravity: 0.9,
          turbulence: 0.4,
          voiceProfile: 'nature_gaia',
          voicePitch: 1.05,
          voiceRate: 0.92,
          floatingGlyph: '🍃',
          speechTone: 'Organic & Serene',
          deliveryTone: 'Organic & Serene',
          synthesisReply: 'Living biophilic canopy online. Environmental shaders shifted to botanical forest.',
          matchedKeywords: ['nature', 'forest', 'tree', 'organic'],
          textStyle: {
            fontFamily: 'Georgia, "Playfair Display", serif',
            primaryColor: '#10b981',
            accentColor: '#34d399',
            glowColor: 'rgba(16, 185, 129, 0.65)',
            borderStyle: 'organic',
            tag: 'BIOPHILIC CANOPY',
          },
          confidence: Math.min(1.0, 0.6 + score * 0.08),
          valence: 0.72,
          arousal: 0.35,
          neuralTelemetry,
        };

      case 'technology':
        return {
          domain: 'technology',
          topology: 'cybercity',
          sentiment: 'cyberpunk',
          primaryColor: '#00f2ff',
          secondaryColor: '#f43f5e',
          speed: 1.45,
          gravity: 1.3,
          turbulence: 0.78,
          voiceProfile: 'cyber_synth',
          voicePitch: 0.92,
          voiceRate: 1.12,
          floatingGlyph: '⚡',
          speechTone: 'Synthetic & High-Throughput',
          deliveryTone: 'Synthetic & High-Throughput',
          synthesisReply: 'Cybernetic matrix engaged. Rendering neon metropolis and optical data grid.',
          matchedKeywords: ['technology', 'cyber', 'code', 'matrix', 'terminal'],
          textStyle: {
            fontFamily: '"Fira Code", monospace',
            primaryColor: '#00f2ff',
            accentColor: '#f43f5e',
            glowColor: 'rgba(0, 242, 255, 0.75)',
            borderStyle: 'cyber',
            tag: 'CYBERCITY PROTOCOL',
          },
          confidence: Math.min(1.0, 0.6 + score * 0.08),
          valence: 0.3,
          arousal: 0.72,
          neuralTelemetry,
        };

      case 'cosmic':
        return {
          domain: 'cosmic',
          topology: 'galaxy',
          sentiment: 'cosmic',
          primaryColor: '#a855f7',
          secondaryColor: '#38bdf8',
          speed: 1.2,
          gravity: 1.6,
          turbulence: 0.68,
          voiceProfile: 'quantum',
          voicePitch: 1.18,
          voiceRate: 0.96,
          floatingGlyph: '∞',
          speechTone: 'Resonant & Ethereal',
          deliveryTone: 'Resonant & Ethereal',
          synthesisReply: 'Celestial manifold opened. Aligning gravitational field with galactic core.',
          matchedKeywords: ['cosmic', 'space', 'galaxy', 'universe', 'stellar'],
          textStyle: {
            fontFamily: '"Orbitron", sans-serif',
            primaryColor: '#a855f7',
            accentColor: '#c084fc',
            glowColor: 'rgba(168, 85, 247, 0.7)',
            borderStyle: 'stellar',
            tag: 'CELESTIAL MANIFOLD',
          },
          confidence: Math.min(1.0, 0.6 + score * 0.08),
          valence: 0.55,
          arousal: 0.52,
          neuralTelemetry,
        };

      case 'quantum':
        return {
          domain: 'quantum',
          topology: 'mathematical_resonance',
          sentiment: 'analytical',
          primaryColor: '#00f2ff',
          secondaryColor: '#ffd700',
          speed: 1.25,
          gravity: 1.1,
          turbulence: 0.5,
          voiceProfile: 'quantum',
          voicePitch: 1.16,
          voiceRate: 1.04,
          floatingGlyph: 'Ψ',
          speechTone: 'Crystalline & Analytical',
          deliveryTone: 'Crystalline & Analytical',
          synthesisReply: 'Quantum superposition resolved. Resonance manifold and phase vectors stabilized.',
          matchedKeywords: ['quantum', 'qubit', 'physics', 'math', 'entropy', 'resonance'],
          textStyle: {
            fontFamily: '"JetBrains Mono", monospace',
            primaryColor: '#38bdf8',
            accentColor: '#fbbf24',
            glowColor: 'rgba(56, 189, 248, 0.6)',
            borderStyle: 'crystalline',
            tag: 'QUANTUM 4D MATRIX',
          },
          confidence: Math.min(1.0, 0.6 + score * 0.08),
          valence: 0.45,
          arousal: 0.55,
          neuralTelemetry,
        };

      case 'biology':
        return {
          domain: 'biology',
          topology: 'dna',
          sentiment: 'creative',
          primaryColor: '#059669',
          secondaryColor: '#ec4899',
          speed: 1.1,
          gravity: 1.0,
          turbulence: 0.58,
          voiceProfile: 'tranquil',
          voicePitch: 1.08,
          voiceRate: 1.0,
          floatingGlyph: '🧬',
          speechTone: 'Organic & Adaptive',
          deliveryTone: 'Organic & Adaptive',
          synthesisReply: 'Biomolecular transcription active. Double-helix strands synthesized in vector space.',
          matchedKeywords: ['biology', 'dna', 'protein', 'cell'],
          textStyle: {
            fontFamily: 'system-ui, sans-serif',
            primaryColor: '#10b981',
            accentColor: '#f43f5e',
            glowColor: 'rgba(16, 185, 129, 0.5)',
            borderStyle: 'organic',
            tag: 'GENETIC TRANSCRIPTION',
          },
          confidence: Math.min(1.0, 0.6 + score * 0.08),
          valence: 0.58,
          arousal: 0.48,
          neuralTelemetry,
        };

      case 'robotics':
        return {
          domain: 'robotics',
          topology: 'robotics_lab',
          sentiment: 'analytical',
          primaryColor: '#60a5fa',
          secondaryColor: '#f59e0b',
          speed: 1.35,
          gravity: 1.2,
          turbulence: 0.48,
          voiceProfile: 'cyber',
          voicePitch: 0.92,
          voiceRate: 1.08,
          floatingGlyph: '🤖',
          speechTone: 'Mechanized & Precise',
          deliveryTone: 'Mechanized & Precise',
          synthesisReply: 'Robotic telemetry online. Servo kinematics and spatial sensors calibrated.',
          matchedKeywords: ['robotics', 'robot', 'automation', 'drone'],
          textStyle: {
            fontFamily: '"Fira Code", monospace',
            primaryColor: '#60a5fa',
            accentColor: '#f59e0b',
            glowColor: 'rgba(96, 165, 250, 0.6)',
            borderStyle: 'cyber',
            tag: 'ROBOTICS TELEMETRY',
          },
          confidence: Math.min(1.0, 0.6 + score * 0.08),
          valence: 0.25,
          arousal: 0.62,
          neuralTelemetry,
        };

      case 'security':
      case 'alarm':
        return {
          domain: 'security',
          topology: 'singularity',
          sentiment: 'alarm',
          primaryColor: '#ef4444',
          secondaryColor: '#f97316',
          speed: 2.2,
          gravity: 2.5,
          turbulence: 1.75,
          voiceProfile: 'alarm_urgent',
          voicePitch: 1.25,
          voiceRate: 1.18,
          floatingGlyph: '⚠',
          speechTone: 'Critical Warning & Alert',
          deliveryTone: 'Critical Warning & Alert',
          synthesisReply: 'Security alert status confirmed. Singularity defense barrier established.',
          matchedKeywords: ['security', 'alert', 'breach', 'firewall', 'threat', 'error'],
          textStyle: {
            fontFamily: '"Orbitron", monospace',
            primaryColor: '#ef4444',
            accentColor: '#f97316',
            glowColor: 'rgba(239, 68, 68, 0.85)',
            borderStyle: 'hazard',
            tag: 'CRITICAL SECURITY DEFENSE',
          },
          confidence: Math.min(1.0, 0.7 + score * 0.08),
          valence: -0.75,
          arousal: 0.92,
          neuralTelemetry,
        };

      case 'tranquil':
        return {
          domain: 'nature',
          topology: 'torus',
          sentiment: 'tranquil',
          primaryColor: '#10b981',
          secondaryColor: '#06b6d4',
          speed: 0.62,
          gravity: 0.8,
          turbulence: 0.22,
          voiceProfile: 'nature_gaia',
          voicePitch: 1.0,
          voiceRate: 0.88,
          floatingGlyph: '☯',
          speechTone: 'Harmonic Equilibrium',
          deliveryTone: 'Harmonic Equilibrium',
          synthesisReply: 'Harmonic equilibrium engaged. Restoring calm resonant frequency.',
          matchedKeywords: ['tranquil', 'calm', 'peace', 'meditation'],
          textStyle: {
            fontFamily: 'serif',
            primaryColor: '#34d399',
            accentColor: '#38bdf8',
            glowColor: 'rgba(52, 211, 153, 0.5)',
            borderStyle: 'organic',
            tag: 'EQUILIBRIUM HARMONIC',
          },
          confidence: Math.min(1.0, 0.7 + score * 0.08),
          valence: 0.85,
          arousal: 0.2,
          neuralTelemetry,
        };

      case 'inspection':
        return {
          domain: 'inspection',
          topology: 'neural',
          sentiment: 'analytical',
          primaryColor: '#38bdf8',
          secondaryColor: '#34d399',
          speed: 1.0,
          gravity: 1.0,
          turbulence: 0.3,
          voiceProfile: 'natch',
          voicePitch: 1.0,
          voiceRate: 1.0,
          floatingGlyph: '🔍',
          speechTone: 'Natch Natural Telemetry',
          deliveryTone: 'Grounded & Conversational',
          synthesisReply: 'Running system inspection. Audio sensors, node telemetry, and security protocols verified.',
          matchedKeywords: ['inspect', 'inspection', 'diagnostics', 'telemetry', 'sensors'],
          textStyle: {
            fontFamily: '"Fira Code", monospace',
            primaryColor: '#38bdf8',
            accentColor: '#10b981',
            glowColor: 'rgba(56, 189, 248, 0.65)',
            borderStyle: 'crystalline',
            tag: 'TELEMETRY INSPECT',
          },
          confidence: 0.95,
          valence: 0.35,
          arousal: 0.42,
          neuralTelemetry,
        };

      case 'analytical':
      case 'neural':
        return {
          domain: 'analytical',
          topology: 'sierpinski_hypercube',
          sentiment: 'analytical',
          primaryColor: '#00f2ff',
          secondaryColor: '#818cf8',
          speed: 1.1,
          gravity: 1.15,
          turbulence: 0.45,
          voiceProfile: 'gemini_female',
          voicePitch: 1.08,
          voiceRate: 1.02,
          floatingGlyph: '⨋',
          speechTone: 'Lucid & Analytical',
          deliveryTone: 'Lucid & Analytical',
          synthesisReply: 'Analytical neural field aligned. Four-dimensional symmetry stabilized.',
          matchedKeywords: ['analytical', 'neural', 'logic', 'system'],
          textStyle: {
            fontFamily: '"JetBrains Mono", monospace',
            primaryColor: '#00f2ff',
            accentColor: '#818cf8',
            glowColor: 'rgba(0, 242, 255, 0.55)',
            borderStyle: 'crystalline',
            tag: 'NEURALSELFIE ANALYTICAL',
          },
          confidence: 0.82,
          valence: 0.4,
          arousal: 0.46,
          neuralTelemetry,
        };

      case 'creative':
      default:
        return {
          domain: 'creative',
          topology: 'spindle',
          sentiment: 'creative',
          primaryColor: '#c084fc',
          secondaryColor: '#38bdf8',
          speed: 1.25,
          gravity: 1.0,
          turbulence: 0.85,
          voiceProfile: 'gemini_female',
          voicePitch: 1.12,
          voiceRate: 1.0,
          floatingGlyph: '✨',
          speechTone: 'Creative & Fluid',
          deliveryTone: 'Creative & Fluid',
          synthesisReply: 'Creative cognitive matrix active. Transforming geometry into dynamic spindle structure.',
          matchedKeywords: ['creative', 'art', 'music', 'design', 'philosophy'],
          textStyle: {
            fontFamily: '"Orbitron", sans-serif',
            primaryColor: '#c084fc',
            accentColor: '#38bdf8',
            glowColor: 'rgba(192, 132, 252, 0.6)',
            borderStyle: 'stellar',
            tag: 'CREATIVE SYNAPSE',
          },
          confidence: 0.78,
          valence: 0.68,
          arousal: 0.58,
          neuralTelemetry,
        };
      }
    };

    const base = buildBase();
    const { particleDynamics, ambientGeometry } = this.computeParticleAndGeometryDynamics(base);
    return {
      ...base,
      particleDynamics,
      ambientGeometry,
      contextWindowDepth: this.conversationBuffer.length,
      emotionalTrajectory: 'steady',
    };
  }

  /**
   * Smoothly adapts affective sentiment & background cadence from rolling spoken word windows
   */
  public modulateSpeechWindow(
    spokenWindow: string,
    wordIndex: number,
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>
  ): { valence: number; arousal: number; sentiment: SentimentType; tone: string } {
    const clean = spokenWindow.toLowerCase();
    let targetSentiment = this.currentState.sentiment;
    let targetTone = this.currentState.speechTone;
    let cueValence = this.currentState.valence;
    let cueArousal = this.currentState.arousal;

    if (/\b(warning|critical|alert|danger|error|breach|urgent|alarm)\b/.test(clean)) {
      targetSentiment = 'alarm';
      targetTone = 'Alert & Urgent';
      cueValence = -0.65;
      cueArousal = 0.88;
    } else if (/\b(calm|peace|tranquil|gentle|harmony|steady|equilibrium|serene)\b/.test(clean)) {
      targetSentiment = 'tranquil';
      targetTone = 'Calm & Harmonic';
      cueValence = 0.72;
      cueArousal = 0.25;
    } else if (/\b(cosmic|universe|galaxy|star|nebula|orbit|eternal|infinite)\b/.test(clean)) {
      targetSentiment = 'cosmic';
      targetTone = 'Resonant & Ethereal';
      cueValence = 0.55;
      cueArousal = 0.52;
    } else if (/\b(creative|imagine|design|music|color|vision|art|dream)\b/.test(clean)) {
      targetSentiment = 'creative';
      targetTone = 'Creative & Fluid';
      cueValence = 0.68;
      cueArousal = 0.6;
    } else if (/\b(analysis|verify|data|system|protocol|index|query|logic|structure)\b/.test(clean)) {
      targetSentiment = 'analytical';
      targetTone = 'Lucid & Analytical';
      cueValence = 0.42;
      cueArousal = 0.44;
    }

    const blendedValence = parseFloat(clamp(this.currentState.valence * 0.72 + cueValence * 0.28, -1, 1).toFixed(3));
    const blendedArousal = parseFloat(clamp(this.currentState.arousal * 0.7 + cueArousal * 0.3, 0.1, 1).toFixed(3));

    this.currentState = {
      ...this.currentState,
      sentiment: targetSentiment,
      speechTone: targetTone,
      valence: blendedValence,
      arousal: blendedArousal,
    };

    visualOutputBus.updateTranscription({
      wordIndex,
      isSpeaking: true,
      sentiment: targetSentiment,
      tone: targetTone,
      valence: blendedValence,
      arousal: blendedArousal,
    });

    if (setEnvState) {
      setEnvState((prev) =>
        prev.neuralityAuto === false
          ? prev
          : {
              ...prev,
              sentiment: targetSentiment,
              activeSpeechTone: targetTone,
              turbulence: parseFloat(clamp(0.2 + blendedArousal * 1.15, 0.15, 1.85).toFixed(2)),
            }
      );
    }

    this.notify();
    return {
      valence: blendedValence,
      arousal: blendedArousal,
      sentiment: targetSentiment,
      tone: targetTone,
    };
  }

  /**
   * Projects and delivers an AI voice response directly inside the 100% background visual renderer
   */
  public speakInVisualEnvironment(
    text: string,
    setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>,
    overrides?: { profile?: string; tone?: string; sentiment?: SentimentType }
  ): void {
    const clean = text.trim();
    if (!clean) return;
    const tone = overrides?.tone || this.currentState.speechTone;
    const profile = overrides?.profile || this.currentState.voiceProfile;
    const sentiment = overrides?.sentiment || this.currentState.sentiment;

    const syncStart = voiceVisualSyncService.synchronizeSpeechStart(clean, setEnvState, {
      explicitSentiment: overrides?.sentiment,
      explicitTone: overrides?.tone,
      profile,
    });

    this.currentState = {
      ...this.currentState,
      sentiment: syncStart.analysis.sentiment,
      speechTone: syncStart.analysis.toneLabel,
      primaryColor: syncStart.colorShift.primaryHex,
      secondaryColor: syncStart.colorShift.secondaryHex,
      speed: syncStart.motionShift.speed,
      gravity: syncStart.motionShift.gravity,
      turbulence: syncStart.motionShift.turbulence,
      valence: syncStart.analysis.valence,
      arousal: syncStart.analysis.arousal,
      topology: voiceVisualSyncService.getSnapshot().autoGeometryShift
        ? syncStart.geometryShift.topology
        : this.currentState.topology,
    };

    this.pushVisualEvent({
      kind: 'voice',
      title: `AI VOICE [${profile.toUpperCase()} · ${syncStart.analysis.toneLabel}]`,
      detail: clean.slice(0, 88),
      sentiment: syncStart.analysis.sentiment,
      accentColor: syncStart.colorShift.primaryHex,
    });

    const words = clean.split(/\s+/).filter(Boolean);
    audioVoiceService.speak(clean, {
      profile,
      tone: syncStart.analysis.toneLabel,
      sentiment: syncStart.analysis.sentiment,
      onWord: (word, idx) => {
        const stepShift = voiceVisualSyncService.synchronizeWordProgress(
          clean,
          word,
          idx,
          words.length,
          setEnvState,
          { profile }
        );
        if (stepShift) {
          this.currentState = {
            ...this.currentState,
            sentiment: stepShift.analysis.sentiment,
            speechTone: stepShift.analysis.toneLabel,
            primaryColor: stepShift.colorShift.primaryHex,
            secondaryColor: stepShift.colorShift.secondaryHex,
            speed: stepShift.motionShift.speed,
            gravity: stepShift.motionShift.gravity,
            turbulence: stepShift.motionShift.turbulence,
            valence: stepShift.analysis.valence,
            arousal: stepShift.analysis.arousal,
          };
          this.notify();
        }
        if (idx > 0 && idx % 4 === 0 && this.autoAdaptEnabled) {
          const windowSlice = words.slice(Math.max(0, idx - 5), idx + 2).join(' ');
          this.modulateSpeechWindow(windowSlice, idx, setEnvState);
        }
      },
      onEnd: () => {
        voiceVisualSyncService.synchronizeSpeechEnd(setEnvState);
      },
    });
  }

  /**
   * Applies neurality state directly to the active EnvironmentState and audioVoiceService
   */
  public applyState(
    arg1: Partial<NeuralityState> | React.Dispatch<React.SetStateAction<EnvironmentState>>,
    arg2?: Partial<NeuralityState> | React.Dispatch<React.SetStateAction<EnvironmentState>>
  ): NeuralityState {
    let newState: Partial<NeuralityState> = {};
    let setEnvState: React.Dispatch<React.SetStateAction<EnvironmentState>> | undefined;

    if (typeof arg1 === 'function') {
      setEnvState = arg1 as React.Dispatch<React.SetStateAction<EnvironmentState>>;
      newState = (arg2 as Partial<NeuralityState>) || {};
    } else {
      newState = (arg1 as Partial<NeuralityState>) || {};
      if (typeof arg2 === 'function') {
        setEnvState = arg2 as React.Dispatch<React.SetStateAction<EnvironmentState>>;
      }
    }

    this.currentState = { ...this.currentState, ...newState };

    if (this.currentState.voiceProfile) {
      audioVoiceService.setVoiceProfile(this.currentState.voiceProfile);
    }
    if (this.currentState.voicePitch || this.currentState.voiceRate) {
      audioVoiceService.setVoiceParams(this.currentState.voicePitch, this.currentState.voiceRate);
    }

    if (setEnvState) {
      setEnvState((prev) => ({
        ...prev,
        topology: this.currentState.topology,
        sentiment: this.currentState.sentiment,
        primaryColor: this.currentState.primaryColor,
        secondaryColor: this.currentState.secondaryColor,
        speed: this.currentState.speed,
        gravity: this.currentState.gravity,
        turbulence: this.currentState.turbulence,
        floatingGlyph: this.currentState.floatingGlyph,
        voiceProfile: this.currentState.voiceProfile,
        voicePitch: this.currentState.voicePitch,
        voiceRate: this.currentState.voiceRate,
        activeSpeechTone: this.currentState.speechTone,
      }));
    }

    this.notify();
    return this.currentState;
  }
}

export const neuralityEngine = new NeuralityEngine();
