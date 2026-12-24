import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Heart, Activity, Compass, Flame, RefreshCw, X, Shield, Cpu, Layers } from 'lucide-react';
import { neuralityEngine, VisualStreamEvent, NeuralityState } from '../services/neuralityEngine';
import { EnvironmentState } from '../types';

interface QuantumEmotionMapProps {
  isOpen: boolean;
  onClose: () => void;
  envState: EnvironmentState;
  setEnvState: React.Dispatch<React.SetStateAction<EnvironmentState>>;
}

export const QuantumEmotionMap: React.FC<QuantumEmotionMapProps> = ({
  isOpen,
  onClose,
  envState,
  setEnvState,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [neuralState, setNeuralState] = useState<NeuralityState>(() => neuralityEngine.getCurrentState());
  const [events, setEvents] = useState<VisualStreamEvent[]>(() => neuralityEngine.getRecentVisualEvents());
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [fluidTurbulence, setFluidTurbulence] = useState<number>(0.65);

  useEffect(() => {
    const unsub = neuralityEngine.subscribe((state) => {
      setNeuralState(state);
      setEvents(neuralityEngine.getRecentVisualEvents());
    });
    const onStream = () => {
      setEvents(neuralityEngine.getRecentVisualEvents());
    };
    window.addEventListener('gaia:visual-stream-event', onStream);
    return () => {
      unsub();
      window.removeEventListener('gaia:visual-stream-event', onStream);
    };
  }, []);

  // Fluid heatmap animation loop on canvas
  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let t = 0;

    const renderFluid = () => {
      t += 0.02 * fluidTurbulence;
      const w = canvas.width;
      const h = canvas.height;

      ctx.clearRect(0, 0, w, h);

      // Draw background fluid gradient grid
      const cols = 16;
      const rows = 12;
      const cellW = w / cols;
      const cellH = h / rows;

      const valence = neuralState.valence; // -1 to 1
      const arousal = neuralState.arousal; // 0 to 1

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cellW + cellW / 2;
          const y = r * cellH + cellH / 2;
          const noise = Math.sin(c * 0.4 + t) * Math.cos(r * 0.4 - t * 0.8) * 0.5 + 0.5;
          const intensity = Math.min(1, Math.max(0.1, noise * (0.4 + arousal * 0.6)));

          let rCol = 0, gCol = 242, bCol = 255; // Default cyan
          if (valence > 0.2) {
            // Biophilic / Tranquil / Creative (Emerald / Purple / Cyan)
            rCol = Math.round(16 + valence * 100);
            gCol = Math.round(185 - valence * 40);
            bCol = Math.round(129 + valence * 80);
          } else if (valence < -0.2) {
            // Alarm / Cyberpunk (Crimson / Magenta)
            rCol = Math.round(239 - valence * 16);
            gCol = Math.round(68 + valence * 50);
            bCol = Math.round(68 - valence * 30);
          }

          ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${intensity * 0.38})`;
          ctx.beginPath();
          ctx.arc(x + Math.sin(t + r) * 6, y + Math.cos(t + c) * 6, (cellW * 0.45) * intensity, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw interactive sentiment scatter nodes (valence vs arousal trajectory)
      events.slice(0, 8).forEach((ev, idx) => {
        const angle = (idx / 8) * Math.PI * 2 + t * 0.25;
        const dist = 60 + Math.sin(t * 0.5 + idx) * 35 + arousal * 40;
        const cx = w / 2 + Math.cos(angle) * dist;
        const cy = h / 2 + Math.sin(angle) * dist;

        ctx.fillStyle = ev.kind === 'voice' ? '#f472b6' : ev.kind === 'message' ? '#38bdf8' : '#a855f7';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 6 + (idx === 0 ? 3 : 0), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(ev.title.slice(0, 16), cx + 10, cy + 3);
      });

      animId = requestAnimationFrame(renderFluid);
    };

    renderFluid();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [isOpen, neuralState, fluidTurbulence, events]);

  if (!isOpen) return null;

  const tel = neuralState.neuralTelemetry;
  const filteredEvents = selectedFilter === 'all' 
    ? events 
    : events.filter(e => e.kind === selectedFilter);

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-slate-900/95 border border-cyan-500/50 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-950/90 border-b border-cyan-500/30">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-cyan-500/10 border border-cyan-500/30 rounded-xl">
              <Sparkles className="w-5 h-5 text-cyan-400 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-wider font-['Orbitron']">
                QUANTUM EMOTION MAP // FLUID SENTIMENT FIELD
              </h2>
              <p className="text-xs text-slate-400 font-mono">
                Real-time NeuralSelfie Valence-Arousal & MoE Expert Heatmap Telemetry
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-700/80 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 p-6 overflow-y-auto max-h-[75vh]">
          {/* Left: Fluid Heatmap Canvas */}
          <div className="md:col-span-2 bg-black/80 border border-slate-800 rounded-xl p-4 flex flex-col items-center relative overflow-hidden">
            <div className="absolute top-3 left-4 flex items-center gap-2 z-10">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
              <span className="text-[11px] font-mono text-cyan-300">LIVE FLUID FIELD ACTIVE</span>
            </div>

            <canvas
              ref={canvasRef}
              width={540}
              height={320}
              className="w-full h-auto rounded-lg border border-cyan-500/20 bg-slate-950"
            />

            <div className="w-full mt-4 flex items-center justify-between text-xs font-mono text-slate-400">
              <div className="flex items-center gap-2">
                <span>Valence:</span>
                <span className={neuralState.valence >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {neuralState.valence > 0 ? '+' : ''}{neuralState.valence.toFixed(3)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span>Arousal:</span>
                <span className="text-cyan-400">{(neuralState.arousal * 100).toFixed(0)}%</span>
              </div>
              <div className="flex items-center gap-2">
                <span>Domain:</span>
                <span className="text-purple-300 uppercase">{neuralState.domain}</span>
              </div>
            </div>
          </div>

          {/* Right: Telemetry & Controls */}
          <div className="flex flex-col gap-4">
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
              <h3 className="text-xs font-bold text-cyan-400 tracking-wider font-['Orbitron'] flex items-center gap-2">
                <Activity className="w-4 h-4" /> STATE CONTROLS
              </h3>

              <div className="space-y-2">
                <label className="text-[11px] font-mono text-slate-300 flex justify-between">
                  <span>Fluid Turbulence</span>
                  <span className="text-cyan-400">{(fluidTurbulence * 100).toFixed(0)}%</span>
                </label>
                <input
                  type="range"
                  min="0.2"
                  max="2.0"
                  step="0.05"
                  value={fluidTurbulence}
                  onChange={(e) => setFluidTurbulence(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div className="pt-2 border-t border-slate-800 flex gap-2">
                <button
                  onClick={() => {
                    const doms: Array<'nature' | 'technology' | 'cosmic' | 'analytical' | 'creative'> = ['nature', 'technology', 'cosmic', 'analytical', 'creative'];
                    const nextDom = doms[Math.floor(Math.random() * doms.length)];
                    neuralityEngine.setDomain(nextDom);
                  }}
                  className="flex-1 py-2 bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Shift Domain
                </button>
              </div>
            </div>

            {/* MoE Top-2 Active Experts */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-2">
              <h3 className="text-xs font-bold text-purple-400 tracking-wider font-['Orbitron'] flex items-center gap-2">
                <Cpu className="w-4 h-4" /> ACTIVE MoE EXPERTS
              </h3>
              <div className="space-y-1.5 font-mono text-xs">
                {tel.activeExpertLabels.slice(0, 2).map((lab, i) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-slate-900 border border-purple-500/30 rounded-lg">
                    <span className="text-white font-bold">{lab}</span>
                    <span className="text-cyan-400">{(tel.expertProbs[tel.activeExperts[i]] * 100 || 50).toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Sentiment Stream Filter */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-2 flex-1 flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-emerald-400 tracking-wider font-['Orbitron'] flex items-center gap-2">
                  <Layers className="w-4 h-4" /> STREAM LOGS
                </h3>
                <div className="flex gap-1">
                  {['all', 'message', 'voice', 'alteration'].map((f) => (
                    <button
                      key={f}
                      onClick={() => setSelectedFilter(f)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer uppercase ${
                        selectedFilter === f ? 'bg-cyan-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto max-h-36 space-y-1.5 font-mono text-[11px] pr-1">
                {filteredEvents.length === 0 ? (
                  <div className="text-slate-500 text-center py-6">No sentiment events recorded yet.</div>
                ) : (
                  filteredEvents.map((ev) => (
                    <div key={ev.id} className="p-2 bg-slate-900/90 border border-slate-800 rounded-lg space-y-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-cyan-400 font-bold">{ev.title}</span>
                        <span className="text-slate-500">{new Date(ev.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <p className="text-slate-300 text-[11px] truncate">{ev.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
