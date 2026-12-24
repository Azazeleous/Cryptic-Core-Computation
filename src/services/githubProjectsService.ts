/**
 * Live GitHub Projects Integration (@machackabook & @Azazeleousm / @Azazeleous)
 *
 * Fetches real public repository metadata & source files through the backend
 * `/api/github/*` routes, mounts interactive `/mnt/github/<owner>/<repo>/` trees
 * inside VFS, and surfaces repo launch/inspect actions for CLI, UI, and Gemini.
 */

import { vfs } from './vfsService';
import {
  GithubAccountResolution,
  IntegratedGithubRepo,
  TARGET_GITHUB_HANDLES,
} from './githubValidation';
import { EnvironmentState, SentimentType, TopologyType } from '../types';

export interface GithubIntegrationSnapshot {
  syncedAt: string;
  accounts: GithubAccountResolution[];
  repos: IntegratedGithubRepo[];
  mountedCount: number;
  error: string | null;
}

const LOCAL_GITHUB_CACHE_KEY = 'hyperterminal_github_projects_cache_v1';

class GithubProjectsService {
  private snapshot: GithubIntegrationSnapshot = {
    syncedAt: '',
    accounts: [],
    repos: [],
    mountedCount: 0,
    error: null,
  };
  private inflight: Promise<GithubIntegrationSnapshot> | null = null;
  private listeners: Set<(snap: GithubIntegrationSnapshot) => void> = new Set();

  constructor() {
    this.hydrateLocalCache();
  }

  private hydrateLocalCache() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(LOCAL_GITHUB_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.repos)) {
          this.snapshot = {
            syncedAt: parsed.syncedAt || '',
            accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
            repos: parsed.repos,
            mountedCount: Number(parsed.mountedCount || 0),
            error: null,
          };
        }
      }
    } catch {
      // non-fatal
    }
  }

  public getSnapshot(): GithubIntegrationSnapshot {
    return {
      ...this.snapshot,
      accounts: this.snapshot.accounts.map((a) => ({ ...a })),
      repos: this.snapshot.repos.slice(),
    };
  }

  public subscribe(listener: (snap: GithubIntegrationSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  private emit() {
    const snap = this.getSnapshot();
    for (const cb of this.listeners) {
      try {
        cb(snap);
      } catch {
        // non-blocking
      }
    }
  }

  public async syncRepositories(options?: {
    handles?: string[];
    forceRefresh?: boolean;
    mountVfs?: boolean;
  }): Promise<GithubIntegrationSnapshot> {
    if (!options?.forceRefresh && this.inflight) {
      return this.inflight;
    }

    const handles = (options?.handles && options.handles.length > 0
      ? options.handles
      : [...TARGET_GITHUB_HANDLES]
    ).join(',');

    const run = async (): Promise<GithubIntegrationSnapshot> => {
      try {
        const qs = new URLSearchParams({ users: handles });
        if (options?.forceRefresh) qs.set('refresh', '1');
        const res = await fetch(`/api/github/repos?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }

        const repos: IntegratedGithubRepo[] = Array.isArray(data.repos) ? data.repos : [];
        const accounts: GithubAccountResolution[] = Array.isArray(data.accounts) ? data.accounts : [];

        let mountedCount = this.snapshot.mountedCount;
        if (options?.mountVfs !== false && repos.length > 0) {
          mountedCount = this.mountReposIntoVfs(repos, accounts);
        }

        this.snapshot = {
          syncedAt: data.syncedAt || new Date().toISOString(),
          accounts,
          repos,
          mountedCount,
          error: null,
        };

        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(LOCAL_GITHUB_CACHE_KEY, JSON.stringify(this.snapshot));
          } catch {
            // ignore quota limits
          }
          window.dispatchEvent(new CustomEvent('gaia:github-synced', { detail: this.getSnapshot() }));
        }

        this.emit();
        return this.getSnapshot();
      } catch (err: any) {
        this.snapshot = {
          ...this.snapshot,
          error: err?.message || 'GitHub sync failed',
        };
        this.emit();
        return this.getSnapshot();
      } finally {
        this.inflight = null;
      }
    };

    this.inflight = run();
    return this.inflight;
  }

  public mountReposIntoVfs(
    repos: IntegratedGithubRepo[] = this.snapshot.repos,
    accounts: GithubAccountResolution[] = this.snapshot.accounts
  ): number {
    let mounted = 0;
    try {
      vfs.mkdir('/', '/mnt');
    } catch {}
    try {
      vfs.mkdir('/', '/mnt/github');
    } catch {}

    try {
      vfs.writeFile(
        '/',
        '/mnt/github/accounts.json',
        JSON.stringify(
          {
            syncedAt: new Date().toISOString(),
            requested: [...TARGET_GITHUB_HANDLES],
            accounts,
            totalRepos: repos.length,
          },
          null,
          2
        )
      );
    } catch {}

    const groupedByOwner = new Map<string, IntegratedGithubRepo[]>();
    for (const r of repos) {
      const list = groupedByOwner.get(r.owner) || [];
      list.push(r);
      groupedByOwner.set(r.owner, list);
    }

    for (const [owner, ownerRepos] of groupedByOwner.entries()) {
      const ownerDir = `/mnt/github/${owner}`;
      try {
        vfs.mkdir('/', ownerDir);
      } catch {}

      try {
        vfs.writeFile(
          '/',
          `${ownerDir}/index.json`,
          JSON.stringify(
            ownerRepos.map((r) => ({
              name: r.name,
              language: r.language,
              stars: r.stargazersCount,
              domain: r.capabilityDomain,
              topology: r.recommendedTopology,
              url: r.htmlUrl,
            })),
            null,
            2
          )
        );
      } catch {}

      for (const repo of ownerRepos.slice(0, 60)) {
        const repoDir = `${ownerDir}/${repo.name}`;
        try {
          vfs.mkdir('/', repoDir);
        } catch {}
        try {
          vfs.writeFile(
            '/',
            `${repoDir}/repo.json`,
            JSON.stringify(repo, null, 2)
          );
          vfs.writeFile(
            '/',
            `${repoDir}/README.md`,
            `# ${repo.fullName}\n\n${repo.description || 'Integrated GitHub repository.'}\n\n` +
              `- Language: ${repo.language}\n` +
              `- Stars: ${repo.stargazersCount} | Forks: ${repo.forksCount}\n` +
              `- Capability Domain: ${repo.capabilityDomain}\n` +
              `- Launch Topology: ${repo.recommendedTopology} (${repo.recommendedSentiment})\n` +
              `- URL: ${repo.htmlUrl}\n`
          );
          mounted++;
        } catch {
          // skip individual write failure
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:vfs-changed'));
    }
    return mounted;
  }

  public async fetchRepoContents(owner: string, repo: string, path = ''): Promise<{
    ok: boolean;
    kind?: 'dir' | 'file';
    entries?: Array<{ name: string; path: string; type: string; size: number; url: string }>;
    content?: string;
    encoding?: string;
    error?: string;
  }> {
    const qs = new URLSearchParams({ owner, repo });
    if (path) qs.set('path', path);
    const res = await fetch(`/api/github/repo-contents?${qs.toString()}`);
    return await res.json();
  }

  public async mountRepoTreeToVfs(
    owner: string,
    repo: string,
    subPath = ''
  ): Promise<{
    ok: boolean;
    entries: Array<{ name: string; path: string; type: string; size: number; url: string }>;
    hydratedFiles: string[];
    error?: string;
  }> {
    const cleanSub = subPath.replace(/^\/+|\/+$/g, '');
    const listing = await this.fetchRepoContents(owner, repo, cleanSub);
    if (!listing.ok || listing.kind !== 'dir' || !Array.isArray(listing.entries)) {
      return {
        ok: false,
        entries: [],
        hydratedFiles: [],
        error: listing.error || `Unable to list ${owner}/${repo}${cleanSub ? `/${cleanSub}` : ''}`,
      };
    }

    const baseDir = `/mnt/github/${owner}/${repo}${cleanSub ? `/${cleanSub}` : ''}`;
    try {
      vfs.mkdir('/', '/mnt');
    } catch {}
    try {
      vfs.mkdir('/', '/mnt/github');
    } catch {}
    try {
      vfs.mkdir('/', `/mnt/github/${owner}`);
    } catch {}
    try {
      vfs.mkdir('/', `/mnt/github/${owner}/${repo}`);
    } catch {}
    if (cleanSub) {
      let accum = `/mnt/github/${owner}/${repo}`;
      for (const seg of cleanSub.split('/')) {
        accum = `${accum}/${seg}`;
        try {
          vfs.mkdir('/', accum);
        } catch {}
      }
    }

    try {
      vfs.writeFile('/', `${baseDir}/tree.json`, JSON.stringify(listing.entries, null, 2));
    } catch {}

    for (const entry of listing.entries) {
      if (entry.type === 'dir') {
        try {
          vfs.mkdir('/', `${baseDir}/${entry.name}`);
        } catch {}
      }
    }

    const priorityFiles = new Set([
      'README.md',
      'readme.md',
      'package.json',
      'pyproject.toml',
      'Cargo.toml',
      'index.html',
      'requirements.txt',
      'metadata.json',
    ]);

    const targets = listing.entries
      .filter((e) => e.type === 'file' && (priorityFiles.has(e.name) || cleanSub !== '') && e.size <= 160_000)
      .slice(0, 4);

    const hydratedFiles: string[] = [];
    for (const item of targets) {
      try {
        const fileRes = await this.fetchRepoContents(owner, repo, item.path);
        if (fileRes.ok && fileRes.kind === 'file' && typeof fileRes.content === 'string') {
          vfs.writeFile('/', `${baseDir}/${item.name}`, fileRes.content);
          hydratedFiles.push(item.path);
        }
      } catch {
        // continue hydrating remaining files
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:vfs-changed'));
    }

    return {
      ok: true,
      entries: listing.entries,
      hydratedFiles,
    };
  }

  public findRepo(nameOrFull: string): IntegratedGithubRepo | undefined {
    const q = nameOrFull.trim().toLowerCase();
    if (!q) return undefined;
    return (
      this.snapshot.repos.find((r) => r.fullName.toLowerCase() === q) ||
      this.snapshot.repos.find((r) => r.name.toLowerCase() === q) ||
      this.snapshot.repos.find((r) => r.name.toLowerCase().includes(q))
    );
  }

  public searchRepos(query: string): IntegratedGithubRepo[] {
    const q = query.trim().toLowerCase();
    if (!q) return this.snapshot.repos.slice();
    return this.snapshot.repos.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        r.language.toLowerCase().includes(q) ||
        r.capabilityDomain.toLowerCase().includes(q) ||
        r.topics.some((t) => t.toLowerCase().includes(q))
    );
  }

  public getEnvironmentPatchForRepo(repo: IntegratedGithubRepo): Partial<EnvironmentState> {
    return {
      topology: repo.recommendedTopology as TopologyType,
      sentiment: repo.recommendedSentiment as SentimentType,
      activeSpeechTone: `Integrated · ${repo.fullName}`,
    };
  }
}

export const githubProjectsService = new GithubProjectsService();
