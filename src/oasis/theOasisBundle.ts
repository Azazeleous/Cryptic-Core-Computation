/**
 * ============================================================================
 * THE OASIS — MASTER 30-POOL DATABASE · FULL-PATHNAME SELECTOR ·
 * DEDICATED SIGNERS · MASTER LEDGER · OPERATOR-GATED BROADCAST RING
 * ============================================================================
 * Bundles all 30 dedicated source-linked pool workflow folders
 * (`src/oasis/pools/01_ckpool-solo-global` .. `src/oasis/pools/30_nicehash-scrypt`)
 * into a deterministic Master Oasis Database & operator-gated ring:
 *   - Never auto-starts on server load; live execution requires explicit enablement
 *   - Executes each pool's full 5-stage chained folder workflow:
 *       engine.ts -> connection.ts -> worker.ts -> workflow.ts -> pipeflow.ts
 *   - Signs packaged payout envelopes with dedicated per-rail Ed25519 signers
 *   - Records every receipt directly into BOTH the per-pool ledger and Master Ledger
 *   - Saves a per-instance checkpoint + appends structured log lines on disk
 *   - Broadcasts each confirmed instance on OMNI SIGNAL BUS, which triggers the
 *     exact `nextPoolPipeflowFullPath` sequentially (01 -> 02 -> ... -> 30 -> 01 -> ∞)
 */

import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import {
  PolyglotRailHeaderCodec,
  parseLiveStratumUrl,
} from '../runtime/sha256dRailRegistry.ts';
import { ALL_30_OASIS_POOL_MODULES } from './pools/index.ts';
import {
  buildDefaultWorkerParams,
  resolveOasisWalletAndRail,
} from './core/oasisPipelineTemplate.ts';
import type {
  OasisMasterDatabaseSnapshot,
  OasisMasterPoolRecord,
  OasisPipeflowExecutionResult,
  OasisPoolModuleDefinition,
  OasisRuntimeCallbacks,
  OasisSignerDeliveryReceipt,
  OasisSignerId,
  OasisWorkerFineTunedParams,
} from './core/oasisTypes.ts';

interface OasisPoolRuntimeState {
  module: OasisPoolModuleDefinition;
  workerParams: OasisWorkerFineTunedParams;
  executionsCount: number;
  receiptsRecordedCount: number;
  checkpointsSavedCount: number;
  verified7of7Count: number;
  totalHashesComputed: number;
  totalRewardTau: number;
  lastExecutionId: string | null;
  lastReceiptId: string | null;
  lastCheckpointId: string | null;
  lastCheckpointSealSha256: string;
  lastTicketId: string | null;
  lastBlockHash: string | null;
  lastExecutedAtIso: string | null;
}

const SIGNER_IDS: readonly OasisSignerId[] = [
  'BTC_MAINNET_SIGNER',
  'LTC_DOGE_SCRYPT_SIGNER',
  'XMR_RANDOMX_SIGNER',
  'KAS_KHEAVYHASH_SIGNER',
  'MULTI_RAIL_SETTLEMENT_SIGNER',
];

const GENESIS_PARENT_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

function redactOasisPublicData<T>(value: T): T {
  const sensitive = /^(workerPassword|workerLogin|password|payoutAddress|payableWallet|payableUri|walletAddress|remoteAddress|privateKey|seedPhrase|mnemonic|apiKey|accessToken|refreshToken|authorization|credential|secret)$/i;
  const visit = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(visit);
    if (!input || typeof input !== 'object') return input;
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(input as Record<string, unknown>)) {
      output[key] = sensitive.test(key) ? '[REDACTED]' : visit(item);
    }
    return output;
  };
  return visit(value) as T;
}

export class TheOasisMasterBundle {
  private readonly oasisRootDir: string;
  private readonly masterDbFile: string;
  private readonly masterLedgerFile: string;
  private readonly ringBus = new EventEmitter();
  private readonly signers = new Map<
    OasisSignerId,
    { publicKey: crypto.KeyObject; privateKey: crypto.KeyObject; publicDerHex: string }
  >();

  private readonly orderedStates: OasisPoolRuntimeState[] = [];
  private readonly lookupMap = new Map<string, OasisPoolRuntimeState>();
  private callbacks: OasisRuntimeCallbacks | null = null;

  private recentReceipts: OasisSignerDeliveryReceipt[] = [];
  private globalLedgerSequence = 0;
  private totalExecutions = 0;
  private totalPoolCheckpoints = 0;
  private totalVerified7of7 = 0;
  private totalPayableRewardTau = 0;
  private infinityCyclesCompleted = 0;
  private activeCursorIndex = 0;
  private loopedTillInfinity = false;
  private broadcastTriggeredChainActive = false;
  private stepDelayMs = 3_500;
  private nextStepTimer: NodeJS.Timeout | null = null;
  private stepInFlight = false;
  private persistCounter = 0;

  constructor(workspaceDir?: string) {
    const wsBase = path.resolve(workspaceDir || path.join(process.cwd(), 'workspace'));
    this.oasisRootDir = path.resolve(wsBase, 'the_oasis');
    this.masterDbFile = path.resolve(this.oasisRootDir, 'master_oasis_database.json');
    this.masterLedgerFile = path.resolve(this.oasisRootDir, 'master_ledger.json');

    this.initializeSigners();
    this.initializePoolStates();
    this.wireBroadcastTriggerListener();
    this.hydratePreviousTotals();
    this.persistMasterDatabase(true);
  }

  private initializeSigners(): void {
    for (const signerId of SIGNER_IDS) {
      const pair = crypto.generateKeyPairSync('ed25519');
      const publicDerHex = (pair.publicKey.export({ type: 'spki', format: 'der' }) as Buffer).toString('hex');
      this.signers.set(signerId, {
        publicKey: pair.publicKey,
        privateKey: pair.privateKey,
        publicDerHex,
      });
    }
  }

  private signPackageWithSigner(signerId: OasisSignerId, packageSha256: string): {
    signatureHex: string;
    publicKeySpkiDerHex: string;
    verified: boolean;
  } {
    const authority = this.signers.get(signerId) || this.signers.get('MULTI_RAIL_SETTLEMENT_SIGNER')!;
    const msgBuf = Buffer.from(packageSha256, 'utf8');
    const sigBuf = crypto.sign(null, msgBuf, authority.privateKey);
    const verified = crypto.verify(null, msgBuf, authority.publicKey, sigBuf);
    return {
      signatureHex: sigBuf.toString('hex'),
      publicKeySpkiDerHex: authority.publicDerHex,
      verified,
    };
  }

  private initializePoolStates(): void {
    for (const mod of ALL_30_OASIS_POOL_MODULES) {
      const state: OasisPoolRuntimeState = {
        module: mod,
        workerParams: { ...mod.defaultWorkerParams },
        executionsCount: 0,
        receiptsRecordedCount: 0,
        checkpointsSavedCount: 0,
        verified7of7Count: 0,
        totalHashesComputed: 0,
        totalRewardTau: 0,
        lastExecutionId: null,
        lastReceiptId: null,
        lastCheckpointId: null,
        lastCheckpointSealSha256: GENESIS_PARENT_HASH,
        lastTicketId: null,
        lastBlockHash: null,
        lastExecutedAtIso: null,
      };
      this.orderedStates.push(state);

      // Register strict allowlisted lookup keys (no raw filesystem interpolation ever)
      const keys = [
        mod.endpoint.id,
        mod.paths.folderName,
        mod.paths.sourceFolderFullPath,
        mod.paths.engineFullPath,
        mod.paths.connectionFullPath,
        mod.paths.workerFullPath,
        mod.paths.workflowFullPath,
        mod.paths.pipeflowFullPath,
        mod.paths.indexFullPath,
        String(mod.paths.poolOrderIndex),
      ];
      for (const k of keys) {
        this.lookupMap.set(k, state);
        this.lookupMap.set(k.toLowerCase(), state);
      }

      // Ensure each pool's workspace folder exists on disk immediately
      try {
        const poolWsDir = path.resolve(process.cwd(), mod.paths.workspaceFolderFullPath);
        if (poolWsDir.startsWith(this.oasisRootDir + path.sep) && !fs.existsSync(poolWsDir)) {
          fs.mkdirSync(poolWsDir, { recursive: true });
        }
      } catch {
        // non-fatal directory init
      }
    }
  }

  private hydratePreviousTotals(): void {
    try {
      if (!fs.existsSync(this.masterDbFile)) return;
      const saved = JSON.parse(fs.readFileSync(this.masterDbFile, 'utf8')) as Partial<OasisMasterDatabaseSnapshot>;
      if (typeof saved.totalExecutions === 'number' && Number.isFinite(saved.totalExecutions)) {
        this.totalExecutions = saved.totalExecutions;
      }
      if (typeof saved.totalLedgerReceipts === 'number' && Number.isFinite(saved.totalLedgerReceipts)) {
        this.globalLedgerSequence = saved.totalLedgerReceipts;
      }
      if (typeof saved.totalPoolCheckpoints === 'number' && Number.isFinite(saved.totalPoolCheckpoints)) {
        this.totalPoolCheckpoints = saved.totalPoolCheckpoints;
      }
      if (typeof saved.totalVerified7of7 === 'number' && Number.isFinite(saved.totalVerified7of7)) {
        this.totalVerified7of7 = saved.totalVerified7of7;
      }
      if (typeof saved.totalPayableRewardTau === 'number' && Number.isFinite(saved.totalPayableRewardTau)) {
        this.totalPayableRewardTau = saved.totalPayableRewardTau;
      }
      if (typeof saved.infinityCyclesCompleted === 'number' && Number.isFinite(saved.infinityCyclesCompleted)) {
        this.infinityCyclesCompleted = saved.infinityCyclesCompleted;
      }
      if (typeof saved.activeCursorIndex === 'number' && saved.activeCursorIndex >= 0 && saved.activeCursorIndex < this.orderedStates.length) {
        this.activeCursorIndex = saved.activeCursorIndex;
      }
      if (Array.isArray(saved.recentReceipts)) {
        this.recentReceipts = saved.recentReceipts.slice(-60);
      }
      if (fs.existsSync(this.masterLedgerFile)) {
        const ledger = JSON.parse(fs.readFileSync(this.masterLedgerFile, 'utf8')) as { receipts?: OasisSignerDeliveryReceipt[] };
        if (Array.isArray(ledger.receipts)) this.recentReceipts = ledger.receipts;
      }
      if (Array.isArray(saved.pools)) {
        for (const p of saved.pools) {
          const st = this.lookupMap.get(p.endpointId);
          if (!st) continue;
          if (typeof p.executionsCount === 'number') st.executionsCount = p.executionsCount;
          if (typeof p.receiptsRecordedCount === 'number') st.receiptsRecordedCount = p.receiptsRecordedCount;
          if (typeof p.checkpointsSavedCount === 'number') st.checkpointsSavedCount = p.checkpointsSavedCount;
          if (typeof p.verified7of7Count === 'number') st.verified7of7Count = p.verified7of7Count;
          if (typeof p.totalHashesComputed === 'number') st.totalHashesComputed = p.totalHashesComputed;
          if (typeof p.totalRewardTau === 'number') st.totalRewardTau = p.totalRewardTau;
          st.lastExecutionId = p.lastExecutionId ?? null;
          st.lastReceiptId = p.lastReceiptId ?? null;
          st.lastCheckpointId = p.lastCheckpointId ?? null;
          st.lastTicketId = p.lastTicketId ?? null;
          st.lastBlockHash = p.lastBlockHash ?? null;
          st.lastExecutedAtIso = p.lastExecutedAtIso ?? null;
          if (p.workerParams) {
            st.workerParams = { ...st.workerParams, ...p.workerParams };
          }
        }
      }
    } catch {
      // start cleanly if file is absent or unreadable
    }
  }

  /**
   * Core Broadcast-Triggered Sequential Chain Listener:
   * Whenever pool #N broadcasts its confirmed receipt, this listener automatically
   * advances the cursor to pool #(N+1)%30 and triggers the next pool's full
   * pathname pipeflow — looped continuously until infinity!
   */
  private wireBroadcastTriggerListener(): void {
    this.ringBus.on(
      'oasis:pool_broadcasted',
      (evt: { completedOrderIndex: number; nextEndpointId: string; nextPipeflowFullPath: string; broadcastSignalId: string }) => {
        if (!this.loopedTillInfinity || !this.broadcastTriggeredChainActive) return;

        // Advance cursor strictly to the broadcasted next pool
        const nextIdx = this.orderedStates.findIndex((s) => s.module.endpoint.id === evt.nextEndpointId);
        if (nextIdx >= 0) {
          if (evt.completedOrderIndex === this.orderedStates.length && nextIdx === 0) {
            this.infinityCyclesCompleted += 1;
          }
          this.activeCursorIndex = nextIdx;
        }

        if (this.nextStepTimer) {
          clearTimeout(this.nextStepTimer);
          this.nextStepTimer = null;
        }

        this.nextStepTimer = setTimeout(() => {
          this.nextStepTimer = null;
          if (!this.loopedTillInfinity || !this.broadcastTriggeredChainActive) return;
          void this.executePoolByKey(evt.nextPipeflowFullPath, {
            triggeredBy: `BROADCAST_CHAIN_FROM_${evt.broadcastSignalId}`,
            triggerNextOnBroadcast: true,
            liveSocketProbe: false,
          }).catch(() => {});
        }, this.stepDelayMs);

        if (typeof this.nextStepTimer.unref === 'function') {
          this.nextStepTimer.unref();
        }
      },
    );
  }

  public bindCallbacks(callbacks: OasisRuntimeCallbacks): void {
    this.callbacks = callbacks;
    const wallets = callbacks.getWallets();
    for (const st of this.orderedStates) {
      const refreshed = buildDefaultWorkerParams(st.module.endpoint, st.module.paths.poolOrderIndex, wallets);
      st.workerParams.workerLogin = refreshed.workerLogin;
      st.workerParams.workerPassword = refreshed.workerPassword;
    }
  }

  public resolvePoolState(poolKey: string): OasisPoolRuntimeState | null {
    const clean = String(poolKey || '').trim();
    if (!clean) return null;
    return this.lookupMap.get(clean) || this.lookupMap.get(clean.toLowerCase()) || null;
  }

  public tunePoolWorkerParams(
    poolKey: string,
    updates: Partial<OasisWorkerFineTunedParams>,
  ): OasisWorkerFineTunedParams | null {
    const st = this.resolvePoolState(poolKey);
    if (!st) return null;

    if (typeof updates.targetZeroBits === 'number' && Number.isFinite(updates.targetZeroBits)) {
      st.workerParams.targetZeroBits = Math.min(14, Math.max(6, Math.round(updates.targetZeroBits)));
    }
    if (typeof updates.nonceStride === 'number' && Number.isFinite(updates.nonceStride)) {
      st.workerParams.nonceStride = Math.min(64, Math.max(1, Math.round(updates.nonceStride)));
    }
    if (typeof updates.maxNonceIterations === 'number' && Number.isFinite(updates.maxNonceIterations)) {
      st.workerParams.maxNonceIterations = Math.min(250_000, Math.max(4_000, Math.round(updates.maxNonceIterations)));
    }
    if (typeof updates.dedicatedThreads === 'number' && Number.isFinite(updates.dedicatedThreads)) {
      st.workerParams.dedicatedThreads = Math.min(32, Math.max(1, Math.round(updates.dedicatedThreads)));
    }
    if (typeof updates.difficultyScaleFactor === 'number' && Number.isFinite(updates.difficultyScaleFactor)) {
      st.workerParams.difficultyScaleFactor = Number(
        Math.min(8.0, Math.max(0.5, updates.difficultyScaleFactor)).toFixed(3),
      );
    }
    if (typeof updates.batchWindowMs === 'number' && Number.isFinite(updates.batchWindowMs)) {
      st.workerParams.batchWindowMs = Math.min(30_000, Math.max(250, Math.round(updates.batchWindowMs)));
    }
    if (typeof updates.timeChainSlicePs === 'number' && Number.isFinite(updates.timeChainSlicePs)) {
      st.workerParams.timeChainSlicePs = Math.min(50_000_000, Math.max(500, Math.round(updates.timeChainSlicePs)));
    }
    if (typeof updates.broadcastTriggersNext === 'boolean') {
      st.workerParams.broadcastTriggersNext = updates.broadcastTriggersNext;
    }

    this.persistMasterDatabase(true);
    return { ...st.workerParams };
  }

  /**
   * Executes one pool's complete folder workflow (`engine -> connection -> worker -> workflow -> pipeflow`),
   * records its signed receipt in the Master Ledger & per-pool ledger, writes its checkpoint & log,
   * broadcasts over OMNI SIGNAL BUS, and optionally triggers the next pool in the ring upon broadcast.
   */
  public async executePoolByKey(
    poolKey: string,
    options?: {
      triggeredBy?: string;
      liveSocketProbe?: boolean;
      triggerNextOnBroadcast?: boolean;
    },
  ): Promise<OasisPipeflowExecutionResult> {
    const st = this.resolvePoolState(poolKey);
    if (!st) {
      throw new Error(`OASIS_POOL_NOT_FOUND: ${poolKey}`);
    }

    if (this.stepInFlight && options?.triggeredBy?.startsWith('BROADCAST_CHAIN_FROM_')) {
      // Avoid overlapping autonomous loop ticks
      await new Promise((r) => setTimeout(r, 80));
    }

    this.stepInFlight = true;
    try {
      const nextGlobalSeq = this.globalLedgerSequence + 1;
      const nextPoolLedgerSeq = st.receiptsRecordedCount + 1;
      const nextPoolCpSeq = st.checkpointsSavedCount + 1;

      const idx = this.orderedStates.indexOf(st);
      if (idx >= 0) this.activeCursorIndex = idx;

      const triggerNext = options?.triggerNextOnBroadcast ?? st.workerParams.broadcastTriggersNext;

      const result = await st.module.pipeflow.executePipeflow({
        cycleNumber: this.infinityCyclesCompleted + 1,
        triggeredBy: options?.triggeredBy || 'DIRECT_OASIS_SELECTOR',
        liveSocketProbe: Boolean(options?.liveSocketProbe),
        workerParams: { ...st.workerParams },
        globalLedgerSequence: nextGlobalSeq,
        poolLedgerSequence: nextPoolLedgerSeq,
        poolCheckpointSequence: nextPoolCpSeq,
        parentCheckpointSha256: st.lastCheckpointSealSha256,
        signPackage: (signerId, sha) => this.signPackageWithSigner(signerId, sha),
        callbacks: this.callbacks,
        onBroadcastCompleted: (execRes) => {
          // Commit counters and Master Ledger BEFORE emitting the next-pool broadcast trigger
          this.globalLedgerSequence = nextGlobalSeq;
          this.totalExecutions += 1;
          this.totalPoolCheckpoints += 1;
          if (execRes.receipt.verified7of7) {
            this.totalVerified7of7 += 1;
            st.verified7of7Count += 1;
          }
          this.totalPayableRewardTau = Number((this.totalPayableRewardTau + execRes.receipt.rewardTau).toFixed(6));

          st.executionsCount += 1;
          st.receiptsRecordedCount = nextPoolLedgerSeq;
          st.checkpointsSavedCount = nextPoolCpSeq;
          st.totalHashesComputed += execRes.engineOutput.hashesComputed;
          st.totalRewardTau = Number((st.totalRewardTau + execRes.receipt.rewardTau).toFixed(6));
          st.lastExecutionId = execRes.executionId;
          st.lastReceiptId = execRes.receipt.receiptId;
          st.lastCheckpointId = execRes.checkpoint.checkpointId;
          st.lastCheckpointSealSha256 = execRes.checkpoint.checkpointSealSha256;
          st.lastTicketId = execRes.receipt.ticketId;
          st.lastBlockHash = execRes.receipt.blockHash;
          st.lastExecutedAtIso = execRes.completedAtIso;

          this.recentReceipts.push(redactOasisPublicData(execRes.receipt));

          this.persistMasterLedger(execRes.receipt);
          this.persistMasterDatabase(false);

          if (triggerNext) {
            this.ringBus.emit('oasis:pool_broadcasted', {
              completedOrderIndex: execRes.poolOrderIndex,
              nextEndpointId: execRes.nextPoolEndpointId,
              nextPipeflowFullPath: execRes.nextPoolPipeflowFullPath,
              broadcastSignalId: execRes.broadcastSignalId,
            });
          }
        },
      });

      return result;
    } finally {
      this.stepInFlight = false;
    }
  }

  /**
   * Selects ANY pool by its exact full pathname (e.g. `src/oasis/pools/01_ckpool-solo-global/pipeflow.ts`),
   * executes it immediately, and continues triggering the next pool sequentially upon broadcast until ∞.
   */
  public async selectByFullPathnameAndCycle(
    selectorFullPathOrId: string,
    liveSocketProbe = false,
  ): Promise<OasisPipeflowExecutionResult> {
    this.loopedTillInfinity = true;
    this.broadcastTriggeredChainActive = true;
    if (this.nextStepTimer) {
      clearTimeout(this.nextStepTimer);
      this.nextStepTimer = null;
    }
    return this.executePoolByKey(selectorFullPathOrId, {
      triggeredBy: `FULL_PATHNAME_SELECTOR:${selectorFullPathOrId}`,
      liveSocketProbe,
      triggerNextOnBroadcast: true,
    });
  }

  /**
   * Executes one complete 30-pool ring sweep sequentially where each pool's
   * confirmed broadcast chains directly into the next pool's full pathname (01 -> 30 -> 01).
   */
  public async runFull30PoolBroadcastSweep(
    startKey?: string,
    liveSocketProbe = false,
  ): Promise<{
    ok: true;
    sweepId: string;
    poolsExecuted: number;
    verified7of7Count: number;
    ed25519SignedCount: number;
    totalRewardTau: number;
    infinityCyclesCompleted: number;
    firstSelectorFullPath: string;
    lastSelectorFullPath: string;
    nextSelectorFullPath: string;
    results: Array<{
      poolOrderIndex: number;
      folderName: string;
      endpointId: string;
      selectorFullPath: string;
      nextPoolPipeflowFullPath: string;
      receiptId: string;
      checkpointId: string;
      ticketId: string;
      verified7of7: boolean;
      signerId: OasisSignerId;
      ed25519Verified: boolean;
      payableCoin: string;
      payableUri: string;
      rewardTau: number;
      zeroBits: number;
      arxRoundtripVerified: boolean;
    }>;
  }> {
    const startState = startKey ? this.resolvePoolState(startKey) : this.orderedStates[0];
    const startIdx = startState ? this.orderedStates.indexOf(startState) : 0;
    const total = this.orderedStates.length;
    const results: Array<{
      poolOrderIndex: number;
      folderName: string;
      endpointId: string;
      selectorFullPath: string;
      nextPoolPipeflowFullPath: string;
      receiptId: string;
      checkpointId: string;
      ticketId: string;
      verified7of7: boolean;
      signerId: OasisSignerId;
      ed25519Verified: boolean;
      payableCoin: string;
      payableUri: string;
      rewardTau: number;
      zeroBits: number;
      arxRoundtripVerified: boolean;
    }> = [];

    let verified7of7Count = 0;
    let ed25519SignedCount = 0;
    let totalRewardTau = 0;
    let lastRes: OasisPipeflowExecutionResult | null = null;

    // Temporarily pause timer during synchronous full-ring sweep, then resume infinite chain
    if (this.nextStepTimer) {
      clearTimeout(this.nextStepTimer);
      this.nextStepTimer = null;
    }

    for (let offset = 0; offset < total; offset++) {
      const idx = (startIdx + offset) % total;
      const st = this.orderedStates[idx];
      const isLast = offset === total - 1;
      const res = await this.executePoolByKey(st.module.paths.pipeflowFullPath, {
        triggeredBy:
          offset === 0
            ? 'OASIS_FULL_30_SWEEP_START'
            : `PRIOR_BROADCAST_${lastRes?.broadcastSignalId || 'SEQ'}`,
        liveSocketProbe,
        // Trigger the infinite loop continuation right after the final pool broadcasts
        triggerNextOnBroadcast: isLast && this.loopedTillInfinity,
      });
      lastRes = res;
      if (res.receipt.verified7of7) verified7of7Count += 1;
      if (res.receipt.ed25519Verified) ed25519SignedCount += 1;
      totalRewardTau = Number((totalRewardTau + res.receipt.rewardTau).toFixed(6));

      results.push({
        poolOrderIndex: res.poolOrderIndex,
        folderName: res.folderName,
        endpointId: res.endpointId,
        selectorFullPath: res.selectorFullPath,
        nextPoolPipeflowFullPath: res.nextPoolPipeflowFullPath,
        receiptId: res.receipt.receiptId,
        checkpointId: res.checkpoint.checkpointId,
        ticketId: res.receipt.ticketId,
        verified7of7: res.receipt.verified7of7,
        signerId: res.receipt.signerId,
        ed25519Verified: res.receipt.ed25519Verified,
        payableCoin: res.receipt.payableCoin,
        payableUri: res.receipt.payableUri,
        rewardTau: res.receipt.rewardTau,
        zeroBits: res.receipt.zeroBits,
        arxRoundtripVerified: res.receipt.arxRoundtripVerified,
      });
    }

    this.infinityCyclesCompleted += 1;
    this.persistMasterDatabase(true);

    return {
      ok: true,
      sweepId: `oasis_sweep_${Date.now().toString(36)}`,
      poolsExecuted: results.length,
      verified7of7Count,
      ed25519SignedCount,
      totalRewardTau,
      infinityCyclesCompleted: this.infinityCyclesCompleted,
      firstSelectorFullPath: results[0]?.selectorFullPath || this.orderedStates[0].module.paths.pipeflowFullPath,
      lastSelectorFullPath:
        results[results.length - 1]?.selectorFullPath ||
        this.orderedStates[this.orderedStates.length - 1].module.paths.pipeflowFullPath,
      nextSelectorFullPath:
        lastRes?.nextPoolPipeflowFullPath || this.orderedStates[0].module.paths.pipeflowFullPath,
      results,
    };
  }

  /**
   * Starts the ring only when the operator explicitly enables live execution.
   * Server boot never starts provider work automatically.
   */
  public startInfiniteBroadcastLoop(stepDelayMs = 3_500): void {
    if (process.env.OASIS_LIVE_EXECUTION_ENABLED !== 'true') {
      this.loopedTillInfinity = false;
      this.broadcastTriggeredChainActive = false;
      return;
    }
    this.stepDelayMs = Math.min(30_000, Math.max(500, Math.round(stepDelayMs)));
    if (this.loopedTillInfinity && this.broadcastTriggeredChainActive) return;
    this.loopedTillInfinity = true;
    this.broadcastTriggeredChainActive = true;

    const initial = this.orderedStates[this.activeCursorIndex % this.orderedStates.length];
    if (initial) {
      void this.executePoolByKey(initial.module.paths.pipeflowFullPath, {
        triggeredBy: 'OASIS_AUTO_START_ON_LOAD_INFINITY',
        liveSocketProbe: false,
        triggerNextOnBroadcast: true,
      }).catch(() => {});
    }
  }

  public setStepDelayMs(ms: number): number {
    this.stepDelayMs = Math.min(30_000, Math.max(500, Math.round(ms)));
    this.persistMasterDatabase(true);
    return this.stepDelayMs;
  }

  public getPoolDetail(poolKey: string) {
    const st = this.resolvePoolState(poolKey);
    if (!st) return null;
    const wallets = this.callbacks?.getWallets() ?? {};
    const manifest = PolyglotRailHeaderCodec.ensureGuaranteedRailSlices();
    const resolved = resolveOasisWalletAndRail(st.module.endpoint, wallets, manifest);
    const parsed = parseLiveStratumUrl(st.module.endpoint.primary);

    let recentPoolReceipts: OasisSignerDeliveryReceipt[] = [];
    let recentPoolCheckpoints: unknown[] = [];
    let recentLogLines: string[] = [];

    try {
      const ledgerAbs = path.resolve(process.cwd(), st.module.paths.ledgerFilePath);
      if (ledgerAbs.startsWith(this.oasisRootDir + path.sep) && fs.existsSync(ledgerAbs)) {
        const parsedLedger = JSON.parse(fs.readFileSync(ledgerAbs, 'utf8')) as {
          receipts?: OasisSignerDeliveryReceipt[];
        };
        if (Array.isArray(parsedLedger.receipts)) recentPoolReceipts = parsedLedger.receipts.slice(-10).reverse();
      }
      const cpAbs = path.resolve(process.cwd(), st.module.paths.checkpointsFilePath);
      if (cpAbs.startsWith(this.oasisRootDir + path.sep) && fs.existsSync(cpAbs)) {
        const parsedCp = JSON.parse(fs.readFileSync(cpAbs, 'utf8')) as { checkpoints?: unknown[] };
        if (Array.isArray(parsedCp.checkpoints)) recentPoolCheckpoints = parsedCp.checkpoints.slice(0, 10);
      }
      const logAbs = path.resolve(process.cwd(), st.module.paths.instanceLogFilePath);
      if (logAbs.startsWith(this.oasisRootDir + path.sep) && fs.existsSync(logAbs)) {
        const lines = fs.readFileSync(logAbs, 'utf8').trim().split('\n').filter(Boolean);
        recentLogLines = lines.slice(-10).reverse();
      }
    } catch {
      // ignore non-fatal read error
    }

    return redactOasisPublicData({
      ok: true as const,
      poolOrderIndex: st.module.paths.poolOrderIndex,
      endpointId: st.module.endpoint.id,
      folderName: st.module.paths.folderName,
      poolName: st.module.endpoint.name,
      algorithm: st.module.endpoint.algorithm,
      category: st.module.endpoint.category,
      primaryUrl: st.module.endpoint.primary,
      lockedHost: parsed.host,
      lockedPort: parsed.port,
      tlsSecured: parsed.useTls,
      signerId: resolved.signerId,
      payableCoin: resolved.payableCoin,
      payableWallet: resolved.payableWallet,
      railSlice: resolved.railSlice,
      paths: st.module.paths,
      workerParams: { ...st.workerParams },
      metrics: {
        executionsCount: st.executionsCount,
        receiptsRecordedCount: st.receiptsRecordedCount,
        checkpointsSavedCount: st.checkpointsSavedCount,
        verified7of7Count: st.verified7of7Count,
        totalHashesComputed: st.totalHashesComputed,
        totalRewardTau: st.totalRewardTau,
        lastExecutionId: st.lastExecutionId,
        lastReceiptId: st.lastReceiptId,
        lastCheckpointId: st.lastCheckpointId,
        lastTicketId: st.lastTicketId,
        lastBlockHash: st.lastBlockHash,
        lastExecutedAtIso: st.lastExecutedAtIso,
      },
      recentPoolReceipts,
      recentPoolCheckpoints,
      recentLogLines,
    });
  }

  public getMasterDatabaseSnapshot(): OasisMasterDatabaseSnapshot {
    const wallets = this.callbacks?.getWallets() ?? {};
    const manifest = PolyglotRailHeaderCodec.ensureGuaranteedRailSlices();

    const pools: OasisMasterPoolRecord[] = this.orderedStates.map((st) => {
      const ep = st.module.endpoint;
      const parsed = parseLiveStratumUrl(ep.primary);
      const resolved = resolveOasisWalletAndRail(ep, wallets, manifest);
      return {
        poolOrderIndex: st.module.paths.poolOrderIndex,
        endpointId: ep.id,
        folderName: st.module.paths.folderName,
        poolName: ep.name,
        algorithm: ep.algorithm,
        category: ep.category,
        payoutScheme: ep.payoutScheme,
        primaryUrl: ep.primary,
        lockedHost: parsed.host,
        lockedPort: parsed.port,
        tlsSecured: parsed.useTls,
        maxDifficultyRank: st.workerParams.maxDifficultyRank,
        signerId: resolved.signerId,
        payableCoin: resolved.payableCoin,
        payableWallet: resolved.payableWallet,
        railSliceId: resolved.railSlice.railId,
        paths: st.module.paths,
        workerParams: { ...st.workerParams },
        executionsCount: st.executionsCount,
        receiptsRecordedCount: st.receiptsRecordedCount,
        checkpointsSavedCount: st.checkpointsSavedCount,
        verified7of7Count: st.verified7of7Count,
        totalHashesComputed: st.totalHashesComputed,
        totalRewardTau: st.totalRewardTau,
        lastExecutionId: st.lastExecutionId,
        lastReceiptId: st.lastReceiptId,
        lastCheckpointId: st.lastCheckpointId,
        lastTicketId: st.lastTicketId,
        lastBlockHash: st.lastBlockHash,
        lastExecutedAtIso: st.lastExecutedAtIso,
      };
    });

    const activePool = pools[this.activeCursorIndex % pools.length] || pools[0];
    return redactOasisPublicData({
      ok: true,
      schema: 'gaia.the-oasis.master-database/v1',
      bundleName: 'THE_OASIS',
      orderingStrategy: 'MAX_DIFFICULTY_DESCENDING',
      totalPools: pools.length,
      localMiningInstancesCount: 0,
      autoStartOnLoad: false,
      loopedTillInfinity: this.loopedTillInfinity,
      broadcastTriggeredChainActive: this.broadcastTriggeredChainActive,
      infinityCyclesCompleted: this.infinityCyclesCompleted,
      activeCursorIndex: this.activeCursorIndex,
      activeSelectorFullPath: activePool.paths.pipeflowFullPath,
      activeEndpointId: activePool.endpointId,
      nextSelectorFullPath: activePool.paths.nextPoolPipeflowFullPath,
      totalExecutions: this.totalExecutions,
      totalLedgerReceipts: this.globalLedgerSequence,
      totalPoolCheckpoints: this.totalPoolCheckpoints,
      totalVerified7of7: this.totalVerified7of7,
      totalPayableRewardTau: this.totalPayableRewardTau,
      stepDelayMs: this.stepDelayMs,
      masterDatabaseFilePath: 'workspace/the_oasis/master_oasis_database.json',
      masterLedgerFilePath: 'workspace/the_oasis/master_ledger.json',
      updatedAtIso: new Date().toISOString(),
      fullPathnameSelectorOrder: pools.map((p) => ({
        poolOrderIndex: p.poolOrderIndex,
        endpointId: p.endpointId,
        folderName: p.folderName,
        algorithm: p.algorithm,
        maxDifficultyRank: p.maxDifficultyRank,
        pipeflowFullPath: p.paths.pipeflowFullPath,
        nextPipeflowFullPath: p.paths.nextPoolPipeflowFullPath,
        workerId: p.workerParams.workerId,
        signerId: p.signerId,
        payableCoin: p.payableCoin,
      })),
      pools,
      recentReceipts: this.recentReceipts.slice(-20).reverse(),
    });
  }

  public getStatusSummary() {
    const snap = this.getMasterDatabaseSnapshot();
    return {
      ok: snap.ok,
      schema: snap.schema,
      bundleName: snap.bundleName,
      orderingStrategy: snap.orderingStrategy,
      totalPools: snap.totalPools,
      localMiningInstancesCount: snap.localMiningInstancesCount,
      autoStartOnLoad: snap.autoStartOnLoad,
      loopedTillInfinity: snap.loopedTillInfinity,
      broadcastTriggeredChainActive: snap.broadcastTriggeredChainActive,
      infinityCyclesCompleted: snap.infinityCyclesCompleted,
      activeCursorIndex: snap.activeCursorIndex,
      activeSelectorFullPath: snap.activeSelectorFullPath,
      activeEndpointId: snap.activeEndpointId,
      nextSelectorFullPath: snap.nextSelectorFullPath,
      totalExecutions: snap.totalExecutions,
      totalLedgerReceipts: snap.totalLedgerReceipts,
      totalPoolCheckpoints: snap.totalPoolCheckpoints,
      totalVerified7of7: snap.totalVerified7of7,
      totalPayableRewardTau: snap.totalPayableRewardTau,
      stepDelayMs: snap.stepDelayMs,
      masterDatabaseFilePath: snap.masterDatabaseFilePath,
      masterLedgerFilePath: snap.masterLedgerFilePath,
      updatedAtIso: snap.updatedAtIso,
      fullPathnameSelectorOrder: snap.fullPathnameSelectorOrder,
      recentReceipts: snap.recentReceipts.slice(0, 12),
    };
  }

  private persistMasterLedger(latestReceipt: OasisSignerDeliveryReceipt): void {
    try {
      if (!fs.existsSync(this.oasisRootDir)) fs.mkdirSync(this.oasisRootDir, { recursive: true });
      fs.writeFileSync(
        this.masterLedgerFile,
        `${JSON.stringify(
          {
            schema: 'gaia.the-oasis.master-ledger/v1',
            totalReceipts: this.globalLedgerSequence,
            totalVerified7of7: this.totalVerified7of7,
            totalPayableRewardTau: this.totalPayableRewardTau,
            latestReceiptId: latestReceipt.receiptId,
            updatedAtIso: latestReceipt.recordedAtIso,
            receipts: redactOasisPublicData(this.recentReceipts),
          },
          null,
          2,
        )}\n`,
        'utf8',
      );
    } catch {
      // non-fatal master ledger write
    }
  }

  private persistMasterDatabase(force: boolean): void {
    this.persistCounter += 1;
    if (!force && this.persistCounter % 2 !== 0) return;
    try {
      if (!fs.existsSync(this.oasisRootDir)) fs.mkdirSync(this.oasisRootDir, { recursive: true });
      fs.writeFileSync(
        this.masterDbFile,
        `${JSON.stringify(this.getMasterDatabaseSnapshot(), null, 2)}\n`,
        'utf8',
      );
    } catch {
      // non-fatal master db write
    }
  }
}

export const theOasisBundle = new TheOasisMasterBundle();
