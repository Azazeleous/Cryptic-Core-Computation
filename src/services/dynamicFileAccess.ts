/**
 * Sandboxed Server Workspace Dynamic File Access Service
 *
 * Allows Gemini tools and Stagehand / terminal operators to inspect safe project
 * files within the workspace root and dynamically create or update artifacts
 * strictly inside the sandboxed `workspace-data/` folder.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..');
export const SANDBOX_WRITE_DIR = path.resolve(WORKSPACE_ROOT, 'workspace-data');

const MAX_READ_BYTES = 64 * 1024;
const MAX_WRITE_BYTES = 256 * 1024;
const MAX_LIST_ENTRIES = 120;
const MAX_SEARCH_MATCHES = 40;

const BLOCKED_EXACT_NAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  'firebase-applet-config.json',
  'firestore.rules',
  'secrets.json',
  'service-account.json',
]);

const BLOCKED_DIR_SEGMENTS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.aistudio',
  '.gaia-private',
  'gaia-herald-inbox',
  'gaia-memory-store',
  '.gmp_cache',
]);

const BLOCKED_FILE_PATTERNS = [
  /^\.env/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.sqlite(?:-wal|-shm)?$/i,
  /openai-api-key/i,
  /^apikey.*\.json$/i,
];

export interface WorkspacePathCheck {
  ok: boolean;
  resolvedPath?: string;
  relativePath?: string;
  reason?: string;
}

export interface WorkspaceEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: number;
  modifiedAt: string;
}

export interface WorkspaceSearchMatch {
  path: string;
  line: number;
  preview: string;
}

function normalizeRequestedPath(rawPath: string): string {
  const cleaned = (rawPath || '.').trim().replace(/\\/g, '/');
  if (cleaned === '/' || cleaned === '') return '.';
  return cleaned.replace(/^\/+/, '');
}

function hasBlockedSegment(relPosix: string): string | null {
  if (!relPosix || relPosix === '.') return null;
  const segments = relPosix.split('/').filter(Boolean);
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg === '..' || seg.includes('\0')) {
      return `Invalid path segment: ${seg}`;
    }
    if (BLOCKED_DIR_SEGMENTS.has(seg)) {
      return `Access restricted inside protected directory: ${seg}`;
    }
    if (i === segments.length - 1) {
      if (BLOCKED_EXACT_NAMES.has(seg.toLowerCase())) {
        return `Access restricted for protected configuration file: ${seg}`;
      }
      if (BLOCKED_FILE_PATTERNS.some((rx) => rx.test(seg))) {
        return `Access restricted for sensitive file pattern: ${seg}`;
      }
    }
  }
  return null;
}

function isWithinDirectory(candidatePath: string, baseDir: string): boolean {
  const normalizedBase = path.resolve(baseDir);
  const normalizedTarget = path.resolve(candidatePath);
  return (
    normalizedTarget === normalizedBase ||
    normalizedTarget.startsWith(normalizedBase + path.sep)
  );
}

function verifyRealpathWithin(candidatePath: string, baseDir: string): boolean {
  try {
    const resolvedBase = path.resolve(baseDir);
    const resolvedRoot = path.resolve(WORKSPACE_ROOT);
    const baseExists = fs.existsSync(resolvedBase);
    const baseReal = baseExists ? fs.realpathSync(resolvedBase) : resolvedBase;

    if (fs.existsSync(candidatePath)) {
      const targetReal = fs.realpathSync(candidatePath);
      return isWithinDirectory(targetReal, baseReal);
    }

    let parent = path.dirname(candidatePath);
    while (parent && !fs.existsSync(parent)) {
      const next = path.dirname(parent);
      if (next === parent) break;
      parent = next;
    }

    if (fs.existsSync(parent)) {
      const parentReal = fs.realpathSync(parent);
      if (baseExists) {
        return isWithinDirectory(parentReal, baseReal);
      }
      // baseDir does not exist yet: ensure nearest existing ancestor is safely inside WORKSPACE_ROOT (or is baseDir itself)
      const rootReal = fs.existsSync(resolvedRoot) ? fs.realpathSync(resolvedRoot) : resolvedRoot;
      return isWithinDirectory(parentReal, rootReal) && isWithinDirectory(candidatePath, resolvedBase);
    }
    return isWithinDirectory(candidatePath, resolvedBase);
  } catch {
    return false;
  }
}

export function resolveSafeReadPath(requestedPath: string = '.'): WorkspacePathCheck {
  if (typeof requestedPath !== 'string' || requestedPath.includes('\0')) {
    return { ok: false, reason: 'Invalid file path' };
  }
  const relNormalized = normalizeRequestedPath(requestedPath);
  const resolved = path.resolve(WORKSPACE_ROOT, relNormalized);

  if (!isWithinDirectory(resolved, WORKSPACE_ROOT)) {
    return { ok: false, reason: 'Path escapes workspace root boundary' };
  }

  const relativeToRoot = path.relative(WORKSPACE_ROOT, resolved).replace(/\\/g, '/') || '.';
  const blockedReason = hasBlockedSegment(relativeToRoot);
  if (blockedReason) {
    return { ok: false, reason: blockedReason };
  }

  if (!verifyRealpathWithin(resolved, WORKSPACE_ROOT)) {
    return { ok: false, reason: 'Symbolic link resolves outside workspace boundary' };
  }

  return {
    ok: true,
    resolvedPath: resolved,
    relativePath: relativeToRoot,
  };
}

export function resolveSafeWritePath(requestedPath: string): WorkspacePathCheck {
  if (typeof requestedPath !== 'string' || !requestedPath.trim() || requestedPath.includes('\0')) {
    return { ok: false, reason: 'A valid target filename is required for sandbox writes' };
  }
  let normalized = normalizeRequestedPath(requestedPath);
  if (normalized.startsWith('workspace-data/')) {
    normalized = normalized.slice('workspace-data/'.length);
  }
  if (!normalized || normalized === '.') {
    return { ok: false, reason: 'Cannot overwrite workspace-data root directory' };
  }

  const resolved = path.resolve(SANDBOX_WRITE_DIR, normalized);
  if (!isWithinDirectory(resolved, SANDBOX_WRITE_DIR) || resolved === SANDBOX_WRITE_DIR) {
    return { ok: false, reason: 'Writes are confined strictly inside workspace-data/ sandbox' };
  }

  const relativeToSandbox = path.relative(SANDBOX_WRITE_DIR, resolved).replace(/\\/g, '/');
  const blockedReason = hasBlockedSegment(relativeToSandbox);
  if (blockedReason) {
    return { ok: false, reason: blockedReason };
  }

  if (!verifyRealpathWithin(resolved, SANDBOX_WRITE_DIR)) {
    return { ok: false, reason: 'Target symlink escapes writable sandbox directory' };
  }

  return {
    ok: true,
    resolvedPath: resolved,
    relativePath: `workspace-data/${relativeToSandbox}`,
  };
}

export function listWorkspaceFiles(dirPath: string = '.', limit: number = 80): {
  ok: boolean;
  directory?: string;
  entries?: WorkspaceEntry[];
  truncated?: boolean;
  error?: string;
} {
  const check = resolveSafeReadPath(dirPath);
  if (!check.ok || !check.resolvedPath) {
    return { ok: false, error: check.reason || 'Path blocked' };
  }
  if (!fs.existsSync(check.resolvedPath)) {
    // Auto-create workspace-data on inspection so operators immediately see the writable sandbox
    if (check.relativePath === 'workspace-data') {
      fs.mkdirSync(SANDBOX_WRITE_DIR, { recursive: true });
    } else {
      return { ok: false, error: `Directory not found: ${check.relativePath}` };
    }
  }
  const stat = fs.statSync(check.resolvedPath);
  if (!stat.isDirectory()) {
    return { ok: false, error: `Target is a file, not a directory: ${check.relativePath}` };
  }

  const maxItems = Math.max(1, Math.min(MAX_LIST_ENTRIES, Number(limit) || 80));
  const rawEntries = fs.readdirSync(check.resolvedPath, { withFileTypes: true });
  const visible: WorkspaceEntry[] = [];

  for (const dirent of rawEntries) {
    const childRel =
      check.relativePath === '.' ? dirent.name : `${check.relativePath}/${dirent.name}`;
    if (hasBlockedSegment(childRel)) continue;

    try {
      const childAbs = path.join(check.resolvedPath, dirent.name);
      const childStat = fs.statSync(childAbs);
      visible.push({
        name: dirent.name,
        path: childRel,
        type: dirent.isDirectory() ? 'directory' : 'file',
        size: dirent.isDirectory() ? 0 : childStat.size,
        modifiedAt: childStat.mtime.toISOString(),
      });
    } catch {
      // skip unreadable entries cleanly
    }
  }

  visible.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return {
    ok: true,
    directory: check.relativePath,
    entries: visible.slice(0, maxItems),
    truncated: visible.length > maxItems,
  };
}

export function readWorkspaceFile(
  filePath: string,
  startLine: number = 1,
  maxLines: number = 180
): {
  ok: boolean;
  path?: string;
  content?: string;
  startLine?: number;
  endLine?: number;
  totalLines?: number;
  truncated?: boolean;
  sizeBytes?: number;
  error?: string;
} {
  const check = resolveSafeReadPath(filePath);
  if (!check.ok || !check.resolvedPath) {
    return { ok: false, error: check.reason || 'Access denied' };
  }
  if (!fs.existsSync(check.resolvedPath)) {
    return { ok: false, error: `File not found: ${check.relativePath}` };
  }
  const stat = fs.statSync(check.resolvedPath);
  if (stat.isDirectory()) {
    return { ok: false, error: `Path is a directory: ${check.relativePath}` };
  }

  const fd = fs.openSync(check.resolvedPath, 'r');
  try {
    const readLen = Math.min(stat.size, MAX_READ_BYTES);
    const buffer = Buffer.alloc(readLen);
    fs.readSync(fd, buffer, 0, readLen, 0);

    // Reject binary content containing null bytes
    if (buffer.includes(0)) {
      return { ok: false, error: `Binary file preview is disabled: ${check.relativePath}` };
    }

    const text = buffer.toString('utf8');
    const allLines = text.split('\n');
    const safeStart = Math.max(1, Math.min(allLines.length, Number(startLine) || 1));
    const safeCount = Math.max(1, Math.min(260, Number(maxLines) || 180));
    const slice = allLines.slice(safeStart - 1, safeStart - 1 + safeCount);
    const endLine = safeStart + slice.length - 1;

    return {
      ok: true,
      path: check.relativePath,
      content: slice.join('\n'),
      startLine: safeStart,
      endLine,
      totalLines: allLines.length,
      truncated: stat.size > MAX_READ_BYTES || endLine < allLines.length,
      sizeBytes: stat.size,
    };
  } finally {
    fs.closeSync(fd);
  }
}

export function searchWorkspaceFiles(
  query: string,
  dirPath: string = 'src',
  maxMatches: number = 25
): {
  ok: boolean;
  query?: string;
  matches?: WorkspaceSearchMatch[];
  error?: string;
} {
  const q = (query || '').trim();
  if (!q || q.length < 2) {
    return { ok: false, error: 'Search query must be at least 2 characters' };
  }
  const check = resolveSafeReadPath(dirPath);
  if (!check.ok || !check.resolvedPath) {
    return { ok: false, error: check.reason || 'Access denied' };
  }
  if (!fs.existsSync(check.resolvedPath)) {
    return { ok: false, error: `Directory not found: ${check.relativePath}` };
  }

  const cap = Math.max(1, Math.min(MAX_SEARCH_MATCHES, Number(maxMatches) || 25));
  const needle = q.toLowerCase();
  const matches: WorkspaceSearchMatch[] = [];

  const scanDir = (absDir: string, relDir: string, depth: number) => {
    if (matches.length >= cap || depth > 5) return;
    let items: fs.Dirent[] = [];
    try {
      items = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const item of items) {
      if (matches.length >= cap) break;
      const rel = relDir === '.' ? item.name : `${relDir}/${item.name}`;
      if (hasBlockedSegment(rel)) continue;
      const abs = path.join(absDir, item.name);

      if (item.isDirectory()) {
        scanDir(abs, rel, depth + 1);
      } else {
        try {
          const stat = fs.statSync(abs);
          if (stat.size > 250 * 1024) continue;
          const buf = fs.readFileSync(abs);
          if (buf.includes(0)) continue;
          const lines = buf.toString('utf8').split('\n');
          for (let idx = 0; idx < lines.length; idx++) {
            if (lines[idx].toLowerCase().includes(needle)) {
              matches.push({
                path: rel,
                line: idx + 1,
                preview: lines[idx].trim().slice(0, 140),
              });
              if (matches.length >= cap) break;
            }
          }
        } catch {
          // skip unreadable files
        }
      }
    }
  };

  scanDir(check.resolvedPath, check.relativePath || '.', 0);
  return { ok: true, query: q, matches };
}

export function writeSandboxFile(
  targetPath: string,
  content: string,
  append: boolean = false
): {
  ok: boolean;
  path?: string;
  sizeBytes?: number;
  mode?: 'append' | 'overwrite';
  error?: string;
} {
  if (typeof content !== 'string') {
    return { ok: false, error: 'Content must be a UTF-8 string' };
  }
  const byteLen = Buffer.byteLength(content, 'utf8');
  if (byteLen > MAX_WRITE_BYTES) {
    return { ok: false, error: `Sandbox write exceeds ${MAX_WRITE_BYTES} byte limit` };
  }

  const check = resolveSafeWritePath(targetPath);
  if (!check.ok || !check.resolvedPath) {
    return { ok: false, error: check.reason || 'Write blocked' };
  }

  fs.mkdirSync(path.dirname(check.resolvedPath), { recursive: true });
  if (append && fs.existsSync(check.resolvedPath)) {
    const existingSize = fs.statSync(check.resolvedPath).size;
    if (existingSize + byteLen > MAX_WRITE_BYTES) {
      return { ok: false, error: 'Combined file size exceeds 256 KB sandbox cap' };
    }
    fs.appendFileSync(check.resolvedPath, content, 'utf8');
  } else {
    fs.writeFileSync(check.resolvedPath, content, 'utf8');
  }

  const finalSize = fs.statSync(check.resolvedPath).size;
  return {
    ok: true,
    path: check.relativePath,
    sizeBytes: finalSize,
    mode: append ? 'append' : 'overwrite',
  };
}
