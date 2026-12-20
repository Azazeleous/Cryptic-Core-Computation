/**
 * Bidirectional ZIP <-> Live Graph & SG-9 Telemetry Packager
 *
 * Exports complete SG-9 12-table ER snapshots, CNN Daily Mint tallies, Inner-Prism essences,
 * WGS-84 & BERH Fourier dynamic function curves, Recharts/D3 time-series, and binary MBR+VHD
 * images into a single .ZIP archive; imports dropped/selected .ZIP bundles back into live graphs.
 */

import JSZip from 'jszip';
import { globalWgs84Engine, canonicalSerialize, sha256HexSync } from './wgs84PicosecondEngine.ts';
import { globalQuineCluster } from './quineSprocketEngine.ts';
import { globalPrismEssenceEngine, PrismEssenceRecord, CnnDailyMintState } from './prismEssenceAndMintEngine.ts';
import { globalBerhEngine, computeFourierHarmonicCurve } from './berhCrucibleEngine.ts';
import {
  getMasterSyncState,
  setMasterSyncParams,
  globalCeeraraEngine,
  computeBlockPrismMerkleHueProfile,
  type MasterSyncState,
} from './umetaSprocketEngine.ts';
import { globalPauliXEngine, globalStage2CrystalEngine } from './quantumSamdEngine.ts';

export interface DynamicFunctionPoint {
  step: number;
  label: string;
  fourierWave: number;
  sagnacWave: number;
  groverAmp: number;
  mintCumulative: number;
  pauliFidelity: number;
  umetaHueNorm: number;
  quineFillPct: number;
  stage2EnergyNorm: number;
}

export interface ImportedZipOverlaySummary {
  fileName: string;
  importedAt: string;
  merkleSamplesCount: number;
  functionPointsCount: number;
  prismEssencesCount: number;
  cnnCycles: number;
  sg9TablesPresent: number;
  hasVhdBinary: boolean;
  digestSha256: string;
  masterSyncRestored: boolean;
  fillOrderMode: string;
  functionCurve: DynamicFunctionPoint[];
  merkleSamples: Array<{
    blocksMined: number;
    activeNodes: number;
    hashRate?: number;
    merkleRoot?: string;
    timestamp?: number;
  }>;
}

declare global {
  interface Window {
    __gaiaMerkleD3?: {
      pushSample: (sample: unknown) => void;
      forceRender: () => void;
      getSamples: () => Array<{
        blocksMined: number;
        activeNodes: number;
        hashRate?: number;
        merkleRoot?: string;
        timestamp?: number;
      }>;
      setZipOverlay?: (
        samples: Array<{ blocksMined: number; activeNodes: number; hashRate?: number; merkleRoot?: string }>
      ) => void;
    };
    __gaiaLatestHashRateSamples?: Array<{ timeLabel: string; hashRate: number; timestamp: number }>;
  }
}

export function buildDynamicFunctionCurves(): DynamicFunctionPoint[] {
  const fourierPts = computeFourierHarmonicCurve(48);
  const cnnStatus = globalPrismEssenceEngine.getCnnMintStatus();
  const baseCycles = Math.max(1, cnnStatus.dailyMintCycles);
  const master = getMasterSyncState();
  const pauliSnap = globalPauliXEngine.recompute();
  const stage2 = globalStage2CrystalEngine.getLatestReport();
  const quine = globalQuineCluster.getTelemetry();

  const stages = stage2.stagesAndInverses;
  const maxStageEnergy = Math.max(
    1,
    ...stages.map((s) => s.residualDeltaEnergy)
  );
  const activeModeRows =
    master.fillOrderMode === 'forwardAlternating'
      ? quine.portMatchSuite.forwardAlternating.filledContentTable
      : master.fillOrderMode === 'inverseMirror'
        ? quine.portMatchSuite.inverseMirror.filledContentTable
        : master.fillOrderMode === 'inverseMirrorInverse'
          ? quine.portMatchSuite.inverseMirrorInverse.filledContentTable
          : master.fillOrderMode === 'inverseOfInversedForward'
            ? quine.portMatchSuite.inverseOfInversedForward.filledContentTable
            : quine.portMatchSuite.filledContentTable;

  return fourierPts.map((pt, idx) => {
    const theta = pt.t * Math.PI * 2 + (master.simTimeSec * Math.PI) / 180;
    const sagnacWave = Number((Math.sin(theta * 2) * 14.5 + Math.cos(theta * 3) * 6.2).toFixed(4));
    const kContinuous = (idx / fourierPts.length) * 6;
    const theta0 = Math.asin(1 / Math.sqrt(64));
    const groverProb = Math.sin((2 * kContinuous + 1) * theta0) ** 2;
    const groverAmp = Number((groverProb * 24).toFixed(4));
    const mintCumulative = Number(((idx / fourierPts.length) * baseCycles * 3).toFixed(2));

    // Synchronized Pauli-X envelope anchored to live theta + step phase
    const localHalfTheta = pauliSnap.theta * 0.5 + pt.t * Math.PI * master.dThetaSign;
    const pauliAmp =
      (Math.sin(localHalfTheta) ** 4) * 0.7 + pauliSnap.p1111 * 0.3;
    const pauliFidelity = Number((Math.max(0, Math.min(1, pauliAmp)) * 22).toFixed(4));

    // Synchronized UMETA Sprocket Hue & Quine 5-Mode Fill curve
    const hueProf = computeBlockPrismMerkleHueProfile({
      index: idx,
      total: fourierPts.length,
      level: idx % 15,
      mode: master.fillOrderMode,
      simTimeSec: master.simTimeSec,
      speed: master.speedMultiplier,
    });
    const umetaHueNorm = Number(((hueProf.forwardHueDeg / 360) * 20).toFixed(4));
    const quineSlot = activeModeRows[idx % Math.max(1, activeModeRows.length)];
    const quineFillPct = Number((((quineSlot?.percentile ?? hueProf.percentile) / 100) * 20).toFixed(4));

    // Stage-2 Crystal Residual Energy across S0..S9
    const st = stages[idx % Math.max(1, stages.length)];
    const stage2EnergyNorm = Number(
      (((st?.residualDeltaEnergy ?? 0) / maxStageEnergy) * 20).toFixed(4)
    );

    return {
      step: idx,
      label: `t=${pt.t.toFixed(2)}`,
      fourierWave: pt.fourierWave,
      sagnacWave,
      groverAmp,
      mintCumulative,
      pauliFidelity,
      umetaHueNorm,
      quineFillPct,
      stage2EnergyNorm,
    };
  });
}

export async function exportInteractiveTelemetryZip(includeVhd = true): Promise<{
  fileName: string;
  byteLength: number;
  manifestSha256: string;
}> {
  const zip = new JSZip();

  let banlistAudit: Record<string, unknown> = { note: 'offline_fallback' };
  try {
    const res = await fetch('/v1/btc/banlist');
    if (res.ok) {
      banlistAudit = (await res.json()) as Record<string, unknown>;
    }
  } catch {
    // retain fallback
  }

  const sg9Db = globalPrismEssenceEngine.getSg9ProvenanceDb();
  const cnnMint = globalPrismEssenceEngine.getCnnMintStatus();
  const prismEssences = globalPrismEssenceEngine.getAllEssences();
  const quineCluster = globalQuineCluster.getTelemetry();
  const wgsOctaveTable = globalWgs84Engine.getOctaveRingTable();
  const masterSync = getMasterSyncState();
  const ceeraraSnap = globalCeeraraEngine.snapshot();
  const pauliX = globalPauliXEngine.recompute();
  const stage2Crystal = globalStage2CrystalEngine.getLatestReport();
  const functionCurves = buildDynamicFunctionCurves();
  const d3Samples = window.__gaiaMerkleD3?.getSamples?.() ?? [];
  const hrSamples = window.__gaiaLatestHashRateSamples ?? [];

  const telemetryBundle = {
    schema: 'GAIA_SG9_TELEMETRY_ZIP_V2',
    exportedAtUtc: new Date().toISOString(),
    masterSync,
    wgs84Engine: {
      moduli: globalWgs84Engine.moduli,
      activeM: globalWgs84Engine.activeM,
      crtModulus: globalWgs84Engine.crtModulus,
      octaveTable: wgsOctaveTable,
    },
    quineCluster,
    cnnMint,
    prismEssences,
    banlistAudit,
    pauliX,
    stage2Crystal,
  };

  const manifestSha256 = sha256HexSync(
    canonicalSerialize({ sg9Db, cnnMint, masterSync, stage2Root: stage2Crystal.goldenMerkleCrystallineRoot, functionCurves })
  );

  zip.file('master_sync_params.json', JSON.stringify(masterSync, null, 2));
  zip.file('umeta_ceerara_sprocket.json', JSON.stringify(ceeraraSnap, null, 2));
  zip.file('pauli_x_propagator.json', JSON.stringify(pauliX, null, 2));
  zip.file('stage2_crystal_report.json', JSON.stringify(stage2Crystal, null, 2));
  zip.file('manifest_sg9_er.json', JSON.stringify(sg9Db, null, 2));
  zip.file('cnn_daily_mint.json', JSON.stringify(cnnMint, null, 2));
  zip.file('prism_essences.json', JSON.stringify(prismEssences, null, 2));
  zip.file('wgs84_geodesic_crt.json', JSON.stringify(telemetryBundle.wgs84Engine, null, 2));
  zip.file('quine_cluster.json', JSON.stringify(quineCluster, null, 2));
  zip.file('banlist_audit_sha256d.json', JSON.stringify(banlistAudit, null, 2));
  zip.file('dynamic_function_curves.json', JSON.stringify(functionCurves, null, 2));
  zip.file(
    'graph_timeseries.json',
    JSON.stringify(
      {
        merklePowSamples: d3Samples,
        hashRateSamples: hrSamples,
        manifestSha256,
      },
      null,
      2
    )
  );

  if (includeVhd) {
    const vhdBuf = globalBerhEngine.buildVhdBuffer({
      manifestSha256,
      cnnMintCycles: cnnMint.dailyMintCycles,
      sg9ProvenanceCount: sg9Db.provenance_records.length,
    });
    zip.file('crucible_vortex_package.vhd', new Uint8Array(vhdBuf));
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const fileName = `gaia-sg9-telemetry-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.zip`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);

  return {
    fileName,
    byteLength: blob.size,
    manifestSha256,
  };
}

export async function importTelemetryZipFile(file: File): Promise<ImportedZipOverlaySummary> {
  const buf = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);

  const readJsonIfPresent = async <T>(name: string): Promise<T | null> => {
    const entry = zip.file(name);
    if (!entry) return null;
    try {
      const txt = await entry.async('string');
      return JSON.parse(txt) as T;
    } catch {
      return null;
    }
  };

  const timeseries = await readJsonIfPresent<{
    merklePowSamples?: ImportedZipOverlaySummary['merkleSamples'];
    hashRateSamples?: Array<{ timeLabel: string; hashRate: number; timestamp: number }>;
  }>('graph_timeseries.json');
  const masterSyncJson = await readJsonIfPresent<Partial<MasterSyncState>>('master_sync_params.json');
  const pauliJson = await readJsonIfPresent<{ theta?: number }>('pauli_x_propagator.json');
  const functionCurves = (await readJsonIfPresent<DynamicFunctionPoint[]>('dynamic_function_curves.json')) ?? [];
  const essences = (await readJsonIfPresent<PrismEssenceRecord[]>('prism_essences.json')) ?? [];
  const cnnMint = await readJsonIfPresent<CnnDailyMintState>('cnn_daily_mint.json');
  const sg9 = await readJsonIfPresent<Record<string, unknown[]>>('manifest_sg9_er.json');
  const hasVhdBinary = Boolean(zip.file('crucible_vortex_package.vhd'));

  let masterSyncRestored = false;
  if (masterSyncJson && typeof masterSyncJson === 'object') {
    setMasterSyncParams(
      {
        simTimeSec: masterSyncJson.simTimeSec,
        speedMultiplier: masterSyncJson.speedMultiplier,
        dThetaSign: masterSyncJson.dThetaSign,
        fillOrderMode: masterSyncJson.fillOrderMode,
        cVal: masterSyncJson.cVal,
        h: masterSyncJson.h,
        u: masterSyncJson.u,
        l: masterSyncJson.l,
        invH: masterSyncJson.invH,
        hex: masterSyncJson.hex,
        meta: masterSyncJson.meta,
        emo: masterSyncJson.emo,
      },
      false
    );
    masterSyncRestored = true;
  }
  if (pauliJson && typeof pauliJson.theta === 'number') {
    globalPauliXEngine.setTheta(pauliJson.theta);
  }

  const merkleSamples = Array.isArray(timeseries?.merklePowSamples) ? timeseries!.merklePowSamples! : [];
  if (merkleSamples.length > 0 && window.__gaiaMerkleD3?.setZipOverlay) {
    window.__gaiaMerkleD3.setZipOverlay(merkleSamples);
  }

  if (Array.isArray(essences) && essences.length > 0) {
    const latest = essences[essences.length - 1];
    if (latest && latest.receiptString) {
      globalPrismEssenceEngine.bindProceduralReceiptToPrism({
        blockIndex: latest.blockIndex,
        prismId: latest.prismId,
        receiptString: latest.receiptString,
        timestampIso: latest.liveCnnStampUtc,
        lat: latest.weatherHue?.lat,
        lon: latest.weatherHue?.lon,
        locationLabel: latest.weatherHue?.locationLabel,
        advanceCnnDailyMint: false,
      });
    }
  }

  if (Array.isArray(timeseries?.hashRateSamples) && timeseries!.hashRateSamples!.length > 0) {
    const lastHr = timeseries!.hashRateSamples![timeseries!.hashRateSamples!.length - 1];
    if (lastHr && typeof lastHr.hashRate === 'number') {
      window.dispatchEvent(
        new CustomEvent('gaia-share-submitted', {
          detail: { hashRate: lastHr.hashRate, verifiedByServer: true, fromZip: true },
        })
      );
    }
  }

  const sg9TablesPresent = sg9 ? Object.keys(sg9).length : 0;
  const activeState = getMasterSyncState();
  const summary: ImportedZipOverlaySummary = {
    fileName: file.name,
    importedAt: new Date().toISOString(),
    merkleSamplesCount: merkleSamples.length,
    functionPointsCount: functionCurves.length,
    prismEssencesCount: Array.isArray(essences) ? essences.length : 0,
    cnnCycles: cnnMint?.dailyMintCycles ?? 0,
    sg9TablesPresent,
    hasVhdBinary,
    digestSha256: sha256HexSync(new Uint8Array(buf)),
    masterSyncRestored,
    fillOrderMode: activeState.fillOrderMode,
    functionCurve: functionCurves,
    merkleSamples,
  };

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gaia-zip-imported', { detail: summary }));
  }

  return summary;
}
