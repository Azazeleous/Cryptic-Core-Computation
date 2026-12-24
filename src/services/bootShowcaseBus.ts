/**
 * Boot Showcase & Peak Polymorphic Display Event Bus
 *
 * Coordinates the high-resolution polymorphic background spectacle during
 * OS startup and on-demand `showcase` / `boot replay` triggers.
 */

export interface BootShowcaseState {
  active: boolean;
  phase: string;
  boost: number; // 0.0 -> 1.0 (peak)
  startedAt: number;
  durationMs: number;
  progressPct: number;
  replayCount: number;
}

const DEFAULT_STATE: BootShowcaseState = {
  active: false,
  phase: 'IDLE',
  boost: 0,
  startedAt: 0,
  durationMs: 3200,
  progressPct: 100,
  replayCount: 0,
};

class BootShowcaseBus {
  private state: BootShowcaseState = { ...DEFAULT_STATE };
  private autoReleaseTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners: Set<(state: BootShowcaseState) => void> = new Set();

  public getState(): BootShowcaseState {
    return { ...this.state };
  }

  public subscribe(listener: (state: BootShowcaseState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    const snap = this.getState();
    for (const cb of this.listeners) {
      try {
        cb(snap);
      } catch {
        // non-blocking
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:boot-showcase', { detail: snap }));
    }
  }

  public trigger(options?: {
    phase?: string;
    boost?: number;
    durationMs?: number;
    progressPct?: number;
    isReplay?: boolean;
  }): BootShowcaseState {
    if (this.autoReleaseTimer) {
      clearTimeout(this.autoReleaseTimer);
      this.autoReleaseTimer = null;
    }

    const durationMs = Math.max(800, Math.min(12000, Number(options?.durationMs ?? 3200)));
    const boost = Math.max(0.1, Math.min(1.25, Number(options?.boost ?? 1.0)));

    this.state = {
      active: true,
      phase: options?.phase || 'PEAK_POLYMORPHIC_SHOWCASE',
      boost,
      startedAt: Date.now(),
      durationMs,
      progressPct: options?.progressPct ?? this.state.progressPct,
      replayCount: options?.isReplay ? this.state.replayCount + 1 : this.state.replayCount,
    };
    this.emit();

    this.autoReleaseTimer = setTimeout(() => {
      this.settle();
    }, durationMs);

    return this.getState();
  }

  public updateProgress(progressPct: number, phase?: string): void {
    this.state = {
      ...this.state,
      progressPct: Math.max(0, Math.min(100, progressPct)),
      phase: phase || this.state.phase,
    };
    this.emit();
  }

  public settle(): BootShowcaseState {
    if (this.autoReleaseTimer) {
      clearTimeout(this.autoReleaseTimer);
      this.autoReleaseTimer = null;
    }
    this.state = {
      ...this.state,
      active: false,
      boost: 0,
      phase: 'EQUILIBRIUM',
      progressPct: 100,
    };
    this.emit();
    return this.getState();
  }
}

export const bootShowcaseBus = new BootShowcaseBus();

export function triggerPeakShowcase(durationMs = 3200, phase = 'PEAK_POLYMORPHIC_SHOWCASE'): BootShowcaseState {
  return bootShowcaseBus.trigger({ durationMs, phase, boost: 1.0, isReplay: true });
}
