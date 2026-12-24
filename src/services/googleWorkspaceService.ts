/**
 * Unified Google Workspace & Personal Account Service
 *
 * Manages client-side Firebase Google OAuth for all 31 provisioned Workspace scopes:
 * Drive (+ Picker metadata), Gmail (read, send, modify), Calendar (read + write),
 * Contacts (People API read + write), Tasks (read + write), Docs (read + write),
 * Sheets (read + write), Slides (read + write), Forms (body read/write + responses),
 * Classroom (courses + coursework), Google Chat (spaces + messages), Google Meet
 * (spaces read + create), YouTube (read), and UserInfo.
 *
 * Security Invariants:
 * - OAuth access tokens are stored strictly in memory (never localStorage/sessionStorage).
 * - Cleared automatically on sign-out or auth state nullification.
 * - Zero fake/mocked auth fallback or fabricated Workspace data.
 * - All IDs inserted into REST endpoints use encodeURIComponent().
 * - Every mutating/destructive operation requires explicit options.userConfirmed === true.
 * - Sheets queries resolve actual sheet titles dynamically from spreadsheet metadata first.
 */

import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, popupRedirectResolver } from './firebase';
import { gaiaAuthSession } from '../authSessionClient';

export const GOOGLE_CLOUD_PROJECT_ID = 'gen-lang-client-0888224403';

export const APPROVED_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/contacts',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/tasks.readonly',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/presentations.readonly',
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.messages.readonly',
  'https://www.googleapis.com/auth/chat.messages.create',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/youtube.readonly',
] as const;

export interface WorkspaceSessionProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  connectedAt: string;
}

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
  connectedAccounts: WorkspaceSessionProfile[];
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
  labelIds?: string[];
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

export interface WorkspaceMeetSpace {
  name: string;
  meetingUri: string;
  meetingCode: string;
}

export interface WorkspaceChatSpace {
  name: string;
  displayName: string;
  spaceType?: string;
  singleUserBotDm?: boolean;
}

export interface WorkspaceChatMessage {
  name: string;
  text: string;
  senderName: string;
  createTime: string;
}

export interface WorkspacePickerFile {
  id: string;
  name: string;
  mimeType: string;
  url?: string;
}

export interface PendingWorkspaceMutation {
  id: string;
  type:
    | 'gmail_send'
    | 'gmail_modify'
    | 'calendar_create'
    | 'task_create'
    | 'task_complete'
    | 'drive_create_file'
    | 'drive_create_folder'
    | 'doc_create'
    | 'doc_append'
    | 'sheet_create'
    | 'sheet_append'
    | 'slide_create'
    | 'form_create'
    | 'contact_create'
    | 'meet_create'
    | 'chat_send';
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

// Strictly in-memory OAuth access token storage (supports multiple signed-in Google accounts)
let inMemoryWorkspaceToken: string | null = null;
const inMemoryAccountTokens = new Map<string, { profile: WorkspaceSessionProfile; token: string }>();
let fallbackTokenResolver: (() => string | null) | null = null;

export function registerFallbackWorkspaceTokenResolver(resolver: () => string | null): void {
  fallbackTokenResolver = resolver;
}

function assertUserConfirmed(options: { userConfirmed: boolean } | undefined, actionLabel: string): void {
  if (options?.userConfirmed !== true) {
    throw new Error(`Explicit user confirmation (userConfirmed: true) is required before ${actionLabel}.`);
  }
}

let pickerScriptPromise: Promise<void> | null = null;

function loadGooglePickerApi(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker is only available in a browser window.'));
  }
  const win = window as any;
  if (win.google?.picker?.PickerBuilder) {
    return Promise.resolve();
  }
  if (!pickerScriptPromise) {
    pickerScriptPromise = new Promise<void>((resolve, reject) => {
      const loadPickerModule = () => {
        if (!win.gapi) {
          reject(new Error('Google API loader (gapi) did not initialize.'));
          return;
        }
        win.gapi.load('picker', {
          callback: () => resolve(),
          onerror: () => reject(new Error('Failed to load Google Picker API module.')),
        });
      };

      if (win.gapi) {
        loadPickerModule();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://apis.google.com/js/api.js';
      script.async = true;
      script.defer = true;
      script.onload = loadPickerModule;
      script.onerror = () => {
        pickerScriptPromise = null;
        reject(new Error('Failed to load https://apis.google.com/js/api.js for Google Picker.'));
      };
      document.head.appendChild(script);
    });
  }
  return pickerScriptPromise;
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
    connectedAccounts: [],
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
            connectedAccounts: this.listConnectedAccounts(),
          };
        } else {
          inMemoryWorkspaceToken = null;
          inMemoryAccountTokens.clear();
          this.accountState = {
            ...this.accountState,
            isAuthenticated: false,
            hasOAuthToken: false,
            uid: null,
            email: null,
            displayName: null,
            photoURL: null,
            connectedAccounts: [],
          };
        }
        this.notify();
      });
    }
  }

  public listConnectedAccounts(): WorkspaceSessionProfile[] {
    return Array.from(inMemoryAccountTokens.values()).map((entry) => ({ ...entry.profile }));
  }

  public switchActiveAccount(email: string): WorkspaceAccountState {
    const normalized = email.trim().toLowerCase();
    const entry = inMemoryAccountTokens.get(normalized);
    if (!entry) {
      throw new Error(`No active in-memory OAuth session found for ${email}. Sign in with Google first.`);
    }
    inMemoryWorkspaceToken = entry.token;
    this.accountState = {
      ...this.accountState,
      isAuthenticated: true,
      hasOAuthToken: true,
      uid: entry.profile.uid,
      email: entry.profile.email,
      displayName: entry.profile.displayName,
      photoURL: entry.profile.photoURL,
      lastError: null,
      connectedAccounts: this.listConnectedAccounts(),
    };
    this.notify();
    return this.getAccountState();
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
      connectedAccounts: this.listConnectedAccounts(),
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

  public async signInWithGoogle(options?: { loginHint?: string; forceConsent?: boolean }): Promise<WorkspaceAccountState> {
    try {
      const provider = new GoogleAuthProvider();
      APPROVED_WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
      const customParams: Record<string, string> = {
        prompt: options?.forceConsent ? 'consent select_account' : 'select_account',
      };
      if (options?.loginHint) {
        customParams.login_hint = options.loginHint;
      }
      provider.setCustomParameters(customParams);

      const result = await signInWithPopup(auth, provider, popupRedirectResolver);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Google OAuth popup succeeded without returning an OAuth access token.');
      }

      inMemoryWorkspaceToken = credential.accessToken;
      let resolvedEmail = result.user.email || '';
      let resolvedName = result.user.displayName || 'Google Workspace User';
      let resolvedPhoto = result.user.photoURL || null;

      try {
        const info = await this.getUserInfo();
        if (info?.email) resolvedEmail = info.email;
        if (info?.name) resolvedName = info.name;
        if (info?.picture) resolvedPhoto = info.picture;
      } catch {
        // Non-fatal if userinfo endpoint is slow; Firebase Auth profile remains valid
      }

      const profile: WorkspaceSessionProfile = {
        uid: result.user.uid,
        email: resolvedEmail || result.user.uid,
        displayName: resolvedName,
        photoURL: resolvedPhoto,
        connectedAt: new Date().toISOString(),
      };
      inMemoryAccountTokens.set(profile.email.toLowerCase(), {
        profile,
        token: credential.accessToken,
      });

      this.accountState = {
        ...this.accountState,
        isAuthenticated: true,
        hasOAuthToken: true,
        uid: profile.uid,
        email: profile.email,
        displayName: profile.displayName,
        photoURL: profile.photoURL,
        lastError: null,
        connectedAccounts: this.listConnectedAccounts(),
      };

      // Also persist verified Google identity into server persistent account registry & authorize full system Bearer token
      try {
        await gaiaAuthSession.verifyAndSaveGoogleAccount(credential.accessToken);
      } catch {
        // Workspace client OAuth remains active even if server-side persistence is unavailable
      }

      this.notify();
      return this.getAccountState();
    } catch (error: any) {
      const code = error?.code ? `${error.code}: ` : '';
      const msg = `${code}${error?.message || 'Google Workspace authentication failed.'}`;
      this.accountState.lastError = msg;
      this.notify();
      throw new Error(msg);
    }
  }

  public async signOutGoogle(): Promise<void> {
    inMemoryWorkspaceToken = null;
    inMemoryAccountTokens.clear();
    try {
      await signOut(auth);
    } finally {
      inMemoryWorkspaceToken = null;
      inMemoryAccountTokens.clear();
      this.accountState = {
        ...this.accountState,
        isAuthenticated: false,
        hasOAuthToken: false,
        uid: null,
        email: null,
        displayName: null,
        photoURL: null,
        lastError: null,
        connectedAccounts: [],
      };
      this.notify();
    }
  }

  private async authorizedFetch(url: string, init: RequestInit = {}): Promise<any> {
    const token = this.getAccessToken();
    if (!token) {
      throw new Error('Not signed in with a live Google Workspace OAuth token. Click Sign in with Google first.');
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
      this.accountState.lastError = 'Google OAuth session expired (401). Please sign in again.';
      this.notify();
      throw new Error('Google OAuth token expired (401). Please sign in again.');
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const rawMsg = errBody?.error?.message || `Google API request failed (${res.status})`;
      if (url.includes('chat.googleapis.com') && (res.status === 404 || rawMsg.includes('Chat app not found'))) {
        throw new Error(
          `Google Chat app not configured or consumer account used (${res.status}). Requires a Business/Enterprise Google Workspace account and one-time Chat app setup at https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${GOOGLE_CLOUD_PROJECT_ID} — Upstream: ${rawMsg}`
        );
      }
      throw new Error(rawMsg);
    }

    if (res.status === 204) {
      return {};
    }
    return res.json();
  }

  public async getUserInfo(): Promise<{ email?: string; name?: string; picture?: string }> {
    return this.authorizedFetch('https://www.googleapis.com/oauth2/v3/userinfo');
  }

  // ==================== GOOGLE PICKER ====================

  public async openGooglePicker(onPicked: (files: WorkspacePickerFile[]) => void): Promise<void> {
    const accessToken = this.getAccessToken();
    if (!accessToken) {
      throw new Error('Sign in with Google first to open Google Picker.');
    }
    await loadGooglePickerApi();
    const googleApi = (window as any).google;
    const pickerOrigin =
      window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
        ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
        : window.location.origin;

    const picker = new googleApi.picker.PickerBuilder()
      .addView(googleApi.picker.ViewId.DOCS)
      .setOAuthToken(accessToken)
      .setOrigin(pickerOrigin)
      .setCallback((data: any) => {
        if (data?.action === googleApi.picker.Action.PICKED && Array.isArray(data.docs)) {
          const picked: WorkspacePickerFile[] = data.docs.map((doc: any) => ({
            id: String(doc.id || ''),
            name: String(doc.name || 'Untitled File'),
            mimeType: String(doc.mimeType || 'application/octet-stream'),
            url: doc.url ? String(doc.url) : undefined,
          }));
          onPicked(picked);
        }
      })
      .build();

    picker.setVisible(true);
  }

  // ==================== DRIVE ====================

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

  public async createDriveFolder(
    name: string,
    options: { userConfirmed: boolean }
  ): Promise<WorkspaceDriveItem> {
    assertUserConfirmed(options, 'creating a Google Drive folder');
    const cleanName = name.trim();
    if (!cleanName) throw new Error('Folder name is required.');
    const created = await this.authorizedFetch(
      `https://www.googleapis.com/drive/v3/files?fields=${encodeURIComponent('id,name,mimeType,modifiedTime,webViewLink')}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          mimeType: 'application/vnd.google-apps.folder',
        }),
      }
    );
    return created as WorkspaceDriveItem;
  }

  public async createDriveTextFile(
    input: { name: string; content: string; mimeType?: string },
    options: { userConfirmed: boolean }
  ): Promise<WorkspaceDriveItem> {
    assertUserConfirmed(options, 'creating a Google Drive file');
    const cleanName = input.name.trim();
    if (!cleanName) throw new Error('File name is required.');
    const mimeType = input.mimeType || 'text/plain';
    const boundary = `gaia_drive_${Date.now()}`;
    const metadata = JSON.stringify({ name: cleanName, mimeType });
    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadata,
      `--${boundary}`,
      `Content-Type: ${mimeType}; charset=UTF-8`,
      '',
      input.content || '',
      `--${boundary}--`,
    ].join('\r\n');

    const created = await this.authorizedFetch(
      `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${encodeURIComponent(
        'id,name,mimeType,modifiedTime,webViewLink'
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: multipartBody,
      }
    );
    return created as WorkspaceDriveItem;
  }

  // ==================== DOCS ====================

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

  public async createDoc(
    input: { title: string; initialText?: string },
    options: { userConfirmed: boolean }
  ): Promise<{ id: string; title: string }> {
    assertUserConfirmed(options, 'creating a Google Doc');
    const cleanTitle = input.title.trim();
    if (!cleanTitle) throw new Error('Document title is required.');
    const created = await this.authorizedFetch('https://docs.googleapis.com/v1/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: cleanTitle }),
    });
    const docId = String(created.documentId || '');
    if (docId && input.initialText?.trim()) {
      await this.appendTextToDoc(docId, input.initialText, { userConfirmed: true });
    }
    return { id: docId, title: created.title || cleanTitle };
  }

  public async appendTextToDoc(
    docId: string,
    text: string,
    options: { userConfirmed: boolean }
  ): Promise<{ id: string }> {
    assertUserConfirmed(options, 'editing a Google Doc');
    if (!docId.trim() || !text) throw new Error('Document ID and text are required.');
    await this.authorizedFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}:batchUpdate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                endOfSegmentLocation: {},
                text: `${text}\n`,
              },
            },
          ],
        }),
      }
    );
    return { id: docId };
  }

  // ==================== SHEETS ====================

  public async listSheets(query = ''): Promise<WorkspaceDriveItem[]> {
    return this.searchDrive(query, 'application/vnd.google-apps.spreadsheet', 12);
  }

  public async readSpreadsheetSummary(sheetId: string): Promise<{
    id: string;
    title: string;
    firstSheetTitle: string;
    sheetTitles: string[];
    previewRows: string[][];
  }> {
    const encodedId = encodeURIComponent(sheetId);
    const meta = await this.authorizedFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}?fields=${encodeURIComponent(
        'properties.title,sheets.properties.title'
      )}`
    );
    const sheetTitles: string[] = (meta?.sheets || [])
      .map((s: any) => s?.properties?.title)
      .filter((t: any): t is string => typeof t === 'string' && t.length > 0);
    const firstSheetTitle = sheetTitles[0] || 'Sheet';
    const quotedSheet = `'${firstSheetTitle.replace(/'/g, "''")}'`;
    const range = encodeURIComponent(`${quotedSheet}!A1:F10`);
    const valuesData = await this.authorizedFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values/${range}`
    );
    return {
      id: sheetId,
      title: meta?.properties?.title || 'Untitled Spreadsheet',
      firstSheetTitle,
      sheetTitles,
      previewRows: valuesData?.values || [],
    };
  }

  public async createSpreadsheet(
    title: string,
    options: { userConfirmed: boolean }
  ): Promise<{ id: string; title: string; spreadsheetUrl?: string }> {
    assertUserConfirmed(options, 'creating a Google Sheet');
    const cleanTitle = title.trim();
    if (!cleanTitle) throw new Error('Spreadsheet title is required.');
    const created = await this.authorizedFetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ properties: { title: cleanTitle } }),
    });
    return {
      id: String(created.spreadsheetId || ''),
      title: created?.properties?.title || cleanTitle,
      spreadsheetUrl: created.spreadsheetUrl,
    };
  }

  public async appendSheetRow(
    input: { sheetId: string; values: string[]; sheetTitle?: string },
    options: { userConfirmed: boolean }
  ): Promise<{ updatedRange: string }> {
    assertUserConfirmed(options, 'appending a row to a Google Sheet');
    const encodedId = encodeURIComponent(input.sheetId);
    let targetSheet = input.sheetTitle?.trim();
    if (!targetSheet) {
      const meta = await this.authorizedFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}?fields=${encodeURIComponent(
          'sheets.properties.title'
        )}`
      );
      targetSheet = meta?.sheets?.[0]?.properties?.title;
      if (!targetSheet) {
        throw new Error('Could not resolve target sheet tab name from spreadsheet metadata.');
      }
    }
    const quotedSheet = `'${targetSheet.replace(/'/g, "''")}'`;
    const range = encodeURIComponent(`${quotedSheet}!A1`);
    const data = await this.authorizedFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values/${range}:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [input.values] }),
      }
    );
    return { updatedRange: data?.updates?.updatedRange || `${targetSheet}!A1` };
  }

  // ==================== SLIDES ====================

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

  public async createPresentation(
    title: string,
    options: { userConfirmed: boolean }
  ): Promise<{ id: string; title: string }> {
    assertUserConfirmed(options, 'creating a Google Slides presentation');
    const cleanTitle = title.trim();
    if (!cleanTitle) throw new Error('Presentation title is required.');
    const created = await this.authorizedFetch('https://slides.googleapis.com/v1/presentations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: cleanTitle }),
    });
    return {
      id: String(created.presentationId || ''),
      title: created.title || cleanTitle,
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
        labelIds: Array.isArray(msg.labelIds) ? msg.labelIds : [],
      });
    }
    return messages;
  }

  public async sendGmailMessage(
    draft: { to: string; subject: string; body: string },
    options: { userConfirmed: boolean }
  ): Promise<{ id: string; threadId?: string }> {
    assertUserConfirmed(options, 'sending an email via Gmail');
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

  public async modifyGmailMessageLabels(
    input: { messageId: string; addLabelIds?: string[]; removeLabelIds?: string[] },
    options: { userConfirmed: boolean }
  ): Promise<{ id: string; labelIds: string[] }> {
    assertUserConfirmed(options, 'modifying Gmail message labels');
    const data = await this.authorizedFetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(input.messageId)}/modify`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addLabelIds: input.addLabelIds || [],
          removeLabelIds: input.removeLabelIds || [],
        }),
      }
    );
    return { id: data.id || input.messageId, labelIds: data.labelIds || [] };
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
    assertUserConfirmed(options, 'creating a Google Calendar event');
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

  public async createContact(
    input: { givenName: string; familyName?: string; email?: string; phone?: string },
    options: { userConfirmed: boolean }
  ): Promise<WorkspaceContact> {
    assertUserConfirmed(options, 'creating a Google Contact');
    if (!input.givenName.trim()) throw new Error('Contact given name is required.');
    const body: Record<string, any> = {
      names: [{ givenName: input.givenName.trim(), familyName: input.familyName?.trim() || '' }],
    };
    if (input.email?.trim()) body.emailAddresses = [{ value: input.email.trim() }];
    if (input.phone?.trim()) body.phoneNumbers = [{ value: input.phone.trim() }];
    const p = await this.authorizedFetch('https://people.googleapis.com/v1/people:createContact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return {
      resourceName: p.resourceName || '',
      name: p.names?.[0]?.displayName || input.givenName,
      email: p.emailAddresses?.[0]?.value || input.email || '',
      phone: p.phoneNumbers?.[0]?.value || input.phone || '',
      organization: p.organizations?.[0]?.name || '',
    };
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
    assertUserConfirmed(options, 'adding a Google Task');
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

  public async completeTask(
    input: { listId?: string; taskId: string },
    options: { userConfirmed: boolean }
  ): Promise<WorkspaceTaskItem> {
    assertUserConfirmed(options, 'marking a Google Task as completed');
    const listId = input.listId || '@default';
    const updated = await this.authorizedFetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(
        input.taskId
      )}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'completed' }),
      }
    );
    return {
      id: updated.id || input.taskId,
      listId,
      title: updated.title || '(Completed Task)',
      notes: updated.notes || '',
      status: updated.status || 'completed',
      due: updated.due || '',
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

  public async createForm(
    input: { title: string; documentTitle?: string },
    options: { userConfirmed: boolean }
  ): Promise<{ id: string; title: string; responderUri?: string }> {
    assertUserConfirmed(options, 'creating a Google Form');
    const cleanTitle = input.title.trim();
    if (!cleanTitle) throw new Error('Form title is required.');
    const created = await this.authorizedFetch('https://forms.googleapis.com/v1/forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        info: {
          title: cleanTitle,
          documentTitle: input.documentTitle?.trim() || cleanTitle,
        },
      }),
    });
    return {
      id: String(created.formId || ''),
      title: created?.info?.title || cleanTitle,
      responderUri: created.responderUri,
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

  // ==================== GOOGLE MEET ====================

  public async createMeetSpace(options: { userConfirmed: boolean }): Promise<WorkspaceMeetSpace> {
    assertUserConfirmed(options, 'creating a Google Meet space');
    const created = await this.authorizedFetch('https://meet.googleapis.com/v2/spaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    return {
      name: String(created.name || ''),
      meetingUri: String(created.meetingUri || ''),
      meetingCode: String(created.meetingCode || ''),
    };
  }

  public async getMeetSpace(spaceNameOrCode: string): Promise<WorkspaceMeetSpace> {
    const clean = spaceNameOrCode.trim().replace(/^spaces\//, '');
    if (!clean) throw new Error('Meet space code or resource name is required.');
    const data = await this.authorizedFetch(`https://meet.googleapis.com/v2/spaces/${encodeURIComponent(clean)}`);
    return {
      name: String(data.name || `spaces/${clean}`),
      meetingUri: String(data.meetingUri || ''),
      meetingCode: String(data.meetingCode || clean),
    };
  }

  // ==================== GOOGLE CHAT ====================

  public async listChatSpaces(pageSize = 20): Promise<WorkspaceChatSpace[]> {
    const data = await this.authorizedFetch(
      `https://chat.googleapis.com/v1/spaces?pageSize=${pageSize}`
    );
    return (data?.spaces || []).map((s: any) => ({
      name: String(s.name || ''),
      displayName: String(s.displayName || s.name || 'Chat Space'),
      spaceType: s.spaceType,
      singleUserBotDm: Boolean(s.singleUserBotDm),
    }));
  }

  public async listChatMessages(spaceName: string, pageSize = 15): Promise<WorkspaceChatMessage[]> {
    const normalized = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
    const safeSpaceId = encodeURIComponent(normalized.replace(/^spaces\//, ''));
    const data = await this.authorizedFetch(
      `https://chat.googleapis.com/v1/spaces/${safeSpaceId}/messages?pageSize=${pageSize}`
    );
    return (data?.messages || []).map((m: any) => ({
      name: String(m.name || ''),
      text: String(m.text || ''),
      senderName: String(m.sender?.displayName || m.sender?.name || 'Member'),
      createTime: String(m.createTime || ''),
    }));
  }

  public async createChatMessage(
    input: { spaceName: string; text: string },
    options: { userConfirmed: boolean }
  ): Promise<WorkspaceChatMessage> {
    assertUserConfirmed(options, 'posting a Google Chat message');
    if (!input.spaceName.trim() || !input.text.trim()) {
      throw new Error('Chat space name and message text are required.');
    }
    const safeSpaceId = encodeURIComponent(input.spaceName.trim().replace(/^spaces\//, ''));
    const created = await this.authorizedFetch(
      `https://chat.googleapis.com/v1/spaces/${safeSpaceId}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: input.text.trim() }),
      }
    );
    return {
      name: String(created.name || ''),
      text: String(created.text || input.text.trim()),
      senderName: String(created.sender?.displayName || 'You'),
      createTime: String(created.createTime || new Date().toISOString()),
    };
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
