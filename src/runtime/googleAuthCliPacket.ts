/**
 * GAIA / ADAM — Self-Sustaining Google Auth Fetch API OAuth Token CLI Source Packet
 *
 * Embedded directly in the application source tree (`src/runtime/googleAuthCliPacket.ts`).
 * Provides:
 * 1. Persistent multi-account instance registry integration (add, list, switch active account).
 * 2. Live Google Auth Fetch API (`https://www.googleapis.com/oauth2/v3/userinfo` and
 *    `https://www.googleapis.com/oauth2/v3/tokeninfo`) bound strictly to in-memory OAuth tokens.
 * 3. Runnable CLI commands (`gauth --version|status|accounts|switch|fetch|source`) so every
 *    multi-account instance runs directly against this linked source packet.
 *
 * Security invariants:
 * - OAuth access tokens are held ONLY in server RAM keyed by `accountId` (never written to disk).
 * - Non-secret verified account profiles persist to `workspace/persistent_accounts.json` (`0600`).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  persistentAccountRegistry,
  verifyGoogleHttpsEndpoints,
  type PersistentAccountRecord,
} from '../githubOAuthMultiUser.ts';

export const GOOGLE_AUTH_CLI_PACKET_ID = 'gauth';
export const GOOGLE_AUTH_CLI_PACKET_VERSION = '1.4.0-gaia-oauth-fetch-packet';

interface ActiveTokenEntry {
  accountId: string;
  email: string;
  accessToken: string;
  verifiedAt: string;
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __gaiaGoogleOAuthMemoryTokens?: Map<string, ActiveTokenEntry>;
  __gaiaActivePersistentAccountId?: string | null;
};
const googleMemoryTokens = (g.__gaiaGoogleOAuthMemoryTokens ??= new Map<string, ActiveTokenEntry>());

export function getGoogleAuthCliSourcePath(): string {
  return fileURLToPath(import.meta.url);
}

export function getGoogleAuthCliSourceIntegrity(): {
  sourcePath: string;
  sha256: string;
  sizeBytes: number;
} {
  const sourcePath = getGoogleAuthCliSourcePath();
  try {
    const buf = fs.readFileSync(sourcePath);
    return {
      sourcePath,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      sizeBytes: buf.byteLength,
    };
  } catch {
    return { sourcePath, sha256: 'UNAVAILABLE', sizeBytes: 0 };
  }
}

/**
 * Registers an in-memory Google OAuth access token for a verified persistent account instance.
 * Token stays strictly in RAM and expires automatically.
 */
export function bindGoogleAccessTokenInMemory(
  account: PersistentAccountRecord,
  accessToken: string,
  ttlMs = 55 * 60 * 1000,
): void {
  const clean = accessToken.trim();
  if (!clean || !account.email) return;
  googleMemoryTokens.set(account.accountId, {
    accountId: account.accountId,
    email: account.email,
    accessToken: clean,
    verifiedAt: new Date().toISOString(),
    expiresAt: Date.now() + ttlMs,
  });
  g.__gaiaActivePersistentAccountId = account.accountId;
}

export function getActiveGoogleToken(accountId?: string | null): ActiveTokenEntry | null {
  const targetId = accountId || g.__gaiaActivePersistentAccountId;
  if (!targetId) return null;
  const entry = googleMemoryTokens.get(targetId);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    googleMemoryTokens.delete(targetId);
    return null;
  }
  return entry;
}

export function getActivePersistentAccountId(): string | null {
  return g.__gaiaActivePersistentAccountId ?? null;
}

export function setActivePersistentAccount(identifier: string): PersistentAccountRecord | null {
  const query = identifier.trim().toLowerCase();
  if (!query) return null;
  const accounts = persistentAccountRegistry.listAccounts();
  const matched = accounts.find(
    (a) =>
      a.accountId.toLowerCase() === query ||
      (a.email && a.email.toLowerCase() === query) ||
      (a.githubLogin && a.githubLogin.toLowerCase() === query) ||
      a.name.toLowerCase() === query,
  );
  if (!matched) return null;
  g.__gaiaActivePersistentAccountId = matched.accountId;
  return matched;
}

export function listMultiAccountInstances(): Array<
  PersistentAccountRecord & { active: boolean; hasLiveOAuthToken: boolean }
> {
  const activeId = g.__gaiaActivePersistentAccountId ?? null;
  return persistentAccountRegistry.listAccounts().map((acct) => ({
    ...acct,
    active: acct.accountId === activeId,
    hasLiveOAuthToken: Boolean(getActiveGoogleToken(acct.accountId)),
  }));
}

/**
 * Canonical Google Auth Fetch API snippet sourced and linked inside the application.
 * Demonstrates the exact live HTTPS fetch sequence executed by `executeGoogleAuthCliPacket`.
 */
export const GOOGLE_AUTH_FETCH_REFERENCE_CODE = `// Linked Source Packet: src/runtime/googleAuthCliPacket.ts
// Runs against live Google OAuth 2.0 HTTPS endpoints with in-memory Bearer tokens:
export async function fetchGoogleVerifiedProfile(accessToken: string) {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: \`Bearer \${accessToken}\` },
  });
  if (!res.ok) throw new Error(\`Google HTTPS userinfo failed: \${res.status}\`);
  return res.json();
}`;

export interface GoogleAuthCliResult {
  ok: boolean;
  stdout: string[];
  stderr: string[];
  exitCode: number;
  metadata?: Record<string, unknown>;
}

export async function executeGoogleAuthCliPacket(args: string[]): Promise<GoogleAuthCliResult> {
  const sub = (args[0] || 'status').toLowerCase();

  if (sub === '--version' || sub === '-v' || sub === 'version') {
    const integrity = getGoogleAuthCliSourceIntegrity();
    return {
      ok: true,
      stdout: [
        `gauth version ${GOOGLE_AUTH_CLI_PACKET_VERSION}`,
        `Source packet: src/runtime/googleAuthCliPacket.ts (${integrity.sizeBytes} bytes)`,
        `SHA-256: ${integrity.sha256.slice(0, 32)}…`,
        'Endpoints: https://www.googleapis.com/oauth2/v3/userinfo · /tokeninfo',
      ],
      stderr: [],
      exitCode: 0,
    };
  }

  if (sub === 'accounts' || sub === 'list' || sub === 'ls') {
    const instances = listMultiAccountInstances();
    if (instances.length === 0) {
      return {
        ok: true,
        stdout: ['No persistent multi-account instances saved yet. Sign in via Google, GitHub, or AUTH: LOCKED.'],
        stderr: [],
        exitCode: 0,
      };
    }
    return {
      ok: true,
      stdout: [
        `Persistent Multi-Account Instances (${instances.length}):`,
        ...instances.map(
          (a) =>
            `  ${a.active ? '*' : ' '} [${a.provider}] ${a.name} <${a.email || a.githubLogin || a.accountId}> id=${a.accountId} https=${a.verifiedViaHttps ? 'YES' : 'NO'} liveToken=${a.hasLiveOAuthToken ? 'IN_RAM' : 'NONE'} logins=${a.authCount}`,
        ),
      ],
      stderr: [],
      exitCode: 0,
    };
  }

  if (sub === 'switch' || sub === 'use') {
    const target = args.slice(1).join(' ').trim();
    if (!target) {
      return { ok: false, stdout: [], stderr: ['Usage: gauth switch <accountId|email|name>'], exitCode: 1 };
    }
    const switched = setActivePersistentAccount(target);
    if (!switched) {
      return {
        ok: false,
        stdout: [],
        stderr: [`No persistent account instance matching '${target}'. Run 'gauth accounts' to list saved instances.`],
        exitCode: 1,
      };
    }
    return {
      ok: true,
      stdout: [
        `Active persistent instance switched to: ${switched.name} (${switched.provider})`,
        `  Account ID: ${switched.accountId} · Email: ${switched.email || 'n/a'}`,
      ],
      stderr: [],
      exitCode: 0,
      metadata: { activeAccountId: switched.accountId },
    };
  }

  if (sub === 'status') {
    const instances = listMultiAccountInstances();
    const googleAccounts = instances.filter((a) => a.provider === 'GOOGLE_OAUTH');
    const active = instances.find((a) => a.active) || googleAccounts[0] || instances[0] || null;
    const probe = await verifyGoogleHttpsEndpoints(null);
    return {
      ok: true,
      stdout: [
        `Google Auth Multi-Account Packet (${GOOGLE_AUTH_CLI_PACKET_VERSION})`,
        `  HTTPS OAuth2 discovery: ${probe.ok ? `VERIFIED (HTTP ${probe.httpStatus})` : `UNREACHABLE (${probe.error || 'offline'})`}`,
        `  Total persistent instances: ${instances.length} (Google OAuth: ${googleAccounts.length})`,
        active
          ? `  Active instance: ${active.name} [${active.provider}] (${active.email || active.accountId}) · liveOAuthToken=${active.hasLiveOAuthToken ? 'ACTIVE_IN_RAM' : 'NONE'}`
          : '  Active instance: none',
      ],
      stderr: [],
      exitCode: 0,
    };
  }

  if (sub === 'fetch' || sub === 'verify') {
    const target = (args[1] || 'userinfo').toLowerCase();
    const activeTok = getActiveGoogleToken();
    if (!activeTok) {
      const discovery = await verifyGoogleHttpsEndpoints(null);
      return {
        ok: discovery.ok,
        stdout: [
          `No live Google OAuth token in RAM for the active instance.`,
          `Live HTTPS endpoint probe (${discovery.endpoint}): HTTP ${discovery.httpStatus} (${discovery.ok ? 'REACHABLE' : discovery.error || 'FAILED'})`,
          'Click "+ Add Google Account" in XTERM·GH to acquire a fresh OAuth token via Google Sign-In.',
        ],
        stderr: [],
        exitCode: discovery.ok ? 0 : 1,
      };
    }

    if (target !== 'userinfo' && target !== 'tokeninfo') {
      return { ok: false, stdout: [], stderr: ['Allowed fetch targets: userinfo | tokeninfo'], exitCode: 1 };
    }

    const endpoint =
      target === 'userinfo'
        ? 'https://www.googleapis.com/oauth2/v3/userinfo'
        : `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(activeTok.accessToken)}`;
    try {
      const res = await fetch(endpoint, {
        headers:
          target === 'userinfo' ? { Authorization: `Bearer ${activeTok.accessToken}` } : undefined,
      });
      const body = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        return {
          ok: false,
          stdout: [],
          stderr: [`Google HTTPS ${target} returned HTTP ${res.status}`],
          exitCode: 1,
        };
      }
      // Redact any sensitive fields if present before printing
      const safeView = {
        email: body.email ?? activeTok.email,
        email_verified: body.email_verified ?? body.verified_email ?? true,
        name: body.name ?? null,
        scope: body.scope ?? null,
        expires_in: body.expires_in ?? null,
      };
      return {
        ok: true,
        stdout: [
          `Google HTTPS ${target} (HTTP ${res.status}):`,
          ...JSON.stringify(safeView, null, 2).split('\n'),
        ],
        stderr: [],
        exitCode: 0,
      };
    } catch (err) {
      return {
        ok: false,
        stdout: [],
        stderr: [err instanceof Error ? err.message : 'Google HTTPS fetch failed'],
        exitCode: 1,
      };
    }
  }

  if (sub === 'source') {
    const integrity = getGoogleAuthCliSourceIntegrity();
    return {
      ok: true,
      stdout: [
        `Source file: src/runtime/googleAuthCliPacket.ts (sha256=${integrity.sha256.slice(0, 24)}…)`,
        ...GOOGLE_AUTH_FETCH_REFERENCE_CODE.split('\n'),
      ],
      stderr: [],
      exitCode: 0,
    };
  }

  return {
    ok: true,
    stdout: [
      `gauth (${GOOGLE_AUTH_CLI_PACKET_VERSION}) — Google Auth Multi-Account Fetch CLI`,
      '  gauth status                 Verify Google HTTPS endpoints & active account instance',
      '  gauth accounts               List all persistent multi-account instances',
      '  gauth switch <id|email>      Switch active persistent account instance',
      '  gauth fetch userinfo         Fetch live Google userinfo via HTTPS OAuth token',
      '  gauth fetch tokeninfo        Inspect active Google OAuth token metadata via HTTPS',
      '  gauth source                 Display linked Google Auth Fetch API source snippet',
    ],
    stderr: [],
    exitCode: 0,
  };
}
