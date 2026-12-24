/**
 * Gemini Environment & Agency Controller
 *
 * Bridges Gemini's server-side tool call directives with live React EnvironmentState,
 * IndexedDB Virtual File System (vfsService), Stagehand DOM automation, and modal routing.
 */

import type React from 'react';
import { vfs } from './vfsService';
import { stagehandService } from './stagehandService';
import { neuralityEngine } from './neuralityEngine';
import { openSystemPage } from './nexusSystemRouter.mjs';
import { BackgroundEvolutionEngine } from './backgroundEvolutionEngine';
import { bootShowcaseBus } from './bootShowcaseBus';
import { metadataPersistenceService } from './metadataPersistenceService';
import { githubProjectsService } from './githubProjectsService';
import { projectAdoptionService } from './projectAdoptionService';
import { adaptiveFrameworkService, FrameworkPresetId } from './adaptiveFrameworkService';
import { humandroidEmbodimentService } from './humandroidEmbodimentService';
import type {
  EnvAlterationDirective,
  EnvironmentActionPayload,
  EnvironmentState,
  GeminiToolTraceItem,
  SentimentType,
  TerminalDockPosition,
  TopologyType,
} from '../types';

const VALID_TOPOLOGIES = new Set<TopologyType>([
  'torus',
  'tesseract',
  'singularity',
  'neural',
  'galaxy',
  'spindle',
  'dna',
  'galaxy_vfs',
  'robotics_lab',
  'protein_fold',
  'earth_nasa',
  'forest',
  'cybercity',
  'sierpinski_hypercube',
  'mathematical_resonance',
  'humandroid',
]);

const VALID_SENTIMENTS = new Set<SentimentType>([
  'analytical',
  'energetic',
  'alarm',
  'tranquil',
  'cosmic',
  'chaos',
  'creative',
  'nature',
  'cyberpunk',
  'in-session',
]);

const VALID_DOCKS = new Set<TerminalDockPosition>(['center', 'bottom', 'floating', 'fullscreen']);

function clampNum(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || Number.isNaN(val)) return undefined;
  return Math.max(min, Math.min(max, val));
}

function isValidHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

const MODAL_OPEN_MAP: Record<string, string> = {
  logs: 'gaia:toggle-logs',
  stagehand: 'gaia:open-stagehand',
  consciousness: 'gaia:open-consciousness-chat',
  telemetry: 'gaia:open-resource-monitor',
  resources: 'gaia:open-resource-monitor',
  emotion: 'gaia:open-emotion-map',
  voicesync: 'gaia:open-voice-sync',
  resonance: 'gaia:toggle-resonance',
  cognition: 'gaia:toggle-cognition-panel',
  mail: 'gaia:open-mail',
  finance: 'gaia:open-finance',
  connectors: 'gaia:open-connector-settings',
  lineage: 'gaia:open-lineage-map',
  lifecycle: 'gaia:open-lifecycle',
  youtube: 'gaia:open-youtube-portal',
  identity: 'gaia:open-identity',
  heartbeat: 'gaia:open-neural-heartbeat',
  adaptive: 'gaia:open-adaptive-hub',
  humandroid: 'gaia:open-humandroid-studio',
};

export function collectClientContextSnapshot(envState: EnvironmentState) {
  const vfsSnapshot = vfs.getDirectorySnapshot();
  const domSnapshot =
    typeof document !== 'undefined'
      ? stagehandService
          .getLastObserved()
          .slice(0, 30)
          .map((item) => ({ id: item.id, tag: item.tag, label: item.label }))
      : [];

  return {
    vfsSnapshot: {
      cwd: vfsSnapshot.cwd,
      entries: vfsSnapshot.entries.slice(0, 18),
      totalFiles: vfsSnapshot.totalFiles,
    },
    domSnapshot,
    currentEnv: {
      topology: envState.topology,
      sentiment: envState.sentiment,
      primaryColor: envState.primaryColor,
      secondaryColor: envState.secondaryColor,
      harmonicResonance: envState.harmonicResonance,
      terminalDock: envState.terminalDock,
      terminalOpacity: envState.terminalOpacity,
      adoptedContext: projectAdoptionService.getActivePromptContext(),
      humandroid: humandroidEmbodimentService.getPromptSummary(),
    },
  };
}

export function sanitizeEnvMutations(mut: EnvAlterationDirective): Partial<EnvironmentState> {
  const out: Partial<EnvironmentState> = {};
  if (mut.topology && VALID_TOPOLOGIES.has(mut.topology)) out.topology = mut.topology;
  if (mut.sentiment && VALID_SENTIMENTS.has(mut.sentiment)) out.sentiment = mut.sentiment;
  if (isValidHexColor(mut.primaryColor)) out.primaryColor = mut.primaryColor.trim();
  if (isValidHexColor(mut.secondaryColor)) out.secondaryColor = mut.secondaryColor.trim();

  const speed = clampNum(mut.speed, 0.15, 4.0);
  if (speed !== undefined) out.speed = speed;

  const gravity = clampNum(mut.gravity, 0.1, 4.0);
  if (gravity !== undefined) out.gravity = gravity;

  const turbulence = clampNum(mut.turbulence, 0.05, 3.0);
  if (turbulence !== undefined) out.turbulence = turbulence;

  const bloom = clampNum(mut.bloomIntensity, 0.2, 4.0);
  if (bloom !== undefined) out.bloomIntensity = bloom;

  const opacity = clampNum(mut.terminalOpacity, 0.2, 1.0);
  if (opacity !== undefined) out.terminalOpacity = opacity;

  const audioLevel = clampNum(mut.audioReactiveLevel, 0.1, 3.0);
  if (audioLevel !== undefined) out.audioReactiveLevel = audioLevel;

  if (typeof mut.wireframe === 'boolean') out.wireframe = mut.wireframe;
  if (mut.terminalDock && VALID_DOCKS.has(mut.terminalDock)) out.terminalDock = mut.terminalDock;
  if (mut.harmonicResonance && ['432', '528', '963', 'all'].includes(mut.harmonicResonance)) {
    out.harmonicResonance = mut.harmonicResonance;
  }
  if (typeof mut.voiceProfile === 'string' && mut.voiceProfile.trim()) {
    out.voiceProfile = mut.voiceProfile.trim();
  }
  if (typeof mut.floatingGlyph === 'string' && mut.floatingGlyph.trim()) {
    out.floatingGlyph = mut.floatingGlyph.trim().slice(0, 4);
  }
  if (typeof mut.speechTone === 'string' && mut.speechTone.trim()) {
    out.activeSpeechTone = mut.speechTone.trim().slice(0, 60);
  }
  return out;
}

export async function applyGeminiEnvironmentDirectives(
  directives: EnvironmentActionPayload | undefined,
  setEnvState: React.Dispatch<React.SetStateAction<EnvironmentState>>,
  currentEnv?: EnvironmentState
): Promise<GeminiToolTraceItem[]> {
  if (!directives) return [];
  const executedTrace: GeminiToolTraceItem[] = Array.isArray(directives.toolTrace)
    ? directives.toolTrace.map((t) => ({ ...t }))
    : [];

  // 1. Apply bounded environment state mutations
  if (directives.envMutations && Object.keys(directives.envMutations).length > 0) {
    const cleanPatch = sanitizeEnvMutations(directives.envMutations);
    if (Object.keys(cleanPatch).length > 0) {
      setEnvState((prev) => ({
        ...prev,
        ...cleanPatch,
      }));
      neuralityEngine.pushVisualEvent({
        kind: 'alteration',
        title: 'ENV ALTERED',
        detail: Object.entries(cleanPatch)
          .map(([k, v]) => `${k}=${String(v)}`)
          .join(', ')
          .slice(0, 80),
        sentiment: (cleanPatch.sentiment as SentimentType) || currentEnv?.sentiment || 'analytical',
        accentColor: cleanPatch.primaryColor || currentEnv?.primaryColor || '#00f2ff',
      });
    }
  }

  // 2. Execute dynamic in-browser VFS operations
  if (Array.isArray(directives.vfsOperations)) {
    const activeCwd = vfs.getCurrentWorkingDirectory();
    for (const op of directives.vfsOperations) {
      try {
        if (op.action === 'write' && op.path && typeof op.content === 'string') {
          const absPath = vfs.writeFile(activeCwd, op.path, op.content, Boolean(op.append));
          vfs.recordOperation(
            'write',
            absPath,
            activeCwd,
            `Gemini wrote ${op.content.length} chars to ${absPath}`,
            op.content.split('\n').slice(0, 6)
          );
          executedTrace.push({
            id: `cli-vfs-${Date.now().toString(36)}`,
            tool: 'vfs_write',
            status: 'executed',
            summary: `Wrote VFS ${absPath}`,
            source: 'client',
            timestamp: Date.now(),
          });
        } else if (op.action === 'mkdir' && op.path) {
          const absPath = vfs.mkdir(activeCwd, op.path);
          vfs.recordOperation('mkdir', absPath, activeCwd, `Gemini created dir ${absPath}`);
        } else if (op.action === 'delete' && op.path) {
          vfs.remove(activeCwd, op.path);
          vfs.recordOperation('rm', op.path, activeCwd, `Gemini removed ${op.path}`);
        } else if (op.action === 'read' && op.path) {
          const content = vfs.readFile(activeCwd, op.path);
          vfs.recordOperation(
            'cat',
            op.path,
            activeCwd,
            `Gemini read ${op.path}`,
            content.split('\n').slice(0, 6)
          );
        } else if (op.action === 'search' && op.query) {
          const hits = vfs.search(op.query);
          vfs.recordOperation('grep', activeCwd, activeCwd, `VFS search "${op.query}" (${hits.length})`);
        } else if (op.action === 'list') {
          const list = vfs.listDir(activeCwd, op.path || '.');
          vfs.recordOperation(
            'ls',
            op.path || activeCwd,
            activeCwd,
            `Listed ${list.length} items`,
            list.slice(0, 6).map((x) => x.name)
          );
        }
      } catch (err: any) {
        executedTrace.push({
          id: `cli-vfserr-${Date.now().toString(36)}`,
          tool: `vfs_${op.action}`,
          status: 'error',
          summary: String(err?.message || err),
          source: 'client',
          timestamp: Date.now(),
        });
      }
    }
  }

  // 3. Execute live DOM / UI Stagehand operations
  if (Array.isArray(directives.stagehandOperations)) {
    for (const sh of directives.stagehandOperations) {
      try {
        if (sh.action === 'observe') {
          const items = stagehandService.observe(sh.instruction);
          executedTrace.push({
            id: `cli-sh-${Date.now().toString(36)}`,
            tool: 'stagehand_observe',
            status: 'executed',
            summary: `Observed ${items.length} DOM elements`,
            source: 'client',
            timestamp: Date.now(),
          });
        } else if (sh.action === 'extract') {
          const ex = stagehandService.extract(sh.schemaPrompt || sh.instruction, currentEnv);
          executedTrace.push({
            id: `cli-sh-${Date.now().toString(36)}`,
            tool: 'stagehand_extract',
            status: 'executed',
            summary: ex.summary,
            source: 'client',
            timestamp: Date.now(),
          });
        } else if (sh.action === 'navigate' && (sh.target || sh.url || sh.instruction)) {
          const navRes = await stagehandService.navigate(sh.url || sh.target || sh.instruction || '');
          executedTrace.push({
            id: `cli-sh-${Date.now().toString(36)}`,
            tool: 'stagehand_navigate',
            status: navRes.status === 'ok' ? 'executed' : 'error',
            summary: navRes.summary,
            source: 'client',
            timestamp: Date.now(),
          });
        } else {
          const actRes = await stagehandService.act(sh.instruction || sh.target || '', {
            targetId: sh.targetId,
            value: sh.value,
            url: sh.url,
          });
          executedTrace.push({
            id: `cli-sh-${Date.now().toString(36)}`,
            tool: 'stagehand_act',
            status: actRes.status === 'ok' ? 'executed' : 'error',
            summary: actRes.summary,
            source: 'client',
            timestamp: Date.now(),
          });
        }
      } catch (err: any) {
        executedTrace.push({
          id: `cli-sherr-${Date.now().toString(36)}`,
          tool: 'stagehand',
          status: 'error',
          summary: String(err?.message || err),
          source: 'client',
          timestamp: Date.now(),
        });
      }
    }
  }

  // 4. Execute UI module routing directives
  if (Array.isArray(directives.uiActions) && typeof window !== 'undefined') {
    for (const ui of directives.uiActions) {
      const targetLower = (ui.target || '').toLowerCase().trim();
      if (ui.action === 'toggle_canvas') {
        window.dispatchEvent(new CustomEvent('gaia:toggle-canvas'));
      } else if (ui.action === 'set_terminal_only' && typeof ui.value === 'boolean') {
        window.dispatchEvent(new CustomEvent('gaia:set-terminal-only', { detail: ui.value }));
      } else if (ui.action === 'close_modal') {
        window.dispatchEvent(new CustomEvent('gaia:close-all-modals'));
      } else if (ui.action === 'open_system_page' && targetLower) {
        openSystemPage(targetLower);
      } else if (ui.action === 'open_modal' && targetLower) {
        const evt = MODAL_OPEN_MAP[targetLower];
        if (evt) {
          window.dispatchEvent(new CustomEvent(evt));
        } else {
          openSystemPage(targetLower);
        }
      }
    }
  }

  // 5. Execute self-regulating co-evolution & showcase directives
  if (Array.isArray(directives.evolutionUpdates)) {
    for (const evo of directives.evolutionUpdates) {
      const updated = BackgroundEvolutionEngine.setCoEvolutionParameters(evo);
      if (evo.triggerShowcase) {
        bootShowcaseBus.trigger({
          phase: 'AI_SHOWCASE_DIRECTIVE',
          boost: 1.0,
          durationMs: evo.showcaseDurationMs || 3400,
          isReplay: true,
        });
      }
      executedTrace.push({
        id: `cli-evo-${Date.now().toString(36)}`,
        tool: 'tune_evolution_parameters',
        status: 'executed',
        summary: `Co-Evolution locked (stability=${updated.stabilityScore}, damping=${updated.dampingLambda})`,
        source: 'client',
        timestamp: Date.now(),
      });
    }
  }

  // 6. Execute self-saving persistent memory directives
  if (Array.isArray(directives.memoryOperations)) {
    for (const mem of directives.memoryOperations) {
      try {
        if (mem.action === 'save_engram' && mem.content) {
          const rec = await metadataPersistenceService.saveMemoryEngram(
            mem.topic || 'ai-insight',
            mem.content,
            mem.tags || ['gemini']
          );
          executedTrace.push({
            id: `cli-mem-${Date.now().toString(36)}`,
            tool: 'manage_persistent_memory',
            status: 'executed',
            summary: `Saved persistent memory engram "${rec.topic}"`,
            source: 'client',
            timestamp: Date.now(),
          });
        } else if (mem.action === 'save_snapshot') {
          await metadataPersistenceService.saveMemorySnapshot({
            version: 1,
            savedAt: Date.now(),
            envState: currentEnv,
            evolutionState: BackgroundEvolutionEngine.getCoEvolutionParameters(),
            neuralDomain: neuralityEngine.getCurrentState().domain,
          });
          executedTrace.push({
            id: `cli-mem-${Date.now().toString(36)}`,
            tool: 'manage_persistent_memory',
            status: 'executed',
            summary: 'Persisted full system memory snapshot',
            source: 'client',
            timestamp: Date.now(),
          });
        } else if (mem.action === 'list_engrams') {
          const items = metadataPersistenceService.listMemoryEngrams();
          executedTrace.push({
            id: `cli-mem-${Date.now().toString(36)}`,
            tool: 'manage_persistent_memory',
            status: 'executed',
            summary: `Loaded ${items.length} persistent memory engram(s)`,
            source: 'client',
            timestamp: Date.now(),
          });
        }
      } catch (err: any) {
        executedTrace.push({
          id: `cli-memerr-${Date.now().toString(36)}`,
          tool: 'manage_persistent_memory',
          status: 'error',
          summary: String(err?.message || err),
          source: 'client',
          timestamp: Date.now(),
        });
      }
    }
  }

  // 7. Execute client-side GitHub VFS mount/sync directives
  if (Array.isArray(directives.githubActions)) {
    for (const gh of directives.githubActions) {
      if (gh.action === 'sync_repos' || gh.action === 'mount_vfs') {
        const snap = await githubProjectsService.syncRepositories({ forceRefresh: gh.action === 'sync_repos', mountVfs: true });
        executedTrace.push({
          id: `cli-gh-${Date.now().toString(36)}`,
          tool: 'github_projects',
          status: snap.error ? 'error' : 'executed',
          summary: snap.error ? snap.error : `Synced & mounted ${snap.repos.length} GitHub repos into /mnt/github`,
          source: 'client',
          timestamp: Date.now(),
        });
      }
    }
  }

  // 8. Execute project adoption & adaptive hardware framework directives
  if (Array.isArray(directives.adoptionOperations)) {
    for (const op of directives.adoptionOperations) {
      try {
        if (op.action === 'adopt_vfs_project' && op.vfsPath) {
          const adopted = await projectAdoptionService.adoptFromVfsPath(op.vfsPath, {
            autoConfigureFramework: true,
          });
          executedTrace.push({
            id: `cli-adopt-${Date.now().toString(36)}`,
            tool: 'adopt_and_configure_workspace',
            status: 'executed',
            summary: `Adopted "${adopted.name}" (${adopted.stack}) · ${adopted.fileCount} files`,
            source: 'client',
            timestamp: Date.now(),
          });
        } else if (op.action === 'configure_framework' && op.preset) {
          const validPresets = new Set<FrameworkPresetId>([
            'adaptive-auto',
            'hardware-studio',
            'fullstack-edge',
            'minimal-cli',
          ]);
          const preset = validPresets.has(op.preset as FrameworkPresetId)
            ? (op.preset as FrameworkPresetId)
            : 'adaptive-auto';
          const prof = await adaptiveFrameworkService.applyPreset(preset);
          executedTrace.push({
            id: `cli-fw-${Date.now().toString(36)}`,
            tool: 'adopt_and_configure_workspace',
            status: 'executed',
            summary: `Applied framework preset "${prof.frameworkName}" (${prof.preset})`,
            source: 'client',
            timestamp: Date.now(),
          });
        } else if (op.action === 'probe_hardware') {
          if (
            op.capability &&
            ['usb', 'webaudio', 'bluetooth', 'serial', 'hid', 'network'].includes(op.capability)
          ) {
            const capRes = await adaptiveFrameworkService.activateCapability(
              op.capability as 'usb' | 'webaudio' | 'bluetooth' | 'serial' | 'hid' | 'network'
            );
            executedTrace.push({
              id: `cli-hw-${Date.now().toString(36)}`,
              tool: 'adopt_and_configure_workspace',
              status: capRes.ok ? 'executed' : 'error',
              summary: capRes.message,
              source: 'client',
              timestamp: Date.now(),
            });
          } else {
            const prof = await adaptiveFrameworkService.probeCapabilities();
            const fmt = (c: { supported: boolean; active: boolean }) =>
              c.active ? 'active' : c.supported ? 'ready' : 'unavailable';
            executedTrace.push({
              id: `cli-hw-${Date.now().toString(36)}`,
              tool: 'adopt_and_configure_workspace',
              status: 'executed',
              summary: `Probed hardware: USB=${fmt(prof.capabilities.usb)}, BLE=${fmt(prof.capabilities.bluetooth)}, Audio=${fmt(prof.capabilities.webaudio)}, Net=${fmt(prof.capabilities.network)}`,
              source: 'client',
              timestamp: Date.now(),
            });
          }
        } else if (op.action === 'list_adopted') {
          const projects = projectAdoptionService.listAdoptedProjects();
          executedTrace.push({
            id: `cli-adopt-list-${Date.now().toString(36)}`,
            tool: 'adopt_and_configure_workspace',
            status: 'executed',
            summary: `Active adopted workspace projects: ${projects.length}`,
            source: 'client',
            timestamp: Date.now(),
          });
        }
      } catch (err: any) {
        executedTrace.push({
          id: `cli-adopterr-${Date.now().toString(36)}`,
          tool: 'adopt_and_configure_workspace',
          status: 'error',
          summary: String(err?.message || err),
          source: 'client',
          timestamp: Date.now(),
        });
      }
    }
  }

  return executedTrace;
}
