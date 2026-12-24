/**
 * Gemini Environment, Dynamic File Access & Stagehand Function Declarations
 *
 * Executed inside POST /api/chat and POST /api/stagehand/execute using
 * @google/genai Function Calling.
 */

import { Type, type FunctionDeclaration } from '@google/genai';
import {
  listWorkspaceFiles,
  readWorkspaceFile,
  searchWorkspaceFiles,
  writeSandboxFile,
} from './dynamicFileAccess.ts';
import {
  extractHtmlOutline,
  resolveAndVerifyPublicHost,
} from './stagehandValidation.ts';
import {
  fetchIntegratedGithubRepos,
  fetchGithubRepoContentsFromApi,
} from './githubServerProxy.ts';
import {
  listSolDocuments,
  readSolDocumentChunk,
  searchSolDocuments,
  wrapArchiveToolResultForModel,
} from './solDocumentCorpusService.ts';
import type {
  AdoptionOperationDirective,
  EnvAlterationDirective,
  EnvironmentActionPayload,
  EvolutionUpdateDirective,
  GeminiToolTraceItem,
  GithubOperationDirective,
  MemoryOperationDirective,
  StagehandDirective,
  UiControlDirective,
  VfsFileDirective,
} from '../types/index.ts';

export const GEMINI_ENVIRONMENT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'alter_environment',
    description:
      'Dynamically alter the 3D background renderer, color palette, physics, harmonic audio frequency, floating glyph, or terminal presentation in response to conversation tone or user intent.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        topology: {
          type: Type.STRING,
          description:
            'One of: torus, tesseract, singularity, neural, galaxy, spindle, dna, galaxy_vfs, robotics_lab, protein_fold, earth_nasa, forest, cybercity, sierpinski_hypercube, mathematical_resonance, humandroid.',
        },
        sentiment: {
          type: Type.STRING,
          description:
            'One of: analytical, energetic, alarm, tranquil, cosmic, chaos, creative, nature, cyberpunk.',
        },
        primaryColor: { type: Type.STRING, description: 'Primary hex color e.g. #00f2ff' },
        secondaryColor: { type: Type.STRING, description: 'Secondary hex color e.g. #a855f7' },
        speed: { type: Type.NUMBER, description: 'Motion speed multiplier from 0.2 to 3.0' },
        gravity: { type: Type.NUMBER, description: 'Gravitational field from 0.2 to 3.0' },
        turbulence: { type: Type.NUMBER, description: 'Turbulence dispersion from 0.1 to 2.2' },
        bloomIntensity: { type: Type.NUMBER, description: 'Glow bloom from 0.4 to 3.5' },
        wireframe: { type: Type.BOOLEAN, description: 'Render geometry in wireframe mode' },
        harmonicResonance: {
          type: Type.STRING,
          description: 'Solfeggio resonance frequency: 432, 528, 963, or all',
        },
        voiceProfile: {
          type: Type.STRING,
          description:
            'Voice persona ID: gemini_female, nature_gaia, cyber_synth, sovereign, quantum, tranquil, alarm_urgent',
        },
        terminalOpacity: { type: Type.NUMBER, description: 'Terminal glass opacity 0.2 to 1.0' },
        terminalDock: {
          type: Type.STRING,
          description: 'Terminal layout: center, bottom, floating, fullscreen',
        },
        floatingGlyph: { type: Type.STRING, description: '1-2 character visual symbol' },
        speechTone: { type: Type.STRING, description: 'Short descriptor of vocal delivery tone' },
      },
    },
  },
  {
    name: 'workspace_list_files',
    description:
      'Dynamically list files and directories inside the Sovereign OS project workspace (e.g. ".", "src", "src/services", "src/components", "docs", "workspace-data").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        directory: {
          type: Type.STRING,
          description: 'Workspace-relative directory path (defaults to ".")',
        },
        limit: {
          type: Type.NUMBER,
          description: 'Maximum entries to return (default 60)',
        },
      },
    },
  },
  {
    name: 'workspace_read_file',
    description:
      'Dynamically read UTF-8 source code, docs, or sandbox artifacts from the workspace.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        path: {
          type: Type.STRING,
          description: 'Workspace-relative file path (e.g. "src/App.tsx" or "workspace-data/note.md")',
        },
        startLine: {
          type: Type.NUMBER,
          description: '1-indexed start line (default 1)',
        },
        maxLines: {
          type: Type.NUMBER,
          description: 'Maximum lines to read (default 140)',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'workspace_search_files',
    description:
      'Search across workspace source files and documentation for symbols, routes, or text patterns.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Search substring (min 2 chars)' },
        directory: { type: Type.STRING, description: 'Root folder to search (default "src")' },
      },
      required: ['query'],
    },
  },
  {
    name: 'workspace_write_sandbox_file',
    description:
      'Create or update a file inside the writable server workspace sandbox (`workspace-data/<path>`). Use for saving reports, scripts, state recipes, or dynamic outputs.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        path: {
          type: Type.STRING,
          description: 'Filename or subpath under workspace-data/ (e.g. "recipes/calm-field.json")',
        },
        content: { type: Type.STRING, description: 'UTF-8 file content to write' },
        append: { type: Type.BOOLEAN, description: 'Append instead of overwrite (default false)' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'vfs_file_operation',
    description:
      'Interact dynamically with the client in-browser Virtual File System (/root, /etc, /mnt/nexus_drive, /var/log, /sys). Supports list, read, write, mkdir, delete, and search.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: list, read, write, mkdir, delete, search',
        },
        path: { type: Type.STRING, description: 'Absolute or cwd-relative VFS path (e.g. "/root/notes.md")' },
        content: { type: Type.STRING, description: 'File contents when action is write' },
        append: { type: Type.BOOLEAN, description: 'Append mode for write' },
        query: { type: Type.STRING, description: 'Search query when action is search' },
      },
      required: ['action'],
    },
  },
  {
    name: 'stagehand_action',
    description:
      'Execute Stagehand agentic browser/DOM automation: observe interactive UI targets, act on controls (click/focus/type/open panel), extract structured telemetry or inspect a public HTTPS web page, or navigate to a route/URL.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: observe, act, extract, navigate, agent',
        },
        instruction: {
          type: Type.STRING,
          description: 'Natural language Stagehand instruction (e.g. "click Open Logs" or "extract active controls")',
        },
        targetId: {
          type: Type.STRING,
          description: 'Optional Stagehand target identifier returned by observe (e.g. "sh-2")',
        },
        url: {
          type: Type.STRING,
          description: 'Optional public https:// URL to fetch and extract via server Stagehand',
        },
        value: {
          type: Type.STRING,
          description: 'Optional input text value for form/input interactions',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'control_ui_module',
    description:
      'Open, close, or toggle UI modals, overlays, pure canvas mode, or GAIA system pages in the live interface.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: open_modal, close_modal, toggle_canvas, set_terminal_only, open_system_page',
        },
        target: {
          type: Type.STRING,
          description:
            'Modal/page target: logs, telemetry, stagehand, consciousness, resources, emotion, voicesync, resonance, cognition, mail, finance, connectors, lineage, lifecycle, youtube, adaptive, humandroid, or system page slug',
        },
        value: {
          type: Type.BOOLEAN,
          description: 'Boolean toggle value when action is set_terminal_only',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'tune_evolution_parameters',
    description:
      'Self-regulate or refine background evolution and latency/jitter smoothing parameters, or trigger the peak polymorphic visual showcase.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        autoRegulate: {
          type: Type.BOOLEAN,
          description: 'Enable closed-loop automatic latency/jitter co-evolution regulation',
        },
        dampingLambda: { type: Type.NUMBER, description: 'Smooth transition damping rate (1.2 - 12.0)' },
        particleBudgetRatio: { type: Type.NUMBER, description: 'Active particle ratio (0.25 - 1.0)' },
        bloomCeiling: { type: Type.NUMBER, description: 'Maximum glow bloom ceiling (0.6 - 2.0)' },
        targetPixelRatio: { type: Type.NUMBER, description: 'Render pixel ratio cap (1.0 - 2.0)' },
        smoothTimeScale: { type: Type.NUMBER, description: 'Global harmonic motion timescale (0.4 - 2.0)' },
        triggerShowcase: { type: Type.BOOLEAN, description: 'Trigger peak polymorphic boot showcase burst' },
        showcaseDurationMs: { type: Type.NUMBER, description: 'Duration of showcase burst in ms (1000 - 8000)' },
      },
    },
  },
  {
    name: 'manage_persistent_memory',
    description:
      'Save or recall persistent system memory snapshots and named knowledge engrams across sessions (local + cloud Firestore).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: save_snapshot, save_engram, list_engrams',
        },
        topic: { type: Type.STRING, description: 'Short topic key for engram storage' },
        content: { type: Type.STRING, description: 'Memory content to store permanently' },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional categorization tags',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'github_projects',
    description:
      'Query, search, or inspect real GitHub repositories and files for @machackabook and @Azazeleousm (resolved alias @Azazeleous), or sync/mount them into the OS VFS.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: search_repos, inspect_repo, sync_repos, mount_vfs',
        },
        owner: { type: Type.STRING, description: 'GitHub owner handle e.g. machackabook or Azazeleous' },
        repo: { type: Type.STRING, description: 'Repository name e.g. Nexus-Synapse-Terminal' },
        path: { type: Type.STRING, description: 'Optional file or folder path inside repo (e.g. README.md)' },
        query: { type: Type.STRING, description: 'Search keyword when searching repos' },
      },
      required: ['action'],
    },
  },
  {
    name: 'adopt_and_configure_workspace',
    description:
      'Adopt uploaded or VFS project files into active OS functionality, configure the dynamic adaptive framework preset (adaptive-auto, hardware-studio, fullstack-edge, minimal-cli), or probe live WebUSB, WebAudio, Bluetooth BLE, Web Serial, WebHID, and network hardware capabilities.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: adopt_vfs_project, configure_framework, probe_hardware, list_adopted',
        },
        vfsPath: {
          type: Type.STRING,
          description: 'VFS folder or file path to adopt (e.g. "/mnt/zip/my-app" or "/root/project")',
        },
        preset: {
          type: Type.STRING,
          description: 'Framework preset ID: adaptive-auto, hardware-studio, fullstack-edge, minimal-cli',
        },
        capability: {
          type: Type.STRING,
          description: 'Optional specific capability to probe or activate: usb, webaudio, bluetooth, serial, hid, network',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'sol_list_uploaded_documents',
    description:
      'List all uploaded user documents across the entire archive root and subdirectories (including ZIP archives, PDFs, notebooks, code, HTML, and hex/bit dumps).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Optional filename/keyword filter' },
        category: { type: Type.STRING, description: 'Optional category: code, text, json, html, zip, pdf, hex_archive, bits_archive, media' },
        limit: { type: Type.NUMBER, description: 'Max items to return (default 200)' },
        offset: { type: Type.NUMBER, description: 'Pagination offset (default 0)' },
      },
    },
  },
  {
    name: 'sol_search_uploaded_documents',
    description:
      'Run full-text search across every uploaded document, subdirectory, PDF, notebook, decoded hex/bit dump, and readable ZIP archive entry.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Search phrase or keywords' },
        maxResults: { type: Type.NUMBER, description: 'Max ranked hits to return (default 20)' },
        includeZipEntries: { type: Type.BOOLEAN, description: 'Search inside ZIP archives too (default true)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'sol_read_uploaded_document',
    description:
      'Read any uploaded document or embedded ZIP archive entry in full via paginated character offsets (up to 32,000 chars per call).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        relativePath: { type: Type.STRING, description: 'Relative path from sol_list_uploaded_documents or sol_search_uploaded_documents' },
        offsetChars: { type: Type.NUMBER, description: 'Start character offset (default 0)' },
        maxChars: { type: Type.NUMBER, description: 'Characters to read (default 16000, max 32000)' },
        zipEntry: { type: Type.STRING, description: 'Optional file path inside a .zip or decoded archive' },
        decodeMode: { type: Type.STRING, description: 'decoded (default) or raw for hex/bit archives' },
      },
      required: ['relativePath'],
    },
  },
];

export interface ExecutedToolBatchResult {
  functionResponsePayload: Record<string, any>;
}

const traceCounter = { n: 0 };

function makeTraceId(): string {
  traceCounter.n = (traceCounter.n + 1) % 1_000_000;
  return `tr-${Date.now().toString(36)}-${traceCounter.n}`;
}

export async function fetchPublicUrlForStagehand(url: string): Promise<{
  ok: boolean;
  url?: string;
  status?: number;
  outline?: ReturnType<typeof extractHtmlOutline>;
  error?: string;
}> {
  const hostCheck = await resolveAndVerifyPublicHost(url);
  if (!hostCheck.ok || !hostCheck.normalizedUrl) {
    return { ok: false, error: hostCheck.reason || 'URL blocked by Stagehand safety policy' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(hostCheck.normalizedUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'aistudio-build-stagehand/1.0',
        Accept: 'text/html,application/xhtml+xml,application/json,text/plain;q=0.9,*/*;q=0.5',
      },
    });

    // Re-check final URL after redirects against SSRF rules
    if (resp.url && resp.url !== hostCheck.normalizedUrl) {
      const redirectCheck = await resolveAndVerifyPublicHost(resp.url);
      if (!redirectCheck.ok) {
        return { ok: false, error: `Redirect blocked: ${redirectCheck.reason}` };
      }
    }

    const contentType = resp.headers.get('content-type') || '';
    const rawText = (await resp.text()).slice(0, 250 * 1024);

    if (contentType.includes('application/json') || contentType.startsWith('text/plain')) {
      return {
        ok: resp.ok,
        url: resp.url || hostCheck.normalizedUrl,
        status: resp.status,
        outline: {
          title: hostCheck.normalizedUrl,
          headings: [],
          links: [],
          interactiveHints: [],
          textPreview: rawText.slice(0, 4000),
        },
      };
    }

    return {
      ok: resp.ok,
      url: resp.url || hostCheck.normalizedUrl,
      status: resp.status,
      outline: extractHtmlOutline(rawText),
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.name === 'AbortError' ? 'Remote page fetch timed out (8s)' : String(err?.message || err),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function executeGeminiToolCall(
  name: string,
  rawArgs: Record<string, any> | undefined,
  collector: EnvironmentActionPayload
): Promise<Record<string, any>> {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  collector.toolTrace = collector.toolTrace || [];
  collector.vfsOperations = collector.vfsOperations || [];
  collector.stagehandOperations = collector.stagehandOperations || [];
  collector.uiActions = collector.uiActions || [];
  collector.evolutionUpdates = collector.evolutionUpdates || [];
  collector.memoryOperations = collector.memoryOperations || [];
  collector.githubActions = collector.githubActions || [];
  collector.adoptionOperations = collector.adoptionOperations || [];
  collector.terminalCommands = collector.terminalCommands || [];
  collector.envMutations = collector.envMutations || {};

  switch (name) {
    case 'alter_environment': {
      const update: EnvAlterationDirective = {};
      if (typeof args.topology === 'string') update.topology = args.topology as any;
      if (typeof args.sentiment === 'string') update.sentiment = args.sentiment as any;
      if (typeof args.primaryColor === 'string') update.primaryColor = args.primaryColor;
      if (typeof args.secondaryColor === 'string') update.secondaryColor = args.secondaryColor;
      if (typeof args.speed === 'number') update.speed = args.speed;
      if (typeof args.gravity === 'number') update.gravity = args.gravity;
      if (typeof args.turbulence === 'number') update.turbulence = args.turbulence;
      if (typeof args.bloomIntensity === 'number') update.bloomIntensity = args.bloomIntensity;
      if (typeof args.wireframe === 'boolean') update.wireframe = args.wireframe;
      if (typeof args.harmonicResonance === 'string') {
        update.harmonicResonance = args.harmonicResonance as any;
      }
      if (typeof args.voiceProfile === 'string') update.voiceProfile = args.voiceProfile;
      if (typeof args.terminalOpacity === 'number') update.terminalOpacity = args.terminalOpacity;
      if (typeof args.terminalDock === 'string') update.terminalDock = args.terminalDock as any;
      if (typeof args.floatingGlyph === 'string') update.floatingGlyph = args.floatingGlyph;
      if (typeof args.speechTone === 'string') update.speechTone = args.speechTone;

      collector.envMutations = { ...collector.envMutations, ...update };
      const summary = `Environment -> ${Object.keys(update).join(', ') || 'noop'}`;
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'alter_environment',
        status: 'queued',
        summary,
        source: 'client',
        timestamp: Date.now(),
        detail: update,
      });
      return { ok: true, applied: update };
    }

    case 'workspace_list_files': {
      const dir = typeof args.directory === 'string' ? args.directory : '.';
      const limit = typeof args.limit === 'number' ? args.limit : 60;
      const res = listWorkspaceFiles(dir, limit);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'workspace_list_files',
        status: res.ok ? 'executed' : 'error',
        summary: res.ok
          ? `Listed ${res.entries?.length || 0} entries in ${res.directory}`
          : res.error || 'List failed',
        source: 'server',
        timestamp: Date.now(),
      });
      return res;
    }

    case 'workspace_read_file': {
      const filePath = typeof args.path === 'string' ? args.path : '';
      const startLine = typeof args.startLine === 'number' ? args.startLine : 1;
      const maxLines = typeof args.maxLines === 'number' ? args.maxLines : 140;
      const res = readWorkspaceFile(filePath, startLine, maxLines);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'workspace_read_file',
        status: res.ok ? 'executed' : 'error',
        summary: res.ok
          ? `Read ${res.path} (L${res.startLine}-${res.endLine})`
          : res.error || 'Read failed',
        source: 'server',
        timestamp: Date.now(),
      });
      return res;
    }

    case 'workspace_search_files': {
      const query = typeof args.query === 'string' ? args.query : '';
      const dir = typeof args.directory === 'string' ? args.directory : 'src';
      const res = searchWorkspaceFiles(query, dir, 25);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'workspace_search_files',
        status: res.ok ? 'executed' : 'error',
        summary: res.ok
          ? `Search "${query}" -> ${res.matches?.length || 0} hits`
          : res.error || 'Search failed',
        source: 'server',
        timestamp: Date.now(),
      });
      return res;
    }

    case 'workspace_write_sandbox_file': {
      const filePath = typeof args.path === 'string' ? args.path : '';
      const content = typeof args.content === 'string' ? args.content : '';
      const append = Boolean(args.append);
      const res = writeSandboxFile(filePath, content, append);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'workspace_write_sandbox_file',
        status: res.ok ? 'executed' : 'error',
        summary: res.ok ? `Wrote ${res.path} (${res.sizeBytes} B)` : res.error || 'Write failed',
        source: 'server',
        timestamp: Date.now(),
      });
      return res;
    }

    case 'vfs_file_operation': {
      const action = (typeof args.action === 'string' ? args.action : 'list') as VfsFileDirective['action'];
      const directive: VfsFileDirective = {
        action,
        path: typeof args.path === 'string' ? args.path : undefined,
        content: typeof args.content === 'string' ? args.content : undefined,
        append: Boolean(args.append),
        query: typeof args.query === 'string' ? args.query : undefined,
      };
      collector.vfsOperations.push(directive);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'vfs_file_operation',
        status: 'queued',
        summary: `VFS ${action} ${directive.path || directive.query || ''}`.trim(),
        source: 'client',
        timestamp: Date.now(),
        detail: directive,
      });
      return { ok: true, queuedForClientVfs: directive };
    }

    case 'stagehand_action': {
      const action = (typeof args.action === 'string' ? args.action : 'observe') as StagehandDirective['action'];
      const remoteUrl = typeof args.url === 'string' && args.url.trim() ? args.url.trim() : undefined;

      // If remote HTTPS URL provided, perform safe server-side Stagehand inspection now
      if (remoteUrl && /^https?:/i.test(remoteUrl)) {
        const fetched = await fetchPublicUrlForStagehand(remoteUrl);
        collector.toolTrace.push({
          id: makeTraceId(),
          tool: 'stagehand_action',
          status: fetched.ok ? 'executed' : 'error',
          summary: fetched.ok
            ? `Stagehand ${action} @ ${fetched.url} (${fetched.outline?.title || 'ok'})`
            : `Stagehand blocked/failed: ${fetched.error}`,
          source: 'server',
          timestamp: Date.now(),
          detail: { action, url: remoteUrl },
        });
        return fetched;
      }

      const directive: StagehandDirective = {
        action,
        instruction: typeof args.instruction === 'string' ? args.instruction : undefined,
        targetId: typeof args.targetId === 'string' ? args.targetId : undefined,
        value: typeof args.value === 'string' ? args.value : undefined,
        url: remoteUrl,
      };
      collector.stagehandOperations.push(directive);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'stagehand_action',
        status: 'queued',
        summary: `Stagehand ${action}: ${directive.instruction || directive.targetId || 'DOM'}`,
        source: 'client',
        timestamp: Date.now(),
        detail: directive,
      });
      return { ok: true, queuedForClientStagehand: directive };
    }

    case 'control_ui_module': {
      const uiAction: UiControlDirective = {
        action: (typeof args.action === 'string'
          ? args.action
          : 'open_modal') as UiControlDirective['action'],
        target: typeof args.target === 'string' ? args.target : undefined,
        value: typeof args.value === 'boolean' ? args.value : undefined,
      };
      collector.uiActions.push(uiAction);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'control_ui_module',
        status: 'queued',
        summary: `UI ${uiAction.action} -> ${uiAction.target || String(uiAction.value ?? '')}`,
        source: 'client',
        timestamp: Date.now(),
        detail: uiAction,
      });
      return { ok: true, queuedUiAction: uiAction };
    }

    case 'tune_evolution_parameters': {
      const evo: EvolutionUpdateDirective = {};
      if (typeof args.autoRegulate === 'boolean') evo.autoRegulate = args.autoRegulate;
      if (typeof args.dampingLambda === 'number') evo.dampingLambda = args.dampingLambda;
      if (typeof args.particleBudgetRatio === 'number') evo.particleBudgetRatio = args.particleBudgetRatio;
      if (typeof args.bloomCeiling === 'number') evo.bloomCeiling = args.bloomCeiling;
      if (typeof args.targetPixelRatio === 'number') evo.targetPixelRatio = args.targetPixelRatio;
      if (typeof args.smoothTimeScale === 'number') evo.smoothTimeScale = args.smoothTimeScale;
      if (typeof args.triggerShowcase === 'boolean') evo.triggerShowcase = args.triggerShowcase;
      if (typeof args.showcaseDurationMs === 'number') evo.showcaseDurationMs = args.showcaseDurationMs;

      collector.evolutionUpdates!.push(evo);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'tune_evolution_parameters',
        status: 'queued',
        summary: `Co-Evolution -> ${Object.keys(evo).join(', ') || 'update'}`,
        source: 'client',
        timestamp: Date.now(),
        detail: evo,
      });
      return { ok: true, queuedEvolutionUpdate: evo };
    }

    case 'manage_persistent_memory': {
      const memOp: MemoryOperationDirective = {
        action: (typeof args.action === 'string' ? args.action : 'save_snapshot') as MemoryOperationDirective['action'],
        topic: typeof args.topic === 'string' ? args.topic : undefined,
        content: typeof args.content === 'string' ? args.content : undefined,
        tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
      };
      collector.memoryOperations!.push(memOp);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'manage_persistent_memory',
        status: 'queued',
        summary: `Memory ${memOp.action}${memOp.topic ? `: ${memOp.topic}` : ''}`,
        source: 'client',
        timestamp: Date.now(),
        detail: memOp,
      });
      return { ok: true, queuedMemoryOperation: memOp };
    }

    case 'github_projects': {
      const action = (typeof args.action === 'string' ? args.action : 'search_repos') as GithubOperationDirective['action'];
      const owner = typeof args.owner === 'string' ? args.owner.trim() : '';
      const repo = typeof args.repo === 'string' ? args.repo.trim() : '';
      const contentPath = typeof args.path === 'string' ? args.path.trim() : '';
      const query = typeof args.query === 'string' ? args.query.trim() : '';

      if (action === 'inspect_repo' && owner && repo) {
        const res = await fetchGithubRepoContentsFromApi(owner, repo, contentPath);
        collector.toolTrace.push({
          id: makeTraceId(),
          tool: 'github_projects',
          status: res.ok ? 'executed' : 'error',
          summary: res.ok ? `Inspect ${owner}/${repo}/${contentPath || ''}` : res.error || 'Inspect failed',
          source: 'server',
          timestamp: Date.now(),
        });
        return res;
      }

      const data = await fetchIntegratedGithubRepos(['machackabook', 'Azazeleousm'], action === 'sync_repos');
      const needle = query.toLowerCase();
      const matched = needle
        ? data.repos.filter(
            (r) =>
              r.fullName.toLowerCase().includes(needle) ||
              (r.description || '').toLowerCase().includes(needle) ||
              r.language.toLowerCase().includes(needle) ||
              r.capabilityDomain.toLowerCase().includes(needle)
          )
        : data.repos;

      collector.githubActions!.push({ action, owner, repo, path: contentPath, query });
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'github_projects',
        status: 'executed',
        summary: `GitHub ${action}: ${matched.length} repos (${data.accounts.map((a) => `${a.resolvedHandle}:${a.repoCount}`).join(', ')})`,
        source: 'server',
        timestamp: Date.now(),
      });

      return {
        ok: true,
        accounts: data.accounts,
        totalMatching: matched.length,
        repos: matched.slice(0, 18).map((r) => ({
          fullName: r.fullName,
          description: r.description,
          language: r.language,
          stars: r.stargazersCount,
          capabilityDomain: r.capabilityDomain,
          recommendedTopology: r.recommendedTopology,
          htmlUrl: r.htmlUrl,
        })),
      };
    }

    case 'adopt_and_configure_workspace': {
      const action = (
        typeof args.action === 'string' ? args.action : 'adopt_vfs_project'
      ) as AdoptionOperationDirective['action'];
      const op: AdoptionOperationDirective = {
        action,
        vfsPath: typeof args.vfsPath === 'string' ? args.vfsPath.trim() : undefined,
        preset: typeof args.preset === 'string' ? args.preset.trim() : undefined,
        capability: typeof args.capability === 'string' ? args.capability.trim() : undefined,
      };
      collector.adoptionOperations!.push(op);
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'adopt_and_configure_workspace',
        status: 'queued',
        summary: `Workspace ${action}${op.vfsPath ? ` (${op.vfsPath})` : op.preset ? ` (${op.preset})` : ''}`,
        source: 'client',
        timestamp: Date.now(),
        detail: op,
      });
      return { ok: true, queuedAdoptionOperation: op };
    }

    case 'sol_list_uploaded_documents': {
      const listing = listSolDocuments({
        query: typeof args.query === 'string' ? args.query : undefined,
        category: typeof args.category === 'string' ? args.category : undefined,
        limit: typeof args.limit === 'number' ? args.limit : 200,
        offset: typeof args.offset === 'number' ? args.offset : 0,
      });
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'sol_list_uploaded_documents',
        status: 'executed',
        summary: `Indexed ${listing.matchedCount}/${listing.totalFilesInCorpus} uploaded documents`,
        source: 'server',
        timestamp: Date.now(),
      });
      return { ok: true, data: wrapArchiveToolResultForModel('sol_list', listing) };
    }

    case 'sol_search_uploaded_documents': {
      const q = typeof args.query === 'string' ? args.query : '';
      const result = searchSolDocuments(q, {
        maxResults: typeof args.maxResults === 'number' ? args.maxResults : 20,
        includeZipEntries: args.includeZipEntries !== false,
        sanitizeForPrompt: true,
      });
      collector.toolTrace.push({
        id: makeTraceId(),
        tool: 'sol_search_uploaded_documents',
        status: 'executed',
        summary: `Searched "${q}" across ${result.scannedFiles} docs -> ${result.hits.length} hits`,
        source: 'server',
        timestamp: Date.now(),
      });
      return { ok: true, data: wrapArchiveToolResultForModel(`sol_search:${q}`, result) };
    }

    case 'sol_read_uploaded_document': {
      const rel = typeof args.relativePath === 'string' ? args.relativePath : '';
      try {
        const chunk = readSolDocumentChunk(rel, {
          offsetChars: typeof args.offsetChars === 'number' ? args.offsetChars : 0,
          maxChars: typeof args.maxChars === 'number' ? args.maxChars : 16000,
          zipEntry: typeof args.zipEntry === 'string' ? args.zipEntry : undefined,
          decodeMode: args.decodeMode === 'raw' ? 'raw' : 'decoded',
          sanitizeForPrompt: true,
        });
        collector.toolTrace.push({
          id: makeTraceId(),
          tool: 'sol_read_uploaded_document',
          status: 'executed',
          summary: `Read ${chunk.relativePath}${chunk.zipEntry ? `::${chunk.zipEntry}` : ''} (${chunk.offsetChars}..${chunk.offsetChars + chunk.returnedChars}/${chunk.totalChars})`,
          source: 'server',
          timestamp: Date.now(),
        });
        return { ok: true, data: wrapArchiveToolResultForModel(chunk.relativePath, chunk) };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Unable to read uploaded document' };
      }
    }

    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}
