import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Bluetooth,
  CheckCircle2,
  Cpu,
  Download,
  FolderInput,
  FolderOpen,
  HardDrive,
  Network,
  PackageCheck,
  Radio,
  RefreshCw,
  Terminal,
  Upload,
  Usb,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import {
  adaptiveFrameworkService,
  AdaptiveFrameworkProfile,
  FrameworkPresetId,
} from '../services/adaptiveFrameworkService';
import {
  AdoptedProjectContext,
  projectAdoptionService,
} from '../services/projectAdoptionService';
import {
  downloadAutocompileAppZip,
  generateAutocompileBootstrapFiles,
} from '../services/appBundleService';
import { loadZipIntoVfs } from '../services/zipArchiveService';
import { vfs } from '../services/vfsService';

interface AdaptiveWorkspaceHubModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PRESET_CARDS: Array<{ id: FrameworkPresetId; title: string; subtitle: string }> = [
  { id: 'adaptive-auto', title: 'Adaptive Auto', subtitle: 'Balances GPU + USB/Audio/BLE/Network automatically' },
  { id: 'hardware-studio', title: 'Hardware Studio', subtitle: 'Max WebUSB, 48kHz WebAudio DSP, BLE, Serial & HID' },
  { id: 'fullstack-edge', title: 'Fullstack Edge', subtitle: 'AI orchestration, Network WS mesh & sandbox builds' },
  { id: 'minimal-cli', title: 'Minimal CLI', subtitle: 'Low-overhead network & terminal compute profile' },
];

export const AdaptiveWorkspaceHubModal: React.FC<AdaptiveWorkspaceHubModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'adopt' | 'framework' | 'bundle'>('adopt');
  const [framework, setFramework] = useState<AdaptiveFrameworkProfile>(() =>
    adaptiveFrameworkService.getProfile()
  );
  const [adoptedList, setAdoptedList] = useState<AdoptedProjectContext[]>(() =>
    projectAdoptionService.listAdoptedProjects()
  );
  const [activeProject, setActiveProject] = useState<AdoptedProjectContext | null>(() =>
    projectAdoptionService.getActiveProject()
  );

  const [vfsAdoptInput, setVfsAdoptInput] = useState('/mnt/zip');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [bundleFilename, setBundleFilename] = useState('HyperTerminal-OS-Autocompile.zip');
  const [bundlePreset, setBundlePreset] = useState<FrameworkPresetId>(() =>
    adaptiveFrameworkService.getProfile().preset
  );
  const [includeAdoptedInBundle, setIncludeAdoptedInBundle] = useState(true);
  const [previewBootstrapKey, setPreviewBootstrapKey] = useState<string>('scripts/autocompile-bootstrap.mjs');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsubFw = adaptiveFrameworkService.subscribe((next) => {
      setFramework(next);
    });
    const unsubAdopt = projectAdoptionService.subscribe(() => {
      setAdoptedList(projectAdoptionService.listAdoptedProjects());
      setActiveProject(projectAdoptionService.getActiveProject());
    });
    const onOpenTab = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: 'adopt' | 'framework' | 'bundle' }>).detail?.tab;
      if (tab === 'adopt' || tab === 'framework' || tab === 'bundle') {
        setActiveTab(tab);
      }
    };
    window.addEventListener('gaia:open-adaptive-hub', onOpenTab);
    return () => {
      unsubFw();
      unsubAdopt();
      window.removeEventListener('gaia:open-adaptive-hub', onOpenTab);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    adaptiveFrameworkService.probeCapabilities().catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const bootstrapPreviewMap = generateAutocompileBootstrapFiles({
    preset: bundlePreset,
    frameworkConfig: { ...framework, preset: bundlePreset },
    adoptedSummary:
      includeAdoptedInBundle && activeProject
        ? {
            name: activeProject.name,
            slug: activeProject.slug,
            stack: activeProject.stack,
            fileCount: activeProject.fileCount,
          }
        : null,
  });

  const handleUploadFilesOrFolder = async (fileList: FileList | null, batchLabel = 'upload-workspace') => {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const files = Array.from(fileList);
      // Single ZIP fast path
      if (files.length === 1 && files[0].name.toLowerCase().endsWith('.zip')) {
        const buf = await files[0].arrayBuffer();
        const mounted = loadZipIntoVfs(buf, files[0].name);
        const adopted = await projectAdoptionService.adoptFromVfsPath(mounted.mountPoint);
        setStatusMsg({
          kind: 'ok',
          text: `Adopted ZIP "${mounted.archiveName}" (${adopted.stack}, ${adopted.fileCount} files) and adapted framework preset -> ${adopted.recommendedPreset}.`,
        });
        return;
      }

      const firstRel = (files[0] as any).webkitRelativePath as string | undefined;
      const folderRoot =
        firstRel && firstRel.includes('/')
          ? firstRel.split('/')[0].replace(/[^a-zA-Z0-9._-]+/g, '-')
          : `${batchLabel}-${Date.now().toString(36)}`;
      const vfsTargetDir = `/mnt/uploads/${folderRoot}`;

      vfs.mkdir('/', '/mnt');
      vfs.mkdir('/', '/mnt/uploads');
      vfs.mkdir('/', vfsTargetDir);

      let written = 0;
      for (const f of files.slice(0, 140)) {
        if (f.name.toLowerCase().endsWith('.zip')) {
          const buf = await f.arrayBuffer();
          const mounted = loadZipIntoVfs(buf, f.name);
          await projectAdoptionService.adoptFromVfsPath(mounted.mountPoint);
          written += mounted.fileCount;
          continue;
        }
        const rel = ((f as any).webkitRelativePath || f.name)
          .replace(/^\/+/, '')
          .replace(/\.\.\//g, '');
        const relUnderRoot = firstRel && rel.startsWith(`${firstRel.split('/')[0]}/`)
          ? rel.slice(firstRel.split('/')[0].length + 1)
          : rel;
        const isText =
          f.type.startsWith('text/') ||
          /\.(txt|md|json|ts|tsx|js|jsx|mjs|cjs|py|css|html|xml|svg|csv|yaml|yml|toml|ini|conf|sh|bat|ps1|log|env|example|rs|go)$/i.test(
            f.name
          );
        const content = isText
          ? await f.text()
          : `[Binary Asset: ${f.name} · ${f.type || 'application/octet-stream'} · ${f.size} B]`;
        vfs.writeFile('/', `${vfsTargetDir}/${relUnderRoot || f.name}`, content, false);
        written += 1;
      }

      window.dispatchEvent(new CustomEvent('gaia:vfs-changed'));
      const adopted = await projectAdoptionService.adoptFromVfsPath(vfsTargetDir, {
        customName: folderRoot,
      });
      setStatusMsg({
        kind: 'ok',
        text: `Ingested ${written} file(s) -> ${vfsTargetDir} & adopted as "${adopted.name}" (${adopted.stack}). AI & framework updated.`,
      });
    } catch (err: any) {
      setStatusMsg({ kind: 'error', text: err?.message || 'Upload & adoption failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleAdoptVfsPath = async () => {
    const clean = vfsAdoptInput.trim();
    if (!clean) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const adopted = await projectAdoptionService.adoptFromVfsPath(clean);
      setStatusMsg({
        kind: 'ok',
        text: `Adopted "${adopted.name}" from ${adopted.vfsRoot} (${adopted.stack}, ${adopted.fileCount} files).`,
      });
    } catch (err: any) {
      setStatusMsg({ kind: 'error', text: err?.message || 'Failed to adopt VFS path' });
    } finally {
      setBusy(false);
    }
  };

  const handleMaterializeNative = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await projectAdoptionService.materializeToNativeDevice(activeProject?.id);
      setStatusMsg({ kind: res.ok ? 'ok' : 'error', text: res.message });
    } catch (err: any) {
      setStatusMsg({ kind: 'error', text: err?.message || 'Native folder write failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleStageToSandbox = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const { project, files } = projectAdoptionService.buildProjectPayloadMap(activeProject?.id);
      const resp = await fetch('/api/system/stage-adopted-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: project.slug, files }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${resp.status}`);
      }
      setStatusMsg({
        kind: 'ok',
        text: `Configured & staged ${data.writtenFiles.length} project file(s) on server at ${data.stagedRoot}/`,
      });
    } catch (err: any) {
      setStatusMsg({ kind: 'error', text: err?.message || 'Sandbox staging failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleActivateCap = async (capId: 'usb' | 'webaudio' | 'bluetooth' | 'serial' | 'hid' | 'network') => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await adaptiveFrameworkService.activateCapability(capId);
      setStatusMsg({ kind: res.ok ? 'ok' : 'error', text: res.message });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadAutocompileZip = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      let adoptedPayload: { project: AdoptedProjectContext; files: Record<string, string> } | null = null;
      if (includeAdoptedInBundle && activeProject) {
        adoptedPayload = projectAdoptionService.buildProjectPayloadMap(activeProject.id);
      }
      const result = await downloadAutocompileAppZip({
        filename: bundleFilename,
        preset: bundlePreset,
        frameworkProfile: { ...framework, preset: bundlePreset },
        adoptedProject: adoptedPayload?.project || null,
        projectFiles: adoptedPayload?.files,
      });
      setStatusMsg({
        kind: 'ok',
        text: `Downloaded ${result.filename} (${(result.bytes / 1024 / 1024).toFixed(2)} MB). Unzip & run ./launch.sh or launch.bat to autocompile & launch!`,
      });
    } catch (err: any) {
      setStatusMsg({ kind: 'error', text: err?.message || 'Autocompile ZIP export failed' });
    } finally {
      setBusy(false);
    }
  };

  const capIcon = (id: AdaptiveFrameworkProfile['capabilities']['usb']['id']) => {
    switch (id) {
      case 'usb':
        return <Usb className="w-4 h-4 text-cyan-400" />;
      case 'webaudio':
        return <Volume2 className="w-4 h-4 text-emerald-400" />;
      case 'bluetooth':
        return <Bluetooth className="w-4 h-4 text-sky-400" />;
      case 'serial':
        return <Radio className="w-4 h-4 text-amber-400" />;
      case 'hid':
        return <Cpu className="w-4 h-4 text-purple-400" />;
      case 'network':
        return <Network className="w-4 h-4 text-cyan-300" />;
      case 'filesystem':
        return <HardDrive className="w-4 h-4 text-emerald-300" />;
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/88 font-mono">
      <div
        className="w-full max-w-5xl h-[86vh] bg-[#040a14] border border-cyan-500/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-cyan-100"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleUploadFilesOrFolder(e.dataTransfer.files);
        }}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-cyan-900/60 bg-[#071224] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-950 border border-cyan-500/40 text-cyan-300 shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white truncate">
                PROJECT ADOPTION · ADAPTIVE FRAMEWORK · AUTOCOMPILE ZIP STUDIO
              </h2>
              <p className="text-xs text-cyan-400/80 truncate">
                Adopt uploaded/ZIP/GitHub codebases into OS &amp; Gemini context · Configure native hardware · Export self-compiling app bundle
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close Adaptive Workspace Hub"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-2.5 border-b border-cyan-900/50 bg-[#050e1c] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {[
              { id: 'adopt', label: `Upload & Adopt Projects (${adoptedList.length})` },
              { id: 'framework', label: `Hardware & Framework (${framework.preset})` },
              { id: 'bundle', label: 'Autocompile Full App (.ZIP)' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as any)}
                className={`px-3 py-1.5 text-xs rounded-lg border transition cursor-pointer whitespace-nowrap ${
                  activeTab === t.id
                    ? 'bg-cyan-500/25 border-cyan-400/60 text-white font-semibold'
                    : 'bg-black/40 border-cyan-900/40 text-cyan-300/75 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-cyan-400/75 whitespace-nowrap">
            CLI: <span className="text-cyan-200">adopt</span> · <span className="text-cyan-200">framework probe</span> ·{' '}
            <span className="text-cyan-200">zip app</span>
          </div>
        </div>

        {/* Status Banner */}
        {statusMsg && (
          <div
            className={`px-6 py-2 border-b text-xs flex items-center justify-between gap-3 ${
              statusMsg.kind === 'error'
                ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
            }`}
          >
            <span>{statusMsg.text}</span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className="text-slate-300 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            handleUploadFilesOrFolder(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          // @ts-ignore - webkitdirectory enables full local folder selection cleanly across Chromium/Firefox/Safari
          webkitdirectory=""
          className="hidden"
          onChange={(e) => {
            handleUploadFilesOrFolder(e.target.files, 'folder-project');
            e.target.value = '';
          }}
        />
        <input
          ref={zipInputRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={(e) => {
            handleUploadFilesOrFolder(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'adopt' && (
            <div className="space-y-4">
              {/* Upload / Adopt Actions */}
              <div className="p-4 rounded-xl bg-black/50 border border-dashed border-cyan-500/40 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-white">
                    Upload &amp; Integrate Project Files, Folders, or ZIP Archives
                  </div>
                  <p className="text-[11px] text-cyan-300/75">
                    Files dropped or uploaded here are parsed for stack, dependencies, scripts, README context, &amp; hardware APIs.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Files
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => folderInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FolderInput className="w-3.5 h-3.5" />
                    Upload Folder
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => zipInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/50 text-purple-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    Upload .ZIP
                  </button>
                </div>
              </div>

              {/* Adopt existing VFS path */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={vfsAdoptInput}
                  onChange={(e) => setVfsAdoptInput(e.target.value)}
                  placeholder="VFS path (e.g. /mnt/zip/my-app, /mnt/github/machackabook/..., /root)"
                  className="flex-1 min-w-[240px] px-3 py-2 text-xs rounded-lg bg-black/70 border border-cyan-900 text-white focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAdoptVfsPath}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black cursor-pointer disabled:opacity-50"
                >
                  Adopt VFS Path
                </button>
              </div>

              {/* Active Adopted Project Inspector & Native Device Setup */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider">
                    Adopted Workspaces
                  </div>
                  {adoptedList.length === 0 ? (
                    <div className="p-4 rounded-xl bg-black/40 border border-cyan-950 text-xs text-slate-400">
                      No project adopted yet. Upload files, a folder, or adopt any mounted GitHub / ZIP folder.
                    </div>
                  ) : (
                    adoptedList.map((proj) => {
                      const isSelected = activeProject?.id === proj.id;
                      return (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => projectAdoptionService.setActiveProject(proj.id)}
                          className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                            isSelected
                              ? 'bg-cyan-500/15 border-cyan-400/60 text-white'
                              : 'bg-black/45 border-cyan-900/50 text-cyan-200/80 hover:border-cyan-500/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold truncate">{proj.name}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-300 shrink-0">
                              {proj.stack}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1 truncate">
                            {proj.vfsRoot} · {proj.fileCount} files
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="lg:col-span-2">
                  {activeProject ? (
                    <div className="p-4 rounded-xl bg-black/55 border border-cyan-800/60 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-cyan-950 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <PackageCheck className="w-4 h-4 text-emerald-400" />
                            <h3 className="text-sm font-bold text-white">{activeProject.name}</h3>
                            <span className="px-2 py-0.5 text-[10px] rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300">
                              ACTIVE IN OS &amp; AI CONTEXT
                            </span>
                          </div>
                          <div className="text-[11px] text-cyan-400/80 mt-1">
                            VFS: {activeProject.vfsRoot} · Stack: {activeProject.stack} · Recommended Framework:{' '}
                            <strong className="text-white">{activeProject.recommendedPreset}</strong>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleMaterializeNative}
                            className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 cursor-pointer disabled:opacity-50"
                            title="Write code structure + adaptive framework config directly onto your local device"
                          >
                            Setup on Native Device
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleStageToSandbox}
                            className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 cursor-pointer disabled:opacity-50"
                            title="Stage configured files to server workspace-data/adopted-projects/"
                          >
                            Stage to Sandbox
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              window.dispatchEvent(
                                new CustomEvent('gaia:execute-cli-command', {
                                  detail: { command: `cd ${activeProject.vfsRoot} && ls -la` },
                                })
                              );
                              onClose();
                            }}
                            className="px-2.5 py-1.5 text-[11px] rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400 flex items-center gap-1 cursor-pointer"
                          >
                            <Terminal className="w-3 h-3" />
                            CLI
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{activeProject.readmeSummary}</p>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                        <div className="p-2.5 rounded-lg bg-slate-950/90 border border-slate-800">
                          <div className="text-[10px] text-slate-400">Entry Points</div>
                          <div className="text-cyan-200 font-semibold truncate mt-0.5">
                            {activeProject.entryPoints.join(', ') || 'None'}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-950/90 border border-slate-800">
                          <div className="text-[10px] text-slate-400">Scripts</div>
                          <div className="text-cyan-200 font-semibold truncate mt-0.5">
                            {Object.keys(activeProject.scripts).join(', ') || 'Static'}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-950/90 border border-slate-800">
                          <div className="text-[10px] text-slate-400">Dependencies</div>
                          <div className="text-cyan-200 font-semibold truncate mt-0.5">
                            {activeProject.dependencies.slice(0, 5).join(', ') || 'Zero deps'}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        {[
                          { label: 'WebUSB', on: activeProject.detectedCapabilities.usesUsb },
                          { label: 'WebAudio DSP', on: activeProject.detectedCapabilities.usesWebAudio },
                          { label: 'Bluetooth BLE', on: activeProject.detectedCapabilities.usesBluetooth },
                          { label: 'Network / WS', on: activeProject.detectedCapabilities.usesNetwork },
                          { label: 'WebGPU / 3D', on: activeProject.detectedCapabilities.usesSpatial3D },
                          { label: 'Gemini AI SDK', on: activeProject.detectedCapabilities.usesAiSdk },
                        ].map((cap) => (
                          <span
                            key={cap.label}
                            className={`px-2 py-0.5 rounded border ${
                              cap.on
                                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300 font-semibold'
                                : 'bg-slate-950 border-slate-800 text-slate-500'
                            }`}
                          >
                            {cap.label}: {cap.on ? 'DETECTED' : 'OPTIONAL'}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-8 rounded-xl bg-black/40 border border-cyan-950 text-center text-xs text-slate-400">
                      Select or upload a project to configure it for the native device &amp; AI context.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'framework' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    Dynamic Core Framework Presets
                  </h3>
                  <p className="text-[11px] text-cyan-400/80">
                    Reconfigures the core launch instance &amp; hardware runtime profile live.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await adaptiveFrameworkService.probeCapabilities();
                    setBusy(false);
                    setStatusMsg({ kind: 'ok', text: 'Probed live WebUSB, WebAudio, Bluetooth BLE, Serial, HID & Network subsystems.' });
                  }}
                  className="px-3 py-1.5 text-xs rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  Probe All Hardware &amp; Network
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {PRESET_CARDS.map((p) => {
                  const selected = framework.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        adaptiveFrameworkService.applyPreset(p.id);
                        setBundlePreset(p.id);
                        setStatusMsg({ kind: 'ok', text: `Applied framework profile: ${p.title}` });
                      }}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                        selected
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-black/50 border-cyan-900/50 text-cyan-200/85 hover:border-cyan-500/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{p.title}</span>
                        {selected && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1.5 leading-relaxed">{p.subtitle}</p>
                    </button>
                  );
                })}
              </div>

              {/* Hardware Capability Matrix */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.values(framework.capabilities).map((cap) => (
                  <div
                    key={cap.id}
                    className="p-3.5 rounded-xl bg-black/55 border border-cyan-900/60 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {capIcon(cap.id)}
                          <span className="text-xs font-bold text-white">{cap.label}</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[9px] font-bold rounded border uppercase ${
                            cap.active
                              ? 'bg-emerald-950 border-emerald-500/50 text-emerald-300'
                              : cap.supported
                                ? 'bg-cyan-950 border-cyan-600/40 text-cyan-300'
                                : 'bg-slate-900 border-slate-700 text-slate-500'
                          }`}
                        >
                          {cap.active ? 'ACTIVE' : cap.supported ? 'READY' : 'UNSUPPORTED'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-2">{cap.detail}</p>
                    </div>

                    {cap.id !== 'filesystem' ? (
                      <button
                        type="button"
                        disabled={busy || !cap.supported}
                        onClick={() => handleActivateCap(cap.id as any)}
                        className="w-full py-1.5 text-[11px] font-semibold rounded-lg bg-slate-900 hover:bg-cyan-950 border border-cyan-800/70 text-cyan-200 cursor-pointer disabled:opacity-40"
                      >
                        {cap.id === 'usb'
                          ? 'Pair USB Device'
                          : cap.id === 'webaudio'
                            ? 'Activate 48kHz WebAudio'
                            : cap.id === 'bluetooth'
                              ? 'Pair Bluetooth BLE'
                              : cap.id === 'network'
                                ? 'Verify Network & WS'
                                : `Authorize ${cap.label}`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || !activeProject}
                        onClick={handleMaterializeNative}
                        className="w-full py-1.5 text-[11px] font-semibold rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-200 cursor-pointer disabled:opacity-40"
                      >
                        Write Project to Local Folder
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'bundle' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-black/55 border border-cyan-800/60 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] text-cyan-300 uppercase mb-1">Download Archive Filename</label>
                  <input
                    type="text"
                    value={bundleFilename}
                    onChange={(e) => setBundleFilename(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-black/70 border border-cyan-900 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-cyan-300 uppercase mb-1">Target Framework Profile</label>
                  <select
                    value={bundlePreset}
                    onChange={(e) => setBundlePreset(e.target.value as FrameworkPresetId)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-black/70 border border-cyan-900 text-white"
                  >
                    {PRESET_CARDS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col justify-end gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeAdoptedInBundle}
                      onChange={(e) => setIncludeAdoptedInBundle(e.target.checked)}
                      disabled={!activeProject}
                    />
                    <span>
                      Include Adopted Project{activeProject ? ` (${activeProject.slug})` : ' (None)'}
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDownloadAutocompileZip}
                    className="w-full py-2 px-4 text-xs font-bold rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    {busy ? 'Building Full App ZIP...' : 'Download Autocompile App (.ZIP)'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div className="bg-black/60 border border-cyan-950 rounded-xl divide-y divide-cyan-950/70">
                  <div className="px-3 py-2 text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
                    <FolderOpen className="w-3.5 h-3.5" />
                    Embedded Autocompile Launchers
                  </div>
                  {Object.keys(bootstrapPreviewMap).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPreviewBootstrapKey(key)}
                      className={`w-full px-3 py-2 text-left text-[11px] cursor-pointer hover:bg-cyan-950/40 ${
                        previewBootstrapKey === key ? 'bg-cyan-500/20 text-white font-semibold' : 'text-cyan-200/80'
                      }`}
                    >
                      {key}
                    </button>
                  ))}
                </div>
                <pre className="lg:col-span-2 max-h-72 overflow-y-auto whitespace-pre-wrap text-[11px] text-zinc-200 bg-black/75 p-3.5 rounded-xl border border-cyan-950">
                  {bootstrapPreviewMap[previewBootstrapKey] || ''}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
