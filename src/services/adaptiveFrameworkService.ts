/**
 * Adaptive Hardware & Runtime Framework Engine
 *
 * Probes and dynamically configures native browser + host capabilities
 * (WebUSB, WebAudio DSP, Web Bluetooth / BLE, Web Serial, WebHID, Network/WS, File System Access)
 * so the core application instance adapts to its host device and adopted project requirements.
 */

import { BackgroundEvolutionEngine } from './backgroundEvolutionEngine';
import { audioVoiceService } from './audioVoiceService';
import { vfs } from './vfsService';
import { metadataPersistenceService } from './metadataPersistenceService';

export type FrameworkPresetId =
  | 'adaptive-auto'
  | 'hardware-studio'
  | 'fullstack-edge'
  | 'minimal-cli';

export interface CapabilityProbeStatus {
  id: 'usb' | 'webaudio' | 'bluetooth' | 'serial' | 'hid' | 'network' | 'filesystem';
  label: string;
  supported: boolean;
  active: boolean;
  detail: string;
  metrics?: Record<string, string | number | boolean>;
  lastCheckedAt: string;
}

export interface AdaptiveFrameworkProfile {
  preset: FrameworkPresetId;
  frameworkName: string;
  autoAdaptOnBoot: boolean;
  enableUsbBridge: boolean;
  enableWebAudioDsp: boolean;
  enableBluetoothBle: boolean;
  enableNetworkMesh: boolean;
  enableSerialHid: boolean;
  preferredSampleRate: number;
  targetFps: number;
  nodePort: number;
  chromiumHardwareFlags: string[];
  updatedAt: string;
  capabilities: Record<CapabilityProbeStatus['id'], CapabilityProbeStatus>;
}

const STORAGE_KEY = 'hyperterminal_adaptive_framework_v1';

function defaultCapabilities(): Record<CapabilityProbeStatus['id'], CapabilityProbeStatus> {
  const now = new Date().toISOString();
  return {
    usb: { id: 'usb', label: 'WebUSB / ADB', supported: false, active: false, detail: 'Not probed', lastCheckedAt: now },
    webaudio: { id: 'webaudio', label: 'WebAudio DSP', supported: false, active: false, detail: 'Not probed', lastCheckedAt: now },
    bluetooth: { id: 'bluetooth', label: 'Web Bluetooth / BLE', supported: false, active: false, detail: 'Not probed', lastCheckedAt: now },
    serial: { id: 'serial', label: 'Web Serial / SDR', supported: false, active: false, detail: 'Not probed', lastCheckedAt: now },
    hid: { id: 'hid', label: 'WebHID Peripherals', supported: false, active: false, detail: 'Not probed', lastCheckedAt: now },
    network: { id: 'network', label: 'Network & WS Mesh', supported: true, active: true, detail: 'Ready', lastCheckedAt: now },
    filesystem: { id: 'filesystem', label: 'Native FS Access', supported: false, active: false, detail: 'Not probed', lastCheckedAt: now },
  };
}

class AdaptiveFrameworkService {
  private profile: AdaptiveFrameworkProfile;
  private listeners = new Set<(profile: AdaptiveFrameworkProfile) => void>();
  private liveAudioCtx: AudioContext | null = null;

  constructor() {
    this.profile = this.loadProfile();
  }

  private loadProfile(): AdaptiveFrameworkProfile {
    const base: AdaptiveFrameworkProfile = {
      preset: 'adaptive-auto',
      frameworkName: 'HyperTerminal Polyglot Quine Runtime',
      autoAdaptOnBoot: true,
      enableUsbBridge: true,
      enableWebAudioDsp: true,
      enableBluetoothBle: true,
      enableNetworkMesh: true,
      enableSerialHid: true,
      preferredSampleRate: 48000,
      targetFps: 60,
      nodePort: 3000,
      chromiumHardwareFlags: [
        '--enable-experimental-web-platform-features',
        '--enable-features=UnrestrictedUsb,WebBluetoothNewPermissionsBackend,DirectSockets',
      ],
      updatedAt: new Date().toISOString(),
      capabilities: defaultCapabilities(),
    };

    if (typeof window === 'undefined') return base;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            ...base,
            ...parsed,
            capabilities: {
              ...base.capabilities,
              ...(parsed.capabilities || {}),
            },
          };
        }
      }
    } catch {
      // ignore corrupt cache
    }
    return base;
  }

  public getProfile(): AdaptiveFrameworkProfile {
    return {
      ...this.profile,
      capabilities: { ...this.profile.capabilities },
      chromiumHardwareFlags: [...this.profile.chromiumHardwareFlags],
    };
  }

  public subscribe(listener: (profile: AdaptiveFrameworkProfile) => void): () => void {
    this.listeners.add(listener);
    listener(this.getProfile());
    return () => this.listeners.delete(listener);
  }

  private saveAndEmit() {
    this.profile.updatedAt = new Date().toISOString();
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
      } catch {
        // ignore quota limits
      }
      try {
        vfs.mkdir('/', '/root');
        vfs.mkdir('/', '/root/.hyperterminal');
        vfs.writeFile(
          '/',
          '/root/.hyperterminal/framework.config.json',
          JSON.stringify(this.profile, null, 2),
          false
        );
      } catch {
        // ignore VFS write issue in non-initialized tests
      }
    }
    const snap = this.getProfile();
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch {
        // non-blocking
      }
    });
  }

  public updateConfig(patch: Partial<AdaptiveFrameworkProfile>): AdaptiveFrameworkProfile {
    this.profile = {
      ...this.profile,
      ...patch,
      capabilities: patch.capabilities
        ? { ...this.profile.capabilities, ...patch.capabilities }
        : this.profile.capabilities,
    };
    this.saveAndEmit();
    return this.getProfile();
  }

  public applyPreset(preset: FrameworkPresetId): AdaptiveFrameworkProfile {
    const presetPatches: Record<FrameworkPresetId, Partial<AdaptiveFrameworkProfile>> = {
      'adaptive-auto': {
        preset: 'adaptive-auto',
        frameworkName: 'Adaptive Hybrid Spatial + Hardware Runtime',
        enableUsbBridge: true,
        enableWebAudioDsp: true,
        enableBluetoothBle: true,
        enableNetworkMesh: true,
        enableSerialHid: true,
        targetFps: 60,
      },
      'hardware-studio': {
        preset: 'hardware-studio',
        frameworkName: 'Full Hardware Telemetry (USB / BLE / Audio / SDR)',
        enableUsbBridge: true,
        enableWebAudioDsp: true,
        enableBluetoothBle: true,
        enableNetworkMesh: true,
        enableSerialHid: true,
        preferredSampleRate: 48000,
        targetFps: 60,
      },
      'fullstack-edge': {
        preset: 'fullstack-edge',
        frameworkName: 'Full-Stack Edge AI & Network Mesh',
        enableUsbBridge: true,
        enableWebAudioDsp: true,
        enableBluetoothBle: false,
        enableNetworkMesh: true,
        enableSerialHid: false,
        targetFps: 60,
      },
      'minimal-cli': {
        preset: 'minimal-cli',
        frameworkName: 'Low-Latency Headless / CLI Mode',
        enableUsbBridge: false,
        enableWebAudioDsp: false,
        enableBluetoothBle: false,
        enableNetworkMesh: true,
        enableSerialHid: false,
        targetFps: 45,
      },
    };

    this.profile = {
      ...this.profile,
      ...presetPatches[preset],
    };

    if (preset === 'hardware-studio') {
      BackgroundEvolutionEngine.setCoEvolutionParameters({
        autoRegulate: true,
        bloomCeiling: 1.75,
        particleBudgetRatio: 1.0,
      });
    } else if (preset === 'minimal-cli') {
      BackgroundEvolutionEngine.setCoEvolutionParameters({
        autoRegulate: true,
        bloomCeiling: 0.9,
        particleBudgetRatio: 0.55,
      });
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('gaia:apply-env-patch', {
          detail: {
            audioReactiveLevel: this.profile.enableWebAudioDsp ? 1.35 : 0.4,
            activeSpeechTone: `Framework: ${this.profile.frameworkName}`,
          },
        })
      );
    }

    this.saveAndEmit();
    return this.getProfile();
  }

  public async probeCapabilities(): Promise<AdaptiveFrameworkProfile> {
    const now = new Date().toISOString();
    const isBrowser = typeof window !== 'undefined' && typeof navigator !== 'undefined';

    if (!isBrowser) {
      return this.getProfile();
    }

    const nav = navigator as any;

    // 1. WebUSB
    let usbPairedCount = 0;
    let usbNames: string[] = [];
    const usbSupported = 'usb' in nav;
    if (usbSupported && typeof nav.usb.getDevices === 'function') {
      try {
        const devs = await nav.usb.getDevices();
        usbPairedCount = devs.length;
        usbNames = devs.map((d: any) => d.productName || `0x${Number(d.vendorId || 0).toString(16)}`);
      } catch {
        // permission blocked in iframe or not granted yet
      }
    }

    // 2. WebAudio
    const AudioCtxCtor = (window as any).AudioContext || (window as any).webkitAudioContext;
    const audioSupported = typeof AudioCtxCtor === 'function';
    const audioActive = Boolean(this.liveAudioCtx && this.liveAudioCtx.state === 'running');
    const audioDetail = audioSupported
      ? audioActive
        ? `Running @ ${this.liveAudioCtx?.sampleRate || 48000} Hz (latency ${Math.round(((this.liveAudioCtx as any)?.baseLatency || 0.01) * 1000)} ms)`
        : 'WebAudio ready (click Activate DSP to initialize AudioContext)'
      : 'WebAudio unsupported';

    // 3. Web Bluetooth
    const btSupported = 'bluetooth' in nav;
    let btAvailable = false;
    let btPaired = 0;
    if (btSupported) {
      try {
        if (typeof nav.bluetooth.getAvailability === 'function') {
          btAvailable = Boolean(await nav.bluetooth.getAvailability());
        }
        if (typeof nav.bluetooth.getDevices === 'function') {
          const btDevs = await nav.bluetooth.getDevices();
          btPaired = btDevs.length;
        }
      } catch {
        // ignore permissions policy check
      }
    }

    // 4. Web Serial & WebHID
    const serialSupported = 'serial' in nav;
    let serialCount = 0;
    if (serialSupported && typeof nav.serial.getPorts === 'function') {
      try {
        serialCount = (await nav.serial.getPorts()).length;
      } catch {}
    }

    const hidSupported = 'hid' in nav;
    let hidCount = 0;
    if (hidSupported && typeof nav.hid.getDevices === 'function') {
      try {
        hidCount = (await nav.hid.getDevices()).length;
      } catch {}
    }

    // 5. Network & Runtime latency check
    const online = navigator.onLine;
    const conn = nav.connection || {};
    let apiLatencyMs = -1;
    let backendOnline = false;
    try {
      const t0 = performance.now();
      const resp = await fetch('/api/runtime-status', { cache: 'no-store' });
      apiLatencyMs = Math.round(performance.now() - t0);
      backendOnline = resp.ok;
    } catch {
      backendOnline = false;
    }

    // 6. Native FS Access API
    const fsAccessSupported = 'showDirectoryPicker' in window;

    this.profile.capabilities = {
      usb: {
        id: 'usb',
        label: 'WebUSB / ADB',
        supported: usbSupported,
        active: usbPairedCount > 0,
        detail: usbSupported
          ? usbPairedCount > 0
            ? `${usbPairedCount} paired (${usbNames.join(', ')})`
            : 'API ready — click Pair USB to authorize device'
          : 'WebUSB unsupported in this browser',
        metrics: { pairedCount: usbPairedCount },
        lastCheckedAt: now,
      },
      webaudio: {
        id: 'webaudio',
        label: 'WebAudio DSP',
        supported: audioSupported,
        active: audioActive,
        detail: audioDetail,
        metrics: {
          sampleRate: this.liveAudioCtx?.sampleRate || this.profile.preferredSampleRate,
        },
        lastCheckedAt: now,
      },
      bluetooth: {
        id: 'bluetooth',
        label: 'Web Bluetooth / BLE',
        supported: btSupported,
        active: btPaired > 0 || btAvailable,
        detail: btSupported
          ? `Adapter ${btAvailable ? 'available' : 'standby'} · ${btPaired} paired device(s)`
          : 'Web Bluetooth unsupported in this browser',
        metrics: { available: btAvailable, pairedCount: btPaired },
        lastCheckedAt: now,
      },
      serial: {
        id: 'serial',
        label: 'Web Serial / SDR',
        supported: serialSupported,
        active: serialCount > 0,
        detail: serialSupported ? `${serialCount} authorized port(s)` : 'Web Serial unsupported',
        metrics: { portCount: serialCount },
        lastCheckedAt: now,
      },
      hid: {
        id: 'hid',
        label: 'WebHID Peripherals',
        supported: hidSupported,
        active: hidCount > 0,
        detail: hidSupported ? `${hidCount} authorized HID device(s)` : 'WebHID unsupported',
        metrics: { deviceCount: hidCount },
        lastCheckedAt: now,
      },
      network: {
        id: 'network',
        label: 'Network & WS Mesh',
        supported: true,
        active: online && backendOnline,
        detail: `${online ? 'Online' : 'Offline'} · Backend ${backendOnline ? `${apiLatencyMs}ms` : 'unreachable'}${conn.effectiveType ? ` · ${conn.effectiveType}` : ''}`,
        metrics: { online, backendOnline, apiLatencyMs, rttMs: conn.rtt || 0 },
        lastCheckedAt: now,
      },
      filesystem: {
        id: 'filesystem',
        label: 'Native FS Access',
        supported: fsAccessSupported,
        active: fsAccessSupported,
        detail: fsAccessSupported
          ? 'showDirectoryPicker() ready to configure local device folders'
          : 'Download ZIP or upload folder supported (showDirectoryPicker unavailable)',
        metrics: { nativePicker: fsAccessSupported },
        lastCheckedAt: now,
      },
    };

    this.saveAndEmit();
    return this.getProfile();
  }

  public async activateCapability(
    capId: 'usb' | 'webaudio' | 'bluetooth' | 'serial' | 'hid' | 'network'
  ): Promise<{ ok: boolean; message: string; profile: AdaptiveFrameworkProfile }> {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;

    if (capId === 'webaudio') {
      const AudioCtxCtor =
        typeof window !== 'undefined'
          ? (window as any).AudioContext || (window as any).webkitAudioContext
          : null;
      if (!AudioCtxCtor) {
        return { ok: false, message: 'WebAudio API is not available in this environment.', profile: await this.probeCapabilities() };
      }
      if (!this.liveAudioCtx) {
        this.liveAudioCtx = new AudioCtxCtor({ sampleRate: this.profile.preferredSampleRate });
      }
      const audioCtx = this.liveAudioCtx;
      if (!audioCtx) {
        return { ok: false, message: 'Failed to initialize WebAudio context.', profile: await this.probeCapabilities() };
      }
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      // Subtle harmonic verification pulse
      audioVoiceService.playTone(528, 'sine', 95);
      const updated = await this.probeCapabilities();
      return {
        ok: true,
        message: `WebAudio DSP active @ ${audioCtx.sampleRate} Hz.`,
        profile: updated,
      };
    }

    if (capId === 'usb') {
      if (!nav?.usb) {
        return { ok: false, message: 'WebUSB unsupported in this browser (use Chromium on HTTPS/localhost).', profile: await this.probeCapabilities() };
      }
      try {
        const device = await nav.usb.requestDevice({ filters: [] });
        const updated = await this.probeCapabilities();
        return {
          ok: true,
          message: `Authorized USB device: ${device.productName || 'USB Peripheral'} (VID 0x${Number(device.vendorId).toString(16)})`,
          profile: updated,
        };
      } catch (err: any) {
        return { ok: false, message: `USB selection skipped: ${err?.message || err}`, profile: await this.probeCapabilities() };
      }
    }

    if (capId === 'bluetooth') {
      if (!nav?.bluetooth) {
        return { ok: false, message: 'Web Bluetooth unsupported in this browser.', profile: await this.probeCapabilities() };
      }
      try {
        const device = await nav.bluetooth.requestDevice({ acceptAllDevices: true });
        const updated = await this.probeCapabilities();
        return {
          ok: true,
          message: `Paired Bluetooth device: ${device.name || device.id}`,
          profile: updated,
        };
      } catch (err: any) {
        return { ok: false, message: `Bluetooth scan skipped: ${err?.message || err}`, profile: await this.probeCapabilities() };
      }
    }

    if (capId === 'serial') {
      if (!nav?.serial) {
        return { ok: false, message: 'Web Serial unsupported in this browser.', profile: await this.probeCapabilities() };
      }
      try {
        await nav.serial.requestPort();
        const updated = await this.probeCapabilities();
        return { ok: true, message: 'Serial communication port authorized.', profile: updated };
      } catch (err: any) {
        return { ok: false, message: `Serial selection skipped: ${err?.message || err}`, profile: await this.probeCapabilities() };
      }
    }

    if (capId === 'hid') {
      if (!nav?.hid) {
        return { ok: false, message: 'WebHID unsupported in this browser.', profile: await this.probeCapabilities() };
      }
      try {
        const devices = await nav.hid.requestDevice({ filters: [] });
        const updated = await this.probeCapabilities();
        return {
          ok: devices?.length > 0,
          message: devices?.length > 0 ? `Authorized HID: ${devices[0].productName || 'HID Peripheral'}` : 'No HID device selected.',
          profile: updated,
        };
      } catch (err: any) {
        return { ok: false, message: `HID selection skipped: ${err?.message || err}`, profile: await this.probeCapabilities() };
      }
    }

    // network probe
    const updated = await this.probeCapabilities();
    await metadataPersistenceService
      .saveMemoryEngram(
        'adaptive-framework-profile',
        JSON.stringify({
          preset: updated.preset,
          frameworkName: updated.frameworkName,
          network: updated.capabilities.network,
          updatedAt: updated.updatedAt,
        }),
        ['framework', 'hardware', 'adaptive']
      )
      .catch(() => {});

    return {
      ok: updated.capabilities.network.active,
      message: `Network probe: ${updated.capabilities.network.detail}`,
      profile: updated,
    };
  }
}

export const adaptiveFrameworkService = new AdaptiveFrameworkService();
