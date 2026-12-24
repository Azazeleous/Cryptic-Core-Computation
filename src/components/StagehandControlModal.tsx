/**
 * Stagehand & Dynamic Environment Control Modal
 *
 * Unified inspector for:
 *   1. Stagehand Agentic DOM & Remote HTTPS Automation (observe / act / extract / navigate)
 *   2. Dynamic File Access across Server Workspace (read/search + workspace-data/ write) & Client VFS
 *   3. Live Gemini Environment Mutation Parameters
 */

import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Eye,
  FileCode2,
  FolderOpen,
  Globe,
  Play,
  RefreshCw,
  Save,
  Search,
  Sliders,
  X,
} from 'lucide-react';
import { stagehandService, type StagehandHistoryEntry, type StagehandObservedElement } from '../services/stagehandService';
import { vfs } from '../services/vfsService';
import type { EnvironmentState, TopologyType, SentimentType } from '../types';

interface StagehandControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  envState: EnvironmentState;
  setEnvState: React.Dispatch<React.SetStateAction<EnvironmentState>>;
}

interface WorkspaceEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: number;
}

export const StagehandControlModal: React.FC<StagehandControlModalProps> = ({
  isOpen,
  onClose,
  envState,
  setEnvState,
}) => {
  const [activeTab, setActiveTab] = useState<'stagehand' | 'files' | 'environment'>('stagehand');

  // Stagehand state
  const [observed, setObserved] = useState<StagehandObservedElement[]>([]);
  const [shHistory, setShHistory] = useState<StagehandHistoryEntry[]>([]);
  const [instruction, setInstruction] = useState('');
  const [remoteUrl, setRemoteUrl] = useState('');
  const [shBusy, setShBusy] = useState(false);
  const [shStatus, setShStatus] = useState<any>(null);
  const [extractResult, setExtractResult] = useState<string>('');

  // Dynamic Workspace + VFS File Access state
  const [fsScope, setFsScope] = useState<'workspace' | 'vfs'>('workspace');
  const [wsDir, setWsDir] = useState('.');
  const [wsEntries, setWsEntries] = useState<WorkspaceEntry[]>([]);
  const [wsSearchQuery, setWsSearchQuery] = useState('');
  const [wsSearchHits, setWsSearchHits] = useState<any[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState('');
  const [filePreview, setFilePreview] = useState('');
  const [sandboxPath, setSandboxPath] = useState('notes/gemini-env-report.md');
  const [sandboxContent, setSandboxContent] = useState('');
  const [fsNotice, setFsNotice] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setShHistory(stagehandService.getHistory());
    setObserved(stagehandService.getLastObserved());

    fetch('/api/stagehand/status')
      .then((r) => r.json())
      .then((d) => setShStatus(d))
      .catch(() => setShStatus(null));

    const onUpdated = () => {
      setShHistory(stagehandService.getHistory());
      setObserved(stagehandService.getLastObserved());
    };
    window.addEventListener('gaia:stagehand-updated', onUpdated);
    return () => window.removeEventListener('gaia:stagehand-updated', onUpdated);
  }, [isOpen]);

  const loadWorkspaceDir = async (dir: string) => {
    setFsNotice('');
    try {
      const resp = await fetch(`/api/fs/list?dir=${encodeURIComponent(dir)}`);
      const data = await resp.json();
      if (data.ok) {
        setWsDir(data.directory || dir);
        setWsEntries(data.entries || []);
      } else {
        setFsNotice(data.error || 'Unable to list directory');
      }
    } catch (err: any) {
      setFsNotice(String(err?.message || err));
    }
  };

  useEffect(() => {
    if (isOpen && activeTab === 'files') {
      if (fsScope === 'workspace') {
        loadWorkspaceDir(wsDir);
      } else {
        const snap = vfs.getDirectorySnapshot();
        setWsEntries(
          snap.entries.map((e) => ({
            name: e.name,
            path: e.path,
            type: e.isDir ? 'directory' : 'file',
            size: e.size,
          }))
        );
      }
    }
  }, [isOpen, activeTab, fsScope]);

  if (!isOpen) return null;

  const handleObserve = () => {
    const items = stagehandService.observe(instruction);
    setObserved(items);
  };

  const handleRunAct = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!instruction.trim() && !remoteUrl.trim()) return;
    setShBusy(true);
    try {
      const res = remoteUrl.trim()
        ? await stagehandService.executeRemote('extract', instruction.trim() || 'Extract page outline', remoteUrl.trim(), envState)
        : await stagehandService.act(instruction.trim());
      setShHistory(stagehandService.getHistory());
      if (res.detail?.remotePage || res.detail?.extracted) {
        setExtractResult(JSON.stringify(res.detail, null, 2));
      }
    } finally {
      setShBusy(false);
    }
  };

  const handleExtract = () => {
    const ex = stagehandService.extract('Extract live DOM & environment state', envState);
    setExtractResult(JSON.stringify(ex, null, 2));
  };

  const handleOpenWorkspaceEntry = async (entry: WorkspaceEntry) => {
    if (fsScope === 'vfs') {
      if (entry.type === 'directory') {
        vfs.setCurrentWorkingDirectory(entry.path);
        const snap = vfs.getDirectorySnapshot(entry.path);
        setWsEntries(
          snap.entries.map((e) => ({
            name: e.name,
            path: e.path,
            type: e.isDir ? 'directory' : 'file',
            size: e.size,
          }))
        );
      } else {
        try {
          const text = vfs.readFile('/', entry.path);
          setSelectedFilePath(entry.path);
          setFilePreview(text);
        } catch (err: any) {
          setFsNotice(String(err?.message || err));
        }
      }
      return;
    }

    if (entry.type === 'directory') {
      await loadWorkspaceDir(entry.path);
      return;
    }
    try {
      const resp = await fetch('/api/fs/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: entry.path, startLine: 1, maxLines: 160 }),
      });
      const data = await resp.json();
      if (data.ok) {
        setSelectedFilePath(data.path);
        setFilePreview(data.content || '');
      } else {
        setFsNotice(data.error || 'Read failed');
      }
    } catch (err: any) {
      setFsNotice(String(err?.message || err));
    }
  };

  const handleSearchFiles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsSearchQuery.trim()) return;
    setFsNotice('');
    if (fsScope === 'vfs') {
      const hits = vfs.search(wsSearchQuery.trim());
      setWsSearchHits(hits.map((h) => ({ path: h.path, line: 1, preview: h.matchSnippet || h.name })));
      return;
    }
    try {
      const resp = await fetch('/api/fs/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: wsSearchQuery.trim(), directory: wsDir || '.' }),
      });
      const data = await resp.json();
      if (data.ok) {
        setWsSearchHits(data.matches || []);
      } else {
        setFsNotice(data.error || 'Search failed');
      }
    } catch (err: any) {
      setFsNotice(String(err?.message || err));
    }
  };

  const handleSandboxWrite = async () => {
    if (!sandboxPath.trim()) return;
    setFsNotice('');
    if (fsScope === 'vfs') {
      try {
        const abs = vfs.writeFile('/root', sandboxPath.trim(), sandboxContent, false);
        setFsNotice(`Wrote VFS file: ${abs}`);
      } catch (err: any) {
        setFsNotice(String(err?.message || err));
      }
      return;
    }
    try {
      const resp = await fetch('/api/fs/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: sandboxPath.trim(), content: sandboxContent, append: false }),
      });
      const data = await resp.json();
      if (data.ok) {
        setFsNotice(`Saved sandbox artifact: ${data.path} (${data.sizeBytes} B)`);
        if (wsDir === 'workspace-data') await loadWorkspaceDir('workspace-data');
      } else {
        setFsNotice(data.error || 'Write failed');
      }
    } catch (err: any) {
      setFsNotice(String(err?.message || err));
    }
  };

  return (
    <div
      className="fixed inset-0 z-[158] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Stagehand & Dynamic Environment Control"
    >
      <div
        className="w-full max-w-5xl h-[84vh] bg-[#0b101b] border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col text-slate-100 font-mono"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0d1322] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Bot className="w-4 h-4 text-sky-400" />
              <span>Stagehand Automation &amp; Dynamic Environment Bridge</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              DOM Engine: Active · Workspace Read + Sandbox Write: Ready · Remote Cloud Browser:{' '}
              {shStatus?.capabilities?.browserbaseCloudRemote ? 'Connected' : 'Local DOM/HTTP Mode'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            aria-label="Close Stagehand panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-2.5 border-b border-slate-800 bg-[#0c1220] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('stagehand')}
            className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'stagehand'
                ? 'bg-sky-950/60 border-sky-500/50 text-sky-200'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Stagehand DOM &amp; Web</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('files')}
            className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'files'
                ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-200'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Dynamic File Access</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('environment')}
            className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'environment'
                ? 'bg-violet-950/50 border-violet-500/50 text-violet-200'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Environment Controls</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col p-5 gap-4">
          {activeTab === 'stagehand' && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left: Runner & Observed Controls */}
              <div className="flex flex-col min-h-0 gap-3">
                <form onSubmit={handleRunAct} className="space-y-2.5 bg-slate-950/70 border border-slate-800 rounded-lg p-3.5">
                  <div className="text-xs text-slate-300 font-semibold">Run Stagehand Instruction</div>
                  <input
                    type="text"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    placeholder='e.g. "open consciousness chat" or "extract page summary"'
                    className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                  <div className="flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <input
                      type="text"
                      value={remoteUrl}
                      onChange={(e) => setRemoteUrl(e.target.value)}
                      placeholder="Optional public https:// URL to inspect remotely"
                      className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={shBusy}
                      className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>{shBusy ? 'Running...' : 'Execute Act'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleObserve}
                      className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Observe DOM</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExtract}
                      className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Activity className="w-3 h-3" />
                      <span>Extract State</span>
                    </button>
                  </div>
                </form>

                <div className="flex-1 min-h-0 flex flex-col bg-slate-950/60 border border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-800 text-xs text-slate-300 flex items-center justify-between">
                    <span>Observed Interactive DOM Elements ({observed.length})</span>
                    <button
                      type="button"
                      onClick={handleObserve}
                      className="text-sky-400 hover:text-sky-300 cursor-pointer flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Scan</span>
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1">
                    {observed.length === 0 ? (
                      <div className="text-xs text-slate-500 p-3">
                        Click &quot;Observe DOM&quot; to index interactive elements in the active environment.
                      </div>
                    ) : (
                      observed.map((el) => (
                        <button
                          key={el.id}
                          type="button"
                          onClick={() => stagehandService.act(el.label, { targetId: el.id })}
                          className="w-full text-left px-2.5 py-1.5 rounded hover:bg-slate-900 border border-transparent hover:border-slate-800 flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <span className="text-slate-200 truncate">{el.label}</span>
                          <span className="text-[11px] text-sky-400 shrink-0">
                            {el.id} · {el.tag}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Execution History & Extract Output */}
              <div className="flex flex-col min-h-0 gap-3">
                <div className="flex-1 min-h-0 flex flex-col bg-slate-950/60 border border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-800 text-xs text-slate-300">
                    Stagehand Execution Log ({shHistory.length})
                  </div>
                  <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                    {shHistory.length === 0 ? (
                      <div className="text-xs text-slate-500 p-2">No Stagehand actions run yet.</div>
                    ) : (
                      shHistory.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 rounded border border-slate-800 bg-slate-900/60 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="uppercase text-sky-300 font-semibold">{item.action}</span>
                            <span
                              className={
                                item.status === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                              }
                            >
                              {item.status}
                            </span>
                          </div>
                          <div className="text-slate-200">{item.summary}</div>
                          <div className="text-[11px] text-slate-500 truncate">{item.instruction}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {extractResult && (
                  <div className="h-44 flex flex-col bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
                    <div className="px-3 py-1.5 border-b border-slate-800 text-xs text-slate-300">
                      Extracted Payload
                    </div>
                    <pre className="flex-1 overflow-auto p-3 text-[11px] text-slate-300 whitespace-pre-wrap">
                      {extractResult}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* File List & Search */}
              <div className="lg:col-span-5 flex flex-col min-h-0 gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFsScope('workspace')}
                      className={`px-2.5 py-1 rounded text-xs border cursor-pointer ${
                        fsScope === 'workspace'
                          ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Server Workspace
                    </button>
                    <button
                      type="button"
                      onClick={() => setFsScope('vfs')}
                      className={`px-2.5 py-1 rounded text-xs border cursor-pointer ${
                        fsScope === 'vfs'
                          ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      In-App VFS
                    </button>
                  </div>
                  {fsScope === 'workspace' && wsDir !== '.' && (
                    <button
                      type="button"
                      onClick={() => {
                        const parent = wsDir.includes('/')
                          ? wsDir.slice(0, wsDir.lastIndexOf('/'))
                          : '.';
                        loadWorkspaceDir(parent || '.');
                      }}
                      className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      .. (Up)
                    </button>
                  )}
                </div>

                <form onSubmit={handleSearchFiles} className="flex gap-2">
                  <input
                    type="text"
                    value={wsSearchQuery}
                    onChange={(e) => setWsSearchQuery(e.target.value)}
                    placeholder="Search symbol or text..."
                    className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-white cursor-pointer flex items-center gap-1"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Find</span>
                  </button>
                </form>

                {fsNotice && (
                  <div className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-amber-300">
                    {fsNotice}
                  </div>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto bg-slate-950/60 border border-slate-800 rounded-lg p-2 space-y-1">
                  <div className="text-[11px] text-slate-500 px-1.5 pb-1">
                    {fsScope === 'workspace' ? `Root: ${wsDir}` : `VFS CWD: ${vfs.getCurrentWorkingDirectory()}`}
                  </div>
                  {wsEntries.map((entry) => (
                    <button
                      key={entry.path}
                      type="button"
                      onClick={() => handleOpenWorkspaceEntry(entry)}
                      className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-900 text-xs flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className={entry.type === 'directory' ? 'text-sky-300' : 'text-slate-200'}>
                        {entry.type === 'directory' ? `${entry.name}/` : entry.name}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {entry.type === 'directory' ? 'DIR' : `${entry.size} B`}
                      </span>
                    </button>
                  ))}
                  {wsSearchHits.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-slate-800 space-y-1">
                      <div className="text-[11px] text-emerald-400 px-1.5">Search Hits ({wsSearchHits.length})</div>
                      {wsSearchHits.map((hit, i) => (
                        <button
                          key={`${hit.path}-${i}`}
                          type="button"
                          onClick={() =>
                            handleOpenWorkspaceEntry({
                              name: hit.path,
                              path: hit.path,
                              type: 'file',
                              size: 0,
                            })
                          }
                          className="w-full text-left px-2 py-1 rounded hover:bg-slate-900 text-[11px] text-slate-300 cursor-pointer"
                        >
                          <div className="text-sky-300">{hit.path}:{hit.line}</div>
                          <div className="truncate text-slate-500">{hit.preview}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Preview & Sandbox Writer */}
              <div className="lg:col-span-7 flex flex-col min-h-0 gap-3">
                <div className="flex-1 min-h-0 flex flex-col bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-800 text-xs text-slate-300 flex items-center gap-2">
                    <FileCode2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="truncate">{selectedFilePath || 'Select a file to inspect'}</span>
                  </div>
                  <pre className="flex-1 overflow-auto p-3 text-xs text-slate-200 whitespace-pre-wrap">
                    {filePreview || '// File contents will appear here'}
                  </pre>
                </div>

                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-2">
                  <div className="text-xs text-slate-300 font-semibold">
                    {fsScope === 'workspace' ? 'Write to Sandbox (workspace-data/)' : 'Write to In-App VFS'}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={sandboxPath}
                      onChange={(e) => setSandboxPath(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-xs text-white"
                      placeholder="notes/output.md"
                    />
                    <button
                      type="button"
                      onClick={handleSandboxWrite}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={sandboxContent}
                    onChange={(e) => setSandboxContent(e.target.value)}
                    placeholder="Dynamic content..."
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'environment' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 overflow-y-auto">
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 space-y-3 text-xs">
                <div className="text-slate-200 font-semibold">Live Visual &amp; Acoustic Parameters</div>
                <label className="block space-y-1">
                  <span className="text-slate-400">Topology</span>
                  <select
                    value={envState.topology}
                    onChange={(e) =>
                      setEnvState((prev) => ({ ...prev, topology: e.target.value as TopologyType }))
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-white"
                  >
                    {[
                      'sierpinski_hypercube',
                      'neural',
                      'torus',
                      'tesseract',
                      'singularity',
                      'galaxy',
                      'galaxy_vfs',
                      'dna',
                      'spindle',
                      'mathematical_resonance',
                      'forest',
                      'cybercity',
                      'earth_nasa',
                    ].map((top) => (
                      <option key={top} value={top}>
                        {top}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-400">Sentiment Field</span>
                  <select
                    value={envState.sentiment}
                    onChange={(e) =>
                      setEnvState((prev) => ({ ...prev, sentiment: e.target.value as SentimentType }))
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-white"
                  >
                    {[
                      'cyberpunk',
                      'analytical',
                      'energetic',
                      'tranquil',
                      'cosmic',
                      'creative',
                      'nature',
                      'chaos',
                      'alarm',
                    ].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-400">Speed: {envState.speed.toFixed(2)}</span>
                  <input
                    type="range"
                    min="0.2"
                    max="3.0"
                    step="0.05"
                    value={envState.speed}
                    onChange={(e) =>
                      setEnvState((prev) => ({ ...prev, speed: parseFloat(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-400">Turbulence: {envState.turbulence.toFixed(2)}</span>
                  <input
                    type="range"
                    min="0.1"
                    max="2.2"
                    step="0.05"
                    value={envState.turbulence}
                    onChange={(e) =>
                      setEnvState((prev) => ({ ...prev, turbulence: parseFloat(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 space-y-2 text-xs">
                <div className="text-slate-200 font-semibold">Current Environment Telemetry</div>
                <pre className="text-[11px] text-slate-300 whitespace-pre-wrap">
                  {JSON.stringify(
                    {
                      topology: envState.topology,
                      sentiment: envState.sentiment,
                      primaryColor: envState.primaryColor,
                      secondaryColor: envState.secondaryColor,
                      speed: envState.speed,
                      gravity: envState.gravity,
                      turbulence: envState.turbulence,
                      harmonicResonance: envState.harmonicResonance,
                      terminalDock: envState.terminalDock,
                      terminalOpacity: envState.terminalOpacity,
                      voiceProfile: envState.voiceProfile,
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
