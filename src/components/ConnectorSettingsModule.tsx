import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitBranch,
  GraduationCap,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
  Video,
  X,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../services/firebase';
import {
  APPROVED_WORKSPACE_SCOPES,
  googleWorkspaceService,
  PendingWorkspaceMutation,
  WorkspaceAccountState,
} from '../services/googleWorkspaceService';
import {
  ConnectorDefinition,
  ConnectorId,
  WorkspaceSearchResult,
  workspaceSearchService,
} from '../services/workspaceSearchService';
import { GithubIntegrationSnapshot, githubProjectsService } from '../services/githubProjectsService';
import { IntegratedGithubRepo } from '../services/githubValidation';

interface ConnectorSettingsModuleProps {
  onClose?: () => void;
}

export const ConnectorSettingsModule: React.FC<ConnectorSettingsModuleProps> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<'connectors' | 'github' | 'search' | 'actions'>('connectors');
  const [accountState, setAccountState] = useState<WorkspaceAccountState>(() =>
    googleWorkspaceService.getAccountState()
  );
  const [connectors, setConnectors] = useState<ConnectorDefinition[]>(() =>
    workspaceSearchService.getConnectors()
  );
  const [indexStats, setIndexStats] = useState(() => workspaceSearchService.getLocalIndexStats());
  const [githubSnap, setGithubSnap] = useState<GithubIntegrationSnapshot>(() =>
    githubProjectsService.getSnapshot()
  );
  const [githubFilter, setGithubFilter] = useState('');
  const [githubLoading, setGithubLoading] = useState(false);
  const [repoExplorer, setRepoExplorer] = useState<{
    repo: IntegratedGithubRepo;
    currentPath: string;
    entries: Array<{ name: string; path: string; type: string; size: number; url: string }>;
    hydratedCount: number;
    selectedFilePath: string;
    fileContent: string;
  } | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Unified Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<WorkspaceSearchResult[]>([]);
  const [searchedSources, setSearchedSources] = useState<string[]>([]);

  // Quick Workspace Action states (all require explicit confirmation modal)
  const [mailDraft, setMailDraft] = useState({ to: 'machackabook@gmail.com', subject: '', body: '' });
  const [calDraft, setCalDraft] = useState({
    summary: '',
    startIso: new Date(Date.now() + 3600_000).toISOString().slice(0, 16),
    location: '',
  });
  const [taskDraft, setTaskDraft] = useState({ title: '', notes: '' });
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingWorkspaceMutation | null>(null);
  const [isExecutingAction, setIsExecutingAction] = useState(false);

  useEffect(() => {
    const unsubAuth = googleWorkspaceService.subscribe((next) => {
      setAccountState(next);
      setConnectors(workspaceSearchService.getConnectors());
    });
    const unsubSearch = workspaceSearchService.subscribe(() => {
      setConnectors(workspaceSearchService.getConnectors());
      setIndexStats(workspaceSearchService.getLocalIndexStats());
    });
    const unsubGithub = githubProjectsService.subscribe((snap) => {
      setGithubSnap(snap);
    });

    if (githubProjectsService.getSnapshot().repos.length === 0) {
      githubProjectsService.syncRepositories({ mountVfs: true }).catch(() => {});
    }

    if (auth.currentUser?.uid) {
      workspaceSearchService.loadConnectorConfigsFromFirestore().catch(() => {});
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unsubAuth();
      unsubSearch();
      unsubGithub();
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const handleGoogleSignIn = async () => {
    setStatusMessage(null);
    setIsSyncing(true);
    try {
      const res = await googleWorkspaceService.signInWithGoogle();
      setStatusMessage(
        `Signed in as ${res.email || 'Google Account'}. Syncing Workspace & Firestore index...`
      );
      const sync = await workspaceSearchService.syncWorkspaceToFirestore();
      setStatusMessage(
        `Connected (${res.email}) · Synced ${sync.syncedSources.length} connectors (${sync.indexedCount} items indexed${
          sync.firestoreWritten > 0 ? `, ${sync.firestoreWritten} written to Firestore` : ''
        }).`
      );
    } catch (err: any) {
      setStatusMessage(`Auth error: ${err?.message || 'Google Sign-In failed'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSignOut = async () => {
    await googleWorkspaceService.signOutGoogle();
    setStatusMessage('Signed out of Google Workspace. In-memory OAuth token cleared.');
  };

  const handleSyncAll = async () => {
    setIsSyncing(true);
    setStatusMessage(null);
    try {
      const sync = await workspaceSearchService.syncWorkspaceToFirestore();
      setStatusMessage(
        `Synced ${sync.syncedSources.length} active sources (${sync.indexedCount} records indexed${
          sync.firestoreWritten > 0 ? `, ${sync.firestoreWritten} persisted to Firestore DB` : ''
        }).${sync.errors.length ? ` Notices: ${sync.errors.join(' | ')}` : ''}`
      );
    } catch (err: any) {
      setStatusMessage(`Sync error: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleToggleConnector = async (connector: ConnectorDefinition) => {
    const nextEnabled = !connector.enabled;
    await workspaceSearchService.setConnectorEnabled(connector.connectorId, nextEnabled);

    const uid = auth.currentUser?.uid;
    if (uid && connector.connectorId === 'google_vault') {
      const path = `userStates/${uid}/vaultConfigs/default`;
      try {
        await setDoc(doc(db, 'userStates', uid, 'vaultConfigs', 'default'), {
          userId: uid,
          enabled: nextEnabled,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    } else if (uid && connector.connectorId === 'wayback_archive') {
      const path = `userStates/${uid}/waybackConfigs/default`;
      try {
        await setDoc(doc(db, 'userStates', uid, 'waybackConfigs', 'default'), {
          userId: uid,
          enabled: nextEnabled,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }
  };

  const handleRunSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSearching(true);
    setStatusMessage(null);
    try {
      const res = await workspaceSearchService.unifiedSearch(searchQuery);
      setSearchResults(res.results);
      setSearchedSources(res.searchedSources);
      if (res.errors.length > 0) {
        setStatusMessage(`Partial search notices: ${res.errors.join(' · ')}`);
      }
    } catch (err: any) {
      setStatusMessage(`Search failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsSearching(false);
    }
  };

  const handleOpenInCli = (command: string) => {
    window.dispatchEvent(new CustomEvent('gaia:execute-cli-command', { detail: { command } }));
  };

  const handleSyncGithub = async (forceRefresh = true) => {
    setGithubLoading(true);
    setStatusMessage(null);
    try {
      const next = await githubProjectsService.syncRepositories({ forceRefresh, mountVfs: true });
      setStatusMessage(
        next.error
          ? `GitHub Sync Notice: ${next.error}`
          : `Synced ${next.repos.length} repositories (${next.mountedCount} mounted under /mnt/github/).`
      );
    } finally {
      setGithubLoading(false);
    }
  };

  const handleOpenRepoDir = async (repo: IntegratedGithubRepo, subPath = '') => {
    setGithubLoading(true);
    try {
      const mounted = await githubProjectsService.mountRepoTreeToVfs(repo.owner, repo.name, subPath);
      if (!mounted.ok) {
        setStatusMessage(mounted.error || `Unable to inspect ${repo.fullName}`);
        return;
      }
      let fileContent = '';
      let selectedFilePath = '';
      const readmeEntry = mounted.entries.find(
        (e) => e.type === 'file' && e.name.toLowerCase() === 'readme.md'
      );
      const fallbackFile = readmeEntry || mounted.entries.find((e) => e.type === 'file');
      if (fallbackFile) {
        const fRes = await githubProjectsService.fetchRepoContents(repo.owner, repo.name, fallbackFile.path);
        if (fRes.ok && typeof fRes.content === 'string') {
          fileContent = fRes.content;
          selectedFilePath = fallbackFile.path;
        }
      }
      setRepoExplorer({
        repo,
        currentPath: subPath,
        entries: mounted.entries,
        hydratedCount: mounted.hydratedFiles.length,
        selectedFilePath,
        fileContent:
          fileContent ||
          `Mounted ${mounted.entries.length} entries (${mounted.hydratedFiles.length} file(s) synced) into /mnt/github/${repo.owner}/${repo.name}${subPath ? `/${subPath}` : ''}. Select any file to view its source.`,
      });
    } finally {
      setGithubLoading(false);
    }
  };

  const handleOpenRepoFile = async (filePath: string) => {
    if (!repoExplorer) return;
    setGithubLoading(true);
    try {
      const res = await githubProjectsService.fetchRepoContents(
        repoExplorer.repo.owner,
        repoExplorer.repo.name,
        filePath
      );
      if (res.ok && res.kind === 'file' && typeof res.content === 'string') {
        setRepoExplorer((prev) =>
          prev
            ? {
                ...prev,
                selectedFilePath: filePath,
                fileContent: res.content || '',
              }
            : null
        );
      } else {
        setStatusMessage(res.error || `Unable to read ${filePath}`);
      }
    } finally {
      setGithubLoading(false);
    }
  };

  const handleLaunchRepoVisual = (repo: IntegratedGithubRepo) => {
    const patch = githubProjectsService.getEnvironmentPatchForRepo(repo);
    window.dispatchEvent(new CustomEvent('gaia:apply-env-patch', { detail: patch }));
    setStatusMessage(
      `Integrated ${repo.fullName} into live environment (${repo.recommendedTopology} · ${repo.recommendedSentiment}).`
    );
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirmation) return;
    setIsExecutingAction(true);
    setStatusMessage(null);
    try {
      if (pendingConfirmation.type === 'gmail_send') {
        await googleWorkspaceService.sendGmailMessage(
          pendingConfirmation.payload as { to: string; subject: string; body: string },
          { userConfirmed: true }
        );
        setStatusMessage(`Gmail message dispatched to ${pendingConfirmation.payload.to}.`);
        setMailDraft({ to: 'machackabook@gmail.com', subject: '', body: '' });
      } else if (pendingConfirmation.type === 'calendar_create') {
        const created = await googleWorkspaceService.createCalendarEvent(
          pendingConfirmation.payload as { summary: string; startIso: string; location?: string },
          { userConfirmed: true }
        );
        setStatusMessage(`Calendar event created: ${created.summary}.`);
        setCalDraft({
          summary: '',
          startIso: new Date(Date.now() + 3600_000).toISOString().slice(0, 16),
          location: '',
        });
      } else if (pendingConfirmation.type === 'task_create') {
        const created = await googleWorkspaceService.createTask(
          pendingConfirmation.payload as { title: string; notes?: string },
          { userConfirmed: true }
        );
        setStatusMessage(`Google Task added: ${created.title}.`);
        setTaskDraft({ title: '', notes: '' });
      }
      setPendingConfirmation(null);
    } catch (err: any) {
      setStatusMessage(`Action error: ${err?.message || 'Failed to execute Workspace action'}`);
    } finally {
      setIsExecutingAction(false);
    }
  };

  const getConnectorIcon = (id: ConnectorId) => {
    switch (id) {
      case 'google_drive':
        return <FolderOpen className="w-4 h-4 text-sky-400" />;
      case 'gmail':
        return <Mail className="w-4 h-4 text-rose-400" />;
      case 'google_calendar':
        return <Calendar className="w-4 h-4 text-emerald-400" />;
      case 'google_contacts':
        return <Users className="w-4 h-4 text-amber-300" />;
      case 'google_tasks':
        return <CheckCircle2 className="w-4 h-4 text-cyan-400" />;
      case 'google_docs':
        return <FileText className="w-4 h-4 text-blue-400" />;
      case 'google_sheets':
        return <FileSpreadsheet className="w-4 h-4 text-emerald-400" />;
      case 'google_classroom':
        return <GraduationCap className="w-4 h-4 text-lime-400" />;
      case 'youtube':
        return <Video className="w-4 h-4 text-red-400" />;
      case 'firebase_firestore':
        return <Database className="w-4 h-4 text-amber-400" />;
      case 'github_sync':
        return <GitBranch className="w-4 h-4 text-cyan-300" />;
      default:
        return <KeyRound className="w-4 h-4 text-purple-300" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/88">
      <div className="relative w-full max-w-5xl h-[82vh] bg-[#040b16] border border-cyan-500/35 rounded-2xl shadow-[0_0_60px_rgba(6,182,212,0.2)] flex flex-col overflow-hidden text-cyan-100 font-mono">
        {/* Header */}
        <div className="px-6 py-4 border-b border-cyan-900/60 bg-[#071326] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-950 border border-cyan-500/40 text-cyan-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-wide">
                PERSONAL ACCOUNT &amp; WORKSPACE CONNECTORS HUB
              </h2>
              <p className="text-xs text-cyan-400/80">
                {accountState.hasOAuthToken
                  ? `Connected: ${accountState.email || accountState.targetHint} (${APPROVED_WORKSPACE_SCOPES.length} Workspace Scopes Active)`
                  : `Target Account: ${accountState.targetHint} · Firestore DB Ready`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {!accountState.hasOAuthToken ? (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSyncing}
                className="gsi-material-button inline-flex items-center gap-2.5 px-4 py-2 rounded-lg bg-white hover:bg-zinc-100 text-zinc-800 text-xs font-semibold shadow border border-zinc-300 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>Sign in with Google</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleSyncAll}
                  disabled={isSyncing}
                  className="px-3 py-1.5 text-xs rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  Sync &amp; Index All
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3 py-1.5 text-xs rounded-lg bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/40 text-rose-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                aria-label="Close Connector Hub"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-2.5 border-b border-cyan-900/50 bg-[#050f1e] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {[
              { id: 'connectors', label: `Connectors (${connectors.length})` },
              { id: 'github', label: `GitHub Projects (${githubSnap.repos.length})` },
              { id: 'search', label: `Unified Search & Firestore DB (${indexStats.totalEntries})` },
              { id: 'actions', label: 'Confirmed Actions' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-cyan-500/25 border-cyan-400/60 text-white font-semibold'
                    : 'bg-black/30 border-cyan-900/40 text-cyan-300/75 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-cyan-400/70">
            CLI Shortcut: <span className="text-cyan-200">search &lt;q&gt;</span> ·{' '}
            <span className="text-cyan-200">connectors sync</span>
          </div>
        </div>

        {/* Status Banner */}
        {statusMessage && (
          <div className="px-6 py-2 bg-cyan-950/70 border-b border-cyan-700/40 text-xs text-cyan-200 flex items-center justify-between">
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-cyan-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'connectors' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {connectors.map((c) => (
                <div
                  key={c.connectorId}
                  className="p-4 rounded-xl bg-black/45 border border-cyan-900/50 hover:border-cyan-500/50 transition-colors flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {getConnectorIcon(c.connectorId)}
                        <div>
                          <div className="text-xs font-bold text-white">{c.name}</div>
                          <div className="text-[10px] text-cyan-400/70 uppercase tracking-wider">
                            {c.provider} · {c.status}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleConnector(c)}
                        className={`px-2.5 py-1 text-[10px] font-semibold rounded border cursor-pointer ${
                          c.enabled
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {c.enabled ? 'ENABLED' : 'DISABLED'}
                      </button>
                    </div>
                    <p className="text-[11px] text-zinc-300/85 mt-2 leading-relaxed">{c.description}</p>
                  </div>

                  <div className="pt-2 border-t border-cyan-950/80 flex items-center justify-between text-[10px] text-cyan-400/75">
                    <span>Indexed: {c.indexedCount}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const cmd =
                          c.connectorId === 'google_drive'
                            ? 'drive ls'
                            : c.connectorId === 'gmail'
                              ? 'gmail list'
                              : c.connectorId === 'google_calendar'
                                ? 'calendar list'
                                : c.connectorId === 'google_contacts'
                                  ? 'contacts'
                                  : c.connectorId === 'google_tasks'
                                    ? 'tasks list'
                                    : c.connectorId === 'google_classroom'
                                      ? 'classroom courses'
                                      : `search ${c.provider}`;
                        handleOpenInCli(cmd);
                        if (onClose) onClose();
                      }}
                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-white cursor-pointer"
                    >
                      <Terminal className="w-3 h-3" />
                      Query CLI
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'github' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-black/50 border border-cyan-800/60 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-white flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-cyan-300" />
                    Direct GitHub Ecosystem (@machackabook &amp; @Azazeleousm)
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-cyan-300/80">
                    {githubSnap.accounts.length === 0 ? (
                      <span>Awaiting live GitHub API sync...</span>
                    ) : (
                      githubSnap.accounts.map((acc) => (
                        <span
                          key={acc.requestedHandle}
                          className="px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-800/70"
                        >
                          @{acc.requestedHandle}
                          {acc.resolvedHandle && acc.resolvedHandle !== acc.requestedHandle
                            ? ` → @${acc.resolvedHandle}`
                            : ''}{' '}
                          ({acc.repoCount} repos · HTTP {acc.status})
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={githubFilter}
                    onChange={(e) => setGithubFilter(e.target.value)}
                    placeholder="Filter repos, language, domain..."
                    className="px-3 py-1.5 text-xs rounded-lg bg-black/70 border border-cyan-800 text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleSyncGithub(true)}
                    disabled={githubLoading}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${githubLoading ? 'animate-spin' : ''}`} />
                    Sync &amp; Mount VFS
                  </button>
                </div>
              </div>

              {repoExplorer && (
                <div className="p-4 rounded-xl bg-slate-950/95 border border-cyan-400/50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-cyan-200">
                        {repoExplorer.repo.fullName}
                        {repoExplorer.currentPath ? `/${repoExplorer.currentPath}` : ''}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800/70 text-cyan-300">
                        {repoExplorer.entries.length} items · {repoExplorer.hydratedCount} mounted in VFS
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {repoExplorer.currentPath && (
                        <button
                          type="button"
                          onClick={() => {
                            const parent = repoExplorer.currentPath.split('/').slice(0, -1).join('/');
                            handleOpenRepoDir(repoExplorer.repo, parent);
                          }}
                          className="px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-cyan-200 hover:border-cyan-400 cursor-pointer"
                        >
                          .. Up
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          handleOpenInCli(
                            `cd /mnt/github/${repoExplorer.repo.owner}/${repoExplorer.repo.name}${
                              repoExplorer.currentPath ? `/${repoExplorer.currentPath}` : ''
                            } && ls -la`
                          );
                          if (onClose) onClose();
                        }}
                        className="px-2 py-1 rounded bg-cyan-500/20 border border-cyan-500/50 text-cyan-200 hover:bg-cyan-500/30 cursor-pointer"
                      >
                        Open in CLI
                      </button>
                      <button
                        type="button"
                        onClick={() => setRepoExplorer(null)}
                        className="px-2 py-1 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    <div className="max-h-60 overflow-y-auto bg-black/70 border border-cyan-950 rounded-lg divide-y divide-cyan-950/60">
                      {repoExplorer.entries.map((entry) => (
                        <button
                          key={entry.path}
                          type="button"
                          onClick={() =>
                            entry.type === 'dir'
                              ? handleOpenRepoDir(repoExplorer.repo, entry.path)
                              : handleOpenRepoFile(entry.path)
                          }
                          className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 hover:bg-cyan-950/50 cursor-pointer ${
                            repoExplorer.selectedFilePath === entry.path
                              ? 'bg-cyan-500/20 text-white font-semibold'
                              : 'text-cyan-100/90'
                          }`}
                        >
                          <span className="truncate">
                            {entry.type === 'dir' ? `📁 ${entry.name}/` : `📄 ${entry.name}`}
                          </span>
                          <span className="text-[10px] text-cyan-400/60 shrink-0 tabular-nums">
                            {entry.type === 'dir' ? 'dir' : `${entry.size} B`}
                          </span>
                        </button>
                      ))}
                    </div>
                    <pre className="lg:col-span-2 max-h-60 overflow-y-auto whitespace-pre-wrap text-[11px] text-zinc-200 bg-black/70 p-3 rounded-lg border border-cyan-950">
                      {repoExplorer.selectedFilePath ? `# ${repoExplorer.selectedFilePath}\n\n` : ''}
                      {repoExplorer.fileContent}
                    </pre>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {githubProjectsService.searchRepos(githubFilter).map((repo) => (
                  <div
                    key={repo.id}
                    className="p-3.5 rounded-xl bg-black/50 border border-cyan-900/50 hover:border-cyan-500/50 transition-colors flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{repo.fullName}</div>
                          <div className="text-[10px] text-cyan-300/75 mt-0.5">
                            {repo.language} · ★{repo.stargazersCount} · {repo.capabilityDomain}
                          </div>
                        </div>
                        <a
                          href={repo.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1 text-cyan-300 hover:text-white shrink-0"
                          title="Open on GitHub"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                      <p className="text-[11px] text-zinc-300/85 mt-1.5 line-clamp-2">
                        {repo.description || 'Live GitHub repository integrated into VFS & environment router.'}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-cyan-950/80 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                      <span className="text-cyan-400/75">
                        Topology: <strong className="text-cyan-200">{repo.recommendedTopology}</strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenRepoDir(repo, '')}
                          className="px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-zinc-200 hover:border-cyan-400 cursor-pointer"
                        >
                          Inspect Tree
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLaunchRepoVisual(repo)}
                          className="px-2 py-1 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-100 hover:bg-cyan-500/30 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          Launch Visual
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleOpenInCli(`cd /mnt/github/${repo.owner}/${repo.name} && ls`);
                            if (onClose) onClose();
                          }}
                          className="px-2 py-1 rounded bg-black/60 border border-cyan-900 text-cyan-300 hover:text-white cursor-pointer"
                        >
                          VFS
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'search' && (
            <div className="space-y-4">
              <form onSubmit={handleRunSearch} className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Drive, Gmail, Calendar, Contacts, Tasks, Docs, Sheets, Slides, Classroom, YouTube, VFS, & Firestore..."
                  className="flex-1 px-4 py-2.5 text-xs rounded-xl bg-black/60 border border-cyan-800 text-white focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={isSearching}
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Search className="w-3.5 h-3.5" />
                  {isSearching ? 'Searching...' : 'Search All'}
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-cyan-400/80">
                <span>Indexed Cache: {indexStats.totalEntries} items</span>
                {searchedSources.length > 0 && (
                  <span>· Queried Sources: {searchedSources.join(', ')}</span>
                )}
              </div>

              <div className="space-y-2">
                {searchResults.length === 0 ? (
                  <div className="p-8 text-center rounded-xl border border-cyan-950 bg-black/30 text-xs text-cyan-400/70">
                    Run a search query across your VFS, Firestore index, and signed-in Google Workspace connectors.
                  </div>
                ) : (
                  searchResults.map((hit) => (
                    <div
                      key={hit.entryId}
                      className="p-3.5 rounded-xl bg-black/50 border border-cyan-900/50 flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2 py-0.5 text-[10px] rounded bg-cyan-950 border border-cyan-700/50 text-cyan-300 uppercase">
                            {hit.source}
                          </span>
                          <span className="text-[10px] text-emerald-300/80 uppercase">{hit.origin}</span>
                        </div>
                        <div className="text-xs font-bold text-white truncate">{hit.title}</div>
                        <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">{hit.snippet}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {hit.source === 'vfs' && (
                          <button
                            type="button"
                            onClick={() => {
                              handleOpenInCli(`cat ${hit.externalId}`);
                              if (onClose) onClose();
                            }}
                            className="px-2.5 py-1 text-[11px] rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 cursor-pointer"
                          >
                            Open VFS
                          </button>
                        )}
                        {hit.url && (
                          <a
                            href={hit.url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 text-[11px] rounded bg-zinc-900 border border-zinc-700 text-cyan-300 hover:text-white inline-flex items-center gap-1"
                          >
                            Open <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'actions' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Send Gmail */}
              <div className="p-4 rounded-xl bg-black/45 border border-cyan-900/50 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Mail className="w-4 h-4 text-rose-400" />
                  Send Gmail Message
                </div>
                <input
                  type="email"
                  value={mailDraft.to}
                  onChange={(e) => setMailDraft({ ...mailDraft, to: e.target.value })}
                  placeholder="Recipient"
                  className="w-full px-3 py-1.5 text-xs rounded bg-black/60 border border-cyan-900 text-white"
                />
                <input
                  type="text"
                  value={mailDraft.subject}
                  onChange={(e) => setMailDraft({ ...mailDraft, subject: e.target.value })}
                  placeholder="Subject"
                  className="w-full px-3 py-1.5 text-xs rounded bg-black/60 border border-cyan-900 text-white"
                />
                <textarea
                  rows={3}
                  value={mailDraft.body}
                  onChange={(e) => setMailDraft({ ...mailDraft, body: e.target.value })}
                  placeholder="Message body..."
                  className="w-full px-3 py-1.5 text-xs rounded bg-black/60 border border-cyan-900 text-white resize-none"
                />
                <button
                  type="button"
                  disabled={!mailDraft.to.trim() || !mailDraft.subject.trim()}
                  onClick={() =>
                    setPendingConfirmation({
                      id: `act-${Date.now()}`,
                      type: 'gmail_send',
                      title: 'Confirm Gmail Dispatch',
                      summary: `Send email to ${mailDraft.to} with subject "${mailDraft.subject}"?`,
                      payload: { ...mailDraft },
                    })
                  }
                  className="w-full py-2 text-xs font-semibold rounded-lg bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-100 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                  Review &amp; Send
                </button>
              </div>

              {/* Create Calendar Event */}
              <div className="p-4 rounded-xl bg-black/45 border border-cyan-900/50 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Calendar className="w-4 h-4 text-emerald-400" />
                  Create Calendar Event
                </div>
                <input
                  type="text"
                  value={calDraft.summary}
                  onChange={(e) => setCalDraft({ ...calDraft, summary: e.target.value })}
                  placeholder="Event title"
                  className="w-full px-3 py-1.5 text-xs rounded bg-black/60 border border-cyan-900 text-white"
                />
                <input
                  type="datetime-local"
                  value={calDraft.startIso}
                  onChange={(e) => setCalDraft({ ...calDraft, startIso: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded bg-black/60 border border-cyan-900 text-white"
                />
                <input
                  type="text"
                  value={calDraft.location}
                  onChange={(e) => setCalDraft({ ...calDraft, location: e.target.value })}
                  placeholder="Location (optional)"
                  className="w-full px-3 py-1.5 text-xs rounded bg-black/60 border border-cyan-900 text-white"
                />
                <button
                  type="button"
                  disabled={!calDraft.summary.trim()}
                  onClick={() =>
                    setPendingConfirmation({
                      id: `act-${Date.now()}`,
                      type: 'calendar_create',
                      title: 'Confirm Calendar Event Creation',
                      summary: `Create Calendar event "${calDraft.summary}" at ${calDraft.startIso}?`,
                      payload: { ...calDraft },
                    })
                  }
                  className="w-full py-2 text-xs font-semibold rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 cursor-pointer disabled:opacity-40"
                >
                  Review &amp; Schedule
                </button>
              </div>

              {/* Create Google Task */}
              <div className="p-4 rounded-xl bg-black/45 border border-cyan-900/50 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                  Add Google Task
                </div>
                <input
                  type="text"
                  value={taskDraft.title}
                  onChange={(e) => setTaskDraft({ ...taskDraft, title: e.target.value })}
                  placeholder="Task title"
                  className="w-full px-3 py-1.5 text-xs rounded bg-black/60 border border-cyan-900 text-white"
                />
                <textarea
                  rows={4}
                  value={taskDraft.notes}
                  onChange={(e) => setTaskDraft({ ...taskDraft, notes: e.target.value })}
                  placeholder="Notes (optional)"
                  className="w-full px-3 py-1.5 text-xs rounded bg-black/60 border border-cyan-900 text-white resize-none"
                />
                <button
                  type="button"
                  disabled={!taskDraft.title.trim()}
                  onClick={() =>
                    setPendingConfirmation({
                      id: `act-${Date.now()}`,
                      type: 'task_create',
                      title: 'Confirm Google Task Creation',
                      summary: `Add task "${taskDraft.title}" to your default Google Tasks list?`,
                      payload: { ...taskDraft },
                    })
                  }
                  className="w-full py-2 text-xs font-semibold rounded-lg bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-100 cursor-pointer disabled:opacity-40"
                >
                  Review &amp; Add Task
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Explicit User Confirmation Modal for Workspace Mutations */}
        {pendingConfirmation && (
          <div className="absolute inset-0 z-20 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl bg-[#071528] border border-amber-400/60 p-5 shadow-2xl space-y-4">
              <div className="text-sm font-bold text-amber-300">{pendingConfirmation.title}</div>
              <p className="text-xs text-cyan-100 leading-relaxed">{pendingConfirmation.summary}</p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingConfirmation(null)}
                  className="px-3.5 py-1.5 text-xs rounded-lg border border-zinc-600 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isExecutingAction}
                  onClick={executeConfirmedAction}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 hover:bg-amber-300 text-black cursor-pointer disabled:opacity-50"
                >
                  {isExecutingAction ? 'Executing...' : 'Confirm & Execute'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
