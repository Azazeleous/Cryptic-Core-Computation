/**
 * Multi-OS Integration Service
 * Manages multi-boot environments (macOS Big Sur, Windows 10, ChromeOS, Gaia OS Sovereign Core),
 * BIOS/UEFI boot loader profiles, VFS partition mapping, and user space memory engram persistence.
 */

import { vfs } from './vfsService';
import { githubProjectsService } from './githubProjectsService';

export type OperatingSystemId = 'bigsur' | 'windows10' | 'chromeos' | 'gaiaos';

export interface OsBootProfile {
  id: OperatingSystemId;
  name: string;
  version: string;
  kernel: string;
  accentColor: string;
  defaultTheme: string;
  bootSplashText: string;
  vfsMountRoot: string;
  description: string;
}

export const MULTI_OS_PROFILES: Record<OperatingSystemId, OsBootProfile> = {
  bigsur: {
    id: 'bigsur',
    name: 'macOS Big Sur',
    version: '11.6.8',
    kernel: 'Darwin Kernel 20.6.0',
    accentColor: '#0A84FF',
    defaultTheme: 'glassmorphism_dark',
    bootSplashText: 'Apple Silicon Darwin XNU // Big Sur Compositor',
    vfsMountRoot: '/mnt/macos',
    description: 'macOS Big Sur aesthetic environment with dock, glassmorphism windows, and 1-click app packager.',
  },
  windows10: {
    id: 'windows10',
    name: 'Windows 10 Pro',
    version: '21H2 (Build 19044)',
    kernel: 'NT NTOSKRNL.EXE 10.0.19044',
    accentColor: '#0078D4',
    defaultTheme: 'fluent_dark',
    bootSplashText: 'Windows NT Architecture // Fluent Design Shell',
    vfsMountRoot: '/mnt/windows',
    description: 'Windows 10 Fluent Design environment with Start Menu, Taskbar, and PowerShell terminal bridge.',
  },
  chromeos: {
    id: 'chromeos',
    name: 'ChromeOS Flex',
    version: '108.0.5359',
    kernel: 'Linux 5.15.78-chromeos',
    accentColor: '#1A73E8',
    defaultTheme: 'material_dark',
    bootSplashText: 'ChromeOS Linux Container // Aura Compositor',
    vfsMountRoot: '/mnt/chromeos',
    description: 'ChromeOS lightweight browser-first shelf and app launcher workspace.',
  },
  gaiaos: {
    id: 'gaiaos',
    name: 'Gaia OS Sovereign Core',
    version: '2.4.0',
    kernel: 'GaiaNeuralKernel 24.1',
    accentColor: '#00F2FF',
    defaultTheme: 'cyber_void',
    bootSplashText: 'RoPE Transformer + Sparse MoE Sovereign Core',
    vfsMountRoot: '/',
    description: 'Native 100% WebGPU sentiment-driven 3D WebGL renderer and autonomous VFS operating environment.',
  },
};

export class MultiOsIntegrationService {
  private activeOs: OperatingSystemId = 'bigsur';
  private bootLog: string[] = [];
  private listeners = new Set<(os: OperatingSystemId) => void>();

  public getActiveOs(): OperatingSystemId {
    return this.activeOs;
  }

  public subscribe(cb: (os: OperatingSystemId) => void): () => void {
    this.listeners.add(cb);
    cb(this.activeOs);
    return () => this.listeners.delete(cb);
  }

  public async bootOs(osId: OperatingSystemId): Promise<OsBootProfile> {
    const profile = MULTI_OS_PROFILES[osId];
    if (!profile) {
      throw new Error(`Unknown operating system profile: ${osId}`);
    }

    this.activeOs = osId;
    this.bootLog.push(`[${new Date().toISOString()}] Booting ${profile.name} (${profile.kernel})...`);

    // Ensure VFS partition mount directory exists
    try {
      vfs.mkdir('/', '/mnt');
      vfs.mkdir('/', profile.vfsMountRoot);
    } catch {}

    // Synchronize GitHub @machackabook and @Azazeleousm engram memory into user space
    try {
      await githubProjectsService.syncRepositories({ mountVfs: true });
    } catch {}

    vfs.appendLog('/var/log/system.log', `[MULTI-BOOT] Booted into ${profile.name} v${profile.version}`);
    this.listeners.forEach((cb) => cb(osId));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:os-booted', { detail: profile }));
    }

    return profile;
  }
}

export const multiOsIntegrationService = new MultiOsIntegrationService();
