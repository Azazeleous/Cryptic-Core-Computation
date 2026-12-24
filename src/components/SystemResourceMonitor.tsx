import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Cpu,
  HardDrive,
  Network,
  Play,
  Pause,
  RotateCcw,
  Download,
  X,
  AlertTriangle,
} from 'lucide-react';

interface SystemResourceMonitorProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ResourceSample {
  time: string;
  ts: number;
  cpuPct: number;
  ramPct: number;
  latencyMs: number;
  jitterMs: number;
  ramUsedGb: number;
  ramTotalGb: number;
  heapUsedMb: number;
  load1m: number;
}

interface HostMeta {
  hostname: string;
  platform: string;
  arch: string;
  cpuModel: string;
  cpuCores: number;
  ramTotalGb: number;
  uptimeSec: number;
}

type ViewMode = 'split' | 'combined';
type SampleIntervalMs = 1000 | 2000 | 5000;
type WindowDepth = 30 | 60 | 120;

const formatUptime = (sec: number): string => {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${Math.floor(sec % 60)}s`;
};

const getStatusLabel = (
  value: number,
  warnAt: number,
  critAt: number
): { label: string; colorClass: string } => {
  if (value >= critAt) return { label: 'High', colorClass: 'text-rose-400' };
  if (value >= warnAt) return { label: 'Elevated', colorClass: 'text-amber-400' };
  return { label: 'Nominal', colorClass: 'text-emerald-400' };
};

export const SystemResourceMonitor: React.FC<SystemResourceMonitorProps> = ({
  isOpen,
  onClose,
}) => {
  const [samples, setSamples] = useState<ResourceSample[]>([]);
  const [hostMeta, setHostMeta] = useState<HostMeta | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [intervalMs, setIntervalMs] = useState<SampleIntervalMs>(1000);
  const [windowDepth, setWindowDepth] = useState<WindowDepth>(60);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  const prevLatencyRef = useRef<number | null>(null);
  const isFetchingRef = useRef(false);

  const pollResources = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    const start = performance.now();
    try {
      const resp = await fetch('/api/system/resources', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      const rtt = Math.max(0.5, performance.now() - start);

      if (!resp.ok) {
        throw new Error(`Telemetry endpoint returned HTTP ${resp.status}`);
      }
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Telemetry endpoint did not return JSON');
      }

      const data = await resp.json();
      const now = new Date();
      const timeLabel = now.toLocaleTimeString([], {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const latencyMs = Number(rtt.toFixed(1));
      const jitterMs =
        prevLatencyRef.current !== null
          ? Number(Math.abs(latencyMs - prevLatencyRef.current).toFixed(1))
          : 0;
      prevLatencyRef.current = latencyMs;

      const sample: ResourceSample = {
        time: timeLabel,
        ts: now.getTime(),
        cpuPct: Number(data.cpu?.usagePct ?? 0),
        ramPct: Number(data.memory?.usagePct ?? 0),
        latencyMs,
        jitterMs,
        ramUsedGb: Number(data.memory?.usedGb ?? 0),
        ramTotalGb: Number(data.memory?.totalGb ?? 0),
        heapUsedMb: Number(data.process?.heapUsedMb ?? 0),
        load1m: Number(data.cpu?.loadAvg1m ?? 0),
      };

      setHostMeta({
        hostname: data.host?.hostname || 'localhost',
        platform: data.host?.platform || 'linux',
        arch: data.host?.arch || 'x64',
        cpuModel: data.cpu?.model || 'System Processor',
        cpuCores: Number(data.cpu?.cores ?? 1),
        ramTotalGb: Number(data.memory?.totalGb ?? 0),
        uptimeSec: Number(data.host?.uptimeSec ?? 0),
      });

      setSamples((prev) => [...prev, sample].slice(-120));
      setErrorMsg(null);
      setIsInitialLoading(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to reach /api/system/resources');
      setIsInitialLoading(false);
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!isOpen || isPaused) return;
    pollResources();
    const timer = window.setInterval(pollResources, intervalMs);
    return () => window.clearInterval(timer);
  }, [isOpen, isPaused, intervalMs, pollResources]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const visibleSamples = samples.slice(-windowDepth);
  const latest = visibleSamples[visibleSamples.length - 1] || null;

  const avg = (arr: number[]) =>
    arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0;
  const peak = (arr: number[]) => (arr.length ? Number(Math.max(...arr).toFixed(1)) : 0);

  const cpuValues = visibleSamples.map((s) => s.cpuPct);
  const ramValues = visibleSamples.map((s) => s.ramPct);
  const latValues = visibleSamples.map((s) => s.latencyMs);

  const cpuStatus = getStatusLabel(latest?.cpuPct ?? 0, 70, 90);
  const ramStatus = getStatusLabel(latest?.ramPct ?? 0, 75, 90);
  const latStatus = getStatusLabel(latest?.latencyMs ?? 0, 80, 200);

  const handleClear = () => {
    setSamples([]);
    prevLatencyRef.current = null;
  };

  const handleExportCsv = () => {
    if (visibleSamples.length === 0) return;
    const header = 'timestamp,time,cpu_pct,ram_pct,ram_used_gb,latency_ms,jitter_ms,load_1m\n';
    const rows = visibleSamples
      .map(
        (s) =>
          `${new Date(s.ts).toISOString()},${s.time},${s.cpuPct},${s.ramPct},${s.ramUsedGb},${s.latencyMs},${s.jitterMs},${s.load1m}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `system-resources-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-[155] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="System Resource Monitor"
    >
      <div
        className="w-full max-w-5xl bg-[#0b101b] border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-slate-100 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-[#0d1322]">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-white">
              System Resource Monitor
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
              <span>{hostMeta ? `${hostMeta.hostname} (${hostMeta.platform}/${hostMeta.arch})` : 'Connecting to host...'}</span>
              {hostMeta && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{hostMeta.cpuCores} cores</span>
                  <span aria-hidden="true">·</span>
                  <span>{hostMeta.ramTotalGb.toFixed(1)} GB RAM</span>
                  <span aria-hidden="true">·</span>
                  <span>Uptime {formatUptime(hostMeta.uptimeSec)}</span>
                </>
              )}
            </div>
          </div>

          {/* Interactive Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Segmented Control */}
            <div className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'split'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Split Graphs
              </button>
              <button
                type="button"
                onClick={() => setViewMode('combined')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'combined'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Combined
              </button>
            </div>

            {/* Sampling Rate Control */}
            <div className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg font-mono">
              {([1000, 2000, 5000] as SampleIntervalMs[]).map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => setIntervalMs(ms)}
                  className={`px-2.5 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    intervalMs === ms
                      ? 'bg-slate-800 text-cyan-300 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ms / 1000}s
                </button>
              ))}
            </div>

            {/* Depth Selector */}
            <div className="hidden sm:flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg font-mono">
              {([30, 60, 120] as WindowDepth[]).map((depth) => (
                <button
                  key={depth}
                  type="button"
                  onClick={() => setWindowDepth(depth)}
                  className={`px-2 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    windowDepth === depth
                      ? 'bg-slate-800 text-slate-100 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {depth}pts
                </button>
              ))}
            </div>

            {/* Play / Pause */}
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPaused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
              <span>{isPaused ? 'Resume' : 'Pause'}</span>
            </button>

            <button
              type="button"
              onClick={handleClear}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Reset samples"
              aria-label="Reset samples"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={visibleSamples.length === 0}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
              title="Export CSV"
              aria-label="Export CSV"
            >
              <Download className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              aria-label="Close monitor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-lg border border-rose-500/40 bg-rose-950/30 text-rose-200 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>Telemetry stream interrupted: {errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={pollResources}
                className="px-2.5 py-1 rounded bg-rose-900/60 hover:bg-rose-800/60 text-white text-xs font-medium cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* KPI Summary Row (Flat Single Elevation, Hairline Dividers) */}
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-800 border border-slate-800 rounded-lg bg-[#0e1525]">
            {/* CPU Metric */}
            <div className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5 font-medium text-slate-300">
                  <Cpu className="w-3.5 h-3.5 text-sky-400" />
                  CPU Utilization
                </span>
                <span className={`font-medium ${cpuStatus.colorClass}`}>{cpuStatus.label}</span>
              </div>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-3xl font-semibold text-white">
                  {latest ? latest.cpuPct.toFixed(1) : '—'}
                </span>
                <span className="text-xs text-slate-400">%</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                <span>Avg {avg(cpuValues)}%</span>
                <span aria-hidden="true">·</span>
                <span>Peak {peak(cpuValues)}%</span>
                <span aria-hidden="true">·</span>
                <span>Load {latest ? latest.load1m.toFixed(2) : '0.00'}</span>
              </div>
            </div>

            {/* RAM Metric */}
            <div className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5 font-medium text-slate-300">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                  Memory Allocation
                </span>
                <span className={`font-medium ${ramStatus.colorClass}`}>{ramStatus.label}</span>
              </div>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-3xl font-semibold text-white">
                  {latest ? latest.ramPct.toFixed(1) : '—'}
                </span>
                <span className="text-xs text-slate-400">%</span>
                {latest && (
                  <span className="text-xs text-slate-400 ml-auto">
                    {latest.ramUsedGb.toFixed(2)} / {latest.ramTotalGb.toFixed(1)} GB
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                <span>Avg {avg(ramValues)}%</span>
                <span aria-hidden="true">·</span>
                <span>Peak {peak(ramValues)}%</span>
                <span aria-hidden="true">·</span>
                <span>Heap {latest ? `${latest.heapUsedMb} MB` : '—'}</span>
              </div>
            </div>

            {/* Network Latency Metric */}
            <div className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5 font-medium text-slate-300">
                  <Network className="w-3.5 h-3.5 text-amber-400" />
                  Network Latency (RTT)
                </span>
                <span className={`font-medium ${latStatus.colorClass}`}>{latStatus.label}</span>
              </div>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-3xl font-semibold text-white">
                  {latest ? latest.latencyMs.toFixed(1) : '—'}
                </span>
                <span className="text-xs text-slate-400">ms</span>
                {latest && (
                  <span className="text-xs text-slate-400 ml-auto">
                    Jitter ±{latest.jitterMs.toFixed(1)} ms
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                <span>Avg {avg(latValues)} ms</span>
                <span aria-hidden="true">·</span>
                <span>Peak {peak(latValues)} ms</span>
                <span aria-hidden="true">·</span>
                <span>{visibleSamples.length} samples</span>
              </div>
            </div>
          </div>

          {/* Live Graphs Area */}
          {isInitialLoading ? (
            <div className="h-72 border border-slate-800 rounded-lg bg-[#0e1525] flex items-center justify-center text-xs text-slate-400 font-mono">
              Sampling host telemetry...
            </div>
          ) : viewMode === 'combined' ? (
            <div className="border border-slate-800 rounded-lg bg-[#0e1525] p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-medium text-white">Unified Live Resource Timeline</h3>
                  <p className="text-xs text-slate-400">
                    Left axis: CPU &amp; RAM (%) · Right axis: Network RTT Latency (ms)
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span className="text-sky-400">CPU %</span>
                  <span className="text-emerald-400">RAM %</span>
                  <span className="text-amber-400">Latency ms</span>
                </div>
              </div>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={visibleSamples} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 11 }} minTickGap={24} />
                    <YAxis yAxisId="pct" domain={[0, 100]} stroke="#64748b" tick={{ fontSize: 11 }} unit="%" />
                    <YAxis yAxisId="ms" orientation="right" stroke="#64748b" tick={{ fontSize: 11 }} unit="ms" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b101b',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontFamily: 'monospace',
                      }}
                    />
                    <Line
                      yAxisId="pct"
                      type="monotone"
                      dataKey="cpuPct"
                      name="CPU %"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="pct"
                      type="monotone"
                      dataKey="ramPct"
                      name="RAM %"
                      stroke="#34d399"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="ms"
                      type="monotone"
                      dataKey="latencyMs"
                      name="Latency (ms)"
                      stroke="#fbbf24"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* CPU Area Chart */}
              <div className="border border-slate-800 rounded-lg bg-[#0e1525] p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-medium text-white">CPU Utilization (%)</h3>
                  <span className="text-xs font-mono tabular-nums text-sky-400">
                    {latest ? `${latest.cpuPct.toFixed(1)}%` : '—'}
                  </span>
                </div>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={visibleSamples} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="cpuFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} minTickGap={28} />
                      <YAxis domain={[0, 100]} stroke="#64748b" tick={{ fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0b101b',
                          borderColor: '#334155',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="cpuPct"
                        name="CPU %"
                        stroke="#38bdf8"
                        strokeWidth={2}
                        fill="url(#cpuFill)"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* RAM Area Chart */}
              <div className="border border-slate-800 rounded-lg bg-[#0e1525] p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-medium text-white">RAM Allocation (%)</h3>
                  <span className="text-xs font-mono tabular-nums text-emerald-400">
                    {latest ? `${latest.ramPct.toFixed(1)}% (${latest.ramUsedGb.toFixed(2)} GB)` : '—'}
                  </span>
                </div>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={visibleSamples} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="ramFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#34d399" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} minTickGap={28} />
                      <YAxis domain={[0, 100]} stroke="#64748b" tick={{ fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0b101b',
                          borderColor: '#334155',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="ramPct"
                        name="RAM %"
                        stroke="#34d399"
                        strokeWidth={2}
                        fill="url(#ramFill)"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Network Latency Area Chart (Full Width Below) */}
              <div className="border border-slate-800 rounded-lg bg-[#0e1525] p-4 lg:col-span-2">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-medium text-white">Network Round-Trip Latency (ms)</h3>
                    <p className="text-xs text-slate-400">Live measured HTTP RTT &amp; jitter against the active backend</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-amber-400">
                    {latest ? `${latest.latencyMs.toFixed(1)} ms · Jitter ±${latest.jitterMs.toFixed(1)} ms` : '—'}
                  </span>
                </div>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={visibleSamples} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="latFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} minTickGap={24} />
                      <YAxis stroke="#64748b" tick={{ fontSize: 10 }} unit="ms" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0b101b',
                          borderColor: '#334155',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="latencyMs"
                        name="Latency (ms)"
                        stroke="#fbbf24"
                        strokeWidth={2}
                        fill="url(#latFill)"
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="jitterMs"
                        name="Jitter (ms)"
                        stroke="#f472b6"
                        strokeWidth={1.5}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* Footer Meta Row */}
          {hostMeta && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-2 border-t border-slate-800/80 font-mono">
              <span className="truncate max-w-xl">{hostMeta.cpuModel}</span>
              <span>{isPaused ? 'Sampling paused' : `Polling every ${intervalMs / 1000}s`}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
