/**
 * ============================================================================
 * CLIENT SUB-NANO / PICOSECOND RENDER PACER · HALF-FRAME & USNO ECHO LOCK
 * ============================================================================
 * Measures live browser `requestAnimationFrame` cadence in nanoseconds and
 * picoseconds, computes real frame/half-frame jitter (`frameJitterNs`,
 * `smoothedJitterNs`), and asynchronously synchronizes with the server USNO
 * Metronome Echo (`POST /api/clock/subnano-cadence/echo`) so HUD & rendering
 * stay locked onto exact USNO half-tick / half-frame boundaries.
 */

export interface ClientRenderPacerTelemetry {
  running: boolean;
  targetFrameHz: number;
  halfFramePeriodNs: number;
  lastFrameDeltaNs: number;
  lastFrameDeltaPs: number;
  instantJitterNs: number;
  smoothedJitterNs: number;
  smoothedJitterPs: number;
  measuredFps: number;
  halfFramePhase: 'EVEN_HALF_FRAME' | 'ODD_HALF_FRAME';
  echoRttMs: number | null;
  latestFnzIsoBeatCode: string | null;
  echoCount: number;
}

class SubNanoRenderPacer {
  private running = false;
  private rafId: number | null = null;
  private echoTimer: number | null = null;
  private lastPerfMs: number | null = null;
  private targetFrameHz = 60;
  private lastFrameDeltaNs = 16_666_667;
  private instantJitterNs = 0;
  private smoothedJitterNs = 0;
  private measuredFps = 60;
  private halfFramePhase: 'EVEN_HALF_FRAME' | 'ODD_HALF_FRAME' = 'EVEN_HALF_FRAME';
  private echoRttMs: number | null = null;
  private latestFnzIsoBeatCode: string | null = null;
  private echoCount = 0;

  private readonly onFrame = (nowMs: number): void => {
    if (!this.running) return;
    if (this.lastPerfMs !== null) {
      const deltaMs = Math.max(0.1, nowMs - this.lastPerfMs);
      const deltaNs = Math.round(deltaMs * 1_000_000);
      const idealFrameNs = Math.round(1_000_000_000 / this.targetFrameHz);
      const halfFrameNs = Math.round(idealFrameNs / 2);

      // Measure jitter against nearest half-frame or full-frame boundary
      const errFull = Math.abs(deltaNs - idealFrameNs);
      const errHalf = Math.abs((deltaNs % halfFrameNs) - (deltaNs % halfFrameNs > halfFrameNs / 2 ? halfFrameNs : 0));
      const instantJitter = Math.min(errFull, errHalf);

      this.lastFrameDeltaNs = deltaNs;
      this.instantJitterNs = instantJitter;
      this.smoothedJitterNs =
        this.smoothedJitterNs === 0
          ? instantJitter
          : Math.round(this.smoothedJitterNs * 0.85 + instantJitter * 0.15);
      const instantFps = Math.min(240, 1000 / deltaMs);
      this.measuredFps = Number((this.measuredFps * 0.9 + instantFps * 0.1).toFixed(2));
      this.halfFramePhase = Math.floor(nowMs / (1000 / (this.targetFrameHz * 2))) % 2 === 0
        ? 'EVEN_HALF_FRAME'
        : 'ODD_HALF_FRAME';
    }
    this.lastPerfMs = nowMs;
    this.rafId = window.requestAnimationFrame(this.onFrame);
  };

  public async triggerEchoNow(syncUsnoFirst = false): Promise<Record<string, unknown> | null> {
    try {
      const t0 = performance.now();
      const res = await fetch('/api/clock/subnano-cadence/echo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          triggerSource: 'CLIENT_SUBNANO_RENDER_PACER',
          syncUsnoFirst,
          clientFrameJitterNs: this.smoothedJitterNs,
          clientFps: this.measuredFps,
        }),
      });
      const t1 = performance.now();
      if (!res.ok) return null;
      const data = (await res.json()) as Record<string, any>;
      this.echoRttMs = Number((t1 - t0).toFixed(3));
      this.echoCount += 1;
      if (typeof data.snapshot?.config?.targetFrameHz === 'number') {
        this.targetFrameHz = data.snapshot.config.targetFrameHz;
      }
      if (typeof data.echo?.fnzIsoBeatCode === 'string') {
        this.latestFnzIsoBeatCode = data.echo.fnzIsoBeatCode;
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('gaia-subnano-cadence-tick', {
            detail: { client: this.getTelemetry(), server: data },
          }),
        );
      }
      return data;
    } catch {
      return null;
    }
  }

  public start(): void {
    if (this.running || typeof window === 'undefined') return;
    this.running = true;
    this.lastPerfMs = null;
    this.rafId = window.requestAnimationFrame(this.onFrame);
    void this.triggerEchoNow(false);
    // Align periodic USNO metronome echo sync every 5s so UI stays low-overhead while locked to USNO cadence
    this.echoTimer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void this.triggerEchoNow(false);
      }
    }, 5_000);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.echoTimer !== null) {
      window.clearInterval(this.echoTimer);
      this.echoTimer = null;
    }
  }

  public getTelemetry(): ClientRenderPacerTelemetry {
    const halfFramePeriodNs = Math.round(1_000_000_000 / (this.targetFrameHz * 2));
    return {
      running: this.running,
      targetFrameHz: this.targetFrameHz,
      halfFramePeriodNs,
      lastFrameDeltaNs: this.lastFrameDeltaNs,
      lastFrameDeltaPs: this.lastFrameDeltaNs * 1_000,
      instantJitterNs: this.instantJitterNs,
      smoothedJitterNs: this.smoothedJitterNs,
      smoothedJitterPs: this.smoothedJitterNs * 1_000,
      measuredFps: this.measuredFps,
      halfFramePhase: this.halfFramePhase,
      echoRttMs: this.echoRttMs,
      latestFnzIsoBeatCode: this.latestFnzIsoBeatCode,
      echoCount: this.echoCount,
    };
  }
}

export const subNanoRenderPacer = new SubNanoRenderPacer();

export function initSubNanoRenderPacer(): void {
  subNanoRenderPacer.start();
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__gaiaSubNanoRenderPacer = subNanoRenderPacer;
  }
}
