/**
 * Command-to-Renderer Input Routing Architecture
 *
 * Formalizes the unidirectional pipeline from the core CLI UI to the
 * background visual rendering engine:
 *
 *   CLI Input
 *     → AST Parser (commandParser)
 *     → Command Router (channel classification + VisualRenderDirective)
 *     → Subsystem Execution (VFS / NeuralityEngine / AudioVoiceService / System)
 *     → Background Renderer Sinks (VisualOutputBus + VisualRenderer3D)
 */

import { EnvironmentState, SentimentType, TopologyType } from '../types';
import {
  CommandDomainCategory,
  ParsedCommandSequence,
  ParsedCommandStage,
  parseCommandLine,
} from './commandParser';

export type CliRouteChannel =
  | 'vfs_navigation'
  | 'visual_environment'
  | 'system_function'
  | 'ai_dialogue'
  | 'subsystem_bridge';

export type RendererSinkTarget =
  | 'VisualOutputBus'
  | 'VisualRenderer3D'
  | 'VirtualFileSystem'
  | 'NeuralityEngine'
  | 'AudioVoiceService'
  | 'SystemSubsystems';

export interface VisualRenderDirective {
  channel: CliRouteChannel;
  accentHex: string;
  pulseIntensity: number;
  paletteShift?: {
    sentiment?: SentimentType;
    primaryHex?: string;
    secondaryHex?: string;
  };
  geometryTarget?: {
    topology?: TopologyType;
    wireframe?: boolean;
    scalePulse?: number;
  };
  motionProfile?: {
    speed?: number;
    gravity?: number;
    turbulence?: number;
    impulse?: 'burst' | 'calm' | 'shatter' | 'none';
  };
  fileVisual?: {
    action: 'list' | 'preview' | 'tree' | 'write' | 'navigate' | 'archive' | 'clear';
    path?: string;
  };
  voiceVisual?: {
    mode: 'speak' | 'listen' | 'ambient' | 'mute';
    tone?: string;
  };
  uiMode?: 'terminal_only' | 'expanded' | 'pure_canvas';
}

export interface CommandRouteRecord {
  id: string;
  rawInput: string;
  canonicalCommand: string;
  category: CommandDomainCategory;
  channel: CliRouteChannel;
  stagesCount: number;
  isPiped: boolean;
  hasRedirect: boolean;
  cwd: string;
  targetSinks: RendererSinkTarget[];
  directive: VisualRenderDirective;
  timestamp: number;
}

export type VoiceWaveStyle = 'laminar' | 'harmonic' | 'kinetic' | 'pulse' | 'orbital';

export interface SentimentRenderProfile {
  sentiment: SentimentType;
  label: string;
  primaryHex: string;
  secondaryHex: string;
  ambientHex: string;
  fogHex: string;
  geometryScale: number;
  geometryMorphDepth: number;
  orbitalVelocity: number;
  motionTurbulence: number;
  breathingFrequency: number;
  dampingLambda: number;
  voiceFontFamily: string;
  voiceWaveStyle: VoiceWaveStyle;
  voiceWaveAmplitude: number;
  voiceEchoDriftSpeed: number;
}

const VISUAL_ENV_COMMANDS = new Set([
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
  'canvas',
  'd3',
  'entropy',
  'resonance',
  'neurality',
  'voicesync',
  'vsync',
  'vbridge',
  'outputsync',
  'humandroid',
  'avatar',
  'embodiment',
]);

const VOICE_COMMANDS = new Set(['voice', 'speak', 'mic', 'listen', 'wakeword', '963', 'ambient', 'harmonic', 'voicesync', 'vsync', 'humandroid', 'avatar']);

const CHANNEL_ACCENT: Record<CliRouteChannel, string> = {
  vfs_navigation: '#34d399',
  visual_environment: '#00f2ff',
  system_function: '#38bdf8',
  ai_dialogue: '#c084fc',
  subsystem_bridge: '#f59e0b',
};

const VALID_TOPOLOGIES = new Set<TopologyType>([
  'torus',
  'tesseract',
  'sierpinski_hypercube',
  'singularity',
  'neural',
  'galaxy',
  'dna',
  'galaxy_vfs',
  'robotics_lab',
  'protein_fold',
  'earth_nasa',
  'forest',
  'cybercity',
  'spindle',
  'mathematical_resonance',
  'humandroid',
]);

const VALID_SENTIMENTS = new Set<SentimentType>([
  'analytical',
  'energetic',
  'alarm',
  'tranquil',
  'cosmic',
  'chaos',
  'creative',
  'nature',
  'cyberpunk',
  'in-session',
]);

/**
 * Computes a deterministic visual rendering profile (palette, geometry, motion,
 * and integrated dynamic AI voice typography/wave physics) from conversation
 * sentiment, valence (-1..+1), arousal (0..1), and conversational tone.
 */
export function computeSentimentRenderProfile(
  sentiment: SentimentType = 'analytical',
  valence = 0.35,
  arousal = 0.45,
  tone = ''
): SentimentRenderProfile {
  const clampedValence = Math.max(-1, Math.min(1, valence));
  const clampedArousal = Math.max(0, Math.min(1, arousal));
  const lowerTone = (tone || '').toLowerCase();

  const isCalmTone = /calm|serene|tranquil|organic|equilibrium|gentle|grounded/.test(lowerTone);
  const isUrgentTone = /critical|alert|warning|urgent|alarm|intense/.test(lowerTone);
  const isEtherealTone = /ethereal|cosmic|resonant|celestial|poetic/.test(lowerTone);

  const baseProfiles: Record<SentimentType, Omit<SentimentRenderProfile, 'sentiment'>> = {
    analytical: {
      label: 'Analytical Matrix',
      primaryHex: '#00f2ff',
      secondaryHex: '#818cf8',
      ambientHex: '#021424',
      fogHex: '#020914',
      geometryScale: 1.0,
      geometryMorphDepth: 0.28,
      orbitalVelocity: 0.95,
      motionTurbulence: 0.42,
      breathingFrequency: 0.85,
      dampingLambda: 4.5,
      voiceFontFamily: '"JetBrains Mono", monospace',
      voiceWaveStyle: 'harmonic',
      voiceWaveAmplitude: 0.55,
      voiceEchoDriftSpeed: 0.52,
    },
    tranquil: {
      label: 'Tranquil Harmonic',
      primaryHex: '#10b981',
      secondaryHex: '#06b6d4',
      ambientHex: '#022416',
      fogHex: '#02140c',
      geometryScale: 0.94,
      geometryMorphDepth: 0.16,
      orbitalVelocity: 0.52,
      motionTurbulence: 0.2,
      breathingFrequency: 0.48,
      dampingLambda: 2.6,
      voiceFontFamily: 'Georgia, "Playfair Display", serif',
      voiceWaveStyle: 'laminar',
      voiceWaveAmplitude: 0.36,
      voiceEchoDriftSpeed: 0.32,
    },
    nature: {
      label: 'Biophilic Resonance',
      primaryHex: '#10b981',
      secondaryHex: '#84cc16',
      ambientHex: '#042414',
      fogHex: '#02170d',
      geometryScale: 1.03,
      geometryMorphDepth: 0.22,
      orbitalVelocity: 0.64,
      motionTurbulence: 0.3,
      breathingFrequency: 0.56,
      dampingLambda: 3.0,
      voiceFontFamily: 'Georgia, "Playfair Display", serif',
      voiceWaveStyle: 'laminar',
      voiceWaveAmplitude: 0.42,
      voiceEchoDriftSpeed: 0.36,
    },
    energetic: {
      label: 'Energetic Surge',
      primaryHex: '#f59e0b',
      secondaryHex: '#ef4444',
      ambientHex: '#241002',
      fogHex: '#180802',
      geometryScale: 1.16,
      geometryMorphDepth: 0.62,
      orbitalVelocity: 1.65,
      motionTurbulence: 1.12,
      breathingFrequency: 1.55,
      dampingLambda: 6.2,
      voiceFontFamily: '"Orbitron", sans-serif',
      voiceWaveStyle: 'kinetic',
      voiceWaveAmplitude: 0.88,
      voiceEchoDriftSpeed: 0.86,
    },
    alarm: {
      label: 'Critical Alert Field',
      primaryHex: '#ef4444',
      secondaryHex: '#f97316',
      ambientHex: '#240206',
      fogHex: '#190204',
      geometryScale: 1.22,
      geometryMorphDepth: 0.85,
      orbitalVelocity: 2.05,
      motionTurbulence: 1.65,
      breathingFrequency: 2.25,
      dampingLambda: 8.0,
      voiceFontFamily: '"Orbitron", monospace',
      voiceWaveStyle: 'pulse',
      voiceWaveAmplitude: 1.0,
      voiceEchoDriftSpeed: 1.05,
    },
    cosmic: {
      label: 'Cosmic Relativity',
      primaryHex: '#a855f7',
      secondaryHex: '#38bdf8',
      ambientHex: '#160224',
      fogHex: '#0d0216',
      geometryScale: 1.14,
      geometryMorphDepth: 0.46,
      orbitalVelocity: 1.18,
      motionTurbulence: 0.64,
      breathingFrequency: 0.72,
      dampingLambda: 3.4,
      voiceFontFamily: '"Orbitron", sans-serif',
      voiceWaveStyle: 'orbital',
      voiceWaveAmplitude: 0.68,
      voiceEchoDriftSpeed: 0.48,
    },
    chaos: {
      label: 'Prismatic Entropy',
      primaryHex: '#ec4899',
      secondaryHex: '#eab308',
      ambientHex: '#240217',
      fogHex: '#18020e',
      geometryScale: 1.28,
      geometryMorphDepth: 0.92,
      orbitalVelocity: 2.2,
      motionTurbulence: 1.8,
      breathingFrequency: 2.1,
      dampingLambda: 7.5,
      voiceFontFamily: '"Fira Code", monospace',
      voiceWaveStyle: 'kinetic',
      voiceWaveAmplitude: 0.96,
      voiceEchoDriftSpeed: 1.12,
    },
    creative: {
      label: 'Creative Synapse',
      primaryHex: '#c084fc',
      secondaryHex: '#00f2ff',
      ambientHex: '#150826',
      fogHex: '#0d0517',
      geometryScale: 1.08,
      geometryMorphDepth: 0.48,
      orbitalVelocity: 1.12,
      motionTurbulence: 0.72,
      breathingFrequency: 0.95,
      dampingLambda: 4.0,
      voiceFontFamily: '"Orbitron", sans-serif',
      voiceWaveStyle: 'orbital',
      voiceWaveAmplitude: 0.72,
      voiceEchoDriftSpeed: 0.62,
    },
    cyberpunk: {
      label: 'Cybernetic Matrix',
      primaryHex: '#00f3ff',
      secondaryHex: '#ff007f',
      ambientHex: '#180028',
      fogHex: '#0a0014',
      geometryScale: 1.18,
      geometryMorphDepth: 0.68,
      orbitalVelocity: 1.58,
      motionTurbulence: 1.04,
      breathingFrequency: 1.4,
      dampingLambda: 5.8,
      voiceFontFamily: '"Fira Code", monospace',
      voiceWaveStyle: 'kinetic',
      voiceWaveAmplitude: 0.84,
      voiceEchoDriftSpeed: 0.78,
    },
    'in-session': {
      label: 'Focused Session',
      primaryHex: '#3b82f6',
      secondaryHex: '#38bdf8',
      ambientHex: '#050a1a',
      fogHex: '#02050b',
      geometryScale: 0.98,
      geometryMorphDepth: 0.24,
      orbitalVelocity: 0.68,
      motionTurbulence: 0.28,
      breathingFrequency: 0.62,
      dampingLambda: 3.6,
      voiceFontFamily: '"JetBrains Mono", monospace',
      voiceWaveStyle: 'harmonic',
      voiceWaveAmplitude: 0.48,
      voiceEchoDriftSpeed: 0.42,
    },
  };

  const base = baseProfiles[sentiment] || baseProfiles.analytical;

  // Tone & continuous valence/arousal modulation
  const arousalScale = 0.76 + clampedArousal * 0.56;
  const valenceCalmFactor = clampedValence > 0.45 ? 0.9 : clampedValence < -0.35 ? 1.18 : 1.0;
  const toneVelocityMod = isUrgentTone ? 1.24 : isCalmTone ? 0.76 : 1.0;

  let voiceWaveStyle = base.voiceWaveStyle;
  if (isUrgentTone) voiceWaveStyle = 'pulse';
  else if (isCalmTone && sentiment !== 'alarm') voiceWaveStyle = 'laminar';
  else if (isEtherealTone) voiceWaveStyle = 'orbital';

  return {
    sentiment,
    ...base,
    geometryScale: Number((base.geometryScale * (0.94 + clampedArousal * 0.14)).toFixed(3)),
    geometryMorphDepth: Number(
      Math.min(1.0, base.geometryMorphDepth * arousalScale * valenceCalmFactor).toFixed(3)
    ),
    orbitalVelocity: Number((base.orbitalVelocity * arousalScale * toneVelocityMod).toFixed(3)),
    motionTurbulence: Number(
      Math.min(2.2, base.motionTurbulence * arousalScale * valenceCalmFactor).toFixed(3)
    ),
    breathingFrequency: Number((base.breathingFrequency * (0.85 + clampedArousal * 0.35)).toFixed(3)),
    voiceWaveStyle,
    voiceWaveAmplitude: Number(Math.min(1.0, base.voiceWaveAmplitude * (0.82 + clampedArousal * 0.35)).toFixed(3)),
    voiceEchoDriftSpeed: Number((base.voiceEchoDriftSpeed * toneVelocityMod).toFixed(3)),
  };
}

function resolveChannel(stage: ParsedCommandStage): CliRouteChannel {
  if (stage.category === 'file_navigation') return 'vfs_navigation';
  if (stage.category === 'ai_dialogue') return 'ai_dialogue';
  if (VISUAL_ENV_COMMANDS.has(stage.canonicalCommand)) return 'visual_environment';
  if (stage.category === 'system_function') return 'system_function';
  return 'subsystem_bridge';
}

function buildDirectiveForStage(
  stage: ParsedCommandStage,
  channel: CliRouteChannel,
  env: Partial<EnvironmentState>
): { directive: VisualRenderDirective; targetSinks: RendererSinkTarget[] } {
  const cmd = stage.canonicalCommand;
  const arg0 = (stage.args[0] || '').toLowerCase();
  const sinks = new Set<RendererSinkTarget>(['VisualOutputBus', 'VisualRenderer3D']);

  const directive: VisualRenderDirective = {
    channel,
    accentHex: CHANNEL_ACCENT[channel] || env.primaryColor || '#00f2ff',
    pulseIntensity: 0.45,
  };

  if (channel === 'vfs_navigation') {
    sinks.add('VirtualFileSystem');
    directive.pulseIntensity = 0.55;
    if (cmd === 'ls' || cmd === 'find' || cmd === 'grep') {
      directive.fileVisual = { action: 'list', path: stage.args[0] };
    } else if (cmd === 'tree') {
      directive.fileVisual = { action: 'tree', path: stage.args[0] };
    } else if (cmd === 'cd' || cmd === 'pwd') {
      directive.fileVisual = { action: 'navigate', path: stage.args[0] };
    } else if (['cat', 'view', 'head', 'tail', 'preview', 'stat'].includes(cmd)) {
      directive.fileVisual = {
        action: arg0 === 'clear' || arg0 === 'off' ? 'clear' : 'preview',
        path: stage.args[0],
      };
      directive.pulseIntensity = 0.72;
    } else if (['zip', 'unzip', 'mountzip'].includes(cmd)) {
      directive.fileVisual = { action: 'archive', path: stage.args[0] };
      directive.pulseIntensity = 0.78;
    } else {
      directive.fileVisual = { action: 'write', path: stage.args[0] };
      directive.pulseIntensity = 0.68;
    }
  } else if (channel === 'visual_environment') {
    sinks.add('NeuralityEngine');
    directive.pulseIntensity = 0.85;
    if ((cmd === 'render' || cmd === 'topology') && VALID_TOPOLOGIES.has(arg0 as TopologyType)) {
      directive.geometryTarget = { topology: arg0 as TopologyType, scalePulse: 1.18 };
    } else if (cmd === 'humandroid' || cmd === 'avatar' || cmd === 'embodiment') {
      directive.geometryTarget = { topology: 'humandroid', scalePulse: 1.15 };
      directive.voiceVisual = { mode: arg0 === 'voice' || arg0 === 'speak' ? 'speak' : 'ambient' };
    } else if (cmd === 'sentiment' && VALID_SENTIMENTS.has(arg0 as SentimentType)) {
      directive.paletteShift = { sentiment: arg0 as SentimentType };
    } else if (cmd === 'color' && stage.args[0]) {
      directive.paletteShift = { primaryHex: stage.args[0], secondaryHex: stage.args[1] };
    } else if (cmd === 'burst' || cmd === 'calm' || cmd === 'shatter') {
      directive.motionProfile = { impulse: cmd };
      directive.pulseIntensity = cmd === 'calm' ? 0.35 : 1.0;
    } else if (cmd === 'speed' && !Number.isNaN(Number(arg0))) {
      directive.motionProfile = { speed: Number(arg0) };
    } else if (cmd === 'gravity' && !Number.isNaN(Number(arg0))) {
      directive.motionProfile = { gravity: Number(arg0) };
    } else if (cmd === 'turbulence' && !Number.isNaN(Number(arg0))) {
      directive.motionProfile = { turbulence: Number(arg0) };
    } else if (cmd === 'canvas') {
      directive.uiMode = arg0 === 'off' ? 'terminal_only' : 'pure_canvas';
    }
  } else if (channel === 'ai_dialogue') {
    sinks.add('NeuralityEngine');
    sinks.add('AudioVoiceService');
    directive.pulseIntensity = 0.82;
    directive.voiceVisual = { mode: 'speak' };
  } else if (VOICE_COMMANDS.has(cmd)) {
    sinks.add('AudioVoiceService');
    directive.pulseIntensity = 0.7;
    directive.voiceVisual = {
      mode: cmd === 'mic' || cmd === 'listen' ? 'listen' : cmd === 'ambient' || cmd === 'harmonic' ? 'ambient' : 'speak',
    };
  } else if (['sh', 'bash', 'run', 'exec', 'source'].includes(cmd) || Boolean(stage.executablePath)) {
    sinks.add('VirtualFileSystem');
    sinks.add('SystemSubsystems');
    sinks.add('AudioVoiceService');
    directive.fileVisual = { action: 'preview', path: stage.executablePath || stage.args[0] };
    directive.pulseIntensity = 0.82;
    directive.voiceVisual = { mode: 'speak' };
  } else {
    sinks.add('SystemSubsystems');
    if (
      [
        'search',
        'gsearch',
        'connectors',
        'connect',
        'workspace',
        'google',
        'gsuite',
        'gmail',
        'calendar',
        'contacts',
        'tasks',
        'docs',
        'sheets',
        'slides',
        'forms',
        'classroom',
      ].includes(cmd)
    ) {
      directive.pulseIntensity = 0.76;
    } else if (cmd === 'hub' || cmd === 'nav' || cmd === 'features') {
      directive.pulseIntensity = 0.65;
    } else if (cmd === 'ui' || cmd === 'hud') {
      directive.uiMode = arg0 === 'full' || arg0 === 'window' ? 'expanded' : 'terminal_only';
    }
  }

  return { directive, targetSinks: Array.from(sinks) };
}

export interface CommandVoiceResponsePlan {
  shouldSpeak: boolean;
  spokenText: string;
  preserveManualVisuals: boolean;
}

const SELF_VOICING_COMMANDS = new Set([
  'gemini',
  'ai',
  'ask',
  'ollama',
  'speak',
  'voice',
  'inspect',
  'diagnostics',
  'unlock',
]);

const SILENT_UTILITY_COMMANDS = new Set(['clear', 'cls']);

const MANUAL_VISUAL_COMMANDS = new Set([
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
  'canvas',
  'hypercube',
  'entropy',
  'humandroid',
  'avatar',
  'embodiment',
]);

/**
 * Generates a concise AI voice activation plan whenever a terminal command executes,
 * ensuring terminal actions visibly shift the renderer and trigger spoken AI responses
 * without double-speaking commands that already vocalize custom replies.
 */
export function resolveCommandVoiceResponse(
  stage: ParsedCommandStage | undefined,
  status: 'success' | 'error' = 'success',
  outputExcerpt = ''
): CommandVoiceResponsePlan {
  if (!stage) {
    return { shouldSpeak: false, spokenText: '', preserveManualVisuals: false };
  }
  const cmd = stage.canonicalCommand;
  const sub = (stage.args[0] || '').toLowerCase();

  if (SELF_VOICING_COMMANDS.has(cmd) || SILENT_UTILITY_COMMANDS.has(cmd)) {
    return { shouldSpeak: false, spokenText: '', preserveManualVisuals: false };
  }
  if (cmd === 'neurality' && (sub === 'analyze' || sub === 'status')) {
    return { shouldSpeak: sub === 'status', spokenText: 'Neural sentiment telemetry synced.', preserveManualVisuals: true };
  }
  if ((cmd === 'voicesync' || cmd === 'vsync') && sub === 'test') {
    return { shouldSpeak: false, spokenText: '', preserveManualVisuals: false };
  }
  if ((cmd === 'humandroid' || cmd === 'avatar' || cmd === 'embodiment') && (sub === 'voice' || sub === 'speak')) {
    return { shouldSpeak: false, spokenText: '', preserveManualVisuals: true };
  }

  const preserveManualVisuals = MANUAL_VISUAL_COMMANDS.has(cmd);

  if (status === 'error') {
    return {
      shouldSpeak: true,
      spokenText: `Command ${cmd} reported an error.`,
      preserveManualVisuals: true,
    };
  }

  if (stage.category === 'subsystem' && !stage.executablePath && !['satcom', 'swarm', 'arbitrage', 'mcp', 'git', 'singularity', 'quine', 'stagehand', 'gh', 'github', 'evolution', 'evolve', 'showcase', 'memory', 'adopt', 'framework', 'autocompile', 'openwrt', 'gateway', 'ssh', 'netsec', 'kali', 'tailscale', 'youtube', 'music', 'd3', 'top', 'telemetry', 'lifecycle', 'living', 'pulse', 'shed', 'boot', 'hub', 'hidden', 'features', 'search', 'workspace', 'connectors', '963', 'ambient', 'harmonic', 'entropy', 'plugins', 'drivers', 'registry', 'vgs', 'atc', 'logs', 'transcribe', 'voicelive', 'live', 'palette'].includes(cmd)) {
    // Unknown commands fell through to Gemini chat which handles its own voice reply
    return { shouldSpeak: false, spokenText: '', preserveManualVisuals: false };
  }

  let spokenText = `${cmd} command complete.`;
  if (cmd === 'render' || cmd === 'topology') {
    spokenText = sub ? `Topology shifted to ${sub.replace(/_/g, ' ')}.` : 'Three-dimensional topology updated.';
  } else if (cmd === 'sentiment') {
    spokenText = sub ? `Sentiment palette shifted to ${sub}.` : 'Sentiment parameters updated.';
  } else if (cmd === 'color') {
    spokenText = 'Custom chromatic spectrum applied to visual renderer.';
  } else if (cmd === 'calm') {
    spokenText = 'Harmonic stasis engaged. Visual particles settled.';
  } else if (cmd === 'burst') {
    spokenText = 'Particle supernova shockwave triggered.';
  } else if (cmd === 'shatter') {
    spokenText = 'High-frequency chaos dispersion engaged.';
  } else if (cmd === 'ls' || cmd === 'll' || cmd === 'la') {
    spokenText = sub ? `Listed files in ${sub}.` : 'Directory contents listed in view.';
  } else if (cmd === 'cd') {
    spokenText = sub ? `Navigated to ${sub}.` : 'Changed working directory.';
  } else if (cmd === 'cat' || cmd === 'view' || cmd === 'head' || cmd === 'tail' || cmd === 'preview') {
    spokenText = sub ? `Displaying ${sub} in visual preview.` : 'File contents displayed.';
  } else if (cmd === 'tree') {
    spokenText = 'Virtual filesystem tree mapped.';
  } else if (cmd === 'chmod') {
    spokenText = 'File access permissions updated.';
  } else if (cmd === 'sh' || cmd === 'bash' || cmd === 'run' || cmd === 'exec' || cmd === 'source' || stage.executablePath) {
    const targetName = (stage.executablePath || stage.args[0] || cmd).split('/').pop() || cmd;
    spokenText = `Executed ${targetName} across workspace subsystems.`;
  } else if (cmd === 'stagehand') {
    spokenText = sub ? `Stagehand ${sub} action executed.` : 'Stagehand autonomous control online.';
  } else if (cmd === 'humandroid' || cmd === 'avatar' || cmd === 'embodiment') {
    spokenText = sub === 'focus' ? 'Viewport centered on evolving Humandroid avatar.' : 'Humandroid embodiment synchronized.';
  } else if (cmd === 'evolution' || cmd === 'evolve') {
    spokenText = 'Co-evolution latency and visual regulation updated.';
  } else if (cmd === 'gh' || cmd === 'github') {
    spokenText = 'GitHub repository ecosystem synchronized.';
  } else if (cmd === 'memory') {
    spokenText = 'Persistent memory vault accessed.';
  } else if (cmd === 'framework' || cmd === 'adopt') {
    spokenText = 'Adaptive hardware and project context calibrated.';
  } else if (cmd === 'autocompile') {
    spokenText = 'Portable autocompile application bundle generated.';
  } else if (cmd === 'hub' || cmd === 'hidden' || cmd === 'features') {
    spokenText = 'Interactive subsystem hub surfaced in terminal.';
  } else if (cmd === 'entropy') {
    spokenText = 'Quantum entropy distortion engine active.';
  } else if (cmd === 'plugins') {
    spokenText = 'Extension plugin manager toggled.';
  } else if (cmd === 'drivers') {
    spokenText = 'Hardware drivers matrix toggled.';
  } else if (cmd === 'registry') {
    spokenText = 'Sovereign registry editor toggled.';
  } else if (cmd === 'vgs') {
    spokenText = 'Visual graphics storage explorer toggled.';
  } else if (cmd === 'atc') {
    spokenText = 'Air traffic and communications telemetry toggled.';
  } else if (cmd === 'logs') {
    spokenText = 'System audit log viewer toggled.';
  } else if (cmd === 'transcribe') {
    spokenText = 'Audio transcription studio toggled.';
  } else if (cmd === 'voicelive' || cmd === 'live') {
    spokenText = 'Gemini live voice enclave toggled.';
  } else if (cmd === 'palette') {
    spokenText = 'Command spotlight palette toggled.';
  } else if (outputExcerpt) {
    const firstClean = outputExcerpt.replace(/[\[\]#*`=_]/g, ' ').replace(/\s+/g, ' ').trim();
    if (firstClean.length >= 8 && firstClean.length <= 90) {
      spokenText = firstClean;
    }
  }

  return {
    shouldSpeak: true,
    spokenText,
    preserveManualVisuals,
  };
}

export function resolveCommandRoute(
  rawInput: string,
  cwd: string,
  env: Partial<EnvironmentState> = {}
): { sequence: ParsedCommandSequence; record: CommandRouteRecord | null } {
  const sequence = parseCommandLine(rawInput);
  const firstPipeline = sequence.pipelines[0];
  const primaryStage = firstPipeline?.stages[0];

  if (!primaryStage) {
    return { sequence, record: null };
  }

  const channel = resolveChannel(primaryStage);
  const { directive, targetSinks } = buildDirectiveForStage(primaryStage, channel, env);

  const record: CommandRouteRecord = {
    id: `rte-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    rawInput: rawInput.trim(),
    canonicalCommand: primaryStage.canonicalCommand,
    category: primaryStage.category,
    channel,
    stagesCount: firstPipeline.stages.length,
    isPiped: firstPipeline.isPiped,
    hasRedirect: firstPipeline.stages.some((s) => Boolean(s.redirect)),
    cwd,
    targetSinks,
    directive,
    timestamp: Date.now(),
  };

  return { sequence, record };
}

type RouteListener = (record: CommandRouteRecord, history: CommandRouteRecord[]) => void;

class CommandRoutingEngine {
  private history: CommandRouteRecord[] = [];
  private listeners: Set<RouteListener> = new Set();
  private totalRouted = 0;

  public routeAndDispatch(
    rawInput: string,
    cwd: string,
    env: Partial<EnvironmentState> = {}
  ): CommandRouteRecord | null {
    const { record } = resolveCommandRoute(rawInput, cwd, env);
    if (!record) return null;

    this.totalRouted += 1;
    this.history = [record, ...this.history].slice(0, 24);

    this.listeners.forEach((cb) => {
      try {
        cb(record, this.history);
      } catch (err) {
        console.error('CommandRoutingEngine listener error:', err);
      }
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:command-routed', { detail: record }));
    }

    return record;
  }

  public getLastRoute(): CommandRouteRecord | null {
    return this.history[0] || null;
  }

  public getRecentRoutes(limit = 8): CommandRouteRecord[] {
    return this.history.slice(0, limit);
  }

  public getStats(): {
    totalRouted: number;
    byChannel: Record<CliRouteChannel, number>;
    lastRoute: CommandRouteRecord | null;
  } {
    const byChannel: Record<CliRouteChannel, number> = {
      vfs_navigation: 0,
      visual_environment: 0,
      system_function: 0,
      ai_dialogue: 0,
      subsystem_bridge: 0,
    };
    this.history.forEach((r) => {
      byChannel[r.channel] = (byChannel[r.channel] || 0) + 1;
    });
    return {
      totalRouted: this.totalRouted,
      byChannel,
      lastRoute: this.history[0] || null,
    };
  }

  public subscribe(listener: RouteListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public formatArchitectureSummary(): string {
    const stats = this.getStats();
    const recent = this.getRecentRoutes(5)
      .map(
        (r) =>
          `  ${r.canonicalCommand.padEnd(12)} -> [${r.channel}] -> ${r.targetSinks.join(' + ')}`
      )
      .join('\n');

    return [
      'COMMAND-TO-RENDERER INPUT ROUTING ARCHITECTURE',
      '  [1] Core CLI Prompt Bar (Primary Exclusive Input)',
      '   ↓  commandParser.parseCommandLine() [quotes, pipes |, chains &&, redirects >]',
      '  [2] CommandRoutingEngine.routeAndDispatch()',
      '   ├─ vfs_navigation     -> VirtualFileSystem + 3D File Preview + VisualOutputBus',
      '   ├─ visual_environment -> NeuralityEngine + SentimentRenderProfile + VisualRenderer3D',
      '   ├─ ai_dialogue        -> Gemini/NeuralSelfie + Dynamic Background Voice Layer',
      '   ├─ system_function    -> Boot / Telemetry / Heartbeat / Diagnostics / UI Mode',
      '   └─ subsystem_bridge   -> ADB / ZIP / YouTube / NetSec / Swarm / Device Modules',
      `  Total Routed Commands: ${stats.totalRouted}`,
      recent ? `Recent Routes:\n${recent}` : '  (No commands routed yet)',
    ].join('\n');
  }
}

export const commandRoutingEngine = new CommandRoutingEngine();
