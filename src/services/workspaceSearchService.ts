/**
 * Unified Personal Connector Registry, Cloud Firestore Search Index & Omni-Search Engine
 *
 * Unifies:
 * - Virtual File System (VFS)
 * - Cloud Firestore (`userStates/{uid}/connectorConfigs`, `userStates/{uid}/workspaceSearchIndex`, `metadata`)
 * - All enabled Google Workspace & Personal Account connectors:
 *   Drive, Gmail, Calendar, Contacts, Tasks, Docs, Sheets, Slides, Forms, Classroom, YouTube,
 *   Google Vault, Wayback Machine, GitHub Sync
 */

import {
  collection,
  doc,
  getDocs,
  limit,
  query as fsQuery,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { vfs } from './vfsService';
import { googleWorkspaceService } from './googleWorkspaceService';
import { githubProjectsService } from './githubProjectsService';

export type ConnectorId =
  | 'google_drive'
  | 'gmail'
  | 'google_calendar'
  | 'google_contacts'
  | 'google_tasks'
  | 'google_docs'
  | 'google_sheets'
  | 'google_slides'
  | 'google_forms'
  | 'google_classroom'
  | 'youtube'
  | 'firebase_firestore'
  | 'google_vault'
  | 'wayback_archive'
  | 'github_sync';

export interface ConnectorDefinition {
  connectorId: ConnectorId;
  name: string;
  provider: string;
  category: 'google_workspace' | 'personal_media' | 'database' | 'archive' | 'devops';
  enabled: boolean;
  status: 'connected' | 'standby' | 'syncing' | 'disabled' | 'error';
  scopes: string[];
  indexedCount: number;
  lastSyncedAt: string;
  description: string;
}

export interface WorkspaceSearchResult {
  entryId: string;
  source: ConnectorId | 'vfs' | 'firestore_metadata';
  externalId: string;
  title: string;
  snippet: string;
  url?: string;
  mimeType?: string;
  tags: string[];
  score: number;
  origin: 'live_api' | 'firestore_db' | 'vfs_local';
}

const LOCAL_CONNECTOR_KEY = 'hyperterminal_connector_configs_v1';
const LOCAL_INDEX_KEY = 'hyperterminal_workspace_index_v1';

export const DEFAULT_CONNECTORS: ConnectorDefinition[] = [
  {
    connectorId: 'google_drive',
    name: 'Google Drive',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['drive.readonly', 'drive.file'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Search & sync files, markdown engrams, and folders in Drive',
  },
  {
    connectorId: 'gmail',
    name: 'Gmail',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['gmail.readonly', 'gmail.send'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Search inbox threads & dispatch confirmed emails',
  },
  {
    connectorId: 'google_calendar',
    name: 'Google Calendar',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['calendar.readonly', 'calendar.events'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Inspect schedule events & create confirmed calendar entries',
  },
  {
    connectorId: 'google_contacts',
    name: 'Google Contacts',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['contacts.readonly'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Lookup personal contacts, emails, and organizations via People API',
  },
  {
    connectorId: 'google_tasks',
    name: 'Google Tasks',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['tasks.readonly', 'tasks'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Search personal task lists & add confirmed tasks',
  },
  {
    connectorId: 'google_docs',
    name: 'Google Docs',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['documents.readonly'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Extract & index Google Docs content into Firestore search index',
  },
  {
    connectorId: 'google_sheets',
    name: 'Google Sheets',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['spreadsheets.readonly'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Inspect live spreadsheet metadata & initial sheet ranges',
  },
  {
    connectorId: 'google_slides',
    name: 'Google Slides',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['presentations.readonly'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Search decks & slide text across Google Presentations',
  },
  {
    connectorId: 'google_forms',
    name: 'Google Forms',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['forms.body.readonly', 'forms.responses.readonly'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Read form structure & response counts',
  },
  {
    connectorId: 'google_classroom',
    name: 'Google Classroom',
    provider: 'google',
    category: 'google_workspace',
    enabled: true,
    status: 'standby',
    scopes: ['classroom.courses.readonly', 'classroom.coursework.me.readonly'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Search enrolled Classroom courses and coursework',
  },
  {
    connectorId: 'youtube',
    name: 'YouTube Account',
    provider: 'google',
    category: 'personal_media',
    enabled: true,
    status: 'standby',
    scopes: ['youtube.readonly'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Search personal YouTube playlists and videos inside the background portal',
  },
  {
    connectorId: 'firebase_firestore',
    name: 'Cloud Firestore Index DB',
    provider: 'firebase',
    category: 'database',
    enabled: true,
    status: 'connected',
    scopes: ['firestore.userStates'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Persistent userStates search index, connector configs, and metadata store',
  },
  {
    connectorId: 'google_vault',
    name: 'Google Vault Archive',
    provider: 'google_vault',
    category: 'archive',
    enabled: false,
    status: 'disabled',
    scopes: ['ediscovery.archive'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Enterprise archival metadata retention bridge',
  },
  {
    connectorId: 'wayback_archive',
    name: 'Wayback Machine',
    provider: 'internet_archive',
    category: 'archive',
    enabled: true,
    status: 'connected',
    scopes: ['cdx.public'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Historical web snapshot lookup & archive indexing',
  },
  {
    connectorId: 'github_sync',
    name: 'GitHub Repository Bridge',
    provider: 'github',
    category: 'devops',
    enabled: true,
    status: 'connected',
    scopes: ['repo.metadata'],
    indexedCount: 0,
    lastSyncedAt: '',
    description: 'Repository diff & mirror connectivity',
  },
];

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_');
  return (cleaned || `entry_${Date.now().toString(36)}`).slice(0, 120);
}

function clampString(val: string | undefined, maxLen: number): string {
  if (!val) return '';
  return val.length > maxLen ? `${val.slice(0, maxLen - 1)}…` : val;
}

class WorkspaceSearchService {
  private connectors: ConnectorDefinition[] = DEFAULT_CONNECTORS.map((c) => ({ ...c }));
  private localIndex: WorkspaceSearchResult[] = [];
  private listeners = new Set<() => void>();

  constructor() {
    this.hydrateLocalCache();
  }

  private hydrateLocalCache(): void {
    if (typeof window === 'undefined') return;
    try {
      const savedConnectors = localStorage.getItem(LOCAL_CONNECTOR_KEY);
      if (savedConnectors) {
        const parsed = JSON.parse(savedConnectors) as Partial<ConnectorDefinition>[];
        const map = new Map(parsed.map((item) => [item.connectorId, item]));
        this.connectors = DEFAULT_CONNECTORS.map((def) => {
          const override = map.get(def.connectorId);
          return override
            ? {
                ...def,
                enabled: typeof override.enabled === 'boolean' ? override.enabled : def.enabled,
                indexedCount: typeof override.indexedCount === 'number' ? override.indexedCount : def.indexedCount,
                lastSyncedAt: override.lastSyncedAt || def.lastSyncedAt,
              }
            : { ...def };
        });
      }
      const savedIdx = localStorage.getItem(LOCAL_INDEX_KEY);
      if (savedIdx) {
        this.localIndex = JSON.parse(savedIdx);
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  private saveLocalCache(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(LOCAL_CONNECTOR_KEY, JSON.stringify(this.connectors));
      localStorage.setItem(LOCAL_INDEX_KEY, JSON.stringify(this.localIndex.slice(0, 250)));
    } catch {
      // Ignore quota errors
    }
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch {}
    });
  }

  public getConnectors(): ConnectorDefinition[] {
    const hasToken = Boolean(googleWorkspaceService.getAccessToken());
    return this.connectors.map((c) => {
      let status = c.status;
      if (!c.enabled) {
        status = 'disabled';
      } else if (c.category === 'google_workspace' || c.connectorId === 'youtube') {
        status = hasToken ? 'connected' : 'standby';
      } else if (c.connectorId === 'firebase_firestore') {
        status = auth.currentUser ? 'connected' : 'standby';
      }
      return { ...c, status };
    });
  }

  public getLocalIndexStats(): { totalEntries: number; sources: Record<string, number> } {
    const sources: Record<string, number> = {};
    for (const item of this.localIndex) {
      sources[item.source] = (sources[item.source] || 0) + 1;
    }
    return { totalEntries: this.localIndex.length, sources };
  }

  public async loadConnectorConfigsFromFirestore(): Promise<ConnectorDefinition[]> {
    const uid = auth.currentUser?.uid;
    if (!uid) return this.getConnectors();

    const path = `userStates/${uid}/connectorConfigs`;
    try {
      const q = fsQuery(collection(db, 'userStates', uid, 'connectorConfigs'), where('userId', '==', uid));
      const snap = await getDocs(q);
      const updates = new Map<string, any>();
      snap.forEach((d) => updates.set(d.id, d.data()));
      if (updates.size > 0) {
        this.connectors = this.connectors.map((c) => {
          const remote = updates.get(c.connectorId);
          if (!remote) return c;
          return {
            ...c,
            enabled: typeof remote.enabled === 'boolean' ? remote.enabled : c.enabled,
            indexedCount: typeof remote.indexedCount === 'number' ? remote.indexedCount : c.indexedCount,
            lastSyncedAt: remote.lastSyncedAt || c.lastSyncedAt,
          };
        });
        this.saveLocalCache();
        this.notify();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
    return this.getConnectors();
  }

  public async setConnectorEnabled(connectorId: ConnectorId, enabled: boolean): Promise<ConnectorDefinition | null> {
    const idx = this.connectors.findIndex((c) => c.connectorId === connectorId);
    if (idx === -1) return null;

    this.connectors[idx] = {
      ...this.connectors[idx],
      enabled,
      status: enabled ? 'standby' : 'disabled',
    };
    this.saveLocalCache();
    this.notify();
    await this.persistConnectorConfigToFirestore(this.connectors[idx]);
    return { ...this.connectors[idx] };
  }

  private async persistConnectorConfigToFirestore(connector: ConnectorDefinition): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) return;

    const docId = sanitizeDocId(connector.connectorId);
    const path = `userStates/${uid}/connectorConfigs/${docId}`;
    const payload = {
      userId: uid,
      connectorId: docId,
      provider: clampString(connector.provider, 64),
      enabled: Boolean(connector.enabled),
      status: clampString(connector.enabled ? (googleWorkspaceService.getAccessToken() ? 'connected' : 'standby') : 'disabled', 32),
      indexedCount: Math.max(0, Number(connector.indexedCount || 0)),
      scopes: connector.scopes.slice(0, 30).map((s) => clampString(s, 128)),
      lastSyncedAt: clampString(connector.lastSyncedAt || new Date().toISOString(), 64),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'userStates', uid, 'connectorConfigs', docId), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  public async persistSearchEntriesToFirestore(entries: WorkspaceSearchResult[]): Promise<number> {
    if (entries.length === 0) return 0;

    // Update in-memory & localStorage index immediately
    const mergedMap = new Map<string, WorkspaceSearchResult>();
    this.localIndex.forEach((e) => mergedMap.set(e.entryId, e));
    entries.forEach((e) => mergedMap.set(e.entryId, e));
    this.localIndex = Array.from(mergedMap.values()).slice(0, 250);
    this.saveLocalCache();

    const uid = auth.currentUser?.uid;
    if (!uid) return 0;

    let written = 0;
    for (const entry of entries.slice(0, 40)) {
      const entryId = sanitizeDocId(entry.entryId);
      const path = `userStates/${uid}/workspaceSearchIndex/${entryId}`;
      const docPayload: Record<string, any> = {
        userId: uid,
        entryId,
        source: clampString(entry.source, 64),
        externalId: clampString(entry.externalId || entryId, 256),
        title: clampString(entry.title || 'Untitled', 240),
        snippet: clampString(entry.snippet || '', 1200),
        tags: (entry.tags || ['workspace']).slice(0, 12).map((t) => clampString(t, 48)),
        updatedAt: serverTimestamp(),
      };
      if (entry.url) docPayload.url = clampString(entry.url, 512);
      if (entry.mimeType) docPayload.mimeType = clampString(entry.mimeType, 128);

      try {
        await setDoc(doc(db, 'userStates', uid, 'workspaceSearchIndex', entryId), docPayload);
        written++;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }
    return written;
  }

  /**
   * Synchronizes all enabled & authorized Google Workspace connectors and indexes results into Firestore.
   */
  public async syncWorkspaceToFirestore(queryText = ''): Promise<{
    syncedSources: string[];
    indexedCount: number;
    firestoreWritten: number;
    errors: string[];
  }> {
    const syncedSources: string[] = [];
    const errors: string[] = [];
    const collected: WorkspaceSearchResult[] = [];
    const nowIso = new Date().toISOString();

    const enabled = new Set(
      this.connectors.filter((c) => c.enabled).map((c) => c.connectorId)
    );

    const hasToken = Boolean(googleWorkspaceService.getAccessToken());
    if (hasToken) {
      const tasks: Promise<void>[] = [];

      if (enabled.has('google_drive')) {
        tasks.push(
          googleWorkspaceService
            .searchDrive(queryText, undefined, 10)
            .then((files) => {
              syncedSources.push('google_drive');
              files.forEach((f) =>
                collected.push({
                  entryId: sanitizeDocId(`gdrive_${f.id}`),
                  source: 'google_drive',
                  externalId: f.id,
                  title: f.name,
                  snippet: `Drive File (${f.mimeType}) modified ${f.modifiedTime || 'recently'}`,
                  url: f.webViewLink,
                  mimeType: f.mimeType,
                  tags: ['drive', 'workspace'],
                  score: 0.9,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('google_drive', files.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Drive: ${e.message}`);
            })
        );
      }

      if (enabled.has('gmail')) {
        tasks.push(
          googleWorkspaceService
            .listGmailMessages(queryText, 8)
            .then((msgs) => {
              syncedSources.push('gmail');
              msgs.forEach((m) =>
                collected.push({
                  entryId: sanitizeDocId(`gmail_${m.id}`),
                  source: 'gmail',
                  externalId: m.id,
                  title: m.subject,
                  snippet: `${m.from}: ${m.snippet}`,
                  tags: ['gmail', 'mail'],
                  score: 0.92,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('gmail', msgs.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Gmail: ${e.message}`);
            })
        );
      }

      if (enabled.has('google_calendar')) {
        tasks.push(
          googleWorkspaceService
            .listCalendarEvents(queryText, 10)
            .then((events) => {
              syncedSources.push('google_calendar');
              events.forEach((ev) =>
                collected.push({
                  entryId: sanitizeDocId(`gcal_${ev.id}`),
                  source: 'google_calendar',
                  externalId: ev.id,
                  title: ev.summary,
                  snippet: `${ev.start}${ev.location ? ` · ${ev.location}` : ''}${ev.description ? ` — ${ev.description}` : ''}`,
                  url: ev.htmlLink,
                  tags: ['calendar', 'schedule'],
                  score: 0.88,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('google_calendar', events.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Calendar: ${e.message}`);
            })
        );
      }

      if (enabled.has('google_contacts')) {
        tasks.push(
          googleWorkspaceService
            .searchContacts(queryText, 10)
            .then((people) => {
              syncedSources.push('google_contacts');
              people.forEach((p, idx) =>
                collected.push({
                  entryId: sanitizeDocId(`contact_${p.resourceName || idx}`),
                  source: 'google_contacts',
                  externalId: p.resourceName || String(idx),
                  title: p.name,
                  snippet: [p.email, p.phone, p.organization].filter(Boolean).join(' · ') || 'Personal Contact',
                  tags: ['contacts', 'people'],
                  score: 0.85,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('google_contacts', people.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Contacts: ${e.message}`);
            })
        );
      }

      if (enabled.has('google_tasks')) {
        tasks.push(
          googleWorkspaceService
            .listTasks('@default', 15)
            .then((items) => {
              syncedSources.push('google_tasks');
              items.forEach((t) =>
                collected.push({
                  entryId: sanitizeDocId(`task_${t.id}`),
                  source: 'google_tasks',
                  externalId: t.id,
                  title: t.title,
                  snippet: `[${t.status}] ${t.notes || t.due || 'Google Task'}`,
                  tags: ['tasks', 'todo'],
                  score: 0.84,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('google_tasks', items.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Tasks: ${e.message}`);
            })
        );
      }

      if (enabled.has('google_docs')) {
        tasks.push(
          googleWorkspaceService
            .listDocs(queryText)
            .then((docs) => {
              syncedSources.push('google_docs');
              docs.forEach((d) =>
                collected.push({
                  entryId: sanitizeDocId(`gdoc_${d.id}`),
                  source: 'google_docs',
                  externalId: d.id,
                  title: d.name,
                  snippet: `Google Doc · Modified ${d.modifiedTime || 'recently'}`,
                  url: d.webViewLink,
                  mimeType: d.mimeType,
                  tags: ['docs', 'document'],
                  score: 0.87,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('google_docs', docs.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Docs: ${e.message}`);
            })
        );
      }

      if (enabled.has('google_sheets')) {
        tasks.push(
          googleWorkspaceService
            .listSheets(queryText)
            .then((sheets) => {
              syncedSources.push('google_sheets');
              sheets.forEach((s) =>
                collected.push({
                  entryId: sanitizeDocId(`gsheet_${s.id}`),
                  source: 'google_sheets',
                  externalId: s.id,
                  title: s.name,
                  snippet: `Google Spreadsheet · Modified ${s.modifiedTime || 'recently'}`,
                  url: s.webViewLink,
                  mimeType: s.mimeType,
                  tags: ['sheets', 'spreadsheet'],
                  score: 0.86,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('google_sheets', sheets.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Sheets: ${e.message}`);
            })
        );
      }

      if (enabled.has('google_slides')) {
        tasks.push(
          googleWorkspaceService
            .listSlides(queryText)
            .then((slides) => {
              syncedSources.push('google_slides');
              slides.forEach((s) =>
                collected.push({
                  entryId: sanitizeDocId(`gslide_${s.id}`),
                  source: 'google_slides',
                  externalId: s.id,
                  title: s.name,
                  snippet: `Google Presentation · Modified ${s.modifiedTime || 'recently'}`,
                  url: s.webViewLink,
                  mimeType: s.mimeType,
                  tags: ['slides', 'presentation'],
                  score: 0.83,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('google_slides', slides.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Slides: ${e.message}`);
            })
        );
      }

      if (enabled.has('google_forms')) {
        tasks.push(
          googleWorkspaceService
            .listForms(queryText)
            .then((forms) => {
              syncedSources.push('google_forms');
              forms.forEach((f) =>
                collected.push({
                  entryId: sanitizeDocId(`gform_${f.id}`),
                  source: 'google_forms',
                  externalId: f.id,
                  title: f.name,
                  snippet: `Google Form · Modified ${f.modifiedTime || 'recently'}`,
                  url: f.webViewLink,
                  mimeType: f.mimeType,
                  tags: ['forms', 'survey'],
                  score: 0.82,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('google_forms', forms.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Forms: ${e.message}`);
            })
        );
      }

      if (enabled.has('google_classroom')) {
        tasks.push(
          googleWorkspaceService
            .listCourses()
            .then((courses) => {
              syncedSources.push('google_classroom');
              courses.forEach((c) =>
                collected.push({
                  entryId: sanitizeDocId(`classroom_${c.id}`),
                  source: 'google_classroom',
                  externalId: c.id,
                  title: c.name,
                  snippet: `Classroom Course (${c.section || c.courseState || 'ACTIVE'})`,
                  url: c.alternateLink,
                  tags: ['classroom', 'course'],
                  score: 0.8,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('google_classroom', courses.length, nowIso);
            })
            .catch((e) => {
              errors.push(`Classroom: ${e.message}`);
            })
        );
      }

      if (enabled.has('youtube')) {
        tasks.push(
          googleWorkspaceService
            .searchYouTube(queryText, 8)
            .then((vids) => {
              syncedSources.push('youtube');
              vids.forEach((v) =>
                collected.push({
                  entryId: sanitizeDocId(`yt_${v.id}`),
                  source: 'youtube',
                  externalId: v.id,
                  title: v.title,
                  snippet: `${v.channelTitle}: ${v.description || v.kind}`,
                  url: v.url,
                  tags: ['youtube', 'media'],
                  score: 0.85,
                  origin: 'live_api',
                })
              );
              this.bumpConnectorCount('youtube', vids.length, nowIso);
            })
            .catch((e) => {
              errors.push(`YouTube: ${e.message}`);
            })
        );
      }

      await Promise.all(tasks);
    }

    if (enabled.has('github_sync')) {
      try {
        const ghSnap = await githubProjectsService.syncRepositories({ mountVfs: true });
        if (ghSnap.error) {
          errors.push(`GitHub: ${ghSnap.error}`);
        }
        const matchingRepos = queryText
          ? githubProjectsService.searchRepos(queryText)
          : ghSnap.repos;
        if (ghSnap.repos.length > 0) {
          syncedSources.push('github_sync');
          matchingRepos.slice(0, 48).forEach((repo) => {
            collected.push({
              entryId: sanitizeDocId(`gh_${repo.id}`),
              source: 'github_sync',
              externalId: repo.fullName,
              title: repo.fullName,
              snippet: `${repo.language} · ★${repo.stargazersCount} · [${repo.capabilityDomain}] ${repo.description || 'GitHub Repository'}`,
              url: repo.htmlUrl,
              mimeType: 'application/vnd.github.repository+json',
              tags: ['github', repo.owner, repo.language, repo.capabilityDomain].filter(Boolean),
              score: 0.91,
              origin: 'live_api',
            });
          });
          this.bumpConnectorCount('github_sync', ghSnap.repos.length, nowIso);
        }
      } catch (e: any) {
        errors.push(`GitHub: ${e?.message || 'sync error'}`);
      }
    }

    const firestoreWritten = await this.persistSearchEntriesToFirestore(collected);
    for (const c of this.connectors.filter((x) => syncedSources.includes(x.connectorId))) {
      await this.persistConnectorConfigToFirestore(c).catch(() => {});
    }
    this.saveLocalCache();
    this.notify();

    return {
      syncedSources,
      indexedCount: collected.length,
      firestoreWritten,
      errors,
    };
  }

  private bumpConnectorCount(id: ConnectorId, count: number, nowIso: string): void {
    const idx = this.connectors.findIndex((c) => c.connectorId === id);
    if (idx !== -1) {
      this.connectors[idx] = {
        ...this.connectors[idx],
        indexedCount: count,
        lastSyncedAt: nowIso,
      };
    }
  }

  private async searchVfsFiles(qLower: string): Promise<WorkspaceSearchResult[]> {
    const results: WorkspaceSearchResult[] = [];
    const walk = (dirPath: string, depth = 0) => {
      if (depth > 4 || results.length >= 25) return;
      let entries: { name: string; isDir: boolean; size: number }[] = [];
      try {
        entries = vfs.listDir(dirPath, '.');
      } catch {
        entries = [];
      }
      for (const entry of entries) {
        if (results.length >= 25) break;
        const fullPath = dirPath === '/' ? `/${entry.name}` : `${dirPath}/${entry.name}`;
        if (entry.isDir) {
          walk(fullPath, depth + 1);
        } else {
          const nameMatch = !qLower || entry.name.toLowerCase().includes(qLower) || fullPath.toLowerCase().includes(qLower);
          let snippet = '';
          let contentMatch = false;
          try {
            const content = vfs.readFile(fullPath) || '';
            const idx = qLower ? content.toLowerCase().indexOf(qLower) : 0;
            if (idx >= 0) {
              contentMatch = true;
              const start = Math.max(0, idx - 30);
              snippet = content.slice(start, start + 180).replace(/\s+/g, ' ');
            } else if (nameMatch) {
              snippet = content.slice(0, 160).replace(/\s+/g, ' ');
            }
          } catch {
            snippet = 'VFS File';
          }
          if (nameMatch || contentMatch) {
            results.push({
              entryId: sanitizeDocId(`vfs_${fullPath}`),
              source: 'vfs',
              externalId: fullPath,
              title: fullPath,
              snippet: snippet || 'Virtual File System artifact',
              mimeType: 'text/plain',
              tags: ['vfs', 'local'],
              score: nameMatch ? 0.96 : 0.78,
              origin: 'vfs_local',
            });
          }
        }
      }
    };
    walk('/root');
    return results;
  }

  /**
   * Unified search across VFS + Firestore search index + live enabled Google Workspace APIs.
   */
  public async unifiedSearch(
    rawQuery: string,
    options: { includeLive?: boolean; persistDiscovered?: boolean } = {}
  ): Promise<{
    results: WorkspaceSearchResult[];
    searchedSources: string[];
    errors: string[];
  }> {
    const queryStr = rawQuery.trim();
    const qLower = queryStr.toLowerCase();
    const searchedSources: string[] = ['vfs'];
    const errors: string[] = [];
    const seen = new Map<string, WorkspaceSearchResult>();

    const addResult = (item: WorkspaceSearchResult) => {
      const existing = seen.get(item.entryId);
      if (!existing || item.score > existing.score) {
        seen.set(item.entryId, item);
      }
    };

    // 1. Search Local VFS
    const vfsHits = await this.searchVfsFiles(qLower);
    vfsHits.forEach(addResult);

    // 2. Search Cached Local Workspace Index
    this.localIndex.forEach((entry) => {
      if (
        !qLower ||
        entry.title.toLowerCase().includes(qLower) ||
        entry.snippet.toLowerCase().includes(qLower) ||
        entry.source.toLowerCase().includes(qLower) ||
        entry.tags.some((t) => t.toLowerCase().includes(qLower))
      ) {
        addResult({ ...entry, origin: 'firestore_db' });
      }
    });

    // 3. Query Cloud Firestore (`workspaceSearchIndex` + `metadata`) when authenticated
    const uid = auth.currentUser?.uid;
    if (uid) {
      searchedSources.push('firebase_firestore');
      const idxPath = `userStates/${uid}/workspaceSearchIndex`;
      try {
        const q = fsQuery(
          collection(db, 'userStates', uid, 'workspaceSearchIndex'),
          where('userId', '==', uid),
          limit(60)
        );
        const snap = await getDocs(q);
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const title = String(d.title || '');
          const snippet = String(d.snippet || '');
          const source = (d.source || 'google_drive') as WorkspaceSearchResult['source'];
          const tags = Array.isArray(d.tags) ? d.tags : [];
          if (
            !qLower ||
            title.toLowerCase().includes(qLower) ||
            snippet.toLowerCase().includes(qLower) ||
            String(source).toLowerCase().includes(qLower) ||
            tags.some((t: string) => t.toLowerCase().includes(qLower))
          ) {
            addResult({
              entryId: String(d.entryId || docSnap.id),
              source,
              externalId: String(d.externalId || docSnap.id),
              title,
              snippet,
              url: d.url,
              mimeType: d.mimeType,
              tags,
              score: 0.9,
              origin: 'firestore_db',
            });
          }
        });
      } catch (err: any) {
        errors.push(`Firestore index: ${err?.message || 'query error'}`);
        try {
          handleFirestoreError(err, OperationType.LIST, idxPath);
        } catch {
          // Recorded via structured error handler; keep returning partial results
        }
      }
    }

    // 4. GitHub Repositories (@machackabook & @Azazeleousm)
    const githubEnabled = this.connectors.some((c) => c.connectorId === 'github_sync' && c.enabled);
    if (githubEnabled) {
      searchedSources.push('github_sync');
      try {
        if (githubProjectsService.getSnapshot().repos.length === 0 && options.includeLive !== false) {
          await githubProjectsService.syncRepositories({ mountVfs: true });
        }
        const ghMatches = githubProjectsService.searchRepos(queryStr);
        ghMatches.slice(0, 25).forEach((repo) => {
          addResult({
            entryId: sanitizeDocId(`gh_${repo.id}`),
            source: 'github_sync',
            externalId: repo.fullName,
            title: repo.fullName,
            snippet: `${repo.language} · ★${repo.stargazersCount} · ${repo.description || repo.capabilityDomain}`,
            url: repo.htmlUrl,
            mimeType: 'application/vnd.github.repository+json',
            tags: ['github', repo.owner, repo.language, repo.capabilityDomain].filter(Boolean),
            score: repo.fullName.toLowerCase().includes(qLower) ? 0.94 : 0.87,
            origin: 'live_api',
          });
        });
      } catch (err: any) {
        errors.push(`GitHub search: ${err?.message || 'sync warning'}`);
      }
    }

    // 5. Live Google Workspace Connectors if signed in with OAuth token
    if (options.includeLive !== false && googleWorkspaceService.getAccessToken()) {
      const liveSync = await this.syncWorkspaceToFirestore(queryStr);
      liveSync.syncedSources.forEach((s) => {
        if (!searchedSources.includes(s)) searchedSources.push(s);
      });
      errors.push(...liveSync.errors);

      // Pull newly indexed live hits matching query
      this.localIndex.forEach((entry) => {
        if (
          !qLower ||
          entry.title.toLowerCase().includes(qLower) ||
          entry.snippet.toLowerCase().includes(qLower) ||
          entry.source.toLowerCase().includes(qLower)
        ) {
          addResult(entry);
        }
      });
    }

    const results = Array.from(seen.values()).sort((a, b) => b.score - a.score);
    return { results, searchedSources, errors };
  }
}

export const workspaceSearchService = new WorkspaceSearchService();
