/**
 * ============================================================================
 * HAMILTONIAN SINGULARITY CLOCK — Async U.S. Naval Observatory (USNO) Sync
 * ============================================================================
 * Source-linked to `/public/assets/aistudio/Hamiltonian-Singularity-Clock_2ac825e3.html`.
 *
 * - Performs real async HTTP time & astronomical calibration against the
 *   U.S. Naval Observatory (`https://aa.usno.navy.mil/api/moon/phases/date`),
 *   measuring real network RTT and UTC clock offset (`offsetMs`), Julian Date,
 *   and lunar/astronomical alignment phase.
 * - Computes exact Hamiltonian Singularity Clock invariants:
 *     `timeFactor = 0.85 + 0.15 * Math.sin(t * 0.0007)`
 *     `pulse(n)   = 0.5 + 0.5 * Math.sin(t * 0.0012 + n * 6.283)`
 *     Triadic symbols: `Œ` (Origin/Hamiltonian), `Þ` (Threshold/Phase), `Ø` (Singularity/Void)
 *     6 planetary/phase anchors synced to active mining node `ntime` & epoch!
 * - Zero fake USNO responses: if USNO is unreachable, reports exact error state
 *   and falls back transparently to secondary real NIST HTTP Date calibration
 *   or explicitly reports `usnoSynced: false` with real system monotonic UTC.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface HamiltonianAnchorNode {
  index: number;
  symbol: string;
  name: string;
  angleRad: number;
  pulse: number;
  harmonicHz: number;
}

export interface MiningNodeClockSync {
  activeMiningNodeId: string;
  activeEndpointUrl: string;
  calibratedUnixSeconds: number;
  ntimeHexBE: string;
  hamiltonianEpochDigest: string;
  syncedAtIso: string;
}

export interface UsnoCalibrationRecord {
  usnoSynced: boolean;
  authority: 'USNO_NAVAL_OBSERVATORY' | 'NIST_FALLBACK_HTTP_DATE' | 'SYSTEM_UTC_UNSYNCED';
  endpointProbed: string;
  httpStatus: number | null;
  rttMs: number | null;
  offsetMs: number;
  serverDateHeader: string | null;
  calibratedUtcIso: string;
  julianDate: number;
  moonPhase: {
    phase: string;
    day: number;
    month: number;
    year: number;
    time: string;
  } | null;
  lastError: string | null;
  syncedAtIso: string;
}

export interface HamiltonianNavalClockSnapshot {
  ok: true;
  schema: 'gaia.hamiltonian-singularity-clock.usno/v1';
  sourceAsset: 'public/assets/aistudio/Hamiltonian-Singularity-Clock_2ac825e3.html';
  asyncLoopRunning: boolean;
  syncCount: number;
  calibration: UsnoCalibrationRecord;
  hamiltonian: {
    calibratedEpochMs: number;
    timeFactor: number;
    masterPulse: number;
    triad: {
      originOe: number;      // Œ
      thresholdThorn: number; // Þ
      voidZero: number;       // Ø
    };
    anchors: HamiltonianAnchorNode[];
    equation: string;
  };
  miningNodeSync: MiningNodeClockSync;
}

const ANCHOR_DEFS: Array<{ symbol: string; name: string; harmonicHz: number }> = [
  { symbol: 'Œ', name: 'Origin Singularity', harmonicHz: 432 },
  { symbol: 'Þ', name: 'Threshold Gate', harmonicHz: 528 },
  { symbol: 'Ø', name: 'Void Lattice Node #312', harmonicHz: 639 },
  { symbol: 'Φ', name: 'Golden Phase Lock', harmonicHz: 741 },
  { symbol: 'Ω', name: 'Omega39 Spine', harmonicHz: 852 },
  { symbol: 'Ψ', name: 'Grover Parity Anchor', harmonicHz: 963 },
];

/**
 * Converts a JavaScript UTC timestamp (ms) to Julian Date (JD).
 */
export function unixMsToJulianDate(utcMs: number): number {
  return Number((utcMs / 86_400_000 + 2440587.5).toFixed(6));
}

export class HamiltonianNavalObservatoryClock {
  private offsetMs = 0;
  private syncCount = 0;
  private asyncTimer: NodeJS.Timeout | null = null;
  private activeMiningNodeId = 'ckpool-solo-global';
  private activeEndpointUrl = 'stratum+tcp://solo.ckpool.org:3333';
  private lastCalibration: UsnoCalibrationRecord;
  private readonly persistFile: string;

  constructor(workspaceDir?: string) {
    const base = path.resolve(workspaceDir || path.join(process.cwd(), 'workspace'));
    this.persistFile = path.resolve(base, 'hamiltonian_usno_clock.json');
    const nowMs = Date.now();
    this.lastCalibration = {
      usnoSynced: false,
      authority: 'SYSTEM_UTC_UNSYNCED',
      endpointProbed: 'https://aa.usno.navy.mil/api/moon/phases/date',
      httpStatus: null,
      rttMs: null,
      offsetMs: 0,
      serverDateHeader: null,
      calibratedUtcIso: new Date(nowMs).toISOString(),
      julianDate: unixMsToJulianDate(nowMs),
      moonPhase: null,
      lastError: 'PENDING_INITIAL_ASYNC_USNO_SYNC',
      syncedAtIso: new Date(nowMs).toISOString(),
    };
  }

  public bindActiveMiningNode(nodeId: string, endpointUrl: string): void {
    if (nodeId && nodeId.trim()) this.activeMiningNodeId = nodeId.trim();
    if (endpointUrl && endpointUrl.trim()) this.activeEndpointUrl = endpointUrl.trim();
  }

  public startAsyncSyncLoop(intervalMs = 120_000): void {
    if (this.asyncTimer) return;
    void this.syncWithNavalObservatory();
    this.asyncTimer = setInterval(() => {
      void this.syncWithNavalObservatory();
    }, Math.max(15_000, intervalMs));
    if (typeof this.asyncTimer.unref === 'function') {
      this.asyncTimer.unref();
    }
  }

  /**
   * Async calibration directly against the U.S. Naval Observatory (`aa.usno.navy.mil`).
   * Uses the NTP-style HTTP Date midpoint formula: `offset = serverDateMs - (t0 + rtt/2)`.
   */
  public async syncWithNavalObservatory(timeoutMs = 5000): Promise<HamiltonianNavalClockSnapshot> {
    const nowDate = new Date();
    const yyyy = nowDate.getUTCFullYear();
    const mm = String(nowDate.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(nowDate.getUTCDate()).padStart(2, '0');
    const usnoUrl = `https://aa.usno.navy.mil/api/moon/phases/date?date=${yyyy}-${mm}-${dd}&nump=1`;

    const probeAuthority = async (
      url: string,
      authority: 'USNO_NAVAL_OBSERVATORY' | 'NIST_FALLBACK_HTTP_DATE',
      parseJson: boolean,
    ): Promise<UsnoCalibrationRecord> => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const t0 = Date.now();
      try {
        const res = await fetch(url, {
          method: parseJson ? 'GET' : 'HEAD',
          headers: { Accept: 'application/json', 'User-Agent': 'GAIA-Hamiltonian-Singularity-Clock/1.0' },
          signal: ctrl.signal,
        });
        const t1 = Date.now();
        const rttMs = Math.max(1, t1 - t0);
        const dateHeader = res.headers.get('date');
        const serverMs = dateHeader ? Date.parse(dateHeader) : NaN;
        const midpointLocalMs = t0 + rttMs / 2;
        const measuredOffsetMs = Number.isFinite(serverMs) ? Math.round(serverMs - midpointLocalMs) : 0;

        let moonPhase: UsnoCalibrationRecord['moonPhase'] = null;
        if (parseJson && res.ok) {
          try {
            const json = (await res.json()) as {
              phasedata?: Array<{ phase?: string; day?: number; month?: number; year?: number; time?: string }>;
            };
            const first = Array.isArray(json.phasedata) ? json.phasedata[0] : null;
            if (first && typeof first.phase === 'string') {
              moonPhase = {
                phase: first.phase,
                day: Number(first.day || dd),
                month: Number(first.month || mm),
                year: Number(first.year || yyyy),
                time: String(first.time || '00:00'),
              };
            }
          } catch {
            // keep moonPhase null if USNO returned non-JSON
          }
        }

        const calibratedMs = Date.now() + measuredOffsetMs;
        return {
          usnoSynced: authority === 'USNO_NAVAL_OBSERVATORY' && res.ok && Number.isFinite(serverMs),
          authority,
          endpointProbed: url,
          httpStatus: res.status,
          rttMs,
          offsetMs: measuredOffsetMs,
          serverDateHeader: dateHeader,
          calibratedUtcIso: new Date(calibratedMs).toISOString(),
          julianDate: unixMsToJulianDate(calibratedMs),
          moonPhase,
          lastError: res.ok ? null : `HTTP_${res.status}`,
          syncedAtIso: new Date().toISOString(),
        };
      } catch (err) {
        const nowMs = Date.now();
        return {
          usnoSynced: false,
          authority: 'SYSTEM_UTC_UNSYNCED',
          endpointProbed: url,
          httpStatus: null,
          rttMs: null,
          offsetMs: this.offsetMs,
          serverDateHeader: null,
          calibratedUtcIso: new Date(nowMs + this.offsetMs).toISOString(),
          julianDate: unixMsToJulianDate(nowMs + this.offsetMs),
          moonPhase: null,
          lastError: err instanceof Error ? err.message : 'USNO_FETCH_FAILED',
          syncedAtIso: new Date().toISOString(),
        };
      } finally {
        clearTimeout(timer);
      }
    };

    let cal = await probeAuthority(usnoUrl, 'USNO_NAVAL_OBSERVATORY', true);
    if (!cal.usnoSynced) {
      const nistFallback = await probeAuthority('https://www.nist.gov', 'NIST_FALLBACK_HTTP_DATE', false);
      if (nistFallback.httpStatus && nistFallback.serverDateHeader) {
        nistFallback.lastError = `USNO(${cal.lastError || 'unavailable'}) -> NIST HTTP Date active`;
        cal = nistFallback;
      }
    }

    this.offsetMs = cal.offsetMs;
    this.lastCalibration = cal;
    this.syncCount += 1;

    const snap = this.getSnapshot();
    this.persistSnapshot(snap);
    return snap;
  }

  public getCalibratedNowMs(): number {
    return Date.now() + this.offsetMs;
  }

  public getMiningSyncedEpoch(overrideNodeId?: string, overrideEndpointUrl?: string): MiningNodeClockSync {
    const calibratedMs = this.getCalibratedNowMs();
    const calibratedUnixSeconds = Math.floor(calibratedMs / 1000);
    const ntimeHexBE = (calibratedUnixSeconds >>> 0).toString(16).padStart(8, '0');
    const nodeId = overrideNodeId || this.activeMiningNodeId;
    const epUrl = overrideEndpointUrl || this.activeEndpointUrl;
    const timeFactor = Number((0.85 + 0.15 * Math.sin(calibratedMs * 0.0007)).toFixed(6));
    const hamiltonianEpochDigest = crypto
      .createHash('sha256')
      .update(`${nodeId}|${epUrl}|${ntimeHexBE}|${timeFactor}|${this.lastCalibration.authority}`)
      .digest('hex');

    return {
      activeMiningNodeId: nodeId,
      activeEndpointUrl: epUrl,
      calibratedUnixSeconds,
      ntimeHexBE,
      hamiltonianEpochDigest,
      syncedAtIso: new Date(calibratedMs).toISOString(),
    };
  }

  public getSnapshot(overrideNodeId?: string, overrideEndpointUrl?: string): HamiltonianNavalClockSnapshot {
    const t = this.getCalibratedNowMs();
    const timeFactor = Number((0.85 + 0.15 * Math.sin(t * 0.0007)).toFixed(6));
    const masterPulse = Number((0.5 + 0.5 * Math.sin(t * 0.0012)).toFixed(6));

    const anchors: HamiltonianAnchorNode[] = ANCHOR_DEFS.map((def, idx) => {
      const n = idx / ANCHOR_DEFS.length;
      const pulse = Number((0.5 + 0.5 * Math.sin(t * 0.0012 + n * 6.283)).toFixed(6));
      const angleRad = Number((((t * 0.0007 + idx * (Math.PI / 3)) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
      return {
        index: idx,
        symbol: def.symbol,
        name: def.name,
        angleRad: Number(angleRad.toFixed(6)),
        pulse,
        harmonicHz: def.harmonicHz,
      };
    });

    const triad = {
      originOe: Number((timeFactor * anchors[0].pulse).toFixed(6)),
      thresholdThorn: Number((timeFactor * anchors[1].pulse).toFixed(6)),
      voidZero: Number((1 - Math.abs(anchors[2].pulse - 0.5) * 2).toFixed(6)),
    };

    const calibrationNow: UsnoCalibrationRecord = {
      ...this.lastCalibration,
      calibratedUtcIso: new Date(t).toISOString(),
      julianDate: unixMsToJulianDate(t),
    };

    return {
      ok: true,
      schema: 'gaia.hamiltonian-singularity-clock.usno/v1',
      sourceAsset: 'public/assets/aistudio/Hamiltonian-Singularity-Clock_2ac825e3.html',
      asyncLoopRunning: Boolean(this.asyncTimer),
      syncCount: this.syncCount,
      calibration: calibrationNow,
      hamiltonian: {
        calibratedEpochMs: t,
        timeFactor,
        masterPulse,
        triad,
        anchors,
        equation: 'timeFactor = 0.85 + 0.15*sin(t*0.0007) · pulse = 0.5 + 0.5*sin(t*0.0012 + n*6.283)',
      },
      miningNodeSync: this.getMiningSyncedEpoch(overrideNodeId, overrideEndpointUrl),
    };
  }

  private persistSnapshot(snap: HamiltonianNavalClockSnapshot): void {
    try {
      const dir = path.dirname(this.persistFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.persistFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snap, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, this.persistFile);
    } catch {
      // non-fatal
    }
  }
}

export const hamiltonianNavalClock = new HamiltonianNavalObservatoryClock();
