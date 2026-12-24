import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import { EnvironmentState, VfsNode, SentimentType } from '../types';
import { audioVoiceService } from '../services/audioVoiceService';
import { vfs, VfsOperationEvent } from '../services/vfsService';
import { neuralityEngine, MOE_EXPERT_SPECIALIZATIONS } from '../services/neuralityEngine';
import { navigatorService } from '../services/navigatorService';
import { geoNexusService, GeoTelemetry } from '../services/geoNexusService';
import { EarthNasaOverlay } from './EarthNasaOverlay';
import { computeRgbLedState } from '../services/colorProfileService';
import { causalCore } from '../services/causalCore.mjs';
import { DroneCameraController } from './DroneCameraController';
import { librationMarkers, shaderPulseFromMetrics } from '../services/nexusCauldronscope.mjs';
import { pllmSensorAgent } from '../services/pllmSensorAgent.mjs';
import { axsResourceGovernor, octaveTrace } from '../services/axsResourceGovernor.mjs';
import { advancedMathEngine } from '../services/advancedMathEngine';
import { alphaFoldService, ProteinModel } from '../services/alphaFoldService';
import { VariableDepthLeapfrog } from '../services/resonanceEngine.mjs';
import { sqe } from '../services/symplecticEngine';
import { polyglotEngine } from '../services/polyglotEngine';
import { 
  uniform, 
  Fn, 
  float, 
  vec3, 
  vec4, 
  sin, 
  cos, 
  max, 
  clamp,
  uv, 
  positionLocal, 
  cameraProjectionMatrix, 
  modelViewMatrix,
  pass
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { BackgroundEvolutionEngine } from '../services/backgroundEvolutionEngine';
import { AutopoieticOrchestrator } from '../services/autopoieticOrchestrator';
import { bootShowcaseBus, BootShowcaseState } from '../services/bootShowcaseBus';
import { BathymetricPicFaceEngine } from '../services/bathymetricPicFaceEngine';
import { bluetoothDeviceManager, BleDeviceRecord } from '../services/bluetoothDeviceManager';
import { mathematicaResourcePipeline } from '../services/mathematicaResourcePipeline';
import { quantumEntropyService } from '../services/quantumEntropyService';
import { visualOutputBus, VisualOutputBusState } from '../services/visualOutputBus';
import {
  commandRoutingEngine,
  computeSentimentRenderProfile,
  CommandRouteRecord,
} from '../services/commandRoutingEngine';
import type { VisualStateChangeEvent } from '../services/terminalOutputVisualBridge';
import {
  voiceVisualSyncService,
  type VoiceVisualShiftRecord,
} from '../services/voiceVisualSyncService';
import {
  humandroidEmbodimentService,
  type HumandroidEmbodimentState,
} from '../services/humandroidEmbodimentService';

interface VoiceWordEcho {
  word: string;
  xFrac: number;
  yOffset: number;
  vx: number;
  vy: number;
  alpha: number;
  scale: number;
  color: string;
  font: string;
}

// Pre-allocated zero-GC scratch math objects for 60 FPS render loop
const _scratchPrimCol = new THREE.Color();
const _scratchSecCol = new THREE.Color();
const _scratchEnvPrim = new THREE.Color();
const _scratchEnvSec = new THREE.Color();
const _scratchCarrierCol = new THREE.Color();
const _humandroidPrimCol = new THREE.Color();
const _humandroidSecCol = new THREE.Color();
const _scratchCamTarget = new THREE.Vector3(0, 0, 140);
const _scratchVfsDir = new THREE.Vector3();
const _scratchVfsSide = new THREE.Vector3();
const _scratchProjVec = new THREE.Vector3();
const DRONE_TARGET_ORIGIN = new THREE.Vector3(0, 0, -40);

export interface SentimentPaletteConfig {
  primary: THREE.Color;
  secondary: THREE.Color;
  ambient: THREE.Color;
  fog: THREE.Color;
  particleSpeedMod: number;
  topologyScaleMod: number;
  jitterFrequency: number;
  rotationSpeedMod: number;
  label: string;
  harmonicBand: string;
}

export const SENTIMENT_PALETTES: Record<SentimentType, SentimentPaletteConfig> = {
  analytical: {
    primary: new THREE.Color(0x00f2ff),   // Cyber Cyan
    secondary: new THREE.Color(0x818cf8), // Indigo Precision
    ambient: new THREE.Color(0x021424),
    fog: new THREE.Color(0x020914),
    particleSpeedMod: 1.0,
    topologyScaleMod: 1.0,
    jitterFrequency: 0.1,
    rotationSpeedMod: 1.0,
    label: 'ANALYTICAL MATRIX',
    harmonicBand: '963Hz LOGIC CARRIER'
  },
  energetic: {
    primary: new THREE.Color(0xf59e0b),   // Solar Flare Gold
    secondary: new THREE.Color(0xef4444), // Crimson Burst
    ambient: new THREE.Color(0x241002),
    fog: new THREE.Color(0x180802),
    particleSpeedMod: 1.85,
    topologyScaleMod: 1.18,
    jitterFrequency: 1.5,
    rotationSpeedMod: 1.7,
    label: 'ENERGETIC SURGE',
    harmonicBand: '528Hz SOLAR TRANSDUCTION'
  },
  alarm: {
    primary: new THREE.Color(0xef4444),   // Critical Crimson
    secondary: new THREE.Color(0xf97316), // Safety Orange
    ambient: new THREE.Color(0x240206),
    fog: new THREE.Color(0x190204),
    particleSpeedMod: 2.2,
    topologyScaleMod: 1.25,
    jitterFrequency: 3.5,
    rotationSpeedMod: 2.1,
    label: 'CRITICAL VECTOR ALERT',
    harmonicBand: 'HIGH-FREQUENCY STRESS PULSE'
  },
  tranquil: {
    primary: new THREE.Color(0x10b981),   // Emerald Stasis
    secondary: new THREE.Color(0x06b6d4), // Cyan Stasis
    ambient: new THREE.Color(0x022416),
    fog: new THREE.Color(0x02140c),
    particleSpeedMod: 0.55,
    topologyScaleMod: 0.95,
    jitterFrequency: 0.05,
    rotationSpeedMod: 0.65,
    label: 'TRANQUIL HARMONIC',
    harmonicBand: '432Hz HARMONIC STASIS'
  },
  cosmic: {
    primary: new THREE.Color(0xa855f7),   // Relativistic Ultraviolet Void
    secondary: new THREE.Color(0x6366f1), // Stellar Violet
    ambient: new THREE.Color(0x160224),
    fog: new THREE.Color(0x0d0216),
    particleSpeedMod: 1.3,
    topologyScaleMod: 1.2,
    jitterFrequency: 0.35,
    rotationSpeedMod: 1.25,
    label: 'COSMIC RELATIVITY',
    harmonicBand: '1080Hz FRAME-DRAGGING'
  },
  chaos: {
    primary: new THREE.Color(0xec4899),   // Prismatic Pink
    secondary: new THREE.Color(0xeab308), // Electric Yellow
    ambient: new THREE.Color(0x240217),
    fog: new THREE.Color(0x18020e),
    particleSpeedMod: 2.5,
    topologyScaleMod: 1.35,
    jitterFrequency: 4.8,
    rotationSpeedMod: 2.4,
    label: 'PRISMATIC ENTROPY',
    harmonicBand: 'CHAOTIC ENTROPY FLUX'
  },
  creative: {
    primary: new THREE.Color(0xc084fc),   // Synaptic Violet-Magenta
    secondary: new THREE.Color(0x00f2ff), // Ethereal Cyan
    ambient: new THREE.Color(0x150826),
    fog: new THREE.Color(0x0d0517),
    particleSpeedMod: 1.15,
    topologyScaleMod: 1.08,
    jitterFrequency: 0.6,
    rotationSpeedMod: 1.1,
    label: 'CREATIVE SYNAPSE',
    harmonicBand: '528Hz NEURAL BLOSSOM'
  },
  nature: {
    primary: new THREE.Color(0x10b981),   // Emerald Biosphere
    secondary: new THREE.Color(0x84cc16), // Flora Lime
    ambient: new THREE.Color(0x042414),
    fog: new THREE.Color(0x02170d),
    particleSpeedMod: 0.75,
    topologyScaleMod: 1.05,
    jitterFrequency: 0.15,
    rotationSpeedMod: 0.7,
    label: 'BIOSPHERIC GAIA // NATURE',
    harmonicBand: '432Hz GAIA BIO-RESONANCE'
  },
  cyberpunk: {
    primary: new THREE.Color(0x00f3ff),   // Electric Neon Cyan
    secondary: new THREE.Color(0xff007f), // Cyber Hot Pink
    ambient: new THREE.Color(0x180028),
    fog: new THREE.Color(0x0a0014),
    particleSpeedMod: 1.9,
    topologyScaleMod: 1.25,
    jitterFrequency: 2.2,
    rotationSpeedMod: 1.8,
    label: 'CYBERPUNK MATRIX // SYNTH CITY',
    harmonicBand: '741Hz CYBERNETIC OVERDRIVE'
  },
  'in-session': {
    primary: new THREE.Color(0x3b82f6),
    secondary: new THREE.Color(0x1e40af),
    ambient: new THREE.Color(0x050a1a),
    fog: new THREE.Color(0x02050b),
    particleSpeedMod: 0.8,
    topologyScaleMod: 1.0,
    jitterFrequency: 0.2,
    rotationSpeedMod: 0.5,
    label: 'SESSION ACTIVE // FOCUSED',
    harmonicBand: '528Hz FOCUS RESONANCE'
  }
};

interface VisualRenderer3DProps {
  envState: EnvironmentState;
  onSceneClick?: () => void;
}

interface VfsStarNode {
  mesh: THREE.Mesh;
  label: string;
  path: string;
  type: 'file' | 'directory';
  data: any;
  velocity: THREE.Vector3;
  originalPos: THREE.Vector3;
}

export const VisualRenderer3D: React.FC<VisualRenderer3DProps> = ({ envState, onSceneClick }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const envRef = useRef<EnvironmentState>(envState);
  const busStateRef = useRef<VisualOutputBusState>(visualOutputBus.getState());
  const humandroidStateRef = useRef<HumandroidEmbodimentState>(humandroidEmbodimentService.getState());
  const voiceEchoesRef = useRef<VoiceWordEcho[]>([]);
  const lastEchoWordRef = useRef<string>('');
  const hudVisibleRef = useRef<boolean>(true);
  const [geoTelemetry, setGeoTelemetry] = useState<GeoTelemetry>(geoNexusService.getTelemetry());

  useEffect(() => {
    return geoNexusService.onTelemetryChange(setGeoTelemetry);
  }, []);

  useEffect(() => {
    return visualOutputBus.subscribe((snap) => {
      busStateRef.current = snap;
    });
  }, []);

  useEffect(() => {
    return humandroidEmbodimentService.subscribe((snap) => {
      humandroidStateRef.current = snap;
    });
  }, []);

  const [droneObjects, setDroneObjects] = useState<{ camera: THREE.PerspectiveCamera, domElement: HTMLElement } | null>(null);

  const telemetryHistory = useRef<{
    packets: number[];
    throughput: number[];
    jitter: number[];
  }>({
    packets: new Array(60).fill(0),
    throughput: new Array(60).fill(0),
    jitter: new Array(60).fill(0)
  });

  // Keep envRef updated so render loop accesses the latest values without recreation
  useEffect(() => {
    envRef.current = envState;
  }, [envState]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let isDisposed = false;
    let rendererReady = false;

    const getContainerViewport = () => ({
      w: Math.floor(container.clientWidth),
      h: Math.floor(container.clientHeight),
    });

    const initialVp = getContainerViewport();
    let width = Math.max(2, initialVp.w || Math.floor(window.innerWidth) || 2);
    let height = Math.max(2, initialVp.h || Math.floor(window.innerHeight) || 2);

    // 1. Scene, Camera, Renderer
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x02050b, 0.0025);

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 3000);
    camera.position.set(0, 0, 140);
    camera.rotation.order = 'YXZ';

    const isHeadless = navigator.webdriver || /HeadlessChrome/i.test(navigator.userAgent);
    const renderer = new THREE.WebGPURenderer({
      antialias: !isHeadless,
      alpha: true,
      forceWebGL: false, // Prefer WebGPU
    });
    renderer.setPixelRatio(isHeadless ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    let renderPipeline: THREE.RenderPipeline | null = null;
    let bloomNode: ReturnType<typeof bloom> | null = null;
    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let envRenderTarget: any = null;

    const onToggleHudOverlay = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (typeof detail?.visible === 'boolean') {
        hudVisibleRef.current = detail.visible;
      } else {
        hudVisibleRef.current = !hudVisibleRef.current;
      }
    };
    window.addEventListener('gaia:toggle-hud-overlay', onToggleHudOverlay);

    container.appendChild(renderer.domElement);
    setDroneObjects({ camera, domElement: renderer.domElement });

    const syncViewportSize = (): boolean => {
      if (isDisposed || !container) return false;
      const vp = getContainerViewport();
      const dpr = renderer.getPixelRatio() || 1;
      if (vp.w < 2 || vp.h < 2 || Math.floor(vp.w * dpr) < 1 || Math.floor(vp.h * dpr) < 1) {
        return false;
      }
      if (vp.w === width && vp.h === height && renderer.domElement.width > 0 && renderer.domElement.height > 0) {
        return true;
      }
      width = vp.w;
      height = vp.h;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      return renderer.domElement.width > 0 && renderer.domElement.height > 0;
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    const onContextRestored = () => {
      syncViewportSize();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    // 2. Lighting Rig
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0x00f2ff, 1.8);
    keyLight.position.set(60, 80, 70);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xa855f7, 1.4);
    rimLight.position.set(-60, -40, -50);
    scene.add(rimLight);

    // 2b. Real-Time Sentiment & Emotion WebGPU TSL Shader Backdrop
    const uSentTime = uniform(0);
    const uSentPrimary = uniform(new THREE.Color(0x00f2ff));
    const uSentSecondary = uniform(new THREE.Color(0xa855f7));
    const uSentValence = uniform(0.4);
    const uSentArousal = uniform(0.45);
    const uSentTurbulence = uniform(0.6);
    const uSentAudio = uniform(0.0);
    const uSentSpeaking = uniform(0.0);
    const uSentThemeMode = uniform(1.0);

    const sentimentBackdropGeo = new THREE.PlaneGeometry(540, 340, 28, 28);
    const sentimentBackdropMat = new THREE.MeshBasicNodeMaterial();

    sentimentBackdropMat.positionNode = Fn(() => {
      const pos = positionLocal.toVar();
      const speedScale = float(0.8).add(uSentArousal.mul(2.1)).add(uSentSpeaking.mul(0.65));
      const amp = float(3.0).add(uSentTurbulence.mul(4.5)).add(uSentAudio.mul(8.5)).add(uSentSpeaking.mul(3.2));
      const freqScale = float(0.022).add(uSentThemeMode.mul(0.004));
      const ripple = sin(pos.x.mul(freqScale).add(uSentTime.mul(speedScale)))
        .mul(cos(pos.y.mul(freqScale).sub(uSentTime.mul(0.75))));
      const radialWave = sin(
        pos.x.mul(pos.x).add(pos.y.mul(pos.y)).mul(0.00018).sub(uSentTime.mul(1.4))
      ).mul(clamp(uSentThemeMode.mul(0.25), 0.0, 1.0));
      pos.z.addAssign(ripple.add(radialWave.mul(0.55)).mul(amp));
      return pos;
    })();

    sentimentBackdropMat.colorNode = Fn(() => {
      const vUv = uv();
      const dx = vUv.x.sub(0.5);
      const dy = vUv.y.sub(0.5);
      const radialSq = dx.mul(dx).add(dy.mul(dy));
      const vignette = clamp(float(1.0).sub(radialSq.mul(3.0)), 0.0, 1.0);
      const flowFreq = float(5.5).add(uSentArousal.mul(9.5)).add(uSentThemeMode.mul(1.4));
      const waveA = sin(vUv.x.mul(flowFreq).add(uSentTime.mul(1.15)));
      const waveB = cos(vUv.y.mul(flowFreq.mul(0.85)).sub(uSentTime.mul(0.9)));
      const orbitalCaustic = sin(
        radialSq.mul(float(18.0).add(uSentThemeMode.mul(4.5))).sub(uSentTime.mul(1.8))
      );
      const speechHarmonic = sin(vUv.x.mul(16.0).add(uSentTime.mul(3.1))).mul(uSentSpeaking).mul(0.25);
      const rawBlend = waveA.mul(waveB).mul(0.45).add(orbitalCaustic.mul(0.18)).add(speechHarmonic).add(0.5);
      const blendFactor = clamp(rawBlend, 0.0, 1.0);
      const mixedColor = uSentPrimary.mul(float(1.0).sub(blendFactor)).add(uSentSecondary.mul(blendFactor));
      const valenceLift = float(0.75).add(clamp(uSentValence.add(1.0).mul(0.25), 0.0, 0.5)).add(uSentSpeaking.mul(0.12));
      const col = clamp(mixedColor.mul(valenceLift), 0.0, 1.0);
      const alpha = vignette.mul(
        float(0.14).add(uSentArousal.mul(0.12)).add(uSentAudio.mul(0.17)).add(uSentSpeaking.mul(0.08))
      );
      return vec4(col, clamp(alpha, 0.04, 0.52));
    })();

    sentimentBackdropMat.transparent = true;
    sentimentBackdropMat.depthWrite = false;
    sentimentBackdropMat.side = THREE.DoubleSide;
    sentimentBackdropMat.blending = THREE.AdditiveBlending;

    const sentimentBackdropMesh = new THREE.Mesh(sentimentBackdropGeo, sentimentBackdropMat);
    sentimentBackdropMesh.position.set(0, 0, -128);
    scene.add(sentimentBackdropMesh);

    // 2c. 3D File-Type Preview Holographic Object (displays geometry matching accessed file type)
    const filePreviewGroup = new THREE.Group();
    filePreviewGroup.position.set(54, 10, 14);
    filePreviewGroup.visible = false;
    scene.add(filePreviewGroup);

    const fpCodeWireGeo = new THREE.OctahedronGeometry(8.5, 1);
    const fpCodeWireMat = new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
    });
    const fpCodeWire = new THREE.Mesh(fpCodeWireGeo, fpCodeWireMat);
    const fpCodeCoreGeo = new THREE.OctahedronGeometry(4.4, 0);
    const fpCodeCoreMat = new THREE.MeshPhongMaterial({
      color: 0x00f2ff,
      emissive: 0x00f2ff,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.8,
    });
    const fpCodeCore = new THREE.Mesh(fpCodeCoreGeo, fpCodeCoreMat);
    const fpCodeGroup = new THREE.Group();
    fpCodeGroup.add(fpCodeWire, fpCodeCore);
    filePreviewGroup.add(fpCodeGroup);

    const fpJsonBoxGeo = new THREE.BoxGeometry(11.5, 11.5, 11.5);
    const fpJsonBoxMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      wireframe: true,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
    });
    const fpJsonBox = new THREE.Mesh(fpJsonBoxGeo, fpJsonBoxMat);
    const fpJsonInnerGeo = new THREE.IcosahedronGeometry(5.2, 0);
    const fpJsonInnerMat = new THREE.MeshPhongMaterial({
      color: 0xf59e0b,
      emissive: 0xa855f7,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.75,
    });
    const fpJsonInner = new THREE.Mesh(fpJsonInnerGeo, fpJsonInnerMat);
    const fpJsonGroup = new THREE.Group();
    fpJsonGroup.add(fpJsonBox, fpJsonInner);
    filePreviewGroup.add(fpJsonGroup);

    const fpDocSlabGeo = new THREE.BoxGeometry(10.5, 14, 1.4);
    const fpDocSlabMat = new THREE.MeshPhongMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.68,
    });
    const fpDocSlab = new THREE.Mesh(fpDocSlabGeo, fpDocSlabMat);
    const fpDocFrameGeo = new THREE.BoxGeometry(11.8, 15.2, 2.0);
    const fpDocFrameMat = new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
    });
    const fpDocFrame = new THREE.Mesh(fpDocFrameGeo, fpDocFrameMat);
    const fpDocGroup = new THREE.Group();
    fpDocGroup.add(fpDocSlab, fpDocFrame);
    filePreviewGroup.add(fpDocGroup);

    const fpCfgRingGeo = new THREE.TorusGeometry(7.2, 0.55, 10, 48);
    const fpCfgRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
    });
    const fpCfgRingA = new THREE.Mesh(fpCfgRingGeo, fpCfgRingMat);
    const fpCfgRingB = new THREE.Mesh(fpCfgRingGeo, fpCfgRingMat);
    fpCfgRingB.rotation.x = Math.PI / 2;
    const fpConfigGroup = new THREE.Group();
    fpConfigGroup.add(fpCfgRingA, fpCfgRingB);
    filePreviewGroup.add(fpConfigGroup);

    let smoothedSentValence = 0.4;
    let smoothedSentArousal = 0.45;
    let smoothedSentTurbulence = 0.6;
    let smoothedSentSpeaking = 0.0;
    let smoothedSentThemeMode = 1.0;
    const smoothedSentPrimaryCol = new THREE.Color(0x00f2ff);
    const smoothedSentSecondaryCol = new THREE.Color(0xa855f7);

    // Initialize Resonance Engine for field oscillation
    const resonanceEngine = new VariableDepthLeapfrog({ nx: 64, ny: 48 });

    // 3. Procedural Topologies Group
    const topologiesGroup = new THREE.Group();
    scene.add(topologiesGroup);

    // 3b. Bluetooth Low Energy (BLE) Device Presence Swarm
    const bleDevicesGroup = new THREE.Group();
    scene.add(bleDevicesGroup);

    interface Ble3DNode {
      group: THREE.Group;
      coreMesh: THREE.Mesh;
      coreMat: THREE.MeshPhongMaterial;
      radarRing: THREE.Mesh;
      radarMat: THREE.MeshBasicMaterial;
      tetherLine: THREE.Line;
      tetherGeo: THREE.BufferGeometry;
    }
    const bleVisualNodes = new Map<string, Ble3DNode>();

    const syncBleNodes = (devices: BleDeviceRecord[]) => {
      const currentIds = new Set(devices.map(d => d.id));

      // Remove disconnected / purged nodes
      for (const [id, node] of bleVisualNodes.entries()) {
        if (!currentIds.has(id)) {
          bleDevicesGroup.remove(node.group);
          bleDevicesGroup.remove(node.tetherLine);
          node.coreMesh.geometry.dispose();
          node.coreMat.dispose();
          node.radarRing.geometry.dispose();
          node.radarMat.dispose();
          node.tetherGeo.dispose();
          (node.tetherLine.material as THREE.Material).dispose();
          bleVisualNodes.delete(id);
        }
      }

      // Add or update nodes
      devices.forEach((dev) => {
        let node = bleVisualNodes.get(dev.id);
        const isConnected = dev.connectionState === 'connected';
        const isConnecting = dev.connectionState === 'connecting';
        const col = isConnected ? 0x00f2ff : isConnecting ? 0xf59e0b : 0x64748b;
        const emissive = isConnected ? 0x00f2ff : isConnecting ? 0xf59e0b : 0x334155;
        const intensity = isConnected ? 0.95 : isConnecting ? 0.8 : 0.25;

        if (!node) {
          const group = new THREE.Group();

          // Core Beacon Node: Faceted Octahedron
          const coreGeo = new THREE.OctahedronGeometry(2.4, 0);
          const coreMat = new THREE.MeshPhongMaterial({
            color: col,
            emissive: emissive,
            emissiveIntensity: intensity,
            shininess: 90,
            transparent: true,
            opacity: 0.95,
          });
          const coreMesh = new THREE.Mesh(coreGeo, coreMat);
          group.add(coreMesh);

          // Concentric Radar Beacon Ping Ring (horizontal)
          const ringGeo = new THREE.TorusGeometry(3.6, 0.16, 8, 32);
          const radarMat = new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: isConnected ? 0.6 : 0.2,
            blending: THREE.AdditiveBlending,
          });
          const radarRing = new THREE.Mesh(ringGeo, radarMat);
          radarRing.rotation.x = Math.PI / 2;
          group.add(radarRing);

          // Cybernetic Tether Line connecting to origin / manifold
          const tetherPositions = new Float32Array(6);
          const tetherGeo = new THREE.BufferGeometry();
          tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPositions, 3));
          const tetherMat = new THREE.LineBasicMaterial({
            color: col,
            transparent: true,
            opacity: isConnected ? 0.45 : 0.15,
            blending: THREE.AdditiveBlending,
          });
          const tetherLine = new THREE.Line(tetherGeo, tetherMat);

          bleDevicesGroup.add(group);
          bleDevicesGroup.add(tetherLine);

          node = {
            group,
            coreMesh,
            coreMat,
            radarRing,
            radarMat,
            tetherLine,
            tetherGeo,
          };
          bleVisualNodes.set(dev.id, node);
        } else {
          // Update material properties on state change
          node.coreMat.color.setHex(col);
          node.coreMat.emissive.setHex(emissive);
          node.coreMat.emissiveIntensity = intensity;
          node.radarMat.color.setHex(col);
          (node.tetherLine.material as THREE.LineBasicMaterial).color.setHex(col);
        }
      });
    };

    const offBleManager = bluetoothDeviceManager.subscribe(syncBleNodes);

    // Topology A: Torus Knot (Neuti-ba Knot)
    const torusGeo = new THREE.TorusKnotGeometry(32, 6.8, 240, 32, 3, 5);
    const torusMat = new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
    });
    const torusMesh = new THREE.Mesh(torusGeo, torusMat);
    topologiesGroup.add(torusMesh);

    // The Cauldronscope is a real GPU shader, not a fabricated telemetry layer.
    // Pulse can be steered by an actual local SQE phase and opt-in frame samples.
    const uCauldronTime = uniform(0);
    const uCauldronPulse = uniform(0);
    const uCauldronAccent = uniform(new THREE.Color(0x00e5ff));

    const cauldronGeometry=new THREE.PlaneGeometry(85,85,12,12);
    const cauldronMaterial=new THREE.MeshBasicNodeMaterial();
    
    cauldronMaterial.positionNode = Fn(() => {
      const pos = positionLocal.toVar();
      pos.z.addAssign(sin(pos.y.mul(4.0).add(uCauldronTime)).mul(uCauldronPulse).mul(1.8));
      return pos;
    })();

    cauldronMaterial.colorNode = Fn(() => {
      const vUv = uv();
      const wave = sin(vUv.x.mul(10.0).add(uCauldronTime)).mul(cos(vUv.y.mul(10.0).add(uCauldronTime)));
      const color = clamp(uCauldronAccent.add(wave.mul(0.14).mul(uCauldronPulse)), 0.0, 1.0);
      return vec4(color, float(0.20).add(uCauldronPulse.mul(0.45)));
    })();

    cauldronMaterial.transparent = true;
    cauldronMaterial.depthWrite = false;
    cauldronMaterial.blending = THREE.AdditiveBlending;
    cauldronMaterial.side = THREE.DoubleSide;

    const cauldronPlane=new THREE.Mesh(cauldronGeometry,cauldronMaterial);
    cauldronPlane.position.z=-48;
    topologiesGroup.add(cauldronPlane);
    const markerGeometry=new THREE.SphereGeometry(1.6,12,8);
    const marker4Material=new THREE.MeshBasicMaterial({color:0xffcc00});
    const marker5Material=new THREE.MeshBasicMaterial({color:0x00e5ff});
    const marker4=new THREE.Mesh(markerGeometry,marker4Material);
    const marker5=new THREE.Mesh(markerGeometry,marker5Material);
    marker4.position.z=-37;marker5.position.z=-37;
    topologiesGroup.add(marker4,marker5);

    // Exact mathematical octave trace: decorative geometry, no generated OS/physics telemetry.
    const tracePoints = Array.from({length:257}, (_,i) => {
      const {x,y}=octaveTrace(i*Math.PI*2/256);
      return new THREE.Vector3(x*13,y*13,-46);
    });
    const octaveGeometry=new THREE.BufferGeometry().setFromPoints(tracePoints);
    const octaveMaterial=new THREE.LineBasicMaterial({color:0xffcc00,transparent:true,opacity:0.54,depthWrite:false});
    const octavePath=new THREE.Line(octaveGeometry,octaveMaterial);
    topologiesGroup.add(octavePath);

    // Real relation geometry: no links are drawn until the terminal observes events.
    // Coordinates are deterministic display positions, NOT physical-device locations.
    const graphEdgeLimit = 64;
    const relationPositions = new Float32Array(graphEdgeLimit * 4 * 3);
    const relationGeometry = new THREE.BufferGeometry();
    relationGeometry.setAttribute('position', new THREE.BufferAttribute(relationPositions, 3));
    relationGeometry.setDrawRange(0, 0);
    const relationMaterial = new THREE.LineBasicMaterial({
      color: 0x00e5ff, transparent: true, opacity: 0.32, depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const observedRelations = new THREE.LineSegments(relationGeometry, relationMaterial);
    topologiesGroup.add(observedRelations);
    let observedSeq = -1;
    const updateObservedRelations = () => {
      if (observedSeq === causalCore.seq) return;
      observedSeq = causalCore.seq;
      const graph = causalCore.graph();
      const n = graph.vertices.length;
      const point = (index: number) => {
        const theta = n ? 2 * Math.PI * index / n : 0;
        return [48 * Math.cos(theta), 28 * Math.sin(theta), 16 * Math.sin(theta * 2)];
      };
      let offset = 0;
      for (const edge of graph.entries.slice(0, graphEdgeLimit)) {
        const pa = point(edge.a), pb = point(edge.b), pc = point(edge.c);
        for (const [from, to] of [[pa, pc], [pb, pc]]) {
          relationPositions.set(from, offset);
          relationPositions.set(to, offset + 3);
          offset += 6;
        }
      }
      relationGeometry.setDrawRange(0, offset / 3);
      relationGeometry.attributes.position.needsUpdate = true;
    };

    // Topology B: Six-Axis 4D Sierpinski Hypercube & Orthoplex Substrate
    const tesseractGroup = new THREE.Group();

    // 1. 4D Hypercube Vertices (+/-1, +/-1, +/-1, +/-1) and 32 Edges
    const hypercube4D: number[][] = [];
    for (let i = 0; i < 16; i++) {
      hypercube4D.push([
        (i & 1) ? 1 : -1,
        (i & 2) ? 1 : -1,
        (i & 4) ? 1 : -1,
        (i & 8) ? 1 : -1,
      ]);
    }
    const tesseractEdges: [number, number][] = [];
    for (let i = 0; i < 16; i++) {
      for (let j = i + 1; j < 16; j++) {
        let diff = 0;
        for (let k = 0; k < 4; k++) if (hypercube4D[i][k] !== hypercube4D[j][k]) diff++;
        if (diff === 1) tesseractEdges.push([i, j]);
      }
    }

    // 2. 4D S^3 16-Cell Orthoplex Vertices (8 vertices) and 24 Edges
    const orthoplex4D: number[][] = [
      [1.414, 0, 0, 0], [-1.414, 0, 0, 0],
      [0, 1.414, 0, 0], [0, -1.414, 0, 0],
      [0, 0, 1.414, 0], [0, 0, -1.414, 0],
      [0, 0, 0, 1.414], [0, 0, 0, -1.414],
    ];
    const orthoplexEdges: [number, number][] = [];
    for (let i = 0; i < 8; i++) {
      for (let j = i + 1; j < 8; j++) {
        if (Math.floor(i / 2) !== Math.floor(j / 2)) {
          orthoplexEdges.push([i, j]);
        }
      }
    }

    // 3. Sierpinski Midpoints (Fractal Octahedral/Tetrahedral recursive edges)
    const sierpinskiMidpoints4D: number[][] = [];
    for (let e = 0; e < tesseractEdges.length; e++) {
      const v1 = hypercube4D[tesseractEdges[e][0]];
      const v2 = hypercube4D[tesseractEdges[e][1]];
      sierpinskiMidpoints4D.push([
        (v1[0] + v2[0]) * 0.5,
        (v1[1] + v2[1]) * 0.5,
        (v1[2] + v2[2]) * 0.5,
        (v1[3] + v2[3]) * 0.5,
      ]);
    }
    const sierpinskiEdges: [number, number][] = [];
    for (let i = 0; i < sierpinskiMidpoints4D.length; i++) {
      for (let j = i + 1; j < sierpinskiMidpoints4D.length; j++) {
        let distSq = 0;
        for (let k = 0; k < 4; k++) {
          const d = sierpinskiMidpoints4D[i][k] - sierpinskiMidpoints4D[j][k];
          distSq += d * d;
        }
        if (distSq > 0.8 && distSq < 1.25) {
          sierpinskiEdges.push([i, j]);
        }
      }
    }

    // Line Geometries
    const tessLineGeo = new THREE.BufferGeometry();
    const tessPositions = new Float32Array(tesseractEdges.length * 6);
    tessLineGeo.setAttribute('position', new THREE.BufferAttribute(tessPositions, 3));
    const tessLineMat = new THREE.LineBasicMaterial({
      color: 0x00f2ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      linewidth: 2,
    });
    const tesseractLines = new THREE.LineSegments(tessLineGeo, tessLineMat);
    tesseractGroup.add(tesseractLines);

    const orthoLineGeo = new THREE.BufferGeometry();
    const orthoPositions = new Float32Array(orthoplexEdges.length * 6);
    orthoLineGeo.setAttribute('position', new THREE.BufferAttribute(orthoPositions, 3));
    const orthoLineMat = new THREE.LineBasicMaterial({
      color: 0xff007f,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
    });
    const orthoLines = new THREE.LineSegments(orthoLineGeo, orthoLineMat);
    tesseractGroup.add(orthoLines);

    const sierpLineGeo = new THREE.BufferGeometry();
    const sierpPositions = new Float32Array(sierpinskiEdges.length * 6);
    sierpLineGeo.setAttribute('position', new THREE.BufferAttribute(sierpPositions, 3));
    const sierpLineMat = new THREE.LineBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    });
    const sierpLines = new THREE.LineSegments(sierpLineGeo, sierpLineMat);
    tesseractGroup.add(sierpLines);

    // 4. Solenoidal Field Streamlines (Div(Curl a) = 0)
    const SOLENOIDAL_STREAMLINE_COUNT = 12;
    const SOLENOIDAL_PTS = 20;
    const solenoidalLineGeo = new THREE.BufferGeometry();
    const solenoidalPositions = new Float32Array(SOLENOIDAL_STREAMLINE_COUNT * (SOLENOIDAL_PTS - 1) * 6);
    solenoidalLineGeo.setAttribute('position', new THREE.BufferAttribute(solenoidalPositions, 3));
    const solenoidalLineMat = new THREE.LineBasicMaterial({
      color: 0x00ffcc,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
    });
    const solenoidalLines = new THREE.LineSegments(solenoidalLineGeo, solenoidalLineMat);
    tesseractGroup.add(solenoidalLines);

    topologiesGroup.add(tesseractGroup);

    // =========================================================================
    // TOPOLOGY M: MATHEMATICAL RESONANCE DEFORMABLE BACKGROUND MANIFOLD MESH
    // =========================================================================
    // Directly maps real-time system entropy values (from QuantumEntropyPanel)
    // to geometric distortion parameters Δz(x, y, t) on the background substrate.
    const resonanceGroup = new THREE.Group();
    resonanceGroup.position.set(0, 0, -48);

    const resonanceSegments = 72;
    const resonanceGeo = new THREE.PlaneGeometry(360, 360, resonanceSegments, resonanceSegments);
    const resonanceBasePositions = resonanceGeo.attributes.position.clone();

    const resonanceMat = new THREE.MeshStandardMaterial({
      color: 0x00f2ff,
      roughness: 0.25,
      metalness: 0.85,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      wireframe: false,
    });
    const resonanceMesh = new THREE.Mesh(resonanceGeo, resonanceMat);
    resonanceGroup.add(resonanceMesh);

    const resonanceWireMat = new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const resonanceWireMesh = new THREE.Mesh(resonanceGeo, resonanceWireMat);
    resonanceGroup.add(resonanceWireMesh);

    // Soliton concentric rings along the manifold
    const solitonRings: THREE.Line[] = [];
    const solitonCount = 6;
    for (let r = 0; r < solitonCount; r++) {
      const ringRadius = 24 + r * 20;
      const ringPts = 64;
      const pts: THREE.Vector3[] = [];
      for (let p = 0; p <= ringPts; p++) {
        const theta = (p / ringPts) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(theta) * ringRadius, Math.sin(theta) * ringRadius, 0));
      }
      const rGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const rMat = new THREE.LineBasicMaterial({
        color: 0x00f2ff,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ringLine = new THREE.Line(rGeo, rMat);
      ringLine.position.z = 1.2;
      resonanceGroup.add(ringLine);
      solitonRings.push(ringLine);
    }
    topologiesGroup.add(resonanceGroup);
    const singularityGroup = new THREE.Group();
    const coreSphereGeo = new THREE.SphereGeometry(14, 32, 32);
    const coreSphereMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const coreSphere = new THREE.Mesh(coreSphereGeo, coreSphereMat);
    singularityGroup.add(coreSphere);

    const accretionGeo = new THREE.RingGeometry(18, 48, 64);
    const accretionMat = new THREE.MeshBasicMaterial({
      color: 0xff003c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    });
    const accretionRing = new THREE.Mesh(accretionGeo, accretionMat);
    accretionRing.rotation.x = Math.PI * 0.42;
    singularityGroup.add(accretionRing);
    topologiesGroup.add(singularityGroup);

    // Topology D: Neural Synaptic Mesh
    const neuralGroup = new THREE.Group();
    const neuronCount = 42;
    const neuronPositions: THREE.Vector3[] = [];
    const neuronMat = new THREE.MeshBasicMaterial({ color: 0xffd700, wireframe: true, transparent: true, opacity: 0.8 });
    for (let i = 0; i < neuronCount; i++) {
      const pos = new THREE.Vector3(
        (Math.random() - 0.5) * 80,
        (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 60
      );
      neuronPositions.push(pos);
      const nGeo = new THREE.SphereGeometry(1.8, 12, 12);
      const nMesh = new THREE.Mesh(nGeo, neuronMat);
      nMesh.position.copy(pos);
      neuralGroup.add(nMesh);
    }
    const axonGeo = new THREE.BufferGeometry();
    const axonPosList: number[] = [];
    for (let i = 0; i < neuronCount; i++) {
      for (let j = i + 1; j < neuronCount; j++) {
        if (neuronPositions[i].distanceTo(neuronPositions[j]) < 28) {
          axonPosList.push(
            neuronPositions[i].x, neuronPositions[i].y, neuronPositions[i].z,
            neuronPositions[j].x, neuronPositions[j].y, neuronPositions[j].z
          );
        }
      }
    }
    axonGeo.setAttribute('position', new THREE.Float32BufferAttribute(axonPosList, 3));
    const axonMat = new THREE.LineBasicMaterial({ color: 0x00f2ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending });
    const axonLines = new THREE.LineSegments(axonGeo, axonMat);
    neuralGroup.add(axonLines);
    topologiesGroup.add(neuralGroup);

    // Topology E: 7-Galaxy Relativistic Orbitals
    const galaxyGroup = new THREE.Group();
    const orbitalRings = [30, 48, 66, 84, 102, 120, 138];
    orbitalRings.forEach((r, idx) => {
      const ringGeo = new THREE.RingGeometry(r, r + 0.8, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0xa855f7 : 0x00f2ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
      });
      const rMesh = new THREE.Mesh(ringGeo, ringMat);
      rMesh.rotation.x = Math.PI * 0.35 + idx * 0.08;
      rMesh.rotation.y = idx * 0.18;
      galaxyGroup.add(rMesh);
    });
    topologiesGroup.add(galaxyGroup);

    // Topology F: DNA Double Helix
    const dnaGroup = new THREE.Group();
    const dnaSteps = 40;
    const strandRadius = 14;
    const strandLength = 80;
    const dnaPoints: number[] = [];
    for (let i = 0; i < dnaSteps; i++) {
      const t = (i / dnaSteps) * Math.PI * 4;
      const y = (i / dnaSteps) * strandLength - strandLength / 2;
      const x1 = Math.cos(t) * strandRadius;
      const z1 = Math.sin(t) * strandRadius;
      const x2 = Math.cos(t + Math.PI) * strandRadius;
      const z2 = Math.sin(t + Math.PI) * strandRadius;
      // Base pair connector
      dnaPoints.push(x1, y, z1, x2, y, z2);
    }
    const dnaGeo = new THREE.BufferGeometry();
    dnaGeo.setAttribute('position', new THREE.Float32BufferAttribute(dnaPoints, 3));
    const dnaMat = new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending });
    const dnaMesh = new THREE.LineSegments(dnaGeo, dnaMat);
    dnaGroup.add(dnaMesh);
    topologiesGroup.add(dnaGroup);

    // Topology G: Filesystem Galaxy (VFS) with live hierarchy links
    const galaxyVfsGroup = new THREE.Group();
    const vfsNodes: VfsStarNode[] = [];
    scene.add(galaxyVfsGroup);

    const hashPathCoord = (str: string, salt: number): number => {
      let h = 2166136261 ^ salt;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return ((h >>> 0) % 10000) / 10000;
    };

    function buildFilesystemGalaxy() {
      // Clear existing meshes and hierarchy lines with full GPU disposal
      while (galaxyVfsGroup.children.length > 0) {
        const child = galaxyVfsGroup.children[0];
        if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
        galaxyVfsGroup.remove(child);
      }
      vfsNodes.length = 0;

      const flatNodes: { name: string; node: VfsNode; path: string; parentPath: string; depth: number }[] = [];
      const recurse = (curr: VfsNode, path: string, depth: number) => {
        if (!curr.children) return;
        Object.entries(curr.children).forEach(([name, child]) => {
          const fullPath = path === '/' ? `/${name}` : `${path}/${name}`;
          flatNodes.push({ name, node: child, path: fullPath, parentPath: path, depth });
          if (child.type === 'directory') recurse(child, fullPath, depth + 1);
        });
      };
      const rootNode = vfs.getNode('/', '/').node;
      if (rootNode) recurse(rootNode, '/', 0);

      // Root singularity anchor at origin
      const pathPositions = new Map<string, THREE.Vector3>();
      pathPositions.set('/', new THREE.Vector3(0, 0, 0));

      const rootGeo = new THREE.OctahedronGeometry(4.2, 1);
      const rootMat = new THREE.MeshPhongMaterial({
        color: 0xf472b6,
        emissive: 0xa855f7,
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.9,
        shininess: 120,
      });
      const rootMesh = new THREE.Mesh(rootGeo, rootMat);
      galaxyVfsGroup.add(rootMesh);

      // Layout in a deterministic spiral galaxy formation
      const total = Math.max(1, flatNodes.length);
      flatNodes.forEach((item, idx) => {
        const phi = Math.acos(-1 + (2 * (idx + 0.5)) / total);
        const theta = Math.sqrt(total * Math.PI) * phi + hashPathCoord(item.path, 11) * 0.4;

        const spiralFactor = idx * 0.22;
        const radius = 24 + item.depth * 36 + hashPathCoord(item.path, 29) * 16 + spiralFactor;
        const x = radius * Math.sin(phi) * Math.cos(theta);
        const y = radius * Math.sin(phi) * Math.sin(theta);
        const z = radius * Math.cos(phi);

        const isDir = item.node.type === 'directory';
        const geo = isDir
          ? new THREE.IcosahedronGeometry(3.1, 1)
          : new THREE.BoxGeometry(2.1, 2.1, 2.1);

        const color = isDir ? 0xa855f7 : 0x00f2ff;
        const mat = new THREE.MeshPhongMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.55,
          transparent: true,
          opacity: 0.85,
          shininess: 100,
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        galaxyVfsGroup.add(mesh);
        pathPositions.set(item.path, mesh.position.clone());

        vfsNodes.push({
          mesh,
          label: item.name,
          path: item.path,
          type: item.node.type,
          data: item.node,
          velocity: new THREE.Vector3(
            (hashPathCoord(item.path, 3) - 0.5) * 0.08,
            (hashPathCoord(item.path, 7) - 0.5) * 0.08,
            (hashPathCoord(item.path, 13) - 0.5) * 0.08
          ),
          originalPos: mesh.position.clone(),
        });
      });

      // Connect parent directories to their children with translucent vector filaments
      const linkVerts: number[] = [];
      flatNodes.forEach((item) => {
        const pPos = pathPositions.get(item.parentPath);
        const cPos = pathPositions.get(item.path);
        if (pPos && cPos) {
          linkVerts.push(pPos.x, pPos.y, pPos.z, cPos.x, cPos.y, cPos.z);
        }
      });
      if (linkVerts.length > 0) {
        const linkGeo = new THREE.BufferGeometry();
        linkGeo.setAttribute('position', new THREE.Float32BufferAttribute(linkVerts, 3));
        const linkMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.32,
          blending: THREE.AdditiveBlending,
        });
        const links = new THREE.LineSegments(linkGeo, linkMat);
        galaxyVfsGroup.add(links);
      }
    }

    buildFilesystemGalaxy();

    // Topology H: Robotics Lab (Laser Grid + Manipulators)
    const roboticsLabGroup = new THREE.Group();
    const gridHelper = new THREE.GridHelper(200, 20, 0x00f2ff, 0x02050b);
    gridHelper.position.y = -50;
    roboticsLabGroup.add(gridHelper);
    const armGeo = new THREE.BoxGeometry(4, 30, 4);
    const armMat = new THREE.MeshPhongMaterial({ color: 0x64748b, emissive: 0x334155 });
    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.set(0, -35, 0);
    roboticsLabGroup.add(arm);
    topologiesGroup.add(roboticsLabGroup);

    // Topology I: Protein Fold (AlphaFold Cinematic Flow Ribbon & Secondary Structures)
    const proteinFoldGroup = new THREE.Group();
    const proteinModel = alphaFoldService.getActiveModel();
    const proteinCurve = new THREE.CatmullRomCurve3(proteinModel.points, false, 'centripetal', 0.5);

    // Primary backbone ribbon tube
    const proteinGeo = new THREE.TubeGeometry(proteinCurve, 200, 1.8, 12, false);
    const proteinMat = new THREE.MeshPhongMaterial({
      color: 0x10b981,
      emissive: 0x064e3b,
      specular: 0x38bdf8,
      shininess: 80,
      wireframe: false,
      transparent: true,
      opacity: 0.92,
    });
    const proteinMesh = new THREE.Mesh(proteinGeo, proteinMat);
    proteinFoldGroup.add(proteinMesh);

    // Secondary holographic outer glow ribbon (flat wireframe envelope)
    const outerRibbonGeo = new THREE.TubeGeometry(proteinCurve, 200, 3.2, 6, false);
    const outerRibbonMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
    });
    const outerRibbonMesh = new THREE.Mesh(outerRibbonGeo, outerRibbonMat);
    proteinFoldGroup.add(outerRibbonMesh);

    // Residue CA atom beads & secondary structure color nodes
    const residueBeadsGroup = new THREE.Group();
    const beadGeo = new THREE.SphereGeometry(1.2, 10, 10);
    const beadInstances = proteinModel.residues.filter((_, idx) => idx % 2 === 0);
    beadInstances.forEach((r) => {
      const beadMat = new THREE.MeshPhongMaterial({
        color: new THREE.Color(r.colorHex),
        emissive: new THREE.Color(r.colorHex),
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.85,
      });
      const beadMesh = new THREE.Mesh(beadGeo, beadMat);
      beadMesh.position.set(r.position[0], r.position[1], r.position[2]);
      residueBeadsGroup.add(beadMesh);
    });
    proteinFoldGroup.add(residueBeadsGroup);

    // Helical hydrogen bond rung cross struts
    const hBondGroup = new THREE.Group();
    const hBondMat = new THREE.LineBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
    });
    const hBondPoints: number[] = [];
    for (let i = 0; i < proteinModel.points.length - 4; i += 3) {
      const p1 = proteinModel.points[i];
      const p2 = proteinModel.points[i + 4];
      if (p1 && p2 && p1.distanceTo(p2) < 14) {
        hBondPoints.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      }
    }
    const hBondGeo = new THREE.BufferGeometry();
    hBondGeo.setAttribute('position', new THREE.Float32BufferAttribute(hBondPoints, 3));
    const hBondLines = new THREE.LineSegments(hBondGeo, hBondMat);
    hBondGroup.add(hBondLines);
    proteinFoldGroup.add(hBondGroup);

    topologiesGroup.add(proteinFoldGroup);

    // Topology J: Earth NASA (Planetary Mesh + Satellites)
    const earthNasaGroup = new THREE.Group();
    const earthGeo = new THREE.SphereGeometry(40, 64, 64);
    const earthMat = new THREE.MeshPhongMaterial({ 
      color: 0x1e3a8a, 
      emissive: 0x1d4ed8, 
      emissiveIntensity: 0.2,
      wireframe: true 
    });
    const earth = new THREE.Mesh(earthGeo, earthMat);
    earthNasaGroup.add(earth);
    // Add satellite rings
    for (let i = 0; i < 3; i++) {
      const ringGeo = new THREE.TorusGeometry(55 + i * 10, 0.2, 8, 100);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f2ff, transparent: true, opacity: 0.4 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2 + (Math.random() - 0.5);
      ring.rotation.y = (Math.random() - 0.5);
      earthNasaGroup.add(ring);
    }
    topologiesGroup.add(earthNasaGroup);

    // Topology: Spindle
    const spindleGroup = new THREE.Group();
    const spindleTopGeo = new THREE.ConeGeometry(14, 40, 24);
    const spindleBotGeo = new THREE.ConeGeometry(14, 40, 24);
    const spindleMat = new THREE.MeshPhongMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      wireframe: true,
      transparent: true,
      opacity: 0.85
    });
    const spindleTop = new THREE.Mesh(spindleTopGeo, spindleMat);
    spindleTop.position.y = 18;
    spindleGroup.add(spindleTop);
    const spindleBot = new THREE.Mesh(spindleBotGeo, spindleMat);
    spindleBot.position.y = -18;
    spindleBot.rotation.x = Math.PI;
    spindleGroup.add(spindleBot);

    const spindleRingGeo = new THREE.TorusGeometry(22, 0.5, 16, 64);
    const spindleRingMat = new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.6 });
    const spindleRing = new THREE.Mesh(spindleRingGeo, spindleRingMat);
    spindleRing.rotation.x = Math.PI / 2;
    spindleGroup.add(spindleRing);
    topologiesGroup.add(spindleGroup);

    // Topology K: Forest (Organic Biosphere / Nature)
    const forestGroup = new THREE.Group();
    const terrainGeo = new THREE.PlaneGeometry(200, 200, 32, 32);
    const terrainPos = terrainGeo.attributes.position;
    for (let i = 0; i < terrainPos.count; i++) {
      const vx = terrainPos.getX(i);
      const vy = terrainPos.getY(i);
      const vz = Math.sin(vx * 0.05) * Math.cos(vy * 0.05) * 8 + Math.sin(vx * 0.1) * 3;
      terrainPos.setZ(i, vz);
    }
    terrainGeo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0x064e3b,
      roughness: 0.8,
      metalness: 0.1,
      wireframe: false,
      flatShading: true,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.rotation.x = -Math.PI / 2;
    terrainMesh.position.y = -35;
    forestGroup.add(terrainMesh);

    const treeGroup = new THREE.Group();
    forestGroup.add(treeGroup);
    const treeCount = 32;
    const treeTrunkGeo = new THREE.CylinderGeometry(0.8, 1.4, 10, 6);
    const treeCanopy1Geo = new THREE.ConeGeometry(6, 9, 6);
    const treeCanopy2Geo = new THREE.ConeGeometry(4.5, 7.5, 6);
    const treeCanopy3Geo = new THREE.ConeGeometry(3, 6, 6);

    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    const treeCanopyMat1 = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.6, flatShading: true });
    const treeCanopyMat2 = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.5, flatShading: true });
    const treeCanopyMat3 = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.4, flatShading: true });

    interface TreeInstance {
      group: THREE.Group;
      canopyGroup: THREE.Group;
      baseX: number;
      baseZ: number;
      swaySpeed: number;
      swayOffset: number;
    }
    const treeInstances: TreeInstance[] = [];

    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.6;
      const radius = 22 + (i * 4.2) % 70;
      const tx = Math.cos(angle) * radius + (Math.sin(i * 77) * 6);
      const tz = Math.sin(angle) * radius + (Math.cos(i * 43) * 6);
      const ty = -35 + (Math.sin(tx * 0.05) * Math.cos(-tz * 0.05) * 8 + Math.sin(tx * 0.1) * 3);

      const tGroup = new THREE.Group();
      const heightScale = 0.7 + (i % 5) * 0.15;
      tGroup.position.set(tx, ty, tz);

      const trunk = new THREE.Mesh(treeTrunkGeo, treeTrunkMat);
      trunk.position.y = 5 * heightScale;
      trunk.scale.set(heightScale, heightScale, heightScale);
      tGroup.add(trunk);

      const canopyGroup = new THREE.Group();
      const c1 = new THREE.Mesh(treeCanopy1Geo, treeCanopyMat1);
      c1.position.y = 12 * heightScale;
      c1.scale.set(heightScale, heightScale, heightScale);
      canopyGroup.add(c1);

      const c2 = new THREE.Mesh(treeCanopy2Geo, treeCanopyMat2);
      c2.position.y = 17 * heightScale;
      c2.scale.set(heightScale, heightScale, heightScale);
      canopyGroup.add(c2);

      const c3 = new THREE.Mesh(treeCanopy3Geo, treeCanopyMat3);
      c3.position.y = 21 * heightScale;
      c3.scale.set(heightScale, heightScale, heightScale);
      canopyGroup.add(c3);

      tGroup.add(canopyGroup);
      treeGroup.add(tGroup);

      treeInstances.push({
        group: tGroup,
        canopyGroup,
        baseX: tx,
        baseZ: tz,
        swaySpeed: 1.0 + (i % 4) * 0.35,
        swayOffset: i * 0.8,
      });
    }

    const fireflyCount = 90;
    const fireflyGeo = new THREE.BufferGeometry();
    const fireflyPos = new Float32Array(fireflyCount * 3);
    const fireflyOrigPos: { x: number; y: number; z: number; speed: number; phase: number }[] = [];
    for (let i = 0; i < fireflyCount; i++) {
      const fx = (Math.random() - 0.5) * 150;
      const fy = -25 + Math.random() * 55;
      const fz = (Math.random() - 0.5) * 150;
      fireflyPos[i * 3] = fx;
      fireflyPos[i * 3 + 1] = fy;
      fireflyPos[i * 3 + 2] = fz;
      fireflyOrigPos.push({
        x: fx, y: fy, z: fz,
        speed: 0.6 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2
      });
    }
    fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
    const fireflyMat = new THREE.PointsMaterial({
      color: 0xa7f3d0,
      size: 2.8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMat);
    forestGroup.add(fireflyPoints);
    topologiesGroup.add(forestGroup);

    // Topology L: Cybercity (Technology / Cyberpunk Matrix)
    const cybercityGroup = new THREE.Group();
    const cityGroundGrid = new THREE.GridHelper(240, 24, 0x00f3ff, 0x1e1b4b);
    cityGroundGrid.position.y = -35;
    cybercityGroup.add(cityGroundGrid);

    const bldgMatBase = new THREE.MeshPhongMaterial({
      color: 0x090d16,
      emissive: 0x020617,
      specular: 0x00f2ff,
      shininess: 30,
    });
    const windowMat = new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const spireMat = new THREE.MeshBasicMaterial({ color: 0xff007f });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x00f2ff });

    const buildings: {
      mesh: THREE.Mesh;
      spire?: THREE.Mesh;
      baseHeight: number;
      eqIndex: number;
      pulseRate: number;
    }[] = [];
    const cityGeos: THREE.BufferGeometry[] = [];

    let cSeed = 42;
    const cRandom = () => {
      const x = Math.sin(cSeed++) * 10000;
      return x - Math.floor(x);
    };

    for (let r = -3; r <= 3; r++) {
      for (let c = -3; c <= 3; c++) {
        if (Math.abs(r) <= 1 && Math.abs(c) <= 1) continue;
        const bx = c * 26 + (cRandom() - 0.5) * 6;
        const bz = r * 26 + (cRandom() - 0.5) * 6;
        const bw = 9 + cRandom() * 8;
        const bd = 9 + cRandom() * 8;
        const bh = 25 + cRandom() * 65;

        const bldgGeo = new THREE.BoxGeometry(bw, bh, bd);
        cityGeos.push(bldgGeo);
        const bldg = new THREE.Mesh(bldgGeo, bldgMatBase);
        bldg.position.set(bx, -35 + bh / 2, bz);

        const wireGeo = new THREE.BoxGeometry(bw + 0.3, bh + 0.3, bd + 0.3);
        cityGeos.push(wireGeo);
        const wire = new THREE.Mesh(wireGeo, windowMat);
        bldg.add(wire);

        let spireMesh: THREE.Mesh | undefined;
        if (bh > 45) {
          const spireGeo = new THREE.CylinderGeometry(0.2, 0.6, 12, 6);
          cityGeos.push(spireGeo);
          spireMesh = new THREE.Mesh(spireGeo, spireMat);
          spireMesh.position.set(0, bh / 2 + 6, 0);

          const beaconGeo = new THREE.SphereGeometry(0.8, 8, 8);
          cityGeos.push(beaconGeo);
          const beacon = new THREE.Mesh(beaconGeo, beaconMat);
          beacon.position.set(0, 6, 0);
          spireMesh.add(beacon);
          bldg.add(spireMesh);
        }

        cybercityGroup.add(bldg);
        buildings.push({
          mesh: bldg,
          spire: spireMesh,
          baseHeight: bh,
          eqIndex: (r + 3) * 7 + (c + 3),
          pulseRate: 1.0 + cRandom() * 2.0,
        });
      }
    }

    const trafficCount = 120;
    const trafficGeo = new THREE.BufferGeometry();
    const trafficPos = new Float32Array(trafficCount * 3);
    const trafficVel: { x: number; z: number; speed: number }[] = [];

    for (let i = 0; i < trafficCount; i++) {
      const isXDirection = Math.random() > 0.5;
      const laneCoord = (Math.floor(Math.random() * 7) - 3) * 26;
      const laneY = -33 + (Math.floor(Math.random() * 3) * 15);
      const span = (Math.random() - 0.5) * 190;
      const speed = (0.6 + Math.random() * 1.6) * (Math.random() > 0.5 ? 1 : -1);

      if (isXDirection) {
        trafficPos[i * 3] = span;
        trafficPos[i * 3 + 1] = laneY;
        trafficPos[i * 3 + 2] = laneCoord;
        trafficVel.push({ x: speed, z: 0, speed });
      } else {
        trafficPos[i * 3] = laneCoord;
        trafficPos[i * 3 + 1] = laneY;
        trafficPos[i * 3 + 2] = span;
        trafficVel.push({ x: 0, z: speed, speed });
      }
    }
    trafficGeo.setAttribute('position', new THREE.BufferAttribute(trafficPos, 3));
    const trafficMat = new THREE.PointsMaterial({
      color: 0xff007f,
      size: 2.4,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const trafficPoints = new THREE.Points(trafficGeo, trafficMat);
    cybercityGroup.add(trafficPoints);
    topologiesGroup.add(cybercityGroup);

    // =========================================================================
    // TOPOLOGY H: PROCEDURAL HUMANDROID EMBODIMENT AVATAR (COMPOSITE PBR RIG)
    // Evolves progressively in silhouette solidity, crown complexity, posture,
    // iris luminosity, and gesture expressiveness as computations, files,
    // hardware capabilities, and personality traits mature.
    // =========================================================================
    const humandroidDisposables: Array<{ dispose: () => void }> = [];
    const trackHGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      humandroidDisposables.push(g);
      return g;
    };
    const trackHMat = <T extends THREE.Material>(m: T): T => {
      humandroidDisposables.push(m);
      return m;
    };

    const humandroidGroup = new THREE.Group();
    humandroidGroup.visible = false;

    const humandroidShellMat = trackHMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        emissive: 0x06192e,
        emissiveIntensity: 0.45,
        metalness: 0.78,
        roughness: 0.24,
        clearcoat: 0.65,
        clearcoatRoughness: 0.16,
        transparent: true,
        opacity: 0.85,
      })
    );

    const humandroidDarkTrimMat = trackHMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x0f172a,
        emissiveIntensity: 0.25,
        metalness: 0.65,
        roughness: 0.54,
        transparent: true,
        opacity: 0.9,
      })
    );

    const humandroidVisorMat = trackHMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x09111f,
        emissive: 0x00f2ff,
        emissiveIntensity: 0.18,
        metalness: 0.25,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.78,
      })
    );

    const humandroidGlowMat = trackHMat(
      new THREE.MeshStandardMaterial({
        color: 0x00f2ff,
        emissive: 0x00f2ff,
        emissiveIntensity: 1.65,
        metalness: 0.15,
        roughness: 0.18,
        transparent: true,
        opacity: 0.94,
      })
    );

    const humandroidAccentMat = trackHMat(
      new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0xa855f7,
        emissiveIntensity: 1.45,
        metalness: 0.35,
        roughness: 0.26,
        transparent: true,
        opacity: 0.9,
      })
    );

    const humandroidWireMat = trackHMat(
      new THREE.MeshBasicMaterial({
        color: 0x00f2ff,
        wireframe: true,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
      })
    );

    // 1. Sculpted Lathe Torso + Gossamer Wireframe Lattice Overlay
    const torsoLathePoints = [
      new THREE.Vector2(0.01, -9.5),
      new THREE.Vector2(5.2, -9.2),
      new THREE.Vector2(4.4, -4.8),
      new THREE.Vector2(4.9, -0.5),
      new THREE.Vector2(7.6, 5.2),
      new THREE.Vector2(8.4, 8.2),
      new THREE.Vector2(5.8, 10.6),
      new THREE.Vector2(2.6, 11.4),
      new THREE.Vector2(0.01, 11.4),
    ];
    const torsoGeo = trackHGeo(new THREE.LatheGeometry(torsoLathePoints, 24));
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 4, 0);
    const torsoMesh = new THREE.Mesh(torsoGeo, humandroidShellMat);
    torsoMesh.scale.set(1.08, 1.0, 0.68);
    const torsoWireMesh = new THREE.Mesh(torsoGeo, humandroidWireMat);
    torsoWireMesh.scale.set(1.13, 1.02, 0.72);
    torsoGroup.add(torsoMesh, torsoWireMesh);

    // Beveled Hexagonal Sternum Armor Frame
    const sternumShape = new THREE.Shape();
    sternumShape.moveTo(0, 5.4);
    sternumShape.lineTo(4.2, 2.2);
    sternumShape.lineTo(3.1, -4.4);
    sternumShape.lineTo(0, -6.4);
    sternumShape.lineTo(-3.1, -4.4);
    sternumShape.lineTo(-4.2, 2.2);
    sternumShape.closePath();
    const sternumGeo = trackHGeo(
      new THREE.ExtrudeGeometry(sternumShape, {
        depth: 1.4,
        bevelEnabled: true,
        bevelThickness: 0.45,
        bevelSize: 0.4,
        bevelSegments: 2,
      })
    );
    const sternumMesh = new THREE.Mesh(sternumGeo, humandroidDarkTrimMat);
    sternumMesh.position.set(0, 3.6, 4.1);
    torsoGroup.add(sternumMesh);

    // Heart Core & Resonant Torus Collar
    const heartCoreGeo = trackHGeo(new THREE.IcosahedronGeometry(2.35, 1));
    const heartCoreMesh = new THREE.Mesh(heartCoreGeo, humandroidGlowMat);
    heartCoreMesh.position.set(0, 4.2, 5.8);
    const heartRingGeo = trackHGeo(new THREE.TorusGeometry(3.4, 0.24, 12, 36));
    const heartRingMesh = new THREE.Mesh(heartRingGeo, humandroidAccentMat);
    heartRingMesh.position.set(0, 4.2, 5.75);
    torsoGroup.add(heartCoreMesh, heartRingMesh);

    // Segmented Spine Vertebrae Discs
    const spineGroup = new THREE.Group();
    const vertebraGeo = trackHGeo(new THREE.CylinderGeometry(2.1, 2.3, 1.15, 12));
    const spineMeshes: THREE.Mesh[] = [];
    for (let sIdx = 0; sIdx < 5; sIdx++) {
      const vert = new THREE.Mesh(vertebraGeo, sIdx % 2 === 0 ? humandroidDarkTrimMat : humandroidShellMat);
      vert.position.set(0, -10.5 - sIdx * 2.1, -0.4);
      spineGroup.add(vert);
      spineMeshes.push(vert);
    }
    torsoGroup.add(spineGroup);

    // 2. Neck & Sculpted Cranium + Clearcoat Visor + Expressive Dual Eyes + Lip Resonator + Crown Halo
    const neckGeo = trackHGeo(new THREE.CylinderGeometry(1.9, 2.5, 4.0, 16));
    const neckMesh = new THREE.Mesh(neckGeo, humandroidDarkTrimMat);
    neckMesh.position.set(0, 13.0, 0);
    torsoGroup.add(neckMesh);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 19.6, 0.2);

    const craniumProfile = [
      new THREE.Vector2(0.01, -5.2),
      new THREE.Vector2(2.6, -4.8),
      new THREE.Vector2(3.9, -2.1),
      new THREE.Vector2(4.6, 1.2),
      new THREE.Vector2(4.4, 3.8),
      new THREE.Vector2(2.9, 5.7),
      new THREE.Vector2(0.01, 6.2),
    ];
    const craniumGeo = trackHGeo(new THREE.LatheGeometry(craniumProfile, 24));
    const craniumMesh = new THREE.Mesh(craniumGeo, humandroidShellMat);
    craniumMesh.scale.set(0.95, 1.0, 1.06);
    const craniumWire = new THREE.Mesh(craniumGeo, humandroidWireMat);
    craniumWire.scale.set(1.01, 1.04, 1.12);

    const visorGeo = trackHGeo(new THREE.SphereGeometry(4.55, 24, 18, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.28, Math.PI * 0.44));
    const visorMesh = new THREE.Mesh(visorGeo, humandroidVisorMat);
    visorMesh.rotation.y = Math.PI * 0.5;
    visorMesh.position.set(0, 0.2, 0.48);

    const irisGeo = trackHGeo(new THREE.TorusGeometry(0.68, 0.16, 10, 24));
    const pupilGeo = trackHGeo(new THREE.SphereGeometry(0.36, 12, 12));
    const leftEyeGroup = new THREE.Group();
    leftEyeGroup.position.set(-1.55, 0.75, 4.35);
    const leftIris = new THREE.Mesh(irisGeo, humandroidGlowMat);
    const leftPupil = new THREE.Mesh(pupilGeo, humandroidAccentMat);
    leftEyeGroup.add(leftIris, leftPupil);

    const rightEyeGroup = new THREE.Group();
    rightEyeGroup.position.set(1.55, 0.75, 4.35);
    const rightIris = new THREE.Mesh(irisGeo, humandroidGlowMat);
    const rightPupil = new THREE.Mesh(pupilGeo, humandroidAccentMat);
    rightEyeGroup.add(rightIris, rightPupil);

    const lipBarGeo = trackHGeo(new THREE.BoxGeometry(2.3, 0.28, 0.45));
    const lipBarMesh = new THREE.Mesh(lipBarGeo, humandroidGlowMat);
    lipBarMesh.position.set(0, -1.85, 4.38);

    // Harmonic Personality Crown (up to 6 concentric orbital halo tiers)
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 4.8, -0.3);
    const crownRings: THREE.Mesh[] = [];
    for (let cIdx = 0; cIdx < 6; cIdx++) {
      const cGeo = trackHGeo(new THREE.TorusGeometry(6.2 + cIdx * 1.45, 0.16 + (cIdx === 0 ? 0.08 : 0), 8, 42));
      const cMesh = new THREE.Mesh(cGeo, cIdx % 2 === 0 ? humandroidGlowMat : humandroidAccentMat);
      cMesh.rotation.x = Math.PI * 0.44 + cIdx * 0.14;
      cMesh.rotation.y = cIdx * 0.35;
      crownGroup.add(cMesh);
      crownRings.push(cMesh);
    }

    headGroup.add(craniumMesh, craniumWire, visorMesh, leftEyeGroup, rightEyeGroup, lipBarMesh, crownGroup);
    torsoGroup.add(headGroup);

    // 3. Articulated Left & Right Shoulder Pauldrons, Upper Arms, Forearms & Hands
    const pauldronGeo = trackHGeo(new THREE.OctahedronGeometry(3.1, 1));
    const upperArmGeo = trackHGeo(new THREE.CylinderGeometry(1.45, 1.15, 9.2, 12));
    const forearmGeo = trackHGeo(new THREE.CylinderGeometry(1.1, 0.85, 8.8, 12));
    const handGeo = trackHGeo(new THREE.IcosahedronGeometry(1.25, 0));

    const createArticulatedArm = (side: -1 | 1) => {
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.set(side * 10.6, 8.8, 0);

      const pauldron = new THREE.Mesh(pauldronGeo, humandroidShellMat);
      pauldron.scale.set(1.15, 0.82, 0.92);
      const pauldronTrim = new THREE.Mesh(pauldronGeo, humandroidWireMat);
      pauldronTrim.scale.set(1.22, 0.88, 0.98);
      shoulderPivot.add(pauldron, pauldronTrim);

      const upperArm = new THREE.Mesh(upperArmGeo, humandroidDarkTrimMat);
      upperArm.position.set(0, -5.0, 0);
      shoulderPivot.add(upperArm);

      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(0, -9.6, 0);
      const forearm = new THREE.Mesh(forearmGeo, humandroidShellMat);
      forearm.position.set(0, -4.4, 0);
      const hand = new THREE.Mesh(handGeo, humandroidGlowMat);
      hand.position.set(0, -9.4, 0);
      elbowPivot.add(forearm, hand);
      shoulderPivot.add(elbowPivot);

      return { shoulderPivot, elbowPivot, hand };
    };

    const leftArmRig = createArticulatedArm(-1);
    const rightArmRig = createArticulatedArm(1);
    torsoGroup.add(leftArmRig.shoulderPivot, rightArmRig.shoulderPivot);

    // 4. Pelvis & Floating Lower Limbs + Grounded Pedestal Resonance Ring & Capability Satellites
    const pelvisGeo = trackHGeo(new THREE.CylinderGeometry(4.4, 2.2, 4.6, 10));
    const pelvisMesh = new THREE.Mesh(pelvisGeo, humandroidDarkTrimMat);
    pelvisMesh.position.set(0, -18.8, 0);

    const thighGeo = trackHGeo(new THREE.CylinderGeometry(1.75, 1.15, 13.5, 12));
    const leftLegMesh = new THREE.Mesh(thighGeo, humandroidShellMat);
    leftLegMesh.position.set(-3.2, -26.5, 0);
    leftLegMesh.rotation.z = -0.05;
    const rightLegMesh = new THREE.Mesh(thighGeo, humandroidShellMat);
    rightLegMesh.position.set(3.2, -26.5, 0);
    rightLegMesh.rotation.z = 0.05;

    const baseRingGroup = new THREE.Group();
    baseRingGroup.position.set(0, -34.2, 0);
    const baseOuterRingGeo = trackHGeo(new THREE.TorusGeometry(18.5, 0.32, 10, 64));
    const baseOuterRing = new THREE.Mesh(baseOuterRingGeo, humandroidGlowMat);
    baseOuterRing.rotation.x = Math.PI / 2;
    const baseInnerRingGeo = trackHGeo(new THREE.TorusGeometry(12.4, 0.24, 10, 48));
    const baseInnerRing = new THREE.Mesh(baseInnerRingGeo, humandroidAccentMat);
    baseInnerRing.rotation.x = Math.PI / 2;
    baseRingGroup.add(baseOuterRing, baseInnerRing);

    // Capability Beacons orbiting base & chest (up to 7 for usb/webaudio/bluetooth/serial/hid/network/fs)
    const capBeaconGeo = trackHGeo(new THREE.OctahedronGeometry(1.05, 0));
    const capBeacons: THREE.Mesh[] = [];
    for (let bIdx = 0; bIdx < 7; bIdx++) {
      const beacon = new THREE.Mesh(capBeaconGeo, bIdx % 2 === 0 ? humandroidGlowMat : humandroidAccentMat);
      const theta = (bIdx / 7) * Math.PI * 2;
      beacon.position.set(Math.cos(theta) * 18.5, 1.5, Math.sin(theta) * 18.5);
      baseRingGroup.add(beacon);
      capBeacons.push(beacon);
    }

    humandroidGroup.add(torsoGroup, pelvisMesh, leftLegMesh, rightLegMesh, baseRingGroup);
    topologiesGroup.add(humandroidGroup);

    let smoothedHumandroidMorph = humandroidStateRef.current.morphProgress;
    let smoothedEyeDilate = 1.0;
    let smoothedPosturePitch = 0.0;

    // =========================================================================
    // VISUAL FEEDBACK LAYER: REAL-TIME SENTIMENT SHIFTER & QUADRATIC ATTRACTORS
    // =========================================================================
    const sentimentFeedbackGroup = new THREE.Group();
    scene.add(sentimentFeedbackGroup);

    // 1. Dynamic Sentiment Feedback Aura Shell (64-face geodesic faceted wireframe)
    const auraGeo = new THREE.IcosahedronGeometry(68, 2);
    const auraBasePositions = auraGeo.attributes.position.clone();
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    sentimentFeedbackGroup.add(auraMesh);

    // 2. Quadratic Equation (4x² - 5x - 12 = 0) Orbital Attractors
    // Roots: x1 = (5+√217)/8 ≈ 2.466, x2 = (5-√217)/8 ≈ -1.216
    const quadAttractorGroup = new THREE.Group();
    sentimentFeedbackGroup.add(quadAttractorGroup);

    // Singularity Node 1 (Root 1: +2.466)
    const root1Geo = new THREE.SphereGeometry(3.2, 16, 16);
    const root1Mat = new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending
    });
    const root1Mesh = new THREE.Mesh(root1Geo, root1Mat);
    quadAttractorGroup.add(root1Mesh);

    // Singularity Node 2 (Root 2: -1.216)
    const root2Geo = new THREE.SphereGeometry(2.4, 16, 16);
    const root2Mat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      wireframe: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending
    });
    const root2Mesh = new THREE.Mesh(root2Geo, root2Mat);
    quadAttractorGroup.add(root2Mesh);

    // Harmonic Trail connecting roots to active topology
    const rootTrailGeo = new THREE.BufferGeometry();
    const trailPositions = new Float32Array(64 * 3);
    rootTrailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const rootTrailMat = new THREE.LineBasicMaterial({
      color: 0x00ffcc,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending
    });
    const rootTrailLine = new THREE.Line(rootTrailGeo, rootTrailMat);
    quadAttractorGroup.add(rootTrailLine);

    // 4. 4,000 Interactive Vector Flow Particles
    const PARTICLE_COUNT = 4000;
    const pGeo = new THREE.BufferGeometry();
    const pPositions = new Float32Array(PARTICLE_COUNT * 3);
    const pColors = new Float32Array(PARTICLE_COUNT * 3);
    const pBase: { theta: number; phi: number; r: number; speed: number; waveOffset: number }[] = [];

    const c1 = new THREE.Color(0x00f2ff);
    const c2 = new THREE.Color(0xa855f7);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 35 + Math.random() * 150;

      pBase.push({ theta, phi, r, speed: 0.3 + Math.random() * 0.8, waveOffset: Math.random() * 10 });
      pPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pPositions[i * 3 + 2] = r * Math.cos(phi);

      const lerped = c1.clone().lerp(c2, Math.random());
      pColors[i * 3] = lerped.r;
      pColors[i * 3 + 1] = lerped.g;
      pColors[i * 3 + 2] = lerped.b;
    }

    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));

    const pMat = new THREE.PointsMaterial({
      size: 1.6,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const particleField = new THREE.Points(pGeo, pMat);
    scene.add(particleField);
    let activeParticleCount = PARTICLE_COUNT;
    let activePixelRatio = isHeadless ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    pGeo.setDrawRange(0, activeParticleCount);

    // Deterministic silhouette targets so particles progressively cohere into humandroid form
    const pHumandroidTargets = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const zone = i % 10;
      const u = ((i * 0.6180339887) % 1) * Math.PI * 2;
      const v = (((i * 0.3819660113) % 1) - 0.5) * 2;
      let tx = 0;
      let ty = 0;
      let tz = 0;

      if (zone < 2) {
        // Cranium & crown halo (20%)
        const rHead = 5.4 + (i % 5) * 0.65;
        tx = Math.cos(u) * Math.sqrt(Math.max(0.05, 1 - v * v)) * rHead;
        ty = 23.8 + v * rHead * 1.15;
        tz = Math.sin(u) * Math.sqrt(Math.max(0.05, 1 - v * v)) * rHead;
      } else if (zone < 6) {
        // Torso & heart-core torus field (40%)
        const waist = 5.0 + (v + 1) * 2.2;
        tx = Math.cos(u) * waist * 1.15;
        ty = 4.0 + v * 11.2;
        tz = Math.sin(u) * waist * 0.72;
      } else if (zone < 8) {
        // Articulated arms & open aura sleeves (20%)
        const side = i % 2 === 0 ? -1 : 1;
        const armFrac = ((i % 40) / 39);
        tx = side * (10.5 + armFrac * 5.2) + Math.cos(u) * 2.0;
        ty = 12.0 - armFrac * 18.5 + v * 1.4;
        tz = Math.sin(u) * 2.6 + armFrac * 3.5;
      } else if (zone === 8) {
        // Lower silhouette column (10%)
        const side = i % 2 === 0 ? -1 : 1;
        tx = side * 3.4 + Math.cos(u) * 2.1;
        ty = -22.0 + v * 10.5;
        tz = Math.sin(u) * 2.2;
      } else {
        // Grounded resonance orbit ring & crown halo particles (10%)
        const ringRadius = 18.5 + (v * 2.5);
        tx = Math.cos(u) * ringRadius;
        ty = i % 20 === 0 ? 29.0 + Math.sin(u * 2) * 1.6 : -34.2 + Math.sin(u * 3) * 1.4;
        tz = Math.sin(u) * ringRadius;
      }

      pHumandroidTargets[i * 3] = tx;
      pHumandroidTargets[i * 3 + 1] = ty;
      pHumandroidTargets[i * 3 + 2] = tz;
    }

    // 4b. 'Entropy Distortion' 3D Background Particle System (2,400 Quantum Variance Particles)
    // Driven in real time by QuantumEntropyPanel / quantumEntropyService entropy variance σ²
    const ENTROPY_PARTICLE_COUNT = 2400;
    const entropySpriteCanvas = document.createElement('canvas');
    entropySpriteCanvas.width = 64;
    entropySpriteCanvas.height = 64;
    const edSpriteCtx = entropySpriteCanvas.getContext('2d');
    if (edSpriteCtx) {
      const grad = edSpriteCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.28, 'rgba(210, 248, 255, 0.85)');
      grad.addColorStop(0.62, 'rgba(110, 210, 255, 0.25)');
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      edSpriteCtx.fillStyle = grad;
      edSpriteCtx.fillRect(0, 0, 64, 64);
    }
    const entropySpriteTex = new THREE.CanvasTexture(entropySpriteCanvas);
    entropySpriteTex.colorSpace = THREE.SRGBColorSpace;
    entropySpriteTex.generateMipmaps = false;
    entropySpriteTex.minFilter = THREE.LinearFilter;
    entropySpriteTex.magFilter = THREE.LinearFilter;

    const entropyDistortionGeo = new THREE.BufferGeometry();
    const edPositions = new Float32Array(ENTROPY_PARTICLE_COUNT * 3);
    const edColors = new Float32Array(ENTROPY_PARTICLE_COUNT * 3);
    // Flat typed arrays for cache-friendly, zero-GC per-frame updates
    const edBasePos = new Float32Array(ENTROPY_PARTICLE_COUNT * 3);
    const edSeeds = new Float32Array(ENTROPY_PARTICLE_COUNT * 4); // [phaseSeed, shellNorm, orbitSpeed, radialBias]

    for (let i = 0; i < ENTROPY_PARTICLE_COUNT; i++) {
      const shellNorm = (i % 3) / 2; // 0 = inner core shell, 0.5 = mid torus, 1 = outer halo
      const u = Math.random() * Math.PI * 2;
      const v = Math.random() * Math.PI * 2;
      let bx: number;
      let by: number;
      let bz: number;

      if (i % 3 === 1) {
        // Toroidal harmonic filament ring
        const R = 78 + (Math.random() - 0.5) * 26;
        const tube = 16 + Math.random() * 24;
        bx = (R + tube * Math.cos(v)) * Math.cos(u);
        by = tube * Math.sin(v) * 1.15;
        bz = (R + tube * Math.cos(v)) * Math.sin(u);
      } else {
        // Nested spherical quantum phase shells
        const phi = Math.acos(2 * Math.random() - 1);
        const radius = i % 3 === 0 ? 28 + Math.random() * 44 : 95 + Math.random() * 72;
        bx = radius * Math.sin(phi) * Math.cos(u);
        by = radius * Math.sin(phi) * Math.sin(u);
        bz = radius * Math.cos(phi);
      }

      const i3 = i * 3;
      edBasePos[i3] = bx;
      edBasePos[i3 + 1] = by;
      edBasePos[i3 + 2] = bz;
      edPositions[i3] = bx;
      edPositions[i3 + 1] = by;
      edPositions[i3 + 2] = bz;

      edColors[i3] = 0.0;
      edColors[i3 + 1] = 0.92;
      edColors[i3 + 2] = 1.0;

      const i4 = i * 4;
      edSeeds[i4] = Math.random() * Math.PI * 2; // phaseSeed
      edSeeds[i4 + 1] = shellNorm; // shellNorm
      edSeeds[i4 + 2] = 0.25 + Math.random() * 0.95; // orbitSpeed
      edSeeds[i4 + 3] = 0.5 + Math.random() * 1.1; // radialBias
    }

    entropyDistortionGeo.setAttribute('position', new THREE.BufferAttribute(edPositions, 3));
    entropyDistortionGeo.setAttribute('color', new THREE.BufferAttribute(edColors, 3));

    const entropyDistortionMat = new THREE.PointsMaterial({
      size: 2.6,
      map: entropySpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
    });

    const entropyDistortionPoints = new THREE.Points(entropyDistortionGeo, entropyDistortionMat);
    entropyDistortionPoints.frustumCulled = false;
    scene.add(entropyDistortionPoints);

    // Pre-allocated color & damping state for zero-GC Entropy Distortion updates
    const edCoolCol = new THREE.Color(0x00f2ff);
    const edEmeraldCol = new THREE.Color(0x10b981);
    const edVioletCol = new THREE.Color(0xa855f7);
    const edAmberCol = new THREE.Color(0xf59e0b);
    const edCrimsonCol = new THREE.Color(0xf43f5e);
    const edScratchColA = new THREE.Color();
    const edScratchColB = new THREE.Color();
    let smoothedEntropyIntensity = 0.14;
    let entropyWarpPhase = 0;

    // Mount Particle-In-Cell (PIC) Bathymetric Voice Resonator Face Substrate
    const picFaceMesh = BathymetricPicFaceEngine.initEngine();
    picFaceMesh.scale.set(40, 40, 40);
    picFaceMesh.position.set(0, 0, -40);
    scene.add(picFaceMesh);

    // =========================================================================
    // 3D VOID FREQUENCY WAVEFORM MATRIX & AUDIO SPECTRUM HORIZON RIBBON
    // =========================================================================
    const voidWaveformGroup = new THREE.Group();
    scene.add(voidWaveformGroup);

    // 1. 3D Cylindrical Audio Frequency Horizon Ribbon (128 Frequency Bins)
    const waveSegments = 128;
    const ribbonRadius = 90;
    const ribbonHeight = 32;
    const ribbonGeo = new THREE.CylinderGeometry(ribbonRadius, ribbonRadius + 6, ribbonHeight, waveSegments, 4, true);
    const ribbonBasePositions = ribbonGeo.attributes.position.clone();
    const ribbonMat = new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    voidWaveformGroup.add(ribbonMesh);

    // 2. 48 Radial 3D Spectrum Frequency Equalizer Pillars in the Void
    const pillarCount = 48;
    const pillarMeshes: THREE.Mesh[] = [];
    const pillarGeo = new THREE.CylinderGeometry(0.8, 1.2, 1, 8);
    const pillarRadius = 112;
    const pillarGroup = new THREE.Group();
    voidWaveformGroup.add(pillarGroup);

    for (let p = 0; p < pillarCount; p++) {
      const angle = (p / pillarCount) * Math.PI * 2;
      const px = Math.cos(angle) * pillarRadius;
      const pz = Math.sin(angle) * pillarRadius;
      const pMat = new THREE.MeshBasicMaterial({
        color: p % 2 === 0 ? 0x00f2ff : 0xa855f7,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(pillarGeo, pMat);
      mesh.position.set(px, 0, pz);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(px, 0, pz).normalize());
      pillarGroup.add(mesh);
      pillarMeshes.push(mesh);
    }

    // 3. Expanding Sonic Shockwave Rings in Void
    const shockwaveRings: { mesh: THREE.Mesh; scale: number; maxScale: number; speed: number; opacity: number }[] = [];
    const ringGeo = new THREE.RingGeometry(16, 18.5, 64);
    for (let s = 0; s < 3; s++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0x00f2ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const sMesh = new THREE.Mesh(ringGeo, sMat);
      sMesh.rotation.x = Math.PI * 0.5;
      voidWaveformGroup.add(sMesh);
      shockwaveRings.push({
        mesh: sMesh,
        scale: 1 + s * 2,
        maxScale: 14,
        speed: 0.08 + s * 0.03,
        opacity: 0,
      });
    }

    // 5. Floating 3D Holographic Speech Banner
    const speechCanvas = document.createElement('canvas');
    speechCanvas.width = 1024;
    speechCanvas.height = 256;
    const speechTexture = new THREE.CanvasTexture(speechCanvas);
    speechTexture.colorSpace = THREE.SRGBColorSpace;
    speechTexture.generateMipmaps = false;
    speechTexture.minFilter = THREE.LinearFilter;
    speechTexture.magFilter = THREE.LinearFilter;
    const speechMat = new THREE.MeshBasicMaterial({
      map: speechTexture,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const speechGeo = new THREE.PlaneGeometry(70, 17.5);
    const speechPlane = new THREE.Mesh(speechGeo, speechMat);
    speechPlane.position.set(0, 56, 10);

    // 3D Acoustic resonator halo around speech plane
    const speechHaloGroup = new THREE.Group();
    const speechHaloGeo = new THREE.RingGeometry(35.5, 37, 64);
    const speechHaloMat = new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
    });
    const speechHalo = new THREE.Mesh(speechHaloGeo, speechHaloMat);
    speechHaloGroup.add(speechHalo);

    const speechWaveGeo = new THREE.RingGeometry(37.5, 38.5, 64);
    const speechWaveMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
    });
    const speechWave = new THREE.Mesh(speechWaveGeo, speechWaveMat);
    speechHaloGroup.add(speechWave);
    speechPlane.add(speechHaloGroup);
    scene.add(speechPlane);

    // 6. Floating 3D Holographic VFS & File Operations Projection Panel
    const vfsHoloCanvas = document.createElement('canvas');
    vfsHoloCanvas.width = 768;
    vfsHoloCanvas.height = 512;
    const vfsHoloTexture = new THREE.CanvasTexture(vfsHoloCanvas);
    vfsHoloTexture.colorSpace = THREE.SRGBColorSpace;
    vfsHoloTexture.generateMipmaps = false;
    vfsHoloTexture.minFilter = THREE.LinearFilter;
    vfsHoloTexture.magFilter = THREE.LinearFilter;
    const vfsHoloMat = new THREE.MeshBasicMaterial({
      map: vfsHoloTexture,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const vfsHoloGeo = new THREE.PlaneGeometry(46, 30.6);
    const vfsHoloPlane = new THREE.Mesh(vfsHoloGeo, vfsHoloMat);
    vfsHoloPlane.position.set(-56, -24, 14);
    vfsHoloPlane.rotation.y = 0.24;
    scene.add(vfsHoloPlane);

    let vfsHoloDirty = true;
    let highlightedVfsPath = '';
    let vfsPulseTimer = 0;
    let latestVfsOp: VfsOperationEvent | null = vfs.getRecentOperations()[0] || null;

    function updateVfsHologramTexture(env: EnvironmentState) {
      const vCtx = vfsHoloCanvas.getContext('2d');
      if (!vCtx) return;
      vCtx.clearRect(0, 0, 768, 512);

      const primary = env.primaryColor || '#00f2ff';
      const secondary = env.secondaryColor || '#a855f7';
      const snap = vfs.getDirectorySnapshot();
      const op = latestVfsOp || vfs.getRecentOperations()[0] || null;
      const neuralTel = neuralityEngine.getNeuralSelfieTelemetry();

      // Panel frame
      const grad = vCtx.createLinearGradient(0, 0, 768, 512);
      grad.addColorStop(0, 'rgba(2, 8, 24, 0.90)');
      grad.addColorStop(1, 'rgba(10, 18, 38, 0.94)');
      vCtx.fillStyle = grad;
      vCtx.strokeStyle = primary;
      vCtx.lineWidth = 2.5;
      vCtx.beginPath();
      vCtx.roundRect(12, 12, 744, 488, 16);
      vCtx.fill();
      vCtx.stroke();

      // Header
      vCtx.fillStyle = primary;
      vCtx.font = 'bold 20px "Orbitron", sans-serif';
      vCtx.fillText('VFS // HOLOGRAPHIC FILESYSTEM MATRIX', 30, 48);

      vCtx.fillStyle = '#94a3b8';
      vCtx.font = '15px "JetBrains Mono", monospace';
      vCtx.fillText(
        `CWD: ${snap.cwd}   DIRS: ${snap.totalDirs}   FILES: ${snap.totalFiles}`,
        30,
        74
      );

      // Divider
      vCtx.strokeStyle = `${secondary}66`;
      vCtx.lineWidth = 1.5;
      vCtx.beginPath();
      vCtx.moveTo(28, 88);
      vCtx.lineTo(740, 88);
      vCtx.stroke();

      // Left column: Directory Tree
      vCtx.fillStyle = secondary;
      vCtx.font = 'bold 14px "Orbitron", sans-serif';
      vCtx.fillText('DIRECTORY STRUCTURE', 30, 114);

      vCtx.font = '14px "JetBrains Mono", monospace';
      snap.treeLines.slice(0, 14).forEach((line, idx) => {
        const isHighlighted =
          highlightedVfsPath &&
          line.includes(highlightedVfsPath.split('/').pop() || '__none__');
        vCtx.fillStyle = isHighlighted
          ? '#fde047'
          : line.endsWith('/')
            ? '#c084fc'
            : '#e2e8f0';
        const clipped = line.length > 34 ? `${line.slice(0, 31)}...` : line;
        vCtx.fillText(clipped, 30, 138 + idx * 21);
      });

      // Right column: Latest File Operation + MoE State
      vCtx.strokeStyle = `${primary}44`;
      vCtx.beginPath();
      vCtx.moveTo(384, 96);
      vCtx.lineTo(384, 478);
      vCtx.stroke();

      vCtx.fillStyle = primary;
      vCtx.font = 'bold 14px "Orbitron", sans-serif';
      vCtx.fillText('LAST CLI OPERATION', 402, 114);

      if (op) {
        vCtx.fillStyle = op.status === 'error' ? '#fb7185' : '#34d399';
        vCtx.font = 'bold 15px "JetBrains Mono", monospace';
        vCtx.fillText(`[${op.op.toUpperCase()}] ${op.path.slice(0, 26)}`, 402, 140);

        vCtx.fillStyle = '#cbd5e1';
        vCtx.font = '13px "JetBrains Mono", monospace';
        const summaryClipped = op.summary.length > 34 ? `${op.summary.slice(0, 31)}...` : op.summary;
        vCtx.fillText(summaryClipped, 402, 162);

        (op.previewLines || []).slice(0, 7).forEach((pLine, idx) => {
          vCtx.fillStyle = '#94a3b8';
          const c = pLine.length > 34 ? `${pLine.slice(0, 31)}...` : pLine;
          vCtx.fillText(c, 402, 188 + idx * 19);
        });
      } else {
        vCtx.fillStyle = '#64748b';
        vCtx.font = '14px "JetBrains Mono", monospace';
        vCtx.fillText('Awaiting terminal VFS command...', 402, 142);
        vCtx.fillText('Try: ls, tree, cat, mkdir, cp, mv', 402, 166);
      }

      // NeuralSelfie MoE mini-footer on right column
      vCtx.fillStyle = secondary;
      vCtx.font = 'bold 13px "Orbitron", sans-serif';
      vCtx.fillText('NEURALSELFIE MoE ROUTER', 402, 354);

      vCtx.fillStyle = '#38bdf8';
      vCtx.font = '13px "JetBrains Mono", monospace';
      vCtx.fillText(
        `EXPERTS: ${neuralTel.activeExpertLabels.slice(0, 2).join(' + ')}`,
        402,
        378
      );
      vCtx.fillStyle = '#a7f3d0';
      vCtx.fillText(
        `AUX LOSS: ${neuralTel.switchAuxLoss.toFixed(4)} | LoRA: ${neuralTel.loraAdaptationSteps}`,
        402,
        400
      );
      vCtx.fillStyle = '#f472b6';
      vCtx.fillText(
        `WISDOM ANCHORS: ${neuralTel.wisdomAnchorCount} | PASSES: ${neuralTel.forwardPasses}`,
        402,
        422
      );
      vCtx.fillStyle = '#cbd5e1';
      vCtx.fillText(
        `DOMAIN: ${neuralityEngine.getCurrentState().domain.slice(0, 26)}`,
        402,
        446
      );

      vfsHoloTexture.needsUpdate = true;
    }

    const onVfsChanged = () => {
      buildFilesystemGalaxy();
      vfsHoloDirty = true;
      vfsPulseTimer = 1.8;
    };
    const onVfsOperation = (evt: Event) => {
      const detail = (evt as CustomEvent<VfsOperationEvent>).detail;
      if (detail) {
        latestVfsOp = detail;
        highlightedVfsPath = detail.path;
      }
      vfsPulseTimer = 1.8;
      vfsHoloDirty = true;
    };
    const onVfsCwdChanged = () => {
      vfsPulseTimer = Math.max(vfsPulseTimer, 1.0);
      vfsHoloDirty = true;
    };
    const onNeuralityAlteration = () => {
      vfsPulseTimer = Math.max(vfsPulseTimer, 1.2);
      vfsHoloDirty = true;
    };
    const onVisualStreamEvent = () => {
      vfsHoloDirty = true;
    };

    let routePulseEnergy = 0;
    let routePulseColorHex = '#00f2ff';
    let lastTopologyName: string = envRef.current.topology;
    let smoothedTopologyScale = 1.0;
    let targetSolenoidalFlux = 0.65;
    let smoothedSolenoidalFlux = 0.65;
    let bootShowcaseState: BootShowcaseState = bootShowcaseBus.getState();
    let smoothedBootBoost = bootShowcaseState.active ? bootShowcaseState.boost : 0;

    const onBootShowcase = (e: Event) => {
      const detail = (e as CustomEvent<BootShowcaseState>).detail;
      if (detail) {
        bootShowcaseState = detail;
        if (detail.active) {
          routePulseEnergy = Math.max(routePulseEnergy, 1.15);
          vfsHoloDirty = true;
        }
      }
    };

    const onCommandRouted = (e: Event) => {
      const rec = (e as CustomEvent<CommandRouteRecord>).detail;
      if (rec) {
        routePulseEnergy = Math.min(1.4, Math.max(routePulseEnergy, rec.directive.pulseIntensity || 0.65));
        routePulseColorHex = rec.directive.accentHex || '#00f2ff';
        vfsPulseTimer = Math.max(vfsPulseTimer, 0.9);
        vfsHoloDirty = true;
      }
    };

    const onTerminalOutputVisualTrigger = (e: Event) => {
      const ev = (e as CustomEvent<VisualStateChangeEvent>).detail;
      if (!ev) return;
      const impulseEnergy =
        ev.impulse === 'shatter' ? 1.35 : ev.impulse === 'burst' ? 1.05 : ev.impulse === 'harmonic' ? 0.62 : 0.35;
      routePulseEnergy = Math.min(1.4, Math.max(routePulseEnergy, impulseEnergy));
      routePulseColorHex = ev.accentColor || ev.primaryHex || '#00f2ff';
      targetSolenoidalFlux = ev.solenoidalFlux;
      vfsPulseTimer = Math.max(vfsPulseTimer, 0.75);
      vfsHoloDirty = true;
    };

    const onVoiceVisualSync = (e: Event) => {
      const rec = (e as CustomEvent<VoiceVisualShiftRecord>).detail;
      if (!rec) return;
      targetSolenoidalFlux = rec.motionShift.solenoidalFlux;
      routePulseColorHex = rec.colorShift.primaryHex || '#00f2ff';
      if (rec.phase === 'start') {
        routePulseEnergy = Math.min(
          1.4,
          Math.max(routePulseEnergy, 0.45 + rec.motionShift.intensityScore * 0.75)
        );
      }
    };

    window.addEventListener('gaia:vfs-changed', onVfsChanged);
    window.addEventListener('gaia:vfs-operation', onVfsOperation);
    window.addEventListener('gaia:vfs-cwd-changed', onVfsCwdChanged);
    window.addEventListener('gaia:neurality-alteration', onNeuralityAlteration);
    window.addEventListener('gaia:visual-stream-event', onVisualStreamEvent);
    window.addEventListener('gaia:command-routed', onCommandRouted);
    window.addEventListener('gaia:terminal-output-visual-trigger', onTerminalOutputVisualTrigger);
    window.addEventListener('gaia:voice-visual-sync', onVoiceVisualSync);
    window.addEventListener('gaia:boot-showcase', onBootShowcase);

    function updateSpeechHologramTexture(
      text: string,
      env: EnvironmentState,
      voiceData: import('../services/audioVoiceService').VoiceAudioData | null,
      _timeVal: number
    ) {
      const sCtx = speechCanvas.getContext('2d');
      if (!sCtx) return;
      sCtx.clearRect(0, 0, 1024, 256);

      const isSpeaking = voiceData?.isSpeaking ?? false;
      if (!text && !isSpeaking) {
        speechTexture.needsUpdate = true;
        return;
      }

      const activeText = text || (voiceData?.activeText ?? 'Neural Voice Core Ready');
      const sentiment = env.sentiment || 'analytical';
      const tone = env.activeSpeechTone || (voiceData?.tone ?? 'Harmonic');
      const activeWord = (voiceData?.activeWord || env.activeSpeechWord || '').trim();
      const currentWordIdx = voiceData?.wordIndex ?? -1;

      // Theme-specific styling palette & typography
      let themePrimary = '#00f2ff';
      let themeSecondary = '#818cf8';
      let bgGradStart = 'rgba(2, 6, 23, 0.92)';
      let bgGradEnd = 'rgba(15, 23, 42, 0.96)';
      let fontFamily = '"JetBrains Mono", monospace';
      let themeType = 'tech';

      if (sentiment === 'nature') {
        themePrimary = '#10b981';
        themeSecondary = '#84cc16';
        bgGradStart = 'rgba(4, 34, 18, 0.94)';
        bgGradEnd = 'rgba(2, 20, 10, 0.98)';
        fontFamily = 'Georgia, "Playfair Display", serif';
        themeType = 'nature';
      } else if (sentiment === 'cyberpunk') {
        themePrimary = '#00f2ff';
        themeSecondary = '#ff007f';
        bgGradStart = 'rgba(20, 0, 40, 0.94)';
        bgGradEnd = 'rgba(8, 0, 20, 0.98)';
        fontFamily = '"Fira Code", monospace';
        themeType = 'cyberpunk';
      } else if (sentiment === 'alarm') {
        themePrimary = '#ef4444';
        themeSecondary = '#f97316';
        bgGradStart = 'rgba(40, 4, 8, 0.94)';
        bgGradEnd = 'rgba(22, 2, 4, 0.98)';
        fontFamily = '"Orbitron", sans-serif';
        themeType = 'alarm';
      } else if (sentiment === 'cosmic') {
        themePrimary = '#c084fc';
        themeSecondary = '#6366f1';
        bgGradStart = 'rgba(24, 4, 45, 0.94)';
        bgGradEnd = 'rgba(10, 2, 24, 0.98)';
        fontFamily = '"Orbitron", sans-serif';
        themeType = 'cosmic';
      } else if (sentiment === 'energetic') {
        themePrimary = '#f59e0b';
        themeSecondary = '#ef4444';
        bgGradStart = 'rgba(42, 20, 3, 0.94)';
        bgGradEnd = 'rgba(24, 10, 2, 0.98)';
        fontFamily = '"Orbitron", sans-serif';
        themeType = 'energetic';
      } else if (sentiment === 'tranquil') {
        themePrimary = '#06b6d4';
        themeSecondary = '#10b981';
        bgGradStart = 'rgba(3, 30, 32, 0.94)';
        bgGradEnd = 'rgba(1, 16, 20, 0.98)';
        fontFamily = 'system-ui, sans-serif';
        themeType = 'tranquil';
      }

      // Background rounded banner
      const bgGrad = sCtx.createLinearGradient(0, 0, 1024, 256);
      bgGrad.addColorStop(0, bgGradStart);
      bgGrad.addColorStop(1, bgGradEnd);
      sCtx.fillStyle = bgGrad;
      sCtx.strokeStyle = themePrimary;
      sCtx.lineWidth = 3.5;
      sCtx.beginPath();
      sCtx.roundRect(16, 16, 992, 224, 20);
      sCtx.fill();
      sCtx.stroke();

      // Thematic Accents
      if (themeType === 'cyberpunk') {
        sCtx.strokeStyle = themeSecondary;
        sCtx.lineWidth = 4;
        sCtx.beginPath(); sCtx.moveTo(24, 48); sCtx.lineTo(24, 24); sCtx.lineTo(48, 24); sCtx.stroke();
        sCtx.beginPath(); sCtx.moveTo(1000, 48); sCtx.lineTo(1000, 24); sCtx.lineTo(976, 24); sCtx.stroke();
        sCtx.beginPath(); sCtx.moveTo(24, 208); sCtx.lineTo(24, 232); sCtx.lineTo(48, 232); sCtx.stroke();
        sCtx.beginPath(); sCtx.moveTo(1000, 208); sCtx.lineTo(1000, 232); sCtx.lineTo(976, 232); sCtx.stroke();
        sCtx.fillStyle = 'rgba(0, 242, 255, 0.05)';
        for (let y = 20; y < 236; y += 8) {
          sCtx.fillRect(18, y, 988, 2);
        }
      } else if (themeType === 'alarm') {
        sCtx.save();
        sCtx.beginPath();
        sCtx.rect(16, 16, 992, 24);
        sCtx.clip();
        sCtx.fillStyle = '#f59e0b';
        for (let x = 0; x < 1024; x += 36) {
          sCtx.beginPath();
          sCtx.moveTo(x, 16);
          sCtx.lineTo(x + 18, 16);
          sCtx.lineTo(x + 6, 40);
          sCtx.lineTo(x - 12, 40);
          sCtx.closePath();
          sCtx.fill();
        }
        sCtx.restore();
      } else if (themeType === 'nature') {
        sCtx.fillStyle = '#84cc16';
        sCtx.beginPath();
        sCtx.arc(42, 42, 5, 0, Math.PI * 2);
        sCtx.arc(982, 42, 5, 0, Math.PI * 2);
        sCtx.fill();
      }

      // Live Audio Equalizer Bars at bottom
      if (voiceData && isSpeaking && voiceData.frequencyData) {
        const freq = voiceData.frequencyData;
        const numBars = 48;
        const barW = 15;
        const gap = 4;
        const totalW = numBars * (barW + gap);
        const startX = (1024 - totalW) / 2;
        const baseY = 224;

        for (let b = 0; b < numBars; b++) {
          const val = freq[b % freq.length] || 0;
          const barH = Math.min(42, Math.max(3, (val / 255) * 42));
          sCtx.fillStyle = b % 2 === 0 ? themePrimary : themeSecondary;
          sCtx.globalAlpha = 0.5 + (val / 255) * 0.5;
          sCtx.fillRect(startX + b * (barW + gap), baseY - barH, barW, barH);
        }
        sCtx.globalAlpha = 1.0;
      }

      // Header Tagline & Glyph
      sCtx.font = `bold 36px ${fontFamily}`;
      sCtx.fillStyle = themePrimary;
      sCtx.textAlign = 'left';
      sCtx.fillText(env.floatingGlyph || '⨋', 40, 64);

      sCtx.font = `bold 16px ${fontFamily}`;
      sCtx.fillStyle = '#ffffff';
      const profName = (voiceData?.profile || env.voiceProfile || 'Sovereign').toUpperCase();
      sCtx.fillText(`[VOICE: ${profName}]`, 92, 52);

      sCtx.font = `13px ${fontFamily}`;
      sCtx.fillStyle = themeSecondary;
      sCtx.fillText(`TONE: ${tone.toUpperCase()}  |  SENTIMENT: ${sentiment.toUpperCase()}`, 92, 74);

      sCtx.textAlign = 'right';
      sCtx.font = `bold 13px ${fontFamily}`;
      sCtx.fillStyle = isSpeaking ? '#22c55e' : '#94a3b8';
      sCtx.fillText(isSpeaking ? '● VOCALIZING' : '○ READY', 980, 58);

      // Multi-line word-wrapped transcription with active word highlighting (zero right-edge clipping)
      const words = activeText.split(/\s+/).filter(Boolean);
      const maxWordsToShow = 22;
      const windowStart = Math.max(0, Math.min(Math.max(0, currentWordIdx - 4), Math.max(0, words.length - maxWordsToShow)));
      const windowWords = words.slice(windowStart, windowStart + maxWordsToShow);

      const leftMargin = 40;
      const rightMargin = 984;
      let textX = leftMargin;
      let textY = 122;
      let linesUsed = 1;
      sCtx.textAlign = 'left';

      windowWords.forEach((word, wIdx) => {
        const absIdx = windowStart + wIdx;
        const cleanWord = word.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanActive = activeWord.toLowerCase().replace(/[^a-z0-9]/g, '');
        const isCurrent = isSpeaking && (absIdx === currentWordIdx || (cleanActive && cleanWord === cleanActive));
        const isPast = absIdx < currentWordIdx;

        sCtx.font = isCurrent ? `bold 24px ${fontFamily}` : `20px ${fontFamily}`;
        const measured = sCtx.measureText(word + ' ');

        if (textX + measured.width > rightMargin) {
          if (linesUsed >= 2) return;
          linesUsed++;
          textX = leftMargin;
          textY += 36;
        }

        if (isCurrent) {
          sCtx.fillStyle = themePrimary;
          sCtx.globalAlpha = 0.35;
          sCtx.beginPath();
          sCtx.roundRect(textX - 4, textY - 22, measured.width + 4, 30, 6);
          sCtx.fill();
          sCtx.globalAlpha = 1.0;

          sCtx.shadowColor = themePrimary;
          sCtx.shadowBlur = 10;
          sCtx.fillStyle = '#ffffff';
          sCtx.fillText(word, textX, textY);
          sCtx.shadowBlur = 0;
        } else if (isPast) {
          sCtx.fillStyle = '#ffffff';
          sCtx.fillText(word, textX, textY);
        } else {
          sCtx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          sCtx.fillText(word, textX, textY);
        }

        textX += measured.width;
      });

      speechTexture.needsUpdate = true;
    }

    // 6. Interactive Mouse & Gesture Advection
    let mouseX = 0;
    let mouseY = 0;
    let targetRotY = 0;
    let targetRotX = 0;
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let dragRotX = 0;
    let dragRotY = 0;

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let hoveredNodeId: string | null = null;

    const keys = { w: false, a: false, s: false, d: false, ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false };
    // Scene navigation never responds to keys typed into terminal controls.
    const isTextEntry = (target: EventTarget | null): boolean =>
      target instanceof Element &&
      !!target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]');
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextEntry(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (Object.prototype.hasOwnProperty.call(keys, e.key)) (keys as any)[e.key] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (Object.prototype.hasOwnProperty.call(keys, e.key)) (keys as any)[e.key] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Only explicit interactions on the actual WebGL canvas steer the scene.
    // Buttons, terminal editor, modals and embedded services are never intercepted.
    const isSceneTarget = (target: EventTarget | null): boolean =>
      target instanceof Node && container.contains(target);
    const onMouseDown = (e: MouseEvent) => {
      if (!isSceneTarget(e.target)) return;
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMouseUp = () => { isDragging = false; };
    const onTouchStart = (e: TouchEvent) => {
      if (!isSceneTarget(e.target)) return;
      if (e.touches.length > 0) {
        isDragging = true;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
      }
    };
    const onTouchEnd = () => { isDragging = false; };
    const onTouchMove = (e: TouchEvent) => {
      if (!isSceneTarget(e.target)) { isDragging = false; return; }
      if (isDragging && e.touches.length > 0) {
        const deltaX = e.touches[0].clientX - lastX;
        const deltaY = e.touches[0].clientY - lastY;
        dragRotY += deltaX * 0.005;
        dragRotX += deltaY * 0.005;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
      }
    };

    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('touchstart', onTouchStart);
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchmove', onTouchMove);

    const onPointerMove = (e: MouseEvent) => {
      if (!isSceneTarget(e.target)) { isDragging = false; mouse.set(2, 2); return; }
      const nx = (e.clientX - width / 2) / (width / 2);
      const ny = (e.clientY - height / 2) / (height / 2);
      mouseX = nx;
      mouseY = ny;
      
      // Default parallax tilt (non-persistent)
      targetRotY = nx * 0.45;
      targetRotX = ny * 0.35;

      if (isDragging) {
        const deltaX = e.clientX - lastX;
        const deltaY = e.clientY - lastY;
        dragRotY += deltaX * 0.005;
        dragRotX += deltaY * 0.005;
        lastX = e.clientX;
        lastY = e.clientY;
      }

      // Update mouse for raycasting
      mouse.x = (e.clientX / width) * 2 - 1;
      mouse.y = -(e.clientY / height) * 2 + 1;
    };
    window.addEventListener('mousemove', onPointerMove);

    const onResize = () => {
      syncViewportSize();
    };
    window.addEventListener('resize', onResize);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncViewportSize();
          })
        : null;
    resizeObserver?.observe(container);

    const onWheelScroll = (e: WheelEvent) => {
      if (isTextEntry(e.target)) return;
      const el = e.target instanceof Element ? e.target.closest('.overflow-y-auto, [role="dialog"]') : null;
      if (el) return;
      if (Math.abs(e.deltaY) >= 4) {
        visualOutputBus.scroll(e.deltaY < 0 ? 'up' : 'down', 3);
      }
    };
    window.addEventListener('wheel', onWheelScroll, { passive: true });

    // 7. Master Continuous Render Loop
    let animId: number;
    let lastTime = performance.now();
    let smoothedDelta = 0.016;
    let smoothedAudio = 0;
    let lastSpokenText = '';
    let lastPresentedAt = 0;
    let targetFrameRate = 60;
    let renderFrameIndex = 0;
    let latestJitterMs = 0;
    axsResourceGovernor.reset();

    const render = (now: number) => {
      if (isDisposed) return;
      animId = requestAnimationFrame(render);
      // Skip GPU work when hidden or container has collapsed to zero width/height
      // (prevents WebGPU zero-extent swapchain / depthBuffer validation errors).
      if (document.hidden || !rendererReady) return;
      if (!syncViewportSize()) return;
      // Adaptive render cadence is based on measured work duration.
      // It never blocks terminal input, graph filtering or event ingestion.
      if (now - lastPresentedAt < (1000 / targetFrameRate) - 2) return;
      lastPresentedAt = now;
      renderFrameIndex++;
      const frameStart = performance.now();
      const rawDelta = Math.min(Math.max(0.001, (now - lastTime) / 1000), 0.05);
      lastTime = now;
      // EMA-smoothed frame delta eliminates sudden visual leaps across tab/GC micro-stalls
      smoothedDelta = smoothedDelta * 0.78 + rawDelta * 0.22;
      const delta = smoothedDelta;
      const sqePhase = causalCore.tick(delta);
      updateObservedRelations();

      const coEvoParams = BackgroundEvolutionEngine.getCoEvolutionParameters();
      const currentEnv = envRef.current;
      const t = (now * 0.0008 * currentEnv.speed * (coEvoParams.smoothTimeScale || 1.0)) % 86400;
      const targetBootBoost = bootShowcaseState.active ? bootShowcaseState.boost : 0;
      smoothedBootBoost = THREE.MathUtils.damp(smoothedBootBoost, targetBootBoost, 2.8, delta);

      // Real-time Web Audio analyser polling: combine AI voice output stream, mic, and tones
      const combinedFreq = audioVoiceService.getCombinedAudioFrequencyData();
      const voiceAudioData = audioVoiceService.getVoiceAudioData();
      const isVoiceActive = voiceAudioData ? voiceAudioData.isSpeaking : false;

      let audioVolume = 0;
      if (combinedFreq && combinedFreq.length > 0) {
        let sum = 0;
        for (let i = 0; i < combinedFreq.length; i++) sum += combinedFreq[i];
        audioVolume = (sum / combinedFreq.length) / 255;
      }
      if (voiceAudioData && voiceAudioData.volume > audioVolume) {
        audioVolume = voiceAudioData.volume;
      }
      smoothedAudio += (audioVolume - smoothedAudio) * 0.22;

      // Update Particle-In-Cell (PIC) Bathymetric Voice Resonator Face Substrate
      BathymetricPicFaceEngine.updateField(renderer, t, smoothedAudio, 60.0);

      // Update 3D Holographic Speech Texture
      const currentActiveWord = voiceAudioData?.activeWord || currentEnv.activeSpeechWord || '';
      if (isVoiceActive || currentEnv.activeSpeechText) {
        updateSpeechHologramTexture(currentEnv.activeSpeechText, currentEnv, voiceAudioData, t);
      } else if (lastSpokenText) {
        lastSpokenText = '';
        updateSpeechHologramTexture('', currentEnv, null, t);
      }

      // Smooth frame-rate-independent camera and group orientation
      if (currentEnv.droneViewActive && currentEnv.topology !== 'galaxy_vfs') {
        // Drone View is handled by DroneCameraController component
        topologiesGroup.rotation.y = THREE.MathUtils.damp(topologiesGroup.rotation.y, 0, 4.0, delta);
        topologiesGroup.rotation.x = THREE.MathUtils.damp(topologiesGroup.rotation.x, 0, 4.0, delta);
      } else if (currentEnv.topology === 'galaxy_vfs') {
        // In galaxy mode, drag rotates the camera look direction
        camera.rotation.y = dragRotY + targetRotY * 0.2;
        camera.rotation.x = -dragRotX + targetRotX * 0.2;
      } else {
        // Standard View: Smoothly damp camera to home distance
        const homeZ = Math.max(40, currentEnv.cameraDistance || 140);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, 0, 4.2, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, 0, 4.2, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, homeZ, 4.2, delta);
        camera.lookAt(0, 0, 0);

        // In object modes, drag rotates the topology group
        topologiesGroup.rotation.y = THREE.MathUtils.damp(topologiesGroup.rotation.y, dragRotY + targetRotY, 4.8, delta);
        topologiesGroup.rotation.x = THREE.MathUtils.damp(topologiesGroup.rotation.x, dragRotX + targetRotX, 4.8, delta);
      }

      // Visibility toggles based on active topology + polymorphic peak boot showcase resonance
      const hState = humandroidStateRef.current;
      smoothedHumandroidMorph = THREE.MathUtils.damp(
        smoothedHumandroidMorph,
        hState.morphProgress,
        2.8,
        delta
      );
      const isHumandroidFocused = currentEnv.topology === 'humandroid';
      const backgroundManifestWeight = Math.max(0, (smoothedHumandroidMorph - 0.14) / 0.86);
      const showcaseLayerVisible = smoothedBootBoost > 0.04;
      torusMesh.visible = currentEnv.topology === 'torus';
      tesseractGroup.visible =
        showcaseLayerVisible || currentEnv.topology === 'tesseract' || currentEnv.topology === 'sierpinski_hypercube';
      singularityGroup.visible = currentEnv.topology === 'singularity';
      neuralGroup.visible = currentEnv.topology === 'neural';
      galaxyGroup.visible = showcaseLayerVisible || currentEnv.topology === 'galaxy';
      dnaGroup.visible = currentEnv.topology === 'dna';
      galaxyVfsGroup.visible = currentEnv.topology === 'galaxy_vfs';
      roboticsLabGroup.visible = currentEnv.topology === 'robotics_lab';
      proteinFoldGroup.visible = currentEnv.topology === 'protein_fold';
      earthNasaGroup.visible = currentEnv.topology === 'earth_nasa';
      forestGroup.visible = currentEnv.topology === 'forest';
      cybercityGroup.visible = currentEnv.topology === 'cybercity';
      spindleGroup.visible = showcaseLayerVisible || currentEnv.topology === 'spindle';
      humandroidGroup.visible =
        isHumandroidFocused || showcaseLayerVisible || backgroundManifestWeight > 0.04;
      resonanceGroup.visible =
        showcaseLayerVisible ||
        currentEnv.topology === 'mathematical_resonance' ||
        (currentEnv.topology === 'sierpinski_hypercube' && currentEnv.wireframe);

      // Camera Movement for Galaxy VFS
      if (currentEnv.topology === 'galaxy_vfs') {
        const moveSpeed = 1.2 * currentEnv.speed;
        camera.getWorldDirection(_scratchVfsDir);

        if (keys.w || keys.ArrowUp) camera.position.addScaledVector(_scratchVfsDir, moveSpeed);
        if (keys.s || keys.ArrowDown) camera.position.addScaledVector(_scratchVfsDir, -moveSpeed);

        _scratchVfsSide.crossVectors(camera.up, _scratchVfsDir).normalize();
        if (keys.a || keys.ArrowLeft) camera.position.addScaledVector(_scratchVfsSide, moveSpeed);
        if (keys.d || keys.ArrowRight) camera.position.addScaledVector(_scratchVfsSide, -moveSpeed);

        // Keep camera from going too far or sinking into nothingness
        const dist = camera.position.length();
        if (dist > 1500) camera.position.setLength(1500);

        // Raycasting for hover detection
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(galaxyVfsGroup.children);
        if (intersects.length > 0) {
          const hoveredMesh = intersects[0].object as THREE.Mesh;
          const node = vfsNodes.find(n => n.mesh === hoveredMesh);
          hoveredNodeId = node ? node.path : null;
        } else {
          hoveredNodeId = null;
        }

        // Individual node animations
        let closestNode: VfsStarNode | null = null;
        let minDistance = Infinity;

        vfsNodes.forEach((n) => {
          n.mesh.rotation.x += n.velocity.x;
          n.mesh.rotation.y += n.velocity.y;

          const pulse = 1 + Math.sin(t * 2 + n.originalPos.x) * 0.1 + smoothedAudio * 0.2;
          n.mesh.scale.setScalar(pulse);

          const d = n.mesh.position.distanceTo(camera.position);
          if (d < minDistance) {
            minDistance = d;
            closestNode = n;
          }

          // Highlight hovered node
          if (n.path === hoveredNodeId) {
            (n.mesh.material as THREE.MeshPhongMaterial).emissiveIntensity = 1.5;
          } else {
            (n.mesh.material as THREE.MeshPhongMaterial).emissiveIntensity = 0.5;
          }
        });

        // Trigger Gemini Navigator if close enough to a node
        if (closestNode && minDistance < 50) {
          navigatorService.navigateToNode(
            (closestNode as VfsStarNode).label,
            (closestNode as VfsStarNode).path,
            (closestNode as VfsStarNode).type,
            (closestNode as VfsStarNode).data.content
          );
        }
      } else if (!currentEnv.droneViewActive) {
        // Reset camera if not in VFS or drone mode
        _scratchCamTarget.set(0, 0, Math.max(40, currentEnv.cameraDistance || 140));
        camera.position.lerp(_scratchCamTarget, 0.02);
        camera.lookAt(0, 0, 0);
      }

      // REAL-TIME SENTIMENT COLOR PALETTE & ATMOSPHERE SHIFTER
      const activeSentiment = currentEnv.sentiment || 'analytical';
      const sentimentCfg = SENTIMENT_PALETTES[activeSentiment] || SENTIMENT_PALETTES.analytical;

      // Primary & secondary color updates using pre-allocated scratch colors
      const baseBloom = Math.min(coEvoParams.bloomCeiling || 1.65, currentEnv.bloomIntensity);
      const bloom = baseBloom * (1 + smoothedBootBoost * 0.45);
      const ledState = currentEnv.rgbLed ? computeRgbLedState(t, currentEnv.rgbLed, smoothedAudio) : null;
      const targetCol = _scratchPrimCol;
      const secondaryCol = _scratchSecCol;

      if (ledState) {
        targetCol.set(ledState.primaryHex);
        secondaryCol.set(ledState.secondaryHex);
      } else {
        _scratchEnvPrim.set(currentEnv.primaryColor);
        _scratchEnvSec.set(currentEnv.secondaryColor);
        targetCol.copy(sentimentCfg.primary).lerp(_scratchEnvPrim, 0.35);
        secondaryCol.copy(sentimentCfg.secondary).lerp(_scratchEnvSec, 0.35);
      }

      // WebGPU TSL Sentiment Shader Backdrop Uniform Updates & Dynamic Sentiment Profile
      const nState = neuralityEngine.getCurrentState();
      const targetValence = busStateRef.current.activeTranscription.isSpeaking
        ? busStateRef.current.activeTranscription.valence
        : nState.valence;
      const targetArousal = busStateRef.current.activeTranscription.isSpeaking
        ? busStateRef.current.activeTranscription.arousal
        : nState.arousal;
      const activeTone = busStateRef.current.activeTranscription.tone || currentEnv.activeSpeechTone || nState.speechTone;
      const sentimentProfile = computeSentimentRenderProfile(
        activeSentiment,
        targetValence,
        targetArousal,
        activeTone
      );
      const effectiveDampingLambda = Math.max(
        1.4,
        sentimentProfile.dampingLambda * (coEvoParams.dampingLambda / 4.2) * (latestJitterMs > 6 ? 0.72 : 1.0)
      );

      if (currentEnv.topology !== lastTopologyName) {
        lastTopologyName = currentEnv.topology;
        // Smooth kinetic morph-in when topology changes via CLI or sentiment engine
        smoothedTopologyScale = 0.72;
        routePulseEnergy = Math.max(routePulseEnergy, 0.95);
      }

      routePulseEnergy = THREE.MathUtils.damp(routePulseEnergy, 0, 3.2, delta);
      const voiceSyncSnap = voiceVisualSyncService.getSnapshot();
      if (voiceSyncSnap.isSpeaking && voiceSyncSnap.enabled) {
        targetSolenoidalFlux = voiceSyncSnap.currentMotion.solenoidalFlux;
      }
      smoothedSolenoidalFlux = THREE.MathUtils.damp(smoothedSolenoidalFlux, targetSolenoidalFlux, effectiveDampingLambda, delta);
      const breathingWave = Math.sin(t * (nState.ambientGeometry?.breathingRate || sentimentProfile.breathingFrequency) * 1.4) * (0.03 + sentimentProfile.geometryMorphDepth * 0.04);
      const desiredTopoScale = sentimentProfile.geometryScale * (nState.ambientGeometry?.scaleMod || 1.0) * (1 + breathingWave + routePulseEnergy * 0.1 + smoothedAudio * 0.08 + smoothedBootBoost * 0.14);
      smoothedTopologyScale = THREE.MathUtils.damp(
        smoothedTopologyScale,
        desiredTopoScale,
        effectiveDampingLambda,
        delta
      );
      topologiesGroup.scale.setScalar(smoothedTopologyScale);
      if (currentEnv.topology !== 'galaxy_vfs' && !currentEnv.droneViewActive) {
        topologiesGroup.rotation.z = THREE.MathUtils.damp(
          topologiesGroup.rotation.z,
          Math.sin(t * (0.55 + smoothedSentArousal * 0.6)) * (0.035 + smoothedSentTurbulence * 0.03),
          3.5,
          delta
        );
      }

      smoothedSentValence = THREE.MathUtils.damp(smoothedSentValence, targetValence, sentimentProfile.dampingLambda, delta);
      smoothedSentArousal = THREE.MathUtils.damp(smoothedSentArousal, targetArousal, sentimentProfile.dampingLambda, delta);
      smoothedSentTurbulence = THREE.MathUtils.damp(
        smoothedSentTurbulence,
        Math.max(currentEnv.turbulence, sentimentProfile.motionTurbulence),
        sentimentProfile.dampingLambda,
        delta
      );

      if (routePulseEnergy > 0.04) {
        _scratchCarrierCol.set(routePulseColorHex);
        targetCol.lerp(_scratchCarrierCol, Math.min(0.45, routePulseEnergy * 0.35));
      }

      const targetThemeMode =
        activeSentiment === 'tranquil' || activeSentiment === 'nature'
          ? 0.0
          : activeSentiment === 'analytical' || activeSentiment === 'in-session'
            ? 1.0
            : activeSentiment === 'cosmic'
              ? 2.0
              : activeSentiment === 'creative'
                ? 3.0
                : 4.0;

      const isCurrentlySpeaking =
        isVoiceActive || busStateRef.current.activeTranscription.isSpeaking ? 1.0 : 0.0;
      const colorLerp = 1 - Math.exp(-Math.max(1.8, sentimentProfile.dampingLambda) * delta);

      smoothedSentSpeaking = THREE.MathUtils.damp(smoothedSentSpeaking, isCurrentlySpeaking, 5.2, delta);
      smoothedSentThemeMode = THREE.MathUtils.damp(smoothedSentThemeMode, targetThemeMode, 2.4, delta);
      smoothedSentPrimaryCol.lerp(targetCol, colorLerp);
      smoothedSentSecondaryCol.lerp(secondaryCol, colorLerp);

      uSentTime.value = t * (0.75 + sentimentProfile.orbitalVelocity * 0.35 + smoothedBootBoost * 0.45);
      uSentPrimary.value.copy(smoothedSentPrimaryCol);
      uSentSecondary.value.copy(smoothedSentSecondaryCol);
      uSentValence.value = smoothedSentValence;
      uSentArousal.value = Math.min(1.2, smoothedSentArousal + smoothedBootBoost * 0.38);
      uSentTurbulence.value = Math.min(2.2, smoothedSentTurbulence + smoothedBootBoost * 0.35);
      uSentAudio.value = Math.min(1.55, smoothedAudio + routePulseEnergy * 0.45 + smoothedBootBoost * 0.42);
      uSentSpeaking.value = Math.max(smoothedSentSpeaking, smoothedBootBoost * 0.65);
      uSentThemeMode.value = smoothedSentThemeMode;
      sentimentBackdropMesh.visible = true;

      // 3D File-Type Preview Holographic Geometry Sync & Animation
      const activePreview = busStateRef.current.activeFilePreview;
      if (activePreview) {
        filePreviewGroup.visible = true;
        const pType = activePreview.previewType;
        fpCodeGroup.visible = pType === 'code';
        fpJsonGroup.visible = pType === 'json';
        fpDocGroup.visible = pType === 'markdown' || pType === 'text';
        fpConfigGroup.visible = pType === 'config';

        const previewSpin = (0.45 + smoothedSentArousal * 0.65) * sentimentCfg.rotationSpeedMod;
        filePreviewGroup.rotation.y = t * 0.55 * previewSpin;
        filePreviewGroup.rotation.x = Math.sin(t * 0.7) * 0.16;
        filePreviewGroup.position.y = 10 + Math.sin(t * 1.4) * 2.4;
        const previewScale = 1 + smoothedAudio * 0.14;
        filePreviewGroup.scale.setScalar(previewScale);

        if (pType === 'code') {
          fpCodeWire.rotation.z = t * 0.6;
          fpCodeCore.rotation.y = -t * 0.9;
          fpCodeWireMat.color.lerp(smoothedSentPrimaryCol, 0.08);
          fpCodeCoreMat.color.lerp(smoothedSentSecondaryCol, 0.08);
          fpCodeCoreMat.emissive.lerp(smoothedSentPrimaryCol, 0.08);
        } else if (pType === 'json') {
          fpJsonBox.rotation.x = t * 0.5;
          fpJsonInner.rotation.y = -t * 0.8;
          fpJsonBoxMat.color.lerp(smoothedSentSecondaryCol, 0.08);
          fpJsonInnerMat.emissive.lerp(smoothedSentPrimaryCol, 0.08);
        } else if (pType === 'config') {
          fpCfgRingA.rotation.x = t * 0.9;
          fpCfgRingB.rotation.y = -t * 1.1;
          fpCfgRingMat.color.lerp(smoothedSentPrimaryCol, 0.08);
        } else {
          fpDocSlabMat.color.lerp(smoothedSentPrimaryCol, 0.08);
          fpDocSlabMat.emissive.lerp(smoothedSentSecondaryCol, 0.08);
          fpDocFrameMat.color.lerp(smoothedSentPrimaryCol, 0.08);
        }
      } else {
        filePreviewGroup.visible = false;
      }

      // Real-time sentiment-driven lights and atmospheric fog
      if (scene.fog) {
        scene.fog.color.lerp(sentimentCfg.fog, Math.min(0.18, colorLerp * 0.7));
      }
      ambientLight.color.lerp(sentimentCfg.ambient, colorLerp);
      keyLight.color.lerp(smoothedSentPrimaryCol, colorLerp);
      rimLight.color.lerp(smoothedSentSecondaryCol, colorLerp);

      if (ledState) {
        ambientLight.intensity = 0.5 * ledState.intensity;
        keyLight.intensity = 1.8 * bloom * ledState.intensity;
        rimLight.intensity = 1.4 * bloom * ledState.intensity;
      } else {
        ambientLight.intensity = 0.55;
        keyLight.intensity = 1.8 * bloom;
        rimLight.intensity = 1.4 * bloom;
      }

      // Real-time sentiment-driven aura shell modulation & vertex displacement
      const jitterMod = sentimentCfg.jitterFrequency;
      auraMesh.rotation.y = t * 0.35 * sentimentCfg.rotationSpeedMod;
      auraMesh.rotation.x = t * 0.22 * sentimentCfg.rotationSpeedMod;
      auraMat.color.lerp(smoothedSentPrimaryCol, colorLerp);
      auraMat.opacity = Math.min(0.65, (0.28 + smoothedAudio * 0.45) * bloom);

      const auraPosAttr = auraGeo.attributes.position;
      const auraBase = auraBasePositions;
      const auraCount = auraPosAttr.count;
      for (let av = 0; av < auraCount; av++) {
        const bx = auraBase.getX(av);
        const by = auraBase.getY(av);
        const bz = auraBase.getZ(av);
        const wave = Math.sin(t * (3.0 + jitterMod) + bx * 0.06 + by * 0.06) * (2.2 + jitterMod * 1.8) + (smoothedAudio * 8.5);
        const scaleFact = sentimentCfg.topologyScaleMod + (wave / 68);
        auraPosAttr.setXYZ(av, bx * scaleFact, by * scaleFact, bz * scaleFact);
      }
      auraPosAttr.needsUpdate = true;

      // Animate Quadratic Equation (4x² - 5x - 12 = 0) Orbital Attractors
      const r1Angle = t * 1.4 * sentimentCfg.rotationSpeedMod;
      const r1Dist = 52 + Math.sin(t * 2.5) * 6;
      root1Mesh.position.set(Math.cos(r1Angle) * r1Dist, Math.sin(r1Angle * 0.7) * 22, Math.sin(r1Angle) * r1Dist);
      root1Mat.color.lerp(targetCol, 0.08);

      const r2Angle = -t * 1.8 * sentimentCfg.rotationSpeedMod + Math.PI;
      const r2Dist = 38 + Math.cos(t * 3.0) * 5;
      root2Mesh.position.set(Math.cos(r2Angle) * r2Dist, Math.sin(r2Angle * 0.6) * 26, Math.sin(r2Angle) * r2Dist);
      root2Mat.color.lerp(secondaryCol, 0.08);

      const trailAttr = rootTrailGeo.attributes.position;
      for (let tp = 0; tp < 64; tp++) {
        const frac = tp / 63;
        const curX = THREE.MathUtils.lerp(root1Mesh.position.x, root2Mesh.position.x, frac) + Math.sin(t * 4 + tp * 0.2) * (2.5 * jitterMod);
        const curY = THREE.MathUtils.lerp(root1Mesh.position.y, root2Mesh.position.y, frac) + Math.cos(t * 3 + tp * 0.2) * (1.8 * jitterMod);
        const curZ = THREE.MathUtils.lerp(root1Mesh.position.z, root2Mesh.position.z, frac);
        trailAttr.setXYZ(tp, curX, curY, curZ);
      }
      trailAttr.needsUpdate = true;

      // Update Bluetooth Low Energy 3D Beacon Swarm Presence
      const bleDevs = bluetoothDeviceManager.getDevices();
      bleDevs.forEach((dev) => {
        const node = bleVisualNodes.get(dev.id);
        if (!node) return;

        const pos = dev.spatialPosition;
        node.group.position.set(pos.x, pos.y, pos.z);

        // Continuous beacon rotation
        node.coreMesh.rotation.y += 0.025;
        node.coreMesh.rotation.x += 0.015;

        // Animate radar ping expansion and pulse
        const pingPulse = (Math.sin(t * 4.0 + pos.orbitAngle) + 1) * 0.5;
        const scaleVal = 1.0 + pingPulse * 0.7;
        node.radarRing.scale.set(scaleVal, scaleVal, scaleVal);
        node.radarMat.opacity = dev.connectionState === 'connected' ? (0.65 - pingPulse * 0.45) : 0.12;

        // Update tether line endpoints from (0,0,0) to beacon position
        const tPos = node.tetherGeo.attributes.position as THREE.BufferAttribute;
        tPos.setXYZ(0, 0, 0, 0);
        tPos.setXYZ(1, pos.x, pos.y, pos.z);
        tPos.needsUpdate = true;
      });

      const samples = pllmSensorAgent.summary().recent;
      const observed = samples.length ? shaderPulseFromMetrics(samples[samples.length-1]) : 0;
      const phasePulse = Math.min(1,Math.abs(sqePhase.p)/2);
      const pulse = Math.max(observed,phasePulse);
      uCauldronTime.value = t;
      uCauldronPulse.value = pulse;
      uCauldronAccent.value.copy(targetCol);
      cauldronPlane.visible=currentEnv.topology==='torus';
      const markers=librationMarkers(t*0.4,Math.max(0,Math.min(15,Math.round(pulse*15))));
      marker4.visible=cauldronPlane.visible;
      marker5.visible=cauldronPlane.visible;
      marker4.position.set(markers.L4.x,markers.L4.y,-37);
      marker5.position.set(markers.L5.x,markers.L5.y,-37);

      // Animate active topology with real-time sentiment scale and rotation modulation
      if (currentEnv.topology === 'torus') {
        torusMat.color.lerp(targetCol, 0.08);
        torusMat.opacity = 0.55 * bloom;
        torusMesh.rotation.x = (t * 0.5 + sqePhase.q * 0.16) * sentimentCfg.rotationSpeedMod;
        torusMesh.rotation.y = (t * 0.7 + sqePhase.p * 0.16) * sentimentCfg.rotationSpeedMod;
        const scale = (1 + Math.sin(t * (3 + jitterMod)) * (0.06 + jitterMod * 0.02) + smoothedAudio * 0.35) * sentimentCfg.topologyScaleMod;
        torusMesh.scale.setScalar(scale);
      }
      if (tesseractGroup.visible) {
        const mathReport = mathematicaResourcePipeline.getLatestReport();
        const camW = mathReport ? mathReport.allocations.hypercubeCameraW : 2.20;
        const nearEps = mathReport ? mathReport.allocations.hypercubeNearEps : 0.08;
        const speedMod = (mathReport ? mathReport.allocations.visualSpeedMod : 1.0) * currentEnv.speed;
        const systemicScale = mathReport ? (1.0 + (mathReport.systemicFactor - 2.0) * 0.12) : 1.0;
        const isSierpinski = currentEnv.topology === 'sierpinski_hypercube';

        // 6-Axis Independent Plane Rotations (Spin(4) Lie Algebra)
        const angleXW = t * 0.65 * speedMod;
        const angleYZ = t * 0.45 * speedMod;
        const angleXY = t * 0.35 * speedMod;
        const angleZW = t * 0.50 * speedMod;
        const angleXZ = t * 0.28 * speedMod;
        const angleYW = t * 0.38 * speedMod;

        const cosXW = Math.cos(angleXW), sinXW = Math.sin(angleXW);
        const cosYZ = Math.cos(angleYZ), sinYZ = Math.sin(angleYZ);
        const cosXY = Math.cos(angleXY), sinXY = Math.sin(angleXY);
        const cosZW = Math.cos(angleZW), sinZW = Math.sin(angleZW);
        const cosXZ = Math.cos(angleXZ), sinXZ = Math.sin(angleXZ);
        const cosYW = Math.cos(angleYW), sinYW = Math.sin(angleYW);

        // Fast 4D 6-Axis Rotation mapping
        const rot4D = (v: number[]): [number, number, number, number] => {
          let x = v[0] * cosXW - v[3] * sinXW;
          let w = v[0] * sinXW + v[3] * cosXW;
          let y = v[1] * cosYZ - v[2] * sinYZ;
          let z = v[1] * sinYZ + v[2] * cosYZ;
          const x2 = x * cosXY - y * sinXY;
          y = x * sinXY + y * cosXY;
          x = x2;
          const z2 = z * cosZW - w * sinZW;
          w = z * sinZW + w * cosZW;
          z = z2;
          const x3 = x * cosXZ - z * sinXZ;
          z = x * sinXZ + z * cosXZ;
          x = x3;
          const y3 = y * cosYW - w * sinYW;
          w = y * sinYW + w * cosYW;
          y = y3;
          return [x, y, z, w];
        };

        // Watertight RP^4 -> RP^3 Hyperplane Projective Clipping
        const wLimit = camW - nearEps;
        const scaleVal = 40.0 * (1.0 + smoothedAudio * 0.28) * systemicScale * sentimentCfg.topologyScaleMod;

        const clipAndProject = (v1: number[], v2: number[]) => {
          const s1 = wLimit - v1[3];
          const s2 = wLimit - v2[3];
          if (s1 < 0 && s2 < 0) return null;
          let p1 = v1, p2 = v2;
          if (s1 < 0) {
            const u = Math.max(0, Math.min(1, s2 / (s2 - s1)));
            p1 = [v2[0] + u * (v1[0] - v2[0]), v2[1] + u * (v1[1] - v2[1]), v2[2] + u * (v1[2] - v2[2]), wLimit];
          } else if (s2 < 0) {
            const u = Math.max(0, Math.min(1, s1 / (s1 - s2)));
            p2 = [v1[0] + u * (v2[0] - v1[0]), v1[1] + u * (v2[1] - v1[1]), v1[2] + u * (v2[2] - v1[2]), wLimit];
          }
          const d1 = Math.max(nearEps, camW - p1[3]);
          const d2 = Math.max(nearEps, camW - p2[3]);
          return {
            x1: (p1[0] * scaleVal) / d1, y1: (p1[1] * scaleVal) / d1, z1: (p1[2] * scaleVal) / d1,
            x2: (p2[0] * scaleVal) / d2, y2: (p2[1] * scaleVal) / d2, z2: (p2[2] * scaleVal) / d2,
          };
        };

        // A. Primary Hypercube Edges
        tessLineMat.color.lerp(targetCol, 0.08);
        tessLineMat.opacity = 0.9 * bloom;
        const rotCubeVerts = hypercube4D.map(rot4D);
        const posAttr = tesseractLines.geometry.attributes.position;
        let lineIdx = 0;
        for (let e = 0; e < tesseractEdges.length; e++) {
          const vA = rotCubeVerts[tesseractEdges[e][0]];
          const vB = rotCubeVerts[tesseractEdges[e][1]];
          const proj = clipAndProject(vA, vB);
          if (proj) {
            posAttr.setXYZ(lineIdx++, proj.x1, proj.y1, proj.z1);
            posAttr.setXYZ(lineIdx++, proj.x2, proj.y2, proj.z2);
          } else {
            posAttr.setXYZ(lineIdx++, 0, 0, 0);
            posAttr.setXYZ(lineIdx++, 0, 0, 0);
          }
        }
        posAttr.needsUpdate = true;

        // B. Orthoplex 16-Cell S^3 Edges
        orthoLineMat.color.lerp(secondaryCol, 0.08);
        orthoLineMat.opacity = 0.75 * bloom;
        const rotOrthoVerts = orthoplex4D.map(rot4D);
        const orthoPosAttr = orthoLines.geometry.attributes.position;
        let orthoIdx = 0;
        for (let e = 0; e < orthoplexEdges.length; e++) {
          const vA = rotOrthoVerts[orthoplexEdges[e][0]];
          const vB = rotOrthoVerts[orthoplexEdges[e][1]];
          const proj = clipAndProject(vA, vB);
          if (proj) {
            orthoPosAttr.setXYZ(orthoIdx++, proj.x1, proj.y1, proj.z1);
            orthoPosAttr.setXYZ(orthoIdx++, proj.x2, proj.y2, proj.z2);
          } else {
            orthoPosAttr.setXYZ(orthoIdx++, 0, 0, 0);
            orthoPosAttr.setXYZ(orthoIdx++, 0, 0, 0);
          }
        }
        orthoPosAttr.needsUpdate = true;

        // C. Sierpinski Fractal Recursive Edges
        sierpLineMat.color.lerp(targetCol, 0.05);
        sierpLineMat.opacity = (isSierpinski ? 0.7 : 0.25) * bloom;
        const rotSierpVerts = sierpinskiMidpoints4D.map(rot4D);
        const sierpPosAttr = sierpLines.geometry.attributes.position;
        let sierpIdx = 0;
        for (let e = 0; e < sierpinskiEdges.length; e++) {
          const vA = rotSierpVerts[sierpinskiEdges[e][0]];
          const vB = rotSierpVerts[sierpinskiEdges[e][1]];
          const proj = clipAndProject(vA, vB);
          if (proj) {
            sierpPosAttr.setXYZ(sierpIdx++, proj.x1, proj.y1, proj.z1);
            sierpPosAttr.setXYZ(sierpIdx++, proj.x2, proj.y2, proj.z2);
          } else {
            sierpPosAttr.setXYZ(sierpIdx++, 0, 0, 0);
            sierpPosAttr.setXYZ(sierpIdx++, 0, 0, 0);
          }
        }
        sierpPosAttr.needsUpdate = true;

        // D. Solenoidal Field Streamlines (Div(Curl a) = 0) with Tonal Voice-Sync & Soundscape Flux Modulation
        const carrierHz = mathReport?.allocations.harmonicCarrierHz || '963';
        const soundFluxIntensity = Math.min(
          2.2,
          smoothedSolenoidalFlux * 0.72 + smoothedAudio * 1.15 + routePulseEnergy * 0.25
        );
        solenoidalLineMat.color.set(
          voiceVisualSyncService.getSnapshot().isSpeaking
            ? targetCol
            : carrierHz === '528'
              ? 0xffaa00
              : carrierHz === '432'
                ? 0x10b981
                : 0x00f2ff
        );
        solenoidalLineMat.opacity = Math.min(
          0.98,
          (0.32 + smoothedAudio * 0.55 + Math.min(0.3, smoothedSolenoidalFlux * 0.14)) * bloom
        );
        const solPosAttr = solenoidalLines.geometry.attributes.position;
        let solIdx = 0;
        for (let s = 0; s < SOLENOIDAL_STREAMLINE_COUNT; s++) {
          const streamPhi = (s / SOLENOIDAL_STREAMLINE_COUNT) * Math.PI * 2 + t * (0.35 + soundFluxIntensity * 0.45);
          const rBase = (1.35 + 0.35 * Math.sin(t * 1.2 + s * 0.5)) * (0.95 + smoothedAudio * 0.85);
          for (let p = 0; p < SOLENOIDAL_PTS - 1; p++) {
            const tau1 = streamPhi + (p / SOLENOIDAL_PTS) * Math.PI * 2;
            const tau2 = streamPhi + ((p + 1) / SOLENOIDAL_PTS) * Math.PI * 2;
            const pt1 = rot4D([
              rBase * Math.cos(tau1) * (1.0 + smoothedAudio * 0.25),
              rBase * Math.sin(tau1) * (1.0 + smoothedAudio * 0.25),
              0.6 * Math.sin(tau1 * 2 + t * smoothedAudio),
              0.4 * Math.cos(tau1 * 3 - t * 0.5)
            ]);
            const pt2 = rot4D([
              rBase * Math.cos(tau2) * (1.0 + smoothedAudio * 0.25),
              rBase * Math.sin(tau2) * (1.0 + smoothedAudio * 0.25),
              0.6 * Math.sin(tau2 * 2 + t * smoothedAudio),
              0.4 * Math.cos(tau2 * 3 - t * 0.5)
            ]);
            const proj = clipAndProject(pt1, pt2);
            if (proj) {
              solPosAttr.setXYZ(solIdx++, proj.x1, proj.y1, proj.z1);
              solPosAttr.setXYZ(solIdx++, proj.x2, proj.y2, proj.z2);
            } else {
              solPosAttr.setXYZ(solIdx++, 0, 0, 0);
              solPosAttr.setXYZ(solIdx++, 0, 0, 0);
            }
          }
        }
        solPosAttr.needsUpdate = true;
      }
      if (currentEnv.topology === 'singularity') {
        accretionMat.color.lerp(targetCol, 0.08);
        accretionMat.opacity = 0.65 * bloom;
        accretionRing.rotation.z = t * 1.5;
        const pulse = 1 + Math.sin(t * 4) * 0.08 + smoothedAudio * 0.5;
        accretionRing.scale.setScalar(pulse);
      } else if (currentEnv.topology === 'neural') {
        axonMat.color.lerp(targetCol, 0.08);
        axonMat.opacity = 0.45 * bloom;
        neuronMat.color.lerp(secondaryCol, 0.08);
        neuronMat.opacity = 0.8 * bloom;
        neuralGroup.rotation.y = t * 0.4;
      }
      if (galaxyGroup.visible) {
        galaxyGroup.rotation.z = t * (0.3 + smoothedBootBoost * 0.25);
        galaxyGroup.rotation.y = t * (0.2 + smoothedBootBoost * 0.18);
      }
      if (currentEnv.topology === 'dna') {
        dnaMat.color.lerp(targetCol, 0.08);
        dnaMat.opacity = 0.7 * bloom;
        dnaGroup.rotation.y = t * 0.8;
      } else if (currentEnv.topology === 'galaxy_vfs') {
        // Master rotation of the galaxy + pulse on recently operated VFS node
        galaxyVfsGroup.rotation.y = t * 0.05;
        for (let i = 0; i < vfsNodes.length; i++) {
          const vn = vfsNodes[i];
          const isHot = vfsPulseTimer > 0 && highlightedVfsPath && vn.path === highlightedVfsPath;
          const targetScale = isHot ? 1.55 + Math.sin(t * 14) * 0.25 : 1.0;
          vn.mesh.scale.setScalar(vn.mesh.scale.x + (targetScale - vn.mesh.scale.x) * 0.14);
          const vMat = vn.mesh.material as THREE.MeshPhongMaterial;
          vMat.emissiveIntensity = isHot ? 1.45 : 0.55;
        }
      } else if (currentEnv.topology === 'robotics_lab') {
        arm.rotation.y = t * 2;
        arm.position.x = Math.sin(t) * 20;
        gridHelper.material.opacity = 0.4 * bloom;
      } else if (currentEnv.topology === 'protein_fold') {
        proteinMat.color.lerp(targetCol, 0.08);
        outerRibbonMat.color.lerp(secondaryCol, 0.08);
        outerRibbonMat.opacity = (0.28 + smoothedAudio * 0.45) * bloom;
        hBondMat.opacity = (0.35 + Math.sin(t * 4) * 0.15 + smoothedAudio * 0.3) * bloom;

        // Cinematic 3-axis continuous gimbal flow
        proteinFoldGroup.rotation.y = t * 0.25 * currentEnv.speed;
        proteinFoldGroup.rotation.x = Math.sin(t * 0.35) * 0.22;
        proteinFoldGroup.rotation.z = Math.cos(t * 0.28) * 0.18;

        // Counter-rotation of outer holographic envelope
        outerRibbonMesh.rotation.y = -t * 0.4 * currentEnv.speed;
        outerRibbonMesh.rotation.z = Math.sin(t * 0.6) * 0.15;

        // Resonant bio-harmonic breath pulsation
        const pulse = (1 + Math.sin(t * 2.4) * 0.08 + smoothedAudio * 0.35) * sentimentCfg.topologyScaleMod;
        proteinFoldGroup.scale.setScalar(pulse);
      } else if (currentEnv.topology === 'earth_nasa') {
        earth.rotation.y = t * 0.2;
        earthMat.color.lerp(targetCol, 0.08);
        earthNasaGroup.children.forEach((child, idx) => {
          if (idx > 0) { // skip earth
            child.rotation.z += 0.01 * currentEnv.speed;
          }
        });
      } else if (currentEnv.topology === 'forest') {
        forestGroup.rotation.y = t * 0.04;
        treeInstances.forEach((tInst) => {
          tInst.canopyGroup.rotation.z = Math.sin(t * tInst.swaySpeed + tInst.swayOffset) * (0.04 + smoothedAudio * 0.08);
          tInst.canopyGroup.rotation.x = Math.cos(t * tInst.swaySpeed * 0.8 + tInst.swayOffset) * (0.03 + smoothedAudio * 0.05);
        });
        const fPos = fireflyGeo.attributes.position;
        for (let i = 0; i < fireflyCount; i++) {
          const o = fireflyOrigPos[i];
          const ny = o.y + Math.sin(t * o.speed + o.phase) * 6 + (smoothedAudio * 15);
          const nx = o.x + Math.cos(t * 0.4 + o.phase) * 4;
          const nz = o.z + Math.sin(t * 0.4 + o.phase) * 4;
          fPos.setXYZ(i, nx, ny, nz);
        }
        fPos.needsUpdate = true;
        fireflyMat.size = 2.8 + smoothedAudio * 3.5;
        fireflyMat.color.lerp(targetCol, 0.05);
      } else if (currentEnv.topology === 'cybercity') {
        cybercityGroup.rotation.y = t * 0.06;
        buildings.forEach((bldg) => {
          const freqVal = combinedFreq ? (combinedFreq[bldg.eqIndex % 128] || 0) / 255 : 0;
          const targetScaleY = 1 + freqVal * 0.5 * reactiveLevel + smoothedAudio * 0.25;
          bldg.mesh.scale.set(1, targetScaleY, 1);
          bldg.mesh.position.y = -35 + (bldg.baseHeight * targetScaleY) / 2;
          if (bldg.spire) {
            const mat = bldg.spire.material as THREE.MeshBasicMaterial;
            mat.color.setHex(Math.sin(t * bldg.pulseRate * 4) > 0 ? 0x00f2ff : 0xff007f);
          }
        });
        const trafPos = trafficGeo.attributes.position;
        for (let i = 0; i < trafficCount; i++) {
          let tx = trafPos.getX(i);
          let tz = trafPos.getZ(i);
          const vel = trafficVel[i];
          if (vel.x !== 0) {
            tx += vel.x * (1 + smoothedAudio * 2.5);
            if (tx > 100) tx = -100;
            if (tx < -100) tx = 100;
            trafPos.setX(i, tx);
          } else {
            tz += vel.z * (1 + smoothedAudio * 2.5);
            if (tz > 100) tz = -100;
            if (tz < -100) tz = 100;
            trafPos.setZ(i, tz);
          }
        }
        trafPos.needsUpdate = true;
        trafficMat.color.lerp(secondaryCol, 0.05);
      }
      if (spindleGroup.visible) {
        spindleGroup.rotation.y = t * (1.5 + smoothedBootBoost * 0.6);
        spindleGroup.rotation.z = Math.sin(t * 0.8) * 0.2;
        const scale = 1 + Math.sin(t * 3) * 0.08 + smoothedAudio * 0.4 + smoothedBootBoost * 0.12;
        spindleGroup.scale.setScalar(scale);
        spindleRing.rotation.z = t * 3.0;
        spindleMat.color.lerp(targetCol, 0.08);
      }

      if (humandroidGroup.visible) {
        const hStyle = hState.visualStyle;
        const hTraits = hState.signals.traits;
        const expressiveness = hStyle.gestureExpressiveness;
        const silhouetteFloor = isHumandroidFocused ? Math.max(0.35, smoothedHumandroidMorph) : smoothedHumandroidMorph;

        _humandroidPrimCol.set(hStyle.primaryAccentHex).lerp(smoothedSentPrimaryCol, 0.38);
        _humandroidSecCol.set(hStyle.secondaryAccentHex).lerp(smoothedSentSecondaryCol, 0.38);

        // Wireframe-to-solid PBR transition reflecting computational maturity
        const ghostFactor = isHumandroidFocused ? 1.0 : Math.min(0.68, backgroundManifestWeight * 0.72 + smoothedBootBoost * 0.3);
        const solidOpacity = (0.18 + hStyle.solidArmorRatio * 0.76) * ghostFactor;
        const wireOpacity = (0.18 + hStyle.wireframeBlend * 0.58 + smoothedAudio * 0.25) * ghostFactor;

        humandroidShellMat.opacity = solidOpacity;
        humandroidShellMat.emissive.copy(_humandroidPrimCol).multiplyScalar(0.32 + smoothedAudio * 0.4);
        humandroidShellMat.roughness = THREE.MathUtils.clamp(0.42 - hTraits.directness * 0.22, 0.12, 0.48);
        humandroidDarkTrimMat.opacity = Math.min(0.95, 0.22 + hStyle.solidArmorRatio * 0.72) * ghostFactor;
        humandroidVisorMat.opacity = Math.min(0.9, 0.3 + hStyle.solidArmorRatio * 0.56) * ghostFactor;
        humandroidVisorMat.emissive.copy(_humandroidPrimCol);
        humandroidVisorMat.emissiveIntensity = (0.22 + smoothedAudio * 0.65) * bloom;

        humandroidGlowMat.color.copy(_humandroidPrimCol);
        humandroidGlowMat.emissive.copy(_humandroidPrimCol);
        humandroidGlowMat.emissiveIntensity = (1.1 + hStyle.irisLuminance * 0.8 + smoothedAudio * 1.4) * bloom;
        humandroidGlowMat.opacity = Math.min(0.98, 0.5 + ghostFactor * 0.48);

        humandroidAccentMat.color.copy(_humandroidSecCol);
        humandroidAccentMat.emissive.copy(_humandroidSecCol);
        humandroidAccentMat.emissiveIntensity = (0.95 + hTraits.warmth * 0.7 + smoothedAudio * 1.1) * bloom;
        humandroidAccentMat.opacity = Math.min(0.95, 0.42 + ghostFactor * 0.5);

        humandroidWireMat.color.copy(_humandroidPrimCol);
        humandroidWireMat.opacity = Math.min(0.88, wireOpacity);

        // Breathing & presence scale
        const breath = Math.sin(t * (1.45 + hTraits.playfulness * 0.55));
        const presenceScale = (0.76 + silhouetteFloor * 0.36) * (1 + breath * 0.022 + smoothedAudio * 0.04);
        humandroidGroup.scale.setScalar(presenceScale);
        humandroidGroup.position.y = Math.sin(t * 1.1) * (1.2 + expressiveness * 1.4);
        humandroidGroup.rotation.y = isHumandroidFocused
          ? Math.sin(t * 0.38) * (0.16 + hTraits.curiosity * 0.14)
          : t * 0.24;

        // Spine & posture uprightness
        smoothedPosturePitch = THREE.MathUtils.damp(
          smoothedPosturePitch,
          (1 - hStyle.postureUprightness) * 0.14 + (isVoiceActive ? -0.05 : 0),
          3.5,
          delta
        );
        torsoGroup.rotation.x = smoothedPosturePitch;
        torsoGroup.position.y = 4 + breath * 0.45;
        for (let sIdx = 0; sIdx < spineMeshes.length; sIdx++) {
          spineMeshes[sIdx].rotation.y = Math.sin(t * 1.6 + sIdx * 0.5) * 0.08 * expressiveness;
        }

        // Heart core beat + voice coupling
        const heartBeat = 1 + Math.abs(Math.sin(t * 2.6)) * (0.12 + hTraits.empathy * 0.14) + smoothedAudio * 0.42;
        heartCoreMesh.scale.setScalar(heartBeat);
        heartCoreMesh.rotation.y = t * 1.2;
        heartCoreMesh.rotation.z = t * 0.7;
        heartRingMesh.rotation.z = -t * 1.6;
        heartRingMesh.scale.setScalar(1 + smoothedAudio * 0.28);

        // Cranium attentive tilt, ocular iris dilation & lip resonance strip
        const targetHeadTiltZ = Math.sin(t * 0.85) * (0.04 + hTraits.curiosity * 0.08) + (isVoiceActive ? 0.06 : 0);
        const targetHeadNodX = Math.sin(t * 1.9) * (0.03 + smoothedAudio * 0.12);
        headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, targetHeadTiltZ, 4.2, delta);
        headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadNodX, 5.0, delta);
        headGroup.rotation.y = Math.sin(t * 0.55) * (0.08 + hTraits.playfulness * 0.12);

        smoothedEyeDilate = THREE.MathUtils.damp(
          smoothedEyeDilate,
          0.9 + hTraits.curiosity * 0.25 + smoothedAudio * 0.55,
          7.0,
          delta
        );
        leftEyeGroup.scale.setScalar(smoothedEyeDilate);
        rightEyeGroup.scale.setScalar(smoothedEyeDilate);
        lipBarMesh.scale.set(1 + smoothedAudio * 0.45, 0.8 + smoothedAudio * 3.8 + (isVoiceActive ? 0.9 : 0), 1);

        // Crown harmonic orbital rings (tier count directly scales with personality + computations)
        for (let cIdx = 0; cIdx < crownRings.length; cIdx++) {
          const ring = crownRings[cIdx];
          ring.visible = cIdx < hStyle.crownHarmonics;
          if (ring.visible) {
            ring.rotation.z = t * (0.45 + cIdx * 0.18) * (cIdx % 2 === 0 ? 1 : -1);
            ring.rotation.y = t * 0.25 + cIdx * 0.4;
          }
        }

        // Articulated Multi-Joint Gesturing Arms (receptive speech / thoughtful stance)
        const speakOpenAngle = isVoiceActive ? 0.34 + smoothedAudio * 0.22 : 0;
        const leftShoulderZ = 0.22 + expressiveness * 0.14 + speakOpenAngle * 0.65 + Math.sin(t * 1.35) * 0.08;
        const rightShoulderZ = -(0.22 + expressiveness * 0.14 + speakOpenAngle * 0.65 + Math.cos(t * 1.25) * 0.08);
        const forearmLift = -0.32 - (hTraits.warmth * 0.24 + (isVoiceActive ? 0.28 + smoothedAudio * 0.32 : 0));

        leftArmRig.shoulderPivot.rotation.z = THREE.MathUtils.damp(leftArmRig.shoulderPivot.rotation.z, leftShoulderZ, 4.2, delta);
        rightArmRig.shoulderPivot.rotation.z = THREE.MathUtils.damp(rightArmRig.shoulderPivot.rotation.z, rightShoulderZ, 4.2, delta);
        leftArmRig.shoulderPivot.rotation.x = THREE.MathUtils.damp(leftArmRig.shoulderPivot.rotation.x, -0.14 - speakOpenAngle * 0.4, 4.2, delta);
        rightArmRig.shoulderPivot.rotation.x = THREE.MathUtils.damp(rightArmRig.shoulderPivot.rotation.x, -0.14 - speakOpenAngle * 0.4, 4.2, delta);
        leftArmRig.elbowPivot.rotation.x = THREE.MathUtils.damp(leftArmRig.elbowPivot.rotation.x, forearmLift + Math.sin(t * 1.9) * 0.08, 4.8, delta);
        rightArmRig.elbowPivot.rotation.x = THREE.MathUtils.damp(rightArmRig.elbowPivot.rotation.x, forearmLift + Math.cos(t * 1.7) * 0.08, 4.8, delta);

        // Capability beacons & pedestal ring rotation
        baseRingGroup.rotation.y = t * (0.28 + hTraits.playfulness * 0.25);
        const activeCapCount = Math.max(1, hState.signals.activeCapabilitiesCount);
        for (let bIdx = 0; bIdx < capBeacons.length; bIdx++) {
          const beacon = capBeacons[bIdx];
          const unlocked = bIdx < activeCapCount || bIdx < hState.signals.supportedCapabilitiesCount;
          beacon.visible = unlocked;
          if (unlocked) {
            beacon.position.y = 1.6 + Math.sin(t * 2.4 + bIdx) * 1.3 + smoothedAudio * 1.8;
            beacon.rotation.y = t * 1.8;
            beacon.scale.setScalar(bIdx < activeCapCount ? 1.15 : 0.65);
          }
        }
      }

      // =========================================================================
      // ANIMATE MATHEMATICAL RESONANCE DEFORMABLE BACKGROUND MANIFOLD MESH
      // =========================================================================
      const entropyMetrics = quantumEntropyService.updateFromEnv(currentEnv);
      if (resonanceGroup.visible) {
        const isFocusedResonance = currentEnv.topology === 'mathematical_resonance';
        const posAttr = resonanceGeo.attributes.position;
        const baseAttr = resonanceBasePositions;
        const vCount = posAttr.count;
        const amp = entropyMetrics.distortionAmplitude;
        const kappa = entropyMetrics.curvatureDistortion;
        const phase = entropyMetrics.phaseJitterRad;
        const H = entropyMetrics.shannonEntropy;
        const jitter = entropyMetrics.jitterMs;
        const dirichletScale = (entropyMetrics.dirichletFactor || 2.0) / 2.0;
        const carrierHz = entropyMetrics.harmonicCarrierHz;

        // Color orchestration based on Solfeggio carrier frequency (zero-GC)
        _scratchCarrierCol.setHex(
          carrierHz === '528' ? 0xf59e0b : carrierHz === '432' ? 0x10b981 : 0x00f2ff
        );
        const carrierColor = _scratchCarrierCol;

        resonanceWireMat.color.lerp(carrierColor, 0.08);
        resonanceMat.color.lerp(carrierColor, 0.08);
        resonanceMat.opacity = (isFocusedResonance ? 0.65 : 0.20) * bloom;
        resonanceWireMat.opacity = (isFocusedResonance ? 0.85 : 0.35) * bloom;

        // Real-time vertex displacement mapping from system entropy metrics
        for (let v = 0; v < vCount; v++) {
          const bx = baseAttr.getX(v);
          const by = baseAttr.getY(v);

          // 1. Primary harmonic wave interference
          const wave1 = Math.sin(0.042 * bx + t * 1.6 + phase) * Math.cos(0.042 * by - t * 1.3);
          // 2. Curvature perturbation ripple (Riemannian metric distortion)
          const wave2 = 0.48 * Math.sin(0.08 * bx * kappa - t * 2.1) * Math.cos(0.08 * by * kappa + t * 1.1);
          // 3. Shannon information entropy radial vortex
          const distRad = Math.sqrt(bx * bx + by * by);
          const wave3 = 0.42 * Math.sin(distRad * 0.07 - t * 2.8 + phase) * (H / 3.6);
          // 4. Jitter latency high-frequency shudder
          const shudder = 0.16 * Math.sin((bx + by) * 0.14 + t * 5.5) * (jitter / 25.0);
          const audioBoost = smoothedAudio * 0.45;

          const dz = (wave1 + wave2 + wave3 + shudder) * amp * dirichletScale * (1.0 + audioBoost);
          posAttr.setZ(v, dz);
        }
        posAttr.needsUpdate = true;
        if (latestJitterMs <= 7 || renderFrameIndex % 2 === 0) {
          resonanceGeo.computeVertexNormals();
        }

        // Animate soliton concentric rings
        for (let r = 0; r < solitonRings.length; r++) {
          const ring = solitonRings[r];
          const ringScale = 1.0 + Math.sin(t * 2.5 + r * 1.2) * (0.05 + kappa * 0.08);
          ring.scale.set(ringScale, ringScale, 1.0);
          ring.rotation.z = t * (0.2 + r * 0.08) * (r % 2 === 0 ? 1 : -1);
          (ring.material as THREE.LineBasicMaterial).color.lerp(carrierColor, 0.08);
        }

        if (isFocusedResonance) {
          resonanceGroup.rotation.x = Math.sin(t * 0.2) * 0.12 - 0.22;
          resonanceGroup.rotation.y = t * 0.15 * currentEnv.speed;
          resonanceGroup.rotation.z = Math.cos(t * 0.25) * 0.08;
        }
      }

      // =========================================================================
      // ANIMATE 3D VOID FREQUENCY WAVEFORM MATRIX & AUDIO SPECTRUM HORIZON
      // =========================================================================
      // ENGINE INTEGRATION
      const resonance = resonanceEngine.step();
      const sqeState = sqe.getState();
      const cryptoKey = "nexus_seed_77446C2E";
      const encoded = polyglotEngine.polyglotCryptography("VOID_FIELD", cryptoKey, 'encode');
      
      const reactiveLevel = (currentEnv.audioReactiveLevel || 1.0) * (resonance[0] || 1.0);
      voidWaveformGroup.rotation.y = t * 0.18;

      // 1. Modulate 3D Cylindrical Wave Ribbon vertices with real-time frequency bins
      if (combinedFreq) {
        const posAttr = ribbonGeo.attributes.position;
        const baseAttr = ribbonBasePositions;
        const vertexCount = posAttr.count;

        for (let v = 0; v < vertexCount; v++) {
          const bx = baseAttr.getX(v);
          const by = baseAttr.getY(v);
          const bz = baseAttr.getZ(v);

          // Map vertex polar angle to 128 Web Audio frequency bins
          const angle = Math.atan2(bz, bx) + Math.PI; // 0 to 2*PI
          const binIdx = Math.floor((angle / (Math.PI * 2)) * 128) % 128;
          const freqNorm = (combinedFreq[binIdx] || 0) / 255;

          // Compute 3D audio displacement in the void
          const radialAmp = 1 + (freqNorm * 0.42 * reactiveLevel) + (smoothedAudio * 0.22);
          const heightDisp = Math.sin(t * 3.2 + binIdx * 0.18) * 3 + (freqNorm * 26 * reactiveLevel);

          posAttr.setXYZ(v, bx * radialAmp, by + (by > 0 ? heightDisp : -heightDisp), bz * radialAmp);
        }
        posAttr.needsUpdate = true;

        // Color & Opacity reactivity in the void (zero-GC)
        _scratchCarrierCol.setHex(0x00f2ff);
        ribbonMat.color.lerp(isVoiceActive ? _scratchCarrierCol : targetCol, 0.1);
        ribbonMat.opacity = Math.min(0.95, (0.42 + smoothedAudio * 0.55) * bloom);
      }

      // 2. Animate 48 Spectral Equalizer Pillars in the Void
      pillarMeshes.forEach((pMesh, pIdx) => {
        const freqIndex = Math.min(127, Math.floor((pIdx / pillarCount) * 124));
        const freqNorm = combinedFreq ? (combinedFreq[freqIndex] || 0) / 255 : 0;
        const targetPillarHeight = Math.max(1.2, freqNorm * 42 * reactiveLevel + smoothedAudio * 16);
        pMesh.scale.y += (targetPillarHeight - pMesh.scale.y) * 0.26;

        // Pillar material color shift matching active palette
        const mat = pMesh.material as THREE.MeshBasicMaterial;
        mat.color.lerp(pIdx % 2 === 0 ? targetCol : secondaryCol, 0.1);
        mat.opacity = Math.min(0.92, (0.32 + freqNorm * 0.65) * bloom);
      });

      // 3. Shockwave rings pulse outwards into 3D void with 4D harmonic tilt & audio/sentiment resonance
      shockwaveRings.forEach((ring, rIdx) => {
        if ((smoothedAudio > 0.11 || routePulseEnergy > 0.45) && ring.opacity <= 0.05) {
          ring.opacity = Math.min(0.88, Math.max(smoothedAudio * 1.6, routePulseEnergy * 0.72));
          ring.scale = 1 + rIdx * 1.8;
        }

        if (ring.opacity > 0.02) {
          ring.scale += ring.speed * (1 + smoothedAudio * 2.2 + smoothedSentArousal * 0.65);
          ring.opacity *= 0.94;
          ring.mesh.scale.setScalar(ring.scale);
          ring.mesh.rotation.x = Math.PI * 0.5 + Math.sin(t * 1.4 + rIdx * 1.1) * (0.14 + smoothedSentArousal * 0.25);
          ring.mesh.rotation.y = Math.cos(t * 1.1 + rIdx * 0.9) * (0.14 + smoothedSentTurbulence * 0.16);
          (ring.mesh.material as THREE.MeshBasicMaterial).opacity = ring.opacity * bloom;
          (ring.mesh.material as THREE.MeshBasicMaterial).color.lerp(rIdx % 2 === 0 ? targetCol : secondaryCol, 0.12);
        } else {
          ring.opacity = 0;
          (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      });

      // Key and Rim lights pulse in real-time with audio volume and resonant field
      keyLight.intensity = (1.8 + smoothedAudio * 2.4 + sqeState.hamiltonian * 0.1) * bloom;
      rimLight.intensity = (1.4 + smoothedAudio * 1.8 + resonance[100] * 2.0) * bloom;

      // Animate Particles with Gravity, Audio reactivity, Real-Time Neural Sentiment Dynamics & Entropy Coupling
      const pPosArr = particleField.geometry.attributes.position.array as Float32Array;
      const pColArr = particleField.geometry.attributes.color.array as Float32Array;
      const grav = currentEnv.gravity;
      const turb = currentEnv.turbulence;
      const pd = nState.particleDynamics || {
        speedMod: 1.0,
        dispersion: 0.45,
        turbulence: turb,
        swirlVelocity: sentimentProfile.orbitalVelocity,
        bloomBoost: 1.0,
        particleScale: 1.0,
      };
      const targetEntropyIntensity = entropyMetrics.entropyDistortionEnabled
        ? entropyMetrics.entropyDistortionIntensity
        : 0;
      smoothedEntropyIntensity = THREE.MathUtils.damp(
        smoothedEntropyIntensity,
        targetEntropyIntensity,
        4.2,
        delta
      );
      const entropyCoupling = smoothedEntropyIntensity * (entropyMetrics.entropyDistortionEnabled ? 1.0 : 0.0);
      const effectiveOrbital = 0.2 * grav * (0.65 + pd.speedMod * 0.45) * (0.6 + sentimentProfile.orbitalVelocity * 0.4);
      const effectiveWaveAmp = 10 * (turb + pd.dispersion * 0.35 + entropyCoupling * 0.7);
      const effectiveWaveFreq = 2.0 + pd.swirlVelocity * 0.9 + entropyCoupling * 2.5;
      const particleLuminance = (0.82 + smoothedAudio * 0.5 + smoothedSentArousal * 0.18) * bloom;

      particleField.rotation.y =
        currentEnv.topology === 'humandroid'
          ? Math.sin(t * 0.35) * 0.18
          : t * 0.045 * pd.swirlVelocity * Math.max(0.5, currentEnv.speed);
      particleField.rotation.x =
        currentEnv.topology === 'humandroid'
          ? 0
          : Math.sin(t * 0.32) * (0.04 + pd.dispersion * 0.04);

      const avatarParticleBlend =
        currentEnv.topology === 'humandroid'
          ? Math.max(0.48, Math.min(0.92, 0.35 + smoothedHumandroidMorph * 0.57))
          : Math.max(0, Math.min(0.45, (smoothedHumandroidMorph - 0.18) * 0.48));
      const avatarRotY = humandroidGroup.rotation.y;
      const avatarCosY = Math.cos(avatarRotY);
      const avatarSinY = Math.sin(avatarRotY);
      const avatarFloatY = humandroidGroup.position.y;

      for (let i = 0; i < activeParticleCount; i++) {
        const d = pBase[i];
        const angle = d.theta + t * d.speed * effectiveOrbital * (1 + entropyCoupling * 0.65);
        const wave = Math.sin(d.phi * 5 + t * effectiveWaveFreq + d.waveOffset) * effectiveWaveAmp;
        const r = (d.r + wave) * (1 + smoothedAudio * 0.25 + smoothedSentArousal * 0.08 + entropyCoupling * 0.12);

        let x = r * Math.sin(d.phi) * Math.cos(angle);
        let y = r * Math.sin(d.phi) * Math.sin(angle);
        let z = r * Math.cos(d.phi);

        const i3 = i * 3;
        if (avatarParticleBlend > 0.02 && (currentEnv.topology === 'humandroid' || i % 2 === 0)) {
          const txRaw = pHumandroidTargets[i3] + Math.sin(t * 2.2 + d.waveOffset) * (0.65 + smoothedAudio * 1.4);
          const tyRaw = pHumandroidTargets[i3 + 1] + avatarFloatY + Math.cos(t * 1.8 + d.waveOffset) * 0.55;
          const tzRaw = pHumandroidTargets[i3 + 2];
          const tx = txRaw * avatarCosY + tzRaw * avatarSinY;
          const tz = -txRaw * avatarSinY + tzRaw * avatarCosY;
          const localBlend = currentEnv.topology === 'humandroid' ? avatarParticleBlend : avatarParticleBlend * 0.85;
          x = x + (tx - x) * localBlend;
          y = y + (tyRaw - y) * localBlend;
          z = z + (tz - z) * localBlend;
        }

        pPosArr[i3] = x;
        pPosArr[i3 + 1] = y;
        pPosArr[i3 + 2] = z;

        // Smooth spectral palette mix modulated by live sentiment colors & valence
        if (ledState && i % 3 === 0) {
          edScratchColA.set(ledState.tertiaryHex);
          pColArr[i3] = edScratchColA.r * particleLuminance;
          pColArr[i3 + 1] = edScratchColA.g * particleLuminance;
          pColArr[i3 + 2] = edScratchColA.b * particleLuminance;
        } else {
          const mixT = Math.max(0, Math.min(1, 0.25 + (d.waveOffset / 10) * 0.65 - smoothedSentValence * 0.15));
          edScratchColA.copy(smoothedSentPrimaryCol).lerp(smoothedSentSecondaryCol, mixT);
          pColArr[i3] = edScratchColA.r * particleLuminance;
          pColArr[i3 + 1] = edScratchColA.g * particleLuminance;
          pColArr[i3 + 2] = edScratchColA.b * particleLuminance;
        }
      }
      particleField.geometry.attributes.position.needsUpdate = true;
      particleField.geometry.attributes.color.needsUpdate = true;
      pMat.size = Math.max(1.0, Math.min(3.4, 1.45 * pd.particleScale + smoothedAudio * 0.8));
      pMat.opacity = 0.85 * Math.min(1.0, bloom * pd.bloomBoost * 0.92);

      // =========================================================================
      // ANIMATE 'ENTROPY DISTORTION' BACKGROUND PARTICLE SYSTEM
      // Intensifies nonlinearly as system entropy variance σ² increases
      // =========================================================================
      entropyDistortionPoints.visible = entropyMetrics.entropyDistortionEnabled && smoothedEntropyIntensity > 0.005;
      if (entropyDistortionPoints.visible) {
        const edPosAttr = entropyDistortionGeo.attributes.position;
        const edColAttr = entropyDistortionGeo.attributes.color;
        const edPosArr = edPosAttr.array as Float32Array;
        const edColArr = edColAttr.array as Float32Array;

        const intensity = smoothedEntropyIntensity;
        const energy = intensity * intensity * 0.68 + intensity * 0.32;
        const phaseJitter = entropyMetrics.phaseJitterRad;
        const kappa = entropyMetrics.curvatureDistortion;
        const dirichletRatio = Math.max(0.6, (entropyMetrics.dirichletFactor || 2.0) / 2.0);
        const varianceNorm = Math.min(1.0, Math.sqrt(Math.max(0, entropyMetrics.entropyVariance) * 3.5));

        entropyWarpPhase += delta * (0.75 + energy * 4.4) * Math.max(0.4, currentEnv.speed);

        // Compute spectral distortion palette based on real-time entropy variance
        if (intensity < 0.45) {
          const blend = intensity / 0.45;
          edScratchColA.copy(edCoolCol).lerp(edVioletCol, blend);
          edScratchColB.copy(edEmeraldCol).lerp(edCoolCol, blend);
        } else {
          const blend = Math.min(1.0, (intensity - 0.45) / 0.55);
          edScratchColA.copy(edVioletCol).lerp(edCrimsonCol, blend);
          edScratchColB.copy(edCoolCol).lerp(edAmberCol, blend);
        }

        const freq = 1.15 + intensity * 4.5;
        const radialAmp = (2.2 + energy * 34.0) * dirichletRatio * (1.0 + smoothedAudio * 0.25);
        const shearAmp = energy * 2.65 * (0.7 + kappa * 0.65);
        const shudderAmp = energy * (2.5 + varianceNorm * 11.5);
        const brightness = (0.72 + energy * 0.95) * Math.min(1.35, bloom);

        for (let i = 0; i < ENTROPY_PARTICLE_COUNT; i++) {
          const i3 = i * 3;
          const i4 = i * 4;
          const bx = edBasePos[i3];
          const by = edBasePos[i3 + 1];
          const bz = edBasePos[i3 + 2];

          const phaseSeed = edSeeds[i4];
          const shellNorm = edSeeds[i4 + 1];
          const orbitSpeed = edSeeds[i4 + 2];
          const radialBias = edSeeds[i4 + 3];

          // Laminar orbit + entropy-driven differential vortex torsion
          const swirlAngle =
            entropyWarpPhase * orbitSpeed * (0.35 + shellNorm * 0.45) +
            shearAmp * Math.sin(entropyWarpPhase * 0.85 + phaseSeed + phaseJitter) * (0.6 + shellNorm * 0.6);
          const cosS = Math.cos(swirlAngle);
          const sinS = Math.sin(swirlAngle);

          const ox = bx * cosS - bz * sinS;
          const oz = bx * sinS + bz * cosS;

          // Curl-like harmonic shear + radial fracture ripples scaling with entropy variance
          const waveArg = entropyWarpPhase * freq + phaseSeed;
          const rippleX = Math.sin(by * 0.042 + waveArg) * radialAmp * radialBias;
          const rippleY = Math.cos(ox * 0.042 - waveArg * 1.12 + phaseJitter) * radialAmp * radialBias;
          const rippleZ = Math.sin((ox - by) * 0.036 + waveArg * 0.88) * radialAmp * radialBias;

          // High-frequency stochastic-feel phase shudder on elevated variance
          const jitterPulse = Math.sin(phaseSeed * 19.3 + entropyWarpPhase * (5.2 + intensity * 7.5)) * shudderAmp;

          edPosArr[i3] = ox + rippleX + jitterPulse;
          edPosArr[i3 + 1] = by + rippleY + Math.cos(phaseSeed * 13.7 - entropyWarpPhase * 6.4) * shudderAmp * 0.85;
          edPosArr[i3 + 2] = oz + rippleZ - jitterPulse * 0.65;

          // Per-particle spectral variance tinting (inner/mid/outer shells split chromatically under high variance)
          const colorMix = 0.5 + 0.5 * Math.sin(phaseSeed + entropyWarpPhase * (0.7 + intensity * 2.0) + shellNorm * 2.4);
          const hotHighlight = energy * Math.max(0, Math.sin(phaseSeed * 7.1 + entropyWarpPhase * 4.5));
          edColArr[i3] = Math.min(1.5, (edScratchColA.r * (1 - colorMix) + edScratchColB.r * colorMix + hotHighlight * 0.45) * brightness);
          edColArr[i3 + 1] = Math.min(1.5, (edScratchColA.g * (1 - colorMix) + edScratchColB.g * colorMix + hotHighlight * 0.18) * brightness);
          edColArr[i3 + 2] = Math.min(1.5, (edScratchColA.b * (1 - colorMix) + edScratchColB.b * colorMix + hotHighlight * 0.25) * brightness);
        }

        edPosAttr.needsUpdate = true;
        edColAttr.needsUpdate = true;

        // Scale point size, opacity, and global torsion precession with real-time entropy variance
        entropyDistortionMat.size = 2.0 + energy * 3.8 + smoothedAudio * 0.8;
        entropyDistortionMat.opacity = Math.min(0.96, (0.30 + energy * 0.64) * Math.min(1.15, bloom));
        entropyDistortionPoints.rotation.y = entropyWarpPhase * (0.14 + energy * 0.35);
        entropyDistortionPoints.rotation.x = Math.sin(entropyWarpPhase * 0.45) * (0.08 + energy * 0.38);
        entropyDistortionPoints.rotation.z = Math.cos(entropyWarpPhase * 0.35) * (0.05 + energy * 0.28);
      }

      // Floating speech plane gentle hover & audio reactive pulsing
      if (speechPlane.visible) {
        const voiceVol = voiceAudioData ? voiceAudioData.volume : 0;
        speechPlane.position.y = 54 + Math.sin(t * 1.5) * 3 + voiceVol * 2.5;
        speechPlane.rotation.y = Math.sin(t * 0.8) * 0.08;
        const scaleFact = 1 + voiceVol * 0.1;
        speechPlane.scale.set(scaleFact, scaleFact, scaleFact);
        speechHalo.rotation.z = t * 0.6;
        speechHalo.scale.setScalar(1 + voiceVol * 0.45);
        speechHaloMat.color.copy(targetCol);
        speechHaloMat.opacity = Math.min(0.85, 0.25 + voiceVol * 0.6);
        speechWave.rotation.z = -t * 0.4;
        speechWave.scale.setScalar(1.15 + ((t * 1.2) % 1) * 0.4 + voiceVol * 0.3);
        speechWaveMat.color.copy(secondaryCol);
        speechWaveMat.opacity = Math.max(0, (1 - ((t * 1.2) % 1)) * (0.2 + voiceVol * 0.5));
      }

      // Floating 3D VFS & Neural Projection Panel (dirty-flagged CanvasTexture)
      if (vfsPulseTimer > 0) {
        vfsPulseTimer = Math.max(0, vfsPulseTimer - 0.016);
      }
      if (vfsHoloDirty) {
        updateVfsHologramTexture(currentEnv);
        vfsHoloDirty = false;
      }
      vfsHoloPlane.visible = currentEnv.topology !== 'earth_nasa';
      if (vfsHoloPlane.visible) {
        vfsHoloPlane.position.y = -24 + Math.sin(t * 1.1) * 2.2;
        vfsHoloPlane.rotation.y = 0.24 + Math.sin(t * 0.55) * 0.04;
        const pulseGlow = vfsPulseTimer > 0 ? Math.min(1, vfsPulseTimer / 1.4) : 0;
        const baseOpacity = currentEnv.topology === 'galaxy_vfs' ? 0.88 : 0.64;
        vfsHoloMat.opacity = Math.min(0.96, baseOpacity + pulseGlow * 0.28);
        const hScale = 1 + pulseGlow * 0.05;
        vfsHoloPlane.scale.setScalar(hScale);
      }

      // Update Telemetry History (Sample every frame for smoothness)
      if (currentEnv.d3Stream.active) {
        const hist = telemetryHistory.current;
        // Shift and push new values with slight aesthetic jitter
        const pkts = currentEnv.d3Stream.packetRate;
        const tp = currentEnv.d3Stream.throughputMbps;
        const jt = currentEnv.d3Stream.jitterMs;

        hist.packets.shift(); hist.packets.push(pkts);
        hist.throughput.shift(); hist.throughput.push(tp);
        hist.jitter.shift(); hist.jitter.push(jt);
      }

      // Render 2D Stratum 0 HUD Overlay (smoothly downsample HUD cadence only under elevated frame jitter)
      if (latestJitterMs <= 8 || renderFrameIndex % 2 === 0) {
        renderHudCanvas(now, currentEnv, combinedFreq, camera, vfsNodes, hoveredNodeId, ledState, currentEnv.droneViewActive);
      }

      const desiredParticles =
        smoothedBootBoost > 0.1
          ? PARTICLE_COUNT
          : Math.max(
              400,
              Math.min(
                PARTICLE_COUNT,
                Math.floor(4000 * (coEvoParams.particleBudgetRatio || 1.0))
              )
            );
      if (desiredParticles !== activeParticleCount) {
        activeParticleCount = desiredParticles;
        pGeo.setDrawRange(0, activeParticleCount);
      }
      const showcaseDprCap =
        smoothedBootBoost > 0.1 ? 2.0 : Math.min(2.0, coEvoParams.targetPixelRatio || 2.0);
      const requestedDpr = isHeadless ? 1 : Math.min(window.devicePixelRatio || 1, showcaseDprCap);
      if (requestedDpr !== activePixelRatio && width >= 1 && height >= 1) {
        activePixelRatio = requestedDpr;
        renderer.setPixelRatio(activePixelRatio);
        renderer.setSize(width, height);
      }

      if (renderer.domElement.width > 0 && renderer.domElement.height > 0 && width >= 1 && height >= 1) {
        try {
          if (renderPipeline && bloomNode && latestJitterMs <= 12) {
            bloomNode.strength.value = Math.min(
              0.92,
              0.24 + bloom * 0.22 + smoothedAudio * 0.28 + smoothedBootBoost * 0.28 + routePulseEnergy * 0.18
            );
            bloomNode.threshold.value = Math.max(0.55, 0.88 - smoothedBootBoost * 0.16);
            renderPipeline.render();
          } else {
            renderer.render(scene, camera);
          }
        } catch (renderErr) {
          console.warn('[VisualRenderer3D] Skipped WebGPU frame during resize/transition:', renderErr);
        }
      }
      const actualRenderWorkMs = performance.now() - frameStart;
      causalCore.sampleFrame(actualRenderWorkMs); // preserve existing SQE/core diagnostics
      const axsBudget = (axsResourceGovernor as any).observe(actualRenderWorkMs, now);
      latestJitterMs = Number(axsBudget.jitterMs || 0);
      targetFrameRate = axsBudget.fpsCap;

      // Closed-loop self-regulating co-evolution tick (every 15 frames)
      if (renderFrameIndex % 15 === 0) {
        AutopoieticOrchestrator.runCoEvolutionCycle({
          renderWorkMs: actualRenderWorkMs,
          observedFps: axsBudget.observedFps ?? targetFrameRate,
          jitterMs: latestJitterMs,
        });
      }

      const governedParticles =
        smoothedBootBoost > 0.1
          ? PARTICLE_COUNT
          : Math.max(
              400,
              Math.min(
                PARTICLE_COUNT,
                Math.floor(axsBudget.particleCount * (coEvoParams.particleBudgetRatio || 1.0))
              )
            );
      if (governedParticles !== activeParticleCount) {
        activeParticleCount = governedParticles;
        pGeo.setDrawRange(0, activeParticleCount);
      }
    };

    renderer
      .init()
      .then(() => {
        if (isDisposed) return;
        rendererReady = true;
        syncViewportSize();

        if (!isHeadless) {
          // Procedural Studio IBL Environment for crisp PBR metallic & glass highlights
          try {
            const envScene = new THREE.Scene();
            const stripGeo = new THREE.BoxGeometry(14, 1.5, 14);
            const stripTopMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
            const stripTop = new THREE.Mesh(stripGeo, stripTopMat);
            stripTop.position.set(0, 12, 0);
            const stripRimMat = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
            const stripRim = new THREE.Mesh(stripGeo, stripRimMat);
            stripRim.position.set(-10, -8, -8);
            stripRim.rotation.z = Math.PI / 3;
            envScene.add(stripTop, stripRim);

            pmremGenerator = new THREE.PMREMGenerator(renderer);
            envRenderTarget = pmremGenerator.fromScene(envScene, 0.04);
            if (envRenderTarget?.texture) {
              scene.environment = envRenderTarget.texture;
              scene.environmentIntensity = 0.65;
            }
            stripGeo.dispose();
            stripTopMat.dispose();
            stripRimMat.dispose();
          } catch (iblErr) {
            console.warn('[VisualRenderer3D] Studio PMREM skipped:', iblErr);
          }

          // WebGPU TSL RenderPipeline + Adaptive Bloom Pass
          try {
            const scenePass = pass(scene, camera);
            const scenePassColor = scenePass.getTextureNode('output');
            bloomNode = bloom(scenePassColor, 0.36, 0.32, 0.85);
            renderPipeline = new THREE.RenderPipeline(renderer);
            renderPipeline.outputNode = scenePassColor.add(bloomNode);
          } catch (ppErr) {
            renderPipeline = null;
            bloomNode = null;
            console.warn('[VisualRenderer3D] TSL RenderPipeline fallback to direct pass:', ppErr);
          }
        }

        animId = requestAnimationFrame(render);
      })
      .catch((initErr) => {
        console.warn('[VisualRenderer3D] Renderer initialization warning:', initErr);
      });

    return () => {
      isDisposed = true;
      rendererReady = false;
      cancelAnimationFrame(animId);
      resizeObserver?.disconnect();
      window.removeEventListener('gaia:toggle-hud-overlay', onToggleHudOverlay);
      try {
        renderPipeline?.dispose();
        envRenderTarget?.dispose?.();
        pmremGenerator?.dispose?.();
      } catch {
        // non-blocking cleanup
      }
      offBleManager();
      for (const node of bleVisualNodes.values()) {
        bleDevicesGroup.remove(node.group);
        bleDevicesGroup.remove(node.tetherLine);
        node.coreMesh.geometry.dispose();
        node.coreMat.dispose();
        node.radarRing.geometry.dispose();
        node.radarMat.dispose();
        node.tetherGeo.dispose();
        (node.tetherLine.material as THREE.Material).dispose();
      }
      bleVisualNodes.clear();
      scene.remove(bleDevicesGroup);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('wheel', onWheelScroll);
      window.removeEventListener('gaia:vfs-changed', onVfsChanged);
      window.removeEventListener('gaia:vfs-operation', onVfsOperation);
      window.removeEventListener('gaia:vfs-cwd-changed', onVfsCwdChanged);
      window.removeEventListener('gaia:neurality-alteration', onNeuralityAlteration);
      window.removeEventListener('gaia:visual-stream-event', onVisualStreamEvent);
      window.removeEventListener('gaia:command-routed', onCommandRouted);
      window.removeEventListener('gaia:terminal-output-visual-trigger', onTerminalOutputVisualTrigger);
      window.removeEventListener('gaia:voice-visual-sync', onVoiceVisualSync);
      window.removeEventListener('gaia:boot-showcase', onBootShowcase);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      renderer.dispose();
      sentimentBackdropGeo.dispose();
      sentimentBackdropMat.dispose();
      fpCodeWireGeo.dispose();
      fpCodeWireMat.dispose();
      fpCodeCoreGeo.dispose();
      fpCodeCoreMat.dispose();
      fpJsonBoxGeo.dispose();
      fpJsonBoxMat.dispose();
      fpJsonInnerGeo.dispose();
      fpJsonInnerMat.dispose();
      fpDocSlabGeo.dispose();
      fpDocSlabMat.dispose();
      fpDocFrameGeo.dispose();
      fpDocFrameMat.dispose();
      fpCfgRingGeo.dispose();
      fpCfgRingMat.dispose();
      cauldronGeometry.dispose();
      cauldronMaterial.dispose();
      markerGeometry.dispose();
      marker4Material.dispose();
      marker5Material.dispose();
      torusGeo.dispose();
      torusMat.dispose();
      octaveGeometry.dispose();
      octaveMaterial.dispose();
      relationGeometry.dispose();
      relationMaterial.dispose();
      pGeo.dispose();
      pMat.dispose();
      entropyDistortionGeo.dispose();
      entropyDistortionMat.dispose();
      entropySpriteTex.dispose();
      speechGeo.dispose();
      speechMat.dispose();
      speechTexture.dispose();
      vfsHoloGeo.dispose();
      vfsHoloMat.dispose();
      vfsHoloTexture.dispose();
      auraGeo.dispose();
      auraMat.dispose();
      root1Geo.dispose();
      root1Mat.dispose();
      root2Geo.dispose();
      root2Mat.dispose();
      rootTrailGeo.dispose();
      rootTrailMat.dispose();
      spindleTopGeo.dispose();
      spindleBotGeo.dispose();
      spindleMat.dispose();
      spindleRingGeo.dispose();
      spindleRingMat.dispose();
      terrainGeo.dispose();
      terrainMat.dispose();
      treeTrunkGeo.dispose();
      treeCanopy1Geo.dispose();
      treeCanopy2Geo.dispose();
      treeCanopy3Geo.dispose();
      treeTrunkMat.dispose();
      treeCanopyMat1.dispose();
      treeCanopyMat2.dispose();
      treeCanopyMat3.dispose();
      fireflyGeo.dispose();
      fireflyMat.dispose();
      cityGroundGrid.dispose();
      bldgMatBase.dispose();
      windowMat.dispose();
      spireMat.dispose();
      beaconMat.dispose();
      cityGeos.forEach((g) => g.dispose());
      trafficGeo.dispose();
      trafficMat.dispose();
      speechHaloGeo.dispose();
      speechHaloMat.dispose();
      speechWaveGeo.dispose();
      speechWaveMat.dispose();
      resonanceGeo.dispose();
      resonanceMat.dispose();
      resonanceWireMat.dispose();
      solitonRings.forEach((r) => {
        r.geometry.dispose();
        (r.material as THREE.Material).dispose();
      });
      humandroidDisposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      });
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, []);

  // 2D Canvas Holographic Radar & Audio Spectrum HUD (Stratum 0)
  const renderHudCanvas = (
    now: number, 
    env: EnvironmentState, 
    audioBytes: Uint8Array | null, 
    camera: THREE.Camera,
    vfsNodes: VfsStarNode[],
    hoveredNodeId: string | null,
    ledState: ReturnType<typeof computeRgbLedState> | null,
    droneActive: boolean
  ) => {
    const canvas = hudCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const targetW = Math.floor(window.innerWidth);
    const targetH = Math.floor(window.innerHeight);
    if (targetW < 1 || targetH < 1) return;

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;

    const activePrimary = ledState ? ledState.primaryHex : env.primaryColor;
    const activeSecondary = ledState ? ledState.secondaryHex : env.secondaryColor;
    const activeTertiary = ledState ? ledState.tertiaryHex : '#fbbf24';

    // 0. Top Edge RGB-LED HSL% Hue Gradient Spectrum Ribbon
    if (ledState) {
      // 1. High-fidelity spectral ribbon across top viewport
      const ribbonGrad = ctx.createLinearGradient(0, 0, w, 0);
      if (ledState.palette && ledState.palette.length > 1) {
        ledState.palette.forEach((col, idx) => {
          ribbonGrad.addColorStop(idx / (ledState.palette.length - 1), col);
        });
      } else {
        ribbonGrad.addColorStop(0, ledState.primaryHex);
        ribbonGrad.addColorStop(0.5, ledState.secondaryHex);
        ribbonGrad.addColorStop(1, ledState.tertiaryHex);
      }

      ctx.fillStyle = ribbonGrad;
      ctx.fillRect(0, 0, w, 3);

      // Ambient glow reflection right beneath ribbon
      const glowGrad = ctx.createLinearGradient(0, 3, 0, 16);
      glowGrad.addColorStop(0, `${activePrimary}44`);
      glowGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 3, w, 13);

      // Live needle indicator pip for current Hue%
      const pipX = (ledState.currentHuePercent / 100) * w;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pipX, 3.5, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = activePrimary;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top-Center Cybernetic RGB-LED HUD Chip
      const chipW = 380;
      const chipH = 22;
      const chipX = cx - chipW / 2;
      const chipY = 8;

      ctx.fillStyle = 'rgba(2, 6, 18, 0.75)';
      ctx.strokeStyle = `${activePrimary}44`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(chipX, chipY, chipW, chipH, 6);
      ctx.fill();
      ctx.stroke();

      // Chip Text
      ctx.font = 'bold 8.5px "Orbitron", sans-serif';
      ctx.fillStyle = activePrimary;
      ctx.textAlign = 'left';
      ctx.fillText(`RGB-LED: ${ledState.profile.id}`, chipX + 10, chipY + 14);

      ctx.font = '8px "JetBrains Mono", monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`HSL: ${ledState.currentHuePercent.toFixed(1)}% (${Math.round(ledState.activeHueDeg)}°)`, chipX + 120, chipY + 14);
      ctx.fillText(`MODE: ${env.rgbLed.mode.toUpperCase()}`, chipX + 230, chipY + 14);

      // Render profile gamut anchor gems inside chip
      if (ledState.palette) {
        ledState.palette.forEach((pCol, i) => {
          ctx.fillStyle = pCol;
          ctx.beginPath();
          ctx.arc(chipX + chipW - 60 + i * 11, chipY + 11, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff55';
          ctx.lineWidth = 0.5;
          ctx.stroke();
        });
      }
    }

    // VFS Node Labels (Project 3D to 2D)
    if (env.topology === 'galaxy_vfs') {
      ctx.textAlign = 'center';
      vfsNodes.forEach((node) => {
        const isHovered = node.path === hoveredNodeId;
        _scratchProjVec.copy(node.mesh.position).project(camera);
        const vector = _scratchProjVec;

        const x = (vector.x + 1) * w / 2;
        const y = -(vector.y - 1) * h / 2;

        const dist = node.mesh.position.distanceTo(camera.position);
        
        // Show label if within proximity OR hovered
        if (vector.z < 1.0 && (dist < 300 || isHovered)) {
          const proximityOpacity = Math.max(0, 1 - dist / 300);
          const opacity = isHovered ? 1.0 : proximityOpacity;
          
          if (opacity > 0.05) {
            const hexOpacity = Math.floor(opacity * 255).toString(16).padStart(2, '0');
            
            // Hover highlight effect
            if (isHovered) {
              ctx.shadowBlur = 10;
              ctx.shadowColor = activePrimary;
            } else {
              ctx.shadowBlur = 0;
            }

            ctx.fillStyle = `${node.type === 'directory' ? activeSecondary : '#ffffff'}${hexOpacity}`;
            const fontSize = isHovered ? 18 : Math.max(10, 16 - dist / 30);
            ctx.font = `bold ${fontSize}px "JetBrains Mono", monospace`;
            ctx.fillText(node.label.toUpperCase(), x, y - 10);
            
            // Show full path on proximity or hover
            if (dist < 80 || isHovered) {
              ctx.font = '10px "JetBrains Mono", monospace';
              ctx.fillStyle = `${activePrimary}${Math.floor(opacity * 180).toString(16).padStart(2, '0')}`;
              ctx.fillText(node.path, x, y + 10);
            }
            
            ctx.shadowBlur = 0;
          }
        }
      });
    }

    // Outer cybernetic radar rings
    ctx.strokeStyle = `${activePrimary}22`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(w, h) * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `${activeSecondary}18`;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(w, h) * 0.28, 0, Math.PI * 2);
    ctx.stroke();

    // Telemetry Oscilloscope HUD (Bottom Left) — hidden when user switches to Minimal Cinema HUD
    if (hudVisibleRef.current && env.d3Stream.active) {
      const hist = telemetryHistory.current;
      const boxW = 210;
      const boxH = 120;
      const bx = 24;
      const by = h - boxH - 70; // Positioned above the audio wave

      // Backdrop
      ctx.fillStyle = 'rgba(3, 8, 20, 0.88)';
      ctx.strokeStyle = `${activePrimary}55`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 12);
      ctx.fill();
      ctx.stroke();

      // Top accent strip on oscilloscope box
      const boxStrip = ctx.createLinearGradient(bx, by, bx + boxW, by);
      boxStrip.addColorStop(0, activePrimary);
      boxStrip.addColorStop(1, activeSecondary);
      ctx.fillStyle = boxStrip;
      ctx.fillRect(bx + 12, by, boxW - 24, 2);

      // Grid lines inside scope
      ctx.strokeStyle = `${activePrimary}11`;
      ctx.beginPath();
      for (let i = 1; i < 4; i++) {
        const gy = by + (boxH / 4) * i;
        ctx.moveTo(bx + 5, gy);
        ctx.lineTo(bx + boxW - 5, gy);
      }
      ctx.stroke();

      // Title & Live Metrics
      ctx.font = 'bold 9px "Orbitron", sans-serif';
      ctx.fillStyle = activePrimary;
      ctx.textAlign = 'left';
      ctx.fillText(`TELEMETRY // ${ledState ? ledState.profile.id : 'STD'}`, bx + 12, by + 18);

      const drawScope = (data: number[], color: string, label: string, yOffset: number, maxVal: number, unit: string) => {
        const latest = data[data.length - 1];
        ctx.font = '8px "JetBrains Mono", monospace';
        ctx.fillStyle = `${color}cc`;
        ctx.fillText(`${label}: ${latest.toFixed(latest < 10 ? 2 : 0)}${unit}`, bx + 12, by + yOffset);

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const step = (boxW - 24) / (data.length - 1);
        data.forEach((val, i) => {
          const x = bx + 12 + i * step;
          const norm = Math.min(1, val / maxVal);
          const y = (by + boxH - 15) - norm * 60; // Scaled to fit in bottom half of box
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      };

      // Draw layered waves with RGB-LED profile colors
      drawScope(hist.packets, activePrimary, 'PKTS', 32, 5000, '/s');
      drawScope(hist.throughput, activeSecondary, 'TRPT', 44, 1000, 'MB');
      drawScope(hist.jitter, activeTertiary, 'JITR', 56, 5, 'ms');
    }

    // Live Audio Spectrum Oscilloscope Wave at bottom
    if (audioBytes && audioBytes.length > 0) {
      const audioGrad = ctx.createLinearGradient(0, h - 50, w, h);
      audioGrad.addColorStop(0, activePrimary);
      audioGrad.addColorStop(0.5, activeSecondary);
      audioGrad.addColorStop(1, activeTertiary);

      ctx.strokeStyle = audioGrad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const sliceWidth = w / audioBytes.length;
      let x = 0;
      for (let i = 0; i < audioBytes.length; i++) {
        const v = audioBytes[i] / 255.0;
        const y = h - 12 - v * 42;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.stroke();
    }

    if (hudVisibleRef.current) {
      // Top Right Telemetry Stamp & Live Sentiment Visual Feedback Layer
      const liveNeural = neuralityEngine.getCurrentState();
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillStyle = `${activePrimary}cc`;
      ctx.textAlign = 'right';
      ctx.fillText(`TOPOLOGY: ${env.topology.toUpperCase()}`, w - 24, 28);
      const curSentCfg = SENTIMENT_PALETTES[env.sentiment] || SENTIMENT_PALETTES.analytical;
      ctx.fillStyle = `${activeSecondary}dd`;
      ctx.fillText(`SENTIMENT: ${env.sentiment.toUpperCase()} // ${curSentCfg.label}`, w - 24, 42);
      ctx.fillStyle = liveNeural.valence >= 0 ? '#34d399dd' : '#fb7185dd';
      ctx.fillText(
        `VALENCE: ${liveNeural.valence >= 0 ? '+' : ''}${liveNeural.valence.toFixed(2)} | AROUSAL: ${liveNeural.arousal.toFixed(2)} | TRAJ: ${liveNeural.emotionalTrajectory.toUpperCase()}`,
        w - 24,
        56
      );
      ctx.fillStyle = '#38bdf8cc';
      ctx.fillText(
        `HARMONIC BAND: ${curSentCfg.harmonicBand} | MOE: ${liveNeural.neuralTelemetry.activeExpertLabels.slice(0, 2).join('+')} (CTX:${liveNeural.contextWindowDepth})`,
        w - 24,
        70
      );
      const bleStatus = bluetoothDeviceManager.getStatus();
      ctx.fillStyle = bleStatus.connectedCount > 0 ? '#10b981dd' : '#94a3b8dd';
      ctx.fillText(`BLE BEACONS // ${bleStatus.connectedCount} CONNECTED (${bleStatus.deviceCount} IN ROSTER)`, w - 24, 84);
      ctx.fillStyle = '#64748b';
      ctx.fillText(`G: ${env.gravity.toFixed(2)} | V: ${env.speed.toFixed(2)}x | TURB: ${env.turbulence.toFixed(2)}`, w - 24, 98);
      if (env.voiceProfile || env.activeSpeechTone) {
        ctx.fillStyle = '#f472b6cc';
        ctx.fillText(`VOICE SYNTHESIS: ${(env.voiceProfile || 'DEFAULT').toUpperCase()} [${(env.activeSpeechTone || 'NORMAL').toUpperCase()}]`, w - 24, 112);
      }
      if (ledState) {
        ctx.fillStyle = `${activeTertiary}bb`;
        ctx.fillText(`RGB-LED: ${ledState.profile.id} [${ledState.currentHuePercent.toFixed(0)}%]`, w - 24, 126);
      }

      // Physical Geolocation Tracker (Top Left)
      if (geoTelemetry.status === 'active') {
        ctx.textAlign = 'left';
        ctx.fillStyle = `${activePrimary}88`;
        ctx.font = 'bold 9px "Orbitron", sans-serif';
        ctx.fillText('TERRASPHERE · BROWSER FIX (NOT ATTESTED)', 24, 28);
        ctx.font = '8px "JetBrains Mono", monospace';
        ctx.fillStyle = '#ffffffaa';
        ctx.fillText(`LAT: ${geoTelemetry.lat.toFixed(2)}`, 24, 40);
        ctx.fillText(`LNG: ${geoTelemetry.lng.toFixed(2)}`, 24, 50);
        ctx.fillStyle = `${activeSecondary}aa`;
        ctx.fillText(`ACCURACY: ${geoTelemetry.accuracyMeters?.toFixed(0) || 'unknown'}m · SESSION-ONLY`, 24, 60);
      }

      // Solfeggio indicator
      if (env.solfeggio963) {
        ctx.fillStyle = '#10b981';
        ctx.fillText('963 HZ SOLFEGGIO: ACTIVE', w - 24, ledState ? 92 : 76);
      }

      // AlphaFold Protein Folding HUD telemetry
      if (env.topology === 'protein_fold') {
        const afModel = alphaFoldService.getActiveModel();
        const afBoxW = 280;
        const afBoxH = 76;
        const afX = w - afBoxW - 24;
        const afY = 126;

        ctx.fillStyle = 'rgba(2, 6, 18, 0.88)';
        ctx.strokeStyle = '#10b98166';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(afX, afY, afBoxW, afBoxH, 8);
        ctx.fill();
        ctx.stroke();

        ctx.font = 'bold 9px "Orbitron", sans-serif';
        ctx.fillStyle = '#10b981';
        ctx.textAlign = 'left';
        ctx.fillText(`ALPHAFOLD // ${afModel.name.toUpperCase()}`, afX + 10, afY + 16);

        ctx.font = '8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`pLDDT Confidence: ${afModel.plddtConfidence}% (Very High)`, afX + 10, afY + 30);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`Residues: ${afModel.residueCount} CA Nodes | Crystalline Flow`, afX + 10, afY + 44);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(`α-Helix: ${afModel.secondaryComposition.helixPct}% | β-Sheet: ${afModel.secondaryComposition.sheetPct}% | Loop: ${afModel.secondaryComposition.loopPct}%`, afX + 10, afY + 58);
      }

      // Mathematical Resonance & Entropy Distortion Telemetry Overlay
      const eMet = quantumEntropyService.getEntropyMetrics();
      if (env.topology === 'mathematical_resonance' || (eMet.entropyDistortionEnabled && eMet.entropyDistortionIntensity >= 0.42)) {
        const resBoxW = 292;
        const resBoxH = 96;
        const resX = w - resBoxW - 24;
        const resY = 126;

        ctx.fillStyle = 'rgba(2, 6, 18, 0.88)';
        ctx.strokeStyle = eMet.entropyDistortionIntensity > 0.65 ? '#f43f5e99' : '#00f2ff88';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(resX, resY, resBoxW, resBoxH, 8);
        ctx.fill();
        ctx.stroke();

        ctx.font = 'bold 9px "Orbitron", sans-serif';
        ctx.fillStyle = eMet.entropyDistortionIntensity > 0.65 ? '#fb7185' : '#00f2ff';
        ctx.textAlign = 'left';
        ctx.fillText(
          env.topology === 'mathematical_resonance'
            ? 'MATHEMATICAL RESONANCE // ENTROPY DISTORTION'
            : 'ENTROPY DISTORTION // PARTICLE FIELD',
          resX + 10,
          resY + 16
        );

        ctx.font = '8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`Variance σ²: ${eMet.entropyVariance.toFixed(4)} | Intensity: ${Math.round(eMet.entropyDistortionIntensity * 100)}%`, resX + 10, resY + 30);
        ctx.fillStyle = '#a855f7';
        ctx.fillText(`Shannon H(X): ${eMet.shannonEntropy.toFixed(3)} bits | Jitter: ${eMet.jitterMs.toFixed(1)}ms`, resX + 10, resY + 44);
        ctx.fillStyle = '#f59e0b';
        ctx.fillText(`Distortion Amp: ${eMet.distortionAmplitude.toFixed(2)}x | κ: ${eMet.curvatureDistortion.toFixed(3)} | ${eMet.harmonicCarrierHz}Hz`, resX + 10, resY + 58);
        ctx.fillStyle = eMet.coherencePct > 80 ? '#10b981' : '#f43f5e';
        ctx.fillText(`Coherence: ${eMet.coherencePct.toFixed(1)}% | Status: ${eMet.unifiedPipelineStatus}`, resX + 10, resY + 72);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`Particles: ${eMet.entropyDistortionEnabled ? '2,400 ACTIVE' : 'PAUSED'} | Gain: ${eMet.entropySensitivity.toFixed(2)}x`, resX + 10, resY + 86);
      }

      const busState = busStateRef.current;

      // =========================================================================
      // CENTRALIZED TERMINAL OUTPUT CONSOLE (Left Visual Container Region)
      // All command inputs, file navigation outputs, and system results render here
      // =========================================================================
      const outPanelW = Math.min(430, Math.max(260, Math.floor(w * 0.31)));
      const outTopY = geoTelemetry.status === 'active' ? 78 : 48;
      const outBottomLimit = env.d3Stream.active ? h - 206 : h - 110;
      const outPanelH = Math.max(180, outBottomLimit - outTopY);
      const ox = 24;
      const oy = outTopY;

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(2, 6, 18, 0.84)';
      ctx.strokeStyle = `${activePrimary}66`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(ox, oy, outPanelW, outPanelH, 12);
      ctx.fill();
      ctx.stroke();

      const outHdrGrad = ctx.createLinearGradient(ox, oy, ox + outPanelW, oy);
      outHdrGrad.addColorStop(0, activePrimary);
      outHdrGrad.addColorStop(1, activeSecondary);
      ctx.fillStyle = outHdrGrad;
      ctx.fillRect(ox + 14, oy, outPanelW - 28, 2);

      ctx.font = 'bold 9.5px "Orbitron", sans-serif';
      ctx.fillStyle = activePrimary;
      ctx.fillText('CENTRALIZED TERMINAL OUTPUT STREAM', ox + 14, oy + 19);

      ctx.font = '8.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#94a3b8';
      const vfsSnap = vfs.getDirectorySnapshot();
      ctx.fillText(
        `CWD: ${vfsSnap.cwd.slice(0, 22)}  |  SCROLL OFFSET: ${busState.scrollOffset} (WHEEL/CLI)`,
        ox + 14,
        oy + 34
      );

      ctx.strokeStyle = `${activePrimary}33`;
      ctx.beginPath();
      ctx.moveTo(ox + 12, oy + 42);
      ctx.lineTo(ox + outPanelW - 12, oy + 42);
      ctx.stroke();

      // Word-wrap entries cleanly inside output panel
      const maxCharsPerLine = Math.max(28, Math.floor((outPanelW - 28) / 6.1));
      const renderedRows: { text: string; color: string; bold?: boolean }[] = [];
      for (const entry of busState.entries) {
        let rowColor = '#e2e8f0';
        let isBold = false;
        if (entry.kind === 'input') {
          rowColor = activePrimary;
          isBold = true;
        } else if (entry.kind === 'error') {
          rowColor = '#fb7185';
          isBold = true;
        } else if (entry.kind === 'success' || entry.kind === 'good') {
          rowColor = '#34d399';
        } else if (entry.kind === 'ai') {
          rowColor = '#fde68a';
        } else if (entry.kind === 'speech') {
          rowColor = '#f472b6';
        } else if (entry.kind === 'system') {
          rowColor = '#c4b5fd';
        } else if (entry.kind === 'table') {
          rowColor = '#67e8f9';
        } else if (entry.kind === 'warn') {
          rowColor = '#fbbf24';
        }

        const rawLines = entry.lines;
        rawLines.forEach((rawLine, lineIdx) => {
          const prefix = lineIdx === 0 ? (entry.kind === 'input' ? '$ ' : entry.glyph ? `${entry.glyph} ` : '') : '  ';
          const fullStr = prefix + rawLine;
          if (fullStr.length <= maxCharsPerLine) {
            renderedRows.push({ text: fullStr, color: rowColor, bold: isBold });
          } else {
            for (let c = 0; c < fullStr.length; c += maxCharsPerLine) {
              renderedRows.push({ text: fullStr.slice(c, c + maxCharsPerLine), color: rowColor, bold: isBold });
            }
          }
        });
      }

      const rowHeight = 14;
      const maxVisibleRows = Math.max(4, Math.floor((outPanelH - 56) / rowHeight));
      const endIdx = Math.max(0, renderedRows.length - busState.scrollOffset);
      const startIdx = Math.max(0, endIdx - maxVisibleRows);
      const visibleRows = renderedRows.slice(startIdx, endIdx);

      visibleRows.forEach((row, idx) => {
        ctx.font = `${row.bold ? 'bold ' : ''}9.5px "JetBrains Mono", monospace`;
        ctx.fillStyle = row.color;
        ctx.fillText(row.text, ox + 14, oy + 58 + idx * rowHeight);
      });

      // =========================================================================
      // VFS DIRECTORY & ACCESSED FILE PREVIEW CARD (Right Rail Visual Container)
      // =========================================================================
      const recentOps = vfs.getRecentOperations();
      const lastOp = recentOps[0] || null;
      const activePrev = busState.activeFilePreview;
      const rightPanelW = Math.min(350, Math.max(250, Math.floor(w * 0.27)));
      const rightPanelY = (env.topology === 'protein_fold' || env.topology === 'mathematical_resonance' || (eMet.entropyDistortionEnabled && eMet.entropyDistortionIntensity >= 0.42))
        ? 234
        : 126;
      const rightPanelH = Math.min(268, Math.max(170, h - rightPanelY - 236));
      const rx = w - rightPanelW - 24;

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(2, 6, 18, 0.86)';
      ctx.strokeStyle = `${activeSecondary}66`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(rx, rightPanelY, rightPanelW, rightPanelH, 10);
      ctx.fill();
      ctx.stroke();

      if (activePrev) {
        ctx.font = 'bold 9.5px "Orbitron", sans-serif';
        ctx.fillStyle = activePrimary;
        ctx.fillText(`FILE PREVIEW // ${activePrev.previewType.toUpperCase()} (.${activePrev.extension})`, rx + 12, rightPanelY + 18);

        ctx.font = '8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#fde047';
        const clippedPath = activePrev.path.length > 38 ? `...${activePrev.path.slice(-35)}` : activePrev.path;
        ctx.fillText(`${clippedPath}  (${activePrev.size}B · ${activePrev.lineCount}L)`, rx + 12, rightPanelY + 33);

        ctx.strokeStyle = `${activePrimary}33`;
        ctx.beginPath();
        ctx.moveTo(rx + 10, rightPanelY + 41);
        ctx.lineTo(rx + rightPanelW - 10, rightPanelY + 41);
        ctx.stroke();

        const previewMaxLines = Math.max(4, Math.floor((rightPanelH - 54) / 13));
        const previewClipChars = Math.max(24, Math.floor((rightPanelW - 24) / 5.7));
        activePrev.contentLines.slice(0, previewMaxLines).forEach((line, lIdx) => {
          const lineNum = String(lIdx + 1).padStart(2, ' ');
          const formatted = `${lineNum} │ ${line}`;
          ctx.fillStyle = activePrev.previewType === 'code' ? '#7dd3fc' : activePrev.previewType === 'json' ? '#f0abfc' : activePrev.previewType === 'markdown' ? '#6ee7b7' : '#e2e8f0';
          ctx.fillText(formatted.length > previewClipChars ? `${formatted.slice(0, previewClipChars - 3)}...` : formatted, rx + 12, rightPanelY + 56 + lIdx * 13);
        });
      } else {
        ctx.font = 'bold 9.5px "Orbitron", sans-serif';
        ctx.fillStyle = activePrimary;
        ctx.fillText('VFS // DIRECTORY & FILE OPS', rx + 12, rightPanelY + 18);

        ctx.font = '8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`CWD: ${vfsSnap.cwd.slice(0, 24)} (${vfsSnap.totalDirs}D/${vfsSnap.totalFiles}F)`, rx + 12, rightPanelY + 32);

        vfsSnap.treeLines.slice(0, 7).forEach((line, i) => {
          const clipped = line.length > 38 ? `${line.slice(0, 35)}...` : line;
          ctx.fillStyle = line.endsWith('/') ? activeSecondary : '#cbd5e1';
          ctx.fillText(clipped, rx + 12, rightPanelY + 48 + i * 13);
        });

        const opStartY = rightPanelY + 146;
        if (lastOp && opStartY + 28 < rightPanelY + rightPanelH) {
          ctx.strokeStyle = `${activePrimary}33`;
          ctx.beginPath();
          ctx.moveTo(rx + 10, opStartY - 6);
          ctx.lineTo(rx + rightPanelW - 10, opStartY - 6);
          ctx.stroke();

          ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
          ctx.fillStyle = lastOp.status === 'error' ? '#fb7185' : '#34d399';
          const opHeader = `[${lastOp.op.toUpperCase()}] ${lastOp.path}`;
          ctx.fillText(opHeader.length > 38 ? `${opHeader.slice(0, 35)}...` : opHeader, rx + 12, opStartY + 6);
          ctx.font = '8px "JetBrains Mono", monospace';
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(lastOp.summary.slice(0, 40), rx + 12, opStartY + 20);
        }
      }

      // Polymorphic Neurality Engine // NeuralSelfie Sparse MoE Overlay (Bottom Right)
      const nState = neuralityEngine.getCurrentState();
      const nTel = nState.neuralTelemetry;
      const moeW = rightPanelW;
      const moeH = 148;
      const mx = w - moeW - 24;
      const my = Math.max(rightPanelY + rightPanelH + 12, h - moeH - 64);

      if (my + moeH < h - 46) {
        ctx.fillStyle = 'rgba(2, 6, 18, 0.86)';
        ctx.strokeStyle = `${activeSecondary}66`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(mx, my, moeW, moeH, 10);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.font = 'bold 9.5px "Orbitron", sans-serif';
        ctx.fillStyle = activeSecondary;
        ctx.fillText('POLYMORPHIC NEURALITY // MoE CORE', mx + 12, my + 18);

        ctx.font = '8px "JetBrains Mono", monospace';
        ctx.fillStyle = activePrimary;
        ctx.fillText(
          `DOMAIN: ${nState.domain.slice(0, 18)} | V:${nState.valence.toFixed(2)} A:${nState.arousal.toFixed(2)}`,
          mx + 12,
          my + 32
        );

        const barAreaX = mx + 12;
        const barAreaY = my + 42;
        const barGap = 4;
        const barW = Math.floor((moeW - 24 - barGap * 7) / 8);
        const maxBarH = 32;
        for (let eIdx = 0; eIdx < MOE_EXPERT_SPECIALIZATIONS.length; eIdx++) {
          const prob = nTel.expertProbs[eIdx] ?? 0;
          const isTop = nTel.activeExperts.slice(0, 2).includes(eIdx);
          const bx = barAreaX + eIdx * (barW + barGap);
          const bh = Math.max(4, Math.round(Math.min(1, prob * 3.4) * maxBarH));

          ctx.fillStyle = 'rgba(30, 41, 59, 0.75)';
          ctx.fillRect(bx, barAreaY, barW, maxBarH);

          ctx.fillStyle = isTop ? activePrimary : `${activeSecondary}88`;
          ctx.fillRect(bx, barAreaY + (maxBarH - bh), barW, bh);

          ctx.fillStyle = isTop ? '#ffffff' : '#64748b';
          ctx.font = '7px "JetBrains Mono", monospace';
          ctx.fillText(MOE_EXPERT_SPECIALIZATIONS[eIdx].label.slice(0, 3), bx + 2, barAreaY + maxBarH + 10);
        }

        ctx.font = '8px "JetBrains Mono", monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(
          `TOP-2: ${nTel.activeExpertLabels.slice(0, 2).join('+')} | AUX:${nTel.switchAuxLoss.toFixed(3)}`,
          mx + 12,
          my + 98
        );
        ctx.fillStyle = '#a7f3d0';
        ctx.fillText(
          `LoRA:${nTel.loraAdaptationSteps} | WISDOM:${nTel.wisdomAnchorCount} | PASS:${nTel.forwardPasses}`,
          mx + 12,
          my + 112
        );

        const streamEvents = neuralityEngine.getRecentVisualEvents().slice(0, 1);
        if (streamEvents[0]) {
          const ev = streamEvents[0];
          ctx.fillStyle = ev.kind === 'voice' ? '#f472b6' : '#cbd5e1';
          const line = `[${ev.kind.toUpperCase()}] ${ev.detail}`;
          ctx.fillText(line.length > 42 ? `${line.slice(0, 39)}...` : line, mx + 12, my + 128);
        }
      }
    }

    const nState = neuralityEngine.getCurrentState();
    const busState = busStateRef.current;

    // =========================================================================
    // INTEGRATED DYNAMIC AI VOICE LAYER (Sentiment-Adaptive Wave Ribbons +
    // Kinetic Floating Word Echoes + Canvas-Native Transcription)
    // =========================================================================
    const voiceState = audioVoiceService.getVoiceAudioData();
    const tr = busState.activeTranscription;
    const isSpeakingNow = Boolean(voiceState?.isSpeaking || tr.isSpeaking);
    const trText = (isSpeakingNow && voiceState?.activeText)
      ? voiceState.activeText
      : (tr.text || env.activeSpeechText || nState.synthesisReply || '');

    if (trText) {
      const trSent = tr.sentiment || env.sentiment || 'analytical';
      const trTone = tr.tone || env.activeSpeechTone || nState.speechTone || 'Analytical';
      const trValence = tr.valence ?? nState.valence;
      const trArousal = tr.arousal ?? nState.arousal;
      const vProfile = computeSentimentRenderProfile(trSent, trValence, trArousal, trTone);
      const trFont = vProfile.voiceFontFamily;
      const trW = Math.min(700, Math.max(320, w - 520 > 340 ? w - 520 : Math.floor(w * 0.64)));
      const trH = 98;
      const trx = Math.round(cx - trW / 2);
      const tryY = h - trH - 124; // Directly above the bottom terminal-only CLI bar

      // 1. Sentiment-Adaptive Acoustic Wave Ribbons spanning across the visual background behind the voice element
      const ribbonBaseY = tryY + trH * 0.5;
      const waveSpan = Math.min(w - 80, trW + 220);
      const waveStartX = cx - waveSpan / 2;
      const liveEnergy = isSpeakingNow ? (0.45 + (voiceState?.volume || 0.25) * 1.3) : 0.16;
      const ampPx = (10 + vProfile.voiceWaveAmplitude * 26) * liveEnergy;
      const phaseT = now * 0.0022 * vProfile.orbitalVelocity;

      for (let layer = 0; layer < 2; layer++) {
        ctx.save();
        ctx.beginPath();
        const steps = 48;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const px = waveStartX + u * waveSpan;
          const envelope = Math.sin(u * Math.PI);
          const binVal = audioBytes && audioBytes.length > 0 ? (audioBytes[(s * 2) % audioBytes.length] || 0) / 255 : 0;
          let waveY = 0;

          if (vProfile.voiceWaveStyle === 'laminar') {
            waveY = Math.sin(u * Math.PI * 3 + phaseT + layer * 1.1) * ampPx * 0.72;
          } else if (vProfile.voiceWaveStyle === 'pulse') {
            waveY = Math.sign(Math.sin(u * Math.PI * 10 + phaseT * 2.2)) * Math.abs(Math.sin(u * Math.PI * 5 + phaseT)) * ampPx;
          } else if (vProfile.voiceWaveStyle === 'kinetic') {
            waveY = (Math.sin(u * Math.PI * 7 + phaseT * 1.6 + layer) + Math.cos(u * Math.PI * 13 - phaseT) * 0.45) * ampPx * 0.75;
          } else if (vProfile.voiceWaveStyle === 'orbital') {
            waveY = Math.sin(u * Math.PI * 4 + phaseT + layer * 1.6) * Math.cos(u * Math.PI * 2 - phaseT * 0.6) * ampPx * 0.95;
          } else {
            waveY = (Math.sin(u * Math.PI * 5 + phaseT + layer * 0.8) * 0.65 + Math.sin(u * Math.PI * 9 - phaseT * 1.2) * 0.35) * ampPx * 0.8;
          }

          const py = ribbonBaseY + (waveY + binVal * 16 * (layer === 0 ? -1 : 1)) * envelope;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = layer === 0 ? activePrimary : activeSecondary;
        ctx.globalAlpha = isSpeakingNow ? (layer === 0 ? 0.52 : 0.34) : 0.16;
        ctx.lineWidth = layer === 0 ? 1.8 : 1.1;
        ctx.stroke();
        ctx.restore();
      }

      // 2. Kinetic Floating Spoken Word Echoes drifting organically into the visual background
      const curIdx = isSpeakingNow ? (voiceState?.wordIndex ?? tr.wordIndex ?? -1) : -1;
      const curWordRaw = (voiceState?.activeWord || tr.activeWord || env.activeSpeechWord || '').trim();
      const curWord = curWordRaw.toLowerCase().replace(/[^a-z0-9]/g, '');

      if (isSpeakingNow && curWordRaw && curWordRaw.length >= 4 && curWordRaw !== lastEchoWordRef.current) {
        lastEchoWordRef.current = curWordRaw;
        const echoes = voiceEchoesRef.current;
        echoes.push({
          word: curWordRaw,
          xFrac: 0.25 + ((curIdx * 0.17 + 0.19) % 0.5),
          yOffset: 0,
          vx: (((curIdx % 3) - 1) * 0.28) * vProfile.voiceEchoDriftSpeed,
          vy: -(0.45 + vProfile.voiceEchoDriftSpeed * 0.55),
          alpha: 0.82,
          scale: 1.0,
          color: curIdx % 2 === 0 ? activePrimary : activeSecondary,
          font: trFont,
        });
        if (echoes.length > 8) {
          echoes.splice(0, echoes.length - 8);
        }
      }

      if (voiceEchoesRef.current.length > 0) {
        ctx.save();
        ctx.textAlign = 'center';
        for (let ei = voiceEchoesRef.current.length - 1; ei >= 0; ei--) {
          const ec = voiceEchoesRef.current[ei];
          ec.yOffset += ec.vy;
          ec.xFrac += ec.vx * 0.0015;
          ec.alpha *= 0.985;
          ec.scale += 0.0025;
          if (ec.alpha < 0.03 || ec.yOffset < -140) {
            voiceEchoesRef.current.splice(ei, 1);
            continue;
          }
          ctx.globalAlpha = ec.alpha * 0.65;
          ctx.fillStyle = ec.color;
          ctx.font = `600 ${Math.round(13 * ec.scale)}px ${ec.font}`;
          ctx.fillText(ec.word, trx + trW * ec.xFrac, tryY - 10 + ec.yOffset);
        }
        ctx.restore();
      }

      // 3. Integrated Voice Surface with Subtle Sentiment Scrim (clean hairline border)
      const bgGrad = ctx.createLinearGradient(trx, tryY, trx + trW, tryY + trH);
      bgGrad.addColorStop(0, isSpeakingNow ? 'rgba(4, 10, 26, 0.88)' : 'rgba(2, 6, 18, 0.74)');
      bgGrad.addColorStop(1, isSpeakingNow ? 'rgba(8, 15, 34, 0.84)' : 'rgba(4, 9, 22, 0.70)');
      ctx.fillStyle = bgGrad;
      ctx.strokeStyle = isSpeakingNow ? `${activePrimary}aa` : `${activePrimary}44`;
      ctx.lineWidth = isSpeakingNow ? 1.5 : 1.0;
      ctx.beginPath();
      ctx.roundRect(trx, tryY, trW, trH, 12);
      ctx.fill();
      ctx.stroke();

      // Clean Unboxed Metadata Header (Sentiment · Tone · Wave Style · Active Route)
      const lastRoute = commandRoutingEngine.getLastRoute();
      ctx.textAlign = 'left';
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = isSpeakingNow ? '#34d399' : activePrimary;
      ctx.fillText(
        `${isSpeakingNow ? 'AI Voice Live' : 'AI Voice'} · ${vProfile.label} · ${vProfile.voiceWaveStyle}`,
        trx + 14,
        tryY + 18
      );

      ctx.textAlign = 'right';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#94a3b8';
      const routeHint = lastRoute ? `${lastRoute.canonicalCommand} -> ${lastRoute.channel.replace(/_/g, ' ')}` : trTone;
      ctx.fillText(
        `${routeHint.slice(0, 34)} · V ${trValence.toFixed(2)}`,
        trx + trW - 14,
        tryY + 18
      );

      // Multi-line word-wrapped transcription with active spoken word highlight
      ctx.textAlign = 'left';
      const words = trText.split(/\s+/).filter(Boolean);
      const wStart = curIdx > 12 ? Math.max(0, curIdx - 6) : 0;
      const dispWords = words.slice(wStart, wStart + 28);

      let wx = trx + 14;
      let wy = tryY + 42;
      let rowNum = 1;
      const maxRight = trx + trW - 14;

      for (let wi = 0; wi < dispWords.length; wi++) {
        const wStr = dispWords[wi];
        const absWi = wStart + wi;
        const cleanW = wStr.toLowerCase().replace(/[^a-z0-9]/g, '');
        const isHot = isSpeakingNow && (absWi === curIdx || (curWord && cleanW === curWord));
        ctx.font = `${isHot ? 'bold ' : ''}12.5px ${trFont}`;
        const mW = ctx.measureText(wStr + ' ').width;

        if (wx + mW > maxRight) {
          if (rowNum >= 2) break;
          rowNum++;
          wx = trx + 14;
          wy += 21;
        }

        if (isHot) {
          ctx.fillStyle = activePrimary;
          ctx.globalAlpha = 0.26;
          ctx.beginPath();
          ctx.roundRect(wx - 3, wy - 13, mW + 2, 17, 4);
          ctx.fill();
          ctx.globalAlpha = 1.0;
          ctx.fillStyle = '#ffffff';
        } else if (curIdx >= 0 && absWi < curIdx) {
          ctx.fillStyle = '#f8fafc';
        } else {
          ctx.fillStyle = '#cbd5e1';
        }
        ctx.fillText(wStr, wx, wy);
        wx += mW;
      }

      // Live audio frequency spectrum base strip
      if (audioBytes && audioBytes.length > 0) {
        const barCount = 40;
        const spanW = trW - 28;
        const slot = spanW / barCount;
        for (let b = 0; b < barCount; b++) {
          const val = (audioBytes[(b * 2) % audioBytes.length] || 0) / 255;
          const bh = Math.max(2, val * 14);
          ctx.fillStyle = b % 2 === 0 ? activePrimary : activeSecondary;
          ctx.globalAlpha = 0.3 + val * 0.7;
          ctx.fillRect(trx + 14 + b * slot, tryY + trH - 6 - bh, Math.max(2, slot - 3), bh);
        }
        ctx.globalAlpha = 1.0;
      }
    }

    if (droneActive) {
      ctx.fillStyle = activePrimary;
      ctx.font = 'bold 11px "Orbitron", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DRONE VIEW AUTO-ORBIT ACTIVE', cx, 45);
    }
  };

  const isVideoBackground = envState.youtube?.active && envState.youtube?.displayMode === 'background';
  const show3DLayer = !isVideoBackground || envState.youtube?.blendWith3D;

  return (
    <div
      className={`fixed inset-0 w-full h-full overflow-hidden select-none pointer-events-none transition-colors duration-700 ${
        isVideoBackground ? 'bg-transparent' : 'bg-[#02050b]'
      }`}
      onClick={onSceneClick}
    >
      {/* Three.js 3D/4D WebGL Canvas Layer */}
      <div
        ref={mountRef}
        className={`fixed inset-0 w-full h-full z-0 cursor-default transition-opacity duration-700 ${
          show3DLayer ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* 2D Canvas Holographic HUD Overlay */}
      <canvas
        ref={hudCanvasRef}
        className={`fixed inset-0 w-full h-full z-10 pointer-events-none transition-opacity duration-700 ${
          show3DLayer ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Photorealistic 3D Earth Overlay (Google Maps Platform) */}
      <EarthNasaOverlay active={envState.topology === 'earth_nasa'} />

      {/* Drone Camera Controller Logic */}
      {droneObjects && (
        <DroneCameraController 
          camera={droneObjects.camera}
          domElement={droneObjects.domElement}
          active={envState.droneViewActive && envState.topology !== 'galaxy_vfs'}
          speed={envState.droneOrbitSpeed}
          targetPosition={DRONE_TARGET_ORIGIN}
          viewpoint={envState.droneViewpoint}
          soundEnabled={envState.ambientSoundscape}
        />
      )}

      {/* Scanline CRT texture */}
      <div
        className="fixed inset-0 pointer-events-none z-10 opacity-35"
        style={{
          background: 'linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.25) 50%)',
          backgroundSize: '100% 4px',
        }}
      />
    </div>
  );
};
