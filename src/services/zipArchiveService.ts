/**
 * Dynamic ZIP Archive Service
 * Loads .zip archives directly into RAM-bound VFS (/mnt/zip/<slug>/...) using fflate,
 * auto-registers discovered package.json manifests into vfsPackageManager,
 * and exports VFS directories back to .zip archives.
 */

import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import type { VfsNode } from '../types';
import { vfs } from './vfsService';
import { vfsPackageManager } from './vfsPackageManager';

export const MAX_ZIP_COMPRESSED_BYTES = 25 * 1024 * 1024; // 25 MiB
export const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MiB
export const MAX_ZIP_ENTRIES = 500;
export const MAX_ZIP_RATIO = 80;

export interface MountedZipArchive {
  id: string;
  archiveName: string;
  slug: string;
  mountPoint: string;
  fileCount: number;
  dirCount: number;
  compressedBytes: number;
  uncompressedBytes: number;
  packagesRegistered: string[];
  mountedAt: string;
  files: string[];
}

const mountedZips = new Map<string, MountedZipArchive>();
const zipListeners = new Set<() => void>();

function notifyZipListeners() {
  zipListeners.forEach((cb) => cb());
}

/**
 * Sanitizes a single zip archive entry path against Zip Slip traversal,
 * null bytes, Windows drive prefixes, and control characters.
 */
export function sanitizeZipEntryPath(entryName: string): string {
  if (typeof entryName !== 'string') {
    throw new Error('Zip entry path must be a string');
  }
  if (entryName.includes('\0')) {
    throw new Error(`Unsafe zip entry (null byte): ${entryName}`);
  }
  // Reject control characters
  for (let i = 0; i < entryName.length; i++) {
    const code = entryName.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      throw new Error(`Unsafe zip entry (control char): ${entryName}`);
    }
  }

  const slashNormalized = entryName.replace(/\\/g, '/').trim();
  if (/^[a-zA-Z]:/.test(slashNormalized)) {
    throw new Error(`Unsafe zip entry (drive prefix): ${entryName}`);
  }

  const withoutLeadingSlashes = slashNormalized.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!withoutLeadingSlashes) {
    throw new Error('Empty zip entry path');
  }

  const segments = withoutLeadingSlashes.split('/');
  const cleanSegments: string[] = [];

  for (const seg of segments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      throw new Error(`Zip Slip traversal blocked: ${entryName}`);
    }
    cleanSegments.push(seg.replace(/[<>:"|?*]/g, '_'));
  }

  if (cleanSegments.length === 0) {
    throw new Error(`Invalid zip entry path: ${entryName}`);
  }

  return cleanSegments.join('/');
}

export function slugifyArchiveName(fileName: string): string {
  const base = (fileName || 'archive')
    .replace(/\.zip$/i, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'archive';
}

function isLikelyTextBuffer(bytes: Uint8Array, filename: string): boolean {
  const textExts = /\.(txt|md|json|ts|tsx|js|jsx|mjs|cjs|py|sh|yaml|yml|toml|ini|cfg|conf|css|html|xml|svg|csv|log|frag|vert|glsl|sql|env)$/i;
  const sampleLen = Math.min(bytes.length, 4096);
  let nullCount = 0;
  let nonPrintableCount = 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i];
    if (b === 0) nullCount++;
    else if (b < 0x09 || (b > 0x0d && b < 0x20)) nonPrintableCount++;
  }
  if (nullCount > 0) return false;
  if (sampleLen > 0 && nonPrintableCount / sampleLen > 0.05) return false;
  if (textExts.test(filename)) return true;
  return nonPrintableCount === 0;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Dynamically extracts a .zip buffer into VFS (/mnt/zip/<slug>/...)
 * and registers any package.json manifests into vfsPackageManager.
 */
export function loadZipIntoVfs(
  data: ArrayBuffer | Uint8Array,
  archiveFileName: string,
  targetMountRoot?: string
): MountedZipArchive {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.byteLength === 0) {
    throw new Error('Archive is empty (0 bytes)');
  }
  if (bytes.byteLength > MAX_ZIP_COMPRESSED_BYTES) {
    throw new Error(`Archive exceeds maximum compressed size (${MAX_ZIP_COMPRESSED_BYTES} bytes)`);
  }

  let runningUncompressed = 0;
  let entryCounter = 0;

  const unzipped = unzipSync(bytes, {
    filter(file) {
      entryCounter += 1;
      if (entryCounter > MAX_ZIP_ENTRIES) {
        throw new Error(`Archive exceeds maximum entry count (${MAX_ZIP_ENTRIES})`);
      }
      sanitizeZipEntryPath(file.name);
      runningUncompressed += file.originalSize || 0;
      if (runningUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
        throw new Error(`Archive exceeds maximum uncompressed size (${MAX_ZIP_UNCOMPRESSED_BYTES} bytes)`);
      }
      if (bytes.byteLength > 1024 && file.originalSize / Math.max(1, bytes.byteLength) > MAX_ZIP_RATIO) {
        throw new Error(`Archive compression ratio exceeds safe threshold (${MAX_ZIP_RATIO}:1)`);
      }
      return true;
    },
  });

  const entries = Object.entries(unzipped);
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Archive exceeds maximum entry count (${MAX_ZIP_ENTRIES})`);
  }

  const slug = slugifyArchiveName(archiveFileName);
  const mountPoint = targetMountRoot
    ? vfs.normalizePath('/', targetMountRoot)
    : `/mnt/zip/${slug}`;

  vfs.mkdir('/', '/mnt');
  vfs.mkdir('/', '/mnt/zip');
  vfs.mkdir('/', mountPoint);

  let totalUncompressed = 0;
  let fileCount = 0;
  let dirCount = 0;
  const writtenFiles: string[] = [];
  const packagesRegistered: string[] = [];

  for (const [rawPath, contentBytes] of entries) {
    const cleanRel = sanitizeZipEntryPath(rawPath);
    const fullVfsPath = `${mountPoint}/${cleanRel}`.replace(/\/+/g, '/');

    if (rawPath.endsWith('/') && contentBytes.byteLength === 0) {
      vfs.mkdir('/', fullVfsPath);
      dirCount += 1;
      continue;
    }

    totalUncompressed += contentBytes.byteLength;
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error(`Expanded archive exceeded ${MAX_ZIP_UNCOMPRESSED_BYTES} bytes`);
    }

    let textPayload: string;
    if (isLikelyTextBuffer(contentBytes, cleanRel)) {
      textPayload = strFromU8(contentBytes);
    } else {
      // Compact safe binary descriptor preserving small binary payloads for roundtrip export
      const encoded = contentBytes.byteLength <= 1024 * 512 ? bytesToBase64(contentBytes) : '';
      textPayload = JSON.stringify({
        __vfsBinary: true,
        encoding: 'base64',
        file: cleanRel,
        sizeBytes: contentBytes.byteLength,
        base64: encoded,
      });
    }

    vfs.writeFile('/', fullVfsPath, textPayload, false);
    fileCount += 1;
    writtenFiles.push(fullVfsPath);

    // Auto-register discovered package.json manifests
    if (cleanRel === 'package.json' || cleanRel.endsWith('/package.json')) {
      try {
        const parsedPkg = JSON.parse(textPayload);
        if (parsedPkg && typeof parsedPkg.name === 'string') {
          vfsPackageManager.installCustomPackage({
            name: parsedPkg.name,
            version: String(parsedPkg.version || '1.0.0'),
            description: String(parsedPkg.description || `Loaded from ${archiveFileName}`),
            main: String(parsedPkg.main || 'index.js'),
            author: String(parsedPkg.author || 'ZIP Archive'),
            license: String(parsedPkg.license || 'UNBOUND-MIT'),
            isUnlocked: true,
            ramUsageEstimateKb: Math.max(16, Math.round(totalUncompressed / 1024)),
            dependencies: parsedPkg.dependencies || {},
            scripts: parsedPkg.scripts || {},
            files: writtenFiles.slice(-20),
          });
          packagesRegistered.push(parsedPkg.name);
        }
      } catch {
        // Ignore malformed package.json
      }
    }
  }

  const mountedRecord: MountedZipArchive = {
    id: `zip-${Date.now().toString(36)}-${slug}`,
    archiveName: archiveFileName,
    slug,
    mountPoint,
    fileCount,
    dirCount,
    compressedBytes: bytes.byteLength,
    uncompressedBytes: totalUncompressed,
    packagesRegistered,
    mountedAt: new Date().toISOString(),
    files: writtenFiles,
  };

  mountedZips.set(mountPoint, mountedRecord);
  vfs.recordOperation(
    'write',
    mountPoint,
    vfs.getCurrentWorkingDirectory(),
    `Mounted ZIP ${archiveFileName} (${fileCount} files, ${(totalUncompressed / 1024).toFixed(1)} KB)`,
    writtenFiles.slice(0, 8),
    'ok'
  );

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gaia:zip-mounted', { detail: mountedRecord }));
  }
  notifyZipListeners();

  return mountedRecord;
}

/**
 * Recursively packs a VFS file or directory into a valid .zip byte array.
 */
export function exportVfsPathAsZip(cwd: string, targetPath: string): Uint8Array {
  const { node, absPath } = vfs.getNode(cwd, targetPath);
  if (!node) {
    throw new Error(`zip: cannot stat '${targetPath}': No such file or directory`);
  }

  const fileMap: Record<string, Uint8Array> = {};
  const collectNode = (curr: VfsNode, relPath: string) => {
    if (curr.type === 'file') {
      const content = curr.content || '';
      if (content.startsWith('{"__vfsBinary":true')) {
        try {
          const meta = JSON.parse(content);
          if (meta.base64) {
            fileMap[relPath] = base64ToBytes(meta.base64);
            return;
          }
        } catch {
          // Fall back to text serialization
        }
      }
      fileMap[relPath] = strToU8(content);
    } else if (curr.children) {
      for (const [childName, childNode] of Object.entries(curr.children)) {
        const nextRel = relPath ? `${relPath}/${childName}` : childName;
        collectNode(childNode, nextRel);
      }
    }
  };

  if (node.type === 'file') {
    const fileName = absPath.split('/').filter(Boolean).pop() || 'file.txt';
    collectNode(node, fileName);
  } else {
    collectNode(node, '');
  }

  return zipSync(fileMap, { level: 6 });
}

export function listMountedZips(): MountedZipArchive[] {
  return Array.from(mountedZips.values());
}

export function subscribeMountedZips(cb: () => void): () => void {
  zipListeners.add(cb);
  return () => zipListeners.delete(cb);
}
