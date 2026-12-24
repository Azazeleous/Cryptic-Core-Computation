/**
 * GitHub Identity Validation, Safety Guards & Capability Mapping
 *
 * Pure module usable in both Node/Express routes and browser UI/CLI services.
 */

export const TARGET_GITHUB_HANDLES = ['machackabook', 'Azazeleousm'] as const;
export const VERIFIED_ALIAS_MAP: Record<string, string> = {
  azazeleousm: 'Azazeleous',
};

const GITHUB_OWNER_RE = /^[a-zA-Z0-9-]{1,39}$/;
const GITHUB_REPO_RE = /^[a-zA-Z0-9._-]{1,100}$/;

export function isValidGithubOwner(owner: string): boolean {
  return typeof owner === 'string' && GITHUB_OWNER_RE.test(owner.trim());
}

export function isValidGithubRepo(repo: string): boolean {
  if (typeof repo !== 'string') return false;
  const trimmed = repo.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') return false;
  return GITHUB_REPO_RE.test(trimmed);
}

export function sanitizeGithubContentPath(rawPath: string = ''): { ok: boolean; path: string; reason?: string } {
  if (typeof rawPath !== 'string') return { ok: false, path: '', reason: 'Path must be a string' };
  const cleaned = rawPath.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (cleaned.includes('\0')) return { ok: false, path: '', reason: 'Null byte rejected' };
  if (cleaned.split('/').some((seg) => seg === '..')) {
    return { ok: false, path: '', reason: 'Parent traversal rejected' };
  }
  if (cleaned.length > 240) return { ok: false, path: '', reason: 'Path exceeds length limit' };
  return { ok: true, path: cleaned };
}

export interface IntegratedGithubRepo {
  id: number;
  owner: string;
  requestedHandle: string;
  resolvedAliasOf?: string;
  name: string;
  fullName: string;
  description: string;
  htmlUrl: string;
  homepage?: string;
  language: string;
  stargazersCount: number;
  forksCount: number;
  defaultBranch: string;
  topics: string[];
  updatedAt: string;
  capabilityDomain:
    | 'visual_engine'
    | 'ai_orchestrator'
    | 'security_ledger'
    | 'os_kernel'
    | 'spatial_tools'
    | 'utility';
  recommendedTopology: string;
  recommendedSentiment: string;
}

export interface GithubAccountResolution {
  requestedHandle: string;
  resolvedHandle: string;
  resolvedViaAlias: boolean;
  status: number;
  repoCount: number;
  note?: string;
}

export function classifyGithubRepoCapability(repo: {
  name: string;
  description?: string | null;
  language?: string | null;
  topics?: string[];
}): {
  capabilityDomain: IntegratedGithubRepo['capabilityDomain'];
  recommendedTopology: string;
  recommendedSentiment: string;
} {
  const hay = `${repo.name} ${repo.description || ''} ${(repo.topics || []).join(' ')} ${repo.language || ''}`.toLowerCase();

  if (/(crypt|ledger|provenance|enigma|mint|defi|ncbre|beacon)/.test(hay)) {
    return {
      capabilityDomain: 'security_ledger',
      recommendedTopology: 'singularity',
      recommendedSentiment: 'cyberpunk',
    };
  }
  if (/(gemini|gaia|oracle|sentience|seraphim|hive|omni|scribe|\bai\b|neural)/.test(hay)) {
    return {
      capabilityDomain: 'ai_orchestrator',
      recommendedTopology: 'neural',
      recommendedSentiment: 'analytical',
    };
  }
  if (/(visual|mandel|studio|space|cloud|atlas|pearl|avatar|3d|shader|\bgraph\b)/.test(hay)) {
    return {
      capabilityDomain: 'visual_engine',
      recommendedTopology: 'mathematical_resonance',
      recommendedSentiment: 'creative',
    };
  }
  if (/(sos|terminal|kernel|\bos\b|hyperpolyglot|ethernet|core)/.test(hay)) {
    return {
      capabilityDomain: 'os_kernel',
      recommendedTopology: 'sierpinski_hypercube',
      recommendedSentiment: 'cyberpunk',
    };
  }
  if (/(hamiltonian|discovery|access|screen|geocore|golf)/.test(hay)) {
    return {
      capabilityDomain: 'spatial_tools',
      recommendedTopology: 'galaxy',
      recommendedSentiment: 'cosmic',
    };
  }
  return {
    capabilityDomain: 'utility',
    recommendedTopology: 'torus',
    recommendedSentiment: 'analytical',
  };
}
