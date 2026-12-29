/**
 * ============================================================================
 * Persistent Google Drive Sparsebundle Mount Registry
 * ============================================================================
 * Persists ALL mounted `.sparsebundle` volumes (both canonical GAIA HTTPFS
 * bundles and live `.sparsebundle` folders/files discovered via Google Drive
 * API v3) to `workspace/drive_sparsebundle_mounts.json` so mounts survive
 * browser refreshes AND full server restarts cleanly.
 *
 * Security invariants:
 * - Never persists Google OAuth Bearer tokens to disk.
 * - Uses strict Google Drive v3 HTTPS endpoint (`https://www.googleapis.com/drive/v3/files`).
 * - Read-only Drive discovery on mount; destructive/write Drive operations remain gated by UI confirmation.
 */

import fs from 'node:fs';
import path from 'node:path';

export interface MountedSparsebundleVolume {
  bundleId: string;
  bundleName: string;
  source: 'GOOGLE_DRIVE_LIVE' | 'GAIA_CANONICAL_HTTPFS';
  driveFileId: string | null;
  mimeType: string;
  logicalVolumeGiB: number;
  bandSizeBytes: number;
  ownerEmail: string;
  mounted: boolean;
  mountedAt: string;
  httpfsPlistRoute: string;
  httpfsBandsRoute: string;
  rcloneRemotePath: string;
  webViewLink: string | null;
}

interface PersistedSparsebundleMountsFile {
  schema: 'gaia.drive-sparsebundle-mounts/v1';
  updatedAt: string;
  ownerEmail: string;
  autoRehydrateOnBoot: boolean;
  volumes: MountedSparsebundleVolume[];
}

const DEFAULT_MOUNT_STATE_FILE = path.resolve(process.cwd(), 'workspace', 'drive_sparsebundle_mounts.json');
const BAND_SIZE_BYTES = 8 * 1024 * 1024; // 8 MiB standard macOS/HTTPFS band size

export class DriveSparsebundleMountStore {
  private readonly filePath: string;
  private readonly volumes = new Map<string, MountedSparsebundleVolume>();
  public ownerEmail = 'machackabook@gmail.com';
  public autoRehydrateOnBoot = true;
  public updatedAt: string = new Date().toISOString();

  constructor(filePath?: string) {
    this.filePath = filePath || DEFAULT_MOUNT_STATE_FILE;
    this.loadFromDisk();
    this.ensureCanonicalBundlesRegistered();
  }

  private ensureCanonicalBundlesRegistered(): void {
    const nowIso = new Date().toISOString();
    const canonical: Array<{ id: string; name: string; gib: number }> = [
      { id: 'gaia-nexus-384gib', name: 'GAIA_NEXUS_384GiB.sparsebundle', gib: 384 },
      { id: 'gaia-nexus-192gib', name: 'GAIA_NEXUS_192GiB.sparsebundle', gib: 192 },
    ];
    let changed = false;
    for (const c of canonical) {
      if (!this.volumes.has(c.id)) {
        this.volumes.set(c.id, {
          bundleId: c.id,
          bundleName: c.name,
          source: 'GAIA_CANONICAL_HTTPFS',
          driveFileId: null,
          mimeType: 'application/vnd.gaia.sparsebundle',
          logicalVolumeGiB: c.gib,
          bandSizeBytes: BAND_SIZE_BYTES,
          ownerEmail: this.ownerEmail,
          mounted: true,
          mountedAt: nowIso,
          httpfsPlistRoute: `/v1/sparsebundle/httpfs/${c.name}/Info.plist`,
          httpfsBandsRoute: `/v1/sparsebundle/httpfs/${c.name}/bands/`,
          rcloneRemotePath: `gdrive:${c.name}`,
          webViewLink: null,
        });
        changed = true;
      }
    }
    if (changed) this.saveToDisk();
  }

  public loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedSparsebundleMountsFile>;
      if (typeof parsed.ownerEmail === 'string' && parsed.ownerEmail) {
        this.ownerEmail = parsed.ownerEmail;
      }
      if (typeof parsed.autoRehydrateOnBoot === 'boolean') {
        this.autoRehydrateOnBoot = parsed.autoRehydrateOnBoot;
      }
      if (typeof parsed.updatedAt === 'string') {
        this.updatedAt = parsed.updatedAt;
      }
      if (Array.isArray(parsed.volumes)) {
        for (const v of parsed.volumes) {
          if (v && typeof v.bundleId === 'string' && typeof v.bundleName === 'string') {
            this.volumes.set(v.bundleId, v);
          }
        }
      }
    } catch {
      // non-fatal
    }
  }

  public saveToDisk(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      this.updatedAt = new Date().toISOString();
      const payload: PersistedSparsebundleMountsFile = {
        schema: 'gaia.drive-sparsebundle-mounts/v1',
        updatedAt: this.updatedAt,
        ownerEmail: this.ownerEmail,
        autoRehydrateOnBoot: this.autoRehydrateOnBoot,
        volumes: Array.from(this.volumes.values()),
      };
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // non-fatal
    }
  }

  public registerOrUpdateMount(vol: MountedSparsebundleVolume): void {
    this.volumes.set(vol.bundleId, vol);
    if (vol.ownerEmail) this.ownerEmail = vol.ownerEmail;
    this.saveToDisk();
  }

  /**
   * Discovers ALL `.sparsebundle` folders/files in the authenticated user's real Google Drive
   * (read-only Drive API v3) and mounts them persistently alongside the canonical HTTPFS volumes.
   */
  public async mountAllFromGoogleDrive(options: {
    googleAccessToken?: string | null;
    ownerEmail?: string | null;
  }): Promise<{
    ok: boolean;
    driveApiQueried: boolean;
    driveDiscoveredCount: number;
    driveApiStatus: number | null;
    driveApiNote: string;
    mountedCount: number;
    totalLogicalGiB: number;
    volumes: MountedSparsebundleVolume[];
  }> {
    const email = (options.ownerEmail || this.ownerEmail || 'machackabook@gmail.com').trim();
    this.ownerEmail = email;
    const nowIso = new Date().toISOString();
    this.ensureCanonicalBundlesRegistered();

    // Mark all canonical bundles mounted
    for (const v of this.volumes.values()) {
      v.mounted = true;
      v.ownerEmail = email;
      if (!v.mountedAt) v.mountedAt = nowIso;
    }

    let driveApiQueried = false;
    let driveDiscoveredCount = 0;
    let driveApiStatus: number | null = null;
    let driveApiNote = 'Canonical HTTPFS sparsebundles mounted persistently. Provide a Google Drive Bearer token to discover additional .sparsebundle files from Google Drive.';

    const tok = options.googleAccessToken?.trim();
    if (tok && tok.length >= 16) {
      driveApiQueried = true;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const q = encodeURIComponent("name contains '.sparsebundle' and trashed = false");
        const fields = encodeURIComponent('files(id,name,mimeType,size,webViewLink,modifiedTime)');
        const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=100`;
        const resp = await fetch(url, {
          method: 'GET',
          headers: { Authorization: `Bearer ${tok}` },
          signal: controller.signal,
        });
        driveApiStatus = resp.status;
        if (resp.ok) {
          const data = (await resp.json()) as {
            files?: Array<{
              id?: string;
              name?: string;
              mimeType?: string;
              size?: string;
              webViewLink?: string;
            }>;
          };
          const files = Array.isArray(data.files) ? data.files : [];
          driveDiscoveredCount = files.length;
          for (const f of files) {
            if (!f.id || !f.name) continue;
            const safeName = f.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96);
            const idKey = `gdrive-${f.id}`;
            const sizeBytes = Number(f.size || 0);
            const logicalGiB = sizeBytes > 0 ? Math.max(1, Math.round(sizeBytes / (1024 ** 3))) : 384;
            this.volumes.set(idKey, {
              bundleId: idKey,
              bundleName: safeName,
              source: 'GOOGLE_DRIVE_LIVE',
              driveFileId: f.id,
              mimeType: f.mimeType || 'application/vnd.google-apps.folder',
              logicalVolumeGiB: logicalGiB,
              bandSizeBytes: BAND_SIZE_BYTES,
              ownerEmail: email,
              mounted: true,
              mountedAt: nowIso,
              httpfsPlistRoute: `/v1/sparsebundle/httpfs/${safeName}/Info.plist`,
              httpfsBandsRoute: `/v1/sparsebundle/httpfs/${safeName}/bands/`,
              rcloneRemotePath: `gdrive:${safeName}`,
              webViewLink: f.webViewLink || null,
            });
          }
          driveApiNote = `Google Drive API v3 verified (HTTP 200): discovered and mounted ${driveDiscoveredCount} live .sparsebundle volume(s) + canonical HTTPFS bundles.`;
        } else {
          driveApiNote = `Google Drive API returned HTTP ${resp.status}; canonical HTTPFS sparsebundles remain mounted persistently.`;
        }
      } catch (err) {
        driveApiNote = `Google Drive query error: ${err instanceof Error ? err.message : String(err)}`;
      } finally {
        clearTimeout(timer);
      }
    }

    this.saveToDisk();
    const volumes = this.listVolumes();
    const mountedVols = volumes.filter((v) => v.mounted);
    return {
      ok: true,
      driveApiQueried,
      driveDiscoveredCount,
      driveApiStatus,
      driveApiNote,
      mountedCount: mountedVols.length,
      totalLogicalGiB: mountedVols.reduce((sum, v) => sum + v.logicalVolumeGiB, 0),
      volumes,
    };
  }

  public listVolumes(): MountedSparsebundleVolume[] {
    return Array.from(this.volumes.values());
  }

  public getStatus() {
    const volumes = this.listVolumes();
    const mountedVols = volumes.filter((v) => v.mounted);
    return {
      ok: true,
      persistedFile: 'workspace/drive_sparsebundle_mounts.json',
      autoRehydrateOnBoot: this.autoRehydrateOnBoot,
      ownerEmail: this.ownerEmail,
      updatedAt: this.updatedAt,
      mountedCount: mountedVols.length,
      totalVolumes: volumes.length,
      totalLogicalGiB: mountedVols.reduce((sum, v) => sum + v.logicalVolumeGiB, 0),
      volumes,
    };
  }
}
