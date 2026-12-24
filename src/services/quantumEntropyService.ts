/**
 * Quantum Entropy & Deformable Background Resonance Pipeline Service
 *
 * Maps real-time system entropy values (jitter latency, packet loss, Shannon entropy,
 * entropy variance σ², phase jitter, and von Neumann coherence) directly into:
 *   1. Geometric distortion parameters for the 3D Mathematical Resonance background mesh
 *   2. The 'Entropy Distortion' 3D background particle system in VisualRenderer3D
 *
 * Unified with the Mathematica Dirichlet prime-log resource allocation pipeline:
 *   - Dirichlet factor f(t) and integral F(t)
 *   - Solfeggio harmonic carriers (432Hz / 528Hz / 963Hz)
 *   - Riemannian curvature metric perturbation κ(x,y)
 *   - Phase jitter σ_φ, Shannon information entropy H, and rolling entropy variance σ²_H
 */

import { EnvironmentState } from '../types';
import { mathematicaResourcePipeline, MathematicaResourceAllocationReport } from './mathematicaResourcePipeline';

export interface QuantumEntropyMetrics {
  jitterMs: number;
  packetLossPct: number;
  shannonEntropy: number; // in bits (0.00 - 8.00)
  vonNeumannEntropy: number; // 0.0 - 1.0
  coherencePct: number; // 0.0 - 100.0%
  phaseJitterRad: number; // radians (0 - 2π)
  distortionAmplitude: number; // geometric vertex displacement scalar (1.0 - 38.0)
  curvatureDistortion: number; // Riemannian sectional curvature κ (0.05 - 1.80)
  entropyVariance: number; // rolling variance σ² of real-time entropy samples
  entropyStdDev: number; // standard deviation σ = sqrt(σ²)
  entropyDistortionIntensity: number; // normalized [0.0 - 1.0] driver for the 3D Entropy Distortion particle system
  entropyDistortionEnabled: boolean; // whether the 3D Entropy Distortion particle field is enabled
  entropySensitivity: number; // user gain multiplier (0.25 - 2.5)
  varianceSurgeLevel: number; // decaying stochastic variance surge [0.0 - 1.0]
  harmonicCarrierHz: '432' | '528' | '963';
  dirichletFactor: number;
  integratedFactor: number;
  spectralDecoherence: boolean;
  resonanceModeActive: boolean;
  unifiedPipelineStatus: 'LOCKED' | 'RESONATING' | 'CONVERGING' | 'DECOHERED';
  timestamp: string;
}

export type QuantumEntropyListener = (metrics: QuantumEntropyMetrics) => void;

const VARIANCE_WINDOW_SIZE = 48;
const SAMPLE_INTERVAL_MS = 100;

class QuantumEntropyService {
  private currentMetrics: QuantumEntropyMetrics;
  private listeners: Set<QuantumEntropyListener> = new Set();
  private unsubscribePipeline: (() => void) | null = null;

  // Rolling history of real-time entropy observations for statistical variance σ²
  private entropyHistory: number[] = [];
  private lastSampleTimeMs = 0;
  private lastFrameTimeMs = 0;
  private frameDeltaJitterEma = 0;

  // Entropy Distortion particle system controls & decaying surge state
  private entropyDistortionEnabled = true;
  private entropySensitivity = 1.0;
  private varianceSurgeLevel = 0;
  private lastSurgeUpdateMs = 0;

  constructor() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.lastSampleTimeMs = now;
    this.lastFrameTimeMs = now;
    this.lastSurgeUpdateMs = now;
    this.currentMetrics = this.computeMetrics(12.4, 0.42, false);

    // Link with Mathematica pipeline for unified rendering parameters
    if (typeof window !== 'undefined') {
      const unsub = mathematicaResourcePipeline.subscribe((report: MathematicaResourceAllocationReport) => {
        this.onMathematicaReport(report);
      });
      this.unsubscribePipeline = () => {
        unsub();
      };
    }
  }

  private onMathematicaReport(report: MathematicaResourceAllocationReport) {
    this.currentMetrics = {
      ...this.currentMetrics,
      dirichletFactor: report.systemicFactor,
      integratedFactor: report.integratedFactor,
      harmonicCarrierHz: report.allocations.harmonicCarrierHz,
      distortionAmplitude: this.computeDistortionAmplitude(
        this.currentMetrics.jitterMs,
        this.currentMetrics.packetLossPct,
        this.currentMetrics.shannonEntropy,
        report.systemicFactor
      ),
    };
    this.notifyListeners();
  }

  /**
   * Computes Shannon Information Entropy H(X) from system latency distribution
   * H = -Sum[p_i * Log2[p_i]]
   */
  public computeShannonEntropy(jitterMs: number, packetLossPct: number): number {
    // Generate probability distribution across 8 quantum entropy state bins
    const p: number[] = new Array(8).fill(0);
    const normalizedJitter = Math.min(1.0, Math.max(0, jitterMs) / 50.0);
    const normalizedLoss = Math.min(1.0, Math.max(0, packetLossPct) / 15.0);

    let sum = 0;
    for (let i = 0; i < 8; i++) {
      const x = i / 7;
      // Probability mass with dual Gaussian peaks modulated by jitter & loss
      const peak1 = Math.exp(-Math.pow(x - normalizedJitter, 2) / 0.12);
      const peak2 = Math.exp(-Math.pow(x - normalizedLoss, 2) / 0.18) * (packetLossPct > 0 ? 0.6 : 0.1);
      const val = Math.max(0.001, peak1 + peak2 + 0.05);
      p[i] = val;
      sum += val;
    }

    // Normalize and compute Shannon entropy in bits
    let entropy = 0;
    for (let i = 0; i < 8; i++) {
      const prob = p[i] / sum;
      if (prob > 0) {
        entropy -= prob * Math.log2(prob);
      }
    }

    return parseFloat(Math.min(8.0, Math.max(0.5, entropy * 1.8)).toFixed(3));
  }

  /**
   * Computes von Neumann Quantum Entropy S(ρ) = -Tr(ρ ln ρ)
   */
  public computeVonNeumannEntropy(shannonBits: number, packetLossPct: number): number {
    const mixedness = Math.min(1.0, (shannonBits / 5.0) * 0.7 + (packetLossPct / 15.0) * 0.3);
    const p1 = 0.5 + 0.5 * Math.sqrt(Math.max(0, 1 - mixedness * mixedness));
    const p2 = 1.0 - p1;
    let s = 0;
    if (p1 > 0.0001) s -= p1 * Math.log(p1);
    if (p2 > 0.0001) s -= p2 * Math.log(p2);
    return parseFloat(Math.min(1.0, Math.max(0.0, s / Math.LN2)).toFixed(3));
  }

  /**
   * Computes rolling statistical variance σ² and standard deviation σ over a sample window
   */
  public computeSampleVariance(samples: number[]): { variance: number; stdDev: number } {
    if (samples.length < 2) {
      return { variance: 0, stdDev: 0 };
    }
    let mean = 0;
    for (let i = 0; i < samples.length; i++) {
      mean += samples[i];
    }
    mean /= samples.length;

    let sqSum = 0;
    for (let i = 0; i < samples.length; i++) {
      const diff = samples[i] - mean;
      sqSum += diff * diff;
    }
    const variance = sqSum / samples.length;
    return {
      variance: parseFloat(variance.toFixed(4)),
      stdDev: parseFloat(Math.sqrt(variance).toFixed(4)),
    };
  }

  /**
   * Maps statistical entropy variance, live system jitter/loss, and sensitivity gain into
   * a normalized [0.0, 1.0] intensity scalar that drives the 3D Entropy Distortion particle field.
   */
  public computeDistortionIntensity(
    entropyVariance: number,
    shannonEntropy: number,
    jitterMs: number,
    packetLossPct: number,
    sensitivity = 1.0,
    surgeLevel = 0
  ): number {
    // Variance term saturates smoothly via tanh-like curve so both subtle fluctuations
    // and large variance spikes register visibly without harsh clipping.
    const varianceComponent = Math.min(1.0, Math.sqrt(Math.max(0, entropyVariance) * 3.8));
    const jitterComponent = Math.min(1.0, Math.max(0, jitterMs) / 45.0) * 0.35;
    const lossComponent = Math.min(1.0, Math.max(0, packetLossPct) / 12.0) * 0.32;
    const entropyBias = Math.max(0, (shannonEntropy - 2.2) / 5.8) * 0.22;
    const raw = (varianceComponent * 0.72 + jitterComponent + lossComponent + entropyBias + surgeLevel * 0.55) * sensitivity;
    return parseFloat(Math.max(0.04, Math.min(1.0, raw)).toFixed(4));
  }

  /**
   * Computes the geometric distortion amplitude for the 3D background mesh
   */
  private computeDistortionAmplitude(
    jitterMs: number,
    packetLossPct: number,
    shannonEntropy: number,
    dirichletFactor = 2.0
  ): number {
    const baseAmp = 3.5;
    const jitterWeight = jitterMs * 0.28;
    const packetLossWeight = packetLossPct * 0.95;
    const entropyWeight = shannonEntropy * 1.45;
    const dirichletScale = dirichletFactor / 2.0;

    const amplitude = (baseAmp + jitterWeight + packetLossWeight + entropyWeight) * dirichletScale;
    return parseFloat(Math.min(38.0, Math.max(1.5, amplitude)).toFixed(2));
  }

  /**
   * Records a real-time entropy sample into the rolling variance window,
   * incorporating measured browser frame-timing micro-jitter and active surge oscillation.
   */
  private recordEntropySample(baseShannon: number, jitterMs: number, packetLossPct: number, nowMs: number) {
    // Decay any active variance surge smoothly over ~5 seconds
    const dtSec = Math.max(0, Math.min(0.5, (nowMs - this.lastSurgeUpdateMs) / 1000));
    this.lastSurgeUpdateMs = nowMs;
    if (this.varianceSurgeLevel > 0.001) {
      this.varianceSurgeLevel = Math.max(0, this.varianceSurgeLevel * Math.exp(-dtSec * 0.42));
    } else {
      this.varianceSurgeLevel = 0;
    }

    // Track real frame-interval micro-jitter (deviation from nominal 16.67ms frame cadence)
    const frameDt = nowMs - this.lastFrameTimeMs;
    this.lastFrameTimeMs = nowMs;
    if (frameDt > 0 && frameDt < 250) {
      const timingDeviation = Math.abs(frameDt - 16.67) / 16.67;
      this.frameDeltaJitterEma = this.frameDeltaJitterEma * 0.85 + Math.min(1.5, timingDeviation) * 0.15;
    }

    if (nowMs - this.lastSampleTimeMs >= SAMPLE_INTERVAL_MS || this.entropyHistory.length < 4) {
      this.lastSampleTimeMs = nowMs;
      // Combine base Shannon entropy with real timing micro-jitter + system jitter/loss stochasticity
      const timeSec = nowMs * 0.001;
      const systemDispersion =
        (jitterMs / 50.0) * 0.45 +
        (packetLossPct / 15.0) * 0.55 +
        this.frameDeltaJitterEma * 0.12 +
        this.varianceSurgeLevel * 1.35;
      const fluctuation =
        (Math.sin(timeSec * 3.7) * 0.52 +
          Math.cos(timeSec * 7.3 + jitterMs * 0.1) * 0.33 +
          (Math.random() - 0.5) * 0.65) *
        systemDispersion;
      const observedEntropy = Math.max(0.5, Math.min(8.0, baseShannon + fluctuation));

      this.entropyHistory.push(observedEntropy);
      if (this.entropyHistory.length > VARIANCE_WINDOW_SIZE) {
        this.entropyHistory.shift();
      }
    }
  }

  /**
   * Full calculation of metrics from current system states
   */
  public computeMetrics(
    jitterMs: number,
    packetLossPct: number,
    resonanceModeActive: boolean,
    nowMs?: number
  ): QuantumEntropyMetrics {
    const tNow = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const mathReport = mathematicaResourcePipeline.getLatestReport();
    const dirichletFactor = mathReport ? mathReport.systemicFactor : 2.04;
    const integratedFactor = mathReport ? mathReport.integratedFactor : 2.18;
    const harmonicCarrierHz = mathReport ? mathReport.allocations.harmonicCarrierHz : '963';

    const effectiveJitter = jitterMs + this.varianceSurgeLevel * 22.0;
    const effectiveLoss = packetLossPct + this.varianceSurgeLevel * 4.5;

    const shannonEntropy = this.computeShannonEntropy(effectiveJitter, effectiveLoss);
    this.recordEntropySample(shannonEntropy, effectiveJitter, effectiveLoss, tNow);

    const { variance: entropyVariance, stdDev: entropyStdDev } = this.computeSampleVariance(this.entropyHistory);
    const entropyDistortionIntensity = this.computeDistortionIntensity(
      entropyVariance,
      shannonEntropy,
      effectiveJitter,
      effectiveLoss,
      this.entropySensitivity,
      this.varianceSurgeLevel
    );

    const vonNeumannEntropy = this.computeVonNeumannEntropy(shannonEntropy, effectiveLoss);
    const coherencePct = parseFloat(
      Math.max(0, Math.min(100, 100 - (effectiveLoss * 5.5 + effectiveJitter * 0.65))).toFixed(1)
    );
    const phaseJitterRad = parseFloat(
      ((Math.min(50, effectiveJitter) / 50.0) * Math.PI * 1.5).toFixed(3)
    );
    const distortionAmplitude = this.computeDistortionAmplitude(
      effectiveJitter,
      effectiveLoss,
      shannonEntropy,
      dirichletFactor
    );
    const curvatureDistortion = parseFloat(
      (
        0.08 +
        (effectiveJitter / 50.0) * 0.35 +
        (effectiveLoss / 15.0) * 0.45 +
        (shannonEntropy / 8.0) * 0.3 +
        entropyStdDev * 0.25
      ).toFixed(3)
    );

    const spectralDecoherence = effectiveLoss > 4.5 || effectiveJitter > 35 || entropyVariance > 0.65;

    let unifiedPipelineStatus: QuantumEntropyMetrics['unifiedPipelineStatus'] = 'LOCKED';
    if (spectralDecoherence) {
      unifiedPipelineStatus = 'DECOHERED';
    } else if (resonanceModeActive) {
      unifiedPipelineStatus = 'RESONATING';
    } else if (coherencePct > 85) {
      unifiedPipelineStatus = 'CONVERGING';
    }

    return {
      jitterMs: parseFloat(effectiveJitter.toFixed(2)),
      packetLossPct: parseFloat(effectiveLoss.toFixed(2)),
      shannonEntropy,
      vonNeumannEntropy,
      coherencePct,
      phaseJitterRad,
      distortionAmplitude,
      curvatureDistortion,
      entropyVariance,
      entropyStdDev,
      entropyDistortionIntensity,
      entropyDistortionEnabled: this.entropyDistortionEnabled,
      entropySensitivity: this.entropySensitivity,
      varianceSurgeLevel: parseFloat(this.varianceSurgeLevel.toFixed(3)),
      harmonicCarrierHz,
      dirichletFactor,
      integratedFactor,
      spectralDecoherence,
      resonanceModeActive,
      unifiedPipelineStatus,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Updates state from real-time EnvironmentState (called from QuantumEntropyPanel or render loop)
   */
  public updateFromEnv(envState: EnvironmentState, emitEvent = false): QuantumEntropyMetrics {
    const jitterMs = envState.d3Stream?.jitterMs ?? 12.0;
    const packetLossPct = envState.d3Stream?.packetLossPct ?? 0.5;
    const resonanceModeActive = envState.topology === 'mathematical_resonance';

    this.currentMetrics = this.computeMetrics(jitterMs, packetLossPct, resonanceModeActive);
    if (emitEvent) {
      this.notifyListeners();
    }
    return this.currentMetrics;
  }

  public setEntropyDistortionEnabled(enabled: boolean) {
    this.entropyDistortionEnabled = enabled;
    this.currentMetrics = {
      ...this.currentMetrics,
      entropyDistortionEnabled: enabled,
    };
    this.notifyListeners();
  }

  public setEntropySensitivity(multiplier: number) {
    const clamped = Math.max(0.25, Math.min(2.5, Number(multiplier) || 1.0));
    this.entropySensitivity = parseFloat(clamped.toFixed(2));
    this.currentMetrics = {
      ...this.currentMetrics,
      entropySensitivity: this.entropySensitivity,
      entropyDistortionIntensity: this.computeDistortionIntensity(
        this.currentMetrics.entropyVariance,
        this.currentMetrics.shannonEntropy,
        this.currentMetrics.jitterMs,
        this.currentMetrics.packetLossPct,
        this.entropySensitivity,
        this.varianceSurgeLevel
      ),
    };
    this.notifyListeners();
  }

  /**
   * Injects a decaying stochastic entropy variance burst so operators can immediately
   * observe and stress-test the 'Entropy Distortion' 3D particle system.
   */
  public injectEntropyVariancePulse(strength = 0.95) {
    const s = Math.max(0.2, Math.min(1.0, strength));
    this.varianceSurgeLevel = Math.min(1.0, Math.max(this.varianceSurgeLevel, s));
    this.lastSurgeUpdateMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Seed contrasting samples into the rolling window so σ² climbs immediately
    const base = this.currentMetrics.shannonEntropy;
    this.entropyHistory.push(Math.min(8.0, base + 1.8 * s), Math.max(0.5, base - 1.5 * s));
    while (this.entropyHistory.length > VARIANCE_WINDOW_SIZE) {
      this.entropyHistory.shift();
    }
    this.currentMetrics = this.computeMetrics(
      this.currentMetrics.jitterMs,
      this.currentMetrics.packetLossPct,
      this.currentMetrics.resonanceModeActive
    );
    this.notifyListeners();
  }

  /**
   * Pure displacement kernel for a single particle in the 'Entropy Distortion' 3D field.
   * Combines laminar orbit with curl-like vortex torsion, radial phase-jitter shear, and
   * high-frequency variance shudder that scales nonlinearly with entropyDistortionIntensity.
   */
  public computeParticleDistortionOffset(
    bx: number,
    by: number,
    bz: number,
    phaseSeed: number,
    t: number,
    intensity: number,
    phaseJitterRad: number
  ): { dx: number; dy: number; dz: number } {
    const clamped = Math.max(0, Math.min(1.0, intensity));
    const energy = clamped * clamped * 0.65 + clamped * 0.35; // gentle at low variance, dramatic at high variance
    const freq = 1.2 + clamped * 4.2;
    const swirlAngle = energy * 2.4 * Math.sin(t * (0.9 + clamped * 1.8) + phaseSeed + phaseJitterRad);

    // Curl-like shear vortex around Y/Z coupled axes
    const cosA = Math.cos(swirlAngle);
    const sinA = Math.sin(swirlAngle);
    const rx = bx * cosA - bz * sinA - bx;
    const rz = bx * sinA + bz * cosA - bz;

    // Radial fracture ripple & micro-shudder proportional to variance
    const radialScale = energy * 26.0;
    const rippleX = Math.sin(by * 0.045 + t * freq + phaseSeed) * radialScale;
    const rippleY = Math.cos(bx * 0.045 - t * freq * 1.15 + phaseSeed * 1.3 + phaseJitterRad) * radialScale;
    const rippleZ = Math.sin((bx - by) * 0.038 + t * freq * 0.85 + phaseSeed * 0.7) * radialScale;

    return {
      dx: rx * 0.55 + rippleX,
      dy: rippleY,
      dz: rz * 0.55 + rippleZ,
    };
  }

  /**
   * Evaluates vertex normal displacement Δz(x, y, t) on the background deformable mesh
   */
  public calculateMeshDeformation(
    x: number,
    y: number,
    t: number,
    metrics?: QuantumEntropyMetrics
  ): number {
    const m = metrics || this.currentMetrics;
    const kx = 0.045;
    const ky = 0.045;
    const phase = m.phaseJitterRad;
    const kappa = m.curvatureDistortion;
    const r = Math.sqrt(x * x + y * y);

    // 1. Primary harmonic wave interference
    const wave1 = Math.sin(kx * x + t * 1.8 + phase) * Math.cos(ky * y - t * 1.4);

    // 2. Curvature perturbation ripple (Riemannian κ)
    const wave2 = 0.45 * Math.sin(kx * 1.8 * x * kappa - t * 2.2) * Math.cos(ky * 1.8 * y * kappa + t);

    // 3. Shannon entropy radial wave packet
    const wave3 = 0.38 * Math.sin(r * 0.075 - t * 3.0 + phase) * (m.shannonEntropy / 4.0);

    // 4. Jitter high-frequency shudder
    const shudder = 0.18 * Math.sin((x + y) * 0.15 + t * 6.0) * (m.jitterMs / 25.0);

    const dirichletScale = Math.max(0.5, m.dirichletFactor / 2.0);

    return (wave1 + wave2 + wave3 + shudder) * m.distortionAmplitude * dirichletScale;
  }

  public getEntropyMetrics(): QuantumEntropyMetrics {
    return this.currentMetrics;
  }

  public subscribe(listener: QuantumEntropyListener): () => void {
    this.listeners.add(listener);
    listener(this.currentMetrics);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach((listener) => {
      try {
        listener(this.currentMetrics);
      } catch (err) {
        console.error('QuantumEntropy listener error:', err);
      }
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('gaia:quantum-entropy-update', { detail: this.currentMetrics })
      );
    }
  }

  public dispose() {
    if (this.unsubscribePipeline) {
      this.unsubscribePipeline();
      this.unsubscribePipeline = null;
    }
    this.listeners.clear();
  }
}

export const quantumEntropyService = new QuantumEntropyService();
