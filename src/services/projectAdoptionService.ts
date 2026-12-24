/**
 * Project & Uploaded File Adoption Service
 *
 * Inspects uploaded files, uploaded folders, mounted ZIP archives (/mnt/zip/...),
 * or mounted GitHub repositories (/mnt/github/...), understands their codebase context
 * (stack, dependencies, scripts, README directives, hardware/audio/network APIs),
 * adopts them into live OS functionality & Gemini AI context, and configures/scaffolds
 * project structures onto the native device or server sandbox.
 */

import { vfs } from './vfsService';
import { vfsPackageManager } from './vfsPackageManager';
import { adaptiveFrameworkService, FrameworkPresetId } from './adaptiveFrameworkService';
import { metadataPersistenceService } from './metadataPersistenceService';
import type { VfsNode } from '../types';

export type ProjectStackKind =
  | 'vite-react-ts'
  | 'node-express'
  | 'python-app'
  | 'rust-cargo'
  | 'web-hardware-dsp'
  | 'static-web'
  | 'mixed-workspace';

export interface AdoptedProjectContext {
  id: string;
  slug: string;
  name: string;
  vfsRoot: string;
  stack: ProjectStackKind;
  description: string;
  entryPoints: string[];
  scripts: Record<string, string>;
  dependencies: string[];
  envKeys: string[];
  readmeSummary: string;
  detectedCapabilities: {
    usesUsb: boolean;
    usesWebAudio: boolean;
    usesBluetooth: boolean;
    usesNetwork: boolean;
    usesSpatial3D: boolean;
    usesAiSdk: boolean;
  };
  recommendedPreset: FrameworkPresetId;
  fileCount: number;
  adoptedAt: string;
  nativeMaterializedDir?: string;
}

const ADOPTED_STORAGE_KEY = 'hyperterminal_adopted_projects_v1';

function slugifyName(raw: string): string {
  const clean = (raw || 'project')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'project';
}

function collectFilesFromVfs(rootAbsPath: string, limit = 160): Array<{ absPath: string; relPath: string; content: string }> {
  const { node } = vfs.getNode('/', rootAbsPath);
  if (!node) return [];

  if (node.type === 'file') {
    const baseName = rootAbsPath.split('/').filter(Boolean).pop() || 'file.txt';
    return [{ absPath: rootAbsPath, relPath: baseName, content: node.content || '' }];
  }

  const out: Array<{ absPath: string; relPath: string; content: string }> = [];
  const walk = (curr: VfsNode, abs: string, rel: string) => {
    if (out.length >= limit) return;
    if (curr.type === 'file') {
      out.push({ absPath: abs, relPath: rel, content: curr.content || '' });
      return;
    }
    if (curr.children) {
      for (const [name, child] of Object.entries(curr.children)) {
        if (name === 'node_modules' || name === '.git' || name === 'dist') continue;
        walk(child, `${abs === '/' ? '' : abs}/${name}`, rel ? `${rel}/${name}` : name);
      }
    }
  };

  walk(node, rootAbsPath, '');
  return out;
}

function stripJsonEnvKeys(rawEnv: string): string[] {
  return rawEnv
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => line.split('=')[0].trim())
    .filter(Boolean)
    .slice(0, 24);
}

class ProjectAdoptionService {
  private projects: AdoptedProjectContext[] = [];
  private activeProjectId: string | null = null;
  private listeners = new Set<() => void>();

  constructor() {
    this.hydrate();
  }

  private hydrate() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(ADOPTED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.projects)) {
          this.projects = parsed.projects;
          this.activeProjectId = parsed.activeProjectId || parsed.projects[0]?.id || null;
        }
      }
    } catch {
      // ignore invalid storage
    }
  }

  private persistAndNotify() {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(
          ADOPTED_STORAGE_KEY,
          JSON.stringify({
            projects: this.projects.slice(0, 12),
            activeProjectId: this.activeProjectId,
          })
        );
      } catch {
        // ignore quota limits
      }
      try {
        vfs.mkdir('/', '/root');
        vfs.mkdir('/', '/root/.hyperterminal');
        vfs.writeFile(
          '/',
          '/root/.hyperterminal/adopted-context.json',
          JSON.stringify(
            {
              activeProjectId: this.activeProjectId,
              projects: this.projects,
            },
            null,
            2
          ),
          false
        );
      } catch {
        // non-fatal
      }
      window.dispatchEvent(new CustomEvent('gaia:project-adopted', { detail: this.getActiveProject() }));
    }
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch {}
    });
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public listAdoptedProjects(): AdoptedProjectContext[] {
    return this.projects.map((p) => ({ ...p }));
  }

  public getActiveProject(): AdoptedProjectContext | null {
    if (!this.activeProjectId) return this.projects[0] || null;
    return this.projects.find((p) => p.id === this.activeProjectId) || this.projects[0] || null;
  }

  public setActiveProject(projectId: string): AdoptedProjectContext | null {
    const found = this.projects.find((p) => p.id === projectId || p.slug === projectId);
    if (!found) return null;
    this.activeProjectId = found.id;
    this.persistAndNotify();
    return { ...found };
  }

  /**
   * Analyzes files at a VFS path (uploaded files, mounted ZIP, or cloned GitHub repo),
   * follows its package/README/code context, registers runnable scripts, and configures
   * the host adaptive framework automatically.
   */
  public async adoptFromVfsPath(
    vfsPath: string,
    options?: { customName?: string; autoConfigureFramework?: boolean }
  ): Promise<AdoptedProjectContext> {
    const normPath = vfs.normalizePath('/', vfsPath);
    const files = collectFilesFromVfs(normPath, 160);
    if (files.length === 0) {
      throw new Error(`No files found at VFS path '${normPath}' to adopt.`);
    }

    const baseSeg = normPath.split('/').filter(Boolean).pop() || 'adopted-project';
    const pkgFile = files.find((f) => f.relPath === 'package.json' || f.relPath.endsWith('/package.json'));
    const readmeFile = files.find((f) => /^readme\.md$/i.test(f.relPath.split('/').pop() || ''));
    const envExampleFile = files.find((f) => /\.env\.example$/i.test(f.relPath));
    const reqFile = files.find((f) => /requirements\.txt$/i.test(f.relPath));
    const pyprojectFile = files.find((f) => /pyproject\.toml$/i.test(f.relPath));
    const cargoFile = files.find((f) => /Cargo\.toml$/i.test(f.relPath));

    let pkgJson: any = null;
    if (pkgFile) {
      try {
        pkgJson = JSON.parse(pkgFile.content);
      } catch {
        pkgJson = null;
      }
    }

    const combinedCode = files
      .slice(0, 60)
      .map((f) => f.content.slice(0, 4000))
      .join('\n');

    const detectedCapabilities = {
      usesUsb: /navigator\.usb|webusb|@yume-chan\/adb|libusb/i.test(combinedCode),
      usesWebAudio: /AudioContext|webkitAudioContext|createOscillator|createAnalyser|WebAudio/i.test(combinedCode),
      usesBluetooth: /navigator\.bluetooth|web-bluetooth|ble|gatt/i.test(combinedCode),
      usesNetwork: /WebSocket|fetch\(|express|ws|socket\.io|http\.createServer/i.test(combinedCode),
      usesSpatial3D: /three|webgpu|WebGLRenderer|CanvasRenderingContext2D/i.test(combinedCode),
      usesAiSdk: /@google\/genai|openai|anthropic|gemini/i.test(combinedCode),
    };

    let stack: ProjectStackKind = 'mixed-workspace';
    if (pkgJson) {
      const deps = { ...(pkgJson.dependencies || {}), ...(pkgJson.devDependencies || {}) };
      if (deps.vite || deps.react || files.some((f) => f.relPath.endsWith('vite.config.ts'))) {
        stack = 'vite-react-ts';
      } else if (deps.express || files.some((f) => /server\.(ts|js|mjs)$/i.test(f.relPath))) {
        stack = 'node-express';
      } else if (detectedCapabilities.usesUsb || detectedCapabilities.usesBluetooth || detectedCapabilities.usesWebAudio) {
        stack = 'web-hardware-dsp';
      }
    } else if (reqFile || pyprojectFile || files.some((f) => f.relPath.endsWith('.py'))) {
      stack = 'python-app';
    } else if (cargoFile || files.some((f) => f.relPath.endsWith('.rs'))) {
      stack = 'rust-cargo';
    } else if (files.some((f) => /\.html$/i.test(f.relPath))) {
      stack = 'static-web';
    }

    const projectName = String(options?.customName || pkgJson?.name || baseSeg);
    const slug = slugifyName(projectName);

    const entryPoints: string[] = [];
    for (const candidate of [
      pkgJson?.main,
      'server.ts',
      'server.js',
      'src/main.tsx',
      'src/App.tsx',
      'src/index.ts',
      'index.ts',
      'index.js',
      'index.html',
      'main.py',
      'app.py',
    ]) {
      if (candidate && files.some((f) => f.relPath === candidate || f.relPath.endsWith(`/${candidate}`))) {
        entryPoints.push(String(candidate));
      }
    }
    if (entryPoints.length === 0) {
      entryPoints.push(...files.slice(0, 3).map((f) => f.relPath));
    }

    const dependencies: string[] = pkgJson
      ? Object.keys({ ...(pkgJson.dependencies || {}) }).slice(0, 30)
      : reqFile
        ? reqFile.content
            .split('\n')
            .map((l) => l.trim().split(/[=<>!~]/)[0])
            .filter((l) => l && !l.startsWith('#'))
            .slice(0, 30)
        : [];

    const scripts: Record<string, string> =
      pkgJson?.scripts && typeof pkgJson.scripts === 'object' ? { ...pkgJson.scripts } : {};

    const envKeys = envExampleFile ? stripJsonEnvKeys(envExampleFile.content) : [];
    const readmeSummary = readmeFile
      ? readmeFile.content.replace(/\s+/g, ' ').trim().slice(0, 600)
      : pkgJson?.description || `Adopted ${files.length} workspace file(s) from ${normPath}.`;

    const hwCount =
      Number(detectedCapabilities.usesUsb) +
      Number(detectedCapabilities.usesWebAudio) +
      Number(detectedCapabilities.usesBluetooth);
    const recommendedPreset: FrameworkPresetId =
      hwCount >= 2 ? 'hardware-studio' : detectedCapabilities.usesNetwork || detectedCapabilities.usesAiSdk ? 'fullstack-edge' : 'adaptive-auto';

    // Register package/project into VFS Package Manager so the OS knows its commands & files
    vfsPackageManager.installCustomPackage({
      name: `@adopted/${slug}`,
      version: String(pkgJson?.version || '1.0.0'),
      description: readmeSummary.slice(0, 140),
      main: entryPoints[0] || 'index.js',
      author: String(pkgJson?.author || 'Adopted Workspace'),
      license: String(pkgJson?.license || 'WORKSPACE'),
      isUnlocked: true,
      ramUsageEstimateKb: Math.max(32, Math.round(combinedCode.length / 1024)),
      dependencies: pkgJson?.dependencies || {},
      scripts,
      files: files.slice(0, 32).map((f) => f.relPath),
    });

    const record: AdoptedProjectContext = {
      id: `proj-${slug}-${Date.now().toString(36)}`,
      slug,
      name: projectName,
      vfsRoot: normPath,
      stack,
      description: String(pkgJson?.description || readmeSummary.slice(0, 200)),
      entryPoints,
      scripts,
      dependencies,
      envKeys,
      readmeSummary,
      detectedCapabilities,
      recommendedPreset,
      fileCount: files.length,
      adoptedAt: new Date().toISOString(),
    };

    // Write project-local adaptive manifest inside VFS
    try {
      const targetRoot = files.length === 1 && vfs.getNode('/', normPath).node?.type === 'file'
        ? normPath.split('/').slice(0, -1).join('/') || '/'
        : normPath;
      vfs.writeFile(
        '/',
        `${targetRoot === '/' ? '' : targetRoot}/.hyperterminal.adopt.json`,
        JSON.stringify(record, null, 2),
        false
      );
    } catch {
      // non-fatal
    }

    // Auto-adapt the OS framework when enabled
    if (options?.autoConfigureFramework !== false) {
      adaptiveFrameworkService.applyPreset(recommendedPreset);
      await adaptiveFrameworkService.probeCapabilities().catch(() => {});
    }

    // Replace existing project with same slug or prepend
    this.projects = [record, ...this.projects.filter((p) => p.slug !== slug)].slice(0, 12);
    this.activeProjectId = record.id;
    this.persistAndNotify();

    // Persist engram to long-term memory
    await metadataPersistenceService
      .saveMemoryEngram(
        `adopted:${slug}`,
        `Adopted ${projectName} (${stack}, ${files.length} files, entry=${entryPoints[0] || 'n/a'}). Capabilities: USB=${detectedCapabilities.usesUsb}, WebAudio=${detectedCapabilities.usesWebAudio}, BLE=${detectedCapabilities.usesBluetooth}, Network=${detectedCapabilities.usesNetwork}.`,
        ['adopted-project', stack]
      )
      .catch(() => {});

    return { ...record };
  }

  /**
   * Collects all files for an adopted project and structures a clean relative-path map
   * ready for writing to the native local device or staging in the backend sandbox.
   */
  public buildProjectPayloadMap(projectId?: string): {
    project: AdoptedProjectContext;
    files: Record<string, string>;
  } {
    const project = projectId
      ? this.projects.find((p) => p.id === projectId || p.slug === projectId)
      : this.getActiveProject();
    if (!project) {
      throw new Error('No adopted project is currently active. Upload or adopt a project first.');
    }

    const vfsFiles = collectFilesFromVfs(project.vfsRoot, 160);
    const files: Record<string, string> = {};
    for (const f of vfsFiles) {
      const rel = f.relPath.replace(/^\/+/, '');
      if (rel) files[rel] = f.content;
    }

    const frameworkProfile = adaptiveFrameworkService.getProfile();
    files['hyperterminal.framework.json'] = JSON.stringify(
      {
        adoptedProject: {
          name: project.name,
          slug: project.slug,
          stack: project.stack,
          entryPoints: project.entryPoints,
          detectedCapabilities: project.detectedCapabilities,
        },
        framework: frameworkProfile,
      },
      null,
      2
    );

    return { project, files };
  }

  /**
   * Uses the browser's File System Access API (`window.showDirectoryPicker`) to configure
   * and write the adopted project code structure + framework manifest directly onto the native device.
   */
  public async materializeToNativeDevice(projectId?: string): Promise<{
    ok: boolean;
    directoryName?: string;
    writtenCount: number;
    message: string;
  }> {
    if (typeof window === 'undefined' || typeof (window as any).showDirectoryPicker !== 'function') {
      return {
        ok: false,
        writtenCount: 0,
        message: 'Native directory picker (showDirectoryPicker) is not supported in this browser/iframe. Use Download Autocompile ZIP or Stage to Server Sandbox instead.',
      };
    }

    const { project, files } = this.buildProjectPayloadMap(projectId);

    try {
      const rootHandle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
      const projectDirHandle = await rootHandle.getDirectoryHandle(project.slug, { create: true });

      let written = 0;
      for (const [relPath, content] of Object.entries(files)) {
        const cleanParts = relPath.split('/').filter((seg) => seg && seg !== '.' && seg !== '..');
        if (cleanParts.length === 0) continue;

        let dirHandle = projectDirHandle;
        for (let i = 0; i < cleanParts.length - 1; i++) {
          dirHandle = await dirHandle.getDirectoryHandle(cleanParts[i], { create: true });
        }

        const fileName = cleanParts[cleanParts.length - 1];
        const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(content);
        await writable.close();
        written += 1;
      }

      // Mark materialized directory on the record
      this.projects = this.projects.map((p) =>
        p.id === project.id ? { ...p, nativeMaterializedDir: `${rootHandle.name}/${project.slug}` } : p
      );
      this.persistAndNotify();

      return {
        ok: true,
        directoryName: `${rootHandle.name}/${project.slug}`,
        writtenCount: written,
        message: `Configured & wrote ${written} file(s) for "${project.name}" directly into native device folder "${rootHandle.name}/${project.slug}".`,
      };
    } catch (err: any) {
      return {
        ok: false,
        writtenCount: 0,
        message: `Native directory setup cancelled or blocked: ${err?.message || err}`,
      };
    }
  }

  /**
   * Produces a compact structured context string automatically fed to Gemini
   * so the assistant understands uploaded & adopted project code and host hardware state.
   */
  public getActivePromptContext(): string {
    const active = this.getActiveProject();
    const fw = adaptiveFrameworkService.getProfile();
    const parts: string[] = [
      `Framework=${fw.preset} (${fw.frameworkName}), USB=${fw.capabilities.usb.active ? 'active' : fw.capabilities.usb.supported ? 'ready' : 'n/a'}, WebAudio=${fw.capabilities.webaudio.active ? 'running' : 'ready'}, BLE=${fw.capabilities.bluetooth.supported ? 'ready' : 'n/a'}, Net=${fw.capabilities.network.detail}`,
    ];
    if (active) {
      parts.push(
        `AdoptedProject=${active.name} [${active.stack}] @ ${active.vfsRoot} (${active.fileCount} files), Entry=${active.entryPoints.join(', ')}, Scripts=${Object.keys(active.scripts).join(', ') || 'none'}, Context="${active.readmeSummary.slice(0, 260)}"`
      );
    }
    return parts.join(' | ');
  }
}

export const projectAdoptionService = new ProjectAdoptionService();
