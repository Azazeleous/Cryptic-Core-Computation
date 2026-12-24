import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Cpu,
  Monitor,
  Terminal,
  Shield,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  HardDrive
} from 'lucide-react';
import { multiOsIntegrationService, OperatingSystemId, MULTI_OS_PROFILES } from '../services/multiOsIntegrationService';

interface MultiOsBootSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MultiOsBootSelectorModal: React.FC<MultiOsBootSelectorModalProps> = ({ isOpen, onClose }) => {
  const [selectedOs, setSelectedOs] = useState<OperatingSystemId>('bigsur');
  const [isBooting, setIsBooting] = useState(false);
  const [bootProgress, setBootProgress] = useState(0);

  if (!isOpen) return null;

  const handleBoot = async () => {
    setIsBooting(true);
    setBootProgress(20);
    setTimeout(async () => {
      setBootProgress(60);
      await multiOsIntegrationService.bootOs(selectedOs);
      setBootProgress(100);
      setTimeout(() => {
        setIsBooting(false);
        onClose();
      }, 500);
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-xl p-4 select-none">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-3xl bg-[#0d1117] border border-blue-500/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-100 font-mono"
      >
        {/* UEFI / BIOS Boot Loader Header */}
        <div className="px-6 py-4 bg-blue-950/40 border-b border-blue-500/30 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Cpu className="w-5 h-5 text-blue-400 animate-pulse" />
            <div>
              <h2 className="text-sm font-bold text-white tracking-wider">GAIA UEFI MULTI-BOOT LOADER v4.2</h2>
              <p className="text-[10px] text-slate-400">Select Operating System Partition & File System Image</p>
            </div>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
            SECURE BOOT ACTIVE
          </span>
        </div>

        {/* OS Selection List */}
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(MULTI_OS_PROFILES) as OperatingSystemId[]).map((id) => {
              const p = MULTI_OS_PROFILES[id];
              const isSelected = selectedOs === id;
              return (
                <div
                  key={id}
                  onClick={() => setSelectedOs(id)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
                    isSelected
                      ? 'bg-blue-600/20 border-blue-500 shadow-lg shadow-blue-500/10'
                      : 'bg-white/5 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white ${
                        id === 'bigsur' ? 'bg-gradient-to-br from-blue-500 to-indigo-600' :
                        id === 'windows10' ? 'bg-gradient-to-br from-cyan-500 to-blue-600' :
                        id === 'chromeos' ? 'bg-gradient-to-br from-indigo-500 to-purple-600' :
                        'bg-gradient-to-br from-emerald-500 to-teal-600'
                      }`}>
                        {id === 'bigsur' ? '🍎' : id === 'windows10' ? '🪟' : id === 'chromeos' ? '🌐' : '⚡'}
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white">{p.name}</div>
                        <div className="text-[10px] text-slate-400">v{p.version} • {p.kernel}</div>
                      </div>
                    </div>
                    {isSelected && <CheckCircle2 className="w-5 h-5 text-blue-400" />}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{p.description}</p>
                  <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[10px] text-slate-400 font-mono">
                    <span>Mount: {p.vfsMountRoot}</span>
                    <span className="text-blue-400">Ready to Boot</span>
                  </div>
                </div>
              );
            })}
          </div>

          {isBooting && (
            <div className="space-y-2 pt-2">
              <div className="flex justify-between text-xs text-blue-300">
                <span>Booting {MULTI_OS_PROFILES[selectedOs].name}...</span>
                <span>{bootProgress}%</span>
              </div>
              <div className="w-full h-2 bg-black/60 rounded-full overflow-hidden border border-white/10">
                <div
                  className="h-full bg-blue-500 transition-all duration-300"
                  style={{ width: `${bootProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-white/5 border-t border-white/10 flex items-center justify-between text-xs">
          <span className="text-slate-400 flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-amber-400" />
            VFS Engram Memory Mapped
          </span>
          <div className="flex space-x-3">
            <button
              onClick={onClose}
              disabled={isBooting}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleBoot}
              disabled={isBooting}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition-all shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isBooting ? 'Booting...' : 'Boot Selected OS'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
