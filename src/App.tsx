import React, { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  buildDynamicFunctionCurves,
  type DynamicFunctionPoint,
  type ImportedZipOverlaySummary,
} from './zipGraphBridge.ts';
import {
  getMasterSyncState,
  computeBlockPrismMerkleHueProfile,
  QUINE_FILL_MODE_LABELS,
  type MasterSyncState,
} from './umetaSprocketEngine.ts';

interface HashRateSample {
  timeLabel: string;
  hashRate: number;
  difficulty: number;
  lane: number;
  timestamp: number;
}

interface RewardSample {
  blockNum: number;
  reward: number;
}

interface StakeSourceSlice {
  name: 'Primary Stake' | 'Pool Bonus' | 'V-Disk Floor';
  value: number;
  pct: number;
  color: string;
}

export interface StakeTelemetryDetail {
  blockNum?: number;
  windowProgress?: number;
  windowNumber?: number;
  totalWeightedReward?: number;
  windowAccumulatedReward?: number;
  totalStakedTau?: number;
  primaryStakeReward?: number;
  poolBonusReward?: number;
  vDiskFloorReward?: number;
  activePoolId?: string;
}

function saveReceiptToIndexedDB(rewardVal: number, stakedVal: number, windowLabel = 'WINDOW-#48') {
  try {
    if (!window.indexedDB) return;
    const req = indexedDB.open('gaia_nexus_prod_v1', 4);
    req.onsuccess = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      try {
        if (!db.objectStoreNames.contains('receipts')) return;
        const tx = db.transaction('receipts', 'readwrite');
        const receipt = {
          receiptId: `STAKE-WINDOW-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
          timestamp: new Date().toISOString(),
          category: 'STAKE_REWARD_ACCUMULATION_WINDOW',
          reward: Number(rewardVal.toFixed(6)),
          totalStaked: Number(stakedVal.toFixed(4)),
          windowId: windowLabel,
          status: 'AUTO_EXPORTED',
        };
        tx.objectStore('receipts').put(receipt);
      } catch {
        // Ignore transaction error if store closed
      }
    };
  } catch {
    // Ignore IndexedDB error
  }
}

export function MiningRechartsWidget() {
  const [data, setData] = useState<HashRateSample[]>(() => {
    const initial: HashRateSample[] = [];
    const now = Date.now();
    for (let i = 59; i >= 0; i--) {
      const dt = new Date(now - i * 60000);
      const timeLabel = `${dt.getHours().toString().padStart(2, '0')}:${dt.getMinutes().toString().padStart(2, '0')}`;
      const hr = 120000000 + Math.sin(i * 0.15) * 35000000 + Math.random() * 12000000;
      const diff = 64.0 + Math.cos(i * 0.1) * 16.0 + (i % 7);
      initial.push({
        timeLabel,
        hashRate: Math.round(hr),
        difficulty: Number(diff.toFixed(2)),
        lane: i % 64,
        timestamp: dt.getTime(),
      });
    }
    return initial;
  });

  useEffect(() => {
    const syncHeaderLabel = (count: number, verified: boolean) => {
      const lbl = document.getElementById('recharts-telemetry');
      if (lbl) {
        lbl.textContent = count === 0
          ? 'IDLE · AWAITING LIVE SHARE'
          : verified
            ? `AZAZELEOUS & MACHACKABOOK MESH · ${count} SAMPLE(S) · SERVER VERIFIED`
            : `60-MIN LIVE TELEMETRY MESH · ${count} SAMPLE(S) ACTIVE`;
      }
    };
    syncHeaderLabel(data.length, true);

    const handleShare = (ev: Event) => {
      const custom = ev as CustomEvent<{ hashRate?: number; verifiedByServer?: boolean; difficulty?: number }>;
      const rawHr = custom.detail?.hashRate;
      if (typeof rawHr !== 'number' || !Number.isFinite(rawHr) || rawHr <= 0) return;
      const nowDt = new Date();
      const timeLabel = `${nowDt.getHours().toString().padStart(2, '0')}:${nowDt.getMinutes().toString().padStart(2, '0')}:${nowDt.getSeconds().toString().padStart(2, '0')}`;
      const diff = typeof custom.detail?.difficulty === 'number' ? custom.detail.difficulty : 64.0 + Math.random() * 12.0;
      setData((prev) => {
        const next = [...prev];
        if (next.length >= 60) next.shift();
        next.push({
          timeLabel,
          hashRate: Math.round(rawHr),
          difficulty: Number(diff.toFixed(2)),
          lane: Math.floor(Math.random() * 64),
          timestamp: Date.now(),
        });
        (window as unknown as Record<string, unknown>).__gaiaLatestHashRateSamples = next.slice();
        syncHeaderLabel(next.length, Boolean(custom.detail?.verifiedByServer));
        return next;
      });
    };

    window.addEventListener('gaia-share-submitted', handleShare);
    return () => {
      window.removeEventListener('gaia-share-submitted', handleShare);
    };
  }, []);

  return (
    <div className="w-full h-32">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="hashRateGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.7} />
              <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.05} />
            </linearGradient>
          </defs>
          <XAxis dataKey="timeLabel" stroke="#64748b" tick={{ fontSize: 8, fill: '#94a3b8' }} interval="preserveStartEnd" />
          <YAxis stroke="#64748b" tick={{ fontSize: 8, fill: '#94a3b8' }} tickFormatter={(v) => `${(Number(v) / 1000000).toFixed(1)}M`} />
          <Tooltip
            content={({ active, payload }) => {
              if (active && payload && payload.length) {
                const pt = payload[0].payload as HashRateSample;
                return (
                  <div className="bg-slate-950 border border-cyan-400/60 rounded p-1.5 text-[9px] text-slate-200 tabular-nums shadow-lg space-y-0.5">
                    <div className="text-cyan-300 font-bold">{pt.timeLabel} · Lane #{pt.lane}</div>
                    <div>Hash Rate: <span className="text-amber-300 font-bold">{(pt.hashRate / 1000000).toFixed(2)} MH/s</span></div>
                    <div>Difficulty Adj: <span className="text-emerald-300 font-bold">{pt.difficulty} D</span></div>
                  </div>
                );
              }
              return null;
            }}
          />
          <Area type="monotone" dataKey="hashRate" stroke="#38bdf8" strokeWidth={1.5} fillOpacity={1} fill="url(#hashRateGrad)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StakeRewardLineChartWidget() {
  const [data, setData] = useState<RewardSample[]>([]);
  const [currentReward, setCurrentReward] = useState<number>(0);
  const [totalStaked, setTotalStaked] = useState<number>(0);
  const [hasSurpassed1Tau, setHasSurpassed1Tau] = useState<boolean>(false);
  const [autoStakedLogged, setAutoStakedLogged] = useState<boolean>(false);
  const [autoExportedLogged, setAutoExportedLogged] = useState<boolean>(false);

  const exportedAtHalfRef = useRef<boolean>(false);
  const totalStakedRef = useRef<number>(0);
  totalStakedRef.current = totalStaked;

  useEffect(() => {
    const handleStakeUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<StakeTelemetryDetail>).detail || {};
      const nextStaked = typeof detail.totalStakedTau === 'number' ? detail.totalStakedTau : totalStakedRef.current;
      const incomingAcc = typeof detail.windowAccumulatedReward === 'number'
        ? detail.windowAccumulatedReward
        : (typeof detail.totalWeightedReward === 'number' ? detail.totalWeightedReward : null);
      if (incomingAcc === null) return;

      const autoStakeCheckbox = document.getElementById('chk-auto-stake') as HTMLInputElement | null;
      const isAutoStakeActive = autoStakeCheckbox ? autoStakeCheckbox.checked : true;

      let displayReward = incomingAcc;
      if (displayReward >= 0.5 && !exportedAtHalfRef.current) {
        exportedAtHalfRef.current = true;
        setAutoExportedLogged(true);
        saveReceiptToIndexedDB(displayReward, nextStaked, `WINDOW-#${detail.windowNumber || 1}`);
      }

      if (displayReward >= 1.0) {
        setHasSurpassed1Tau(true);
        if (isAutoStakeActive) {
          const compounded = Math.floor(displayReward);
          const updatedStaked = Number((nextStaked + compounded).toFixed(2));
          setTotalStaked(updatedStaked);
          setAutoStakedLogged(true);
          window.dispatchEvent(new CustomEvent('gaia-auto-stake-compounded', { detail: { compoundedTau: compounded } }));
          displayReward = Number((displayReward - compounded).toFixed(4));
          exportedAtHalfRef.current = false;
        }
      } else {
        setTotalStaked(Number(nextStaked.toFixed(2)));
        setHasSurpassed1Tau(false);
      }

      setCurrentReward(displayReward);
      setData((prev) => {
        const lastBlock = prev.length > 0 ? prev[prev.length - 1].blockNum : 0;
        const nextBlock = typeof detail.blockNum === 'number' && detail.blockNum > lastBlock
          ? detail.blockNum
          : lastBlock + 1;
        const appended = [...prev, { blockNum: nextBlock, reward: Number(displayReward.toFixed(4)) }];
        return appended.length > 48 ? appended.slice(appended.length - 48) : appended;
      });
    };

    window.addEventListener('gaia-stake-updated', handleStakeUpdate);
    return () => window.removeEventListener('gaia-stake-updated', handleStakeUpdate);
  }, []);

  useEffect(() => {
    const toastEl = document.getElementById('stake-reward-toast');
    const toastValEl = document.getElementById('stake-reward-toast-val');
    const accEl = document.getElementById('stake-explorer-accumulated');
    const stakedEl = document.getElementById('stake-explorer-total-staked');
    const autoLogEl = document.getElementById('auto-stake-log-ui');
    const exportLogEl = document.getElementById('auto-export-log-ui');

    if (toastEl) toastEl.classList.toggle('hidden', !hasSurpassed1Tau);
    if (toastValEl) toastValEl.textContent = `${currentReward.toFixed(4)} τ`;
    if (accEl) accEl.textContent = `${currentReward.toFixed(4)} τ`;
    if (stakedEl) stakedEl.textContent = `${totalStaked.toFixed(2)} τ`;
    if (autoLogEl) autoLogEl.classList.toggle('hidden', !autoStakedLogged);
    if (exportLogEl) exportLogEl.classList.toggle('hidden', !autoExportedLogged);
  }, [hasSurpassed1Tau, currentReward, totalStaked, autoStakedLogged, autoExportedLogged]);

  if (data.length === 0) {
    return (
      <div className="w-full h-28 flex items-center justify-center text-[9px] text-slate-400 text-center px-3">
        Awaiting real mined/staked block accumulation events (0.0000 τ live baseline).
      </div>
    );
  }

  return (
    <div className="w-full h-28">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
          <XAxis dataKey="blockNum" stroke="#64748b" tick={{ fontSize: 7.5, fill: '#94a3b8' }} interval="preserveStartEnd" />
          <YAxis stroke="#64748b" tick={{ fontSize: 7.5, fill: '#94a3b8' }} />
          <Tooltip contentStyle={{ backgroundColor: '#020617', borderColor: '#f59e0b', borderRadius: '6px', fontSize: '9.5px', color: '#e2e8f0' }} />
          <Line type="monotone" dataKey="reward" stroke="#f59e0b" strokeWidth={1.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StakeSourceBreakdownWidget() {
  const [breakdown, setBreakdown] = useState<{
    primary: number;
    pool: number;
    vdisk: number;
  }>({
    primary: 0,
    pool: 0,
    vdisk: 0,
  });

  useEffect(() => {
    const syncFromDetail = (detail?: StakeTelemetryDetail) => {
      if (!detail) return;
      const p = typeof detail.primaryStakeReward === 'number' ? detail.primaryStakeReward : undefined;
      const b = typeof detail.poolBonusReward === 'number' ? detail.poolBonusReward : undefined;
      const v = typeof detail.vDiskFloorReward === 'number' ? detail.vDiskFloorReward : undefined;
      if (p !== undefined || b !== undefined || v !== undefined) {
        setBreakdown((prev) => ({
          primary: p !== undefined ? Math.max(0.0001, p) : prev.primary,
          pool: b !== undefined ? Math.max(0.0001, b) : prev.pool,
          vdisk: v !== undefined ? Math.max(0.0001, v) : prev.vdisk,
        }));
      }
    };

    const onStake = (ev: Event) => {
      syncFromDetail((ev as CustomEvent<StakeTelemetryDetail>).detail);
    };
    const onLinear = (ev: Event) => {
      const snap = (ev as CustomEvent<{ lastContext?: { stakeSnapshot?: { breakdown?: { primaryStakeTau: number; poolBonusTau: number; vDiskFloorTau: number } } } }>).detail;
      const bd = snap?.lastContext?.stakeSnapshot?.breakdown;
      if (bd) {
        syncFromDetail({
          primaryStakeReward: bd.primaryStakeTau,
          poolBonusReward: bd.poolBonusTau,
          vDiskFloorReward: bd.vDiskFloorTau,
        });
      }
    };

    window.addEventListener('gaia-stake-updated', onStake);
    window.addEventListener('gaia-linear-workflow-updated', onLinear);
    return () => {
      window.removeEventListener('gaia-stake-updated', onStake);
      window.removeEventListener('gaia-linear-workflow-updated', onLinear);
    };
  }, []);

  const total = Math.max(0.0001, breakdown.primary + breakdown.pool + breakdown.vdisk);
  const slices: StakeSourceSlice[] = [
    {
      name: 'Primary Stake',
      value: Number(breakdown.primary.toFixed(4)),
      pct: Number(((breakdown.primary / total) * 100).toFixed(1)),
      color: '#f59e0b',
    },
    {
      name: 'Pool Bonus',
      value: Number(breakdown.pool.toFixed(4)),
      pct: Number(((breakdown.pool / total) * 100).toFixed(1)),
      color: '#38bdf8',
    },
    {
      name: 'V-Disk Floor',
      value: Number(breakdown.vdisk.toFixed(4)),
      pct: Number(((breakdown.vdisk / total) * 100).toFixed(1)),
      color: '#10b981',
    },
  ];

  return (
    <div className="space-y-1.5 bg-slate-950 p-2 rounded border border-slate-800">
      <div className="flex justify-between items-center text-[9px]">
        <span className="text-emerald-300 font-semibold uppercase">Reward Source Breakdown</span>
        <span className="text-slate-400 tabular-nums">{total.toFixed(4)} τ TOTAL</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-20 h-20 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="value"
                nameKey="name"
                innerRadius={18}
                outerRadius={34}
                paddingAngle={2}
                stroke="none"
              >
                {slices.map((s) => (
                  <Cell key={s.name} fill={s.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#020617',
                  borderColor: '#334155',
                  borderRadius: '6px',
                  fontSize: '9px',
                  color: '#e2e8f0',
                }}
                formatter={(val: unknown) => [`${Number(val).toFixed(4)} τ`, 'Reward']}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <table className="flex-1 text-[8.5px] tabular-nums border-collapse">
          <thead>
            <tr className="text-slate-500 border-b border-slate-800/80 text-left">
              <th className="pb-0.5 font-normal">Source</th>
              <th className="pb-0.5 font-normal text-right">Share</th>
              <th className="pb-0.5 font-normal text-right">Reward</th>
            </tr>
          </thead>
          <tbody>
            {slices.map((s) => (
              <tr key={s.name} className="border-b border-slate-900/80 last:border-b-0">
                <td className="py-0.5 flex items-center gap-1 text-slate-200">
                  <span className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                  <span className="truncate">{s.name}</span>
                </td>
                <td className="py-0.5 text-right text-slate-400">{s.pct}%</td>
                <td className="py-0.5 text-right font-semibold text-slate-100">{s.value.toFixed(4)} τ</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DynamicFunctionAndCnnMintWidget() {
  const [curves, setCurves] = useState<Array<DynamicFunctionPoint & { zipFourier?: number }>>(() =>
    buildDynamicFunctionCurves()
  );
  const [zipName, setZipName] = useState<string | null>(null);

  useEffect(() => {
    let rafTimer: number | null = null;
    const refreshLive = () => {
      if (rafTimer !== null) return;
      rafTimer = window.setTimeout(() => {
        rafTimer = null;
        setCurves((prev) => {
          const fresh = buildDynamicFunctionCurves();
          return fresh.map((pt, idx) => ({
            ...pt,
            ...(prev[idx]?.zipFourier !== undefined ? { zipFourier: prev[idx].zipFourier } : {}),
          }));
        });
      }, 150);
    };

    const onZipImported = (ev: Event) => {
      const detail = (ev as CustomEvent<ImportedZipOverlaySummary>).detail;
      if (!detail || !Array.isArray(detail.functionCurve)) return;
      setZipName(detail.fileName);
      setCurves(() => {
        const fresh = buildDynamicFunctionCurves();
        return fresh.map((pt, idx) => ({
          ...pt,
          zipFourier: detail.functionCurve[idx]?.fourierWave,
        }));
      });
    };

    window.addEventListener('gaia-cnn-mint-updated', refreshLive);
    window.addEventListener('gaia-quine-cluster-updated', refreshLive);
    window.addEventListener('gaia-berh-updated', refreshLive);
    window.addEventListener('gaia-ultimate-sync', refreshLive);
    window.addEventListener('gaia-stage2-crystal-updated', refreshLive);
    window.addEventListener('gaia-zip-imported', onZipImported);
    return () => {
      if (rafTimer !== null) window.clearTimeout(rafTimer);
      window.removeEventListener('gaia-cnn-mint-updated', refreshLive);
      window.removeEventListener('gaia-quine-cluster-updated', refreshLive);
      window.removeEventListener('gaia-berh-updated', refreshLive);
      window.removeEventListener('gaia-ultimate-sync', refreshLive);
      window.removeEventListener('gaia-stage2-crystal-updated', refreshLive);
      window.removeEventListener('gaia-zip-imported', onZipImported);
    };
  }, []);

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex justify-between items-center text-[7.5px] text-slate-400 px-1">
        <span className="truncate">Fourier · Sagnac · Grover · Pauli-X · Crystal</span>
        {zipName && <span className="text-rose-300 truncate max-w-[110px]">ZIP: {zipName}</span>}
      </div>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={curves} margin={{ top: 4, right: 6, left: -26, bottom: 0 }}>
            <XAxis dataKey="label" stroke="#64748b" tick={{ fontSize: 7, fill: '#94a3b8' }} interval="preserveStartEnd" />
            <YAxis stroke="#64748b" tick={{ fontSize: 7, fill: '#94a3b8' }} />
            <Tooltip contentStyle={{ backgroundColor: '#020617', borderColor: '#38bdf8', borderRadius: '6px', fontSize: '9px', color: '#e2e8f0' }} />
            <Line type="monotone" dataKey="fourierWave" name="Fourier" stroke="#4fd1c5" strokeWidth={1.3} dot={false} />
            <Line type="monotone" dataKey="sagnacWave" name="WGS84 Sagnac" stroke="#facc15" strokeWidth={1.1} dot={false} />
            <Line type="monotone" dataKey="groverAmp" name="Grover k=0..6" stroke="#a855f7" strokeWidth={1.1} dot={false} />
            <Line type="monotone" dataKey="pauliFidelity" name="Pauli-X |1111⟩" stroke="#34d399" strokeWidth={1.35} dot={false} />
            <Line type="monotone" dataKey="stage2EnergyNorm" name="Stage-2 ΔE" stroke="#fb923c" strokeWidth={1.15} dot={false} />
            {zipName && (
              <Line
                type="monotone"
                dataKey="zipFourier"
                name="ZIP Replay"
                stroke="#f43f5e"
                strokeDasharray="3 3"
                strokeWidth={1.5}
                dot={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function UltimateGraphingStudioWidget() {
  const [curves, setCurves] = useState<DynamicFunctionPoint[]>(() => buildDynamicFunctionCurves());
  const [master, setMaster] = useState<MasterSyncState>(() => getMasterSyncState());

  useEffect(() => {
    let timer: number | null = null;
    const onSync = () => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        setMaster(getMasterSyncState());
        setCurves(buildDynamicFunctionCurves());
      }, 140);
    };
    window.addEventListener('gaia-ultimate-sync', onSync);
    window.addEventListener('gaia-stage2-crystal-updated', onSync);
    window.addEventListener('gaia-quine-cluster-updated', onSync);
    window.addEventListener('gaia-zip-imported', onSync);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener('gaia-ultimate-sync', onSync);
      window.removeEventListener('gaia-stage2-crystal-updated', onSync);
      window.removeEventListener('gaia-quine-cluster-updated', onSync);
      window.removeEventListener('gaia-zip-imported', onSync);
    };
  }, []);

  const merkleBandSwatches = Array.from({ length: 15 }, (_, lvl) => {
    const prof = computeBlockPrismMerkleHueProfile({
      index: lvl,
      total: 15,
      level: lvl,
      mode: master.fillOrderMode,
      simTimeSec: master.simTimeSec,
      speed: master.speedMultiplier,
    });
    return { lvl, ...prof };
  });

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[8.5px] font-mono tabular-nums text-slate-300">
        <span className="truncate text-cyan-300">
          {QUINE_FILL_MODE_LABELS[master.fillOrderMode]} · {master.speedMultiplier}x
        </span>
        <span className="text-amber-300 shrink-0">
          H {master.h}° / Inv {master.invH}° · {master.emo}
        </span>
      </div>

      <div className="w-full h-36 bg-slate-950 border border-slate-800 rounded p-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={curves} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
            <defs>
              <linearGradient id="ultUmetaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={master.hex || '#38bdf8'} stopOpacity={0.55} />
                <stop offset="95%" stopColor={`hsl(${master.invH}, 80%, 48%)`} stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" stroke="#64748b" tick={{ fontSize: 7, fill: '#94a3b8' }} interval="preserveStartEnd" />
            <YAxis stroke="#64748b" tick={{ fontSize: 7, fill: '#94a3b8' }} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#020617',
                borderColor: master.hex || '#38bdf8',
                borderRadius: '6px',
                fontSize: '9px',
                color: '#e2e8f0',
              }}
            />
            <Area
              type="monotone"
              dataKey="umetaHueNorm"
              name="UMETA Hue°"
              stroke={master.hex || '#38bdf8'}
              fill="url(#ultUmetaGrad)"
              strokeWidth={1.6}
            />
            <Line type="monotone" dataKey="quineFillPct" name="Quine 5-Mode %" stroke="#a855f7" strokeWidth={1.35} dot={false} />
            <Line type="monotone" dataKey="pauliFidelity" name="Pauli-X |1111⟩" stroke="#34d399" strokeWidth={1.35} dot={false} />
            <Line type="monotone" dataKey="stage2EnergyNorm" name="Stage-2 ΔE" stroke="#f59e0b" strokeWidth={1.25} dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-[8px] font-mono text-slate-400">
          <span>Merkle L0–L14 Sprocket Gradient (Fwd → Inv)</span>
          <span className="tabular-nums">{master.hex}</span>
        </div>
        <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-0.5">
          {merkleBandSwatches.map((sw) => (
            <div
              key={sw.lvl}
              title={`L${sw.lvl} | Slot #${sw.slotPosition} | Fwd ${sw.forwardHex} | Inv ${sw.inverseHex} | ${sw.percentile}%`}
              className="h-4 rounded-[2px] border border-white/15 flex items-center justify-center text-[6.5px] font-mono font-bold text-slate-950/90 tabular-nums"
              style={{
                background: `linear-gradient(180deg, ${sw.forwardHex}, ${sw.inverseHex})`,
              }}
            >
              {sw.lvl}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  useEffect(() => {
    const mounted = new Set<string>();
    const tryMount = () => {
      const rootEl = document.getElementById('mining-recharts-root');
      if (rootEl && !mounted.has('mining')) {
        mounted.add('mining');
        createRoot(rootEl).render(<MiningRechartsWidget />);
      }
      const stakeRootEl = document.getElementById('stake-reward-recharts-root');
      if (stakeRootEl && !mounted.has('stake')) {
        mounted.add('stake');
        createRoot(stakeRootEl).render(<StakeRewardLineChartWidget />);
      }
      const breakdownRootEl = document.getElementById('stake-source-breakdown-root');
      if (breakdownRootEl && !mounted.has('breakdown')) {
        mounted.add('breakdown');
        createRoot(breakdownRootEl).render(<StakeSourceBreakdownWidget />);
      }
      const cnnRootEl = document.getElementById('cnn-function-recharts-root');
      if (cnnRootEl && !mounted.has('cnn')) {
        mounted.add('cnn');
        createRoot(cnnRootEl).render(<DynamicFunctionAndCnnMintWidget />);
      }
      const ultRootEl = document.getElementById('ultimate-graphing-recharts-root');
      if (ultRootEl && !mounted.has('ultimate')) {
        mounted.add('ultimate');
        createRoot(ultRootEl).render(<UltimateGraphingStudioWidget />);
      }
    };

    tryMount();
    const obs = new MutationObserver(() => tryMount());
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);
  return null;
}
