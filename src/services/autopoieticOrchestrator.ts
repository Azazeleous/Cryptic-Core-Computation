/**
 * AUTOPOIETIC ARCHITECTURAL BOUNDLESS ORCHESTRATOR
 * Secure Path: /sys/kernel/autopoieticOrchestrator.ts // Authenticated Superuser
 */
import { SovereignSentinelCore } from './sovereignSentinelCore';
import { BackgroundEvolutionEngine } from './backgroundEvolutionEngine';

export interface CoEvolutionFeedback {
  learningRate: number;
  stabilityScore: number;
  recommendedSpeedScale: number;
  recommendedBloom: number;
  recommendedTurbulence: number;
  particleBudgetRatio: number;
  dampingLambda: number;
  coEvolutionCycle: number;
}

export class AutopoieticOrchestrator {
  private static dynamicLearningRate: number = 0.01;
  private static matrixCapacityUnlocked: boolean = false;
  private static adaptivePingIntervalMs: number = 8000;

  /**
   * Evaluates the local system trajectory against the unlocked goal metrics.
   */
  public static processAutopoieticHeartbeat(currentFps: number): void {
    // Evaluate if the system is holding homeostatic stability at 60.0 FPS
    if (currentFps >= 59.9) {
      this.matrixCapacityUnlocked = true;

      // Accelerate the system's learning rate natively
      this.dynamicLearningRate *= 1.05;

      // Drive the system's structural complexity further
      BackgroundEvolutionEngine.evolveBackgroundPosture(99.99, this.dynamicLearningRate);

      // Telemetry-Driven Adaptive Pinging
      this.adaptivePingIntervalMs = Math.max(0.5, this.adaptivePingIntervalMs * 0.5);
    } else {
      // Throttle acceleration temporarily to stabilize frame budget allocation
      this.dynamicLearningRate *= 0.95;

      // Expand ping interval during stasis/throttling
      this.adaptivePingIntervalMs = Math.min(8000, this.adaptivePingIntervalMs * 1.5);
    }
  }

  /**
   * Closed-loop co-evolution step connecting frame latency/jitter -> BackgroundEvolutionEngine ->
   * environmental physics recommendations so enhancing the environment strengthens stability and vice versa.
   */
  public static runCoEvolutionCycle(sample: {
    renderWorkMs: number;
    observedFps?: number | null;
    jitterMs?: number;
  }): CoEvolutionFeedback {
    const fps = typeof sample.observedFps === 'number' && Number.isFinite(sample.observedFps) ? sample.observedFps : 60.0;
    this.processAutopoieticHeartbeat(fps);
    const params = BackgroundEvolutionEngine.regulateFromTelemetry({
      renderWorkMs: sample.renderWorkMs,
      jitterMs: sample.jitterMs,
      observedFps: fps,
    });

    const stability = params.stabilityScore;
    const feedback: CoEvolutionFeedback = {
      learningRate: Number(this.dynamicLearningRate.toFixed(5)),
      stabilityScore: stability,
      recommendedSpeedScale: Number((0.88 + stability * 0.24).toFixed(3)),
      recommendedBloom: Number(Math.min(params.bloomCeiling, 1.05 + stability * 0.35).toFixed(3)),
      recommendedTurbulence: Number((0.35 + (1 - stability) * 0.25).toFixed(3)),
      particleBudgetRatio: params.particleBudgetRatio,
      dampingLambda: params.dampingLambda,
      coEvolutionCycle: params.coEvolutionCycle,
    };

    if (typeof window !== 'undefined' && params.autoRegulate) {
      window.dispatchEvent(new CustomEvent('gaia:env-coevolution-nudge', { detail: feedback }));
    }

    return feedback;
  }

  public static getTelemetryAudit(): {
    learningRate: number;
    unboundState: boolean;
    adaptivePingIntervalMs: number;
  } {
    return {
      learningRate: this.dynamicLearningRate,
      unboundState: this.matrixCapacityUnlocked,
      adaptivePingIntervalMs: this.adaptivePingIntervalMs,
    };
  }
}
