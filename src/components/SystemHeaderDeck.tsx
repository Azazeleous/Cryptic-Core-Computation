import React, { useState, useEffect } from 'react';
import {
  Download,
  Terminal,
  Activity,
  Network,
  Sparkles,
  Tv,
  Code,
  BookOpen,
  Eye,
  Search,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Layers,
  Shield,
  Radio,
  Cpu,
  GitCompare,
  ShieldAlert,
  ShieldCheck,
  Lock,
  Atom,
  Key,
  Fingerprint,
  Compass,
  Camera,
  Puzzle,
  Database,
  ChevronDown,
  GitBranch,
  HardDrive,
} from 'lucide-react';
import { EnvironmentState, TopologyType } from '../types';
import { HealthState } from './SystemSelfTest';
import { audioVoiceService } from '../services/audioVoiceService';
import { openSystemPage } from '../services/nexusSystemRouter.mjs';
import { KeyManagementModal } from './KeyManagementModal';
import { IntegrityLedgerModal } from './IntegrityLedgerModal';
import { ComplianceAndSSOModal } from './ComplianceAndSSOModal';
import { getAllReceipts, verifyReceiptIntegrity, createStateReceipt } from '../services/cryptoStorageService';
import { SovereignSentinelCore } from '../services/sovereignSentinelCore';
import { BackgroundEvolutionEngine } from '../services/backgroundEvolutionEngine';
import { bootShowcaseBus } from '../services/bootShowcaseBus';

interface SystemHeaderDeckProps {
  envState: EnvironmentState;
  setEnvState: React.Dispatch<React.SetStateAction<EnvironmentState>>;
  activeModule?: string;
  onOpenCommandPalette: () => void;
  onOpenLogs?: () => void;
  healthState: HealthState;
  isCanvasMode: boolean;
  onToggleCanvas: () => void;
  isLocked: boolean;
  onToggleLock: () => void;
}

const TOPOLOGIES: { id: TopologyType; label: string }[] = [
  { id: 'mathematical_resonance', label: 'Resonance Mesh' },
  { id: 'sierpinski_hypercube', label: '4D Hypercube' },
  { id: 'torus', label: 'Torus' },
  { id: 'tesseract', label: 'Tesseract' },
  { id: 'galaxy', label: 'Galaxy' },
  { id: 'singularity', label: 'Singularity' },
  { id: 'neural', label: 'Neural' },
  { id: 'forest', label: 'Forest' },
  { id: 'cybercity', label: 'Cybercity' },
  { id: 'humandroid', label: 'Humandroid Avatar' },
];

export const SystemHeaderDeck: React.FC<SystemHeaderDeckProps> = ({
  envState,
  setEnvState,
  activeModule,
  onOpenCommandPalette,
  onOpenLogs,
  healthState,
  isCanvasMode,
  onToggleCanvas,
  isLocked,
  onToggleLock,
}) => {
  const [showTopoDropdown, setShowTopoDropdown] = useState(false);
  const [showToolsDropdown, setShowToolsDropdown] = useState(false);
  const [isKeyMgmtOpen, setIsKeyMgmtOpen] = useState(false);
  const [isLedgerOpen, setIsLedgerOpen] = useState(false);
  const [isComplianceOpen, setIsComplianceOpen] = useState(false);
  const [tamperedCount, setTamperedCount] = useState(0);
  const [isScanningLedger, setIsScanningLedger] = useState(false);
  const [scanPulseCount, setScanPulseCount] = useState(0);
  const [evoSnapshot, setEvoSnapshot] = useState(() => {
    const p = BackgroundEvolutionEngine.getCoEvolutionParameters();
    return { cycle: p.coEvolutionCycle, stability: p.stabilityScore };
  });

  useEffect(() => {
    const unsubEvo = BackgroundEvolutionEngine.subscribe(() => {
      const p = BackgroundEvolutionEngine.getCoEvolutionParameters();
      setEvoSnapshot({ cycle: p.coEvolutionCycle, stability: p.stabilityScore });
    });
    return () => {
      unsubEvo();
    };
  }, []);

  // Periodic integrity check to flag tampering in the header deck with visual heartbeat pulse
  useEffect(() => {
    let isSubscribed = true;

    const saveBeginningStageSnapshot = async () => {
      try {
        await createStateReceipt(
          envState,
          'Beginning Stage System Snapshot (Initial Baseline Artifact)',
          'STATE_SNAPSHOT',
          'machackabook@gmail.com'
        );
        SovereignSentinelCore.serializeSurvivalState();
      } catch {
        // Silently handle before IndexedDB readiness
      }
    };

    const checkIntegrity = async () => {
      if (!isSubscribed) return;
      setIsScanningLedger(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gaia:ledger-scan-started'));
      }

      const startTime = performance.now();
      try {
        const receipts = await getAllReceipts();
        let corrupted = 0;
        for (const r of receipts) {
          const res = await verifyReceiptIntegrity(r);
          if (!res.isValid) corrupted++;
        }
        if (isSubscribed) {
          setTamperedCount(corrupted);
          setScanPulseCount((prev) => prev + 1);
        }

        // Guarantee smooth visual heartbeat pulse visibility (min 1.2s pulse)
        const elapsed = performance.now() - startTime;
        const minPulseTime = 1200;
        if (elapsed < minPulseTime) {
          await new Promise((r) => setTimeout(r, minPulseTime - elapsed));
        }
      } catch {
        // Silently handle before IndexedDB initialization
      } finally {
        if (isSubscribed) {
          setIsScanningLedger(false);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('gaia:ledger-scan-completed'));
          }
        }
      }
    };

    saveBeginningStageSnapshot();
    checkIntegrity();
    const interval = setInterval(checkIntegrity, 8000);

    const onTriggerScan = () => checkIntegrity();
    const onScanStart = () => setIsScanningLedger(true);
    const onScanComplete = () => setIsScanningLedger(false);
    const onOpenLedger = () => setIsLedgerOpen(true);
    const onOpenSSOAuditor = () => setIsComplianceOpen(true);

    window.addEventListener('gaia:trigger-ledger-scan', onTriggerScan);
    window.addEventListener('gaia:ledger-scan-started', onScanStart);
    window.addEventListener('gaia:ledger-scan-completed', onScanComplete);
    window.addEventListener('gaia:open-integrity-ledger', onOpenLedger);
    window.addEventListener('gaia:open-sso-auditor', onOpenSSOAuditor);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
      window.removeEventListener('gaia:trigger-ledger-scan', onTriggerScan);
      window.removeEventListener('gaia:ledger-scan-started', onScanStart);
      window.removeEventListener('gaia:ledger-scan-completed', onScanComplete);
      window.removeEventListener('gaia:open-integrity-ledger', onOpenLedger);
      window.removeEventListener('gaia:open-sso-auditor', onOpenSSOAuditor);
    };
  }, []);

  const handleLaunchModule = (key: string) => {
    switch (key) {
      case 'ledger':
        setIsLedgerOpen(true);
        break;
      case 'atc':
        window.dispatchEvent(new CustomEvent('gaia:toggle-atc'));
        break;
      case 'scheduler':
        window.dispatchEvent(new CustomEvent('gaia:toggle-scheduler'));
        break;
      case 'lattice':
      case 'gauge':
        window.dispatchEvent(new CustomEvent('gaia:open-gauge-lattice'));
        break;
      case 'hypercube':
        setEnvState((prev) => ({ ...prev, topology: 'sierpinski_hypercube' }));
        audioVoiceService.playTone(963, 'sine', 90);
        break;
      case 'resonance':
      case 'entropy-mesh':
        setEnvState((prev) => ({ ...prev, topology: 'mathematical_resonance' }));
        audioVoiceService.playTone(963, 'sine', 90);
        break;
      case 'mathematica':
        window.dispatchEvent(new CustomEvent('gaia:trigger-mathematica-realloc'));
        break;
      case 'aurora':
        window.dispatchEvent(new CustomEvent('gaia:toggle-singularity'));
        break;
      case 'connectors':
        window.dispatchEvent(new CustomEvent('gaia:toggle-connector-settings'));
        break;
      case 'terminal':
        if (isCanvasMode) onToggleCanvas();
        window.dispatchEvent(new CustomEvent('gaia:show-terminal'));
        break;
      case 'canvas':
        onToggleCanvas();
        break;
      case 'resonance':
        window.dispatchEvent(new CustomEvent('gaia:toggle-resonance'));
        break;
      case 'mesh':
        window.dispatchEvent(new CustomEvent('gaia:toggle-cognition-panel'));
        break;
      case 'crossvoid':
        window.dispatchEvent(new CustomEvent('gaia:toggle-crossvoid'));
        break;
      case 'comms':
        window.dispatchEvent(new CustomEvent('gaia:open-x-card'));
        break;
      case 'quine': {
        const href = import.meta.env.BASE_URL + 'gaia-absorption-quine.html';
        window.open(href, '_blank', 'noopener,noreferrer');
        break;
      }
      case 'pages':
        openSystemPage('terminal');
        break;
    }
  };

  const navItems = [
    { key: 'terminal', label: 'CONSOLE', icon: <Terminal className="w-3.5 h-3.5" /> },
    { key: 'scheduler', label: 'SCHEDULER', icon: <Cpu className="w-3.5 h-3.5 text-cyan-400" /> },
    { key: 'hypercube', label: '4D CUBE', icon: <Eye className="w-3.5 h-3.5 text-sky-300" /> },
    { key: 'lattice', label: 'GAUGE/LATTICE', icon: <Atom className="w-3.5 h-3.5 text-cyan-300" /> },
    { key: 'aurora', label: 'AURORA', icon: <Sparkles className="w-3.5 h-3.5 text-purple-400" /> },
    { key: 'canvas', label: isCanvasMode ? 'HUD ON' : '3D VOID', icon: <Eye className="w-3.5 h-3.5" /> },
    { key: 'resonance', label: 'RESONANCE', icon: <Activity className="w-3.5 h-3.5" /> },
    { key: 'mesh', label: 'MESH V4', icon: <Network className="w-3.5 h-3.5" /> },
    { key: 'crossvoid', label: 'CROSSVOID', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { key: 'connectors', label: 'VAULT/WEB', icon: <Layers className="w-3.5 h-3.5" /> },
    { key: 'atc', label: 'ATC LIVE', icon: <Radio className="w-3.5 h-3.5" /> },
  ];

  const handleExportState = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(envState));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "envState_backup.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const primaryNavItems = navItems.slice(0, 7);

  return (
    <header className="fixed top-0 left-0 right-0 z-40 h-11 bg-slate-950/92 border-b border-cyan-500/20 px-3 flex items-center justify-between gap-4 text-xs font-mono select-none shadow-[0_4px_24px_rgba(0,0,0,0.65)]">
      {/* Left: Branding & Unboxed Metadata */}
      <div className="flex items-center gap-3 shrink-0 whitespace-nowrap">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('gaia:replay-boot'))}
          title="Replay Sovereign OS Boot Sequence & Load Screen (CLI: boot replay)"
          className="flex items-center gap-2 hover:opacity-85 transition cursor-pointer whitespace-nowrap"
        >
          <span
            className={`inline-flex rounded-full h-2 w-2 shrink-0 ${
              healthState.status === 'passed' ? 'bg-emerald-400' : 'bg-cyan-400'
            }`}
          />
          <span className="font-extrabold tracking-wider text-white text-xs">
            S.O.S
          </span>
        </button>

        {/* Quiet unboxed metadata separator */}
        <div className="hidden xl:flex items-center gap-2 text-[11px] text-slate-400">
          <span aria-hidden="true" className="text-slate-600">/</span>
          <span className="text-cyan-300/90 font-medium">SOVEREIGN ROOT</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>100% VISUAL</span>
        </div>
      </div>

      {/* Center: Clean Single-Line Core Workspace Switcher */}
      <nav
        aria-label="Master Workspaces"
        className="hidden md:flex items-center gap-1 p-0.5 bg-black/65 border border-slate-800/80 rounded-xl overflow-x-auto max-w-[48vw] scrollbar-none"
      >
        {primaryNavItems.map((item) => {
          const isActive = activeModule === item.key || (item.key === 'canvas' && isCanvasMode);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleLaunchModule(item.key)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition cursor-pointer ${
                isActive
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900/70 border border-transparent'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Co-Evolution Readout, Topology, Spotlight, Tools Menu & Integrity Seal */}
      <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
        {/* Drone Speed Controller & Viewpoints (only when Drone Mode active) */}
        {envState.droneViewActive && (
          <div className="hidden 2xl:flex items-center gap-2 px-2 py-1 rounded-lg bg-black/60 border border-slate-800 text-[10px] text-slate-400">
            <span className="font-bold text-[9px] text-purple-400 uppercase shrink-0">Drone</span>
            <input
              type="range"
              min="0.1"
              max="5.0"
              step="0.1"
              value={envState.droneOrbitSpeed}
              onChange={(e) => setEnvState((prev) => ({ ...prev, droneOrbitSpeed: parseFloat(e.target.value) }))}
              className="w-14 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
            />
            <span className="w-6 text-center text-white tabular-nums shrink-0">{envState.droneOrbitSpeed.toFixed(1)}x</span>
            <div className="flex items-center gap-0.5 shrink-0">
              {(['default', 'top-down', 'macro', 'full'] as const).map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => setEnvState((prev) => ({ ...prev, droneViewpoint: vp }))}
                  className={`px-1.5 py-0.5 rounded uppercase text-[8px] font-bold transition cursor-pointer ${
                    envState.droneViewpoint === vp
                      ? 'bg-purple-500 text-white'
                      : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {vp.replace('-', '')}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Live Co-Evolution Status Readout */}
        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(new CustomEvent('gaia:execute-cli-command', { detail: { command: 'evolution status' } }))
          }
          className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/60 border border-emerald-500/30 text-[11px] text-emerald-300 hover:border-emerald-400/60 transition cursor-pointer tabular-nums"
          title="Co-Evolution Self-Regulation Stability & Cycle (Click for CLI telemetry)"
        >
          <Activity className="w-3.5 h-3.5 text-emerald-400" />
          <span className="font-semibold">EVO {Math.round(evoSnapshot.stability)}%</span>
          <span className="text-slate-500">#{evoSnapshot.cycle}</span>
        </button>

        {/* Topology Selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowTopoDropdown((v) => !v);
              setShowToolsDropdown(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/60 border border-slate-800 text-[11px] text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition cursor-pointer whitespace-nowrap"
            title="Switch 3D WebGPU Topology"
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span className="font-bold uppercase tracking-wider">{envState.topology}</span>
            <ChevronDown className="w-3 h-3 text-slate-500" />
          </button>

          {showTopoDropdown && (
            <div className="absolute right-0 mt-1.5 w-44 bg-slate-950 border border-cyan-500/40 rounded-xl shadow-2xl p-1.5 z-50 divide-y divide-slate-800/60">
              <div className="px-2 py-1 text-[10px] text-slate-400 font-bold uppercase">Topologies</div>
              <div className="py-1 space-y-0.5">
                {TOPOLOGIES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setEnvState((prev) => ({ ...prev, topology: t.id }));
                      audioVoiceService.playTone(600, 'sine', 60);
                      setShowTopoDropdown(false);
                    }}
                    className={`w-full text-left px-2 py-1 rounded-md text-xs transition flex items-center justify-between cursor-pointer ${
                      envState.topology === t.id
                        ? 'bg-cyan-500/20 text-cyan-300 font-bold'
                        : 'text-slate-300 hover:bg-slate-900'
                    }`}
                  >
                    <span>{t.label}</span>
                    {envState.topology === t.id && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Command Palette Trigger Button (Ctrl+K) */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
          title="Universal System Command Palette (Ctrl+K / ⌘K)"
        >
          <Search className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden sm:inline">SPOTLIGHT</span>
          <kbd className="hidden md:inline px-1 bg-black/60 border border-slate-700 text-[9px] text-slate-400 rounded">
            ⌘K
          </kbd>
        </button>

        {/* Consolidated System Tools & Utilities Drawer */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowToolsDropdown((v) => !v);
              setShowTopoDropdown(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
            title="Open System Utilities, Drivers, GitHub, Memory & Security Drawer"
          >
            <Cpu className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">TOOLS</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {showToolsDropdown && (
            <div className="absolute right-0 mt-1.5 w-64 bg-slate-950 border border-cyan-500/40 rounded-xl shadow-2xl p-1.5 z-50 space-y-1 max-h-[75vh] overflow-y-auto">
              <div className="px-2 py-1 text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                Core Subsystems &amp; Integrations
              </div>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:open-humandroid-studio'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-cyan-200 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>Humandroid Embodiment Studio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:open-adaptive-hub'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-cyan-200 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>Adaptive Framework &amp; ZIP Studio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:toggle-connector-settings'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-cyan-200 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5 text-cyan-400" />
                <span>GitHub &amp; Workspace Hub</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:execute-cli-command', { detail: { command: 'memory save' } }));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-emerald-200 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                <span>Save Persistent Memory</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  bootShowcaseBus.trigger({ phase: 'MANUAL_SHOWCASE', boost: 1.0, durationMs: 3600, progressPct: 100, isReplay: true });
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-purple-200 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                <span>Peak 3D Showcase Burst</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:toggle-hud-overlay'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-sky-400" />
                <span>Toggle 2D Canvas HUD Boxes</span>
              </button>

              <div className="border-t border-slate-800 my-1 pt-1 px-2 text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                Drivers, Kernel &amp; Telemetry
              </div>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:toggle-plugin-manager'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Puzzle className="w-3.5 h-3.5 text-purple-400" />
                <span>Extensions &amp; Add-Ons</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:toggle-all-drivers'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>Master Driver Matrix</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:toggle-registry'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-amber-400" />
                <span>Registry &amp; BootChain</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:toggle-vgs-explorer'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-purple-400" />
                <span>VGS GiFile Explorer</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:toggle-raveneyte-pulse'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                <span>RavenEyeTE Pulse Core</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleLaunchModule('atc');
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 text-sky-400" />
                <span>ATC Telemetry Live</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleLaunchModule('mesh');
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Network className="w-3.5 h-3.5 text-emerald-400" />
                <span>GAIA Mesh V4</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleLaunchModule('crossvoid');
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Cryptic CrossVoid</span>
              </button>

              <div className="border-t border-slate-800 my-1 pt-1 px-2 text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                Security, Audio &amp; Backups
              </div>
              <button
                type="button"
                onClick={() => {
                  const on = audioVoiceService.toggle963();
                  setEnvState((prev) => ({ ...prev, solfeggio963: on }));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {envState.solfeggio963 ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
                  <span>963Hz Solfeggio Oscillator</span>
                </span>
                <span className="text-[10px] text-cyan-400">{envState.solfeggio963 ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowToolsDropdown(false);
                  try {
                    await createStateReceipt(
                      envState,
                      `Manual Environment State Snapshot (Versioned Artifact #${scanPulseCount + 1})`,
                      'STATE_SNAPSHOT',
                      'machackabook@gmail.com'
                    );
                    SovereignSentinelCore.serializeSurvivalState();
                    audioVoiceService.playTone(880, 'sine', 120);
                    window.dispatchEvent(new CustomEvent('gaia:trigger-ledger-scan'));
                    setIsLedgerOpen(true);
                  } catch (err: any) {
                    console.warn('Failed to store snapshot artifact:', err?.message);
                  }
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-emerald-400" />
                <span>Create Sealed State Snapshot</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:open-diff-modal'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <GitCompare className="w-3.5 h-3.5 text-emerald-400" />
                <span>GitHub ↔ AI Studio Diff (0)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsComplianceOpen(true);
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Fingerprint className="w-3.5 h-3.5 text-cyan-400" />
                <span>SSO &amp; Compliance Auditor</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('gaia:open-lineage-map'));
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-cyan-400" />
                <span>Cosmic Lineage Map (v6.0)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsKeyMgmtOpen(true);
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Key className="w-3.5 h-3.5 text-slate-400" />
                <span>Cryptographic Key Vault</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenLogs?.();
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>System Diagnostic Logs</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleExportState();
                  setShowToolsDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-400" />
                <span>Export Environment JSON</span>
              </button>
            </div>
          )}
        </div>

        {/* Real-Time Integrity Ledger Cryptographic Seal Indicator */}
        <button
          type="button"
          onClick={() => setIsLedgerOpen(true)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer select-none whitespace-nowrap ${
            tamperedCount > 0
              ? 'bg-red-950/60 border-red-500/80 text-red-300 hover:bg-red-900/70'
              : isScanningLedger
              ? 'bg-cyan-950/70 border-cyan-400 text-cyan-200'
              : 'bg-black/60 border-slate-800/80 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50'
          }`}
          title={
            tamperedCount > 0
              ? `CRITICAL: ${tamperedCount} Tampered Receipts Detected in Integrity Ledger!`
              : isScanningLedger
              ? 'WebCrypto SHA-256 Background Scan Active — Verifying Cryptographic Receipts'
              : `Cryptographic Seal Verification (Scan #${scanPulseCount}) — 100% Intact. Click to open Ledger.`
          }
        >
          {tamperedCount > 0 ? (
            <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
          ) : (
            <ShieldCheck className={`w-3.5 h-3.5 ${isScanningLedger ? 'text-cyan-300' : 'text-emerald-400'}`} />
          )}
          <span className="hidden xl:inline text-[10px] tracking-wide">
            {tamperedCount > 0 ? `TAMPERED (${tamperedCount})` : isScanningLedger ? 'VERIFYING' : 'INTACT'}
          </span>
          {scanPulseCount > 0 && (
            <span className="hidden sm:inline px-1 rounded bg-cyan-950/80 border border-cyan-500/30 text-[9px] text-cyan-300 tabular-nums">
              #{scanPulseCount}
            </span>
          )}
        </button>

        {/* Session Biometric Lock Toggle */}
        <button
          type="button"
          onClick={onToggleLock}
          className={`p-1.5 rounded-lg border transition cursor-pointer ${
            isLocked
              ? 'bg-rose-950/60 border-rose-500/50 text-rose-300'
              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40'
          }`}
          title={isLocked ? 'Terminal Locked - Authenticate to Unlock' : 'Lock Sensitive Terminal Sessions'}
        >
          {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Fingerprint className="w-3.5 h-3.5" />}
        </button>
      </div>

      {isKeyMgmtOpen && <KeyManagementModal onClose={() => setIsKeyMgmtOpen(false)} />}
      <IntegrityLedgerModal
        isOpen={isLedgerOpen}
        onClose={() => setIsLedgerOpen(false)}
        envState={envState}
      />
      <ComplianceAndSSOModal
        isOpen={isComplianceOpen}
        onClose={() => setIsComplianceOpen(false)}
      />
    </header>
  );
};
