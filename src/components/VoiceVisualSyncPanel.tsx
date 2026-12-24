import React, { useEffect, useState } from 'react';
import { Activity, Eye, Palette, Play, Shapes, Sliders, Terminal, Volume2, X, Shield, Cpu, RefreshCw, CheckCircle2 } from 'lucide-react';
import { EnvironmentState, SentimentType } from '../types';
import {
  voiceVisualSyncService,
  VoiceVisualSyncSnapshot,
} from '../services/voiceVisualSyncService';
import {
  terminalOutputVisualBridge,
  TerminalOutputBridgeState,
} from '../services/terminalOutputVisualBridge';
import { audioVoiceService } from '../services/audioVoiceService';
import { neuralityEngine } from '../services/neuralityEngine';
import { systemHealthCheckService, DeviceHealthMetrics } from '../services/systemHealthCheckService';

interface VoiceVisualSyncPanelProps {
  isOpen: boolean;
  onClose: () => void;
  envState: EnvironmentState;
  setEnvState: React.Dispatch<React.SetStateAction<EnvironmentState>>;
}

interface PresetUtterance {
  id: string;
  label: string;
  tone: string;
  sentiment: SentimentType;
  text: string;
}

const TONE_PRESETS: PresetUtterance[] = [
  {
    id: 'calm_analytical',
    label: 'Calm Analytical',
    tone: 'Lucid & Analytical',
    sentiment: 'analytical',
    text: 'Verification complete. All invariants steady with coherent baseline telemetry.',
  },
  {
    id: 'warm_biophilic',
    label: 'Warm Biophilic',
    tone: 'Calm & Harmonic',
    sentiment: 'tranquil',
    text: 'Harmonic equilibrium restored across organic resonance channels at 432 hertz.',
  },
  {
    id: 'cosmic_ethereal',
    label: 'Cosmic Ethereal',
    tone: 'Resonant & Ethereal',
    sentiment: 'cosmic',
    text: 'Orbital relativity locked along the celestial galaxy horizon at 963 hertz.',
  },
  {
    id: 'urgent_alert',
    label: 'Urgent Alert',
    tone: 'Alert & Urgent',
    sentiment: 'alarm',
    text: 'Warning! Critical anomaly threshold exceeded in primary telemetry stream!',
  },
];

export const VoiceVisualSyncPanel: React.FC<VoiceVisualSyncPanelProps> = ({
  isOpen,
  onClose,
  envState,
  setEnvState,
}) => {
  const [syncSnap, setSyncSnap] = useState<VoiceVisualSyncSnapshot>(() =>
    voiceVisualSyncService.getSnapshot()
  );
  const [bridgeSnap, setBridgeSnap] = useState<TerminalOutputBridgeState>(() =>
    terminalOutputVisualBridge.getState()
  );
  const [audioRms, setAudioRms] = useState(0);
  const [testPhrase, setTestPhrase] = useState(
    'Verification steady. Analytical coherence locked across visual shaders.'
  );
  const [activeTab, setActiveTab] = useState<'live' | 'eq' | 'health' | 'output_bridge'>('live');
  const [eqBands, setEqBands] = useState<{ freq: number; gain: number }[]>(() => audioVoiceService.getEqBands());
  const [healthMetrics, setHealthMetrics] = useState<DeviceHealthMetrics>(() => systemHealthCheckService.getMetrics());
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);

  useEffect(() => {
    const unsubVoice = voiceVisualSyncService.subscribe(setSyncSnap);
    const unsubBridge = terminalOutputVisualBridge.subscribe(setBridgeSnap);
    return () => {
      unsubVoice();
      unsubBridge();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let raf = 0;
    const pollAudio = () => {
      const data = audioVoiceService.getVoiceAudioData();
      setAudioRms(data?.volume ?? 0);
      raf = requestAnimationFrame(pollAudio);
    };
    raf = requestAnimationFrame(pollAudio);
    return () => cancelAnimationFrame(raf);
  }, [isOpen]);

  if (!isOpen) return null;

  const triggerSpeak = (text: string, sentiment?: SentimentType, tone?: string) => {
    const clean = text.trim();
    if (!clean) return;
    neuralityEngine.speakInVisualEnvironment(clean, setEnvState, {
      sentiment,
      tone,
      profile: envState.voiceProfile,
    });
  };

  const handleEqChange = (index: number, val: number) => {
    audioVoiceService.setEqBand(index, val);
    setEqBands([...audioVoiceService.getEqBands()]);
  };

  const handleApplyPreset = (preset: 'flat' | 'bass_boost' | 'vocal_clarity' | 'electronic' | 'cinematic') => {
    audioVoiceService.applyEqPreset(preset);
    setEqBands([...audioVoiceService.getEqBands()]);
  };

  const handleRunHealthCheck = async () => {
    setIsCheckingHealth(true);
    try {
      const metrics = await systemHealthCheckService.runHealthCheck();
      setHealthMetrics(metrics);
    } finally {
      setIsCheckingHealth(false);
    }
  };

  const handleOptimizeHost = () => {
    const metrics = systemHealthCheckService.optimizeHostDevice();
    setHealthMetrics(metrics);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 font-mono"
      role="dialog"
      aria-modal="true"
      aria-label="Voice and Terminal Visual Synchronizer"
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#07090E] border border-slate-800 rounded-xl shadow-2xl flex flex-col overflow-hidden text-slate-200">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0b0f17]">
          <div className="flex items-center gap-3 min-w-0">
            <Volume2 className="w-4 h-4 text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold tracking-wide text-slate-100 truncate">
                AI Voice, 10-Band EQ & System Health Optimizer
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {syncSnap.currentAnalysis.toneLabel} · {syncSnap.currentAnalysis.sentiment.toUpperCase()} · Health Score: {healthMetrics.score}/100
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => voiceVisualSyncService.setEnabled(!syncSnap.enabled)}
              className={`px-2.5 py-1 text-[11px] rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                syncSnap.enabled
                  ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              Voice Sync: {syncSnap.enabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-100 p-1 rounded transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Top Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('live')}
              className={`px-3 py-1.5 text-xs rounded border transition-all cursor-pointer ${
                activeTab === 'live' ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200 font-medium' : 'border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Voice & Spectrum
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('eq')}
              className={`px-3 py-1.5 text-xs rounded border transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'eq' ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200 font-medium' : 'border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-cyan-400" />
              10-Band Graphic EQ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('health')}
              className={`px-3 py-1.5 text-xs rounded border transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'health' ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200 font-medium' : 'border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              System Health & Optimizer
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('output_bridge')}
              className={`px-3 py-1.5 text-xs rounded border transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'output_bridge' ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200 font-medium' : 'border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5 text-indigo-400" />
              Output Triggers ({bridgeSnap.totalTriggered})
            </button>
          </div>

          {activeTab === 'live' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-[#0b0f17] border border-slate-800 rounded-lg p-3.5 space-y-2">
                  <div className="text-[11px] text-slate-400 uppercase tracking-wider">Audio Amplitude (RMS)</div>
                  <div className="text-lg font-bold text-cyan-300 tabular-nums">{(audioRms * 100).toFixed(1)}%</div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-cyan-400 transition-all" style={{ width: `${Math.min(100, audioRms * 200)}%` }} />
                  </div>
                </div>

                <div className="bg-[#0b0f17] border border-slate-800 rounded-lg p-3.5 space-y-2">
                  <div className="text-[11px] text-slate-400 uppercase tracking-wider">Sentiment Profile</div>
                  <div className="text-lg font-bold text-purple-300 capitalize">{syncSnap.currentAnalysis.sentiment}</div>
                  <div className="text-[11px] text-slate-400">Valence: {syncSnap.currentAnalysis.valence.toFixed(2)}</div>
                </div>

                <div className="bg-[#0b0f17] border border-slate-800 rounded-lg p-3.5 space-y-2">
                  <div className="text-[11px] text-slate-400 uppercase tracking-wider">4D Spectrum Rings</div>
                  <div className="text-lg font-bold text-emerald-300">ACTIVE // 60 FPS</div>
                  <div className="text-[11px] text-slate-400">Polymorphic mutations enabled</div>
                </div>
              </div>

              {/* Preset Utterances */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">Preset Speech & Visual Triggers</div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {TONE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => triggerSpeak(p.text, p.sentiment, p.tone)}
                      className="p-2.5 rounded border border-slate-800 bg-[#0b0f17] hover:bg-slate-800/80 text-left transition-colors cursor-pointer space-y-1"
                    >
                      <div className="text-xs font-medium text-slate-200">{p.label}</div>
                      <div className="text-[10px] text-cyan-400 truncate">{p.tone}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={testPhrase}
                  onChange={(e) => setTestPhrase(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') triggerSpeak(testPhrase);
                  }}
                  placeholder="Enter phrase to synthesize and project to 3D visual renderer..."
                  className="flex-1 bg-black/60 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={() => triggerSpeak(testPhrase)}
                  className="px-4 py-2 rounded border border-cyan-500/60 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Speak & Sync
                </button>
              </div>
            </div>
          )}

          {activeTab === 'eq' && (
            <div className="space-y-5 bg-[#0b0f17] border border-slate-800 rounded-lg p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">10-Band Graphic Equalizer</h3>
                  <p className="text-xs text-slate-400">Shape frequency response for synthesized speech and audio waveforms</p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['flat', 'bass_boost', 'vocal_clarity', 'electronic', 'cinematic'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="px-2.5 py-1 text-[11px] rounded border border-slate-700 bg-slate-900 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-200 transition-colors capitalize cursor-pointer"
                    >
                      {preset.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-10 gap-3 pt-3">
                {eqBands.map((band, idx) => (
                  <div key={band.freq} className="flex flex-col items-center space-y-2 bg-black/40 p-3 rounded-lg border border-slate-800">
                    <span className="text-[10px] font-mono text-cyan-400 tabular-nums">
                      {band.freq >= 1000 ? `${band.freq / 1000}k` : band.freq}Hz
                    </span>
                    <input
                      type="range"
                      min="-20"
                      max="20"
                      step="0.5"
                      value={band.gain}
                      onChange={(e) => handleEqChange(idx, parseFloat(e.target.value))}
                      className="h-32 accent-cyan-400 cursor-pointer [writing-mode:vertical-lr] [direction:rtl]"
                    />
                    <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                      {band.gain > 0 ? `+${band.gain}` : band.gain}dB
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'health' && (
            <div className="space-y-5 bg-[#0b0f17] border border-slate-800 rounded-lg p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">System Health & Host Optimizer</h3>
                  <p className="text-xs text-slate-400">Benchmark device performance, WebGPU/WebGL posture, and memory efficiency</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunHealthCheck}
                    disabled={isCheckingHealth}
                    className="px-3 py-1.5 rounded border border-blue-500/60 bg-blue-500/15 hover:bg-blue-500/25 text-blue-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCheckingHealth ? 'animate-spin' : ''}`} />
                    Run Health Check
                  </button>
                  <button
                    type="button"
                    onClick={handleOptimizeHost}
                    className="px-3 py-1.5 rounded border border-emerald-500/60 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Optimize Host Device
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className="p-4 bg-black/40 rounded-lg border border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-400">Overall Health Score</div>
                  <div className="text-2xl font-bold text-emerald-400 tabular-nums">{healthMetrics.score} / 100</div>
                  <div className="text-[10px] text-slate-500">Status: {healthMetrics.optimized ? 'Fully Optimized' : 'Standard Posture'}</div>
                </div>

                <div className="p-4 bg-black/40 rounded-lg border border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-400">Hardware Concurrency</div>
                  <div className="text-2xl font-bold text-cyan-300 tabular-nums">{healthMetrics.hardwareConcurrency} Cores</div>
                  <div className="text-[10px] text-slate-500">RAM: ~{healthMetrics.deviceMemoryGb} GB</div>
                </div>

                <div className="p-4 bg-black/40 rounded-lg border border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-400">Graphics Acceleration</div>
                  <div className="text-lg font-bold text-purple-300">
                    {healthMetrics.webGpuSupported ? 'WebGPU Active' : healthMetrics.webGlSupported ? 'WebGL 2.0 Active' : 'Fallback'}
                  </div>
                  <div className="text-[10px] text-slate-500">Round-trip latency: {healthMetrics.roundTripMs}ms</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'output_bridge' && (
            <div className="border border-slate-800 bg-[#0b1019] rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 bg-[#090d14] flex items-center justify-between text-xs">
                <span>Terminal Output Triggers ({bridgeSnap.history.length})</span>
                <button
                  type="button"
                  onClick={() => terminalOutputVisualBridge.clearHistory()}
                  className="px-2 py-0.5 text-[11px] rounded border border-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Clear Log
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 text-xs">
                {bridgeSnap.history.length === 0 ? (
                  <div className="p-4 text-slate-500">No terminal output triggers captured yet.</div>
                ) : (
                  bridgeSnap.history.map((item) => (
                    <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/20" style={{ backgroundColor: item.event.primaryHex }} />
                        <span className="text-slate-400 uppercase text-[10px] shrink-0">{item.signalKind.replace(/_/g, ' ')}</span>
                        <span className="text-slate-200 truncate">{item.excerpt}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {item.event.sentiment} · speed {item.event.speed.toFixed(2)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
