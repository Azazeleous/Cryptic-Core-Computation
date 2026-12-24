/**
 * Unified Google Workspace & Personal Account Service
 *
 * Manages client-side Firebase Google OAuth for all 19 approved scopes:
 * Drive, Gmail (read + confirmed send), Calendar (read + confirmed write),
 * Contacts (People API), Tasks (read + confirmed write), Docs, Sheets, Slides,
 * Forms (body + responses), Classroom (courses + coursework), YouTube, and UserInfo.
 *
 * Security Invariants:
 * - OAuth access tokens are stored strictly in memory (never localStorage/sessionStorage).
 * - Cleared automatically on sign-out or auth state nullification.
 * - All IDs inserted into REST endpoints use encodeURIComponent().
 * - Write operations (Gmail send, Calendar create, Tasks create) require explicit userConfirmed === true.
 * - Sheets queries read spreadsheet metadata first to resolve actual sheet titles dynamically.
 */

import { GoogleAuthProvider, onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth, signInWithPopupSafe } from './firebase';

export const APPROVED_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/tasks.readonly',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/presentations.readonly',
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
  'https://www.googleapis.com/auth/youtube.readonly',
] as const;

export interface WorkspaceAccountState {
  isAuthenticated: boolean;
  hasOAuthToken: boolean;
  uid: string | null;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  grantedScopes: string[];
  targetHint: string;
  lastError: string | null;
}

export interface WorkspaceDriveItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface WorkspaceGmailItem {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  date: string;
}

export interface WorkspaceCalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  htmlLink?: string;
}

export interface WorkspaceContact {
  resourceName: string;
  name: string;
  email: string;
  phone: string;
  organization?: string;
}

export interface WorkspaceTaskList {
  id: string;
  title: string;
}

export interface WorkspaceTaskItem {
  id: string;
  listId: string;
  title: string;
  notes?: string;
  status: string;
  due?: string;
}

export interface WorkspaceCourse {
  id: string;
  name: string;
  section?: string;
  courseState?: string;
  alternateLink?: string;
}

export interface WorkspaceCourseWork {
  id: string;
  courseId: string;
  title: string;
  state?: string;
  dueDate?: string;
  alternateLink?: string;
}

export interface WorkspaceYouTubeItem {
  id: string;
  title: string;
  channelTitle: string;
  description: string;
  url: string;
  kind: string;
}

export interface PendingWorkspaceMutation {
  id: string;
  type: 'gmail_send' | 'calendar_create' | 'task_create';
  title: string;
  summary: string;
  payload: Record<string, any>;
}

const workspaceProvider = new GoogleAuthProvider();
APPROVED_WORKSPACE_SCOPES.forEach((scope) => workspaceProvider.addScope(scope));
workspaceProvider.setCustomParameters({
  prompt: 'select_account',
  login_hint: 'machackabook@gmail.com',
});

// Strictly in-memory OAuth access token storage
let inMemoryWorkspaceToken: string | null = null;
let fallbackTokenResolver: (() => string | null) | null = null;

export function registerFallbackWorkspaceTokenResolver(resolver: () => string | null): void {
  fallbackTokenResolver = resolver;
}

class GoogleWorkspaceService {
  private accountState: WorkspaceAccountState = {
    isAuthenticated: false,
    hasOAuthToken: false,
    uid: null,
    email: null,
    displayName: null,
    photoURL: null,
    grantedScopes: [...APPROVED_WORKSPACE_SCOPES],
    targetHint: 'machackabook@gmail.com',
    lastError: null,
  };

  private listeners = new Set<(state: WorkspaceAccountState) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      onAuthStateChanged(auth, (user: User | null) => {
        if (user) {
          this.accountState = {
            ...this.accountState,
            isAuthenticated: true,
            hasOAuthToken: Boolean(this.getAccessToken()),
            uid: user.uid,
            email: user.email || this.accountState.email,
            displayName: user.displayName || this.accountState.displayName,
            photoURL: user.photoURL || this.accountState.photoURL,
          };
        } else {
          inMemoryWorkspaceToken = null;
          this.accountState = {
            ...this.accountState,
            isAuthenticated: false,
            hasOAuthToken: false,
            uid: null,
            email: null,
            displayName: null,
            photoURL: null,
          };
        }
        this.notify();
      });
    }
  }

  public subscribe(cb: (state: WorkspaceAccountState) => void): () => void {
    this.listeners.add(cb);
    cb(this.getAccountState());
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    const snapshot = this.getAccountState();
    this.listeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch (err) {
        console.warn('[GoogleWorkspaceService] Listener error:', err);
      }
    });
  }

  public getAccountState(): WorkspaceAccountState {
    return {
      ...this.accountState,
      hasOAuthToken: Boolean(this.getAccessToken()),
      grantedScopes: [...this.accountState.grantedScopes],
    };
  }

  public getAccessToken(): string | null {
    return inMemoryWorkspaceToken || (fallbackTokenResolver ? fallbackTokenResolver() : null);
  }

  public setInMemoryToken(token: string | null): void {
    inMemoryWorkspaceToken = token;
    this.accountState.hasOAuthToken = Boolean(this.getAccessToken());
    this.notify();
  }

  public async signInWithGoogle(): Promise<WorkspaceAccountState> {
    try {
      const result = await signInWithPopupSafe(workspaceProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Google OAuth popup succeeded without an access token.');
      }

      inMemoryWorkspaceToken = credential.accessToken;
      this.accountState = {
        ...this.accountState,
        isAuthenticated: true,
        hasOAuthToken: true,
        uid: result.user.uid,
        email: result.user.email || 'machackabook@gmail.com',
        displayName: result.user.displayName || 'Workspace Operator',
        photoURL: result.user.photoURL,
        lastError: null,
      };

      // Verify userinfo profile when token available
      try {
        const info = await this.getUserInfo();
        if (info?.email) {
          this.accountState.email = info.email;
        }
        if (info?.name) {
          this.accountState.displayName = info.name;
        }
        if (info?.picture) {
          this.accountState.photoURL = info.picture;
        }
      } catch {
        // Non-fatal if userinfo endpoint is slow
      }

      this.notify();
      return this.getAccountState();
    } catch (error: any) {
      const msg = error?.message || 'Google Workspace authentication failed.';
      this.accountState.lastError = msg;
      this.notify();
      throw error;
    }
  }

  public async signOutGoogle(): Promise<void> {
    inMemoryWorkspaceToken = null;
    try {
      await signOut(auth);
    } finally {
      inMemoryWorkspaceToken = null;
      this.accountState = {
        ...this.accountState,
        isAuthenticated: false,
        hasOAuthToken: false,
        uid: null,
        email: null,
        displayName: null,
        photoURL: null,
        lastError: null,
      };
      this.notify();
    }
  }

  private async authorizedFetch(url: string, init: RequestInit = {}): Promise<any> {
    const token = this.getAccessToken();
    if (!token) {
      throw new Error('Not signed in with a live Google Workspace OAuth token. Click Sign in with Google in Connectors.');
    }

    const res = await fetch(url, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });

    if (res.status === 401) {
      inMemoryWorkspaceToken = null;
      this.accountState.hasOAuthToken = false;
      this.accountState.lastError = 'OAuth session expired. Please re-authenticate.';
      this.notify();
      throw new Error('Google OAuth token expired (401). Please sign in again.');
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg = errBody?.error?.message || `Google API request failed (${res.status})`;
      throw new Error(msg);
    }

    return res.json();
  }

  public async getUserInfo(): Promise<{ email?: string; name?: string; picture?: string }> {
    return this.authorizedFetch('https://www.googleapis.com/oauth2/v3/userinfo');
  }

  // ==================== DRIVE / DOCS / SHEETS / SLIDES ====================

  public async searchDrive(query = '', mimeTypeFilter?: string, pageSize = 15): Promise<WorkspaceDriveItem[]> {
    const clauses: string[] = ['trashed = false'];
    if (mimeTypeFilter) {
      clauses.push(`mimeType = '${mimeTypeFilter.replace(/'/g, "\\'")}'`);
    }
    if (query.trim()) {
      const sanitized = query.trim().replace(/'/g, "\\'");
      clauses.push(`(name contains '${sanitized}' or fullText contains '${sanitized}')`);
    }
    const qParam = encodeURIComponent(clauses.join(' and '));
    const url = `https://www.googleapis.com/drive/v3/files?pageSize=${pageSize}&q=${qParam}&fields=${encodeURIComponent(
      'files(id,name,mimeType,modifiedTime,webViewLink)'
    )}&orderBy=${encodeURIComponent('modifiedTime desc')}`;
    const data = await this.authorizedFetch(url);
    return (data.files || []) as WorkspaceDriveItem[];
  }

  public async listDocs(query = ''): Promise<WorkspaceDriveItem[]> {
    return this.searchDrive(query, 'application/vnd.google-apps.document', 12);
  }

  public async readDocSummary(docId: string): Promise<{ id: string; title: string; snippet: string }> {
    const data = await this.authorizedFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}`
    );
    const contentBlocks: any[] = data?.body?.content || [];
    const lines: string[] = [];
    for (const block of contentBlocks) {
      const elements = block?.paragraph?.elements || [];
      for (const el of elements) {
        if (el?.textRun?.content) {
          lines.push(el.textRun.content.trim());
        }
      }
      if (lines.join(' ').length > 900) break;
    }
    return {
      id: docId,
      title: data?.title || 'Untitled Document',
      snippet: lines.filter(Boolean).join(' ').slice(0, 900),
    };
  }

  public async listSheets(query = ''): Promise<WorkspaceDriveItem[]> {
    return this.searchDrive(query, 'application/vnd.google-apps.spreadsheet', 12);
  }

  public async readSpreadsheetSummary(sheetId: string): Promise<{
    id: string;
    title: string;
    firstSheetTitle: string;
    previewRows: string[][];
  }> {
    const encodedId = encodeURIComponent(sheetId);
    const meta = await this.authorizedFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}?fields=${encodeURIComponent(
        'properties.title,sheets.properties.title'
      )}`
    );
    const firstSheetTitle = meta?.sheets?.[0]?.properties?.title || 'Sheet';
    const range = encodeURIComponent(`${firstSheetTitle}!A1:F10`);
    const valuesData = await this.authorizedFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values/${range}`
    );
    return {
      id: sheetId,
      title: meta?.properties?.title || 'Untitled Spreadsheet',
      firstSheetTitle,
      previewRows: valuesData?.values || [],
    };
  }

  public async listSlides(query = ''): Promise<WorkspaceDriveItem[]> {
    return this.searchDrive(query, 'application/vnd.google-apps.presentation', 12);
  }

  public async readPresentationSummary(presentationId: string): Promise<{
    id: string;
    title: string;
    slideCount: number;
    snippet: string;
  }> {
    const data = await this.authorizedFetch(
      `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}`
    );
    const slides: any[] = data?.slides || [];
    const textSnippets: string[] = [];
    for (const slide of slides.slice(0, 5)) {
      for (const el of slide.pageElements || []) {
        for (const te of el?.shape?.text?.textElements || []) {
          if (te?.textRun?.content) {
            textSnippets.push(te.textRun.content.trim());
          }
        }
      }
    }
    return {
      id: presentationId,
      title: data?.title || 'Untitled Presentation',
      slideCount: slides.length,
      snippet: textSnippets.filter(Boolean).join(' · ').slice(0, 800),
    };
  }

  // ==================== GMAIL ====================

  public async listGmailMessages(query = '', maxResults = 10): Promise<WorkspaceGmailItem[]> {
    const qParam = query.trim() ? `&q=${encodeURIComponent(query.trim())}` : '';
    const list = await this.authorizedFetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}${qParam}`
    );
    const messages: WorkspaceGmailItem[] = [];
    for (const item of (list?.messages || []).slice(0, maxResults)) {
      const msg = await this.authorizedFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=metadata`
      );
      const headers = msg?.payload?.headers || [];
      const hdr = (name: string) =>
        headers.find((h: any) => String(h.name).toLowerCase() === name.toLowerCase())?.value || '';
      messages.push({
        id: msg.id,
        threadId: msg.threadId,
        from: hdr('From') || 'Unknown',
        to: hdr('To') || '',
        subject: hdr('Subject') || '(No Subject)',
        snippet: msg.snippet || '',
        date: hdr('Date') || new Date(Number(msg.internalDate || Date.now())).toISOString(),
      });
    }
    return messages;
  }

  public async sendGmailMessage(
    draft: { to: string; subject: string; body: string },
    options: { userConfirmed: boolean }
  ): Promise<{ id: string; threadId?: string }> {
    if (options?.userConfirmed !== true) {
      throw new Error('Explicit user confirmation is required before sending an email via Gmail.');
    }
    if (!draft.to.trim() || !draft.subject.trim()) {
      throw new Error('Recipient email and subject are required.');
    }
    const rfc = [
      `To: ${draft.to.trim()}`,
      `Subject: ${draft.subject.trim()}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      draft.body || '',
    ].join('\r\n');

    const raw = btoa(unescape(encodeURIComponent(rfc)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    return this.authorizedFetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    });
  }

  // ==================== CALENDAR ====================

  public async listCalendarEvents(query = '', maxResults = 15): Promise<WorkspaceCalendarEvent[]> {
    const timeMin = new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString();
    const qParam = query.trim() ? `&q=${encodeURIComponent(query.trim())}` : '';
    const data = await this.authorizedFetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(
        timeMin
      )}&maxResults=${maxResults}${qParam}`
    );
    return (data?.items || []).map((ev: any) => ({
      id: ev.id,
      summary: ev.summary || '(Untitled Event)',
      start: ev.start?.dateTime || ev.start?.date || '',
      end: ev.end?.dateTime || ev.end?.date || '',
      location: ev.location || '',
      description: ev.description || '',
      htmlLink: ev.htmlLink || '',
    }));
  }

  public async createCalendarEvent(
    event: { summary: string; startIso: string; endIso?: string; description?: string; location?: string },
    options: { userConfirmed: boolean }
  ): Promise<WorkspaceCalendarEvent> {
    if (options?.userConfirmed !== true) {
      throw new Error('Explicit user confirmation is required before creating a Google Calendar event.');
    }
    const startMs = Date.parse(event.startIso) || Date.now() + 3600_000;
    const endMs = event.endIso ? Date.parse(event.endIso) || startMs + 3600_000 : startMs + 3600_000;
    const ev = await this.authorizedFetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: event.summary,
          description: event.description || '',
          location: event.location || '',
          start: { dateTime: new Date(startMs).toISOString() },
          end: { dateTime: new Date(endMs).toISOString() },
        }),
      }
    );
    return {
      id: ev.id,
      summary: ev.summary || event.summary,
      start: ev.start?.dateTime || ev.start?.date || '',
      end: ev.end?.dateTime || ev.end?.date || '',
      location: ev.location,
      description: ev.description,
      htmlLink: ev.htmlLink,
    };
  }

  // ==================== CONTACTS (PEOPLE API) ====================

  public async searchContacts(query = '', pageSize = 15): Promise<WorkspaceContact[]> {
    const clean = query.trim();
    const url = clean
      ? `https://people.googleapis.com/v1/people:searchContacts?query=${encodeURIComponent(
          clean
        )}&readMask=${encodeURIComponent('names,emailAddresses,phoneNumbers,organizations')}&pageSize=${pageSize}`
      : `https://people.googleapis.com/v1/people/me/connections?personFields=${encodeURIComponent(
          'names,emailAddresses,phoneNumbers,organizations'
        )}&pageSize=${pageSize}`;

    const data = await this.authorizedFetch(url);
    const rawPeople: any[] = clean
      ? (data?.results || []).map((r: any) => r.person).filter(Boolean)
      : data?.connections || [];

    return rawPeople.map((p: any) => ({
      resourceName: p.resourceName || '',
      name: p.names?.[0]?.displayName || 'Unnamed Contact',
      email: p.emailAddresses?.[0]?.value || '',
      phone: p.phoneNumbers?.[0]?.value || '',
      organization: p.organizations?.[0]?.name || '',
    }));
  }

  // ==================== TASKS ====================

  public async listTaskLists(): Promise<WorkspaceTaskList[]> {
    const data = await this.authorizedFetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists');
    return (data?.items || []).map((l: any) => ({
      id: l.id,
      title: l.title || 'Tasks',
    }));
  }

  public async listTasks(listId = '@default', maxResults = 20): Promise<WorkspaceTaskItem[]> {
    const data = await this.authorizedFetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks?maxResults=${maxResults}&showCompleted=false`
    );
    return (data?.items || []).map((t: any) => ({
      id: t.id,
      listId,
      title: t.title || '(Untitled Task)',
      notes: t.notes || '',
      status: t.status || 'needsAction',
      due: t.due || '',
    }));
  }

  public async createTask(
    input: { listId?: string; title: string; notes?: string },
    options: { userConfirmed: boolean }
  ): Promise<WorkspaceTaskItem> {
    if (options?.userConfirmed !== true) {
      throw new Error('Explicit user confirmation is required before adding a Google Task.');
    }
    const listId = input.listId || '@default';
    const created = await this.authorizedFetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: input.title,
          notes: input.notes || '',
        }),
      }
    );
    return {
      id: created.id,
      listId,
      title: created.title || input.title,
      notes: created.notes || '',
      status: created.status || 'needsAction',
      due: created.due || '',
    };
  }

  // ==================== FORMS ====================

  public async listForms(query = ''): Promise<WorkspaceDriveItem[]> {
    return this.searchDrive(query, 'application/vnd.google-apps.form', 10);
  }

  public async readFormSummary(formId: string): Promise<{
    id: string;
    title: string;
    description: string;
    questionCount: number;
    responseCount: number;
  }> {
    const encoded = encodeURIComponent(formId);
    const form = await this.authorizedFetch(`https://forms.googleapis.com/v1/forms/${encoded}`);
    let responseCount = 0;
    try {
      const resp = await this.authorizedFetch(`https://forms.googleapis.com/v1/forms/${encoded}/responses`);
      responseCount = (resp?.responses || []).length;
    } catch {
      responseCount = 0;
    }
    return {
      id: formId,
      title: form?.info?.title || 'Untitled Form',
      description: form?.info?.description || '',
      questionCount: (form?.items || []).length,
      responseCount,
    };
  }

  // ==================== CLASSROOM ====================

  public async listCourses(): Promise<WorkspaceCourse[]> {
    const data = await this.authorizedFetch(
      'https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE&pageSize=20'
    );
    return (data?.courses || []).map((c: any) => ({
      id: c.id,
      name: c.name || 'Untitled Course',
      section: c.section || '',
      courseState: c.courseState || 'ACTIVE',
      alternateLink: c.alternateLink || '',
    }));
  }

  public async listCourseWork(courseId: string): Promise<WorkspaceCourseWork[]> {
    const data = await this.authorizedFetch(
      `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork?pageSize=15`
    );
    return (data?.courseWork || []).map((cw: any) => ({
      id: cw.id,
      courseId,
      title: cw.title || 'Coursework',
      state: cw.state || '',
      dueDate: cw.dueDate
        ? `${cw.dueDate.year}-${String(cw.dueDate.month).padStart(2, '0')}-${String(cw.dueDate.day).padStart(2, '0')}`
        : '',
      alternateLink: cw.alternateLink || '',
    }));
  }

  // ==================== YOUTUBE ====================

  public async searchYouTube(query = '', maxResults = 10): Promise<WorkspaceYouTubeItem[]> {
    const clean = query.trim();
    const url = clean
      ? `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=${maxResults}&type=video&q=${encodeURIComponent(
          clean
        )}`
      : `https://www.googleapis.com/youtube/v3/playlists?part=snippet&mine=true&maxResults=${maxResults}`;
    const data = await this.authorizedFetch(url);
    return (data?.items || []).map((it: any) => {
      const videoId = it?.id?.videoId || it?.id;
      return {
        id: String(videoId || ''),
        title: it?.snippet?.title || 'YouTube Item',
        channelTitle: it?.snippet?.channelTitle || 'YouTube',
        description: it?.snippet?.description || '',
        url: it?.id?.videoId
          ? `https://www.youtube.com/watch?v=${encodeURIComponent(it.id.videoId)}`
          : `https://www.youtube.com/playlist?list=${encodeURIComponent(String(it.id || ''))}`,
        kind: it?.id?.videoId ? 'youtube#video' : 'youtube#playlist',
      };
    });
  }
}

export const googleWorkspaceService = new GoogleWorkspaceService();
