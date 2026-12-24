import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Download,
  Upload,
  Cpu,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Archive,
  Terminal,
  Monitor,
  Layers,
  Shield,
  Wifi,
  X
} from 'lucide-react';
import { bigSurIntegrationService, DEFAULT_BIGSUR_MANIFEST } from '../services/bigSurIntegrationService';
import { tetheredPushService, TetherPushState } from '../services/tetheredPushService';
import { adbService, AdbConnectionState } from '../services/adbService';

interface BigSurIntegrationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BigSurIntegrationModal: React.FC<BigSurIntegrationModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'bigsur' | 'tether' | 'manifest'>('bigsur');
  const [tetherState, setTetherState] = useState<TetherPushState>(tetheredPushService.getState());
  const [adbState, setAdbState] = useState<AdbConnectionState>(adbService.getState());
  const [isExporting, setIsExporting] = useState(false);
  const [isPushing, setIsPushing] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubTether = tetheredPushService.subscribe(setTetherState);
    const unsubAdb = adbService.subscribe(setAdbState);
    return () => {
      unsubTether();
      unsubAdb();
    };
  }, []);

  if (!isOpen) return null;

  const handleDownloadBigSurZip = () => {
    setIsExporting(true);
    setActionMessage('Generating macOS Big Sur .app bundle & 1-Click ZIP installer...');
    try {
      bigSurIntegrationService.downloadBigSurZip();
      setActionMessage('macOS Big Sur 1-Click ZIP installer downloaded successfully!');
    } catch (err: any) {
      setActionMessage(`Error: ${err?.message || 'Export failed'}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handlePushUpdate = async () => {
    setIsPushing(true);
    setActionMessage('Initiating tethered push update to connected device...');
    try {
      await tetheredPushService.pushUpdateToDevice();
      setActionMessage('Push update successfully transferred and executed on tethered device!');
    } catch (err: any) {
      setActionMessage(`Push failed: ${err?.message || 'Check connection'}`);
    } finally {
      setIsPushing(false);
    }
  };

  const handleConnectUsb = async () => {
    try {
      setActionMessage('Requesting WebUSB device access...');
      await adbService.connectUsb();
      setActionMessage('Connected to tethered USB device successfully!');
    } catch (err: any) {
      setActionMessage(`USB connection failed: ${err?.message}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="relative w-full max-w-4xl h-[85vh] bg-[#1e1e1e]/90 border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-100 backdrop-blur-2xl"
      >
        {/* macOS Big Sur Window Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-white/5 border-b border-white/10 select-none">
          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="w-3 h-3 rounded-full bg-rose-500 hover:bg-rose-600 transition-colors cursor-pointer"
              title="Close"
            />
            <div className="w-3 h-3 rounded-full bg-amber-500 hover:bg-amber-600 transition-colors" />
            <div className="w-3 h-3 rounded-full bg-emerald-500 hover:bg-emerald-600 transition-colors" />
            <span className="ml-3 text-xs font-medium text-slate-300 tracking-wide flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-blue-400" />
              macOS Big Sur & Tethered Push Hub
            </span>
          </div>

          <div className="flex items-center space-x-1 bg-black/30 p-1 rounded-lg border border-white/10 text-xs">
            <button
              onClick={() => setActiveTab('bigsur')}
              className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                activeTab === 'bigsur' ? 'bg-blue-600 text-white font-medium shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Big Sur .app
            </button>
            <button
              onClick={() => setActiveTab('tether')}
              className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                activeTab === 'tether' ? 'bg-blue-600 text-white font-medium shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Tethered Push
            </button>
            <button
              onClick={() => setActiveTab('manifest')}
              className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                activeTab === 'manifest' ? 'bg-blue-600 text-white font-medium shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              System Manifest
            </button>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {actionMessage && (
            <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-300 text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-400 animate-pulse" />
                {actionMessage}
              </span>
              <button onClick={() => setActionMessage(null)} className="text-xs text-slate-400 hover:text-white">Dismiss</button>
            </div>
          )}

          {activeTab === 'bigsur' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white/5 border border-white/10 rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg mb-4">
                      <Archive className="w-6 h-6 text-white" />
                    </div>
                    <h3 className="text-base font-semibold text-white">1-Click ZIP Installer</h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Packages the entire runtime, server, VFS, and WebGPU renderer into a standard macOS .app bundle & install script.
                    </p>
                  </div>
                  <button
                    onClick={handleDownloadBigSurZip}
                    disabled={isExporting}
                    className="mt-5 w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-medium transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    {isExporting ? 'Packaging...' : 'Download Big Sur .app Zip'}
                  </button>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg mb-4">
                      <Terminal className="w-6 h-6 text-white" />
                    </div>
                    <h3 className="text-base font-semibold text-white">Autocompile & Launch</h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Upon unzipping, the automated \`install-bigsur.sh\` script configures permissions and initializes the local execution environment.
                    </p>
                  </div>
                  <div className="mt-5 py-2 px-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-[11px] text-emerald-300 font-mono text-center">
                    install-bigsur.sh ready
                  </div>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center shadow-lg mb-4">
                      <Layers className="w-6 h-6 text-white" />
                    </div>
                    <h3 className="text-base font-semibold text-white">Big Sur Aesthetics</h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Features glassmorphism blur menus, round-cornered window controls, dock bar integration, and dynamic wallpaper shaders.
                    </p>
                  </div>
                  <div className="mt-5 py-2 px-3 bg-purple-500/10 border border-purple-500/30 rounded-xl text-[11px] text-purple-300 font-mono text-center">
                    Glassmorphism 24px active
                  </div>
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-medium text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-blue-400" />
                  macOS Bundle Structure Overview
                </h4>
                <pre className="text-xs font-mono bg-black/40 p-4 rounded-xl text-slate-300 overflow-x-auto border border-white/5">
{`GaiaOSBigSur.app/
├── Contents/
│   ├── Info.plist                  # macOS Big Sur bundle descriptor & CFBundleIdentifier
│   ├── MacOS/
│   │   └── launch-gaia.sh          # Standalone executable runner script
│   └── Resources/
│       ├── package.json            # Runtime dependencies & scripts
│       ├── server.ts               # Express middleware & Vite proxy bridge
│       └── src/                    # 100% WebGPU renderer, VFS, & AI sentiment engine
├── install-bigsur.sh               # 1-click automatic installer for /Applications
└── README.md                       # Quick start instructions`}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'tether' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white/5 border border-white/10 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-white flex items-center gap-2">
                      <Smartphone className="w-5 h-5 text-blue-400" />
                      Tethered Connection Status
                    </h3>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1.5 ${
                      adbService.isConnected() ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}>
                      <span className={`w-2 h-2 rounded-full ${adbService.isConnected() ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                      {adbService.isConnected() ? 'Connected' : 'Disconnected'}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs text-slate-300">
                    <div className="flex justify-between py-1 border-b border-white/5">
                      <span className="text-slate-400">Target Device:</span>
                      <span className="font-mono text-white">{adbState.productName || 'None'}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-white/5">
                      <span className="text-slate-400">Connection Mode:</span>
                      <span className="font-mono text-white uppercase">{adbState.mode}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-white/5">
                      <span className="text-slate-400">Serial:</span>
                      <span className="font-mono text-white">{adbState.serial || 'N/A'}</span>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={handleConnectUsb}
                      className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-medium transition-all shadow flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Wifi className="w-3.5 h-3.5" />
                      Connect WebUSB
                    </button>
                    <button
                      onClick={() => adbService.disconnect()}
                      disabled={!adbService.isConnected()}
                      className="py-2 px-3 bg-white/10 hover:bg-white/20 text-slate-300 rounded-xl text-xs font-medium transition-all cursor-pointer disabled:opacity-40"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-xl p-5 space-y-4 flex flex-col justify-between">
                  <div>
                    <h3 className="text-base font-semibold text-white flex items-center gap-2">
                      <Upload className="w-5 h-5 text-emerald-400" />
                      Bidirectional Push Updates
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Push compiled application updates, VFS file changes, and Big Sur bundles directly to the tethered device in real-time.
                    </p>
                    <div className="mt-4 p-3 bg-black/30 rounded-xl border border-white/5 space-y-1 text-xs">
                      <div className="text-slate-400">Sync Status: <span className="text-white font-mono">{tetherState.status}</span></div>
                      <div className="text-slate-400">Last Action: <span className="text-white font-mono">{tetherState.lastOperation}</span></div>
                      <div className="text-slate-400">Bytes Transferred: <span className="text-white font-mono">{tetherState.bytesTransferred} bytes</span></div>
                    </div>
                  </div>

                  <button
                    onClick={handlePushUpdate}
                    disabled={isPushing || !adbService.isConnected()}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-medium transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${isPushing ? 'animate-spin' : ''}`} />
                    {isPushing ? 'Pushing Update...' : 'Push App Update to Device'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'manifest' && (
            <div className="space-y-4">
              <div className="bg-white/5 border border-white/10 rounded-xl p-5 space-y-4">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-purple-400" />
                  {DEFAULT_BIGSUR_MANIFEST.appName} Manifest v{DEFAULT_BIGSUR_MANIFEST.version}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {DEFAULT_BIGSUR_MANIFEST.description}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  {DEFAULT_BIGSUR_MANIFEST.features.map((feat, idx) => (
                    <div key={idx} className="flex items-center gap-2.5 p-2.5 bg-black/30 rounded-xl border border-white/5 text-xs text-slate-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-white/5 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
          <span>macOS Big Sur Integration • 1-Click ZIP Packager • Tethered Push Sync</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </motion.div>
    </div>
  );
};
