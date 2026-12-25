import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { Mic, MicOff, Sparkles, SlidersHorizontal, Eye, EyeOff, BookOpen, X } from 'lucide-react';

export type PolymorphicRingTopology =
  | 'AUTO_MORPH'
  | 'CLIFFORD_TORUS'
  | 'HYPER_ROSE'
  | 'LISSAJOUS_4D'
  | 'SOLFEGGIO_HALO';

export interface AudioVisualBridgeState {
  getSpectrumBins?: () => Uint8Array | number[] | null;
  getAudioActive?: () => boolean;
  get4DState?: () => {
    wDist: number;
    angles: { xy: number; xz: number; yz: number; xw: number; yw: number; zw: number };
    paletteColors?: [string, string, string];
  };
}

declare global {
  interface Window {
    __gaiaAudioVisualBridge?: AudioVisualBridgeState;
  }
}

export interface PolymorphicAudioSpectrum4DRingProps {
  /** Optional external FFT bins provider if mounted inside another renderer */
  getExternalBins?: () => Uint8Array | number[] | null;
  /** Optional callback to open the Sol Document Corpus workspace */
  onOpenSolCorpus?: () => void;
  /** Total indexed documents badge count (rendered as clean unboxed metadata) */
  solDocumentCount?: number | null;
  /** Optional callback to open the Free-Tier AI Hub */
  onOpenAiHub?: () => void;
}

const BAND_LABELS = [
  'Sub-Bass',
  'Bass',
  'Low-Mid',
  'Midrange',
  'Upper-Mid',
  'Presence',
  'Brilliance',
  'Solfeggio 528',
  'Crown 963',
];

const TOPOLOGY_OPTIONS: Array<{ id: PolymorphicRingTopology; label: string }> = [
  { id: 'AUTO_MORPH', label: 'Auto Morph' },
  { id: 'CLIFFORD_TORUS', label: 'Clifford Torus' },
  { id: 'HYPER_ROSE', label: 'Hyper Rose' },
  { id: 'LISSAJOUS_4D', label: 'Lissajous 4D' },
  { id: 'SOLFEGGIO_HALO', label: 'Solfeggio Halo' },
];

const SEGMENTS_PER_RING = 160;
const MAX_RINGS = 9;

interface RingGpuBundle {
  line: THREE.LineLoop;
  geometry: THREE.BufferGeometry;
  material: THREE.LineBasicMaterial;
  positions: Float32Array;
  colors: Float32Array;
  baseRadius: number;
  ringIndex: number;
}

/**
 * Pure 4D polymorphic ring vertex generator with Spin(4) 6-plane rotation
 * and stereographic projection into 3D space. Exported for unit verification.
 */
export function projectPolymorphic4DPoint(
  theta: number,
  ringIdx: number,
  ringCount: number,
  energy: number,
  time: number,
  topologyBlend: { clifford: number; rose: number; lissajous: number; halo: number },
  wDepth: number,
  rotAngles: { xy: number; xz: number; yz: number; xw: number; yw: number; zw: number },
  out: [number, number, number, number]
): void {
  const frac = ringCount > 1 ? ringIdx / (ringCount - 1) : 0.5;
  const baseR = 2.65 + ringIdx * 0.68;
  const harmonicWave = Math.sin(theta * (3 + ringIdx) + time * (1.2 + ringIdx * 0.14)) * energy * 0.62;
  const ripple = Math.cos(theta * (6 + ringIdx * 2) - time * 1.9) * energy * 0.28;

  // Viscous higher-frequency wave propagation & surface tension dispersion
  const trebleViscous = energy * (0.4 + 0.6 * (ringIdx / Math.max(1, ringCount - 1)));
  const viscousWave = Math.sin(theta * (14 + ringIdx * 4) + time * 6.2) * trebleViscous * 0.45;
  const viscousDispersion = Math.cos(theta * 20 - time * 8.4) * trebleViscous * 0.25;

  // 1. Solfeggio Halo (clean concentric ring with radial frequency wave)
  const haloR = baseR + harmonicWave + ripple + viscousWave + viscousDispersion;
  const hx = Math.cos(theta) * haloR;
  const hy = Math.sin(theta) * haloR;
  const hz = Math.sin(theta * 2 + time * 0.7 + ringIdx) * (0.28 + energy * 0.55);
  const hw = Math.cos(theta * (2 + (ringIdx % 3)) + time * 0.9) * (0.45 + energy * 0.7);

  // 2. Clifford Torus in R4: (r1 cos u, r1 sin u, r2 cos v, r2 sin v)
  const vPhase = theta * (2 + (ringIdx % 3)) + time * (0.55 + frac * 0.4);
  const r1 = baseR * 0.86 + harmonicWave * 0.85;
  const r2 = 0.75 + frac * 0.65 + energy * 0.65;
  const cx = Math.cos(theta) * r1;
  const cy = Math.sin(theta) * r1;
  const cz = Math.cos(vPhase) * r2;
  const cw = Math.sin(vPhase) * r2;

  // 3. 4D Hyper-Rose petal manifold
  const petals = 3 + (ringIdx % 5);
  const roseMod = 1 + (0.18 + energy * 0.32) * Math.cos(petals * theta + time * 0.85);
  const rx = Math.cos(theta) * baseR * roseMod;
  const ry = Math.sin(theta) * baseR * roseMod;
  const rz = Math.sin(petals * theta - time * 1.1) * (0.55 + energy * 0.75);
  const rw = Math.cos((petals + 1) * theta + time * 0.65) * (0.55 + energy * 0.8);

  // 4. 4D Lissajous Harmonic Knot
  const p = 2 + (ringIdx % 3);
  const q = 3 + ((ringIdx + 1) % 4);
  const lx = Math.cos(theta) * (baseR * 0.92) + Math.cos(p * theta + time) * (0.35 + energy * 0.55);
  const ly = Math.sin(theta) * (baseR * 0.92) + Math.sin(q * theta - time * 0.8) * (0.35 + energy * 0.55);
  const lz = Math.sin((p + q) * 0.5 * theta + time * 1.1) * (0.7 + energy * 0.85);
  const lw = Math.cos((q - p + 2) * theta - time * 0.95) * (0.65 + energy * 0.85);

  let x =
    hx * topologyBlend.halo +
    cx * topologyBlend.clifford +
    rx * topologyBlend.rose +
    lx * topologyBlend.lissajous;
  let y =
    hy * topologyBlend.halo +
    cy * topologyBlend.clifford +
    ry * topologyBlend.rose +
    ly * topologyBlend.lissajous;
  let z =
    hz * topologyBlend.halo +
    cz * topologyBlend.clifford +
    rz * topologyBlend.rose +
    lz * topologyBlend.lissajous;
  let w =
    hw * topologyBlend.halo +
    cw * topologyBlend.clifford +
    rw * topologyBlend.rose +
    lw * topologyBlend.lissajous;

  // Spin(4) 6-plane orthogonal rotation (XW, YW, ZW, XY, XZ, YZ)
  const rotPlane = (a: number, b: number, ang: number): [number, number] => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return [a * c - b * s, a * s + b * c];
  };

  [x, w] = rotPlane(x, w, rotAngles.xw);
  [y, w] = rotPlane(y, w, rotAngles.yw);
  [z, w] = rotPlane(z, w, rotAngles.zw);
  [x, y] = rotPlane(x, y, rotAngles.xy * 0.35);
  [x, z] = rotPlane(x, z, rotAngles.xz * 0.35);
  [y, z] = rotPlane(y, z, rotAngles.yz * 0.35);

  // Stereographic 4D -> 3D projection with safe singularity clamp
  const safeDist = Math.max(2.2, wDepth);
  const denom = Math.max(0.65, safeDist - w * 0.52);
  const scale = safeDist / denom;

  out[0] = x * scale;
  out[1] = y * scale;
  out[2] = z * scale;
  out[3] = Math.max(-1, Math.min(1, w / 2.2));
}

export interface SpectrumScaleDynamics {
  globalScale: number;
  bassCssScale: number;
  midCssScale: number;
  trebleCssScale: number;
  webglStageCssScale: number;
  cameraFov: number;
  nodeSize: number;
  bridgeOpacity: number;
}

/**
 * Pure dynamic scaling solver mapping live bass/mid/treble energy and
 * spectral-flux beat impulse into fluid CSS & WebGL scaling targets.
 */
export function computeSpectrumScaleDynamics(
  bassEnergy: number,
  midEnergy: number,
  trebleEnergy: number,
  fluxImpulse: number,
  reducedMotion: boolean
): SpectrumScaleDynamics {
  const amp = reducedMotion ? 0.25 : 1.0;
  const clampedBass = Math.max(0, Math.min(2, bassEnergy));
  const clampedMid = Math.max(0, Math.min(2, midEnergy));
  const clampedTreble = Math.max(0, Math.min(2, trebleEnergy));
  const clampedFlux = Math.max(0, Math.min(1.5, fluxImpulse));

  const rms = clampedBass * 0.45 + clampedMid * 0.35 + clampedTreble * 0.2;

  return {
    globalScale: 0.96 + (rms * 0.14 + clampedFlux * 0.11) * amp,
    bassCssScale: 0.92 + (clampedBass * 0.22 + clampedFlux * 0.16) * amp,
    midCssScale: 0.94 + (clampedMid * 0.19 + clampedFlux * 0.1) * amp,
    trebleCssScale: 0.95 + (clampedTreble * 0.16 + clampedFlux * 0.08) * amp,
    webglStageCssScale: 0.985 + (clampedBass * 0.045 + clampedFlux * 0.035) * amp,
    cameraFov: 48 - (clampedBass * 1.9 + clampedFlux * 1.8) * amp,
    nodeSize: 0.12 + (clampedTreble * 0.09 + clampedFlux * 0.06) * amp,
    bridgeOpacity: Math.min(0.68, 0.22 + (clampedMid * 0.24 + clampedFlux * 0.14) * amp),
  };
}

export const PolymorphicAudioSpectrum4DRing: React.FC<PolymorphicAudioSpectrum4DRingProps> = ({
  getExternalBins,
  onOpenSolCorpus,
  solDocumentCount,
  onOpenAiHub,
}) => {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [visible, setVisible] = useState(true);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [topology, setTopology] = useState<PolymorphicRingTopology>('AUTO_MORPH');
  const [ringCount, setRingCount] = useState(7);
  const [wDepth, setWDepth] = useState(3.4);
  const [reactivityGain, setReactivityGain] = useState(1.25);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [peakBandLabel, setPeakBandLabel] = useState('Solfeggio 528');
  const [liveScaleReadout, setLiveScaleReadout] = useState('1.00');

  // Mutable ref state read inside requestAnimationFrame without triggering React re-renders
  const configRef = useRef({
    visible,
    topology,
    ringCount,
    wDepth,
    reactivityGain,
  });
  configRef.current = { visible, topology, ringCount, wDepth, reactivityGain };

  const micRef = useRef<{
    ctx: AudioContext | null;
    analyser: AnalyserNode | null;
    stream: MediaStream | null;
    bins: Uint8Array<ArrayBuffer> | null;
  }>({
    ctx: null,
    analyser: null,
    stream: null,
    bins: null,
  });

  const stopMicrophone = useCallback(() => {
    const m = micRef.current;
    if (m.stream) {
      m.stream.getTracks().forEach((t) => t.stop());
    }
    if (m.ctx && m.ctx.state !== 'closed') {
      void m.ctx.close().catch(() => {});
    }
    micRef.current = { ctx: null, analyser: null, stream: null, bins: null };
    setMicActive(false);
  }, []);

  const toggleMicrophone = useCallback(async () => {
    setMicError(null);
    if (micActive) {
      stopMicrophone();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone API unavailable');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);
      const bins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      micRef.current = { ctx, analyser, stream, bins };
      setMicActive(true);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : 'Mic access denied');
      setMicActive(false);
    }
  }, [micActive, stopMicrophone]);

  useEffect(() => {
    return () => {
      stopMicrophone();
    };
  }, [stopMicrophone]);

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let renderer: THREE.WebGLRenderer | null = null;
    let disposed = false;
    let rafId = 0;

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.1, 120);
    camera.position.set(0, 0.9, 14.5);
    camera.lookAt(0, 0, 0);

    const ringGroup = new THREE.Group();
    scene.add(ringGroup);

    // Pre-allocate concentric 4D frequency rings (zero per-frame allocations)
    const rings: RingGpuBundle[] = [];
    for (let r = 0; r < MAX_RINGS; r++) {
      const positions = new Float32Array(SEGMENTS_PER_RING * 3);
      const colors = new Float32Array(SEGMENTS_PER_RING * 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const material = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.78 - r * 0.045,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.LineLoop(geometry, material);
      ringGroup.add(line);
      rings.push({
        line,
        geometry,
        material,
        positions,
        colors,
        baseRadius: 2.65 + r * 0.68,
        ringIndex: r,
      });
    }

    // Harmonic radial bridge filaments linking inner & outer rings through 4D W-projection
    const BRIDGE_SPOKES = 24;
    const bridgePositions = new Float32Array(BRIDGE_SPOKES * 2 * 3);
    const bridgeColors = new Float32Array(BRIDGE_SPOKES * 2 * 3);
    const bridgeGeo = new THREE.BufferGeometry();
    bridgeGeo.setAttribute('position', new THREE.BufferAttribute(bridgePositions, 3));
    bridgeGeo.setAttribute('color', new THREE.BufferAttribute(bridgeColors, 3));
    const bridgeMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const bridgeLines = new THREE.LineSegments(bridgeGeo, bridgeMat);
    ringGroup.add(bridgeLines);

    // Orbital resonance nodes riding along each concentric ring
    const NODE_COUNT = MAX_RINGS * 8;
    const nodePositions = new Float32Array(NODE_COUNT * 3);
    const nodeColors = new Float32Array(NODE_COUNT * 3);
    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));
    nodeGeo.setAttribute('color', new THREE.BufferAttribute(nodeColors, 3));
    const nodeMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const resonanceNodes = new THREE.Points(nodeGeo, nodeMat);
    ringGroup.add(resonanceNodes);

    // Scratch buffers (zero GC per frame)
    const smoothedBands = new Float32Array(MAX_RINGS);
    const prevBands = new Float32Array(MAX_RINGS);
    const ringScales = new Float32Array(MAX_RINGS).fill(1);
    const ringScaleVelocities = new Float32Array(MAX_RINGS);
    const pointScratch: [number, number, number, number] = [0, 0, 0, 0];
    const colA = new THREE.Color('#38bdf8');
    const colB = new THREE.Color('#a78bfa');
    const colC = new THREE.Color('#f59e0b');
    const scratchColor = new THREE.Color();

    let smoothedGlobalScale = 1.0;
    let smoothedCssStageScale = 1.0;
    let smoothedBassCss = 1.0;
    let smoothedMidCss = 1.0;
    let smoothedTrebleCss = 1.0;
    let smoothedFov = 48.0;
    let fluxImpulse = 0;

    let contextLost = false;
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const onResize = () => {
      if (!renderer || disposed) return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let lastTs = performance.now();
    let elapsed = 0;
    let lastLabelSync = 0;

    const sampleSpectrum = (
      t: number,
      dt: number,
      activeRings: number,
      gain: number
    ): { peakIdx: number; bass: number; mid: number; treble: number; positiveFlux: number } => {
      let bins: Uint8Array | number[] | null = null;

      if (micRef.current.analyser && micRef.current.bins) {
        micRef.current.analyser.getByteFrequencyData(micRef.current.bins);
        bins = micRef.current.bins;
      } else if (getExternalBins) {
        bins = getExternalBins();
      } else if (window.__gaiaAudioVisualBridge?.getSpectrumBins) {
        bins = window.__gaiaAudioVisualBridge.getSpectrumBins();
      }

      let peakIdx = 0;
      let peakVal = -1;
      let positiveFlux = 0;
      let bassSum = 0;
      let bassCount = 0;
      let midSum = 0;
      let midCount = 0;
      let trebleSum = 0;
      let trebleCount = 0;

      const attackAlpha = 1 - Math.exp(-16 * dt);
      const releaseAlpha = 1 - Math.exp(-5.5 * dt);

      for (let r = 0; r < activeRings; r++) {
        let rawEnergy = 0;
        if (bins && bins.length > 0) {
          const binStart = Math.floor((r / activeRings) * bins.length);
          const binEnd = Math.max(binStart + 1, Math.floor(((r + 1) / activeRings) * bins.length));
          let sum = 0;
          for (let b = binStart; b < binEnd; b++) {
            sum += Number(bins[b] || 0);
          }
          rawEnergy = (sum / ((binEnd - binStart) * 255)) * gain;
        } else {
          // Musical harmonic carrier when silent so 4D loops stay gracefully alive
          const carrier =
            0.22 +
            0.18 * Math.sin(t * (1.35 + r * 0.27) + r * 0.9) +
            0.12 * Math.cos(t * (2.6 - r * 0.19) - r * 0.55) +
            0.08 * Math.sin(t * 4.2 + r * 1.4);
          rawEnergy = Math.max(0.05, carrier) * gain;
        }

        const clampedTarget = Math.min(2.0, rawEnergy);
        const prev = prevBands[r];
        if (clampedTarget > prev) {
          positiveFlux += clampedTarget - prev;
        }
        prevBands[r] = clampedTarget;

        // Asymmetric fast-attack / smooth-decay audio ballistics
        const alpha = clampedTarget > smoothedBands[r] ? attackAlpha : releaseAlpha;
        smoothedBands[r] += (clampedTarget - smoothedBands[r]) * alpha;

        const bandNorm = r / Math.max(1, activeRings - 1);
        if (bandNorm <= 0.34) {
          bassSum += smoothedBands[r];
          bassCount++;
        } else if (bandNorm <= 0.68) {
          midSum += smoothedBands[r];
          midCount++;
        } else {
          trebleSum += smoothedBands[r];
          trebleCount++;
        }

        if (smoothedBands[r] > peakVal) {
          peakVal = smoothedBands[r];
          peakIdx = r;
        }
      }

      return {
        peakIdx,
        bass: bassCount > 0 ? bassSum / bassCount : 0,
        mid: midCount > 0 ? midSum / midCount : 0,
        treble: trebleCount > 0 ? trebleSum / trebleCount : 0,
        positiveFlux: positiveFlux / Math.max(1, activeRings),
      };
    };

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      if (contextLost || !renderer) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const cfg = configRef.current;
      const overlayEl = overlayRef.current;
      if (!cfg.visible) {
        if (overlayEl) {
          overlayEl.style.setProperty('--ring-opacity', '0');
          overlayEl.style.setProperty('--ring-scale', '0.94');
        }
        renderer.clear();
        return;
      }

      elapsed += prefersReducedMotion ? dt * 0.25 : dt;

      const activeRings = Math.max(3, Math.min(MAX_RINGS, cfg.ringCount));
      const spec = sampleSpectrum(elapsed, dt, activeRings, cfg.reactivityGain);

      // Accumulate transient beat impulse with smooth exponential decay
      fluxImpulse = Math.min(1.5, fluxImpulse * Math.exp(-6.5 * dt) + spec.positiveFlux * 2.4);

      const scaleTargets = computeSpectrumScaleDynamics(
        spec.bass,
        spec.mid,
        spec.treble,
        fluxImpulse,
        prefersReducedMotion
      );

      // Frame-rate-independent damping for global WebGL & CSS scaling transforms
      const scaleDamp = 1 - Math.exp(-10 * dt);
      const cssDamp = 1 - Math.exp(-9 * dt);
      smoothedGlobalScale += (scaleTargets.globalScale - smoothedGlobalScale) * scaleDamp;
      smoothedCssStageScale += (scaleTargets.webglStageCssScale - smoothedCssStageScale) * cssDamp;
      smoothedBassCss += (scaleTargets.bassCssScale - smoothedBassCss) * cssDamp;
      smoothedMidCss += (scaleTargets.midCssScale - smoothedMidCss) * cssDamp;
      smoothedTrebleCss += (scaleTargets.trebleCssScale - smoothedTrebleCss) * cssDamp;
      smoothedFov += (scaleTargets.cameraFov - smoothedFov) * (1 - Math.exp(-6 * dt));

      if (Math.abs(camera.fov - smoothedFov) > 0.01) {
        camera.fov = smoothedFov;
        camera.updateProjectionMatrix();
      }

      // Drive GPU-composited CSS scaling custom properties directly on #polymorphic-audio-spectrum-4d-ring
      if (overlayEl) {
        const energyNorm = Math.min(1, (spec.bass * 0.45 + spec.mid * 0.35 + spec.treble * 0.2) * 0.85);
        overlayEl.style.setProperty('--ring-opacity', '1');
        overlayEl.style.setProperty('--ring-scale', smoothedCssStageScale.toFixed(4));
        overlayEl.style.setProperty('--ring-bass-scale', smoothedBassCss.toFixed(4));
        overlayEl.style.setProperty('--ring-mid-scale', smoothedMidCss.toFixed(4));
        overlayEl.style.setProperty('--ring-treble-scale', smoothedTrebleCss.toFixed(4));
        overlayEl.style.setProperty('--ring-energy', energyNorm.toFixed(3));
        overlayEl.style.setProperty('--ring-hue-shift', `${((elapsed * 14) % 360).toFixed(1)}deg`);
      }

      if (now - lastLabelSync > 240) {
        lastLabelSync = now;
        setPeakBandLabel(BAND_LABELS[spec.peakIdx] || `Band ${spec.peakIdx + 1}`);
        setLiveScaleReadout(smoothedGlobalScale.toFixed(2));
      }

      // Sync palette & 4D rotation angles from index.html 3D renderer if present
      const bridge4D = window.__gaiaAudioVisualBridge?.get4DState?.();
      if (bridge4D?.paletteColors && bridge4D.paletteColors.length === 3) {
        colA.set(bridge4D.paletteColors[0]);
        colB.set(bridge4D.paletteColors[1]);
        colC.set(bridge4D.paletteColors[2]);
      }

      const rotAngles = bridge4D?.angles
        ? {
            xy: bridge4D.angles.xy + elapsed * 0.08,
            xz: bridge4D.angles.xz + elapsed * 0.06,
            yz: bridge4D.angles.yz + elapsed * 0.05,
            xw: bridge4D.angles.xw * 0.85 + elapsed * 0.24,
            yw: bridge4D.angles.yw * 0.85 - elapsed * 0.19,
            zw: bridge4D.angles.zw * 0.85 + elapsed * 0.15,
          }
        : {
            xy: elapsed * 0.14,
            xz: elapsed * 0.09,
            yz: elapsed * 0.07,
            xw: elapsed * 0.28,
            yw: -elapsed * 0.22,
            zw: elapsed * 0.17,
          };

      // Compute smooth polymorphic topology weights
      const blend = { clifford: 0, rose: 0, lissajous: 0, halo: 0 };
      if (cfg.topology === 'AUTO_MORPH') {
        const cycle = (elapsed * 0.18) % 4;
        const idx = Math.floor(cycle);
        const frac = cycle - idx;
        const smooth = frac * frac * (3 - 2 * frac);
        const keys: Array<keyof typeof blend> = ['clifford', 'rose', 'lissajous', 'halo'];
        blend[keys[idx]] = 1 - smooth;
        blend[keys[(idx + 1) % 4]] = smooth;
      } else if (cfg.topology === 'CLIFFORD_TORUS') {
        blend.clifford = 1;
      } else if (cfg.topology === 'HYPER_ROSE') {
        blend.rose = 1;
      } else if (cfg.topology === 'LISSAJOUS_4D') {
        blend.lissajous = 1;
      } else {
        blend.halo = 1;
      }

      let nodeCursor = 0;

      for (let r = 0; r < MAX_RINGS; r++) {
        const bundle = rings[r];
        const isActive = r < activeRings;
        bundle.line.visible = isActive;
        if (!isActive) continue;

        const energy = smoothedBands[r];
        const pos = bundle.positions;
        const col = bundle.colors;
        const ringRatio = activeRings > 1 ? r / (activeRings - 1) : 0;

        for (let s = 0; s < SEGMENTS_PER_RING; s++) {
          const theta = (s / SEGMENTS_PER_RING) * Math.PI * 2;
          projectPolymorphic4DPoint(
            theta,
            r,
            activeRings,
            energy,
            elapsed,
            blend,
            cfg.wDepth,
            rotAngles,
            pointScratch
          );

          const idx3 = s * 3;
          pos[idx3] = pointScratch[0];
          pos[idx3 + 1] = pointScratch[1];
          pos[idx3 + 2] = pointScratch[2];

          // 4D W-coordinate modulates chromatic interpolation between A -> B -> C
          const wNorm = 0.5 + 0.5 * pointScratch[3];
          const mixT = Math.min(1, Math.max(0, ringRatio * 0.6 + wNorm * 0.4));
          if (mixT < 0.5) {
            scratchColor.copy(colA).lerp(colB, mixT * 2);
          } else {
            scratchColor.copy(colB).lerp(colC, (mixT - 0.5) * 2);
          }
          const lumBoost = 0.65 + Math.min(0.65, energy * 0.55);
          col[idx3] = Math.min(1, scratchColor.r * lumBoost);
          col[idx3 + 1] = Math.min(1, scratchColor.g * lumBoost);
          col[idx3 + 2] = Math.min(1, scratchColor.b * lumBoost);
        }

        bundle.geometry.attributes.position.needsUpdate = true;
        bundle.geometry.attributes.color.needsUpdate = true;

        // Per-ring critically damped spring scaling with outward transient wave cascade
        const waveCascade = Math.max(0, Math.sin(elapsed * 4.2 - r * 0.65)) * fluxImpulse * 0.14;
        const motionAmp = prefersReducedMotion ? 0.25 : 1.0;
        const targetRingScale = 0.94 + (energy * 0.18 + waveCascade) * motionAmp;
        const stiffness = 85;
        const damping = 14.5;
        const accel = (targetRingScale - ringScales[r]) * stiffness - ringScaleVelocities[r] * damping;
        ringScaleVelocities[r] += accel * dt;
        ringScales[r] = Math.max(0.72, Math.min(1.42, ringScales[r] + ringScaleVelocities[r] * dt));

        // Subtle anisotropic breathing across X / Y / Z axes per concentric band
        const aniso = 1 + Math.sin(elapsed * (1.8 + r * 0.25) + r) * energy * 0.032 * motionAmp;
        bundle.line.scale.set(
          ringScales[r] * aniso,
          ringScales[r] / aniso,
          ringScales[r] * (1 + energy * 0.08 * motionAmp)
        );
        bundle.material.opacity = Math.min(0.96, (0.62 - r * 0.035) + energy * 0.28 + fluxImpulse * 0.12);

        // Place 8 orbital resonance nodes per active ring (scaled in sync with ring)
        const rxScale = bundle.line.scale.x;
        const ryScale = bundle.line.scale.y;
        const rzScale = bundle.line.scale.z;
        for (let k = 0; k < 8; k++) {
          const segIdx = Math.floor(((k / 8 + elapsed * (0.045 + r * 0.008)) % 1) * SEGMENTS_PER_RING);
          const src3 = segIdx * 3;
          const dst3 = nodeCursor * 3;
          nodePositions[dst3] = pos[src3] * rxScale;
          nodePositions[dst3 + 1] = pos[src3 + 1] * ryScale;
          nodePositions[dst3 + 2] = pos[src3 + 2] * rzScale;
          nodeColors[dst3] = Math.min(1, col[src3] * 1.25);
          nodeColors[dst3 + 1] = Math.min(1, col[src3 + 1] * 1.25);
          nodeColors[dst3 + 2] = Math.min(1, col[src3 + 2] * 1.25);
          nodeCursor++;
        }
      }

      // Park unused nodes outside view
      for (let i = nodeCursor; i < NODE_COUNT; i++) {
        nodePositions[i * 3] = 0;
        nodePositions[i * 3 + 1] = 0;
        nodePositions[i * 3 + 2] = 9999;
      }
      nodeGeo.attributes.position.needsUpdate = true;
      nodeGeo.attributes.color.needsUpdate = true;
      nodeMat.size = scaleTargets.nodeSize;

      // Update harmonic bridges linking innermost ring (0) to outermost active ring
      const innerPos = rings[0].positions;
      const innerScale = rings[0].line.scale;
      const outerBundle = rings[activeRings - 1];
      const outerPos = outerBundle.positions;
      const outerCol = outerBundle.colors;
      const outerScale = outerBundle.line.scale;
      for (let b = 0; b < BRIDGE_SPOKES; b++) {
        const segIdx = Math.floor(((b / BRIDGE_SPOKES + elapsed * 0.02) % 1) * SEGMENTS_PER_RING);
        const s3 = segIdx * 3;
        const b6 = b * 6;
        bridgePositions[b6] = innerPos[s3] * innerScale.x;
        bridgePositions[b6 + 1] = innerPos[s3 + 1] * innerScale.y;
        bridgePositions[b6 + 2] = innerPos[s3 + 2] * innerScale.z;
        bridgePositions[b6 + 3] = outerPos[s3] * outerScale.x;
        bridgePositions[b6 + 4] = outerPos[s3 + 1] * outerScale.y;
        bridgePositions[b6 + 5] = outerPos[s3 + 2] * outerScale.z;

        bridgeColors[b6] = colA.r;
        bridgeColors[b6 + 1] = colA.g;
        bridgeColors[b6 + 2] = colA.b;
        bridgeColors[b6 + 3] = outerCol[s3];
        bridgeColors[b6 + 4] = outerCol[s3 + 1];
        bridgeColors[b6 + 5] = outerCol[s3 + 2];
      }
      bridgeGeo.attributes.position.needsUpdate = true;
      bridgeGeo.attributes.color.needsUpdate = true;
      bridgeMat.opacity = scaleTargets.bridgeOpacity;

      // Fluid global WebGL scale breathing synced to bass + spectral flux
      ringGroup.scale.setScalar(smoothedGlobalScale);
      ringGroup.rotation.y = Math.sin(elapsed * 0.21) * 0.24;
      ringGroup.rotation.x = Math.cos(elapsed * 0.17) * 0.16;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer?.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer?.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      for (const bundle of rings) {
        bundle.geometry.dispose();
        bundle.material.dispose();
      }
      bridgeGeo.dispose();
      bridgeMat.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      renderer?.dispose();
      if (host) host.innerHTML = '';
    };
  }, [getExternalBins]);

  // Graceful 2D fallback canvas if WebGL is unavailable
  useEffect(() => {
    if (!webglFallback) return;
    const canvas = fallbackCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let raf = 0;
    let smoothedEnergy = 0.25;
    const draw = (ts: number) => {
      raf = requestAnimationFrame(draw);
      const w = (canvas.width = window.innerWidth);
      const h = (canvas.height = window.innerHeight);
      ctx.clearRect(0, 0, w, h);
      const overlayEl = overlayRef.current;
      if (!configRef.current.visible) {
        if (overlayEl) overlayEl.style.setProperty('--ring-opacity', '0');
        return;
      }
      const t = ts * 0.001;
      const bins =
        (micRef.current.analyser && micRef.current.bins
          ? (micRef.current.analyser.getByteFrequencyData(micRef.current.bins), micRef.current.bins)
          : getExternalBins?.() || window.__gaiaAudioVisualBridge?.getSpectrumBins?.()) || null;

      const count = configRef.current.ringCount;
      const gain = configRef.current.reactivityGain;
      let totalEnergy = 0;
      const cx = w / 2;
      const cy = h / 2;
      for (let r = 0; r < count; r++) {
        let energy = 0.24 + 0.16 * Math.sin(t * (1.4 + r * 0.25) + r);
        if (bins && bins.length > 0) {
          const idx = Math.floor((r / count) * bins.length);
          energy = (Number(bins[idx] || 0) / 255) * gain;
        }
        totalEnergy += energy;
        const scaleMul = 0.94 + energy * (prefersReducedMotion ? 0.05 : 0.2);
        const radius = Math.min(w, h) * (0.18 + r * 0.042) * scaleMul;
        ctx.beginPath();
        for (let i = 0; i <= 96; i++) {
          const a = (i / 96) * Math.PI * 2;
          const mod = 1 + (0.04 + energy * 0.08) * Math.sin(a * (3 + r) + t * (1.4 + r * 0.2));
          const x = cx + Math.cos(a) * radius * mod;
          const y = cy + Math.sin(a) * radius * mod;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = r % 2 === 0 ? 'rgba(56, 189, 248, 0.5)' : 'rgba(167, 139, 250, 0.5)';
        ctx.lineWidth = 1.4 + energy * 0.8;
        ctx.stroke();
      }
      const avgEnergy = totalEnergy / Math.max(1, count);
      smoothedEnergy += (avgEnergy - smoothedEnergy) * 0.14;
      const dyn = computeSpectrumScaleDynamics(smoothedEnergy, smoothedEnergy * 0.9, smoothedEnergy * 0.8, 0, prefersReducedMotion);
      if (overlayEl) {
        overlayEl.style.setProperty('--ring-opacity', '1');
        overlayEl.style.setProperty('--ring-scale', dyn.webglStageCssScale.toFixed(4));
        overlayEl.style.setProperty('--ring-bass-scale', dyn.bassCssScale.toFixed(4));
        overlayEl.style.setProperty('--ring-mid-scale', dyn.midCssScale.toFixed(4));
        overlayEl.style.setProperty('--ring-treble-scale', dyn.trebleCssScale.toFixed(4));
        overlayEl.style.setProperty('--ring-energy', Math.min(1, smoothedEnergy).toFixed(3));
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [webglFallback, getExternalBins]);

  return (
    <>
      {/* Full-viewport transparent 4D concentric spectrum layer surrounding the 3D renderer */}
      <div
        id="polymorphic-audio-spectrum-4d-ring"
        ref={overlayRef}
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none overflow-hidden"
        style={{ zIndex: 3 }}
      >
        {/* Synchronized GPU-composited CSS frequency scaling aura rings */}
        <div className="ring-css-aura ring-css-aura--bass" />
        <div className="ring-css-aura ring-css-aura--mid" />
        <div className="ring-css-aura ring-css-aura--treble" />

        <div className="ring-webgl-stage w-full h-full">
          {webglFallback ? (
            <canvas ref={fallbackCanvasRef} className="w-full h-full block" />
          ) : (
            <div ref={mountRef} className="w-full h-full" />
          )}
        </div>
      </div>

      {/* Compact, non-occluding bottom-center control bar for the 4D Spectrum Rings + Sol Corpus */}
      <div
        className="fixed bottom-3 left-1/2 -translate-x-1/2 pointer-events-auto flex flex-col items-center gap-2"
        style={{ zIndex: 36 }}
      >
        {controlsOpen && (
          <div className="w-[min(92vw,540px)] rounded-xl bg-slate-950/90 border border-slate-700/80 shadow-2xl p-4 text-slate-100 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>4D Polymorphic Spectrum Rings</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                <span>Peak: {peakBandLabel}</span>
                <span aria-hidden="true">·</span>
                <span>Scale {liveScaleReadout}×</span>
                <span aria-hidden="true">·</span>
                <span>{ringCount} loops</span>
                <button
                  type="button"
                  onClick={() => setControlsOpen(false)}
                  aria-label="Close spectrum controls"
                  className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Polymorphic Topology Segmented Selector */}
            <div className="flex flex-wrap items-center gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-800">
              {TOPOLOGY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTopology(opt.id)}
                  className={`flex-1 min-w-[84px] px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                    topology === opt.id
                      ? 'bg-sky-500/25 text-sky-100 border border-sky-400/50'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Precision 4D Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
              <label className="space-y-1">
                <div className="flex justify-between text-slate-300 tabular-nums">
                  <span>Concentric Loops</span>
                  <span className="text-sky-300 font-medium">{ringCount}</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={9}
                  step={1}
                  value={ringCount}
                  onChange={(e) => setRingCount(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-300 tabular-nums">
                  <span>4D W-Depth</span>
                  <span className="text-sky-300 font-medium">{wDepth.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={2.2}
                  max={6.0}
                  step={0.1}
                  value={wDepth}
                  onChange={(e) => setWDepth(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-300 tabular-nums">
                  <span>Spectrum Gain</span>
                  <span className="text-sky-300 font-medium">{Math.round(reactivityGain * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={reactivityGain}
                  onChange={(e) => setReactivityGain(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </label>
            </div>

            {micError && (
              <div className="text-[11px] text-amber-300 bg-amber-950/50 border border-amber-500/30 rounded px-2.5 py-1.5">
                Microphone unavailable: {micError}
              </div>
            )}
          </div>
        )}

        {/* Slim single-row dock bar */}
        <div className="flex items-center gap-1.5 rounded-xl bg-slate-950/90 border border-slate-700/80 px-2.5 py-1.5 shadow-xl text-xs text-slate-200">
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              visible
                ? 'bg-sky-500/20 text-sky-100 border border-sky-400/40'
                : 'bg-slate-900 text-slate-400 border border-slate-700 hover:text-slate-200'
            }`}
          >
            {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>4D Rings</span>
          </button>

          <button
            type="button"
            onClick={() => setControlsOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              controlsOpen
                ? 'bg-slate-800 text-white border border-slate-600'
                : 'bg-slate-900/80 text-slate-300 border border-slate-800 hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Tune Loops</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleMicrophone()}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              micActive
                ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/50'
                : 'bg-slate-900/80 text-slate-300 border border-slate-800 hover:bg-slate-800'
            }`}
          >
            {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            <span>{micActive ? 'Mic Live' : 'Mic Input'}</span>
          </button>

          {onOpenSolCorpus && (
            <>
              <span className="h-4 w-px bg-slate-800 mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={onOpenSolCorpus}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 border border-amber-400/40 transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>
                  Sol Library{typeof solDocumentCount === 'number' ? ` (${solDocumentCount})` : ''}
                </span>
              </button>
            </>
          )}

          {onOpenAiHub && (
            <>
              <span className="h-4 w-px bg-slate-800 mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={onOpenAiHub}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 border border-sky-400/40 transition-colors animate-pulse"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                <span>SOL AI Hub (11)</span>
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default PolymorphicAudioSpectrum4DRing;
