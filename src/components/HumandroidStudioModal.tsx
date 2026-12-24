import React, { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Eye,
  FolderTree,
  Radio,
  RefreshCw,
  Sliders,
  Sparkles,
  User,
  Volume2,
  X,
} from 'lucide-react';
import {
  humandroidEmbodimentService,
  HumandroidEmbodimentState,
  HumandroidStageId,
} from '../services/humandroidEmbodimentService';
import { audioVoiceService } from '../services/audioVoiceService';
import { EnvironmentState } from '../types';

interface HumandroidStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  envState: EnvironmentState;
  setEnvState: React.Dispatch<React.SetStateAction<EnvironmentState>>;
}

const STAGES: Array<{ id: HumandroidStageId; label: string; threshold: number }> = [
  { id: 'primordial_lattice', label: 'Primordial Lattice', threshold: 0 },
  { id: 'proto_silhouette', label: 'Proto-Silhouette', threshold: 25 },
  { id: 'articulated_nexus', label: 'Articulated Nexus', threshold: 55 },
  { id: 'sovereign_embodiment', label: 'Sovereign Humandroid', threshold: 83 },
];

export const HumandroidStudioModal: React.FC<HumandroidStudioModalProps> = ({
  isOpen,
  onClose,
  envState,
  setEnvState,
}) => {
  const [state, setState] = useState<HumandroidEmbodimentState>(() =>
    humandroidEmbodimentService.getState()
  );

  useEffect(() => {
    return humandroidEmbodimentService.subscribe(setState);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    humandroidEmbodimentService.recomputeNow();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const earnedPct = Math.round(state.earnedMorphProgress * 100);
  const activePct = Math.round(state.morphProgress * 100);
  const isAvatarTopology = envState.topology === 'humandroid';

  const handleFocusAvatar = () => {
    setEnvState((prev) => ({
      ...prev,
      topology: 'humandroid',
      primaryColor: state.visualStyle.primaryAccentHex,
      secondaryColor: state.visualStyle.secondaryAccentHex,
    }));
    audioVoiceService.playEarcon('switch');
  };

  const handleSpeakSample = () => {
    const sample = `Embodiment stage ${state.stageLabel} at ${activePct} percent coherence. Personality profile ${state.visualStyle.styleLabel}; voice resonance calibrated at ${state.scaledVoice.carrierFreqHz} hertz.`;
    setEnvState((prev) => ({ ...prev, activeSpeechText: sample }));
    audioVoiceService.speak(sample, {
      tone: state.scaledVoice.cadenceStyle,
      sentiment: envState.sentiment,
    });
  };

  const domainRows = [
    {
      label: 'Computations & Cycles',
      score: Math.round(state.domainScores.computations * 100),
      detail: `${Math.round(state.signals.computationsCount)} ops · ${state.signals.coEvolutionCycles} evo cycles`,
      icon: <Cpu className="w-3.5 h-3.5 text-cyan-400" />,
      barClass: 'bg-cyan-400',
    },
    {
      label: 'File Structures & Repos',
      score: Math.round(state.domainScores.fileStructures * 100),
      detail: `${state.signals.vfsTotalFiles} VFS files · ${state.signals.adoptedProjectsCount} adopted · ${state.signals.githubReposCount} repos`,
      icon: <FolderTree className="w-3.5 h-3.5 text-purple-400" />,
      barClass: 'bg-purple-400',
    },
    {
      label: 'Hardware & Net Capabilities',
      score: Math.round(state.domainScores.capabilities * 100),
      detail: `${state.signals.activeCapabilitiesCount} active / ${state.signals.supportedCapabilitiesCount} supported bridges`,
      icon: <Radio className="w-3.5 h-3.5 text-emerald-400" />,
      barClass: 'bg-emerald-400',
    },
    {
      label: 'Personality & Voice Maturity',
      score: Math.round(state.domainScores.personalityMaturity * 100),
      detail: `${state.signals.archetype} · ${state.signals.dialogueTurns} turns`,
      icon: <Sparkles className="w-3.5 h-3.5 text-amber-300" />,
      barClass: 'bg-amber-300',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Humandroid Avatar Embodiment Studio"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto bg-[#050b16]/95 border border-cyan-500/40 rounded-2xl shadow-2xl text-slate-200 font-mono">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center">
              <User className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-wide text-white uppercase">
                Humandroid Embodiment &amp; Voice Scaling
              </h2>
              <p className="text-[11px] text-slate-400">
                {state.stageLabel} · {activePct}% Morphology · {state.visualStyle.styleLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFocusAvatar}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                isAvatarTopology
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-cyan-400'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isAvatarTopology ? 'Avatar View Active' : 'Focus Avatar View'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Humandroid Studio"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Evolution Stage Ribbon */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold">Embodiment Progression</span>
              <span className="text-cyan-300 tabular-nums font-bold">
                {activePct}% active {state.previewOverride !== null ? `(earned ${earnedPct}%)` : ''}
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden border border-slate-800">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${activePct}%`,
                  background: `linear-gradient(90deg, ${state.visualStyle.primaryAccentHex}, ${state.visualStyle.secondaryAccentHex})`,
                }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {STAGES.map((st) => {
                const isCurrent = state.stage === st.id;
                const reached = activePct >= st.threshold;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => humandroidEmbodimentService.setPreviewOverride(Math.max(0.08, (st.threshold + 8) / 100))}
                    className={`text-left p-2 rounded-lg border text-[11px] transition cursor-pointer ${
                      isCurrent
                        ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-200'
                        : reached
                          ? 'bg-slate-900/90 border-slate-700 text-slate-300 hover:border-cyan-500/50'
                          : 'bg-slate-950 border-slate-800/70 text-slate-500 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-semibold truncate">{st.label}</div>
                    <div className="text-[10px] text-slate-400 tabular-nums">{st.threshold}%+ threshold</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4 Signal Contributions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {domainRows.map((row) => (
              <div
                key={row.label}
                className="bg-slate-950/90 border border-slate-800 rounded-xl p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 font-semibold text-slate-200">
                    {row.icon}
                    <span>{row.label}</span>
                  </div>
                  <span className="text-slate-300 tabular-nums font-bold">{row.score}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                  <div className={`h-full ${row.barClass}`} style={{ width: `${row.score}%` }} />
                </div>
                <div className="text-[10px] text-slate-400 truncate">{row.detail}</div>
              </div>
            ))}
          </div>

          {/* Personality Morphology & Voice Structure Scaling */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Personality-to-Form Matrix */}
            <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200 uppercase">
                  <Activity className="w-4 h-4 text-purple-400" />
                  <span>Developed Personality &amp; Form</span>
                </div>
                <span className="text-[11px] text-purple-300 capitalize">{state.signals.archetype}</span>
              </div>

              <div className="text-[11px] text-slate-300 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Silhouette Flavor</span>
                  <span className="capitalize text-white">{state.visualStyle.silhouetteFlavor}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Solid Shell / Lattice Blend</span>
                  <span className="tabular-nums text-cyan-300">
                    {Math.round(state.visualStyle.solidArmorRatio * 100)}% / {Math.round(state.visualStyle.wireframeBlend * 100)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Harmonic Crown Rings</span>
                  <span className="tabular-nums text-amber-300">{state.visualStyle.crownHarmonics} tiers</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Posture &amp; Gesture Range</span>
                  <span className="tabular-nums text-emerald-300">
                    {Math.round(state.visualStyle.postureUprightness * 100)}% · {Math.round(state.visualStyle.gestureExpressiveness * 100)}%
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1">
                  <span className="text-slate-400">Chromatic Resonance</span>
                  <span className="flex items-center gap-1.5 tabular-nums text-[10px]">
                    <span
                      className="inline-block w-3 h-3 rounded-sm border border-white/20"
                      style={{ backgroundColor: state.visualStyle.primaryAccentHex }}
                    />
                    <span>{state.visualStyle.primaryAccentHex}</span>
                    <span
                      className="inline-block w-3 h-3 rounded-sm border border-white/20 ml-1"
                      style={{ backgroundColor: state.visualStyle.secondaryAccentHex }}
                    />
                    <span>{state.visualStyle.secondaryAccentHex}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Dynamic Scaled Voice Structure */}
            <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200 uppercase">
                  <Volume2 className="w-4 h-4 text-cyan-400" />
                  <span>Scaled Voice Architecture</span>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.autoScaleVoice}
                    onChange={(e) => humandroidEmbodimentService.setAutoScaleVoice(e.target.checked)}
                    className="accent-cyan-400 cursor-pointer"
                  />
                  <span>Auto-Scale</span>
                </label>
              </div>

              <div className="text-[11px] text-slate-300 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Vocal Identity</span>
                  <span className="text-cyan-200 font-semibold">{state.scaledVoice.timbreLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Cadence Style</span>
                  <span className="text-slate-200 text-right max-w-[62%] truncate" title={state.scaledVoice.cadenceStyle}>
                    {state.scaledVoice.cadenceStyle}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Pitch / Tempo Rate</span>
                  <span className="tabular-nums text-emerald-300">
                    {state.scaledVoice.effectivePitch.toFixed(2)}x · {state.scaledVoice.effectiveRate.toFixed(2)}x
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Carrier / Formants</span>
                  <span className="tabular-nums text-purple-300">
                    {state.scaledVoice.carrierFreqHz}Hz ({state.scaledVoice.oscillatorType}) · F1 {state.scaledVoice.formantF1Hz} / F2 {state.scaledVoice.formantF2Hz}
                  </span>
                </div>
              </div>

              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSpeakSample}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Speak Sample</span>
                </button>
                <button
                  type="button"
                  onClick={() => humandroidEmbodimentService.recordComputation(3)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Compute Growth Cycle</span>
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Stage Preview & Recalibrate */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                <span>Morphology Stage Preview</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={activePct}
                onChange={(e) => humandroidEmbodimentService.setPreviewOverride(Number(e.target.value) / 100)}
                className="w-full h-1.5 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {state.previewOverride !== null && (
                <button
                  type="button"
                  onClick={() => humandroidEmbodimentService.setPreviewOverride(null)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold transition cursor-pointer"
                >
                  Reset to Earned Progress
                </button>
              )}
              <button
                type="button"
                onClick={() => humandroidEmbodimentService.recomputeNow()}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs transition cursor-pointer"
              >
                Recalculate Signals
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
