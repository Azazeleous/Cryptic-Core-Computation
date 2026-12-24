/**
 * Server-Side Verified GitHub REST API Client & Cache
 *
 * Strictly allowlists https://api.github.com and regex-validates owner, repo, and paths.
 * Uses optional server-side process.env.GITHUB_TOKEN when configured.
 */

import {
  classifyGithubRepoCapability,
  GithubAccountResolution,
  IntegratedGithubRepo,
  isValidGithubOwner,
  isValidGithubRepo,
  sanitizeGithubContentPath,
  TARGET_GITHUB_HANDLES,
  VERIFIED_ALIAS_MAP,
} from './githubValidation.ts';

interface CachedRepoEntry {
  fetchedAt: number;
  accounts: GithubAccountResolution[];
  repos: IntegratedGithubRepo[];
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const repoCache = new Map<string, CachedRepoEntry>();

function buildGithubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'HyperTerminal-Nexus-OS/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchUserReposFromApi(handle: string): Promise<{
  status: number;
  rawRepos: any[];
  error?: string;
}> {
  const url = `https://api.github.com/users/${encodeURIComponent(handle)}/repos?per_page=100&sort=updated`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: buildGithubHeaders(),
    });
    if (!resp.ok) {
      return { status: resp.status, rawRepos: [], error: `GitHub returned HTTP ${resp.status}` };
    }
    const data = await resp.json();
    return { status: resp.status, rawRepos: Array.isArray(data) ? data : [] };
  } catch (err: any) {
    return { status: 502, rawRepos: [], error: err?.message || 'GitHub network error' };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchIntegratedGithubRepos(
  requestedUsers: string[] = [...TARGET_GITHUB_HANDLES],
  forceRefresh = false
): Promise<{
  ok: boolean;
  syncedAt: string;
  accounts: GithubAccountResolution[];
  repos: IntegratedGithubRepo[];
  cached: boolean;
}> {
  const normalizedUsers = requestedUsers
    .map((u) => u.trim())
    .filter((u) => isValidGithubOwner(u));

  const targets = normalizedUsers.length > 0 ? Array.from(new Set(normalizedUsers)) : [...TARGET_GITHUB_HANDLES];
  const cacheKey = targets.map((t) => t.toLowerCase()).sort().join(',');

  const cached = repoCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return {
      ok: true,
      syncedAt: new Date(cached.fetchedAt).toISOString(),
      accounts: cached.accounts,
      repos: cached.repos,
      cached: true,
    };
  }

  const accounts: GithubAccountResolution[] = [];
  const allRepos: IntegratedGithubRepo[] = [];
  const seenRepoFullNames = new Set<string>();

  for (const requestedHandle of targets) {
    const primary = await fetchUserReposFromApi(requestedHandle);
    let resolvedHandle = requestedHandle;
    let resolvedViaAlias = false;
    let finalStatus = primary.status;
    let rawList = primary.rawRepos;
    let note: string | undefined = primary.error;

    if (primary.status === 404) {
      const alias = VERIFIED_ALIAS_MAP[requestedHandle.toLowerCase()];
      if (alias && isValidGithubOwner(alias)) {
        const aliasRes = await fetchUserReposFromApi(alias);
        if (aliasRes.status === 200) {
          resolvedHandle = alias;
          resolvedViaAlias = true;
          finalStatus = aliasRes.status;
          rawList = aliasRes.rawRepos;
          note = `GitHub handle "${requestedHandle}" returned 404; resolved verified sibling account "${alias}".`;
        }
      }
    }

    accounts.push({
      requestedHandle,
      resolvedHandle,
      resolvedViaAlias,
      status: finalStatus,
      repoCount: rawList.length,
      note,
    });

    for (const r of rawList) {
      const fullName = String(r.full_name || `${resolvedHandle}/${r.name}`);
      if (seenRepoFullNames.has(fullName.toLowerCase())) continue;
      seenRepoFullNames.add(fullName.toLowerCase());

      const topics = Array.isArray(r.topics) ? r.topics.map(String) : [];
      const cap = classifyGithubRepoCapability({
        name: String(r.name || ''),
        description: r.description,
        language: r.language,
        topics,
      });

      allRepos.push({
        id: Number(r.id || 0),
        owner: resolvedHandle,
        requestedHandle,
        resolvedAliasOf: resolvedViaAlias ? requestedHandle : undefined,
        name: String(r.name || ''),
        fullName,
        description: String(r.description || ''),
        htmlUrl: String(r.html_url || `https://github.com/${fullName}`),
        homepage: typeof r.homepage === 'string' && r.homepage ? r.homepage : undefined,
        language: String(r.language || 'Polyglot'),
        stargazersCount: Number(r.stargazers_count || 0),
        forksCount: Number(r.forks_count || 0),
        defaultBranch: String(r.default_branch || 'main'),
        topics,
        updatedAt: String(r.updated_at || new Date().toISOString()),
        ...cap,
      });
    }
  }

  allRepos.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const fetchedAt = Date.now();
  if (allRepos.length > 0) {
    repoCache.set(cacheKey, { fetchedAt, accounts, repos: allRepos });
  }

  return {
    ok: true,
    syncedAt: new Date(fetchedAt).toISOString(),
    accounts,
    repos: allRepos,
    cached: false,
  };
}

export async function fetchGithubRepoContentsFromApi(
  owner: string,
  repo: string,
  rawPath: string = ''
): Promise<{
  ok: boolean;
  owner?: string;
  repo?: string;
  path?: string;
  kind?: 'dir' | 'file';
  entries?: Array<{ name: string; path: string; type: string; size: number; url: string }>;
  content?: string;
  encoding?: string;
  error?: string;
}> {
  if (!isValidGithubOwner(owner)) {
    return { ok: false, error: 'Invalid GitHub owner handle' };
  }
  if (!isValidGithubRepo(repo)) {
    return { ok: false, error: 'Invalid GitHub repository name' };
  }
  const pathCheck = sanitizeGithubContentPath(rawPath);
  if (!pathCheck.ok) {
    return { ok: false, error: pathCheck.reason || 'Invalid path' };
  }

  const encodedPath = pathCheck.path
    ? '/' + pathCheck.path.split('/').map((seg) => encodeURIComponent(seg)).join('/')
    : '';
  const url = `https://api.github.com/repos/${encodeURIComponent(owner.trim())}/${encodeURIComponent(
    repo.trim()
  )}/contents${encodedPath}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: buildGithubHeaders(),
    });
    if (!resp.ok) {
      return { ok: false, error: `GitHub contents API returned HTTP ${resp.status}` };
    }
    const payload = await resp.json();
    if (Array.isArray(payload)) {
      return {
        ok: true,
        owner,
        repo,
        path: pathCheck.path || '/',
        kind: 'dir',
        entries: payload.slice(0, 80).map((item: any) => ({
          name: String(item.name || ''),
          path: String(item.path || ''),
          type: String(item.type || 'file'),
          size: Number(item.size || 0),
          url: String(item.html_url || ''),
        })),
      };
    }

    let decoded = '';
    if (payload && typeof payload.content === 'string' && payload.encoding === 'base64') {
      decoded = Buffer.from(payload.content.replace(/\n/g, ''), 'base64').toString('utf8').slice(0, 32 * 1024);
    }

    return {
      ok: true,
      owner,
      repo,
      path: String(payload?.path || pathCheck.path),
      kind: 'file',
      content: decoded,
      encoding: 'utf-8',
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to read GitHub repo contents' };
  } finally {
    clearTimeout(timer);
  }
}
