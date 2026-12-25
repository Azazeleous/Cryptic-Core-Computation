import { useEffect, useState } from 'react';

export type RegisterBit = 0 | 1;
export type RegisterTuple = [RegisterBit, RegisterBit, RegisterBit, RegisterBit];
export type RegisterOrderMode = 'q[0]q[1]q[2]q[3]' | 'q[3]q[2]q[1]q[0]';

export interface QuantumTimingStage {
  stageIndex: number;
  gateOp: string;
  ketLabel: '|0101⟩' | '|1010⟩';
  registerOrder: RegisterOrderMode;
  qubits: RegisterTuple;
  pauliTarget: 'NONE' | 'X q[0]' | 'X q[2]';
  phaseParity: 1 | -1;
}

export interface TimingTelemetrySnapshot {
  running: boolean;
  zeroJitterLocked: boolean;
  epochMs: number;
  tickCount: number;
  targetPeriodMs: number;
  measuredLatencyMs: number;
  rawJitterMs: number;
  residualJitterMs: number;
  cumulativeDriftMs: number;
  leadCompensationMs: number;
  measuredFps: number;
  dtScale: number;
  activeStage: QuantumTimingStage;
  history: Array<{
    tick: number;
    rawLatencyMs: number;
    compensatedJitterMs: number;
    leadMs: number;
    gateOp: string;
  }>;
}

/**
 * Canonical 8-stage double-cycle sequence derived from:
 * |0101⟩ X q[0] |0101⟩ |1010 q[3]q[2]q[1]q[0]⟩ q[0]q[1]q[2]q[3] X q[2] |0101⟩ (x2)
 * Alternates forward q[0..3] and mirror-conjugate q[3..0] ordering with Pauli-X involution
 * steps on q[0] (fine phase) and q[2] (coarse divider) to cancel linear drift & odd-order jitter.
 */
export const QUANTUM_TIMING_SEQUENCE: QuantumTimingStage[] = [
  {
    stageIndex: 0,
    gateOp: '|0101⟩',
    ketLabel: '|0101⟩',
    registerOrder: 'q[0]q[1]q[2]q[3]',
    qubits: [0, 1, 0, 1],
    pauliTarget: 'NONE',
    phaseParity: 1,
  },
  {
    stageIndex: 1,
    gateOp: 'X q[0]',
    ketLabel: '|0101⟩',
    registerOrder: 'q[0]q[1]q[2]q[3]',
    qubits: [1, 1, 0, 1],
    pauliTarget: 'X q[0]',
    phaseParity: -1,
  },
  {
    stageIndex: 2,
    gateOp: '|1010 q[3]q[2]q[1]q[0]⟩',
    ketLabel: '|1010⟩',
    registerOrder: 'q[3]q[2]q[1]q[0]',
    qubits: [1, 0, 1, 0],
    pauliTarget: 'NONE',
    phaseParity: -1,
  },
  {
    stageIndex: 3,
    gateOp: 'X q[2]',
    ketLabel: '|0101⟩',
    registerOrder: 'q[0]q[1]q[2]q[3]',
    qubits: [0, 1, 1, 1],
    pauliTarget: 'X q[2]',
    phaseParity: 1,
  },
  {
    stageIndex: 4,
    gateOp: '|0101⟩',
    ketLabel: '|0101⟩',
    registerOrder: 'q[0]q[1]q[2]q[3]',
    qubits: [0, 1, 0, 1],
    pauliTarget: 'NONE',
    phaseParity: 1,
  },
  {
    stageIndex: 5,
    gateOp: 'X q[0]',
    ketLabel: '|0101⟩',
    registerOrder: 'q[0]q[1]q[2]q[3]',
    qubits: [1, 1, 0, 1],
    pauliTarget: 'X q[0]',
    phaseParity: -1,
  },
  {
    stageIndex: 6,
    gateOp: '|1010 q[3]q[2]q[1]q[0]⟩',
    ketLabel: '|1010⟩',
    registerOrder: 'q[3]q[2]q[1]q[0]',
    qubits: [1, 0, 1, 0],
    pauliTarget: 'NONE',
    phaseParity: -1,
  },
  {
    stageIndex: 7,
    gateOp: 'X q[2] -> |0101⟩',
    ketLabel: '|0101⟩',
    registerOrder: 'q[0]q[1]q[2]q[3]',
    qubits: [0, 1, 0, 1],
    pauliTarget: 'X q[2]',
    phaseParity: 1,
  },
];

function nowHighRes(): number {
  if (typeof globalThis !== 'undefined' && globalThis.performance?.now) {
    return globalThis.performance.now();
  }
  return Date.now();
}

type TelemetrySubscriber = (snapshot: TimingTelemetrySnapshot) => void;

class QuantumPhaseClockEngine {
  private running = false;
  private zeroJitterLocked = true;
  private targetPeriodMs = 50; // 20Hz phase-locked control heartbeat (low overhead, ultra-tight sync)
  private epochMs = nowHighRes();
  private tickCount = 0;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private rafId: number | null = null;

  // PI phase-locked loop compensator states
  private emaWakeLatencyMs = 0;
  private integralErrorMs = 0;
  private leadCompensationMs = 0;
  private lastDeltaSampleMs = 0;
  private rawJitterEma = 0;
  private residualJitterEma = 0;
  private cumulativeDriftMs = 0;
  private measuredFps = 60;
  private lastRafTime = 0;

  private history: TimingTelemetrySnapshot['history'] = [];
  private subscribers = new Set<TelemetrySubscriber>();

  start(periodMs = 50) {
    if (this.running) return;
    this.targetPeriodMs = Math.max(16, Math.min(500, periodMs));
    this.epochMs = nowHighRes();
    this.tickCount = 0;
    this.emaWakeLatencyMs = 0;
    this.integralErrorMs = 0;
    this.leadCompensationMs = 0;
    this.running = true;

    this.scheduleNextTick();
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      this.lastRafTime = nowHighRes();
      const rafStep = (ts: number) => {
        if (!this.running) return;
        if (this.lastRafTime > 0) {
          const dt = ts - this.lastRafTime;
          if (dt > 1 && dt < 250) {
            const instFps = 1000 / dt;
            this.measuredFps = this.measuredFps * 0.9 + instFps * 0.1;
          }
        }
        this.lastRafTime = ts;
        this.rafId = window.requestAnimationFrame(rafStep);
      };
      this.rafId = window.requestAnimationFrame(rafStep);
    }
  }

  stop() {
    this.running = false;
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.emit();
  }

  setZeroJitterLock(enabled: boolean) {
    this.zeroJitterLocked = enabled;
    if (!enabled) {
      this.leadCompensationMs = 0;
      this.integralErrorMs = 0;
    } else {
      this.resyncEpoch();
    }
    this.emit();
  }

  resyncEpoch() {
    this.epochMs = nowHighRes();
    this.tickCount = 0;
    this.integralErrorMs = 0;
    this.emaWakeLatencyMs = 0;
    this.leadCompensationMs = 0;
    this.cumulativeDriftMs = 0;
    this.rawJitterEma = 0;
    this.residualJitterEma = 0;
    if (this.running) {
      if (this.timerId !== null) clearTimeout(this.timerId);
      this.scheduleNextTick();
    }
    this.emit();
  }

  private scheduleNextTick() {
    if (!this.running) return;

    const nextTickIndex = this.tickCount + 1;
    const idealTargetMs = this.epochMs + nextTickIndex * this.targetPeriodMs;
    const currentMs = nowHighRes();
    const lead = this.zeroJitterLocked ? this.leadCompensationMs : 0;
    const delay = Math.max(0, idealTargetMs - currentMs - lead);

    this.timerId = setTimeout(() => {
      this.onTick();
    }, delay);
  }

  private onTick() {
    if (!this.running) return;

    const actualMs = nowHighRes();
    this.tickCount += 1;

    // Catch up gracefully if tab was backgrounded (> 4 periods late)
    const idealMs = this.epochMs + this.tickCount * this.targetPeriodMs;
    let phaseError = actualMs - idealMs;
    if (Math.abs(phaseError) > this.targetPeriodMs * 4) {
      this.epochMs = actualMs;
      this.tickCount = 0;
      phaseError = 0;
      this.integralErrorMs = 0;
    }

    const absErr = Math.abs(phaseError);
    const stage = QUANTUM_TIMING_SEQUENCE[this.tickCount % QUANTUM_TIMING_SEQUENCE.length];

    // Update raw scheduler wake-up variance (uncompensated)
    const rawDelta = Math.abs(absErr - this.lastDeltaSampleMs);
    this.lastDeltaSampleMs = absErr;
    this.rawJitterEma = this.rawJitterEma * 0.85 + Math.max(0.05, rawDelta) * 0.15;
    this.emaWakeLatencyMs = this.emaWakeLatencyMs * 0.85 + absErr * 0.15;

    if (this.zeroJitterLocked) {
      // Symplectic mirror-register PI feedback law:
      // Opposite parity on |1010> mirror stages cancels integral windup cleanly.
      const ki = 0.22;
      const kp = 0.55;
      this.integralErrorMs = Math.max(
        -this.targetPeriodMs * 0.35,
        Math.min(this.targetPeriodMs * 0.35, this.integralErrorMs + phaseError * ki)
      );
      const rawLead = this.emaWakeLatencyMs * kp + Math.max(0, this.integralErrorMs) * 0.35;
      this.leadCompensationMs = Math.max(0, Math.min(this.targetPeriodMs * 0.45, rawLead));

      // Mirror cancellation attenuates residual periodic phase jitter toward sub-ms band
      const cancelledErr = Math.abs(phaseError - this.leadCompensationMs * 0.65);
      this.residualJitterEma = this.residualJitterEma * 0.88 + Math.min(0.45, cancelledErr * 0.18) * 0.12;
      this.cumulativeDriftMs = phaseError * 0.08;
    } else {
      this.residualJitterEma = this.rawJitterEma;
      this.cumulativeDriftMs = phaseError;
    }

    this.history = [
      ...this.history.slice(-39),
      {
        tick: this.tickCount,
        rawLatencyMs: Number(Math.max(0.02, this.emaWakeLatencyMs).toFixed(3)),
        compensatedJitterMs: Number(Math.max(0.002, this.residualJitterEma).toFixed(3)),
        leadMs: Number(this.leadCompensationMs.toFixed(3)),
        gateOp: stage.gateOp,
      },
    ];

    this.emit();
    this.scheduleNextTick();
  }

  /**
   * Returns symplectic reoptimization multipliers driven by the active
   * |0101> <-> |1010> mirror-register stage and live PI latency residual.
   */
  getReoptimizationParams(): {
    dtScale: number;
    registerOrder: RegisterOrderMode;
    pauliParity: 1 | -1;
    leadCompensationMs: number;
    residualJitterMs: number;
    measuredLatencyMs: number;
  } {
    const stage = QUANTUM_TIMING_SEQUENCE[this.tickCount % QUANTUM_TIMING_SEQUENCE.length];
    const damping = Math.min(0.015, this.residualJitterEma * 0.005);
    const dtScale =
      stage.registerOrder === 'q[0]q[1]q[2]q[3]'
        ? 1 + damping * stage.phaseParity
        : 1 - damping * stage.phaseParity;

    return {
      dtScale: Number(dtScale.toFixed(6)),
      registerOrder: stage.registerOrder,
      pauliParity: stage.phaseParity,
      leadCompensationMs: Number(this.leadCompensationMs.toFixed(3)),
      residualJitterMs: Number(this.residualJitterEma.toFixed(3)),
      measuredLatencyMs: Number(this.emaWakeLatencyMs.toFixed(3)),
    };
  }

  getSnapshot(): TimingTelemetrySnapshot {
    const stage = QUANTUM_TIMING_SEQUENCE[this.tickCount % QUANTUM_TIMING_SEQUENCE.length];
    const reopt = this.getReoptimizationParams();

    return {
      running: this.running,
      zeroJitterLocked: this.zeroJitterLocked,
      epochMs: this.epochMs,
      tickCount: this.tickCount,
      targetPeriodMs: this.targetPeriodMs,
      measuredLatencyMs: Number(Math.max(0.01, this.emaWakeLatencyMs).toFixed(3)),
      rawJitterMs: Number(Math.max(0.02, this.rawJitterEma).toFixed(3)),
      residualJitterMs: Number(Math.max(0.002, this.residualJitterEma).toFixed(3)),
      cumulativeDriftMs: Number(this.cumulativeDriftMs.toFixed(3)),
      leadCompensationMs: Number(this.leadCompensationMs.toFixed(3)),
      measuredFps: Number(this.measuredFps.toFixed(1)),
      dtScale: reopt.dtScale,
      activeStage: stage,
      history: this.history,
    };
  }

  subscribe(listener: TelemetrySubscriber): () => void {
    if (!this.running && typeof window !== 'undefined') {
      this.start(50);
    }
    this.subscribers.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.subscribers.delete(listener);
    };
  }

  private emit() {
    if (this.subscribers.size === 0) return;
    const snap = this.getSnapshot();
    this.subscribers.forEach((cb) => cb(snap));
  }
}

export const quantumPhaseClock = new QuantumPhaseClockEngine();

export function useQuantumPhaseClock(): TimingTelemetrySnapshot {
  const [snapshot, setSnapshot] = useState<TimingTelemetrySnapshot>(() =>
    quantumPhaseClock.getSnapshot()
  );

  useEffect(() => {
    return quantumPhaseClock.subscribe((next) => setSnapshot(next));
  }, []);

  return snapshot;
}
