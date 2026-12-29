/**
 * Multi-User Persistent Account Registry, GitHub OAuth 2.0 (AI Studio Iframe-Safe),
 * and HTTPS Verification Helpers for Google & GitHub Authentication.
 *
 * Security invariants:
 * - Never persists passcodes, secrets, or OAuth access tokens to disk.
 * - Persists verified account profiles with owner-only 0600 permissions.
 * - Uses browser-bound single-use CSRF state + timingSafeEqual nonce check for GitHub OAuth.
 * - Strictly allowlists https://api.github.com and https://www.googleapis.com (zero SSRF).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type AccountAuthProvider = 'JSON_CREDENTIALS' | 'GITHUB_OAUTH' | 'GOOGLE_OAUTH' | 'PASSCODE';

export interface PersistentAccountRecord {
  accountId: string;
  name: string;
  email: string | null;
  githubLogin: string | null;
  provider: AccountAuthProvider;
  avatarUrl: string | null;
  verifiedViaHttps: boolean;
  verificationEndpoint: string;
  fullSystemAuthorized: boolean;
  scopes: string[];
  firstSeenAt: string;
  lastAuthenticatedAt: string;
  authCount: number;
}

interface PersistedAccountsFile {
  schema: 'gaia.persistent-accounts/v1';
  updatedAt: string;
  accounts: PersistentAccountRecord[];
}

export interface GithubUserProfile {
  id: number;
  login: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  htmlUrl: string;
}

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

interface GithubSessionEntry {
  accessToken: string;
  profile: GithubUserProfile;
  expiresAt: number;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

export const GITHUB_STATE_COOKIE_NAME = 'oauth_state_nonce';
export const GITHUB_SESSION_COOKIE_NAME = 'oauth_session';

const globalOAuthStore = globalThis as typeof globalThis & {
  __gaiaGithubOAuthStates?: Map<string, PendingStateEntry>;
  __gaiaGithubOAuthSessions?: Map<string, GithubSessionEntry>;
};

const pendingStates = (globalOAuthStore.__gaiaGithubOAuthStates ??= new Map());
const githubSessions = (globalOAuthStore.__gaiaGithubOAuthSessions ??= new Map());

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

const VERIFIED_CLOUD_RUN_ORIGINS = new Set<string>([
  'https://ais-dev-q2sec7fnqvkkaksrgnd2ga-697850819377.us-east1.run.app',
  'https://ais-pre-q2sec7fnqvkkaksrgnd2ga-697850819377.us-east1.run.app',
]);

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  const normalized = originHeader.replace(/\/+$/, '');
  if (normalized === getExpectedOrigin()) return true;
  if (VERIFIED_CLOUD_RUN_ORIGINS.has(normalized)) return true;
  if (normalized === 'http://localhost:3000' || normalized === 'http://127.0.0.1:3000') {
    return true;
  }
  return false;
}

export function getGithubRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function saveGithubSession(
  sessionId: string,
  accessToken: string,
  profile: GithubUserProfile
): void {
  const now = Date.now();
  for (const [key, entry] of githubSessions.entries()) {
    if (entry.expiresAt <= now) githubSessions.delete(key);
  }
  while (githubSessions.size >= MAX_SESSIONS) {
    const oldestKey = githubSessions.keys().next().value;
    if (!oldestKey) break;
    githubSessions.delete(oldestKey);
  }
  githubSessions.set(sessionId, {
    accessToken,
    profile,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getGithubSession(sessionId: string | undefined): GithubSessionEntry | null {
  if (!sessionId) return null;
  const entry = githubSessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    githubSessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteGithubSession(sessionId: string | undefined): void {
  if (sessionId) githubSessions.delete(sessionId);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
  redirectPath = '/pwa/index.html',
): string {
  const safeRedirect =
    typeof redirectPath === 'string' &&
    redirectPath.startsWith('/') &&
    !redirectPath.startsWith('//') &&
    /^\/[a-zA-Z0-9._/?=&%-]{0,200}$/.test(redirectPath)
      ? redirectPath
      : '/pwa/index.html';
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider: 'github', redirect: safeRedirect }
    : { type: 'OAUTH_AUTH_ERROR', provider: 'github', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const safeRedirectJson = JSON.stringify(safeRedirect).replace(/</g, '\\u003c');
  const statusText = success
    ? 'GitHub authentication verified. This window will close automatically.'
    : 'GitHub authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>GitHub OAuth Callback</title></head>
  <body>
    <script>
      (function () {
        var msg = ${safeJson};
        var nextUrl = ${safeRedirectJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = nextUrl;
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

// ---------------------------------------------------------------------------
// Persistent Multi-User Account Registry (0600 Disk Persistence, Zero Secrets)
// ---------------------------------------------------------------------------

function writePrivateJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmpPath = `${filePath}.${crypto.randomUUID().slice(0, 8)}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.chmodSync(tmpPath, 0o600);
  fs.renameSync(tmpPath, filePath);
  fs.chmodSync(filePath, 0o600);
}

export class PersistentAccountRegistry {
  private readonly filePath: string | null;
  private accounts = new Map<string, PersistentAccountRecord>();

  constructor(filePath?: string | null) {
    this.filePath =
      filePath === undefined
        ? path.resolve(process.cwd(), 'workspace', 'persistent_accounts.json')
        : filePath;
    this.loadFromDisk();
  }

  private makeKey(provider: AccountAuthProvider, email: string | null, githubLogin: string | null, name: string): string {
    const normEmail = email?.trim().toLowerCase() || '';
    const normGh = githubLogin?.trim().toLowerCase() || '';
    const normName = name.trim().toLowerCase();
    const idSeed = `${provider}:${normEmail || normGh || normName}`;
    return `acct_${sha256Hex(idSeed).slice(0, 16)}`;
  }

  private loadFromDisk(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) return;
    const st = fs.lstatSync(this.filePath);
    if (st.isSymbolicLink() || !st.isFile()) {
      throw new Error(`Unsafe persistent accounts file: ${path.basename(this.filePath)}`);
    }
    if ((st.mode & 0o022) !== 0) {
      throw new Error(`Insecure permissions on persistent accounts file: ${path.basename(this.filePath)}`);
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as PersistedAccountsFile;
      if (parsed && Array.isArray(parsed.accounts)) {
        for (const acct of parsed.accounts) {
          if (acct && typeof acct.accountId === 'string') {
            this.accounts.set(acct.accountId, acct);
          }
        }
      }
    } catch {
      // ignore corrupt partial file
    }
  }

  private persist(): void {
    if (!this.filePath) return;
    const payload: PersistedAccountsFile = {
      schema: 'gaia.persistent-accounts/v1',
      updatedAt: new Date().toISOString(),
      accounts: this.listAccounts(),
    };
    writePrivateJsonAtomic(this.filePath, payload);
  }

  public recordVerifiedAccount(input: {
    name: string;
    email?: string | null;
    githubLogin?: string | null;
    provider: AccountAuthProvider;
    avatarUrl?: string | null;
    verifiedViaHttps: boolean;
    verificationEndpoint?: string | null;
    scopes?: string[];
  }): PersistentAccountRecord {
    const cleanName = input.name.trim().slice(0, 120) || 'Verified Operator';
    const cleanEmail = input.email ? input.email.trim().toLowerCase().slice(0, 160) : null;
    const cleanGh = input.githubLogin ? input.githubLogin.trim().slice(0, 80) : null;
    const accountId = this.makeKey(input.provider, cleanEmail, cleanGh, cleanName);
    const nowIso = new Date().toISOString();
    const existing = this.accounts.get(accountId);

    const record: PersistentAccountRecord = {
      accountId,
      name: cleanName,
      email: cleanEmail,
      githubLogin: cleanGh,
      provider: input.provider,
      avatarUrl:
        input.avatarUrl && /^https:\/\//i.test(input.avatarUrl)
          ? input.avatarUrl.slice(0, 300)
          : existing?.avatarUrl ?? null,
      verifiedViaHttps: Boolean(input.verifiedViaHttps),
      verificationEndpoint: (input.verificationEndpoint || '').slice(0, 200),
      fullSystemAuthorized: true,
      scopes: Array.from(new Set([...(existing?.scopes ?? []), ...(input.scopes ?? ['full-system'])])),
      firstSeenAt: existing?.firstSeenAt ?? nowIso,
      lastAuthenticatedAt: nowIso,
      authCount: (existing?.authCount ?? 0) + 1,
    };

    this.accounts.set(accountId, record);
    this.persist();
    return record;
  }

  public listAccounts(): PersistentAccountRecord[] {
    return Array.from(this.accounts.values()).sort((a, b) =>
      b.lastAuthenticatedAt.localeCompare(a.lastAuthenticatedAt)
    );
  }

  public getAccountById(accountId: string): PersistentAccountRecord | null {
    return this.accounts.get(accountId) ?? null;
  }
}

export const persistentAccountRegistry = new PersistentAccountRegistry();

// ---------------------------------------------------------------------------
// Real Allowlisted HTTPS Verification Helpers (GitHub & Google)
// ---------------------------------------------------------------------------

export async function verifyGithubHttpsConnection(options?: {
  accessToken?: string | null;
  handle?: string | null;
}): Promise<{
  ok: boolean;
  endpoint: string;
  httpStatus: number;
  tlsVerified: boolean;
  authenticated: boolean;
  rateLimitRemaining: string | null;
  login?: string;
  name?: string;
  publicRepos?: number;
  zen?: string;
  checkedAt: string;
  error?: string;
}> {
  const checkedAt = new Date().toISOString();
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GAIA-NEXUS-XTerm-Router/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = options?.accessToken?.trim() || process.env['GITHUB_TOKEN']?.trim() || '';
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let endpoint = 'https://api.github.com/zen';
  if (token) {
    endpoint = 'https://api.github.com/user';
  } else if (options?.handle && /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(options.handle.trim())) {
    endpoint = `https://api.github.com/users/${encodeURIComponent(options.handle.trim())}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(endpoint, { method: 'GET', headers, signal: controller.signal });
    const rateLimitRemaining = resp.headers.get('x-ratelimit-remaining');
    if (endpoint.endsWith('/zen')) {
      const zen = (await resp.text()).trim();
      return {
        ok: resp.ok,
        endpoint,
        httpStatus: resp.status,
        tlsVerified: endpoint.startsWith('https://') && resp.ok,
        authenticated: false,
        rateLimitRemaining,
        zen,
        checkedAt,
        error: resp.ok ? undefined : `GitHub returned HTTP ${resp.status}`,
      };
    }
    const data = (await resp.json()) as {
      login?: string;
      name?: string;
      public_repos?: number;
      message?: string;
    };
    return {
      ok: resp.ok,
      endpoint,
      httpStatus: resp.status,
      tlsVerified: endpoint.startsWith('https://') && resp.ok,
      authenticated: Boolean(token && resp.ok),
      rateLimitRemaining,
      login: data.login,
      name: data.name || data.login,
      publicRepos: typeof data.public_repos === 'number' ? data.public_repos : undefined,
      checkedAt,
      error: resp.ok ? undefined : data.message || `GitHub returned HTTP ${resp.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      endpoint,
      httpStatus: 0,
      tlsVerified: false,
      authenticated: false,
      rateLimitRemaining: null,
      checkedAt,
      error: err instanceof Error ? err.message : 'GitHub HTTPS verification failed',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyGoogleHttpsEndpoints(accessToken?: string | null): Promise<{
  ok: boolean;
  endpoint: string;
  httpStatus: number;
  tlsVerified: boolean;
  email?: string;
  name?: string;
  avatarUrl?: string;
  checkedAt: string;
  error?: string;
}> {
  const checkedAt = new Date().toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    if (!accessToken?.trim()) {
      const endpoint = 'https://www.googleapis.com/oauth2/v3/certs';
      const resp = await fetch(endpoint, { method: 'GET', signal: controller.signal });
      return {
        ok: resp.ok,
        endpoint,
        httpStatus: resp.status,
        tlsVerified: resp.ok,
        checkedAt,
        error: resp.ok ? undefined : `Google OAuth certs endpoint returned HTTP ${resp.status}`,
      };
    }

    const tok = accessToken.trim();
    const tiEndpoint = `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(tok)}`;
    const tiResp = await fetch(tiEndpoint, { method: 'GET', signal: controller.signal });
    if (!tiResp.ok) {
      return {
        ok: false,
        endpoint: 'https://www.googleapis.com/oauth2/v3/tokeninfo',
        httpStatus: tiResp.status,
        tlsVerified: true,
        checkedAt,
        error: `Google tokeninfo rejected token (HTTP ${tiResp.status})`,
      };
    }
    const tiJson = (await tiResp.json()) as { email?: string; sub?: string };
    let email = String(tiJson.email || '').trim();
    let name = email || 'Google Account';
    let avatarUrl: string | undefined;

    const uiResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tok}` },
      signal: controller.signal,
    });
    if (uiResp.ok) {
      const uiJson = (await uiResp.json()) as { email?: string; name?: string; picture?: string };
      if (uiJson.email) email = uiJson.email.trim();
      if (uiJson.name) name = uiJson.name.trim();
      if (uiJson.picture) avatarUrl = uiJson.picture.trim();
    }

    if (!email) {
      return {
        ok: false,
        endpoint: 'https://www.googleapis.com/oauth2/v3/userinfo',
        httpStatus: 401,
        tlsVerified: true,
        checkedAt,
        error: 'Google token verified but no email claim was present.',
      };
    }

    return {
      ok: true,
      endpoint: 'https://www.googleapis.com/oauth2/v3/tokeninfo',
      httpStatus: 200,
      tlsVerified: true,
      email,
      name,
      avatarUrl,
      checkedAt,
    };
  } catch (err) {
    return {
      ok: false,
      endpoint: 'https://www.googleapis.com/oauth2/v3/tokeninfo',
      httpStatus: 0,
      tlsVerified: false,
      checkedAt,
      error: err instanceof Error ? err.message : 'Google HTTPS verification failed',
    };
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================================
// Persistent Disk-Backed User Login Session Store (Survives Refresh & Restart)
// ============================================================================
// Security invariant: ONLY SHA-256 digests of opaque session tokens and non-secret
// verified user profile metadata are written to `workspace/persistent_sessions.json` (0600).
// Plaintext OAuth access tokens and raw session tokens are NEVER written to disk.

export const PERSISTENT_USER_SESSION_COOKIE = 'gaia_persistent_uid';
const PERSISTENT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PERSISTENT_SESSIONS_FILE = path.resolve(process.cwd(), 'workspace', 'persistent_sessions.json');

export interface PersistentUserSessionRecord {
  sessionId: string;
  tokenSha256: string;
  accountId: string;
  name: string;
  email: string | null;
  githubLogin: string | null;
  provider: AccountAuthProvider;
  avatarUrl: string | null;
  verifiedViaHttps: boolean;
  scopes: string[];
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

interface PersistentSessionsDiskFile {
  schema: 'gaia.persistent-user-sessions/v1';
  updatedAt: string;
  sessions: PersistentUserSessionRecord[];
}

function loadPersistentSessionsFromDisk(): Map<string, PersistentUserSessionRecord> {
  const map = new Map<string, PersistentUserSessionRecord>();
  try {
    if (!fs.existsSync(PERSISTENT_SESSIONS_FILE)) return map;
    const raw = fs.readFileSync(PERSISTENT_SESSIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistentSessionsDiskFile>;
    const now = Date.now();
    if (Array.isArray(parsed.sessions)) {
      for (const s of parsed.sessions) {
        if (!s || typeof s.tokenSha256 !== 'string' || typeof s.accountId !== 'string') continue;
        if (Date.parse(s.expiresAt) <= now) continue;
        map.set(s.tokenSha256, s);
      }
    }
  } catch {
    // start clean if file unreadable
  }
  return map;
}

const persistentSessionsMap = loadPersistentSessionsFromDisk();

function savePersistentSessionsToDisk(): void {
  try {
    const dir = path.dirname(PERSISTENT_SESSIONS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const now = Date.now();
    const active: PersistentUserSessionRecord[] = [];
    for (const [k, s] of persistentSessionsMap.entries()) {
      if (Date.parse(s.expiresAt) <= now) {
        persistentSessionsMap.delete(k);
      } else {
        active.push(s);
      }
    }
    const payload: PersistentSessionsDiskFile = {
      schema: 'gaia.persistent-user-sessions/v1',
      updatedAt: new Date().toISOString(),
      sessions: active.slice(-200),
    };
    const tmp = `${PERSISTENT_SESSIONS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, PERSISTENT_SESSIONS_FILE);
    try { fs.chmodSync(PERSISTENT_SESSIONS_FILE, 0o600); } catch {}
  } catch {
    // non-fatal
  }
}

export function createPersistentUserSession(account: {
  accountId: string;
  name: string;
  email?: string | null;
  githubLogin?: string | null;
  provider: AccountAuthProvider;
  avatarUrl?: string | null;
  verifiedViaHttps?: boolean;
  scopes?: string[];
}): { rawSessionToken: string; record: PersistentUserSessionRecord } {
  const rawSessionToken = crypto.randomBytes(32).toString('hex');
  const tokenSha256 = sha256Hex(rawSessionToken);
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + PERSISTENT_SESSION_TTL_MS).toISOString();
  const record: PersistentUserSessionRecord = {
    sessionId: `ps_${crypto.randomBytes(8).toString('hex')}`,
    tokenSha256,
    accountId: account.accountId,
    name: account.name,
    email: account.email ?? null,
    githubLogin: account.githubLogin ?? null,
    provider: account.provider,
    avatarUrl: account.avatarUrl ?? null,
    verifiedViaHttps: Boolean(account.verifiedViaHttps),
    scopes: Array.isArray(account.scopes) ? account.scopes.slice(0, 24) : [],
    createdAt: nowIso,
    lastSeenAt: nowIso,
    expiresAt: expiresIso,
  };
  persistentSessionsMap.set(tokenSha256, record);
  savePersistentSessionsToDisk();
  return { rawSessionToken, record };
}

export function resolvePersistentUserSession(rawSessionToken: string | undefined): PersistentUserSessionRecord | null {
  if (!rawSessionToken || rawSessionToken.length < 32 || rawSessionToken.length > 256) return null;
  const candidateDigest = sha256Hex(rawSessionToken.trim());
  const rec = persistentSessionsMap.get(candidateDigest);
  if (!rec) return null;
  if (Date.parse(rec.expiresAt) <= Date.now()) {
    persistentSessionsMap.delete(candidateDigest);
    savePersistentSessionsToDisk();
    return null;
  }
  const a = Buffer.from(rec.tokenSha256, 'hex');
  const b = Buffer.from(candidateDigest, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  rec.lastSeenAt = new Date().toISOString();
  return rec;
}

export function revokePersistentUserSession(rawSessionToken: string | undefined): boolean {
  if (!rawSessionToken) return false;
  const digest = sha256Hex(rawSessionToken.trim());
  const deleted = persistentSessionsMap.delete(digest);
  if (deleted) savePersistentSessionsToDisk();
  return deleted;
}

export function listActivePersistentSessions(): Array<Omit<PersistentUserSessionRecord, 'tokenSha256'>> {
  const now = Date.now();
  const out: Array<Omit<PersistentUserSessionRecord, 'tokenSha256'>> = [];
  for (const s of persistentSessionsMap.values()) {
    if (Date.parse(s.expiresAt) > now) {
      const { tokenSha256: _hidden, ...pub } = s;
      out.push(pub);
    }
  }
  return out;
}

export function buildPersistentSessionCookieHeader(rawSessionToken: string, clear = false): string {
  if (clear) {
    return `${PERSISTENT_USER_SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`;
  }
  return `${PERSISTENT_USER_SESSION_COOKIE}=${encodeURIComponent(rawSessionToken)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${Math.floor(PERSISTENT_SESSION_TTL_MS / 1000)}`;
}

