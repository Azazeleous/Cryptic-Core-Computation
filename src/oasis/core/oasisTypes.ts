/**
 * ============================================================================
 * THE OASIS — MASTER 30-POOL WORKFLOW TYPES & FULL-PATHNAME SOURCE LINKING
 * ============================================================================
 * Defines strict TypeScript contracts for:
 *  - Direct function-to-next-code source linking via full pathnames
 *  - Per-pool folder architecture (`engine.ts` -> `connection.ts` ->
 *    `worker.ts` -> `workflow.ts` -> `pipeflow.ts` -> next pool's `engine.ts`)
 *  - Maximum-difficulty ordering & algorithm-scaled instant solvents
 *  - Dedicated per-pool fine-tuned workers & cryptographic worker commitments
 *  - Guaranteed rail slices, packaged payment delivery, appropriate Signer
 *    verification, direct Ledger receipt recording, per-instance Checkpoints,
 *    and append-only instance logs
 *  - Master Oasis Database & infinite broadcast-triggered sequential cycling
 */

import type {
  GuaranteedRailManifest,
  GuaranteedRailSlice,
  MiningAlgorithm,
  VerifiedSha256dEndpoint,
} from '../../runtime/sha256dRailRegistry.ts';

export type OasisSignerId =
  | 'BTC_MAINNET_SIGNER'
  | 'LTC_DOGE_SCRYPT_SIGNER'
  | 'XMR_RANDOMX_SIGNER'
  | 'KAS_KHEAVYHASH_SIGNER'
  | 'MULTI_RAIL_SETTLEMENT_SIGNER';

export interface OasisFunctionSourceLink {
  stage: 'ENGINE' | 'CONNECTION' | 'WORKER' | 'WORKFLOW' | 'PIPEFLOW';
  functionName: string;
  fullPath: string;
  nextFunctionName: string;
  nextCodeFullPath: string;
}

export interface OasisPoolFolderPaths {
  poolOrderIndex: number; // 1..30 (ordered by max difficulty descending)
  folderName: string; // e.g. "01_ckpool-solo-global"
  sourceFolderFullPath: string; // e.g. "src/oasis/pools/01_ckpool-solo-global"
  engineFullPath: string;
  connectionFullPath: string;
  workerFullPath: string;
  workflowFullPath: string;
  pipeflowFullPath: string;
  indexFullPath: string;
  nextPoolEndpointId: string;
  nextPoolFolderName: string;
  nextPoolEngineFullPath: string;
  nextPoolPipeflowFullPath: string;
  workspaceFolderFullPath: string; // e.g. "workspace/the_oasis/pools/01_ckpool-solo-global"
  ledgerFilePath: string;
  checkpointsFilePath: string;
  instanceLogFilePath: string;
  workerCommitmentFilePath: string;
  pipeflowStateFilePath: string;
  sourceLinkChain: OasisFunctionSourceLink[];
}

export interface OasisWorkerFineTunedParams {
  workerId: string;
  workerLogin: string;
  workerPassword: string;
  algorithm: MiningAlgorithm;
  maxDifficultyRank: number;
  difficultyScaleFactor: number;
  targetZeroBits: number;
  nonceStride: number;
  maxNonceIterations: number;
  dedicatedThreads: number;
  batchWindowMs: number;
  timeChainSlicePs: number;
  autoScaleEnabled: boolean;
  tlsStrictMode: boolean;
  broadcastTriggersNext: boolean;
}

export interface OasisEngineSolveOutput {
  endpointId: string;
  algorithm: MiningAlgorithm;
  solverMode:
    | 'SHA256D_80B_INSTANT_SOLVENT'
    | 'SCRYPT_RFC7914_INSTANT_SOLVENT'
    | 'RANDOMX_BLAKE2B_AES_INSTANT_SOLVENT'
    | 'KHEAVYHASH_SHA3_MATRIX_INSTANT_SOLVENT';
  maxDifficultyRank: number;
  difficultyScaleFactor: number;
  nonce: number;
  nonceHexLE: string;
  headerPrefix76Hex: string;
  headerHex: string;
  prevBlockHash: string;
  merkleRoot: string;
  blockHash: string;
  algorithmNativeDigestHex: string;
  zeroBits: number;
  requiredZeroBits: number;
  hashesComputed: number;
  hccgnCoprimeStride: number;
  voidMatrixNodeId: number;
  groverParityVerified: boolean;
  computeNs: number;
  computePs: number;
  fnzIsoBeatCode: string;
  sourceFullPath: string;
  nextCodeFullPath: string;
}

export interface OasisConnectionStdioOutput {
  endpointId: string;
  primaryUrl: string;
  lockedHost: string;
  lockedPort: number;
  tlsSecured: boolean;
  localMiningInstancesCount: 0;
  stdinStdoutRoute: string;
  stdinPayloadBytes: number;
  stdinFrameSha256: string;
  arxRoundtripVerified: boolean;
  remoteProbeAttempted: boolean;
  remoteProbeConnected: boolean;
  remoteProtocolResponseReceived: boolean;
  remoteShareAccepted: boolean;
  remoteReply: string | null;
  connectedAtIso: string;
  sourceFullPath: string;
  nextCodeFullPath: string;
}

export interface OasisWorkerCommitmentOutput {
  workerId: string;
  workerLogin: string;
  endpointId: string;
  params: OasisWorkerFineTunedParams;
  commitmentSha256: string;
  workUnitId: string;
  committedAtIso: string;
  sourceFullPath: string;
  nextCodeFullPath: string;
}

export interface OasisSignerDeliveryReceipt {
  receiptId: string;
  ledgerSequence: number;
  poolLedgerSequence: number;
  endpointId: string;
  folderName: string;
  poolOrderIndex: number;
  ticketId: string;
  verified7of7: boolean;
  signerId: OasisSignerId;
  signerPublicKeySpkiDerHex: string;
  packageSha256: string;
  ed25519SignatureHex: string;
  ed25519Verified: boolean;
  hmacSealHex: string;
  payableCoin: string;
  payableWallet: string;
  payableUri: string;
  rewardTau: number;
  railSlice: GuaranteedRailSlice;
  railManifestSliceCount: number;
  blockHash: string;
  algorithmNativeDigestHex: string;
  nonce: number;
  zeroBits: number;
  workerId: string;
  workerCommitmentSha256: string;
  stdinFrameSha256: string;
  stdoutFrameSha256: string;
  arxRoundtripVerified: boolean;
  recordedAtIso: string;
  ledgerFilePath: string;
}

export interface OasisPoolCheckpointRecord {
  checkpointId: string;
  poolCheckpointSeq: number;
  endpointId: string;
  folderName: string;
  receiptId: string;
  ticketId: string;
  parentCheckpointSha256: string;
  checkpointSealSha256: string;
  blake2bMerkleRoot: string;
  workerParams: OasisWorkerFineTunedParams;
  fnzIsoBeatCode: string;
  createdAtIso: string;
  checkpointsFilePath: string;
}

export interface OasisPipeflowExecutionResult {
  ok: true;
  executionId: string;
  cycleNumber: number;
  poolOrderIndex: number;
  endpointId: string;
  folderName: string;
  poolName: string;
  algorithm: MiningAlgorithm;
  selectorFullPath: string;
  triggeredBy: string;
  engineOutput: OasisEngineSolveOutput;
  connectionOutput: OasisConnectionStdioOutput;
  workerOutput: OasisWorkerCommitmentOutput;
  receipt: OasisSignerDeliveryReceipt;
  checkpoint: OasisPoolCheckpointRecord;
  stdoutLine: string;
  stdoutFrameSha256: string;
  broadcastSignalId: string;
  nextPoolEndpointId: string;
  nextPoolPipeflowFullPath: string;
  completedAtIso: string;
  totalElapsedNs: number;
  totalElapsedPs: number;
}

export interface OasisPoolModuleDefinition {
  endpoint: VerifiedSha256dEndpoint;
  paths: OasisPoolFolderPaths;
  defaultWorkerParams: OasisWorkerFineTunedParams;
  engine: {
    fullPath: string;
    nextCodeFullPath: string;
    solveMaxDifficultyInstant: (
      params: OasisWorkerFineTunedParams,
      walletAddress: string,
      railSliceId: string,
      iterationCount: number,
    ) => OasisEngineSolveOutput;
  };
  connection: {
    fullPath: string;
    nextCodeFullPath: string;
    transmitDirectStdio: (
      solveOut: OasisEngineSolveOutput,
      params: OasisWorkerFineTunedParams,
      walletAddress: string,
      payableCoin: string,
      railSliceId: string,
      sequenceNum: number,
      liveSocketProbe: boolean,
    ) => Promise<OasisConnectionStdioOutput>;
  };
  worker: {
    fullPath: string;
    nextCodeFullPath: string;
    commitDedicatedWork: (
      solveOut: OasisEngineSolveOutput,
      connOut: OasisConnectionStdioOutput,
      params: OasisWorkerFineTunedParams,
    ) => OasisWorkerCommitmentOutput;
  };
  workflow: {
    fullPath: string;
    nextCodeFullPath: string;
    packageSignRecordAndCheckpoint: (
      solveOut: OasisEngineSolveOutput,
      connOut: OasisConnectionStdioOutput,
      workerOut: OasisWorkerCommitmentOutput,
      ctx: OasisWorkflowExecutionContext,
    ) => {
      receipt: OasisSignerDeliveryReceipt;
      checkpoint: OasisPoolCheckpointRecord;
      stdoutLine: string;
      stdoutFrameSha256: string;
    };
  };
  pipeflow: {
    fullPath: string;
    nextCodeFullPath: string;
    executePipeflow: (
      ctx: OasisPipeflowRunInput,
    ) => Promise<OasisPipeflowExecutionResult>;
  };
}

export interface OasisWalletBinding {
  BTC?: string;
  LTC?: string;
  DOGE?: string;
  ETH?: string;
  SOL?: string;
  USDC?: string;
  XMR?: string;
  KAS?: string;
}

export interface OasisRuntimeCallbacks {
  getWallets: () => OasisWalletBinding;
  mintAndVerifyTicket: (input: {
    endpointId: string;
    poolName: string;
    endpointUrl: string;
    algorithm: MiningAlgorithm;
    nonce: number;
    headerPrefix76Hex: string;
    headerHex: string;
    prevBlockHash: string;
    merkleRoot: string;
    blockHash: string;
    zeroBits: number;
    requiredBits: number;
    rewardTau: number;
    seqTag: string;
    payableCoin: string;
    payableWallet: string;
  }) => {
    ticketId: string;
    verified7of7: boolean;
    rewardTau: number;
    payableUri: string;
  };
  broadcastOmniSignal: (payload: string, signalId?: string) => void;
  hmacSecret: string;
}

export interface OasisWorkflowExecutionContext {
  cycleNumber: number;
  poolOrderIndex: number;
  globalLedgerSequence: number;
  poolLedgerSequence: number;
  poolCheckpointSequence: number;
  parentCheckpointSha256: string;
  payableCoin: string;
  payableWallet: string;
  railSlice: GuaranteedRailSlice;
  railManifest: GuaranteedRailManifest;
  signerId: OasisSignerId;
  signPackage: (signerId: OasisSignerId, packageSha256: string) => {
    signatureHex: string;
    publicKeySpkiDerHex: string;
    verified: boolean;
  };
  callbacks: OasisRuntimeCallbacks | null;
}

export interface OasisPipeflowRunInput {
  cycleNumber: number;
  triggeredBy: string;
  liveSocketProbe: boolean;
  workerParams: OasisWorkerFineTunedParams;
  globalLedgerSequence: number;
  poolLedgerSequence: number;
  poolCheckpointSequence: number;
  parentCheckpointSha256: string;
  signPackage: (signerId: OasisSignerId, packageSha256: string) => {
    signatureHex: string;
    publicKeySpkiDerHex: string;
    verified: boolean;
  };
  callbacks: OasisRuntimeCallbacks | null;
  onBroadcastCompleted?: (result: OasisPipeflowExecutionResult) => void;
}

export interface OasisMasterPoolRecord {
  poolOrderIndex: number;
  endpointId: string;
  folderName: string;
  poolName: string;
  algorithm: MiningAlgorithm;
  category: VerifiedSha256dEndpoint['category'];
  payoutScheme: string;
  primaryUrl: string;
  lockedHost: string;
  lockedPort: number;
  tlsSecured: boolean;
  maxDifficultyRank: number;
  signerId: OasisSignerId;
  payableCoin: string;
  payableWallet: string;
  railSliceId: string;
  paths: OasisPoolFolderPaths;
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
  lastTicketId: string | null;
  lastBlockHash: string | null;
  lastExecutedAtIso: string | null;
}

export interface OasisMasterDatabaseSnapshot {
  ok: true;
  schema: 'gaia.the-oasis.master-database/v1';
  bundleName: 'THE_OASIS';
  orderingStrategy: 'MAX_DIFFICULTY_DESCENDING';
  totalPools: number;
  localMiningInstancesCount: 0;
  autoStartOnLoad: true;
  loopedTillInfinity: boolean;
  broadcastTriggeredChainActive: boolean;
  infinityCyclesCompleted: number;
  activeCursorIndex: number;
  activeSelectorFullPath: string;
  activeEndpointId: string;
  nextSelectorFullPath: string;
  totalExecutions: number;
  totalLedgerReceipts: number;
  totalPoolCheckpoints: number;
  totalVerified7of7: number;
  totalPayableRewardTau: number;
  stepDelayMs: number;
  masterDatabaseFilePath: string;
  masterLedgerFilePath: string;
  updatedAtIso: string;
  fullPathnameSelectorOrder: Array<{
    poolOrderIndex: number;
    endpointId: string;
    folderName: string;
    algorithm: MiningAlgorithm;
    maxDifficultyRank: number;
    pipeflowFullPath: string;
    nextPipeflowFullPath: string;
    workerId: string;
    signerId: OasisSignerId;
    payableCoin: string;
  }>;
  pools: OasisMasterPoolRecord[];
  recentReceipts: OasisSignerDeliveryReceipt[];
}
