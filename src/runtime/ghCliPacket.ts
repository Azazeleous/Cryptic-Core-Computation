/**
 * GAIA / ADAM — Self-Sustaining `gh` CLI Source Binary Packet
 *
 * Embedded directly in the application source tree (`src/runtime/ghCliPacket.ts`).
 * Executes live GitHub REST API v3 operations strictly over HTTPS (`https://api.github.com/*`)
 * without requiring an external OS `gh` binary installation or raw shell execution.
 *
 * Security invariants:
 * - Zero secrets persisted to disk or browser storage; tokens remain in server memory only.
 * - Strict path allowlisting prevents SSRF (only `https://api.github.com/<safe-path>`).
 * - Computes a live SHA-256 integrity digest over its own source file on disk.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  persistentAccountRegistry,
  verifyGithubHttpsConnection,
  getGithubRedirectUri,
  type PersistentAccountRecord,
  type GithubUserProfile,
} from '../githubOAuthMultiUser.ts';

export const GH_CLI_PACKET_ID = 'gh';
export const GH_CLI_PACKET_VERSION = '2.67.0-gaia-source-packet';

export interface GhCliContext {
  subject: string;
  githubAccessToken?: string | null;
  onTokenAuthenticated?: (profile: GithubUserProfile, accessToken: string) => PersistentAccountRecord;
}

export interface GhCliResult {
  ok: boolean;
  stdout: string[];
  stderr: string[];
  exitCode: number;
  metadata?: Record<string, unknown>;
}

const SAFE_GH_API_PATH_RE = /^\/?[a-zA-Z0-9._\-/]+$/;
const SAFE_GH_OWNER_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const SAFE_GH_REPO_RE = /^[a-zA-Z0-9._-]{1,100}$/;

export function getGhCliSourcePath(): string {
  return fileURLToPath(import.meta.url);
}

export function getGhCliSourceIntegrity(): {
  sourcePath: string;
  sha256: string;
  sizeBytes: number;
} {
  const sourcePath = getGhCliSourcePath();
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

async function githubApiGet(
  apiPath: string,
  accessToken?: string | null,
): Promise<{ ok: boolean; status: number; data: unknown; error?: string; endpoint: string }> {
  const normalized = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  if (!SAFE_GH_API_PATH_RE.test(normalized) || normalized.includes('..') || normalized.includes('//')) {
    return {
      ok: false,
      status: 400,
      data: null,
      error: 'Invalid GitHub API path.',
      endpoint: 'https://api.github.com',
    };
  }

  const endpoint = `https://api.github.com${normalized}`;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GAIA-ADAM-gh-source-packet/2.67',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (accessToken && accessToken.trim().length >= 8) {
    headers['Authorization'] = `Bearer ${accessToken.trim()}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(endpoint, { headers, signal: controller.signal });
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }
    if (!res.ok) {
      const msg =
        parsed && typeof parsed === 'object' && 'message' in (parsed as Record<string, unknown>)
          ? String((parsed as Record<string, unknown>).message)
          : `GitHub HTTPS ${res.status}`;
      return { ok: false, status: res.status, data: parsed, error: msg, endpoint };
    }
    return { ok: true, status: res.status, data: parsed, endpoint };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'GitHub HTTPS request failed',
      endpoint,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyGithubPersonalAccessToken(token: string): Promise<{
  ok: boolean;
  httpStatus: number;
  profile?: GithubUserProfile;
  scopes: string[];
  error?: string;
}> {
  const trimmed = token.trim();
  if (trimmed.length < 16 || trimmed.length > 512) {
    return { ok: false, httpStatus: 400, scopes: [], error: 'Token length must be between 16 and 512 characters.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${trimmed}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'GAIA-ADAM-gh-source-packet/2.67',
      },
      signal: controller.signal,
    });
    const rawScopes = res.headers.get('x-oauth-scopes') || '';
    const scopes = rawScopes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (!res.ok) {
      let msg = `GitHub rejected token (HTTP ${res.status}).`;
      try {
        const body = (await res.json()) as { message?: string };
        if (body?.message) msg = `GitHub HTTP ${res.status}: ${body.message}`;
      } catch {
        // keep default message
      }
      return { ok: false, httpStatus: res.status, scopes, error: msg };
    }

    const user = (await res.json()) as {
      id?: number;
      login?: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string | null;
      html_url?: string;
    };
    if (!user?.login) {
      return { ok: false, httpStatus: 502, scopes, error: 'GitHub response missing login field.' };
    }

    let primaryEmail: string | null = user.email ?? null;
    if (!primaryEmail) {
      try {
        const emailRes = await fetch('https://api.github.com/user/emails', {
          headers: {
            Authorization: `Bearer ${trimmed}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'GAIA-ADAM-gh-source-packet/2.67',
          },
          signal: controller.signal,
        });
        if (emailRes.ok) {
          const emails = (await emailRes.json()) as Array<{ email?: string; primary?: boolean; verified?: boolean }>;
          const picked = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || emails[0];
          primaryEmail = picked?.email ?? null;
        }
      } catch {
        // email scope optional for PAT
      }
    }

    return {
      ok: true,
      httpStatus: res.status,
      scopes: scopes.length > 0 ? scopes : ['read:user'],
      profile: {
        id: Number(user.id || 0),
        login: user.login,
        name: user.name || user.login,
        email: primaryEmail,
        avatarUrl: user.avatar_url ?? null,
        htmlUrl: user.html_url || `https://github.com/${user.login}`,
      },
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 0,
      scopes: [],
      error: err instanceof Error ? err.message : 'Unable to reach https://api.github.com/user',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function executeGhCliPacket(args: string[], ctx: GhCliContext): Promise<GhCliResult> {
  const sub = (args[0] || '--help').toLowerCase();

  if (sub === '--version' || sub === '-v' || sub === 'version') {
    const integrity = getGhCliSourceIntegrity();
    return {
      ok: true,
      stdout: [
        `gh version ${GH_CLI_PACKET_VERSION}`,
        `Source packet: src/runtime/ghCliPacket.ts (${integrity.sizeBytes} bytes)`,
        `SHA-256: ${integrity.sha256.slice(0, 32)}…`,
        'Transport: Direct HTTPS (https://api.github.com)',
      ],
      stderr: [],
      exitCode: 0,
    };
  }

  if (sub === 'auth') {
    const action = (args[1] || 'status').toLowerCase();

    if (action === 'status') {
      const probe = await verifyGithubHttpsConnection({ accessToken: ctx.githubAccessToken ?? null });
      if (ctx.githubAccessToken && probe.ok && probe.authenticated && probe.login) {
        return {
          ok: true,
          stdout: [
            'github.com',
            `  ✓ Logged in to github.com account @${probe.login} (${probe.name || probe.login})`,
            `  ✓ HTTPS verification: HTTP ${probe.httpStatus} (${probe.endpoint})`,
            '  ✓ Token storage: server-side HttpOnly memory session (never written to disk)',
          ],
          stderr: [],
          exitCode: 0,
        };
      }
      return {
        ok: probe.ok,
        stdout: [
          'github.com',
          `  • HTTPS endpoint reachable: ${probe.ok ? `YES (HTTP ${probe.httpStatus})` : `NO (${probe.error || 'offline'})`}`,
          '  • Active GitHub OAuth/CLI session: NOT LOGGED IN',
          '  • Run `gh auth login` or click "GitHub Login (gh auth)" in the XTERM·GH bar.',
        ],
        stderr: [],
        exitCode: probe.ok ? 0 : 1,
      };
    }

    if (action === 'login') {
      const oauthConfigured = Boolean(
        process.env['GITHUB_CLIENT_ID']?.trim() && process.env['GITHUB_CLIENT_SECRET']?.trim(),
      );
      const redirectUri = getGithubRedirectUri('/auth/callback');
      return {
        ok: true,
        stdout: [
          'gh auth login (GAIA Embedded Source Packet)',
          oauthConfigured
            ? '  ✓ OAuth Web Flow ready: click "GitHub Login (gh auth)" to open https://github.com/login/oauth/authorize.'
            : `  • Direct Browser Login: click "GitHub Login (gh auth)" to sign in via GitHub token (or configure GITHUB_CLIENT_ID/SECRET for OAuth callback ${redirectUri}).`,
          '  • Tip: never paste tokens into shared multi-user terminal rooms; use the private HTTPS login modal/POST /api/auth/github/cli-login.',
        ],
        stderr: [],
        exitCode: 0,
      };
    }

    if (action === 'logout') {
      return {
        ok: true,
        stdout: ['Use the "Disconnect GitHub" button (POST /api/auth/github/logout) to clear your HttpOnly GitHub session cookie.'],
        stderr: [],
        exitCode: 0,
      };
    }
  }

  if (sub === 'verify') {
    const handle = args[1] && SAFE_GH_OWNER_RE.test(args[1]) ? args[1] : undefined;
    const probe = await verifyGithubHttpsConnection({
      accessToken: ctx.githubAccessToken ?? null,
      handle,
    });
    if (!probe.ok) {
      return {
        ok: false,
        stdout: [],
        stderr: [`gh verify failed (${probe.endpoint}): ${probe.error || `HTTP ${probe.httpStatus}`}`],
        exitCode: 1,
      };
    }
    return {
      ok: true,
      stdout: [
        `GitHub HTTPS verified: ${probe.endpoint} (HTTP ${probe.httpStatus})`,
        probe.login
          ? `  Account: @${probe.login} (${probe.name || probe.login}) · repos=${probe.publicRepos ?? '?'}`
          : `  Authenticated: ${probe.authenticated ? 'YES' : 'PUBLIC_HTTPS_PROBE'}${probe.zen ? ` · Zen: "${probe.zen}"` : ''}`,
      ],
      stderr: [],
      exitCode: 0,
    };
  }

  if (sub === 'repo' || sub === 'repos') {
    const repoAction = sub === 'repos' ? 'list' : (args[1] || 'list').toLowerCase();

    if (repoAction === 'list' || repoAction === 'ls') {
      const explicitOwner = sub === 'repos' ? args[1] : args[2];
      let apiPath = '/user/repos?per_page=10&sort=updated';
      if (explicitOwner) {
        if (!SAFE_GH_OWNER_RE.test(explicitOwner)) {
          return { ok: false, stdout: [], stderr: [`Invalid GitHub username '${explicitOwner}'.`], exitCode: 1 };
        }
        apiPath = `/users/${explicitOwner}/repos?per_page=10&sort=updated`;
      } else if (!ctx.githubAccessToken) {
        return {
          ok: false,
          stdout: [],
          stderr: ['Not logged in to GitHub. Run `gh repo list <username>` or sign in via "GitHub Login (gh auth)".'],
          exitCode: 1,
        };
      }
      const res = await githubApiGet(apiPath.split('?')[0], ctx.githubAccessToken);
      if (!res.ok || !Array.isArray(res.data)) {
        return { ok: false, stdout: [], stderr: [res.error || `GitHub HTTP ${res.status}`], exitCode: 1 };
      }
      const repos = res.data.slice(0, 10) as Array<{
        full_name?: string;
        private?: boolean;
        stargazers_count?: number;
        language?: string | null;
      }>;
      if (repos.length === 0) {
        return { ok: true, stdout: ['No repositories returned from GitHub HTTPS API.'], stderr: [], exitCode: 0 };
      }
      return {
        ok: true,
        stdout: [
          `GitHub Repositories (${res.endpoint}):`,
          ...repos.map(
            (r) =>
              `  • ${r.full_name} [${r.private ? 'private' : 'public'}] ★${r.stargazers_count ?? 0} ${r.language || ''}`.trimEnd(),
          ),
        ],
        stderr: [],
        exitCode: 0,
      };
    }

    if (repoAction === 'view') {
      const slug = args[2] || '';
      const [owner, repo] = slug.split('/');
      if (!owner || !repo || !SAFE_GH_OWNER_RE.test(owner) || !SAFE_GH_REPO_RE.test(repo)) {
        return { ok: false, stdout: [], stderr: ['Usage: gh repo view <owner>/<repo>'], exitCode: 1 };
      }
      const res = await githubApiGet(`/repos/${owner}/${repo}`, ctx.githubAccessToken);
      if (!res.ok || !res.data || typeof res.data !== 'object') {
        return { ok: false, stdout: [], stderr: [res.error || `GitHub HTTP ${res.status}`], exitCode: 1 };
      }
      const d = res.data as Record<string, unknown>;
      return {
        ok: true,
        stdout: [
          `${String(d.full_name || slug)} (${d.private ? 'private' : 'public'})`,
          `  Description: ${String(d.description || 'none')}`,
          `  Default branch: ${String(d.default_branch || 'main')} · Stars: ${String(d.stargazers_count ?? 0)}`,
          `  URL: ${String(d.html_url || `https://github.com/${owner}/${repo}`)}`,
        ],
        stderr: [],
        exitCode: 0,
      };
    }
  }

  if (sub === 'api') {
    const rawPath = args[1] || '';
    if (!rawPath) {
      return { ok: false, stdout: [], stderr: ['Usage: gh api </rate_limit|/user|/users/<login>|/repos/<owner>/<repo>>'], exitCode: 1 };
    }
    const res = await githubApiGet(rawPath, ctx.githubAccessToken);
    if (!res.ok) {
      return { ok: false, stdout: [], stderr: [`gh api ${res.endpoint}: ${res.error || `HTTP ${res.status}`}`], exitCode: 1 };
    }
    const pretty = JSON.stringify(res.data, null, 2).split('\n').slice(0, 24);
    return {
      ok: true,
      stdout: [`GET ${res.endpoint} (HTTP ${res.status})`, ...pretty],
      stderr: [],
      exitCode: 0,
    };
  }

  return {
    ok: true,
    stdout: [
      `gh (${GH_CLI_PACKET_VERSION}) — Embedded GitHub CLI Source Packet`,
      '  gh --version                 Show embedded gh packet version & SHA-256',
      '  gh auth status               Verify GitHub login & live HTTPS connectivity',
      '  gh auth login                Show OAuth / direct browser login guidance',
      '  gh verify [username]         Verify https://api.github.com live over HTTPS',
      '  gh repo list [username]      List GitHub repositories via HTTPS API',
      '  gh repo view <owner>/<repo>  Inspect repository metadata via HTTPS API',
      '  gh api <path>                Perform safe GET against https://api.github.com<path>',
    ],
    stderr: [],
    exitCode: 0,
  };
}

export function getGhSavedAccountsCount(): number {
  return persistentAccountRegistry.listAccounts().filter((a) => a.provider === 'GITHUB_OAUTH').length;
}
