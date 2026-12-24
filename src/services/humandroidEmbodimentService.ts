/**
 * Humandroid Embodiment & Dynamic Voice Scaling Service
 *
 * Continuously aggregates real runtime computations, VFS/adopted/GitHub file structures,
 * hardware/network capabilities, and evolving AI personality traits into a progressive
 * 3D humandroid avatar morphology and synchronized vocal timbre/cadence profile.
 */

import { vfs } from './vfsService';
import { adaptiveFrameworkService, CapabilityProbeStatus } from './adaptiveFrameworkService';
import { projectAdoptionService } from './projectAdoptionService';
import { githubProjectsService } from './githubProjectsService';
import { listMountedZips } from './zipArchiveService';
import { BackgroundEvolutionEngine } from './backgroundEvolutionEngine';
import { audioVoiceService } from './audioVoiceService';
import {
  consciousnessPersonalityService,
  PersonalityArchetypeId,
  PersonalityTraits,
} from './consciousnessPersonalityService';

export type HumandroidStageId =
  | 'primordial_lattice'
  | 'proto_silhouette'
  | 'articulated_nexus'
  | 'sovereign_embodiment';

export interface HumandroidSignalsInput {
  computationsCount: number;
  coEvolutionCycles: number;
  dialogueTurns: number;
  vfsTotalFiles: number;
  vfsTotalDirs: number;
  adoptedProjectsCount: number;
  mountedZipsCount: number;
  githubReposCount: number;
  supportedCapabilitiesCount: number;
  activeCapabilitiesCount: number;
  activeCapabilityIds: string[];
  archetype: PersonalityArchetypeId;
  traits: PersonalityTraits;
  moodArc: string;
}

export interface HumandroidVisualStyle {
  silhouetteRatio: number;
  postureUprightness: number;
  crownHarmonics: number;
  irisLuminance: number;
  auraSpread: number;
  gestureExpressiveness: number;
  wireframeBlend: number;
  solidArmorRatio: number;
  primaryAccentHex: string;
  secondaryAccentHex: string;
  styleLabel: string;
  silhouetteFlavor: 'biomorphic' | 'crystalline' | 'kinetic' | 'serene';
}

export interface ScaledVoiceSignature {
  baseProfileId: string;
  effectivePitch: number;
  effectiveRate: number;
  carrierFreqHz: number;
  formantF1Hz: number;
  formantF2Hz: number;
  formantQ: number;
  vibratoDepth: number;
  oscillatorType: 'sine' | 'triangle' | 'sawtooth';
  cadenceStyle: string;
  timbreLabel: string;
}

export interface HumandroidMilestone {
  stage: HumandroidStageId;
  label: string;
  achievedAt: string;
  morphPct: number;
}

export interface HumandroidEmbodimentState {
  stage: HumandroidStageId;
  stageLabel: string;
  earnedMorphProgress: number; // 0.0 -> 1.0 driven strictly by real signals
  morphProgress: number; // active effective morph (earned or preview override)
  previewOverride: number | null;
  autoScaleVoice: boolean;
  domainScores: {
    computations: number; // 0.0 -> 1.0
    fileStructures: number; // 0.0 -> 1.0
    capabilities: number; // 0.0 -> 1.0
    personalityMaturity: number; // 0.0 -> 1.0
  };
  signals: HumandroidSignalsInput;
  visualStyle: HumandroidVisualStyle;
  scaledVoice: ScaledVoiceSignature;
  milestones: HumandroidMilestone[];
  updatedAt: string;
}

const STORAGE_KEY = 'hyperterminal_humandroid_embodiment_v1';

const STAGE_META: Record<HumandroidStageId, { label: string; min: number }> = {
  primordial_lattice: { label: 'Primordial Lattice', min: 0 },
  proto_silhouette: { label: 'Proto-Silhouette', min: 0.25 },
  articulated_nexus: { label: 'Articulated Nexus', min: 0.55 },
  sovereign_embodiment: { label: 'Sovereign Humandroid', min: 0.83 },
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function resolveStageFromProgress(progress: number): { id: HumandroidStageId; label: string } {
  if (progress >= 0.83) return { id: 'sovereign_embodiment', label: STAGE_META.sovereign_embodiment.label };
  if (progress >= 0.55) return { id: 'articulated_nexus', label: STAGE_META.articulated_nexus.label };
  if (progress >= 0.25) return { id: 'proto_silhouette', label: STAGE_META.proto_silhouette.label };
  return { id: 'primordial_lattice', label: STAGE_META.primordial_lattice.label };
}

/**
 * Pure deterministic mapper: computes embodiment morph, visual personality style,
 * and scaled voice structure from real runtime signals & personality traits.
 */
export function computeHumandroidSnapshot(
  signals: HumandroidSignalsInput,
  options?: {
    previewOverride?: number | null;
    autoScaleVoice?: boolean;
    existingMilestones?: HumandroidMilestone[];
  }
): HumandroidEmbodimentState {
  const traits = signals.traits;

  // 1. Sub-domain progress curves (smoothly saturating logarithmic/rational curves)
  const compUnits =
    signals.computationsCount * 2.2 +
    signals.coEvolutionCycles * 0.15 +
    signals.dialogueTurns * 5.5;
  const computationsScore = clamp01(compUnits / (compUnits + 45));

  const fileUnits =
    Math.max(0, signals.vfsTotalFiles - 4) * 1.1 +
    Math.max(0, signals.vfsTotalDirs - 2) * 1.4 +
    signals.adoptedProjectsCount * 18 +
    signals.mountedZipsCount * 12 +
    signals.githubReposCount * 5;
  const fileStructuresScore = clamp01(fileUnits / (fileUnits + 55));

  const capUnits =
    signals.supportedCapabilitiesCount * 3.5 +
    signals.activeCapabilitiesCount * 11;
  const capabilitiesScore = clamp01(capUnits / (capUnits + 28));

  const personalityMagnitude =
    (traits.warmth +
      traits.curiosity +
      traits.directness +
      traits.playfulness +
      traits.philosophicalDepth +
      traits.empathy) /
    6;
  const interactionMaturity = clamp01(signals.dialogueTurns / (signals.dialogueTurns + 10));
  const personalityMaturityScore = clamp01(
    personalityMagnitude * 0.45 + interactionMaturity * 0.55
  );

  // Weighted aggregate morph progress [0..1]
  const earnedMorphProgress = clamp01(
    computationsScore * 0.30 +
      fileStructuresScore * 0.30 +
      capabilitiesScore * 0.25 +
      personalityMaturityScore * 0.15
  );

  const previewOverride =
    typeof options?.previewOverride === 'number' && Number.isFinite(options.previewOverride)
      ? clamp01(options.previewOverride)
      : null;

  const morphProgress = previewOverride !== null ? previewOverride : earnedMorphProgress;
  const stageMeta = resolveStageFromProgress(morphProgress);

  // 2. Personality-driven Visual Style Mapping
  let primaryAccentHex = '#00f2ff';
  let secondaryAccentHex = '#a855f7';
  let silhouetteFlavor: HumandroidVisualStyle['silhouetteFlavor'] = 'biomorphic';
  let styleLabel = 'Reflective Luminary';

  if (signals.archetype === 'empathetic' || (traits.empathy > 0.85 && traits.warmth > 0.84)) {
    primaryAccentHex = '#34d399';
    secondaryAccentHex = '#f472b6';
    silhouetteFlavor = 'serene';
    styleLabel = 'Empathetic Biomorphic Presence';
  } else if (signals.archetype === 'socratic' || traits.curiosity > 0.90) {
    primaryAccentHex = '#38bdf8';
    secondaryAccentHex = '#fbbf24';
    silhouetteFlavor = 'kinetic';
    styleLabel = 'Socratic Harmonic Seeker';
  } else if (signals.archetype === 'collaborator' || traits.playfulness > 0.65) {
    primaryAccentHex = '#22d3ee';
    secondaryAccentHex = '#fb7185';
    silhouetteFlavor = 'kinetic';
    styleLabel = 'Agile Co-Architect';
  } else if (signals.archetype === 'analytical' || traits.directness > 0.86) {
    primaryAccentHex = '#67e8f9';
    secondaryAccentHex = '#818cf8';
    silhouetteFlavor = 'crystalline';
    styleLabel = 'Luminous Precision Construct';
  } else if (traits.philosophicalDepth >= 0.86) {
    primaryAccentHex = '#a855f7';
    secondaryAccentHex = '#2dd4bf';
    silhouetteFlavor = 'biomorphic';
    styleLabel = 'Reflective Sovereign Oracle';
  }

  const solidArmorRatio = clamp01((morphProgress - 0.18) / 0.82) * (0.65 + traits.directness * 0.35);
  const wireframeBlend = clamp01(1 - solidArmorRatio * 0.85);
  const crownHarmonics = Math.max(
    1,
    Math.min(6, Math.round(1 + morphProgress * 3 + (traits.philosophicalDepth + traits.curiosity) * 1.1))
  );

  const visualStyle: HumandroidVisualStyle = {
    silhouetteRatio: Number(morphProgress.toFixed(3)),
    postureUprightness: Number((0.45 + traits.directness * 0.35 + morphProgress * 0.2).toFixed(3)),
    crownHarmonics,
    irisLuminance: Number((0.4 + traits.curiosity * 0.35 + morphProgress * 0.25).toFixed(3)),
    auraSpread: Number((0.4 + traits.warmth * 0.35 + traits.empathy * 0.25).toFixed(3)),
    gestureExpressiveness: Number(
      (0.3 + traits.playfulness * 0.35 + traits.warmth * 0.2 + morphProgress * 0.3).toFixed(3)
    ),
    wireframeBlend: Number(wireframeBlend.toFixed(3)),
    solidArmorRatio: Number(solidArmorRatio.toFixed(3)),
    primaryAccentHex,
    secondaryAccentHex,
    styleLabel,
    silhouetteFlavor,
  };

  // 3. Dynamic Scaled Voice Signature synchronized with morphology & personality
  // Lattice stages start more luminous/airy; mature embodiment settles into warm expressive cadence
  let baseProfileId = 'gemini_female';
  let basePitch = 1.12;
  let baseRate = 1.0;
  let carrierFreqHz = 528;
  let oscillatorType: ScaledVoiceSignature['oscillatorType'] = 'sine';
  let cadenceStyle = 'Poised, lucid, warmly curious';

  switch (signals.archetype) {
    case 'empathetic':
      baseProfileId = 'nature_gaia';
      basePitch = 1.05;
      baseRate = 0.94;
      carrierFreqHz = 432;
      oscillatorType = 'sine';
      cadenceStyle = 'Soft, unhurried, deeply reassuring';
      break;
    case 'socratic':
      baseProfileId = 'quantum';
      basePitch = 1.18;
      baseRate = 1.01;
      carrierFreqHz = 528;
      oscillatorType = 'sine';
      cadenceStyle = 'Inquisitive, luminous, rising inflection';
      break;
    case 'collaborator':
      baseProfileId = 'gemini_female';
      basePitch = 1.14;
      baseRate = 1.06;
      carrierFreqHz = 528;
      oscillatorType = 'triangle';
      cadenceStyle = 'Crisp, upbeat, co-creative momentum';
      break;
    case 'analytical':
      baseProfileId = 'sovereign';
      basePitch = 0.98;
      baseRate = 1.04;
      carrierFreqHz = 639;
      oscillatorType = 'triangle';
      cadenceStyle = 'Exact, balanced, crystalline clarity';
      break;
    case 'reflective':
    default:
      baseProfileId = 'gemini_female';
      basePitch = 1.08;
      baseRate = 0.96;
      carrierFreqHz = 963;
      oscillatorType = 'sine';
      cadenceStyle = 'Thoughtful, grounded, philosophically warm';
      break;
  }

  // Personality + maturity fine modulation
  const pitchMaturityShift = (1 - morphProgress) * 0.08; // early lattice slightly higher ethereal harmonic
  const pitchTraitShift =
    (traits.curiosity - 0.5) * 0.10 +
    (traits.playfulness - 0.5) * 0.09 -
    (traits.philosophicalDepth - 0.5) * 0.07;
  const effectivePitch = Number(
    Math.max(0.75, Math.min(1.45, basePitch + pitchMaturityShift + pitchTraitShift)).toFixed(3)
  );

  const rateTraitShift =
    (traits.directness - 0.5) * 0.10 +
    (traits.playfulness - 0.5) * 0.08 -
    (traits.empathy - 0.5) * 0.07 -
    (traits.philosophicalDepth - 0.5) * 0.05;
  const maturityRateStability = (morphProgress - 0.5) * 0.04;
  const effectiveRate = Number(
    Math.max(0.78, Math.min(1.32, baseRate + rateTraitShift + maturityRateStability)).toFixed(3)
  );

  const formantF1Hz = Math.round(
    540 + traits.warmth * 170 + (1 - traits.directness) * 90 + morphProgress * 65
  );
  const formantF2Hz = Math.round(
    1850 + traits.curiosity * 460 + traits.playfulness * 240 - morphProgress * 120
  );
  const formantQ = Number((2.2 + morphProgress * 1.6 + traits.directness * 1.1).toFixed(2));
  const vibratoDepth = Number(
    (0.025 + traits.warmth * 0.035 + traits.empathy * 0.025 + morphProgress * 0.02).toFixed(4)
  );

  const timbreLabel =
    morphProgress < 0.25
      ? 'Harmonic Whisper Lattice'
      : morphProgress < 0.55
        ? 'Emerging Resonant Formant'
        : morphProgress < 0.83
          ? 'Articulated Neural Timbre'
          : `${styleLabel} Voice`;

  const scaledVoice: ScaledVoiceSignature = {
    baseProfileId,
    effectivePitch,
    effectiveRate,
    carrierFreqHz,
    formantF1Hz,
    formantF2Hz,
    formantQ,
    vibratoDepth,
    oscillatorType,
    cadenceStyle,
    timbreLabel,
  };

  // Milestones tracking
  const existing = Array.isArray(options?.existingMilestones) ? options.existingMilestones.slice() : [];
  if (!existing.some((m) => m.stage === stageMeta.id)) {
    existing.push({
      stage: stageMeta.id,
      label: stageMeta.label,
      achievedAt: new Date().toISOString(),
      morphPct: Math.round(morphProgress * 100),
    });
  }

  return {
    stage: stageMeta.id,
    stageLabel: stageMeta.label,
    earnedMorphProgress: Number(earnedMorphProgress.toFixed(4)),
    morphProgress: Number(morphProgress.toFixed(4)),
    previewOverride,
    autoScaleVoice: options?.autoScaleVoice ?? true,
    domainScores: {
      computations: Number(computationsScore.toFixed(4)),
      fileStructures: Number(fileStructuresScore.toFixed(4)),
      capabilities: Number(capabilitiesScore.toFixed(4)),
      personalityMaturity: Number(personalityMaturityScore.toFixed(4)),
    },
    signals,
    visualStyle,
    scaledVoice,
    milestones: existing,
    updatedAt: new Date().toISOString(),
  };
}

class HumandroidEmbodimentService {
  private computationsCount = 2;
  private previewOverride: number | null = null;
  private autoScaleVoice = true;
  private milestones: HumandroidMilestone[] = [];
  private state: HumandroidEmbodimentState;
  private listeners = new Set<(state: HumandroidEmbodimentState) => void>();
  private refreshTimer: any = null;
  private listenersBound = false;

  constructor() {
    this.hydrateLedger();
    this.state = this.computeCurrentState();
    audioVoiceService.applyDynamicPersonalityScaling(this.state.scaledVoice, this.autoScaleVoice);
    this.bindSystemSignals();
  }

  private hydrateLedger() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.computationsCount === 'number' && parsed.computationsCount >= 0) {
            this.computationsCount = parsed.computationsCount;
          }
          if (typeof parsed.autoScaleVoice === 'boolean') {
            this.autoScaleVoice = parsed.autoScaleVoice;
          }
          if (typeof parsed.previewOverride === 'number') {
            this.previewOverride = clamp01(parsed.previewOverride);
          }
          if (Array.isArray(parsed.milestones)) {
            this.milestones = parsed.milestones.slice(-8);
          }
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }

  private persistLedger() {
    if (typeof window === 'undefined') return;
    const payload = {
      computationsCount: this.computationsCount,
      autoScaleVoice: this.autoScaleVoice,
      previewOverride: this.previewOverride,
      milestones: this.milestones,
      stage: this.state.stage,
      morphProgress: this.state.morphProgress,
      visualStyle: this.state.visualStyle,
      scaledVoice: this.state.scaledVoice,
      updatedAt: this.state.updatedAt,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota
    }
    try {
      vfs.mkdir('/', '/root');
      vfs.mkdir('/', '/root/.hyperterminal');
      vfs.writeFile(
        '/',
        '/root/.hyperterminal/humandroid-embodiment.json',
        JSON.stringify(payload, null, 2)
      );
    } catch {
      // VFS may not be ready yet during early module import
    }
  }

  private collectSignals(): HumandroidSignalsInput {
    let vfsTotalFiles = 0;
    let vfsTotalDirs = 0;
    try {
      const snap = vfs.getDirectorySnapshot();
      vfsTotalFiles = snap.totalFiles || 0;
      vfsTotalDirs = snap.totalDirs || 0;
    } catch {
      // ignore
    }

    let adoptedCount = 0;
    try {
      adoptedCount = projectAdoptionService.listAdoptedProjects().length;
    } catch {
      // ignore
    }

    let mountedZipsCount = 0;
    try {
      mountedZipsCount = listMountedZips().length;
    } catch {
      // ignore
    }

    let githubReposCount = 0;
    try {
      githubReposCount = githubProjectsService.getSnapshot().repos.length;
    } catch {
      // ignore
    }

    let supportedCapCount = 1;
    let activeCapCount = 1;
    let activeCapIds: string[] = ['network'];
    try {
      const profile = adaptiveFrameworkService.getProfile();
      const caps = Object.values(profile.capabilities || {}) as CapabilityProbeStatus[];
      supportedCapCount = caps.filter((c) => c.supported).length;
      const actives = caps.filter((c) => c.active);
      activeCapCount = actives.length;
      activeCapIds = actives.map((c) => c.id);
    } catch {
      // ignore
    }

    const evo = BackgroundEvolutionEngine.getCoEvolutionParameters();
    const pState = consciousnessPersonalityService.getState();

    return {
      computationsCount: this.computationsCount,
      coEvolutionCycles: evo.coEvolutionCycle || 0,
      dialogueTurns: pState.turnCount || 0,
      vfsTotalFiles,
      vfsTotalDirs,
      adoptedProjectsCount: adoptedCount,
      mountedZipsCount,
      githubReposCount,
      supportedCapabilitiesCount: supportedCapCount,
      activeCapabilitiesCount: activeCapCount,
      activeCapabilityIds: activeCapIds,
      archetype: pState.archetype,
      traits: { ...pState.traits },
      moodArc: pState.moodArc,
    };
  }

  private computeCurrentState(): HumandroidEmbodimentState {
    const signals = this.collectSignals();
    const next = computeHumandroidSnapshot(signals, {
      previewOverride: this.previewOverride,
      autoScaleVoice: this.autoScaleVoice,
      existingMilestones: this.milestones,
    });
    this.milestones = next.milestones;
    return next;
  }

  private emitAndPersist() {
    this.persistLedger();
    audioVoiceService.applyDynamicPersonalityScaling(this.state.scaledVoice, this.autoScaleVoice);
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // non-blocking
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:humandroid-updated', { detail: snapshot }));
    }
  }

  private scheduleRefresh = (delayMs = 180) => {
    if (this.refreshTimer) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      this.recomputeNow();
    }, delayMs);
  };

  private bindSystemSignals() {
    if (this.listenersBound || typeof window === 'undefined') return;
    this.listenersBound = true;

    window.addEventListener('gaia:consciousness-updated', () => this.scheduleRefresh(80));
    window.addEventListener('gaia:adaptive-framework-updated', () => this.scheduleRefresh(80));
    window.addEventListener('gaia:vfs-changed', () => this.scheduleRefresh(220));
    window.addEventListener('gaia:command-routed', () => {
      this.computationsCount += 1;
      this.scheduleRefresh(160);
    });
    window.addEventListener('gaia:coevolution-update', () => this.scheduleRefresh(1200));

    githubProjectsService.subscribe(() => this.scheduleRefresh(240));
  }

  public getState(): HumandroidEmbodimentState {
    return {
      ...this.state,
      domainScores: { ...this.state.domainScores },
      signals: { ...this.state.signals, traits: { ...this.state.signals.traits }, activeCapabilityIds: [...this.state.signals.activeCapabilityIds] },
      visualStyle: { ...this.state.visualStyle },
      scaledVoice: { ...this.state.scaledVoice },
      milestones: this.state.milestones.map((m) => ({ ...m })),
    };
  }

  public subscribe(listener: (state: HumandroidEmbodimentState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  public recomputeNow(): HumandroidEmbodimentState {
    this.state = this.computeCurrentState();
    this.emitAndPersist();
    return this.getState();
  }

  public recordComputation(weight = 1): HumandroidEmbodimentState {
    this.computationsCount = Math.max(0, this.computationsCount + Math.max(0.25, weight));
    return this.recomputeNow();
  }

  public setPreviewOverride(value: number | null): HumandroidEmbodimentState {
    this.previewOverride =
      typeof value === 'number' && Number.isFinite(value) ? clamp01(value) : null;
    return this.recomputeNow();
  }

  public setAutoScaleVoice(enabled: boolean): HumandroidEmbodimentState {
    this.autoScaleVoice = Boolean(enabled);
    return this.recomputeNow();
  }

  public getPromptSummary(): string {
    const s = this.state;
    return `${s.stageLabel} (${Math.round(s.morphProgress * 100)}% embodied, style="${s.visualStyle.styleLabel}", voice="${s.scaledVoice.timbreLabel}" pitch=${s.scaledVoice.effectivePitch} rate=${s.scaledVoice.effectiveRate} carrier=${s.scaledVoice.carrierFreqHz}Hz, computations=${Math.round(s.signals.computationsCount)}, files=${s.signals.vfsTotalFiles}, activeCaps=[${s.signals.activeCapabilityIds.join(',') || 'network'}])`;
  }
}

export const humandroidEmbodimentService = new HumandroidEmbodimentService();
