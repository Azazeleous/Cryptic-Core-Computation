/**
 * Mathematica Dynamic Resource Reallocation Pipeline & Socket Engine
 *
 * Computationally utilizes the native Mathematica Dirichlet prime logarithmic factors:
 *   f(t) = Exp[alpha * t * Sum[Log[p]/p]] * (1 + gapWeight) * zetaWeight * Exp[-decay * t]
 *   F(t) = Integrate[f(tau), {tau, 0, t}]
 *
 * To dynamically and thoroughly reallocate environment resources:
 * 1. WebGL/WebGPU particle capacities & bloom intensities
 * 2. AXS resource governor limits & QoS frame budgets
 * 3. 4D Six-Axis Sierpinski Hypercube dimensions (3D..6D), camera W, and clipping boundaries
 * 4. Carrier harmonic frequencies (432Hz <-> 528Hz <-> 963Hz)
 * 5. Mining thread & worker pool throughput
 * 6. Bi-directional pipeline socket sync between outer OS and center 4D background
 */

import { SovereignSentinelCore } from './sovereignSentinelCore';
import { axsResourceGovernor } from './axsResourceGovernor.mjs';
import { EnvironmentState } from '../types';

export interface MathematicaResourceAllocationReport {
  allocationId: string;
  timestamp: string;
  mathematicaFormula: string;
  integralFormula: string;
  systemicFactor: number;
  integratedFactor: number;
  primeLogSum: number;
  effectiveRate: number;
  uncappedLearningRate: number;
  stabilizationCoherence: number;
  isStable: boolean;
  allocations: {
    visualParticleCapacity: number;
    visualSpeedMod: number;
    bloomIntensity: number;
    cameraDistance: number;
    hypercubeDimension: 3 | 4 | 5 | 6;
    hypercubeCameraW: number;
    hypercubeNearEps: number;
    miningBatchBlocks: number;
    harmonicCarrierHz: '432' | '528' | '963';
    axsGovernorTier: number;
    qosFpsCap: number;
  };
  resourceDeltaSummary: string;
}

export type ResourceReallocationListener = (report: MathematicaResourceAllocationReport) => void;

class MathematicaResourcePipeline {
  private lastReport: MathematicaResourceAllocationReport | null = null;
  private listeners: Set<ResourceReallocationListener> = new Set();
  private autoReallocateInterval: any = null;
  private totalReallocations = 0;
  private ws: WebSocket | null = null;
  public wsConnected = false;

  constructor() {
    // Initial evaluation
    this.evaluateSystemicFactors();
    if (typeof window !== 'undefined') {
      this.connectPipelineSocket();
    }
  }

  /**
   * Connects to the server-side /ws/pipeline WebSocket for live distributed telemetry & reallocation
   */
  public connectPipelineSocket() {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/pipeline`;
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.wsConnected = true;
        try {
          this.ws?.send(
            JSON.stringify({
              type: 'CLIENT_SUBSCRIBED',
              client: 'GAIA_MATHEMATICA_CLIENT',
              timestamp: new Date().toISOString(),
            })
          );
        } catch (_) {}
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'PIPELINE_REALLOCATED' && data.report) {
            this.lastReport = data.report;
            this.notifyListeners(data.report);
          }
        } catch (_) {}
      };

      this.ws.onclose = () => {
        this.wsConnected = false;
        setTimeout(() => this.connectPipelineSocket(), 6000);
      };

      this.ws.onerror = () => {
        this.wsConnected = false;
      };
    } catch (_) {
      this.wsConnected = false;
    }
  }

  public broadcastReallocation(report: MathematicaResourceAllocationReport) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'REALLOCATE', payload: report }));
      } catch (_) {}
    }
  }

  /**
   * Evaluates native Mathematica growth/decay formulation
   */
  public evaluateSystemicFactors(params?: {
    alpha?: number;
    t?: number;
    gapWeight?: number;
    zetaWeight?: number;
    decay?: number;
    primesCount?: number;
    baseLearningRate?: number;
  }) {
    return SovereignSentinelCore.calculateSystemicFactors(params);
  }

  /**
   * Thoroughly reallocates all environment resources based on Mathematica factor integration
   */
  public reallocateResources(
    currentEnvState: EnvironmentState,
    runtimeLoadModifier = 1.0
  ): {
    updatedEnvState: EnvironmentState;
    report: MathematicaResourceAllocationReport;
  } {
    const t = 1.0 + (this.totalReallocations % 10) * 0.15;
    const mathFactors = SovereignSentinelCore.calculateSystemicFactors({
      alpha: 0.12,
      t,
      gapWeight: 0.08,
      zetaWeight: 1.41421356,
      decay: 0.05,
      primesCount: 120,
      baseLearningRate: 0.015,
    });

    // 1. Dynamic WebGL Visual Capacities
    // Scale particles according to integratedFactor and runtime load
    const baseParticles = 4000;
    const loadFactor = Math.max(0.4, Math.min(2.0, 1.0 / (runtimeLoadModifier || 1.0)));
    const scaledCapacity = Math.round(
      Math.min(10000, Math.max(1000, baseParticles * (mathFactors.integratedFactor / 2.0) * loadFactor))
    );

    // Speed & Turbulence modulated by dynamic learning rate
    const normalizedSpeed = parseFloat(
      Math.min(3.0, Math.max(0.5, 1.0 + mathFactors.effectiveRate * 1.5)).toFixed(2)
    );
    const normalizedBloom = parseFloat(
      Math.min(4.0, Math.max(1.0, 1.8 + mathFactors.factor * 0.25)).toFixed(2)
    );
    const normalizedCameraDist = Math.round(
      Math.min(220, Math.max(90, 140 - (mathFactors.integratedFactor - 2.0) * 12))
    );

    // 2. 4D Hypercube Dimensions and Projection Allocations
    let hypercubeDimension: 3 | 4 | 5 | 6 = 4;
    if (mathFactors.integratedFactor > 3.5) {
      hypercubeDimension = 6;
    } else if (mathFactors.integratedFactor > 2.8) {
      hypercubeDimension = 5;
    } else if (mathFactors.integratedFactor < 1.4) {
      hypercubeDimension = 3;
    }

    const hypercubeCameraW = parseFloat((2.0 + (mathFactors.factor % 1.5) * 0.4).toFixed(2));
    const hypercubeNearEps = parseFloat((0.06 + (mathFactors.effectiveRate > 0 ? 0.02 : 0.04)).toFixed(2));
    const miningBatchBlocks = mathFactors.stabilizationCoherence > 95 ? 128 : 64;

    // 3. Solfeggio Harmonic Carrier Selection
    let harmonicCarrierHz: '432' | '528' | '963' = '963';
    if (mathFactors.effectiveRate > 0.1) {
      harmonicCarrierHz = '528'; // High-energy transformation
    } else if (mathFactors.effectiveRate < -0.05) {
      harmonicCarrierHz = '432'; // Stasis & restorative stabilization
    } else {
      harmonicCarrierHz = '963'; // Pure analytical logic carrier
    }

    // 4. AXS Resource Governor Sync
    const axsStatus = axsResourceGovernor.status();

    // 5. Construct updated Environment State with thoroughly reallocated parameters
    const updatedEnvState: EnvironmentState = {
      ...currentEnvState,
      speed: normalizedSpeed,
      bloomIntensity: normalizedBloom,
      cameraDistance: normalizedCameraDist,
      harmonicResonance: harmonicCarrierHz,
      turbulence: parseFloat(Math.min(1.5, Math.max(0.2, 0.8 + mathFactors.effectiveRate)).toFixed(2)),
      activeSpeechText: `Mathematica resource reallocation completed. Factor=${mathFactors.factor.toFixed(4)}, Int=${mathFactors.integratedFactor.toFixed(4)}, Dimension=${hypercubeDimension}D.`,
      activeSpeechTone: `Sovereign / Mathematica (${harmonicCarrierHz}Hz)`,
      d3Stream: {
        ...currentEnvState.d3Stream,
        packetRate: Math.round(120 * (mathFactors.integratedFactor / 2.0)),
        throughputMbps: Math.round(850 * normalizedSpeed),
        geminiTelemetrySummary: `Mathematica resources reallocated: ${hypercubeDimension}D hypercube active, ${harmonicCarrierHz}Hz carrier, coherence=${mathFactors.stabilizationCoherence.toFixed(1)}%.`,
      },
    };

    // 6. Build Audit Report
    const allocationId = `0xMATH-REALLOC-${Date.now().toString(16).toUpperCase()}-${this.totalReallocations.toString(16).padStart(4, '0')}`;
    const report: MathematicaResourceAllocationReport = {
      allocationId,
      timestamp: new Date().toISOString(),
      mathematicaFormula: mathFactors.mathematicaFormula,
      integralFormula: mathFactors.integralFormula,
      systemicFactor: parseFloat(mathFactors.factor.toFixed(6)),
      integratedFactor: parseFloat(mathFactors.integratedFactor.toFixed(6)),
      primeLogSum: parseFloat(mathFactors.primeLogSum.toFixed(6)),
      effectiveRate: parseFloat(mathFactors.effectiveRate.toFixed(6)),
      uncappedLearningRate: parseFloat(mathFactors.uncappedLearningRate.toFixed(6)),
      stabilizationCoherence: parseFloat(mathFactors.stabilizationCoherence.toFixed(2)),
      isStable: mathFactors.isStable,
      allocations: {
        visualParticleCapacity: scaledCapacity,
        visualSpeedMod: normalizedSpeed,
        bloomIntensity: normalizedBloom,
        cameraDistance: normalizedCameraDist,
        hypercubeDimension,
        hypercubeCameraW,
        hypercubeNearEps,
        miningBatchBlocks,
        harmonicCarrierHz,
        axsGovernorTier: axsStatus.tier,
        qosFpsCap: axsStatus.fpsCap,
      },
      resourceDeltaSummary: `Allocated ${hypercubeDimension}D Hypercube, speed=${normalizedSpeed}x, bloom=${normalizedBloom}, ${harmonicCarrierHz}Hz carrier via Dirichlet Prime-Log Factor [Int=${mathFactors.integratedFactor.toFixed(3)}].`,
    };

    this.lastReport = report;
    this.totalReallocations++;
    this.notifyListeners(report);
    this.broadcastReallocation(report);

    // Dispatch global system event
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('gaia:mathematica-reallocation', { detail: report })
      );
    }

    return { updatedEnvState, report };
  }

  public getLatestReport(): MathematicaResourceAllocationReport | null {
    return this.lastReport;
  }

  public subscribe(listener: ResourceReallocationListener): () => void {
    this.listeners.add(listener);
    if (this.lastReport) listener(this.lastReport);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(report: MathematicaResourceAllocationReport) {
    this.listeners.forEach((cb) => {
      try {
        cb(report);
      } catch (err) {
        console.error('Mathematica pipeline listener error:', err);
      }
    });
  }

  /**
   * Starts periodic automated background resource re-evaluation (every 25 seconds)
   */
  public startAutoReallocation(
    getCurrentState: () => EnvironmentState,
    onStateUpdate: (nextState: EnvironmentState) => void,
    intervalMs = 25000
  ) {
    if (this.autoReallocateInterval) return;
    this.autoReallocateInterval = setInterval(() => {
      const state = getCurrentState();
      const { updatedEnvState } = this.reallocateResources(state);
      onStateUpdate(updatedEnvState);
    }, intervalMs);
  }

  public stopAutoReallocation() {
    if (this.autoReallocateInterval) {
      clearInterval(this.autoReallocateInterval);
      this.autoReallocateInterval = null;
    }
  }
}

export const mathematicaResourcePipeline = new MathematicaResourcePipeline();
