import React, { useState, useEffect } from 'react';
import {
  Terminal,
  Activity,
  Network,
  Sparkles,
  Tv,
  Code,
  Search,
  Lock,
  Unlock,
  Cpu,
  Layers,
  Eye,
  GitCompare,
  Radio,
  Video,
  ShieldCheck,
  Zap,
  Compass,
  FileText,
  Globe,
  MessageSquare,
  GitBranch,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { EnvironmentState, TerminalDockPosition } from '../types';
import { voiceAuthGateService } from '../services/voiceAuthGateService';
import { audioVoiceService } from '../services/audioVoiceService';
import { livingComputationEngine, LifecycleTelemetry } from '../services/livingComputationEngine';

interface SystemDockBarProps {
  envState: EnvironmentState;
  setEnvState: React.Dispatch<React.SetStateAction<EnvironmentState>>;
  isCanvasMode: boolean;
  onToggleCanvas: () => void;
  onOpenCommandPalette: () => void;
}

export const SystemDockBar: React.FC<SystemDockBarProps> = ({
  envState,
  setEnvState,
  isCanvasMode,
  onToggleCanvas,
  onOpenCommandPalette,
}) => {
  const [voiceAuthStatus, setVoiceAuthStatus] = useState(voiceAuthGateService.getStatus());
  const [lifecycle, setLifecycle] = useState<LifecycleTelemetry>(livingComputationEngine.getTelemetry());
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showModulesMenu, setShowModulesMenu] = useState(false);
  const [hudOverlayVisible, setHudOverlayVisible] = useState(true);

  useEffect(() => {
    const unsubVoice = voiceAuthGateService.subscribe(setVoiceAuthStatus);
    const unsubLife = livingComputationEngine.subscribe(setLifecycle);
    return () => {
      unsubVoice();
      unsubLife();
    };
  }, []);

  const handleDockChange = (dock: TerminalDockPosition) => {
    if (isCanvasMode) {
      onToggleCanvas();
    }
    setEnvState((prev) => ({ ...prev, terminalDock: dock }));
  };

  const handleToggleClear = () => {
    const next = envState.terminalOpacity <= 0.15 ? 0.85 : 0.05;
    setEnvState((prev) => ({ ...prev, terminalOpacity: next }));
  };

  const handleToggleHudOverlay = () => {
    const next = !hudOverlayVisible;
    setHudOverlayVisible(next);
    window.dispatchEvent(new CustomEvent('gaia:toggle-hud-overlay', { detail: { visible: next } }));
  };

  const isClearMode = envState.terminalOpacity <= 0.15;

  if (isCollapsed) {
    return (
      <div className="fixed bottom-2.5 right-3 z-40 flex items-center gap-2 font-mono text-xs select-none">
        <button
          type="button"
          onClick={onToggleCanvas}
          className="px-2.5 py-1 rounded-lg bg-slate-950/92 border border-cyan-500/40 text-cyan-200 hover:bg-slate-900 font-semibold whitespace-nowrap cursor-pointer"
        >
          {isCanvasMode ? 'RESTORE' : 'CANVAS'}
        </button>
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          className="px-2.5 py-1 rounded-lg bg-slate-950/92 border border-slate-700 text-slate-200 hover:border-cyan-400 flex items-center gap-1 whitespace-nowrap cursor-pointer"
          title="Restore System Dock Bar"
        >
          <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
          <span>DOCK</span>
        </button>
      </div>
    );
  }

  return (
    <footer
      aria-label="System Dock and Telemetry Status Bar"
      className="fixed bottom-0 left-0 right-0 z-40 h-9 bg-slate-950/92 border-t border-cyan-500/20 px-3 flex items-center justify-between gap-3 text-xs font-mono select-none shadow-[0_-4px_24px_rgba(0,0,0,0.65)] text-slate-300"
    >
      {/* Left: Operational Telemetry & Identity */}
      <div className="flex items-center gap-3 shrink-0 whitespace-nowrap">
        <div className="flex items-center gap-1.5 text-[11px]">
          <Terminal className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-cyan-300 font-semibold">HYPER_OS</span>
          <span aria-hidden="true" className="text-slate-600">/</span>
          <span className="text-slate-400 hidden xl:inline">RAM-VFS</span>
        </div>

        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('gaia:open-swarm'));
            audioVoiceService.playEarcon('stream');
          }}
          className="hidden md:flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300 transition cursor-pointer"
          title="Open Swarm Telemetry & Network Buffer"
        >
          <Cpu className="w-3 h-3 text-cyan-400" />
          <span>SWARM</span>
        </button>

        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('gaia:open-remote-hub'));
            audioVoiceService.playEarcon('switch');
          }}
          className="hidden xl:flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 transition cursor-pointer"
          title="Open Nexus Remote: SSH, ADB, SMB & Mounting Hub"
        >
          <Network className="w-3.5 h-3.5 text-cyan-400" />
          <span>REMOTE</span>
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:open-voice-auth'))}
          className="hidden lg:flex items-center gap-1.5 text-[11px] transition cursor-pointer"
          title={
            voiceAuthStatus.isAuthenticated
              ? `Authenticated Operator: ${voiceAuthStatus.username}`
              : 'Voice Authentication Standby'
          }
        >
          {voiceAuthStatus.isAuthenticated ? (
            <>
              <Unlock className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-300 font-medium">{(voiceAuthStatus.username || 'OPERATOR').toUpperCase()}</span>
            </>
          ) : (
            <>
              <Lock className="w-3 h-3 text-amber-400/80" />
              <span className="text-amber-300/80">GUEST</span>
            </>
          )}
        </button>
      </div>

      {/* Center: High-Priority Quick Subsystem Launchers + Modules Popover */}
      <div className="flex items-center gap-1.5 whitespace-nowrap">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:open-lifecycle'))}
          className="px-2 py-0.5 rounded-md border border-purple-500/40 bg-purple-950/40 text-purple-200 hover:bg-purple-900/50 text-[10px] font-bold transition cursor-pointer flex items-center gap-1"
          title={`Living Computation State Machine: ${lifecycle.currentPhase}`}
        >
          <Zap className="w-3 h-3 text-purple-400" />
          <span className="text-cyan-300">{lifecycle.currentPhase}</span>
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:toggle-connector-settings'))}
          className="px-2 py-0.5 rounded-md border border-cyan-400/40 bg-cyan-950/40 text-cyan-200 hover:bg-cyan-900/50 text-[10px] font-bold transition cursor-pointer flex items-center gap-1"
          title="GitHub (@machackabook / @Azazeleous) & Google Workspace Connectors Hub"
        >
          <GitBranch className="w-3 h-3 text-cyan-300" />
          <span className="hidden sm:inline">GITHUB</span>
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:open-lineage-map'))}
          className="px-2 py-0.5 rounded-md border border-cyan-500/35 bg-cyan-950/35 text-cyan-200 hover:bg-cyan-900/50 text-[10px] font-semibold transition cursor-pointer flex items-center gap-1"
          title="Cosmic Lineage Map (v6.0)"
        >
          <Compass className="w-3 h-3 text-cyan-300" />
          <span className="hidden sm:inline">LINEAGE</span>
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:toggle-resonance'))}
          className="hidden md:flex px-2 py-0.5 rounded-md border border-cyan-500/30 bg-cyan-950/30 text-cyan-300 hover:bg-cyan-900/40 text-[10px] font-semibold transition cursor-pointer items-center gap-1"
          title="Open Resonance Dynamics Console"
        >
          <Activity className="w-3 h-3" />
          <span>RESONANCE</span>
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:toggle-resource-monitor'))}
          className="hidden sm:flex px-2 py-0.5 rounded-md border border-sky-500/35 bg-sky-950/35 text-sky-300 hover:bg-sky-900/50 text-[10px] font-semibold transition cursor-pointer items-center gap-1"
          title="System Resource Monitor (CPU, RAM & Network Latency)"
        >
          <Cpu className="w-3 h-3 text-sky-400" />
          <span>RESOURCES</span>
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:toggle-consciousness-chat'))}
          className="hidden sm:flex px-2 py-0.5 rounded-md border border-indigo-400/35 bg-indigo-950/35 text-indigo-200 hover:bg-indigo-900/50 text-[10px] font-semibold transition cursor-pointer items-center gap-1"
          title="Dynamic Personality & Reflective Conversation Studio"
        >
          <MessageSquare className="w-3 h-3 text-indigo-300" />
          <span>CONVERSE</span>
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:toggle-humandroid-studio'))}
          className="hidden sm:flex px-2 py-0.5 rounded-md border border-cyan-400/35 bg-cyan-950/35 text-cyan-200 hover:bg-cyan-900/50 text-[10px] font-semibold transition cursor-pointer items-center gap-1"
          title="Evolving Humandroid Avatar & Scaled Voice Studio"
        >
          <Sparkles className="w-3 h-3 text-cyan-300" />
          <span>AVATAR</span>
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:open-device-permissions'))}
          className="hidden lg:flex px-2 py-0.5 rounded-md border border-cyan-500/35 bg-cyan-950/35 text-cyan-300 hover:bg-cyan-900/50 text-[10px] font-semibold transition cursor-pointer items-center gap-1"
          title="Device Permissions & Hardware Subsystem"
        >
          <ShieldCheck className="w-3 h-3 text-cyan-400" />
          <span>PERMS</span>
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:open-workbench'))}
          className="hidden xl:flex items-center gap-1 px-2 py-0.5 rounded-md border border-cyan-500/30 bg-cyan-950/30 text-cyan-300 hover:bg-cyan-900/40 text-[10px] font-semibold transition cursor-pointer"
          title="Open Polyglot Workbench IDE"
        >
          <Code className="w-3 h-3 text-cyan-400" />
          <span>BENCH</span>
        </button>

        {/* Secondary Modules Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowModulesMenu((v) => !v)}
            className="px-2 py-0.5 rounded-md border border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400 text-[10px] font-semibold transition cursor-pointer flex items-center gap-1"
            title="All Workspace & Comms Modules"
          >
            <span>MODULES</span>
            <ChevronUp className="w-3 h-3 text-cyan-400" />
          </button>

          {showModulesMenu && (
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-60 bg-slate-950 border border-cyan-500/40 rounded-xl shadow-2xl p-1.5 z-50 grid grid-cols-2 gap-1 text-[11px]">
              {[
                { label: 'ADOPT / ZIP', event: 'gaia:open-adaptive-hub', icon: <Code className="w-3 h-3 text-cyan-400" /> },
                { label: 'MESH V4', event: 'gaia:toggle-cognition-panel', icon: <Network className="w-3 h-3 text-emerald-400" /> },
                { label: 'CROSSVOID', event: 'gaia:toggle-crossvoid', icon: <Sparkles className="w-3 h-3 text-amber-300" /> },
                { label: '𝕏 COMMS', event: 'gaia:open-x-card', icon: <Tv className="w-3 h-3 text-purple-300" /> },
                { label: 'YT PORTAL', event: 'gaia:open-youtube-portal', icon: <Globe className="w-3 h-3 text-red-400" /> },
                { label: 'LISTEN AI', event: 'gaia:open-listening', icon: <Radio className="w-3 h-3 text-emerald-400" /> },
                { label: 'MEET', event: 'gaia:toggle-meet', icon: <Video className="w-3 h-3 text-blue-400" /> },
                { label: 'VOICE LIVE', event: 'gaia:toggle-voice-live', icon: <Sparkles className="w-3 h-3 text-emerald-300" /> },
                { label: 'TRANSCRIBE', event: 'gaia:toggle-transcription', icon: <FileText className="w-3 h-3 text-cyan-300" /> },
                { label: 'ENTROPY', event: 'gaia:toggle-entropy-panel', icon: <Zap className="w-3 h-3 text-rose-400" /> },
                { label: 'INSPECT', event: 'gaia:open-inspection', icon: <Search className="w-3 h-3 text-cyan-400" /> },
                { label: 'GH DIFF', event: 'gaia:open-diff-modal', icon: <GitCompare className="w-3 h-3 text-cyan-300" /> },
                { label: 'LEDGER', event: 'gaia:open-integrity-ledger', icon: <ShieldCheck className="w-3 h-3 text-emerald-400" /> },
              ].map((m) => (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent(m.event));
                    setShowModulesMenu(false);
                  }}
                  className="px-2 py-1.5 rounded-lg text-left text-slate-200 hover:bg-slate-900 flex items-center gap-1.5 cursor-pointer"
                >
                  {m.icon}
                  <span className="truncate">{m.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Dock Viewport Controls & Cinema HUD Toggle */}
      <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
        <div className="flex items-center p-0.5 rounded-lg bg-black/65 border border-slate-800 text-[10px]">
          <button
            type="button"
            onClick={() => handleDockChange('center')}
            className={`px-1.5 py-0.5 rounded font-medium transition cursor-pointer ${
              envState.terminalDock === 'center' && !isCanvasMode
                ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-400/70'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Dock to Center"
          >
            Center
          </button>
          <button
            type="button"
            onClick={() => handleDockChange('bottom')}
            className={`px-1.5 py-0.5 rounded font-medium transition cursor-pointer hidden sm:inline ${
              envState.terminalDock === 'bottom' && !isCanvasMode
                ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-400/70'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Dock to Bottom"
          >
            Bottom
          </button>
          <button
            type="button"
            onClick={() => handleDockChange('floating')}
            className={`px-1.5 py-0.5 rounded font-medium transition cursor-pointer hidden md:inline ${
              envState.terminalDock === 'floating' && !isCanvasMode
                ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-400/70'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Floating Window"
          >
            Float
          </button>
          <button
            type="button"
            onClick={() => handleDockChange('fullscreen')}
            className={`px-1.5 py-0.5 rounded font-medium transition cursor-pointer ${
              envState.terminalDock === 'fullscreen' && !isCanvasMode
                ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-400/70'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Fullscreen Window"
          >
            Full
          </button>
        </div>

        <button
          type="button"
          onClick={handleToggleClear}
          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition cursor-pointer hidden sm:flex items-center gap-1 ${
            isClearMode
              ? 'bg-amber-500/20 text-amber-300 border-amber-400/60'
              : 'bg-black/40 text-slate-400 border-slate-800 hover:text-white'
          }`}
          title="Toggle Clear Terminal Glass"
        >
          <Layers className="w-3 h-3 text-amber-400" />
          <span>{isClearMode ? 'SOLID' : 'CLEAR'}</span>
        </button>

        <button
          type="button"
          onClick={handleToggleHudOverlay}
          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition cursor-pointer hidden lg:flex items-center gap-1 ${
            hudOverlayVisible
              ? 'bg-black/40 text-slate-300 border-slate-800 hover:text-white'
              : 'bg-sky-500/20 text-sky-300 border-sky-400/60'
          }`}
          title="Toggle 2D Telemetry HUD Boxes (Cinema Immersion)"
        >
          <span>{hudOverlayVisible ? 'HUD ON' : 'CINEMA'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleCanvas}
          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition cursor-pointer flex items-center gap-1 ${
            isCanvasMode
              ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
              : 'bg-cyan-950/40 text-cyan-300 border-cyan-500/40 hover:bg-cyan-900/50'
          }`}
          title="Toggle 100% 3D Void Background View"
        >
          <Eye className="w-3 h-3" />
          <span>{isCanvasMode ? 'RESTORE' : 'CANVAS'}</span>
        </button>

        <button
          type="button"
          onClick={() => setEnvState((prev) => ({ ...prev, droneViewActive: !prev.droneViewActive }))}
          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition cursor-pointer hidden md:flex items-center gap-1 ${
            envState.droneViewActive
              ? 'bg-purple-500/20 text-purple-300 border-purple-400/60'
              : 'bg-black/40 text-slate-400 border-slate-800 hover:text-white'
          }`}
          title="Toggle Auto-Orbiting Drone View Camera"
        >
          <Video className="w-3 h-3 text-purple-400" />
          <span>{envState.droneViewActive ? 'DRONE' : 'FIXED'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-[10px] font-semibold transition cursor-pointer"
          title="Open Command Spotlight (⌘K)"
        >
          ⌘K
        </button>

        <button
          type="button"
          onClick={() => setIsCollapsed(true)}
          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          title="Collapse Dock Bar"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    </footer>
  );
};

