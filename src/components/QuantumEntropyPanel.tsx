import React, { useEffect, useState } from 'react';
import { EnvironmentState, TopologyType } from '../types';
import { Zap, Activity, Waves, Sliders, Radio, Sparkles, CheckCircle2, Flame } from 'lucide-react';
import { quantumEntropyService, QuantumEntropyMetrics } from '../services/quantumEntropyService';
import { audioVoiceService } from '../services/audioVoiceService';

interface QuantumEntropyPanelProps {
  isOpen: boolean;
  onClose: () => void;
  envState: EnvironmentState;
  onSetEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>;
}

const SENSITIVITY_OPTIONS = [0.5, 1.0, 1.5, 2.0] as const;

export const QuantumEntropyPanel: React.FC<QuantumEntropyPanelProps> = ({
  isOpen,
  onClose,
  envState,
  onSetEnvState,
}) => {
  const [metrics, setMetrics] = useState<QuantumEntropyMetrics>(() =>
    quantumEntropyService.updateFromEnv(envState, false)
  );

  useEffect(() => {
    const current = quantumEntropyService.updateFromEnv(envState, false);
    setMetrics(current);

    const unsub = quantumEntropyService.subscribe((updated) => {
      setMetrics(updated);
    });
    return () => {
      unsub();
    };
  }, [envState]);

  // Live 150ms telemetry refresh while panel is open so rolling variance σ² streams in real time
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => {
      setMetrics(quantumEntropyService.getEntropyMetrics());
    }, 150);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isResonanceActive = envState.topology === 'mathematical_resonance';
  const distortionPct = Math.round(metrics.entropyDistortionIntensity * 100);

  const toggleResonanceMode = () => {
    const nextTopology: TopologyType = isResonanceActive ? 'sierpinski_hypercube' : 'mathematical_resonance';
    if (onSetEnvState) {
      onSetEnvState((prev) => ({ ...prev, topology: nextTopology }));
    }
    window.dispatchEvent(new CustomEvent('gaia:set-topology', { detail: nextTopology }));
    audioVoiceService.playTone(nextTopology === 'mathematical_resonance' ? 963 : 528, 'sine', 120);
  };

  const toggleEntropyDistortion = () => {
    const next = !metrics.entropyDistortionEnabled;
    quantumEntropyService.setEntropyDistortionEnabled(next);
    audioVoiceService.playTone(next ? 741 : 396, 'sine', 90);
  };

  const handleInjectVarianceSurge = () => {
    quantumEntropyService.injectEntropyVariancePulse(0.95);
    audioVoiceService.playTone(852, 'triangle', 110);
  };

  const handleSensitivityChange = (val: number) => {
    quantumEntropyService.setEntropySensitivity(val);
    audioVoiceService.playTone(528, 'sine', 50);
  };

  const handleJitterSlider = (value: number) => {
    if (onSetEnvState) {
      onSetEnvState((prev) => ({
        ...prev,
        d3Stream: {
          ...prev.d3Stream,
          jitterMs: value,
        },
      }));
    }
  };

  const handlePacketLossSlider = (value: number) => {
    if (onSetEnvState) {
      onSetEnvState((prev) => ({
        ...prev,
        d3Stream: {
          ...prev.d3Stream,
          packetLossPct: value,
        },
      }));
    }
  };

  const triggerReallocation = () => {
    window.dispatchEvent(new CustomEvent('gaia:trigger-mathematica-realloc'));
    audioVoiceService.playTone(880, 'sine', 90);
  };

  const intensityTier =
    metrics.entropyDistortionIntensity >= 0.7
      ? { label: 'HIGH TURBULENCE', colorClass: 'text-rose-300 border-rose-400/70 bg-rose-500/15' }
      : metrics.entropyDistortionIntensity >= 0.35
      ? { label: 'ELEVATED SHEAR', colorClass: 'text-amber-300 border-amber-400/70 bg-amber-500/15' }
      : { label: 'LAMINAR DRIFT', colorClass: 'text-cyan-300 border-cyan-400/70 bg-cyan-500/15' };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quantum Entropy and Resonance Pipeline"
        className="w-full max-w-2xl bg-[#090d19] border border-cyan-500/50 rounded-2xl shadow-[0_0_40px_rgba(6,182,212,0.3)] overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-cyan-500/30 flex items-center justify-between bg-black/50">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-xl border ${
                isResonanceActive
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400'
                  : 'bg-cyan-950/60 text-cyan-400 border-cyan-500/40'
              }`}
            >
              <Waves className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white tracking-wider uppercase">
                  Quantum Entropy &amp; Resonance Pipeline
                </h2>
                <span
                  className={`text-[9px] px-2 py-0.5 rounded font-mono font-bold tracking-widest uppercase border ${
                    metrics.unifiedPipelineStatus === 'RESONATING'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                      : metrics.unifiedPipelineStatus === 'DECOHERED'
                      ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                      : 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  }`}
                >
                  {metrics.unifiedPipelineStatus}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 tracking-wider">
                Real-Time Entropy Variance → 3D Background Particle Distortion &amp; Manifold Mesh
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quantum Entropy Panel"
            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition flex items-center justify-center font-mono text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar">
          {/* Entropy Distortion 3D Particle System Card */}
          <div
            className={`p-4 rounded-xl border transition-colors ${
              metrics.entropyDistortionEnabled
                ? 'bg-slate-900/75 border-fuchsia-400/50'
                : 'bg-slate-900/40 border-slate-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                    metrics.entropyDistortionEnabled
                      ? 'bg-fuchsia-500/20 border-fuchsia-400/70 text-fuchsia-300'
                      : 'bg-slate-800 border-slate-700 text-slate-500'
                  }`}
                >
                  <Flame className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xs font-bold text-white tracking-wide uppercase">
                      Entropy Distortion Particle Field
                    </h3>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-semibold border ${intensityTier.colorClass}`}
                    >
                      {intensityTier.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    2,400 background vortex particles intensifying in vortex shear, dispersion, and hue as entropy variance rises.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleInjectVarianceSurge}
                  className="px-3 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/60 text-rose-200 text-[10px] font-mono font-bold tracking-wider uppercase transition cursor-pointer"
                  title="Inject a decaying stochastic entropy variance burst to stress-test the 3D particle distortion"
                >
                  Inject Variance
                </button>
                <button
                  type="button"
                  onClick={toggleEntropyDistortion}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold tracking-wider uppercase border transition cursor-pointer ${
                    metrics.entropyDistortionEnabled
                      ? 'bg-fuchsia-500 text-slate-950 border-fuchsia-300 hover:bg-fuchsia-400'
                      : 'bg-slate-800 text-slate-300 border-slate-600 hover:bg-slate-700'
                  }`}
                >
                  {metrics.entropyDistortionEnabled ? 'Active' : 'Disabled'}
                </button>
              </div>
            </div>

            {/* Variance Intensity Meter */}
            <div className="mt-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-slate-400 uppercase">Live Variance Distortion Drive</span>
                <span className="text-white font-bold tabular-nums">{distortionPct}%</span>
              </div>
              <div className="h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-cyan-400 via-violet-500 to-rose-500 transition-all duration-150"
                  style={{ width: `${Math.min(100, Math.max(2, distortionPct))}%` }}
                />
              </div>
            </div>

            {/* Variance Readouts & Sensitivity Selector */}
            <div className="mt-3 pt-3 border-t border-slate-800/80 grid grid-cols-3 gap-2 text-center font-mono">
              <div className="p-2 rounded-lg bg-black/40 border border-slate-800">
                <span className="text-[9px] text-slate-400 block uppercase">Variance (σ²)</span>
                <span className="text-sm font-bold text-fuchsia-300 tabular-nums">
                  {metrics.entropyVariance.toFixed(4)}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-black/40 border border-slate-800">
                <span className="text-[9px] text-slate-400 block uppercase">Std Dev (σ)</span>
                <span className="text-sm font-bold text-cyan-300 tabular-nums">
                  {metrics.entropyStdDev.toFixed(4)}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-black/40 border border-slate-800">
                <span className="text-[9px] text-slate-400 block uppercase">Gain Sensitivity</span>
                <div className="flex items-center justify-center gap-1 mt-0.5">
                  {SENSITIVITY_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleSensitivityChange(opt)}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono transition cursor-pointer ${
                        Math.abs(metrics.entropySensitivity - opt) < 0.05
                          ? 'bg-fuchsia-500/30 text-fuchsia-200 border border-fuchsia-400/70 font-bold'
                          : 'text-slate-400 hover:text-white border border-transparent'
                      }`}
                    >
                      {opt}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Mathematical Resonance Mode Activator Card */}
          <div
            className={`p-4 rounded-xl border transition-all duration-300 ${
              isResonanceActive
                ? 'bg-cyan-950/40 border-cyan-400/80'
                : 'bg-slate-900/60 border-slate-700/80 hover:border-cyan-500/50'
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                    isResonanceActive
                      ? 'bg-cyan-500/30 border-cyan-300 text-cyan-300'
                      : 'bg-slate-800 border-slate-600 text-slate-400'
                  }`}
                >
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white tracking-wide flex items-center gap-2">
                    MATHEMATICAL RESONANCE MODE
                    {isResonanceActive && (
                      <span className="flex items-center gap-1 text-[10px] text-cyan-400 font-mono">
                        <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" /> ACTIVE
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Maps entropy directly to vertex displacement Δz(x,y,t) of the background manifold.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleResonanceMode}
                className={`px-4 py-2 rounded-xl text-xs font-bold tracking-wider uppercase transition-all duration-200 border shrink-0 cursor-pointer ${
                  isResonanceActive
                    ? 'bg-cyan-500 text-black border-cyan-300 hover:bg-cyan-400 font-mono'
                    : 'bg-cyan-950/80 text-cyan-300 border-cyan-500/60 hover:bg-cyan-900/80 hover:border-cyan-400 font-mono'
                }`}
              >
                {isResonanceActive ? 'DEACTIVATE' : 'ENGAGE MODE'}
              </button>
            </div>

            {/* Live Distortion Metric Feedback */}
            <div className="mt-3 pt-3 border-t border-cyan-500/20 grid grid-cols-3 gap-2 text-center font-mono">
              <div className="p-2 rounded-lg bg-black/40 border border-slate-800">
                <span className="text-[9px] text-slate-400 block uppercase">Distortion Amp</span>
                <span className="text-sm font-bold text-cyan-300 tabular-nums">
                  {metrics.distortionAmplitude.toFixed(2)}x
                </span>
              </div>
              <div className="p-2 rounded-lg bg-black/40 border border-slate-800">
                <span className="text-[9px] text-slate-400 block uppercase">Curvature (κ)</span>
                <span className="text-sm font-bold text-amber-300 tabular-nums">
                  {metrics.curvatureDistortion.toFixed(3)}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-black/40 border border-slate-800">
                <span className="text-[9px] text-slate-400 block uppercase">Carrier Band</span>
                <span className="text-sm font-bold text-fuchsia-300 tabular-nums">
                  {metrics.harmonicCarrierHz} Hz
                </span>
              </div>
            </div>
          </div>

          {/* Primary Telemetry Metrics Grid (with live interactive modulation sliders) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Jitter Gauge */}
            <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2">
              <div className="flex justify-between items-end">
                <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-cyan-400" /> JITTER LATENCY
                </span>
                <span className="text-xl font-black text-white tabular-nums font-mono">
                  {metrics.jitterMs.toFixed(1)}{' '}
                  <span className="text-xs text-slate-500 font-normal">ms</span>
                </span>
              </div>
              <div className="h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-700">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-cyan-500 to-rose-500 transition-all duration-150"
                  style={{ width: `${Math.min(100, (metrics.jitterMs / 50) * 100)}%` }}
                />
              </div>
              {onSetEnvState && (
                <input
                  type="range"
                  min={0.5}
                  max={50}
                  step={0.5}
                  aria-label="Modulate Jitter Latency in milliseconds"
                  value={Math.min(50, envState.d3Stream?.jitterMs ?? 12)}
                  onChange={(e) => handleJitterSlider(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer h-1.5"
                />
              )}
              <div className="flex justify-between text-[10px] text-slate-500 font-mono tabular-nums">
                <span>0 ms</span>
                <span>Phase: {metrics.phaseJitterRad.toFixed(2)} rad</span>
                <span>50 ms</span>
              </div>
            </div>

            {/* Packet Loss Gauge */}
            <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2">
              <div className="flex justify-between items-end">
                <span className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-rose-400" /> PACKET LOSS
                </span>
                <span className="text-xl font-black text-white tabular-nums font-mono">
                  {metrics.packetLossPct.toFixed(2)}{' '}
                  <span className="text-xs text-slate-500 font-normal">%</span>
                </span>
              </div>
              <div className="h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-700">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500 transition-all duration-150"
                  style={{ width: `${Math.min(100, (metrics.packetLossPct / 15) * 100)}%` }}
                />
              </div>
              {onSetEnvState && (
                <input
                  type="range"
                  min={0}
                  max={15}
                  step={0.25}
                  aria-label="Modulate Packet Loss percentage"
                  value={Math.min(15, envState.d3Stream?.packetLossPct ?? 0)}
                  onChange={(e) => handlePacketLossSlider(parseFloat(e.target.value))}
                  className="w-full accent-rose-400 cursor-pointer h-1.5"
                />
              )}
              <div className="flex justify-between text-[10px] text-slate-500 font-mono tabular-nums">
                <span>0 %</span>
                <span>Nominal &lt; 2%</span>
                <span>15 %</span>
              </div>
            </div>
          </div>

          {/* Deep Information Entropy Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold text-slate-300 uppercase">Shannon Entropy H(X)</span>
                <span className="text-sm font-mono font-bold text-cyan-400 tabular-nums">
                  {metrics.shannonEntropy.toFixed(3)} bits
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mb-2">
                Information entropy driving radial vortex distortion on background mesh &amp; particle field.
              </p>
              <div className="h-1.5 bg-slate-950 rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-150"
                  style={{ width: `${Math.min(100, (metrics.shannonEntropy / 8) * 100)}%` }}
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold text-slate-300 uppercase">Quantum Coherence</span>
                <span className="text-sm font-mono font-bold text-emerald-400 tabular-nums">
                  {metrics.coherencePct.toFixed(1)}%
                </span>
              </div>
              <p className="text-[10px] text-slate-500 mb-2">
                von Neumann S(ρ) = {metrics.vonNeumannEntropy.toFixed(3)} (Density matrix purity).
              </p>
              <div className="h-1.5 bg-slate-950 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${metrics.coherencePct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Unified Rendering Pipeline & Mathematica Coupling */}
          <div className="p-4 rounded-xl bg-black/60 border border-cyan-500/20 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold text-white tracking-wide">
                  UNIFIED RENDERING PIPELINE STATUS
                </span>
              </div>
              <button
                type="button"
                onClick={triggerReallocation}
                className="px-2.5 py-1 rounded-lg bg-purple-950/60 hover:bg-purple-900/70 border border-purple-500/40 text-[10px] text-purple-300 font-mono transition flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-3 h-3" />
                REALLOCATE RESOURCES
              </button>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Coupled to <span className="text-cyan-300 font-mono">/ws/pipeline</span> and Dirichlet prime-log factors:
              Systemic <span className="text-white font-mono tabular-nums">f(t)={metrics.dirichletFactor.toFixed(4)}</span>,
              Integrated <span className="text-white font-mono tabular-nums">F(t)={metrics.integratedFactor.toFixed(4)}</span>.
              Carrier wave harmonized to <span className="text-fuchsia-300 font-mono">{metrics.harmonicCarrierHz}Hz</span>.
            </p>

            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-2 border-t border-slate-800 font-mono">
              <span>Three.js Background Mesh &amp; Entropy Distortion Particles: <strong className="text-emerald-300">Synchronized</strong></span>
              <span className="tabular-nums text-slate-500">σ²={metrics.entropyVariance.toFixed(4)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
