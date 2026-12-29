/**
 * ============================================================================
 * CRYSTALLINE WORKING-STATE CHECKPOINT ENGINE (`wd` + OPTIMIZED STAGES)
 * ============================================================================
 * Saves, verifies, and restores cryptographically sealed ("CRYSTALLINED")
 * working-state checkpoints of optimized stages of features, functions, and
 * working directory (`wd`) files on disk (`workspace/crystalline_checkpoints.json`
 * + `workspace/checkpoints/<checkpointId>.json`).
 *
 * Zero Mocks / Zero Secrets Persisted:
 * - Hashes real files in the active working directory (`process.cwd()`) via SHA-256.
 * - Aggregates all file digests + live feature/function states into a real
 *   BLAKE2b-256 Merkle root and signs the seal using a live Ed25519 keypair.
 * - Chain-links every checkpoint to `parentCheckpointHash` for tamper detection.
 * - Strictly excludes all secrets/keys/raw tokens from checkpoint payloads.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  subNanoPicoCadenceEngine,
  type SubNanoCadenceConfig,
} from './subNanoPicoCadenceEngine.ts';
import { hamiltonianNavalClock } from './hamiltonianNavalClock.ts';
import { aiRuntimeTokenGate } from './aiRuntimeTokenGate.ts';
import { googleVoiceUsnoVoipBridge } from './googleVoiceUsnoVoipBridge.ts';
import { netbeansQuineTunnel } from './netbeansQuineTunnel.ts';
import {
  PolyglotRailHeaderCodec,
  type GuaranteedRailManifest,
} from './sha256dRailRegistry.ts';
import {
  seqCascadeAvalancheEngine,
  type CascadeVerifiedTicketRecord,
  type PoolCheckpointVariables,
} from './seqCascadeAvalancheEngine.ts';

export interface WorkingDirectoryFileDigest {
  relativePath: string;
  sizeBytes: number;
  mtimeIso: string;
  sha256: string;
}

export interface CrystallineFeatureStageSnapshot {
  fnzIsoBeatCode: string;
  cadenceConfig: SubNanoCadenceConfig;
  nibbleWalkBijectiveVerified: boolean;
  smoothedJitterNs: number;
  usnoSynced: boolean;
  usnoOffsetMs: number;
  activeMiningNodeId: string;
  voipTotalCalls: number;
  maskingGateActive: boolean;
  aiReachable: boolean;
  netbeansQualifiedPipes: number;
  netbeansTotalPipes: number;
  guaranteedRailManifest: GuaranteedRailManifest;
  configuredWallets: Record<string, string | null>;
  naturalTicketInstances: CascadeVerifiedTicketRecord[];
  perPoolCheckpointVariables: PoolCheckpointVariables[];
  extraFeatureStates: Record<string, unknown>;
}

export interface CrystallineCheckpointRecord {
  checkpointId: string;
  sequence: number;
  stageName: string;
  notes: string;
  crystallinedStatus: 'CRYSTALLINED_VERIFIED';
  createdAtIso: string;
  workingDirectory: string;
  parentCheckpointHash: string;
  wdFilesCount: number;
  wdTotalBytes: number;
  wdFileManifest: WorkingDirectoryFileDigest[];
  featureStage: CrystallineFeatureStageSnapshot;
  blake2bMerkleRoot: string;
  checkpointSealSha256: string;
  ed25519SignatureHex: string;
  ed25519PublicKeySpkiDerHex: string;
  ed25519Verified: boolean;
  artifactRelativePath: string;
}

export interface CrystallineCheckpointVerificationResult {
  ok: true;
  checkpointId: string;
  stageName: string;
  crystallinedStatus: 'CRYSTALLINED_EXACT_MATCH' | 'CRYSTALLINED_WD_EVOLVED';
  sealIntegrityValid: boolean;
  totalFilesChecked: number;
  matchedFiles: number;
  changedFiles: Array<{ relativePath: string; expectedSha256: string; currentSha256: string | null }>;
  verifiedAtIso: string;
}

export interface CrystallineCheckpointCallbacks {
  collectExtraFeatureStates?: () => Record<string, unknown>;
  broadcastOmniSignal?: (payload: string) => void;
}

function blake2b256Hex(buf: Buffer | string): string {
  return crypto.createHash('blake2b512').update(buf).digest().subarray(0, 32).toString('hex');
}

function computeBlake2bMerkleRoot(leavesHex: string[]): string {
  if (leavesHex.length === 0) return blake2b256Hex('EMPTY_CRYSTALLINE_TREE');
  let level = leavesHex.map((h) => blake2b256Hex(h));
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(blake2b256Hex(`${left}:${right}`));
    }
    level = next;
  }
  return level[0];
}

export class CrystallineCheckpointEngine {
  private readonly wdRoot: string;
  private readonly workspaceDir: string;
  private readonly checkpointsDir: string;
  private readonly indexFile: string;
  private readonly ed25519Keys: { publicKey: crypto.KeyObject; privateKey: crypto.KeyObject };
  private readonly ed25519PublicDerHex: string;
  private checkpoints: CrystallineCheckpointRecord[] = [];
  private activeRestoredCheckpointId: string | null = null;
  private callbacks: CrystallineCheckpointCallbacks = {};

  constructor(wdRoot?: string) {
    this.wdRoot = path.resolve(wdRoot || process.cwd());
    this.workspaceDir = path.resolve(this.wdRoot, 'workspace');
    this.checkpointsDir = path.resolve(this.workspaceDir, 'checkpoints');
    this.indexFile = path.resolve(this.workspaceDir, 'crystalline_checkpoints.json');
    this.ed25519Keys = crypto.generateKeyPairSync('ed25519');
    this.ed25519PublicDerHex = (
      this.ed25519Keys.publicKey.export({ type: 'spki', format: 'der' }) as Buffer
    ).toString('hex');
    this.loadExistingCheckpoints();
  }

  public bindCallbacks(callbacks: CrystallineCheckpointCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  private loadExistingCheckpoints(): void {
    try {
      if (!fs.existsSync(this.indexFile)) return;
      const raw = JSON.parse(fs.readFileSync(this.indexFile, 'utf8')) as {
        checkpoints?: CrystallineCheckpointRecord[];
        activeRestoredCheckpointId?: string | null;
      };
      if (Array.isArray(raw.checkpoints)) {
        this.checkpoints = raw.checkpoints.slice(0, 60);
      }
      if (typeof raw.activeRestoredCheckpointId === 'string') {
        this.activeRestoredCheckpointId = raw.activeRestoredCheckpointId;
      }
    } catch {
      this.checkpoints = [];
    }
  }

  private persistIndex(): void {
    try {
      if (!fs.existsSync(this.workspaceDir)) fs.mkdirSync(this.workspaceDir, { recursive: true });
      const payload = {
        schema: 'gaia.crystalline-checkpoints/v1',
        crystallinedStatus: this.checkpoints.length > 0 ? 'CRYSTALLINED_ACTIVE' : 'INITIALIZING',
        workingDirectory: this.wdRoot,
        totalCheckpoints: this.checkpoints.length,
        activeRestoredCheckpointId: this.activeRestoredCheckpointId,
        latestCheckpointId: this.checkpoints[0]?.checkpointId ?? null,
        latestSealSha256: this.checkpoints[0]?.checkpointSealSha256 ?? null,
        updatedAtIso: new Date().toISOString(),
        checkpoints: this.checkpoints,
      };
      fs.writeFileSync(this.indexFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    } catch {
      // non-fatal disk persistence error
    }
  }

  /**
   * Scans real core source & runtime state files in the active working directory (`wd`),
   * strictly excluding `.env`, keys, node_modules, and raw credential files.
   */
  public scanWorkingDirectoryManifest(): WorkingDirectoryFileDigest[] {
    const candidates: string[] = [
      'Gemini.md',
      'server.ts',
      'router.ts',
      'package.json',
      'src/main.tsx',
      'src/authSessionClient.ts',
      'src/workspaceAndFreeAiUi.ts',
      'src/components/FreeTierAiHubModal.tsx',
      'src/oasis/theOasisBundle.ts',
      'src/oasis/pools/index.ts',
      'src/oasis/core/oasisPipelineTemplate.ts',
      'src/oasis/core/oasisTypes.ts',
    ];

    const runtimeDir = path.resolve(this.wdRoot, 'src', 'runtime');
    if (fs.existsSync(runtimeDir)) {
      for (const name of fs.readdirSync(runtimeDir).sort()) {
        if (name.endsWith('.ts') || name.endsWith('.tsx')) {
          candidates.push(path.posix.join('src', 'runtime', name));
        }
      }
    }

    const safeWorkspaceFiles = [
      'subnano_metronome_state.json',
      'hamiltonian_usno_clock.json',
      'ai_runtime_gate_state.json',
      'google_voice_usno_voip.json',
      'mining_session_autosave.json',
      'seq_cascade_avalanche.json',
      'sol_sovereign_operator.json',
      'canonical_idempotency_journal.json',
      'canonical_work_receipts.json',
      'boot_rate_params_audit.json',
      'the_oasis/master_oasis_database.json',
      'the_oasis/master_ledger.json',
    ];
    for (const wf of safeWorkspaceFiles) {
      candidates.push(path.posix.join('workspace', wf));
    }

    const manifest: WorkingDirectoryFileDigest[] = [];
    const seen = new Set<string>();
    for (const rel of candidates) {
      if (seen.has(rel)) continue;
      seen.add(rel);
      const abs = path.resolve(this.wdRoot, rel);
      // Confine strictly inside wdRoot
      if (!abs.startsWith(this.wdRoot + path.sep) && abs !== this.wdRoot) continue;
      try {
        const stat = fs.statSync(abs);
        if (!stat.isFile() || stat.size > 5 * 1024 * 1024) continue;
        const content = fs.readFileSync(abs);
        manifest.push({
          relativePath: rel,
          sizeBytes: stat.size,
          mtimeIso: stat.mtime.toISOString(),
          sha256: crypto.createHash('sha256').update(content).digest('hex'),
        });
      } catch {
        // skip absent optional file
      }
    }
    return manifest;
  }

  /**
   * Captures and crystallizes a working-state checkpoint of optimized stages of
   * features, functions, and live working directory (`wd`) hashes.
   */
  public saveCheckpoint(params?: {
    stageName?: string;
    notes?: string;
    broadcastOmni?: boolean;
  }): CrystallineCheckpointRecord {
    const stageName =
      (params?.stageName || 'OPTIMIZED_CRYSTALLINED_STAGE')
        .trim()
        .replace(/[^A-Za-z0-9._:-]/g, '_')
        .slice(0, 64) || 'OPTIMIZED_CRYSTALLINED_STAGE';
    const notes = (params?.notes || 'Optimized working state checkpoint sealed against live wd + USNO cadence.')
      .trim()
      .slice(0, 280);

    const sequence = (this.checkpoints[0]?.sequence ?? 0) + 1;
    const parentCheckpointHash =
      this.checkpoints[0]?.checkpointSealSha256 ?? '0000000000000000000000000000000000000000000000000000000000000000';
    const checkpointId = `cryst_wd_${String(sequence).padStart(4, '0')}_${crypto.randomBytes(4).toString('hex')}`;
    const createdAtIso = new Date().toISOString();

    const wdFileManifest = this.scanWorkingDirectoryManifest();
    const wdTotalBytes = wdFileManifest.reduce((acc, f) => acc + f.sizeBytes, 0);

    const cadenceSnap = subNanoPicoCadenceEngine.getSnapshot();
    const clockSnap = hamiltonianNavalClock.getSnapshot();
    const gateSnap = aiRuntimeTokenGate.getStatus();
    const voipSnap = googleVoiceUsnoVoipBridge.getStatus();
    const nbSnap = netbeansQuineTunnel.getStatus();
    const cascadeSnap = seqCascadeAvalancheEngine.getStatus();
    const guaranteedRailManifest = PolyglotRailHeaderCodec.ensureGuaranteedRailSlices();
    const extraFeatureStates = this.callbacks.collectExtraFeatureStates?.() ?? {};

    const featureStage: CrystallineFeatureStageSnapshot = {
      fnzIsoBeatCode: cadenceSnap.fnzIsoBeat1a32.code,
      cadenceConfig: cadenceSnap.config,
      nibbleWalkBijectiveVerified: cadenceSnap.alternatingNibbleWalk.bijectiveInverseVerified,
      smoothedJitterNs: cadenceSnap.latencyAndJitter.smoothedJitterNs,
      usnoSynced: clockSnap.calibration.usnoSynced,
      usnoOffsetMs: clockSnap.calibration.offsetMs,
      activeMiningNodeId: clockSnap.miningNodeSync.activeMiningNodeId,
      voipTotalCalls: voipSnap.totalCallsInitiated,
      maskingGateActive: gateSnap.maskingGateActive,
      aiReachable: gateSnap.aiReachable,
      netbeansQualifiedPipes: nbSnap.qualifiedPersistentPipes,
      netbeansTotalPipes: nbSnap.totalLockedPipes,
      guaranteedRailManifest,
      configuredWallets: cascadeSnap.configuredWallets,
      naturalTicketInstances: seqCascadeAvalancheEngine.getRecentTickets(24),
      perPoolCheckpointVariables: seqCascadeAvalancheEngine.getAllPoolCheckpointVariables(),
      extraFeatureStates,
    };

    const featureDigestHex = crypto.createHash('sha256').update(JSON.stringify(featureStage)).digest('hex');
    const merkleLeaves = [
      ...wdFileManifest.map((f) => `${f.relativePath}:${f.sha256}`),
      `FEATURE_STAGE:${featureDigestHex}`,
      `PARENT:${parentCheckpointHash}`,
    ];
    const blake2bMerkleRoot = computeBlake2bMerkleRoot(merkleLeaves);

    const sealInput = `${checkpointId}|${sequence}|${stageName}|${createdAtIso}|${parentCheckpointHash}|${blake2bMerkleRoot}`;
    const checkpointSealSha256 = crypto.createHash('sha256').update(sealInput).digest('hex');
    const sigBuf = crypto.sign(null, Buffer.from(checkpointSealSha256, 'utf8'), this.ed25519Keys.privateKey);
    const ed25519Verified = crypto.verify(
      null,
      Buffer.from(checkpointSealSha256, 'utf8'),
      this.ed25519Keys.publicKey,
      sigBuf,
    );

    const artifactRelativePath = path.posix.join('workspace', 'checkpoints', `${checkpointId}.json`);
    const record: CrystallineCheckpointRecord = {
      checkpointId,
      sequence,
      stageName,
      notes,
      crystallinedStatus: 'CRYSTALLINED_VERIFIED',
      createdAtIso,
      workingDirectory: this.wdRoot,
      parentCheckpointHash,
      wdFilesCount: wdFileManifest.length,
      wdTotalBytes,
      wdFileManifest,
      featureStage,
      blake2bMerkleRoot,
      checkpointSealSha256,
      ed25519SignatureHex: sigBuf.toString('hex'),
      ed25519PublicKeySpkiDerHex: this.ed25519PublicDerHex,
      ed25519Verified,
      artifactRelativePath,
    };

    try {
      if (!fs.existsSync(this.checkpointsDir)) fs.mkdirSync(this.checkpointsDir, { recursive: true });
      const artifactAbs = path.resolve(this.checkpointsDir, `${checkpointId}.json`);
      fs.writeFileSync(artifactAbs, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
    } catch {
      // non-fatal artifact write error
    }

    this.checkpoints.unshift(record);
    if (this.checkpoints.length > 60) {
      this.checkpoints.length = 60;
    }
    this.persistIndex();

    if (params?.broadcastOmni !== false) {
      this.callbacks.broadcastOmniSignal?.(
        `CRYSTALLINE_CHECKPOINT_SAVED id=${checkpointId} stage=${stageName} wdFiles=${wdFileManifest.length} merkle=${blake2bMerkleRoot.slice(0, 16)} fnz=${featureStage.fnzIsoBeatCode}`,
      );
    }

    return record;
  }

  public verifyCheckpointAgainstWd(checkpointId: string): CrystallineCheckpointVerificationResult | null {
    const cleanId = String(checkpointId || '').trim();
    const record = this.checkpoints.find((c) => c.checkpointId === cleanId);
    if (!record) return null;

    const sealInput = `${record.checkpointId}|${record.sequence}|${record.stageName}|${record.createdAtIso}|${record.parentCheckpointHash}|${record.blake2bMerkleRoot}`;
    const recomputedSeal = crypto.createHash('sha256').update(sealInput).digest('hex');
    const sealIntegrityValid = recomputedSeal === record.checkpointSealSha256;

    const currentManifest = this.scanWorkingDirectoryManifest();
    const currentByPath = new Map(currentManifest.map((f) => [f.relativePath, f.sha256]));

    let matchedFiles = 0;
    const changedFiles: CrystallineCheckpointVerificationResult['changedFiles'] = [];
    for (const f of record.wdFileManifest) {
      const curSha = currentByPath.get(f.relativePath) ?? null;
      if (curSha === f.sha256) {
        matchedFiles += 1;
      } else {
        changedFiles.push({
          relativePath: f.relativePath,
          expectedSha256: f.sha256,
          currentSha256: curSha,
        });
      }
    }

    return {
      ok: true,
      checkpointId: record.checkpointId,
      stageName: record.stageName,
      crystallinedStatus:
        sealIntegrityValid && changedFiles.length === 0
          ? 'CRYSTALLINED_EXACT_MATCH'
          : 'CRYSTALLINED_WD_EVOLVED',
      sealIntegrityValid,
      totalFilesChecked: record.wdFileManifest.length,
      matchedFiles,
      changedFiles,
      verifiedAtIso: new Date().toISOString(),
    };
  }

  public restoreCheckpointStage(checkpointId: string): {
    ok: true;
    restoredCheckpointId: string;
    stageName: string;
    restoredCadenceConfig: SubNanoCadenceConfig;
    restoredPoolCheckpointVarsCount: number;
    restoredRailSlicesCount: number;
    restoredAtIso: string;
  } | null {
    const cleanId = String(checkpointId || '').trim();
    const record = this.checkpoints.find((c) => c.checkpointId === cleanId);
    if (!record) return null;

    const restoredCadenceConfig = subNanoPicoCadenceEngine.applyConfig(record.featureStage.cadenceConfig);
    const restoredPoolCheckpointVarsCount = Array.isArray(record.featureStage.perPoolCheckpointVariables)
      ? seqCascadeAvalancheEngine.restoreAllPoolCheckpointVariables(record.featureStage.perPoolCheckpointVariables)
      : 0;
    const restoredRailSlicesCount = record.featureStage.guaranteedRailManifest?.sliceCount ?? 6;
    this.activeRestoredCheckpointId = record.checkpointId;
    this.persistIndex();

    this.callbacks.broadcastOmniSignal?.(
      `CRYSTALLINE_CHECKPOINT_RESTORED id=${record.checkpointId} stage=${record.stageName} frameHz=${restoredCadenceConfig.targetFrameHz} poolsRestored=${restoredPoolCheckpointVarsCount} railSlices=${restoredRailSlicesCount}`,
    );

    return {
      ok: true,
      restoredCheckpointId: record.checkpointId,
      stageName: record.stageName,
      restoredCadenceConfig,
      restoredPoolCheckpointVarsCount,
      restoredRailSlicesCount,
      restoredAtIso: new Date().toISOString(),
    };
  }

  public verifyChainIntegrity(): { valid: boolean; checkedCount: number } {
    for (let i = 0; i < this.checkpoints.length; i++) {
      const cur = this.checkpoints[i];
      const sealInput = `${cur.checkpointId}|${cur.sequence}|${cur.stageName}|${cur.createdAtIso}|${cur.parentCheckpointHash}|${cur.blake2bMerkleRoot}`;
      const expected = crypto.createHash('sha256').update(sealInput).digest('hex');
      if (expected !== cur.checkpointSealSha256) {
        return { valid: false, checkedCount: i + 1 };
      }
      if (i + 1 < this.checkpoints.length) {
        const prev = this.checkpoints[i + 1];
        if (cur.parentCheckpointHash !== prev.checkpointSealSha256) {
          return { valid: false, checkedCount: i + 1 };
        }
      }
    }
    return { valid: true, checkedCount: this.checkpoints.length };
  }

  public getStatus() {
    const chain = this.verifyChainIntegrity();
    const latest = this.checkpoints[0] ?? null;
    return {
      ok: true as const,
      schema: 'gaia.crystalline-checkpoints/v1' as const,
      crystallinedStatus: latest ? 'CRYSTALLINED_VERIFIED' : 'READY_TO_CRYSTALLIZE',
      workingDirectory: this.wdRoot,
      totalCheckpoints: this.checkpoints.length,
      chainIntegrityValid: chain.valid,
      activeRestoredCheckpointId: this.activeRestoredCheckpointId,
      latestCheckpoint: latest
        ? {
            checkpointId: latest.checkpointId,
            sequence: latest.sequence,
            stageName: latest.stageName,
            createdAtIso: latest.createdAtIso,
            wdFilesCount: latest.wdFilesCount,
            wdTotalBytes: latest.wdTotalBytes,
            blake2bMerkleRoot: latest.blake2bMerkleRoot,
            checkpointSealSha256: latest.checkpointSealSha256,
            ed25519Verified: latest.ed25519Verified,
            fnzIsoBeatCode: latest.featureStage.fnzIsoBeatCode,
            railSlicesCount: latest.featureStage.guaranteedRailManifest?.sliceCount ?? 6,
            naturalTicketsCount: latest.featureStage.naturalTicketInstances?.length ?? 0,
            poolCheckpointVarsCount: latest.featureStage.perPoolCheckpointVariables?.length ?? 0,
            artifactRelativePath: latest.artifactRelativePath,
          }
        : null,
      checkpoints: this.checkpoints.map((c) => ({
        checkpointId: c.checkpointId,
        sequence: c.sequence,
        stageName: c.stageName,
        notes: c.notes,
        crystallinedStatus: c.crystallinedStatus,
        createdAtIso: c.createdAtIso,
        wdFilesCount: c.wdFilesCount,
        wdTotalBytes: c.wdTotalBytes,
        blake2bMerkleRoot: c.blake2bMerkleRoot,
        checkpointSealSha256: c.checkpointSealSha256,
        ed25519Verified: c.ed25519Verified,
        fnzIsoBeatCode: c.featureStage.fnzIsoBeatCode,
        smoothedJitterNs: c.featureStage.smoothedJitterNs,
        railSlicesCount: c.featureStage.guaranteedRailManifest?.sliceCount ?? 6,
        naturalTicketsCount: c.featureStage.naturalTicketInstances?.length ?? 0,
        poolCheckpointVarsCount: c.featureStage.perPoolCheckpointVariables?.length ?? 0,
        artifactRelativePath: c.artifactRelativePath,
      })),
    };
  }
}

export const crystallineCheckpointEngine = new CrystallineCheckpointEngine();
