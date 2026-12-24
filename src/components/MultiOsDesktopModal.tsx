import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Monitor,
  Command,
  Layout,
  Terminal,
  Folder,
  Settings,
  Cpu,
  RefreshCw,
  X,
  Sparkles,
  Layers,
  Shield,
  CheckCircle2
} from 'lucide-react';
import { multiOsIntegrationService, OperatingSystemId, MULTI_OS_PROFILES } from '../services/multiOsIntegrationService';
import { vfs } from '../services/vfsService';

interface MultiOsDesktopModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MultiOsDesktopModal: React.FC<MultiOsDesktopModalProps> = ({ isOpen, onClose }) => {
  const [activeOs, setActiveOs] = useState<OperatingSystemId>(multiOsIntegrationService.getActiveOs());
  const [currentDir, setCurrentDir] = useState('/root');
  const [dirListing, setDirListing] = useState<any[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    return multiOsIntegrationService.subscribe(setActiveOs);
  }, []);

  useEffect(() => {
    try {
      const snap = vfs.getDirectorySnapshot(currentDir);
      setDirListing(snap.entries);
    } catch {
      setDirListing([]);
    }
  }, [currentDir, isOpen]);

  if (!isOpen) return null;

  const profile = MULTI_OS_PROFILES[activeOs];

  const handleBootOs = async (osId: OperatingSystemId) => {
    try {
      await multiOsIntegrationService.bootOs(osId);
      setStatusMessage(`Successfully booted into ${MULTI_OS_PROFILES[osId].name}`);
    } catch (err: any) {
      setStatusMessage(`Boot error: ${err?.message}`);
    }
  };

  const handleSelectFile = (fileName: string) => {
    const fullPath = `${currentDir}/${fileName}`.replace(/\/+/g, '/');
    try {
      const content = vfs.readFile(currentDir, fileName);
      setSelectedFile(fullPath);
      setFileContent(content);
    } catch (err: any) {
      setStatusMessage(`Cannot read ${fileName}: ${err?.message}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xl p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className={`relative w-full max-w-5xl h-[88vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col border ${
          activeOs === 'bigsur'
            ? 'bg-[#1e1e24]/95 border-blue-500/30 text-slate-100'
            : activeOs === 'windows10'
            ? 'bg-[#1e1e1e]/95 border-cyan-500/30 text-slate-100'
            : activeOs === 'chromeos'
            ? 'bg-[#202124]/95 border-indigo-500/30 text-slate-100'
            : 'bg-black/95 border-emerald-500/30 text-emerald-400'
        }`}
      >
        {/* OS Top Bar / Window Header */}
        <div className={`flex items-center justify-between px-4 py-2.5 border-b select-none ${
          activeOs === 'bigsur' ? 'bg-white/5 border-white/10' : activeOs === 'windows10' ? 'bg-[#0078D4]/20 border-white/10' : 'bg-black/40 border-white/10'
        }`}>
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-1.5">
              <button onClick={onClose} className="w-3 h-3 rounded-full bg-rose-500 hover:bg-rose-600 transition-colors" />
              <div className="w-3 h-3 rounded-full bg-amber-500 hover:bg-amber-600 transition-colors" />
              <div className="w-3 h-3 rounded-full bg-emerald-500 hover:bg-emerald-600 transition-colors" />
            </div>
            <span className="text-xs font-semibold tracking-wide flex items-center gap-2">
              <Monitor className="w-3.5 h-3.5 text-blue-400" />
              {profile.name} v{profile.version} — [{profile.kernel}]
            </span>
          </div>

          <div className="flex items-center space-x-1 bg-black/40 p-1 rounded-lg border border-white/10 text-xs">
            {(Object.keys(MULTI_OS_PROFILES) as OperatingSystemId[]).map((id) => (
              <button
                key={id}
                onClick={() => handleBootOs(id)}
                className={`px-3 py-1 rounded-md transition-all cursor-pointer font-medium ${
                  activeOs === id ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                {MULTI_OS_PROFILES[id].name.split(' ')[0]}
              </button>
            ))}
          </div>

          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Desktop Workspace Body */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-4 overflow-hidden">
          {/* Sidebar Navigation */}
          <div className="border-r border-white/10 bg-black/30 p-4 space-y-4 overflow-y-auto">
            <div className="space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Environment Profile</span>
              <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-1.5 text-xs">
                <div className="font-semibold text-white">{profile.name}</div>
                <div className="text-slate-400">{profile.description}</div>
                <div className="text-[10px] font-mono text-blue-400 pt-1">{profile.bootSplashText}</div>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Virtual File System</span>
              <div className="space-y-1 text-xs">
                {['/root', '/bin', '/opt/features', '/usr/lib/ai', '/var/log'].map((d) => (
                  <button
                    key={d}
                    onClick={() => setCurrentDir(d)}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors flex items-center gap-2 cursor-pointer ${
                      currentDir === d ? 'bg-blue-600/30 text-blue-300 border border-blue-500/30' : 'hover:bg-white/5 text-slate-300'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5 text-amber-400" />
                    <span className="font-mono">{d}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Main File Explorer & Workspace Viewer */}
          <div className="col-span-3 flex flex-col bg-[#121216]/60">
            <div className="px-4 py-3 border-b border-white/10 bg-white/5 flex items-center justify-between text-xs">
              <span className="font-mono text-slate-300">Path: {currentDir}</span>
              {statusMessage && <span className="text-blue-400 font-medium">{statusMessage}</span>}
            </div>

            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 overflow-hidden">
              <div className="p-4 overflow-y-auto border-r border-white/10 space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2 block">Directory Contents</span>
                {dirListing.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => handleSelectFile(item.name)}
                    className="p-2.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 flex items-center justify-between text-xs cursor-pointer transition-all"
                  >
                    <span className="font-mono text-slate-200 flex items-center gap-2">
                      <Folder className={`w-3.5 h-3.5 ${item.isDir ? 'text-amber-400' : 'text-blue-400'}`} />
                      {item.name}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{item.isDir ? 'dir' : `${item.size}B`}</span>
                  </div>
                ))}
              </div>

              <div className="p-4 overflow-y-auto flex flex-col bg-black/30">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2">File Preview</span>
                {selectedFile ? (
                  <div className="flex-1 flex flex-col space-y-2">
                    <span className="text-xs font-mono text-blue-300">{selectedFile}</span>
                    <pre className="flex-1 p-3 bg-black/60 rounded-xl border border-white/10 text-xs font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap">
                      {fileContent}
                    </pre>
                  </div>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-500 font-mono">
                    Select a file to inspect its engram memory
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-white/5 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
          <span>Multi-OS Boot Environment • VFS Partition Sync Active</span>
          <button onClick={onClose} className="px-4 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg cursor-pointer">
            Close Desktop
          </button>
        </div>
      </motion.div>
    </div>
  );
};
