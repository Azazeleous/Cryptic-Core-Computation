import React, { useState, useEffect, useCallback } from 'react';
import { db, waitForAuthReady } from '../services/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { gaiaConnectionVerifier } from '../services/gaiaConnectionVerifier.mjs';
import { fileSystemBootChain, BootChainStatus } from '../services/fileSystemBootChain';
import { bootShowcaseBus } from '../services/bootShowcaseBus';
import { metadataPersistenceService } from '../services/metadataPersistenceService';
import bootSplashAsset from '../assets/images/os_boot_splash_1796025937205.jpg';

export interface HealthState {
  status: 'running' | 'passed' | 'failed';
  error: string | null;
  subsystems: Record<string, string>;
  bootStage?: string;
  splashReady?: boolean;
  progressPct?: number;
}

export interface BootSequenceStep {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'ok' | 'warn';
  detail: string;
}

export const OS_BOOT_SPLASH_PUBLIC_URL = '/assets/os-boot-splash.jpg';

export const SystemSelfTest: React.FC<{ children: (health: HealthState) => React.ReactNode }> = ({
  children,
}) => {
  const [health, setHealth] = useState<HealthState>({
    status: 'running',
    error: null,
    subsystems: {},
    bootStage: 'BIOS_MBR',
    splashReady: false,
    progressPct: 12,
  });
  const [bootChain, setBootChain] = useState<BootChainStatus | null>(null);
  const [steps, setSteps] = useState<BootSequenceStep[]>([
    { id: 'splash', label: 'Polymorphic WebGPU & Visual Asset Pipeline', status: 'running', detail: 'Igniting 4D shader overdrive...' },
    { id: 'api', label: 'Backend Kernel, GitHub & Stagehand API', status: 'pending', detail: 'Waiting...' },
    { id: 'vfs', label: 'FileSystem BootChain & BlueDream Signature', status: 'pending', detail: 'Waiting...' },
    { id: 'firestore', label: 'Self-Saving Persistent Memory & Cloud State', status: 'pending', detail: 'Waiting...' },
    { id: 'subsystems', label: 'AI Workflow, Google Connectors & Co-Evolution', status: 'pending', detail: 'Waiting...' },
  ]);
  const [showBootOverlay, setShowBootOverlay] = useState<boolean>(true);
  const [splashSrc, setSplashSrc] = useState<string>(bootSplashAsset || OS_BOOT_SPLASH_PUBLIC_URL);
  const [progressPct, setProgressPct] = useState<number>(15);
  const [showcaseActive, setShowcaseActive] = useState<boolean>(true);
  const [memorySummary, setMemorySummary] = useState<string>('Hydrating local + cloud memory...');

  const updateStep = useCallback(
    (id: string, status: BootSequenceStep['status'], detail: string) => {
      setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, status, detail } : s)));
    },
    []
  );

  useEffect(() => {
    return bootShowcaseBus.subscribe((snap) => {
      setShowcaseActive(snap.active);
    });
  }, []);

  const dismissBootOverlay = useCallback(() => {
    bootShowcaseBus.settle();
    setShowBootOverlay(false);
  }, []);

  const runBootSequence = useCallback(
    async (isReplay = false) => {
      setShowBootOverlay(true);
      setProgressPct(15);

      // Ignite peak polymorphic 3D geometric showcase behind the translucent HUD
      bootShowcaseBus.trigger({
        phase: isReplay ? 'REPLAY_PEAK_SHOWCASE' : 'PEAK_INITIALIZATION',
        boost: 1.0,
        durationMs: 3400,
        progressPct: 15,
        isReplay,
      });

      setHealth((prev) => ({
        ...prev,
        status: 'running',
        error: null,
        bootStage: 'INITRD_MOUNT',
        progressPct: 15,
      }));
      setSteps([
        { id: 'splash', label: 'Polymorphic WebGPU & Visual Asset Pipeline', status: 'running', detail: 'Peak geometric overdrive active...' },
        { id: 'api', label: 'Backend Kernel, GitHub & Stagehand API', status: 'running', detail: 'Probing runtime server...' },
        { id: 'vfs', label: 'FileSystem BootChain & BlueDream Signature', status: 'running', detail: 'Sequencing VFS drivers...' },
        { id: 'firestore', label: 'Self-Saving Persistent Memory & Cloud State', status: 'running', detail: 'Restoring saved snapshot...' },
        { id: 'subsystems', label: 'AI Workflow, Google Connectors & Co-Evolution', status: 'running', detail: 'Synchronizing capabilities...' },
      ]);

      const collectedSubsystems: Record<string, string> = {};
      if (import.meta.env.VITE_GOOGLE_MAPS_API_KEY) {
        collectedSubsystems.maps = 'online';
      } else {
        collectedSubsystems.maps = 'optional-unconfigured';
      }

      // 1. Preload splash asset cleanly in background without blocking the live 3D canvas
      const splashPromise = new Promise<boolean>((resolve) => {
        const img = new Image();
        img.onload = () => {
          updateStep('splash', 'ok', '16:9 asset cached · Peak 3D showcase live');
          resolve(true);
        };
        img.onerror = () => {
          setSplashSrc(bootSplashAsset);
          updateStep('splash', 'ok', 'Bundled splash fallback · Peak 3D showcase live');
          resolve(true);
        };
        img.src = OS_BOOT_SPLASH_PUBLIC_URL;
      });

      // 2. Backend /api/boot/status probe
      const apiPromise = fetch('/api/boot/status')
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          collectedSubsystems.backend = data.status || 'online';
          if (data.subsystems && typeof data.subsystems === 'object') {
            Object.entries(data.subsystems).forEach(([k, v]) => {
              collectedSubsystems[k] = String(v);
            });
          }
          updateStep(
            'api',
            'ok',
            `Runtime v${data.kernel || 'S.O.S'} OK · GitHub/Stagehand ready`
          );
        })
        .catch((err: any) => {
          collectedSubsystems.backend = 'degraded';
          updateStep('api', 'warn', `Offline/standalone mode (${err?.message || 'unreachable'})`);
        });

      // 3. BootChain driver sequence verification
      const bootChainPromise = Promise.resolve().then(() => {
        try {
          const chain = fileSystemBootChain.verifyAndExecuteBootChain();
          setBootChain(chain);
          collectedSubsystems.bootchain = chain.blueDreamValidated ? 'validated' : 'degraded';
          updateStep(
            'vfs',
            chain.blueDreamValidated ? 'ok' : 'warn',
            `${chain.stage} · ${chain.mountedImages.length} images · ${chain.driverSequence.length} drivers`
          );
        } catch (err: any) {
          collectedSubsystems.bootchain = 'warn';
          updateStep('vfs', 'warn', err?.message || 'BootChain partial');
        }
      });

      // 4. Persistent self-saving memory snapshot & non-fatal Firestore probe
      const firestorePromise = waitForAuthReady(950)
        .then(async (user) => {
          const localSnap = metadataPersistenceService.loadMemorySnapshotSync?.();
          if (!user) {
            collectedSubsystems.firestore = 'local-cache';
            const engramCount = localSnap?.engrams?.length || 0;
            const cycleCount = localSnap?.evolutionState?.coEvolutionCycle || 0;
            const summary = localSnap
              ? `Restored snapshot · ${engramCount} engrams · cycle #${cycleCount}`
              : 'Auto-save armed (Local + IndexedDB VFS)';
            setMemorySummary(summary);
            updateStep('firestore', 'ok', summary);
            return;
          }
          await Promise.race([
            getDoc(doc(db, 'userStates', user.uid, 'metadata', 'system_state')),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
          ]);
          collectedSubsystems.firestore = 'connected';
          const summary = 'Cloud Firestore + Local Auto-Save synchronized';
          setMemorySummary(summary);
          updateStep('firestore', 'ok', summary);
        })
        .catch(() => {
          collectedSubsystems.firestore = 'local-cache';
          setMemorySummary('Local IndexedDB VFS memory active');
          updateStep('firestore', 'warn', 'Local IndexedDB VFS memory active');
        });

      // 5. Subsystem matrix check
      const verifierPromise = gaiaConnectionVerifier
        .refresh()
        .then((status: any) => {
          if (Array.isArray(status?.services)) {
            status.services.forEach((s: any) => {
              collectedSubsystems[s.id] = s.state;
            });
          }
          const onlineCount = Object.values(collectedSubsystems).filter(
            (v) => v === 'online' || v === 'connected' || v === 'validated'
          ).length;
          updateStep('subsystems', 'ok', `${onlineCount}/${Object.keys(collectedSubsystems).length} subsystems locked`);
        })
        .catch(() => {
          collectedSubsystems.verifier = 'standalone';
          updateStep('subsystems', 'warn', 'Self-regulating telemetry active');
        });

      setProgressPct(48);
      bootShowcaseBus.updateProgress(48, 'NEURAL_AND_VFS_MOUNT');
      await Promise.allSettled([splashPromise, bootChainPromise, apiPromise]);
      setProgressPct(78);
      bootShowcaseBus.updateProgress(78, 'COEVOLUTION_CONVERGENCE');
      await Promise.allSettled([firestorePromise, verifierPromise]);
      setProgressPct(100);
      bootShowcaseBus.updateProgress(100, 'POLYGLOT_QUINE_CHAIN');

      setHealth({
        status: 'passed',
        error: null,
        subsystems: collectedSubsystems,
        bootStage: 'POLYGLOT_QUINE_CHAIN',
        splashReady: true,
        progressPct: 100,
      });

      if (!isReplay) {
        // Hold briefly so the peak geometric WebGPU spectacle registers cleanly, then smoothly settle into workspace
        setTimeout(() => {
          bootShowcaseBus.settle();
          setShowBootOverlay(false);
        }, 1650);
      }
    },
    [updateStep]
  );

  useEffect(() => {
    runBootSequence(false);
    const onReplay = () => {
      runBootSequence(true);
    };
    window.addEventListener('gaia:replay-boot', onReplay);
    return () => window.removeEventListener('gaia:replay-boot', onReplay);
  }, [runBootSequence]);

  return (
    <>
      {children(health)}

      {showBootOverlay && (
        <div
          role="dialog"
          aria-label="Sovereign OS Boot Sequence"
          data-testid="os-boot-overlay"
          className="fixed inset-0 z-[200] pointer-events-none flex items-center justify-center p-4 font-mono text-xs select-none"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(2, 6, 18, 0.08) 0%, rgba(2, 5, 11, 0.55) 75%, rgba(2, 5, 11, 0.82) 100%)',
          }}
        >
          {/* Floating Translucent HUD Card — keeps the peak-resolution 3D WebGPU geometry unobscured behind */}
          <div className="pointer-events-auto relative z-10 w-full max-w-xl rounded-2xl border border-cyan-400/35 bg-slate-950/90 p-5 shadow-[0_0_55px_rgba(0,242,255,0.18)] space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-cyan-500/20 pb-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={splashSrc}
                  alt="HyperTerminal Sovereign OS Boot Splash"
                  onError={() => {
                    if (splashSrc !== bootSplashAsset) {
                      setSplashSrc(bootSplashAsset);
                    }
                  }}
                  className="w-11 h-11 rounded-xl object-cover border border-cyan-400/40 shrink-0 shadow-md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
                    <h1 className="text-xs sm:text-sm font-bold tracking-wider text-white uppercase truncate">
                      NEW S.O.S // HYPERTERMINAL OS
                    </h1>
                  </div>
                  <p className="text-[11px] text-cyan-300/85 mt-0.5 tabular-nums truncate">
                    {bootChain?.stage || health.bootStage || 'INITRD_MOUNT'} · {progressPct}% ·{' '}
                    {showcaseActive ? 'PEAK RESOLUTION SHOWCASE' : 'EQUILIBRIUM'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => bootShowcaseBus.trigger({ phase: 'MANUAL_SHOWCASE', boost: 1.0, durationMs: 3600, progressPct: 100, isReplay: true })}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-cyan-500/35 text-cyan-200 font-semibold text-[11px] whitespace-nowrap transition cursor-pointer"
                  title="Trigger peak polymorphic visual burst"
                >
                  Peak Burst
                </button>
                <button
                  type="button"
                  onClick={dismissBootOverlay}
                  className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap transition cursor-pointer"
                >
                  {health.status === 'passed' ? 'Enter System' : 'Skip'}
                </button>
              </div>
            </div>

            {/* Compositor-friendly Boot Progress Bar */}
            <div className="w-full h-1.5 rounded-full bg-slate-900/90 overflow-hidden border border-cyan-500/20">
              <div
                className="h-full w-full bg-gradient-to-r from-cyan-400 via-sky-300 to-emerald-400 transition-transform duration-300 origin-left"
                style={{ transform: `scaleX(${Math.max(0.05, progressPct / 100)})` }}
              />
            </div>

            {/* Compact Boot Diagnostics */}
            <div className="space-y-1.5">
              {steps.map((step) => (
                <div
                  key={step.id}
                  className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg bg-slate-950/60 border border-slate-800/80"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                        step.status === 'ok'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : step.status === 'warn'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : step.status === 'running'
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {step.status === 'ok' ? 'OK' : step.status === 'warn' ? 'LOCAL' : step.status === 'running' ? 'BOOT' : 'WAIT'}
                    </span>
                    <span className="text-slate-100 font-medium truncate text-[11px]">{step.label}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 truncate max-w-[230px] tabular-nums">
                    {step.detail}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 pt-0.5 border-t border-slate-800/70">
              <span className="truncate">{memorySummary}</span>
              <span className="text-emerald-400 font-semibold shrink-0">
                {bootChain?.blueDreamValidated ? '● BLUEDREAM VERIFIED' : '◌ CALIBRATING'}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
