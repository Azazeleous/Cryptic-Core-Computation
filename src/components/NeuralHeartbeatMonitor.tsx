import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Activity,
  Bell,
  BellOff,
  ExternalLink,
  Lock,
  Radio,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { EnvironmentState, SentimentType } from '../types';
import { audioVoiceService } from '../services/audioVoiceService';
import { neuralityEngine, NeuralityState } from '../services/neuralityEngine';
import {
  NextBenchUpPulse,
  PulsePayload,
  ravenEyeEngineService,
} from '../services/raveneytePulseEngine';
import { ravenEyeStreamingService } from '../services/ravenEyeStreamingService';
import {
  computeAudioFlux,
  computeTargetHeartbeatBpm,
  DEFAULT_HEARTBEAT_THRESHOLDS,
  evaluateHeartbeatThresholds,
  HeartbeatCadenceZone,
  HeartbeatThresholdConfig,
  HeartbeatThresholdStatus,
  loadHeartbeatThresholdConfig,
  sampleNeuralQrsWaveform,
  saveHeartbeatThresholdConfig,
} from '../services/neuralHeartbeatService';

export interface NeuralHeartbeatMonitorProps {
  isOpen?: boolean;
  onClose?: () => void;
  variant?: 'embedded' | 'panel';
  envState?: EnvironmentState;
  onSetEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>;
  pulse?: PulsePayload | null;
  onPopOut?: () => void;
}

const ZONE_META: Record<
  HeartbeatCadenceZone,
  { glyph: string; label: string; textClass: string; strokeHex: string }
> = {
  calm: {
    glyph: '●',
    label: 'Tranquil Coherence',
    textClass: 'text-emerald-400',
    strokeHex: '#10b981',
  },
  nominal: {
    glyph: '●',
    label: 'Adaptive Resonance',
    textClass: 'text-cyan-400',
    strokeHex: '#06b6d4',
  },
  elevated: {
    glyph: '▲',
    label: 'Elevated Drive',
    textClass: 'text-amber-400',
    strokeHex: '#f59e0b',
  },
  surge: {
    glyph: '▲',
    label: 'High-Arousal Surge',
    textClass: 'text-rose-400',
    strokeHex: '#f43f5e',
  },
  locked: {
    glyph: '○',
    label: 'Baseline Locked',
    textClass: 'text-slate-300',
    strokeHex: '#94a3b8',
  },
};

const TRACE_BUFFER_LEN = 180;

export const NeuralHeartbeatMonitor: React.FC<NeuralHeartbeatMonitorProps> = ({
  isOpen = true,
  onClose,
  variant = 'panel',
  envState,
  onSetEnvState,
  pulse: externalPulse,
  onPopOut,
}) => {
  const isEmbedded = variant === 'embedded';
  const active = isEmbedded ? true : isOpen;

  const [neuralState, setNeuralState] = useState<NeuralityState>(() =>
    neuralityEngine.getCurrentState()
  );
  const [internalPulse, setInternalPulse] = useState<PulsePayload | null>(null);
  const [syncRavenEye, setSyncRavenEye] = useState<boolean>(true);
  const [manualBaselineBpm, setManualBaselineBpm] = useState<number>(96);
  const [thresholds, setThresholds] = useState<HeartbeatThresholdConfig>(() =>
    loadHeartbeatThresholdConfig()
  );
  const [displayMetrics, setDisplayMetrics] = useState({
    bpm: 96,
    targetBpm: 96,
    intervalMs: 625,
    audioRmsPct: 0,
    coherencePct: 86,
    beatPhase: 0,
    isSpeaking: false,
    cadenceZone: 'nominal' as HeartbeatCadenceZone,
  });
  const [hoverProbe, setHoverProbe] = useState<{ xPct: number; mv: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const traceBufferRef = useRef<Float32Array>(new Float32Array(TRACE_BUFFER_LEN));
  const envRef = useRef<EnvironmentState | undefined>(envState);
  const neuralRef = useRef<NeuralityState>(neuralState);
  const syncRavenEyeRef = useRef<boolean>(syncRavenEye);
  const manualBaselineRef = useRef<number>(manualBaselineBpm);
  const thresholdsRef = useRef<HeartbeatThresholdConfig>(thresholds);
  const lastWarningStatusRef = useRef<HeartbeatThresholdStatus>('normal');
  const livePulseRef = useRef<PulsePayload | null>(externalPulse ?? null);

  useEffect(() => {
    envRef.current = envState;
  }, [envState]);

  useEffect(() => {
    syncRavenEyeRef.current = syncRavenEye;
  }, [syncRavenEye]);

  useEffect(() => {
    manualBaselineRef.current = manualBaselineBpm;
  }, [manualBaselineBpm]);

  useEffect(() => {
    thresholdsRef.current = thresholds;
  }, [thresholds]);

  useEffect(() => {
    const onThresholdsUpdate = (e: Event) => {
      const detail = (e as CustomEvent<HeartbeatThresholdConfig>).detail;
      if (detail) setThresholds(detail);
    };
    window.addEventListener('gaia:heartbeat-thresholds', onThresholdsUpdate);
    return () => window.removeEventListener('gaia:heartbeat-thresholds', onThresholdsUpdate);
  }, []);

  useEffect(() => {
    if (externalPulse !== undefined) {
      livePulseRef.current = externalPulse;
    }
  }, [externalPulse]);

  // Subscribe to Neurality Engine updates
  useEffect(() => {
    if (!active) return;
    const unsub = neuralityEngine.subscribe((next) => {
      neuralRef.current = next;
      setNeuralState(next);
    });
    return () => unsub();
  }, [active]);

  // Subscribe to RavenEye stream directly when standalone (or no external pulse passed)
  useEffect(() => {
    if (!active || externalPulse !== undefined) return;
    const unsub = ravenEyeStreamingService.subscribe((nextPulse) => {
      livePulseRef.current = nextPulse;
      setInternalPulse(nextPulse);
    });
    return () => unsub();
  }, [active, externalPulse]);

  // Real-time audio-reactive BPM loop + HTML5 ECG canvas oscilloscope
  useEffect(() => {
    if (!active) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let lastTs = performance.now();
    let smoothedBpm = 96;
    let smoothedAudioRms = 0;
    let beatPhase = 0;
    let lastUiCommit = 0;
    let lastEngineSync = 0;
    const trace = traceBufferRef.current;

    const stepFrame = (now: number) => {
      animId = requestAnimationFrame(stepFrame);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (prefersReducedMotion && now - lastUiCommit < 140) {
        return;
      }

      const curEnv = envRef.current;
      const curNeural = neuralRef.current;
      const neuralityAuto = curEnv?.neuralityAuto ?? true;
      const sentiment: SentimentType =
        curEnv?.sentiment || curNeural.sentiment || 'analytical';
      const speed = curEnv?.speed ?? 1.0;
      const reactiveLevel = curEnv?.audioReactiveLevel ?? 1.0;

      const freqData = audioVoiceService.getCombinedAudioFrequencyData();
      const voiceData = audioVoiceService.getVoiceAudioData();
      const isSpeaking = Boolean(voiceData?.isSpeaking);
      const flux = computeAudioFlux(freqData, voiceData?.volume ?? 0);

      smoothedAudioRms += (flux.rms - smoothedAudioRms) * 0.25;

      const calc = computeTargetHeartbeatBpm({
        neuralityAuto,
        baseBpm: manualBaselineRef.current,
        arousal: curNeural.arousal,
        valence: curNeural.valence,
        sentiment,
        speed,
        audioRms: smoothedAudioRms,
        audioReactiveLevel: reactiveLevel,
        isSpeaking,
      });

      // Smooth slewing prevents abrupt numeric jumps
      const slewRate = neuralityAuto ? 0.08 : 0.16;
      smoothedBpm += (calc.targetBpm - smoothedBpm) * slewRate;
      const roundedBpm = Math.round(smoothedBpm);

      // Advance phase locked to live BPM (60s/min)
      beatPhase = (beatPhase + (dt * smoothedBpm) / 60) % 1;

      // Sync calculated BPM to RavenEye NextBenchUpPulse engine every ~350ms when enabled
      if (syncRavenEyeRef.current && now - lastEngineSync >= 350) {
        lastEngineSync = now;
        const pulseEngine: NextBenchUpPulse = ravenEyeEngineService.getPulseEngine();
        const engineTarget = neuralityAuto ? roundedBpm : manualBaselineRef.current;
        if (Math.abs(pulseEngine.getBpm() - engineTarget) >= 1) {
          pulseEngine.setBpm(engineTarget);
        }
      }

      // Shift trace buffer left by 1 and push newest QRS action-potential sample
      for (let i = 0; i < TRACE_BUFFER_LEN - 1; i++) {
        trace[i] = trace[i + 1];
      }
      trace[TRACE_BUFFER_LEN - 1] = sampleNeuralQrsWaveform(
        beatPhase,
        curNeural.arousal,
        smoothedAudioRms
      );

      // Draw ECG oscilloscope & audio spectrum backdrop
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = window.devicePixelRatio || 1;
          const cssW = canvas.clientWidth || 360;
          const cssH = canvas.clientHeight || 96;
          if (
            canvas.width !== Math.floor(cssW * dpr) ||
            canvas.height !== Math.floor(cssH * dpr)
          ) {
            canvas.width = Math.floor(cssW * dpr);
            canvas.height = Math.floor(cssH * dpr);
          }

          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, cssW, cssH);

          // 1. Background surface
          ctx.fillStyle = '#07090e';
          ctx.fillRect(0, 0, cssW, cssH);

          // 2. Scientific calibration grid (minor + major ticks)
          ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let gx = 0; gx <= cssW; gx += 24) {
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, cssH);
          }
          for (let gy = 0; gy <= cssH; gy += 24) {
            ctx.moveTo(0, gy);
            ctx.lineTo(cssW, gy);
          }
          ctx.stroke();

          // Isoelectric baseline
          const baselineY = cssH * 0.64;
          ctx.strokeStyle = 'rgba(51, 65, 85, 0.65)';
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(0, baselineY);
          ctx.lineTo(cssW, baselineY);
          ctx.stroke();
          ctx.setLineDash([]);

          // 3. Real-time Audio FFT Bars & Warning Threshold Color Override
          const thresholdEval = evaluateHeartbeatThresholds(roundedBpm, thresholdsRef.current);
          const zoneColor =
            thresholdEval.status === 'warning_high'
              ? '#f43f5e'
              : thresholdEval.status === 'warning_low'
              ? '#f59e0b'
              : ZONE_META[calc.cadenceZone].strokeHex;
          if (freqData && freqData.length > 0) {
            const barCount = 36;
            const step = Math.max(1, Math.floor(freqData.length / barCount));
            const barW = cssW / barCount;
            ctx.fillStyle = `${zoneColor}24`;
            for (let b = 0; b < barCount; b++) {
              const mag = (freqData[b * step] || 0) / 255;
              const barH = mag * (cssH * 0.45) * Math.max(0.4, reactiveLevel * 0.7);
              ctx.fillRect(b * barW + 1, cssH - barH, Math.max(1.5, barW - 2), barH);
            }
          }

          // 4. Live QRS Waveform Trace
          const ampPx = cssH * 0.48;
          ctx.strokeStyle = zoneColor;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let i = 0; i < TRACE_BUFFER_LEN; i++) {
            const px = (i / (TRACE_BUFFER_LEN - 1)) * (cssW - 10);
            const py = baselineY - trace[i] * ampPx;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          // 5. Sweep Head Pulse Marker
          const headX = cssW - 10;
          const headY = baselineY - trace[TRACE_BUFFER_LEN - 1] * ampPx;
          ctx.fillStyle = zoneColor;
          ctx.beginPath();
          ctx.arc(headX, headY, 3 + smoothedAudioRms * 2.5, 0, Math.PI * 2);
          ctx.fill();

          // 6. RavenEye subdivision phase strip along bottom edge
          const currentRavenPulse = livePulseRef.current;
          if (currentRavenPulse) {
            const markerX = ((currentRavenPulse.phase % 1) * (cssW - 16)) + 8;
            ctx.fillStyle = '#a855f7';
            ctx.fillRect(markerX - 1.5, cssH - 4, 3, 4);
          }

          ctx.restore();
        }
      }

      // Throttle React numeric text commits to ~12 Hz to keep tabular values legible & CPU quiet
      if (now - lastUiCommit >= 80) {
        lastUiCommit = now;
        const evalNow = evaluateHeartbeatThresholds(roundedBpm, thresholdsRef.current);
        if (evalNow.status !== lastWarningStatusRef.current) {
          lastWarningStatusRef.current = evalNow.status;
          if (evalNow.isWarning) {
            if (thresholdsRef.current.soundEnabled) {
              audioVoiceService.playTone(evalNow.status === 'warning_high' ? 880 : 330, 'triangle', 140);
            }
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('gaia:heartbeat-warning', { detail: evalNow }));
            }
          }
        }
        setDisplayMetrics({
          bpm: roundedBpm,
          targetBpm: calc.targetBpm,
          intervalMs: Math.round(60000 / Math.max(40, roundedBpm)),
          audioRmsPct: Math.round(smoothedAudioRms * 100),
          coherencePct: calc.coherencePct,
          beatPhase,
          isSpeaking,
          cadenceZone: calc.cadenceZone,
        });
      }
    };

    animId = requestAnimationFrame(stepFrame);
    return () => cancelAnimationFrame(animId);
  }, [active]);

  if (!active) return null;

  const neuralityAuto = envState?.neuralityAuto ?? true;
  const activePulse = externalPulse ?? internalPulse;
  const zoneInfo = ZONE_META[displayMetrics.cadenceZone];
  const thresholdEval = evaluateHeartbeatThresholds(displayMetrics.bpm, thresholds);
  const activeStrokeHex =
    thresholdEval.status === 'warning_high'
      ? '#f43f5e'
      : thresholdEval.status === 'warning_low'
      ? '#f59e0b'
      : zoneInfo.strokeHex;
  const systolicIntensity = Math.max(
    0,
    Math.exp(-Math.pow((displayMetrics.beatPhase - 0.275) / 0.055, 2))
  );

  const updateThresholdField = (patch: Partial<HeartbeatThresholdConfig>) => {
    const saved = saveHeartbeatThresholdConfig({ ...thresholds, ...patch });
    setThresholds(saved);
  };

  const handleToggleNeuralityAuto = () => {
    const next = !neuralityAuto;
    if (onSetEnvState) {
      onSetEnvState((prev) => ({ ...prev, neuralityAuto: next }));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:set-neurality-auto', { detail: next }));
    }
    audioVoiceService.playTone(next ? 639 : 432, 'sine', 85);
  };

  const handleToggleSyncRavenEye = () => {
    const next = !syncRavenEye;
    setSyncRavenEye(next);
    if (!next) {
      ravenEyeEngineService.getPulseEngine().setBpm(manualBaselineBpm);
    }
    audioVoiceService.playTone(next ? 528 : 396, 'sine', 70);
  };

  const handleResetBaseline = () => {
    setManualBaselineBpm(96);
    ravenEyeEngineService.getPulseEngine().setBpm(96);
    const saved = saveHeartbeatThresholdConfig(DEFAULT_HEARTBEAT_THRESHOLDS);
    setThresholds(saved);
    audioVoiceService.playTone(432, 'sine', 80);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const idx = Math.min(TRACE_BUFFER_LEN - 1, Math.floor((xPct / 100) * (TRACE_BUFFER_LEN - 1)));
    const mvVal = (traceBufferRef.current[idx] * 1.25).toFixed(2);
    setHoverProbe({ xPct, mv: `${Number(mvVal) >= 0 ? '+' : ''}${mvVal} mV` });
  };

  const containerBorderClass =
    thresholdEval.status === 'warning_high'
      ? 'border-rose-500/80 shadow-[0_0_24px_rgba(244,63,94,0.28)]'
      : thresholdEval.status === 'warning_low'
      ? 'border-amber-500/80 shadow-[0_0_24px_rgba(245,158,11,0.25)]'
      : 'border-slate-800';

  const body = (
    <div
      data-threshold-status={thresholdEval.status}
      className={
        isEmbedded
          ? `border ${containerBorderClass} bg-[#07090e] p-3.5 space-y-3 rounded-lg transition-colors`
          : `border ${containerBorderClass} bg-[#07090e]/95 p-4 space-y-3.5 rounded-lg text-slate-100 shadow-2xl backdrop-blur-md font-mono transition-colors`
      }
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400 shrink-0" />
            <h4 className="text-xs font-semibold tracking-wide text-slate-100 truncate">
              Neural Heartbeat Monitor
            </h4>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
            <span>{neuralityAuto ? 'Adaptive Auto' : 'Baseline Lock'}</span>
            <span aria-hidden="true">·</span>
            <span className={zoneInfo.textClass}>
              {zoneInfo.glyph} {zoneInfo.label}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isEmbedded && onPopOut && (
            <button
              type="button"
              onClick={onPopOut}
              className="px-2 py-1 rounded border border-slate-800 bg-slate-900/80 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
              title="Open standalone Neural Heartbeat Monitor"
            >
              <ExternalLink className="w-3.5 h-3.5 inline mr-1" />
              Expand
            </button>
          )}
          {!isEmbedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded border border-slate-800 bg-slate-900/80 text-slate-400 hover:text-white hover:border-slate-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
              aria-label="Close Neural Heartbeat Monitor"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Threshold Warning Banner (non-hue-only glyph + explicit label) */}
      {thresholdEval.isWarning && (
        <div
          role="status"
          data-testid="neural-heartbeat-warning"
          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-[11px] font-mono font-semibold ${
            thresholdEval.status === 'warning_high'
              ? 'bg-rose-950/60 border-rose-500/70 text-rose-200'
              : 'bg-amber-950/60 border-amber-500/70 text-amber-200'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{thresholdEval.glyph} {thresholdEval.label}</span>
          </span>
          <span className="text-[10px] uppercase tracking-wider shrink-0">WARNING</span>
        </div>
      )}

      {/* Primary BPM Readout + Radial Beat Ring */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Cardiac Tempo
          </div>
          <div className="flex items-baseline mt-0.5">
            <span
              data-testid="neural-heartbeat-bpm"
              className={`text-3xl font-mono font-semibold tabular-nums ${
                thresholdEval.status === 'warning_high'
                  ? 'text-rose-300'
                  : thresholdEval.status === 'warning_low'
                  ? 'text-amber-300'
                  : 'text-slate-50'
              }`}
            >
              {displayMetrics.bpm}
            </span>
            <span className="text-xs uppercase font-mono text-slate-400 ml-1.5">
              BPM
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
            <span>RR {displayMetrics.intervalMs} ms</span>
            <span aria-hidden="true">·</span>
            <span>Coherence {displayMetrics.coherencePct}%</span>
          </div>
        </div>

        {/* Phase-Locked Systolic / Diastolic SVG Ring */}
        <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 60 60" className="w-14 h-14">
            <circle
              cx="30"
              cy="30"
              r="24"
              fill="none"
              stroke="#1e293b"
              strokeWidth="2.5"
            />
            <circle
              cx="30"
              cy="30"
              r={18 + systolicIntensity * 5.5}
              fill="none"
              stroke={activeStrokeHex}
              strokeWidth="2"
              strokeOpacity={0.35 + systolicIntensity * 0.65}
            />
            <circle
              cx="30"
              cy="30"
              r={7 + systolicIntensity * 4 + (displayMetrics.audioRmsPct / 100) * 3}
              fill={activeStrokeHex}
              fillOpacity={0.22 + systolicIntensity * 0.5}
            />
          </svg>
          <span className="absolute text-[10px] font-mono tabular-nums text-slate-200">
            {displayMetrics.audioRmsPct}%
          </span>
        </div>
      </div>

      {/* Real-Time ECG / Audio Spectrum Oscilloscope */}
      <div className="relative border border-slate-800 rounded bg-[#07090e] overflow-hidden">
        <canvas
          ref={canvasRef}
          onMouseMove={handleCanvasMouseMove}
          onMouseLeave={() => setHoverProbe(null)}
          className="w-full h-24 block cursor-crosshair"
        />
        <div className="flex items-center justify-between px-2.5 py-1 border-t border-slate-800/80 text-[10px] font-mono tabular-nums text-slate-400">
          <span className="flex items-center gap-1">
            <Volume2 className="w-3 h-3 text-cyan-400" />
            Audio Flux {displayMetrics.audioRmsPct}%
            {displayMetrics.isSpeaking ? ' · Voice Active' : ''}
          </span>
          <span>
            {hoverProbe
              ? `Probe ${hoverProbe.xPct}% · ${hoverProbe.mv}`
              : `Arousal ${neuralState.arousal.toFixed(2)} · Phase ${(activePulse?.phase ?? displayMetrics.beatPhase).toFixed(2)}`}
          </span>
        </div>
      </div>

      {/* User-Defined BPM Warning Thresholds */}
      <div className="grid grid-cols-12 gap-2 items-center border border-slate-800/90 rounded bg-black/40 px-2.5 py-2 text-[11px] font-mono">
        <label className="col-span-4 flex flex-col gap-0.5 text-slate-400">
          <span className="text-[9px] uppercase tracking-wider">Min BPM</span>
          <input
            type="number"
            min={30}
            max={160}
            aria-label="Minimum BPM Warning Threshold"
            value={thresholds.lowBpm}
            onChange={(e) =>
              updateThresholdField({ lowBpm: parseInt(e.target.value || '55', 10) })
            }
            className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-100 tabular-nums focus:outline-none focus:border-cyan-400"
          />
        </label>

        <label className="col-span-4 flex flex-col gap-0.5 text-slate-400">
          <span className="text-[9px] uppercase tracking-wider">Max BPM</span>
          <input
            type="number"
            min={50}
            max={200}
            aria-label="Maximum BPM Warning Threshold"
            value={thresholds.highBpm}
            onChange={(e) =>
              updateThresholdField({ highBpm: parseInt(e.target.value || '125', 10) })
            }
            className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-100 tabular-nums focus:outline-none focus:border-cyan-400"
          />
        </label>

        <div className="col-span-4 flex flex-col gap-1 items-stretch justify-end">
          <button
            type="button"
            onClick={() => updateThresholdField({ alertsEnabled: !thresholds.alertsEnabled })}
            className={`px-2 py-1 rounded text-[10px] font-medium border transition cursor-pointer flex items-center justify-center gap-1 ${
              thresholds.alertsEnabled
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
            title="Enable or mute BPM threshold warning detection"
          >
            {thresholds.alertsEnabled ? (
              <>
                <Bell className="w-3 h-3" />
                <span>Warn ON</span>
              </>
            ) : (
              <>
                <BellOff className="w-3 h-3" />
                <span>Muted</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => updateThresholdField({ soundEnabled: !thresholds.soundEnabled })}
            className={`px-2 py-0.5 rounded text-[9px] border transition cursor-pointer ${
              thresholds.soundEnabled
                ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-300'
                : 'bg-slate-900 border-slate-800 text-slate-500'
            }`}
            title="Toggle warning audio chime"
          >
            {thresholds.soundEnabled ? 'Chime ON' : 'Chime OFF'}
          </button>
        </div>
      </div>

      {/* Interactive Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleNeuralityAuto}
            className={`px-2.5 py-1 rounded text-[11px] font-medium border transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer ${
              neuralityAuto
                ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
            title="Toggle neuralityAuto adaptive BPM modulation"
          >
            {neuralityAuto ? (
              <>
                <Radio className="w-3 h-3 inline mr-1" />
                Auto BPM
              </>
            ) : (
              <>
                <Lock className="w-3 h-3 inline mr-1" />
                Manual Lock
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleSyncRavenEye}
            className={`px-2.5 py-1 rounded text-[11px] font-medium border transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer ${
              syncRavenEye
                ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
            title="Synchronize live neural BPM with RavenEye NextBenchUp Pulse engine"
          >
            {syncRavenEye ? 'Synced to RavenEye' : 'Monitor Only'}
          </button>
        </div>

        <button
          type="button"
          onClick={handleResetBaseline}
          className="px-2.5 py-1 rounded text-[11px] font-medium border border-slate-800 bg-slate-900/90 text-slate-300 hover:text-white hover:border-slate-600 transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
          title="Reset RavenEye baseline to 96 BPM & restore default thresholds"
        >
          <RotateCcw className="w-3 h-3 inline mr-1" />
          Reset 96
        </button>
      </div>
    </div>
  );

  if (isEmbedded) {
    return body;
  }

  return (
    <div className="fixed bottom-20 left-6 z-[60] w-[410px] max-w-[calc(100vw-2rem)]">
      {body}
    </div>
  );
};
