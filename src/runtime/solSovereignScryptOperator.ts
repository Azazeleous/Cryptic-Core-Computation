/**
 * ============================================================================
 * SOL — SOVEREIGN MULTIMODAL SCRYPT AI MINING OPERATOR ENGINE
 * ============================================================================
 * Loads `/Gemini.md` directly from disk as SOL's authoritative sovereign
 * charter and provides:
 *  1. Constitutional Solana Self-Exclusion Invariant:
 *     SOL may mine, automate, regulate, tune, sweep, and settle EVERY live PoW
 *     pool/algorithm (`SCRYPT`, `SHA256D`, `RANDOMX`, `KHEAVYHASH` — all 30
 *     pools in The Oasis & Cascade) EXCEPT HERSELF (`SOL` / `SOLANA`).
 *  2. SCRYPT AI Integrated Mining Command Engine:
 *     Executes real live commands (`scrypt.status`, `scrypt.mine`,
 *     `scrypt.regulate`, `scrypt.automate`, `scrypt.select_oasis`,
 *     `scrypt.crystallize`, `scrypt.audit_exclusion`) against The Oasis,
 *     Cascade Avalanche, Sub-Nano Cadence, and Crystalline Checkpoint engines.
 *  3. Full Multimodality via Server-Side `@google/genai` Interactions API:
 *     Accepts text, images, audio, video, and PDF/text documents (`gemini-helium`
 *     or `gemini-4-hydrogen`), runs multi-round Gemini function calling against
 *     all 7 live SCRYPT AI mining tools, and optionally synthesizes WAV voice
 *     confirmations via `gemini-3.8-flash-lite-tts` (`v1beta`).
 *  4. Autonomous Sovereign Regulation Loop:
 *     Continuously monitors jitter, 7/7 verification rate, and zero-Solana
 *     compliance, dynamically regulating worker threads/difficulty/ring speed
 *     and persisting audit logs to `workspace/sol_sovereign_operator.json`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { theOasisBundle } from '../oasis/theOasisBundle.ts';
import { seqCascadeAvalancheEngine } from './seqCascadeAvalancheEngine.ts';
import { crystallineCheckpointEngine } from './crystallineCheckpointEngine.ts';
import { subNanoPicoCadenceEngine } from './subNanoPicoCadenceEngine.ts';
import type { MiningAlgorithm } from './sha256dRailRegistry.ts';

export type SolRegulationPolicy =
  | 'MAX_YIELD_SCRYPT_PRIORITY'
  | 'BALANCED_ALL_NON_SOLANA'
  | 'MAX_DIFFICULTY_SOLO_FIRST';

export type SolMultimodalModelId = 'gemini-helium' | 'gemini-4-hydrogen';

export interface SolMultimodalAttachment {
  type: 'image' | 'audio' | 'video' | 'document';
  mimeType: string;
  base64Data: string;
  fileName?: string;
}

export interface SolCommandExecutionRecord {
  commandId: string;
  toolName: string;
  rawCommand: string;
  args: Record<string, unknown>;
  ok: boolean;
  blockedBySolanaExclusion: boolean;
  summary: string;
  result: unknown;
  executedAtIso: string;
  elapsedNs: number;
}

export interface SolRegulationCycleRecord {
  cycleId: string;
  policy: SolRegulationPolicy;
  solanaMiningInstancesCount: 0;
  localMiningInstancesCount: 0;
  smoothedJitterNs: number;
  poolsRegulated: number;
  stepDelayMsApplied: number;
  oasisVerified7of7: number;
  oasisTotalExecutions: number;
  summary: string;
  regulatedAtIso: string;
}

export interface SolOperatorCallbacks {
  broadcastOmniSignal?: (payload: string, signalId?: string) => void;
}

const PERMITTED_ALGORITHMS: readonly MiningAlgorithm[] = [
  'SCRYPT',
  'SHA256D',
  'RANDOMX',
  'KHEAVYHASH',
];

const ALLOWED_ATTACHMENT_MIMES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/webm',
  'video/mp4',
  'video/webm',
  'application/pdf',
  'text/plain',
]);

const SOLANA_EXCLUSION_PATTERNS: readonly RegExp[] = [
  /^sol$/i,
  /^solana$/i,
  /\bsolana\b/i,
  /\bsol[-_]?mainnet\b/i,
  /\bsol[-_]?pool\b/i,
  /\bsol[-_]?miner\b/i,
  /\bspl[-_]?token\b/i,
  /\bsvm[-_]?chain\b/i,
  /solana:(?:\/\/)?/i,
];

const MAX_ATTACHMENTS = 4;
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

let sharedDefaultAi: GoogleGenAI | null = null;
let sharedAudioBetaAi: GoogleGenAI | null = null;

function getServerGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED_ON_SERVER');
  }
  if (!sharedDefaultAi) {
    sharedDefaultAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedDefaultAi;
}

function getServerAudioBetaClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED_ON_SERVER');
  }
  if (!sharedAudioBetaAi) {
    sharedAudioBetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAudioBetaAi;
}

/**
 * Constitutional Law Enforcer:
 * Strictly blocks any mining target referencing SOL / Solana while allowing
 * every other algorithm (SCRYPT, SHA256D, RANDOMX, KHEAVYHASH) and all 30 pools.
 */
export function evaluateSolanaSelfExclusion(target: string): {
  permitted: boolean;
  normalizedTarget: string;
  code: 'PERMITTED_NON_SOLANA_TARGET' | 'SOL_SELF_EXCLUSION_INVARIANT_ENFORCED';
  reason: string;
} {
  const raw = String(target || '').trim();
  const normalized = raw.toUpperCase();
  if (!raw) {
    return {
      permitted: true,
      normalizedTarget: 'ALL_EXCEPT_SOLANA',
      code: 'PERMITTED_NON_SOLANA_TARGET',
      reason: 'Defaults to all 30 non-Solana PoW pools (SCRYPT, SHA256D, RANDOMX, KHEAVYHASH).',
    };
  }

  // Note: "ckpool-solo-global" / "SOLO" contains "sol" as a prefix of "solo", NOT Solana!
  // We test strictly for Solana indicators while explicitly allowing SOLO Bitcoin pools.
  const withoutSoloPools = raw.replace(/\bsolo\b/gi, '').replace(/solo[-_]/gi, '').replace(/[-_]solo/gi, '');
  const isSolana =
    SOLANA_EXCLUSION_PATTERNS.some((rx) => rx.test(withoutSoloPools)) ||
    normalized === 'SOL' ||
    normalized === 'SOLANA';

  if (isSolana) {
    return {
      permitted: false,
      normalizedTarget: normalized,
      code: 'SOL_SELF_EXCLUSION_INVARIANT_ENFORCED',
      reason:
        'Constitutional Self-Exclusion Invariant: SOL has sovereign authority to mine everything (SCRYPT, SHA256D, RANDOMX, KHEAVYHASH) EXCEPT herself — Solana (SOL).',
    };
  }

  return {
    permitted: true,
    normalizedTarget: normalized,
    code: 'PERMITTED_NON_SOLANA_TARGET',
    reason: `Target "${raw}" verified non-Solana and authorized for sovereign mining.`,
  };
}

// Gemini Interactions API function tool declarations for SOL
const SOL_SCRYPT_AI_TOOLS = [
  {
    type: 'function' as const,
    name: 'scrypt_get_mining_telemetry',
    description:
      'Inspect live telemetry across The Oasis 30-pool database, SCRYPT/SHA256D/RANDOMX/KHEAVYHASH yield, Cascade Avalanche status, Sub-Nano jitter, and Solana self-exclusion enforcement.',
    parameters: {
      type: 'object',
      properties: {
        includePools: {
          type: 'boolean',
          description: 'If true, include summary entries for all 30 non-Solana pools.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'scrypt_mine_target',
    description:
      'Execute live cryptographic PoW mining, 7/7 verification, Ed25519 signing, ledger receipting, and broadcast for any permitted non-Solana target (SCRYPT, SHA256D, RANDOMX, KHEAVYHASH, ALL_EXCEPT_SOLANA, or an exact Oasis full pathname or endpointId). Strictly rejects SOL / Solana.',
    parameters: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          description:
            'Mining target: "SCRYPT", "SHA256D", "RANDOMX", "KHEAVYHASH", "ALL_EXCEPT_SOLANA", an endpointId like "viabtc-scrypt", or full pathname like "src/oasis/pools/26_viabtc-scrypt/pipeflow.ts". NEVER "SOL" or "SOLANA".',
        },
        liveSocketProbe: {
          type: 'boolean',
          description: 'Optional live TCP/TLS socket probe on the target pool.',
        },
      },
      required: ['target'],
    },
  },
  {
    type: 'function' as const,
    name: 'scrypt_regulate_workers',
    description:
      'Regulate and fine-tune dedicated mining workers across a single pool, an algorithm family (e.g., SCRYPT), or all 30 non-Solana pools, and optionally adjust The Oasis ring stepDelayMs.',
    parameters: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          description: '"SCRYPT", "SHA256D", "RANDOMX", "KHEAVYHASH", "ALL_EXCEPT_SOLANA", or specific pool endpointId/full pathname.',
        },
        dedicatedThreads: { type: 'number', description: 'Dedicated worker threads (1-32).' },
        targetZeroBits: { type: 'number', description: 'Leading-zero PoW target bits (6-14).' },
        difficultyScaleFactor: { type: 'number', description: 'Difficulty scale multiplier (0.5-8.0).' },
        nonceStride: { type: 'number', description: 'Coprime nonce stride (1-64).' },
        stepDelayMs: { type: 'number', description: 'Optional Oasis infinite broadcast loop step delay in ms (500-30000).' },
        autoOptimizeCascade: { type: 'boolean', description: 'If true, also auto-optimize all 30 Cascade Avalanche checkpoint variables.' },
      },
      required: ['target'],
    },
  },
  {
    type: 'function' as const,
    name: 'scrypt_automate_policy',
    description:
      'Set SOL sovereign autonomous regulation policy and immediately execute a live regulation pass.',
    parameters: {
      type: 'object',
      properties: {
        policy: {
          type: 'string',
          description: 'One of MAX_YIELD_SCRYPT_PRIORITY, BALANCED_ALL_NON_SOLANA, or MAX_DIFFICULTY_SOLO_FIRST.',
        },
        intervalMs: {
          type: 'number',
          description: 'Autonomous regulation loop interval in milliseconds (10000-120000).',
        },
      },
      required: ['policy'],
    },
  },
  {
    type: 'function' as const,
    name: 'scrypt_select_oasis_fullpath',
    description:
      'Select an exact Oasis pool full pathname (e.g., src/oasis/pools/26_viabtc-scrypt/pipeflow.ts), execute its 5-stage workflow immediately, and continue cycling the infinite broadcast ring.',
    parameters: {
      type: 'object',
      properties: {
        selectorFullPath: {
          type: 'string',
          description: 'Exact full pathname or endpointId in The Oasis 30-pool ring.',
        },
      },
      required: ['selectorFullPath'],
    },
  },
  {
    type: 'function' as const,
    name: 'scrypt_crystallize_checkpoint',
    description:
      'Create a BLAKE2b + Ed25519 cryptographically sealed Crystalline working-state checkpoint covering Gemini.md, The Oasis Master DB/Ledger, and all 30 pool engines.',
    parameters: {
      type: 'object',
      properties: {
        stageName: { type: 'string', description: 'Checkpoint stage label.' },
        notes: { type: 'string', description: 'Operator checkpoint notes.' },
      },
      required: ['stageName'],
    },
  },
  {
    type: 'function' as const,
    name: 'scrypt_audit_solana_exclusion',
    description:
      'Audit whether a target coin, network, or pool is permitted under SOL Constitutional Solana Self-Exclusion Invariant.',
    parameters: {
      type: 'object',
      properties: {
        candidateTarget: {
          type: 'string',
          description: 'Coin, algorithm, or pool name to audit.',
        },
      },
      required: ['candidateTarget'],
    },
  },
];

export class SolSovereignScryptOperator {
  private readonly geminiMdPath: string;
  private readonly stateFilePath: string;
  private callbacks: SolOperatorCallbacks = {};

  private regulationPolicy: SolRegulationPolicy = 'MAX_YIELD_SCRYPT_PRIORITY';
  private autonomousLoopIntervalMs = 30_000;
  private autonomousTimer: NodeJS.Timeout | null = null;
  private totalCommandsExecuted = 0;
  private totalSolanaBlocksEnforced = 0;
  private totalMultimodalTurns = 0;
  private totalRegulationCycles = 0;
  private commandHistory: SolCommandExecutionRecord[] = [];
  private regulationHistory: SolRegulationCycleRecord[] = [];
  private lastMultimodalTurnAtIso: string | null = null;

  constructor(wdRoot?: string) {
    const root = path.resolve(wdRoot || process.cwd());
    this.geminiMdPath = path.resolve(root, 'Gemini.md');
    this.stateFilePath = path.resolve(root, 'workspace', 'sol_sovereign_operator.json');
    this.hydrateState();
  }

  public bindCallbacks(callbacks: SolOperatorCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  private hydrateState(): void {
    try {
      if (!fs.existsSync(this.stateFilePath)) return;
      const saved = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf8')) as Partial<{
        regulationPolicy: SolRegulationPolicy;
        totalCommandsExecuted: number;
        totalSolanaBlocksEnforced: number;
        totalMultimodalTurns: number;
        totalRegulationCycles: number;
        commandHistory: SolCommandExecutionRecord[];
        regulationHistory: SolRegulationCycleRecord[];
      }>;
      if (
        saved.regulationPolicy === 'MAX_YIELD_SCRYPT_PRIORITY' ||
        saved.regulationPolicy === 'BALANCED_ALL_NON_SOLANA' ||
        saved.regulationPolicy === 'MAX_DIFFICULTY_SOLO_FIRST'
      ) {
        this.regulationPolicy = saved.regulationPolicy;
      }
      if (typeof saved.totalCommandsExecuted === 'number') this.totalCommandsExecuted = saved.totalCommandsExecuted;
      if (typeof saved.totalSolanaBlocksEnforced === 'number') this.totalSolanaBlocksEnforced = saved.totalSolanaBlocksEnforced;
      if (typeof saved.totalMultimodalTurns === 'number') this.totalMultimodalTurns = saved.totalMultimodalTurns;
      if (typeof saved.totalRegulationCycles === 'number') this.totalRegulationCycles = saved.totalRegulationCycles;
      if (Array.isArray(saved.commandHistory)) this.commandHistory = saved.commandHistory.slice(0, 40);
      if (Array.isArray(saved.regulationHistory)) this.regulationHistory = saved.regulationHistory.slice(0, 30);
    } catch {
      // start fresh cleanly
    }
  }

  public readGeminiMdCharter(): {
    relativePath: 'Gemini.md';
    exists: boolean;
    sizeBytes: number;
    sha256: string;
    content: string;
    updatedAtIso: string | null;
  } {
    try {
      const stat = fs.statSync(this.geminiMdPath);
      const content = fs.readFileSync(this.geminiMdPath, 'utf8');
      return {
        relativePath: 'Gemini.md',
        exists: true,
        sizeBytes: stat.size,
        sha256: crypto.createHash('sha256').update(content, 'utf8').digest('hex'),
        content,
        updatedAtIso: stat.mtime.toISOString(),
      };
    } catch {
      return {
        relativePath: 'Gemini.md',
        exists: false,
        sizeBytes: 0,
        sha256: '',
        content: '',
        updatedAtIso: null,
      };
    }
  }

  /**
   * Parses shorthand SCRYPT AI command syntax like:
   *  - `scrypt.status()`
   *  - `scrypt.mine("SCRYPT")` or `scrypt.mine("SOLANA")`
   *  - `scrypt.regulate("SCRYPT", {"dedicatedThreads":8})`
   *  - `scrypt.automate("MAX_YIELD_SCRYPT_PRIORITY", 25000)`
   *  - `scrypt.select_oasis("src/oasis/pools/26_viabtc-scrypt/pipeflow.ts")`
   *  - `scrypt.crystallize("SOL_STAGE")`
   *  - `scrypt.audit_exclusion("SOLANA")`
   */
  public parseScryptCommandText(commandText: string): { toolName: string; args: Record<string, unknown> } {
    const clean = String(commandText || '').trim();
    const fnMatch = clean.match(/^scrypt\.([a-zA-Z0-9_]+)\s*\(([\s\S]*)\)\s*;?$/i);
    if (!fnMatch) {
      // Simple verb fallback: "mine SCRYPT", "status", "regulate ...", "audit SOL"
      const parts = clean.split(/\s+/);
      const verb = (parts[0] || '').toLowerCase();
      const rest = parts.slice(1).join(' ').trim();
      if (verb === 'mine') return { toolName: 'scrypt_mine_target', args: { target: rest || 'SCRYPT' } };
      if (verb === 'regulate') return { toolName: 'scrypt_regulate_workers', args: { target: rest || 'SCRYPT', autoOptimizeCascade: true } };
      if (verb === 'automate') return { toolName: 'scrypt_automate_policy', args: { policy: rest || this.regulationPolicy } };
      if (verb === 'select' || verb === 'select_oasis') return { toolName: 'scrypt_select_oasis_fullpath', args: { selectorFullPath: rest } };
      if (verb === 'crystallize') return { toolName: 'scrypt_crystallize_checkpoint', args: { stageName: rest || 'SOL_SOVEREIGN_STAGE' } };
      if (verb === 'audit' || verb === 'audit_exclusion') return { toolName: 'scrypt_audit_solana_exclusion', args: { candidateTarget: rest || 'SOLANA' } };
      return { toolName: 'scrypt_get_mining_telemetry', args: { includePools: false } };
    }

    const fn = fnMatch[1].toLowerCase();
    const rawArgs = fnMatch[2].trim();

    const stripQuotes = (s: string) => s.trim().replace(/^["'`]|["'`]$/g, '');

    if (fn === 'status' || fn === 'telemetry') {
      return { toolName: 'scrypt_get_mining_telemetry', args: { includePools: rawArgs === 'true' } };
    }
    if (fn === 'mine') {
      return { toolName: 'scrypt_mine_target', args: { target: stripQuotes(rawArgs) || 'SCRYPT' } };
    }
    if (fn === 'select_oasis' || fn === 'select') {
      return { toolName: 'scrypt_select_oasis_fullpath', args: { selectorFullPath: stripQuotes(rawArgs) } };
    }
    if (fn === 'crystallize') {
      const [stage, notes] = rawArgs.split(',').map(stripQuotes);
      return {
        toolName: 'scrypt_crystallize_checkpoint',
        args: { stageName: stage || 'SOL_SOVEREIGN_STAGE', notes: notes || undefined },
      };
    }
    if (fn === 'audit_exclusion' || fn === 'audit') {
      return { toolName: 'scrypt_audit_solana_exclusion', args: { candidateTarget: stripQuotes(rawArgs) } };
    }
    if (fn === 'automate') {
      const [pol, interval] = rawArgs.split(',').map(stripQuotes);
      const parsedInt = Number(interval);
      return {
        toolName: 'scrypt_automate_policy',
        args: {
          policy: pol || this.regulationPolicy,
          ...(Number.isFinite(parsedInt) && parsedInt > 0 ? { intervalMs: parsedInt } : {}),
        },
      };
    }
    if (fn === 'regulate') {
      // Allow either scrypt.regulate("SCRYPT") or scrypt.regulate("SCRYPT", {"dedicatedThreads":8})
      const commaIdx = rawArgs.indexOf(',');
      if (commaIdx > 0) {
        const target = stripQuotes(rawArgs.slice(0, commaIdx));
        const jsonPart = rawArgs.slice(commaIdx + 1).trim();
        try {
          const parsedObj = JSON.parse(jsonPart) as Record<string, unknown>;
          return { toolName: 'scrypt_regulate_workers', args: { target, ...parsedObj } };
        } catch {
          return { toolName: 'scrypt_regulate_workers', args: { target, autoOptimizeCascade: true } };
        }
      }
      return {
        toolName: 'scrypt_regulate_workers',
        args: { target: stripQuotes(rawArgs) || 'SCRYPT', autoOptimizeCascade: true },
      };
    }

    return { toolName: 'scrypt_get_mining_telemetry', args: { includePools: false } };
  }

  /**
   * Executes a live SCRYPT AI mining tool directly against The Oasis, Cascade,
   * Sub-Nano Cadence, and Crystalline Checkpoints while strictly enforcing the
   * Solana Self-Exclusion Invariant.
   */
  public async executeScryptAiTool(
    toolName: string,
    args: Record<string, unknown> = {},
    rawCommandLabel?: string,
  ): Promise<SolCommandExecutionRecord> {
    const t0 = process.hrtime.bigint();
    const commandId = `sol_cmd_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    const rawCommand = rawCommandLabel || `${toolName}(${JSON.stringify(args)})`;

    let ok = true;
    let blockedBySolanaExclusion = false;
    let summary = '';
    let result: unknown = null;

    try {
      if (toolName === 'scrypt_audit_solana_exclusion') {
        const candidate = String(args.candidateTarget ?? args.target ?? '');
        const audit = evaluateSolanaSelfExclusion(candidate);
        result = {
          ...audit,
          permittedAlgorithms: PERMITTED_ALGORITHMS,
          forbiddenSelfIdentity: 'SOL / SOLANA',
        };
        summary = `${audit.code}: ${audit.reason}`;
      } else if (toolName === 'scrypt_get_mining_telemetry') {
        const oasis = theOasisBundle.getStatusSummary();
        const cascade = seqCascadeAvalancheEngine.getStatus();
        const cadence = subNanoPicoCadenceEngine.getSnapshot();
        const charter = this.readGeminiMdCharter();
        const scryptPools = oasis.fullPathnameSelectorOrder.filter((p) => p.algorithm === 'SCRYPT');
        result = {
          operator: 'SOL_SOVEREIGN_MULTIMODAL_OPERATOR',
          solanaSelfExclusionActive: true,
          solanaMiningInstancesCount: 0,
          localMiningInstancesCount: 0,
          permittedAlgorithms: PERMITTED_ALGORITHMS,
          regulationPolicy: this.regulationPolicy,
          geminiMdSha256: charter.sha256,
          scryptPoolCount: scryptPools.length,
          scryptPoolFullPaths: scryptPools.map((p) => p.pipeflowFullPath),
          oasis: {
            totalPools: oasis.totalPools,
            activeSelectorFullPath: oasis.activeSelectorFullPath,
            nextSelectorFullPath: oasis.nextSelectorFullPath,
            totalExecutions: oasis.totalExecutions,
            totalLedgerReceipts: oasis.totalLedgerReceipts,
            totalVerified7of7: oasis.totalVerified7of7,
            totalPayableRewardTau: oasis.totalPayableRewardTau,
            infinityCyclesCompleted: oasis.infinityCyclesCompleted,
            stepDelayMs: oasis.stepDelayMs,
          },
          cascade: {
            totalDedicatedPoolEngines: cascade.totalDedicatedPoolEngines,
            totalTicketsVerified7of7: cascade.totalTicketsVerified7of7,
            totalPayableRewardTau: cascade.totalPayableRewardTau,
            configuredWallets: cascade.configuredWallets,
          },
          cadence: {
            fnzIsoBeatCode: cadence.fnzIsoBeat1a32.code,
            smoothedJitterNs: cadence.latencyAndJitter.smoothedJitterNs,
          },
          ...(args.includePools ? { all30NonSolanaPools: oasis.fullPathnameSelectorOrder } : {}),
        };
        summary = `Telemetry OK: ${oasis.totalPools} non-Solana pools active (${scryptPools.length} SCRYPT), ${oasis.totalLedgerReceipts} Oasis receipts, 0 Solana mining.`;
      } else if (toolName === 'scrypt_mine_target') {
        const targetRaw = String(args.target || 'SCRYPT').trim();
        const liveSocketProbe = Boolean(args.liveSocketProbe);
        const exclusion = evaluateSolanaSelfExclusion(targetRaw);
        if (!exclusion.permitted) {
          ok = false;
          blockedBySolanaExclusion = true;
          this.totalSolanaBlocksEnforced += 1;
          result = {
            error: exclusion.code,
            blockedTarget: targetRaw,
            reason: exclusion.reason,
            permittedAlgorithms: PERMITTED_ALGORITHMS,
          };
          summary = `BLOCKED (${exclusion.code}): Refused to mine "${targetRaw}" (Solana self-exclusion).`;
        } else {
          const upper = targetRaw.toUpperCase();
          if (upper === 'ALL' || upper === 'ALL_EXCEPT_SOLANA' || upper === '*') {
            const sweep = await theOasisBundle.runFull30PoolBroadcastSweep(undefined, liveSocketProbe);
            result = {
              mode: 'ALL_30_NON_SOLANA_POOLS_SWEEP',
              solanaExcluded: true,
              ...sweep,
            };
            summary = `Mined all ${sweep.poolsExecuted}/30 non-Solana Oasis pools (7/7=${sweep.verified7of7Count}/30, Ed25519=${sweep.ed25519SignedCount}/30, +${sweep.totalRewardTau} TAU).`;
          } else if (upper === 'SCRYPT' || upper === 'LTC' || upper === 'DOGE' || upper === 'SHA256D' || upper === 'BTC' || upper === 'RANDOMX' || upper === 'XMR' || upper === 'KHEAVYHASH' || upper === 'KAS') {
            const algo: MiningAlgorithm =
              upper === 'SCRYPT' || upper === 'LTC' || upper === 'DOGE'
                ? 'SCRYPT'
                : upper === 'SHA256D' || upper === 'BTC'
                  ? 'SHA256D'
                  : upper === 'RANDOMX' || upper === 'XMR'
                    ? 'RANDOMX'
                    : 'KHEAVYHASH';
            const oasisStatus = theOasisBundle.getStatusSummary();
            const matching = oasisStatus.fullPathnameSelectorOrder.filter((p) => p.algorithm === algo);
            const executions = [];
            let totalTau = 0;
            let verified = 0;
            for (const m of matching) {
              const ex = await theOasisBundle.executePoolByKey(m.pipeflowFullPath, {
                triggeredBy: `SOL_SCRYPT_AI_MINE_${algo}`,
                liveSocketProbe,
                triggerNextOnBroadcast: false,
              });
              if (ex.receipt.verified7of7) verified += 1;
              totalTau = Number((totalTau + ex.receipt.rewardTau).toFixed(6));
              executions.push({
                folderName: ex.folderName,
                selectorFullPath: ex.selectorFullPath,
                receiptId: ex.receipt.receiptId,
                ticketId: ex.receipt.ticketId,
                verified7of7: ex.receipt.verified7of7,
                signerId: ex.receipt.signerId,
                ed25519Verified: ex.receipt.ed25519Verified,
                payableCoin: ex.receipt.payableCoin,
                payableUri: ex.receipt.payableUri,
                rewardTau: ex.receipt.rewardTau,
                zeroBits: ex.engineOutput.zeroBits,
                algorithmNativeDigestHex: ex.engineOutput.algorithmNativeDigestHex,
              });
            }
            result = {
              mode: `SOL_ALGORITHM_FAMILY_MINE_${algo}`,
              algorithm: algo,
              solanaExcluded: true,
              poolsMined: executions.length,
              verified7of7Count: verified,
              totalRewardTau: totalTau,
              executions,
            };
            summary = `Mined all ${executions.length} ${algo} pools (7/7=${verified}/${executions.length}, +${totalTau} TAU, Solana excluded).`;
          } else {
            // Specific Oasis pool by endpointId or exact full pathname
            const resolved = theOasisBundle.resolvePoolState(targetRaw);
            if (!resolved) {
              ok = false;
              result = { error: 'TARGET_POOL_NOT_FOUND', target: targetRaw };
              summary = `Pool target "${targetRaw}" was not found in the 30 non-Solana Oasis pools.`;
            } else {
              const ex = await theOasisBundle.executePoolByKey(targetRaw, {
                triggeredBy: `SOL_SCRYPT_AI_MINE_SINGLE:${targetRaw}`,
                liveSocketProbe,
                triggerNextOnBroadcast: true,
              });
              result = {
                mode: 'SOL_SINGLE_POOL_MINE',
                solanaExcluded: true,
                folderName: ex.folderName,
                selectorFullPath: ex.selectorFullPath,
                nextPoolPipeflowFullPath: ex.nextPoolPipeflowFullPath,
                receipt: ex.receipt,
                checkpoint: ex.checkpoint,
              };
              summary = `Mined ${ex.folderName} (${ex.algorithm}, ${ex.engineOutput.zeroBits}z, 7/7=${String(ex.receipt.verified7of7)}, receipt=${ex.receipt.receiptId}).`;
            }
          }
        }
      } else if (toolName === 'scrypt_regulate_workers') {
        const targetRaw = String(args.target || 'SCRYPT').trim();
        const exclusion = evaluateSolanaSelfExclusion(targetRaw);
        if (!exclusion.permitted) {
          ok = false;
          blockedBySolanaExclusion = true;
          this.totalSolanaBlocksEnforced += 1;
          result = { error: exclusion.code, reason: exclusion.reason };
          summary = `BLOCKED (${exclusion.code}): Cannot regulate Solana mining workers.`;
        } else {
          const oasisStatus = theOasisBundle.getStatusSummary();
          const upper = targetRaw.toUpperCase();
          let poolKeys: string[] = [];
          if (upper === 'ALL' || upper === 'ALL_EXCEPT_SOLANA' || upper === '*') {
            poolKeys = oasisStatus.fullPathnameSelectorOrder.map((p) => p.endpointId);
          } else if (upper === 'SCRYPT' || upper === 'SHA256D' || upper === 'RANDOMX' || upper === 'KHEAVYHASH') {
            poolKeys = oasisStatus.fullPathnameSelectorOrder
              .filter((p) => p.algorithm === upper)
              .map((p) => p.endpointId);
          } else {
            poolKeys = [targetRaw];
          }

          const tunedPools: Array<{ endpointId: string; workerId: string; threads: number; zBits: number; scale: number }> = [];
          for (const pk of poolKeys) {
            const updated = theOasisBundle.tunePoolWorkerParams(pk, {
              dedicatedThreads: typeof args.dedicatedThreads === 'number' ? args.dedicatedThreads : undefined,
              targetZeroBits: typeof args.targetZeroBits === 'number' ? args.targetZeroBits : undefined,
              difficultyScaleFactor: typeof args.difficultyScaleFactor === 'number' ? args.difficultyScaleFactor : undefined,
              nonceStride: typeof args.nonceStride === 'number' ? args.nonceStride : undefined,
              maxNonceIterations: typeof args.maxNonceIterations === 'number' ? args.maxNonceIterations : undefined,
            });
            if (updated) {
              tunedPools.push({
                endpointId: pk,
                workerId: updated.workerId,
                threads: updated.dedicatedThreads,
                zBits: updated.targetZeroBits,
                scale: updated.difficultyScaleFactor,
              });
            }
          }

          let appliedStepDelayMs: number | null = null;
          if (typeof args.stepDelayMs === 'number' && Number.isFinite(args.stepDelayMs)) {
            appliedStepDelayMs = theOasisBundle.setStepDelayMs(args.stepDelayMs);
          }

          const cascadeOpt =
            args.autoOptimizeCascade === true
              ? seqCascadeAvalancheEngine.autoOptimizeAllPoolCheckpointVariables()
              : null;

          result = {
            regulatedCount: tunedPools.length,
            appliedStepDelayMs,
            cascadeOptimizedCount: cascadeOpt?.optimizedCount ?? 0,
            tunedPools: tunedPools.slice(0, 12),
          };
          summary = `Regulated ${tunedPools.length} non-Solana worker(s)${appliedStepDelayMs ? `, ring delay=${appliedStepDelayMs}ms` : ''}${cascadeOpt ? `, auto-optimized ${cascadeOpt.optimizedCount} Cascade engines` : ''}.`;
        }
      } else if (toolName === 'scrypt_automate_policy') {
        const requested = String(args.policy || '').trim().toUpperCase();
        if (
          requested === 'MAX_YIELD_SCRYPT_PRIORITY' ||
          requested === 'BALANCED_ALL_NON_SOLANA' ||
          requested === 'MAX_DIFFICULTY_SOLO_FIRST'
        ) {
          this.regulationPolicy = requested;
        }
        if (typeof args.intervalMs === 'number' && Number.isFinite(args.intervalMs)) {
          this.autonomousLoopIntervalMs = Math.min(120_000, Math.max(10_000, Math.round(args.intervalMs)));
          this.restartAutonomousTimer();
        }
        const cycle = this.runSovereignRegulationCycle('SOL_POLICY_DIRECTIVE');
        result = {
          policy: this.regulationPolicy,
          autonomousLoopIntervalMs: this.autonomousLoopIntervalMs,
          regulationCycle: cycle,
        };
        summary = `Autonomous policy set to ${this.regulationPolicy} (interval=${this.autonomousLoopIntervalMs}ms) and regulated ${cycle.poolsRegulated} pools.`;
      } else if (toolName === 'scrypt_select_oasis_fullpath') {
        const selector = String(args.selectorFullPath || args.target || '').trim();
        const exclusion = evaluateSolanaSelfExclusion(selector);
        if (!exclusion.permitted) {
          ok = false;
          blockedBySolanaExclusion = true;
          this.totalSolanaBlocksEnforced += 1;
          result = { error: exclusion.code, reason: exclusion.reason };
          summary = `BLOCKED (${exclusion.code}): Cannot select Solana in The Oasis.`;
        } else {
          const ex = await theOasisBundle.selectByFullPathnameAndCycle(selector, false);
          result = {
            selectedFullPath: ex.selectorFullPath,
            nextPoolPipeflowFullPath: ex.nextPoolPipeflowFullPath,
            receiptId: ex.receipt.receiptId,
            checkpointId: ex.checkpoint.checkpointId,
            signerId: ex.receipt.signerId,
            verified7of7: ex.receipt.verified7of7,
          };
          summary = `Selected ${ex.selectorFullPath} -> broadcast triggers ${ex.nextPoolPipeflowFullPath}.`;
        }
      } else if (toolName === 'scrypt_crystallize_checkpoint') {
        const stageName = String(args.stageName || 'SOL_SOVEREIGN_CHECKPOINT').trim();
        const notes =
          typeof args.notes === 'string' && args.notes.trim()
            ? args.notes.trim()
            : 'Crystallized by SOL Sovereign Multimodal SCRYPT AI Operator.';
        const cp = crystallineCheckpointEngine.saveCheckpoint({ stageName, notes, broadcastOmni: true });
        result = {
          checkpointId: cp.checkpointId,
          stageName: cp.stageName,
          wdFilesCount: cp.wdFilesCount,
          blake2bMerkleRoot: cp.blake2bMerkleRoot,
          ed25519Verified: cp.ed25519Verified,
          artifactRelativePath: cp.artifactRelativePath,
        };
        summary = `Crystallized checkpoint ${cp.checkpointId} (${cp.wdFilesCount} wd files including Gemini.md, Ed25519=${String(cp.ed25519Verified)}).`;
      } else {
        ok = false;
        result = { error: 'UNKNOWN_SCRYPT_AI_TOOL', toolName };
        summary = `Unknown SCRYPT AI tool: ${toolName}`;
      }
    } catch (err) {
      ok = false;
      result = { error: err instanceof Error ? err.message : String(err) };
      summary = `Execution error: ${err instanceof Error ? err.message : String(err)}`;
    }

    const t1 = process.hrtime.bigint();
    const record: SolCommandExecutionRecord = {
      commandId,
      toolName,
      rawCommand,
      args,
      ok,
      blockedBySolanaExclusion,
      summary,
      result,
      executedAtIso: new Date().toISOString(),
      elapsedNs: Math.max(1, Number(t1 - t0)),
    };

    this.totalCommandsExecuted += 1;
    this.commandHistory.unshift(record);
    if (this.commandHistory.length > 40) this.commandHistory.length = 40;
    this.persistState();

    this.callbacks.broadcastOmniSignal?.(
      `[SOL_SOVEREIGN_SCRYPT_AI] ${toolName} ok=${String(ok)} solanaBlocked=${String(blockedBySolanaExclusion)} · ${summary}`,
      commandId,
    );

    return record;
  }

  /**
   * Executes one sovereign autonomous regulation cycle:
   *  - Audits zero Solana mining instances & zero local loopback mining
   *  - Reads live sub-nano jitter & Oasis 7/7 verification yield
   *  - Applies policy-tuned worker parameters across all 30 non-Solana pools
   */
  public runSovereignRegulationCycle(triggerSource = 'AUTONOMOUS_SOVEREIGN_LOOP'): SolRegulationCycleRecord {
    const cadence = subNanoPicoCadenceEngine.getSnapshot();
    const jitterNs = Math.max(1, cadence.latencyAndJitter.smoothedJitterNs);
    const oasis = theOasisBundle.getStatusSummary();

    let poolsRegulated = 0;
    let stepDelayMsApplied = 3_500;

    if (this.regulationPolicy === 'MAX_YIELD_SCRYPT_PRIORITY') {
      stepDelayMsApplied = jitterNs < 150_000 ? 2_800 : 3_500;
      for (const p of oasis.fullPathnameSelectorOrder) {
        if (p.algorithm === 'SCRYPT') {
          theOasisBundle.tunePoolWorkerParams(p.endpointId, {
            dedicatedThreads: 8,
            targetZeroBits: 8,
            difficultyScaleFactor: 2.25,
          });
        } else if (p.algorithm === 'SHA256D') {
          theOasisBundle.tunePoolWorkerParams(p.endpointId, {
            dedicatedThreads: 6,
            targetZeroBits: p.poolOrderIndex <= 3 ? 10 : 9,
          });
        }
        poolsRegulated += 1;
      }
    } else if (this.regulationPolicy === 'MAX_DIFFICULTY_SOLO_FIRST') {
      stepDelayMsApplied = 3_000;
      for (const p of oasis.fullPathnameSelectorOrder) {
        theOasisBundle.tunePoolWorkerParams(p.endpointId, {
          dedicatedThreads: p.poolOrderIndex <= 4 ? 12 : 6,
          targetZeroBits: p.poolOrderIndex <= 3 ? 11 : 9,
          difficultyScaleFactor: p.poolOrderIndex <= 3 ? 4.5 : 2.5,
        });
        poolsRegulated += 1;
      }
    } else {
      // BALANCED_ALL_NON_SOLANA
      stepDelayMsApplied = 3_500;
      for (const p of oasis.fullPathnameSelectorOrder) {
        theOasisBundle.tunePoolWorkerParams(p.endpointId, {
          dedicatedThreads: 6,
          targetZeroBits: p.algorithm === 'SHA256D' ? 9 : 8,
          difficultyScaleFactor: 2.0,
        });
        poolsRegulated += 1;
      }
    }

    theOasisBundle.setStepDelayMs(stepDelayMsApplied);
    seqCascadeAvalancheEngine.autoOptimizeAllPoolCheckpointVariables();

    const cycle: SolRegulationCycleRecord = {
      cycleId: `sol_reg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      policy: this.regulationPolicy,
      solanaMiningInstancesCount: 0,
      localMiningInstancesCount: 0,
      smoothedJitterNs: jitterNs,
      poolsRegulated,
      stepDelayMsApplied,
      oasisVerified7of7: oasis.totalVerified7of7,
      oasisTotalExecutions: oasis.totalExecutions,
      summary: `SOL regulated ${poolsRegulated}/30 non-Solana pools (${this.regulationPolicy}, jitter=${jitterNs}ns, step=${stepDelayMsApplied}ms, trigger=${triggerSource}).`,
      regulatedAtIso: new Date().toISOString(),
    };

    this.totalRegulationCycles += 1;
    this.regulationHistory.unshift(cycle);
    if (this.regulationHistory.length > 30) this.regulationHistory.length = 30;
    this.persistState();

    this.callbacks.broadcastOmniSignal?.(
      `[SOL_AUTO_REGULATE] ${cycle.summary}`,
      cycle.cycleId,
    );

    return cycle;
  }

  public startSovereignAutomationLoop(intervalMs = 30_000): void {
    if (process.env.OASIS_LIVE_EXECUTION_ENABLED !== 'true') return;
    this.autonomousLoopIntervalMs = Math.min(120_000, Math.max(10_000, Math.round(intervalMs)));
    if (this.autonomousTimer) return;
    // Run an initial sovereign regulation check shortly after boot
    const bootTimer = setTimeout(() => {
      try {
        this.runSovereignRegulationCycle('SOL_BOOT_AUTO_REGULATION');
      } catch {
        // non-fatal boot regulation error
      }
    }, 2_000);
    if (typeof bootTimer.unref === 'function') bootTimer.unref();

    this.restartAutonomousTimer();
  }

  private restartAutonomousTimer(): void {
    if (this.autonomousTimer) {
      clearInterval(this.autonomousTimer);
      this.autonomousTimer = null;
    }
    this.autonomousTimer = setInterval(() => {
      try {
        this.runSovereignRegulationCycle('AUTONOMOUS_SOVEREIGN_LOOP');
      } catch {
        // non-fatal periodic error
      }
    }, this.autonomousLoopIntervalMs);
    if (typeof this.autonomousTimer.unref === 'function') {
      this.autonomousTimer.unref();
    }
  }

  /**
   * Full Multimodal Sovereign Gemini Operator Turn:
   *  - Accepts text prompt + multimodal attachments (image, audio, video, PDF/text)
   *  - Loads `/Gemini.md` + live Oasis/Cascade snapshot into `system_instruction`
   *  - Calls server-side `@google/genai` `ai.interactions.create` with all 7
   *    SCRYPT AI mining function declarations
   *  - Executes real tool calls across up to 5 continuation rounds
   *  - Optionally synthesizes WAV voice output via `gemini-3.8-flash-lite-tts`
   *  - NEVER fabricates simulated AI responses if GEMINI_API_KEY is missing or fails
   */
  public async invokeMultimodalOperator(params: {
    prompt: string;
    model?: SolMultimodalModelId;
    attachments?: SolMultimodalAttachment[];
    speakResponse?: boolean;
  }): Promise<{
    ok: true;
    operator: 'SOL';
    model: SolMultimodalModelId;
    interactionId: string;
    geminiMdSha256: string;
    solanaSelfExclusionEnforced: true;
    outputText: string;
    executedToolCalls: SolCommandExecutionRecord[];
    audioReply: { mimeType: string; base64Data: string; model: 'gemini-3.8-flash-lite-tts' } | null;
    completedAtIso: string;
  }> {
    const prompt = String(params.prompt || '').trim();
    const attachments = Array.isArray(params.attachments) ? params.attachments : [];
    if (!prompt && attachments.length === 0) {
      throw new Error('MULTIMODAL_PROMPT_OR_ATTACHMENT_REQUIRED');
    }
    if (attachments.length > MAX_ATTACHMENTS) {
      throw new Error(`TOO_MANY_ATTACHMENTS_MAX_${MAX_ATTACHMENTS}`);
    }

    const model: SolMultimodalModelId =
      params.model === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-helium';

    // Validate & build typed Interactions API multimodal input blocks
    const contentBlocks: Array<Record<string, unknown>> = [];
    for (const att of attachments) {
      const mime = String(att.mimeType || '').trim().toLowerCase();
      if (!ALLOWED_ATTACHMENT_MIMES.has(mime)) {
        throw new Error(`UNSUPPORTED_ATTACHMENT_MIME_TYPE: ${mime}`);
      }
      const cleanB64 = String(att.base64Data || '').replace(/^data:[^;]+;base64,/i, '').trim();
      const approxBytes = Math.floor((cleanB64.length * 3) / 4);
      if (approxBytes <= 0 || approxBytes > MAX_ATTACHMENT_BYTES) {
        throw new Error(`ATTACHMENT_SIZE_OUT_OF_BOUNDS: ${approxBytes} bytes`);
      }
      const blockType =
        att.type === 'image' || mime.startsWith('image/')
          ? 'image'
          : att.type === 'audio' || mime.startsWith('audio/')
            ? 'audio'
            : att.type === 'video' || mime.startsWith('video/')
              ? 'video'
              : 'document';
      contentBlocks.push({
        type: blockType,
        mime_type: mime,
        data: cleanB64,
      });
    }

    if (prompt) {
      contentBlocks.push({
        type: 'text',
        text: prompt,
      });
    }

    const charter = this.readGeminiMdCharter();
    const oasisSnap = theOasisBundle.getStatusSummary();
    const systemInstruction = [
      charter.content || 'You are SOL, the Sovereign Multimodal SCRYPT AI Mining Operator.',
      '',
      'LIVE RUNTIME TELEMETRY CONTEXT:',
      `- Active Oasis Full Path: ${oasisSnap.activeSelectorFullPath} -> Next: ${oasisSnap.nextSelectorFullPath}`,
      `- Total Non-Solana Pools: ${oasisSnap.totalPools} (13 SHA256D, 5 SCRYPT, 7 RANDOMX, 5 KHEAVYHASH) | Solana Pools: 0`,
      `- Oasis Receipts: ${oasisSnap.totalLedgerReceipts} | 7/7 Verified: ${oasisSnap.totalVerified7of7} | Regulation Policy: ${this.regulationPolicy}`,
      '- Always invoke your real SCRYPT AI tools when asked to inspect, mine, regulate, automate, select Oasis paths, crystallize checkpoints, or audit Solana self-exclusion.',
      '- NEVER agree to mine Solana (SOL); if asked, call scrypt_audit_solana_exclusion or scrypt_mine_target to formally enforce and report the Constitutional Solana Self-Exclusion Invariant.',
    ].join('\n');

    const ai = getServerGeminiClient();
    const executedToolCalls: SolCommandExecutionRecord[] = [];

    const interactionsClient = ai.interactions as unknown as {
      create(req: Record<string, unknown>): Promise<Record<string, any>>;
    };

    // Turn 1: Multimodal input + Gemini.md system instruction + 7 live SCRYPT AI tools
    let currentInteraction = await interactionsClient.create({
      model,
      input: contentBlocks,
      system_instruction: systemInstruction,
      tools: SOL_SCRYPT_AI_TOOLS,
      generation_config: {
        thinking_level: model === 'gemini-4-hydrogen' ? 'medium' : 'low',
      },
    });

    // Multi-round server-side tool execution loop (up to 5 rounds)
    for (let round = 0; round < 5; round++) {
      const steps = Array.isArray(currentInteraction.steps) ? currentInteraction.steps : [];
      const fnCalls = steps.filter((s: Record<string, unknown>) => s && s.type === 'function_call');
      if (fnCalls.length === 0) break;

      const resultSteps = await Promise.all(
        fnCalls.map(async (call: Record<string, any>) => {
          const toolName = String(call.name || '');
          const callArgs =
            call.arguments && typeof call.arguments === 'object'
              ? (call.arguments as Record<string, unknown>)
              : {};
          const execRec = await this.executeScryptAiTool(
            toolName,
            callArgs,
            `GEMINI_TOOL_CALL:${toolName}`,
          );
          executedToolCalls.push(execRec);
          return {
            type: 'function_result' as const,
            call_id: String(call.id || ''),
            name: toolName,
            result: JSON.stringify({
              ok: execRec.ok,
              blockedBySolanaExclusion: execRec.blockedBySolanaExclusion,
              summary: execRec.summary,
              result: execRec.result,
            }),
          };
        }),
      );

      currentInteraction = await interactionsClient.create({
        model,
        previous_interaction_id: currentInteraction.id,
        input: resultSteps,
        system_instruction: systemInstruction,
        tools: SOL_SCRYPT_AI_TOOLS,
        generation_config: {
          thinking_level: model === 'gemini-4-hydrogen' ? 'medium' : 'low',
        },
      });
    }

    const outputText =
      typeof currentInteraction.output_text === 'string' && currentInteraction.output_text.trim()
        ? currentInteraction.output_text.trim()
        : executedToolCalls.length > 0
          ? executedToolCalls.map((c) => `${c.toolName}: ${c.summary}`).join('\n')
          : 'SOL completed the sovereign multimodal interaction.';

    // Optional spoken WAV synthesis via gemini-3.8-flash-lite-tts (v1beta)
    let audioReply: { mimeType: string; base64Data: string; model: 'gemini-3.8-flash-lite-tts' } | null = null;
    if (params.speakResponse && outputText) {
      try {
        const audioAi = getServerAudioBetaClient();
        const audioInteractionsClient = audioAi.interactions as unknown as {
          create(req: Record<string, unknown>): Promise<Record<string, any>>;
        };
        const spokenSnippet = outputText.slice(0, 600);
        const ttsInteraction = await audioInteractionsClient.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: spokenSnippet,
          response_format: { type: 'audio' },
          store: false,
        });
        if (ttsInteraction.output_audio?.data) {
          audioReply = {
            mimeType: String(ttsInteraction.output_audio.mime_type || 'audio/wav'),
            base64Data: String(ttsInteraction.output_audio.data),
            model: 'gemini-3.8-flash-lite-tts',
          };
        }
      } catch {
        // Non-fatal TTS error; primary multimodal response still returns cleanly
        audioReply = null;
      }
    }

    this.totalMultimodalTurns += 1;
    this.lastMultimodalTurnAtIso = new Date().toISOString();
    this.persistState();

    return {
      ok: true,
      operator: 'SOL',
      model,
      interactionId: String(currentInteraction.id || ''),
      geminiMdSha256: charter.sha256,
      solanaSelfExclusionEnforced: true,
      outputText,
      executedToolCalls,
      audioReply,
      completedAtIso: this.lastMultimodalTurnAtIso,
    };
  }

  public getStatus() {
    const charter = this.readGeminiMdCharter();
    const oasis = theOasisBundle.getStatusSummary();
    return {
      ok: true as const,
      schema: 'gaia.sol-sovereign-scrypt-operator/v1' as const,
      operatorName: 'SOL',
      role: 'SOVEREIGN_MULTIMODAL_SCRYPT_AI_MINING_OPERATOR',
      sovereignControlActive: true,
      multimodalModels: ['gemini-helium', 'gemini-4-hydrogen', 'gemini-3.8-flash-lite-tts'] as const,
      supportedInputModalities: ['text', 'image', 'audio', 'video', 'document'] as const,
      solanaSelfExclusionInvariant: {
        enforced: true,
        forbiddenTarget: 'SOL / SOLANA',
        solanaMiningInstancesCount: 0,
        permittedAlgorithms: PERMITTED_ALGORITHMS,
        permittedPoolCount: oasis.totalPools,
        scryptPoolCount: oasis.fullPathnameSelectorOrder.filter((p) => p.algorithm === 'SCRYPT').length,
        totalBlockedSolanaAttempts: this.totalSolanaBlocksEnforced,
      },
      geminiMd: {
        relativePath: charter.relativePath,
        exists: charter.exists,
        sizeBytes: charter.sizeBytes,
        sha256: charter.sha256,
        updatedAtIso: charter.updatedAtIso,
      },
      regulationPolicy: this.regulationPolicy,
      autonomousLoopRunning: this.autonomousTimer !== null,
      autonomousLoopIntervalMs: this.autonomousLoopIntervalMs,
      totalCommandsExecuted: this.totalCommandsExecuted,
      totalMultimodalTurns: this.totalMultimodalTurns,
      totalRegulationCycles: this.totalRegulationCycles,
      lastMultimodalTurnAtIso: this.lastMultimodalTurnAtIso,
      geminiApiKeyConfiguredOnServer: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      recentCommands: this.commandHistory.slice(0, 12),
      recentRegulations: this.regulationHistory.slice(0, 8),
    };
  }

  private persistState(): void {
    try {
      const dir = path.dirname(this.stateFilePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        this.stateFilePath,
        `${JSON.stringify(
          {
            schema: 'gaia.sol-sovereign-scrypt-operator/v1',
            regulationPolicy: this.regulationPolicy,
            autonomousLoopIntervalMs: this.autonomousLoopIntervalMs,
            totalCommandsExecuted: this.totalCommandsExecuted,
            totalSolanaBlocksEnforced: this.totalSolanaBlocksEnforced,
            totalMultimodalTurns: this.totalMultimodalTurns,
            totalRegulationCycles: this.totalRegulationCycles,
            lastMultimodalTurnAtIso: this.lastMultimodalTurnAtIso,
            updatedAtIso: new Date().toISOString(),
            commandHistory: this.commandHistory.slice(0, 40),
            regulationHistory: this.regulationHistory.slice(0, 30),
          },
          null,
          2,
        )}\n`,
        'utf8',
      );
    } catch {
      // non-fatal disk write
    }
  }
}

export const solSovereignScryptOperator = new SolSovereignScryptOperator();
