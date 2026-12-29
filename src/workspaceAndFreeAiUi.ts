/**
 * Unified Google Workspace Integrations (31 OAuth Scopes) +
 * All 11 Non-Paid-API-Key Gemini AI Instances Studio UI
 *
 * Mounts inside `#tab-workspace-ai` in `#main-hud`.
 * Security & Design Rules:
 * - Safe DOM construction only (document.createElement + textContent; zero raw innerHTML).
 * - Zero fake/mocked Workspace data when signed out.
 * - Mandatory in-app Confirmation Modal for every mutating Workspace operation.
 * - Zero API key input boxes and zero paid-only Gemini models.
 */

import {
  APPROVED_WORKSPACE_SCOPES,
  GOOGLE_CLOUD_PROJECT_ID,
  googleWorkspaceService,
  type WorkspaceAccountState,
} from './services/googleWorkspaceService.ts';
import { gaiaAuthSession } from './authSessionClient.ts';

interface FreeTierModelInfo {
  id: string;
  label: string;
  category: 'text' | 'embedding' | 'decision' | 'audio' | 'live';
  apiVersion: 'v1' | 'v1beta';
  sdkSurface: string;
  paidKeyRequired: false;
  endpoint: string;
  thinkingLevels?: string[];
  defaultThinkingLevel?: string;
  capabilities: string[];
  description: string;
}

type WorkspaceToolId =
  | 'drive'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'forms'
  | 'gmail'
  | 'calendar'
  | 'contacts'
  | 'tasks'
  | 'classroom'
  | 'meet'
  | 'chat'
  | 'youtube';

type AiStudioTabId = 'text' | 'embedding' | 'decision' | 'speech' | 'live';

const WORKSPACE_TOOLS: ReadonlyArray<{ id: WorkspaceToolId; label: string }> = [
  { id: 'drive', label: 'Drive/Picker' },
  { id: 'docs', label: 'Docs' },
  { id: 'sheets', label: 'Sheets' },
  { id: 'slides', label: 'Slides' },
  { id: 'forms', label: 'Forms' },
  { id: 'gmail', label: 'Gmail' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'classroom', label: 'Classroom' },
  { id: 'meet', label: 'Meet' },
  { id: 'chat', label: 'Chat' },
  { id: 'youtube', label: 'YouTube' },
];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createGoogleGIcon(): SVGSVGElement {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('aria-hidden', 'true');

  const paths: Array<{ d: string; fill: string }> = [
    {
      d: 'M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z',
      fill: '#4285F4',
    },
    {
      d: 'M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z',
      fill: '#34A853',
    },
    {
      d: 'M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z',
      fill: '#FBBC05',
    },
    {
      d: 'M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z',
      fill: '#EA4335',
    },
  ];

  for (const p of paths) {
    const pathEl = document.createElementNS(svgNS, 'path');
    pathEl.setAttribute('d', p.d);
    pathEl.setAttribute('fill', p.fill);
    svg.appendChild(pathEl);
  }
  return svg;
}

function formatJsonPreview(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function initWorkspaceAndFreeAiUi(): void {
  const host = document.getElementById('tab-workspace-ai');
  if (!host || host.dataset.mounted === '1') return;
  host.dataset.mounted = '1';

  let wsState: WorkspaceAccountState = googleWorkspaceService.getAccountState();
  let activeWorkspaceTool: WorkspaceToolId = 'drive';
  let activeAiTab: AiStudioTabId = 'text';
  let freeInstances: FreeTierModelInfo[] = [];
  let apiKeyConfigured = false;
  let activeLiveWs: WebSocket | null = null;
  let activeMicStream: MediaStream | null = null;
  let activeAudioCtx: AudioContext | null = null;

  // Confirmation modal state
  let pendingConfirmAction: {
    title: string;
    summary: string;
    run: () => Promise<void>;
  } | null = null;

  const root = el('div', 'space-y-3 mono text-[10.5px]');
  root.setAttribute('data-testid', 'workspace-free-ai-panel');
  host.appendChild(root);

  // ==================== IN-APP CONFIRMATION MODAL ====================
  const confirmBackdrop = el(
    'div',
    'fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4',
  );
  confirmBackdrop.setAttribute('role', 'dialog');
  confirmBackdrop.setAttribute('aria-modal', 'true');
  confirmBackdrop.setAttribute('aria-label', 'Confirm Google Workspace Action');
  const confirmCard = el(
    'div',
    'w-full max-w-sm rounded-xl bg-slate-900 border border-amber-400/50 p-4 space-y-3 shadow-2xl mono text-[11px]',
  );
  const confirmHeading = el('h3', 'text-amber-300 font-bold text-xs', 'Confirm Workspace Write Action');
  const confirmSummary = el('p', 'text-slate-200 text-[10.5px] leading-relaxed whitespace-pre-wrap', '');
  const confirmBtnRow = el('div', 'flex justify-end gap-2 pt-1');
  const confirmCancelBtn = el(
    'button',
    'px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600',
    'Cancel',
  );
  confirmCancelBtn.type = 'button';
  const confirmProceedBtn = el(
    'button',
    'px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold',
    'Confirm & Execute',
  );
  confirmProceedBtn.type = 'button';
  confirmBtnRow.append(confirmCancelBtn, confirmProceedBtn);
  confirmCard.append(confirmHeading, confirmSummary, confirmBtnRow);
  confirmBackdrop.appendChild(confirmCard);
  document.body.appendChild(confirmBackdrop);

  function closeConfirmModal(): void {
    pendingConfirmAction = null;
    confirmBackdrop.classList.add('hidden');
    confirmBackdrop.classList.remove('flex');
  }

  function requestWorkspaceConfirmation(title: string, summary: string, run: () => Promise<void>): void {
    pendingConfirmAction = { title, summary, run };
    confirmHeading.textContent = title;
    confirmSummary.textContent = summary;
    confirmBackdrop.classList.remove('hidden');
    confirmBackdrop.classList.add('flex');
  }

  confirmCancelBtn.addEventListener('click', () => closeConfirmModal());
  confirmProceedBtn.addEventListener('click', async () => {
    const action = pendingConfirmAction;
    if (!action) return;
    confirmProceedBtn.disabled = true;
    confirmProceedBtn.textContent = 'Executing...';
    try {
      await action.run();
      closeConfirmModal();
    } catch (err: any) {
      wsStatusBox.textContent = `Error: ${err?.message || 'Workspace action failed'}`;
      wsStatusBox.className =
        'rounded-lg bg-rose-950/60 border border-rose-500/40 px-2.5 py-1.5 text-[10px] text-rose-200 whitespace-pre-wrap';
      closeConfirmModal();
    } finally {
      confirmProceedBtn.disabled = false;
      confirmProceedBtn.textContent = 'Confirm & Execute';
    }
  });

  // ==================== SECTION 1: GOOGLE WORKSPACE HUB ====================
  const wsSection = el('section', 'rounded-xl bg-slate-900/90 border border-sky-500/35 p-3 space-y-2.5');
  const wsHeader = el('div', 'flex items-center justify-between gap-2');
  const wsTitleWrap = el('div', 'space-y-0.5');
  wsTitleWrap.append(
    el('h2', 'text-sky-300 font-bold text-[11.5px]', 'Google Workspace Integrations'),
    el(
      'div',
      'text-[9.5px] text-slate-400',
      `${APPROVED_WORKSPACE_SCOPES.length} OAuth scopes · Project ${GOOGLE_CLOUD_PROJECT_ID}`,
    ),
  );
  const wsAuthBadge = el(
    'span',
    'px-2 py-0.5 rounded text-[9px] font-semibold border border-slate-600 bg-slate-800 text-slate-300',
    'SIGNED OUT',
  );
  wsHeader.append(wsTitleWrap, wsAuthBadge);

  const wsAuthBar = el('div', 'flex flex-wrap items-center gap-1.5');
  const googleSignInBtn = el(
    'button',
    'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 font-semibold text-[10.5px] shadow transition',
  );
  googleSignInBtn.type = 'button';
  googleSignInBtn.setAttribute('aria-label', 'Sign in with Google');
  googleSignInBtn.append(createGoogleGIcon(), el('span', '', 'Sign in with Google'));

  const addAccountBtn = el(
    'button',
    'hidden px-2.5 py-1.5 rounded-lg bg-sky-600/30 hover:bg-sky-600/45 text-sky-200 border border-sky-400/40 text-[10px] font-semibold',
    '+ Add Account',
  );
  addAccountBtn.type = 'button';

  const signOutBtn = el(
    'button',
    'hidden px-2.5 py-1.5 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 text-rose-200 border border-rose-400/40 text-[10px] font-semibold',
    'Sign Out',
  );
  signOutBtn.type = 'button';

  wsAuthBar.append(googleSignInBtn, addAccountBtn, signOutBtn);

  const accountSwitcherRow = el('div', 'hidden flex flex-wrap gap-1');

  const wsStatusBox = el(
    'div',
    'rounded-lg bg-slate-950/80 border border-slate-700/70 px-2.5 py-1.5 text-[10px] text-slate-300 whitespace-pre-wrap',
    'Sign in with Google to access live Drive, Picker, Docs, Sheets, Slides, Forms, Gmail, Calendar, Contacts, Tasks, Classroom, Meet, Chat, and YouTube. Tokens stay strictly in memory.',
  );

  const wsToolNav = el('div', 'flex flex-wrap gap-1');
  const wsToolButtons = new Map<WorkspaceToolId, HTMLButtonElement>();
  for (const tool of WORKSPACE_TOOLS) {
    const btn = el(
      'button',
      'px-2 py-1 rounded text-[9.5px] border transition',
      tool.label,
    );
    btn.type = 'button';
    btn.setAttribute('data-ws-tool', tool.id);
    btn.addEventListener('click', () => {
      activeWorkspaceTool = tool.id;
      renderWorkspaceToolArea();
    });
    wsToolButtons.set(tool.id, btn);
    wsToolNav.appendChild(btn);
  }

  const wsToolBody = el('div', 'rounded-lg bg-slate-950/75 border border-slate-800 p-2.5 space-y-2');
  const wsOutputPre = el(
    'pre',
    'rounded-lg bg-slate-950 border border-slate-800 p-2 text-[9.5px] text-cyan-200 max-h-40 overflow-y-auto whitespace-pre-wrap break-words',
    'No live Workspace data fetched yet. Sign in with Google and run a query.',
  );

  wsSection.append(wsHeader, wsAuthBar, accountSwitcherRow, wsStatusBox, wsToolNav, wsToolBody, wsOutputPre);
  root.appendChild(wsSection);

  function setWsStatus(text: string, kind: 'info' | 'ok' | 'error' = 'info'): void {
    wsStatusBox.textContent = text;
    if (kind === 'error') {
      wsStatusBox.className =
        'rounded-lg bg-rose-950/60 border border-rose-500/40 px-2.5 py-1.5 text-[10px] text-rose-200 whitespace-pre-wrap';
    } else if (kind === 'ok') {
      wsStatusBox.className =
        'rounded-lg bg-emerald-950/60 border border-emerald-500/40 px-2.5 py-1.5 text-[10px] text-emerald-200 whitespace-pre-wrap';
    } else {
      wsStatusBox.className =
        'rounded-lg bg-slate-950/80 border border-slate-700/70 px-2.5 py-1.5 text-[10px] text-slate-300 whitespace-pre-wrap';
    }
  }

  async function runWsRead(label: string, fn: () => Promise<unknown>): Promise<void> {
    if (!wsState.hasOAuthToken) {
      setWsStatus('Sign in with Google first to query live Workspace data.', 'error');
      return;
    }
    setWsStatus(`Loading ${label}...`, 'info');
    try {
      const data = await fn();
      wsOutputPre.textContent = formatJsonPreview(data);
      setWsStatus(`${label} loaded live from Google Workspace.`, 'ok');
    } catch (err: any) {
      setWsStatus(`${label} failed: ${err?.message || String(err)}`, 'error');
    }
  }

  function makeField(labelText: string, placeholder: string, defaultVal = ''): { wrap: HTMLElement; input: HTMLInputElement } {
    const wrap = el('label', 'block space-y-0.5');
    wrap.appendChild(el('span', 'text-[9.5px] text-slate-400', labelText));
    const input = el(
      'input',
      'w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] text-slate-100 focus:outline-none focus:border-sky-400',
    );
    input.type = 'text';
    input.placeholder = placeholder;
    input.value = defaultVal;
    wrap.appendChild(input);
    return { wrap, input };
  }

  function renderWorkspaceToolArea(): void {
    for (const [id, btn] of wsToolButtons.entries()) {
      const active = id === activeWorkspaceTool;
      btn.className = active
        ? 'px-2 py-1 rounded text-[9.5px] border border-sky-400 bg-sky-500/25 text-sky-100 font-semibold'
        : 'px-2 py-1 rounded text-[9.5px] border border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200';
    }

    wsToolBody.replaceChildren();

    if (!wsState.hasOAuthToken) {
      wsToolBody.appendChild(
        el(
          'div',
          'text-[10px] text-slate-400',
          `Live ${activeWorkspaceTool.toUpperCase()} controls are gated until you sign in with Google above. No placeholder Workspace items are shown.`,
        ),
      );
      if (activeWorkspaceTool === 'chat') {
        const note = el('div', 'text-[9.5px] text-amber-300/90 leading-relaxed');
        note.append(
          document.createTextNode(
            'Google Chat API prerequisite: requires a Business/Enterprise Workspace account and one-time Chat app setup in Google Cloud Console: ',
          ),
        );
        const link = el('a', 'underline text-sky-300 break-all', 'Configure Google Chat App');
        link.href = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${GOOGLE_CLOUD_PROJECT_ID}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        note.appendChild(link);
        wsToolBody.appendChild(note);
      }
      return;
    }

    if (activeWorkspaceTool === 'drive') {
      const qField = makeField('Search Drive Query', 'e.g. proposal, budget, notes');
      const btnRow = el('div', 'flex flex-wrap gap-1.5');
      const listBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 hover:bg-sky-600/50 text-sky-100 border border-sky-400/40', 'Search Drive');
      listBtn.type = 'button';
      listBtn.addEventListener('click', () => runWsRead('Drive Search', () => googleWorkspaceService.searchDrive(qField.input.value)));

      const pickerBtn = el('button', 'px-2.5 py-1 rounded bg-indigo-600/35 hover:bg-indigo-600/50 text-indigo-100 border border-indigo-400/40', 'Open Google Picker');
      pickerBtn.type = 'button';
      pickerBtn.addEventListener('click', async () => {
        try {
          setWsStatus('Opening Google Picker...', 'info');
          await googleWorkspaceService.openGooglePicker((files) => {
            wsOutputPre.textContent = formatJsonPreview({ pickedFiles: files });
            setWsStatus(`Picked ${files.length} file(s) via Google Picker.`, 'ok');
          });
        } catch (err: any) {
          setWsStatus(`Picker error: ${err?.message || String(err)}`, 'error');
        }
      });

      const folderField = makeField('New Folder Name (Confirmed Write)', 'Folder name');
      const createFolderBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 hover:bg-emerald-600/45 text-emerald-200 border border-emerald-400/40', 'Create Folder');
      createFolderBtn.type = 'button';
      createFolderBtn.addEventListener('click', () => {
        const name = folderField.input.value.trim();
        if (!name) return setWsStatus('Enter a folder name first.', 'error');
        requestWorkspaceConfirmation(
          'Create Google Drive Folder',
          `Create new Drive folder named "${name}" in ${wsState.email}?`,
          async () => {
            const res = await googleWorkspaceService.createDriveFolder(name, { userConfirmed: true });
            wsOutputPre.textContent = formatJsonPreview(res);
            setWsStatus(`Created Drive folder "${res.name}".`, 'ok');
          },
        );
      });

      btnRow.append(listBtn, pickerBtn, createFolderBtn);
      wsToolBody.append(qField.wrap, folderField.wrap, btnRow);
      return;
    }

    if (activeWorkspaceTool === 'docs') {
      const qField = makeField('Filter Docs or Document ID', 'Search query or Document ID');
      const titleField = makeField('New Doc Title (Confirmed Write)', 'Document title');
      const bodyField = makeField('Initial Text (Optional)', 'Opening paragraph');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const listBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'List Docs');
      listBtn.type = 'button';
      listBtn.addEventListener('click', () => runWsRead('Google Docs List', () => googleWorkspaceService.listDocs(qField.input.value)));

      const readBtn = el('button', 'px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-600', 'Read Doc by ID');
      readBtn.type = 'button';
      readBtn.addEventListener('click', () => runWsRead('Google Doc Read', () => googleWorkspaceService.readDocSummary(qField.input.value.trim())));

      const createBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Create Doc');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        const title = titleField.input.value.trim();
        if (!title) return setWsStatus('Enter a Doc title first.', 'error');
        requestWorkspaceConfirmation(
          'Create Google Doc',
          `Create new Google Doc "${title}"?`,
          async () => {
            const res = await googleWorkspaceService.createDoc(
              { title, initialText: bodyField.input.value },
              { userConfirmed: true },
            );
            wsOutputPre.textContent = formatJsonPreview(res);
            setWsStatus(`Created Google Doc "${res.title}" (${res.id}).`, 'ok');
          },
        );
      });
      row.append(listBtn, readBtn, createBtn);
      wsToolBody.append(qField.wrap, titleField.wrap, bodyField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'sheets') {
      const idField = makeField('Search Query or Spreadsheet ID', 'Search or Spreadsheet ID');
      const titleField = makeField('New Spreadsheet Title / CSV Row to Append', 'Title or col1, col2, col3');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const listBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'List Sheets');
      listBtn.type = 'button';
      listBtn.addEventListener('click', () => runWsRead('Google Sheets List', () => googleWorkspaceService.listSheets(idField.input.value)));

      const readBtn = el('button', 'px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-600', 'Read Sheet by ID');
      readBtn.type = 'button';
      readBtn.addEventListener('click', () => runWsRead('Google Sheet Read', () => googleWorkspaceService.readSpreadsheetSummary(idField.input.value.trim())));

      const createBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Create Sheet');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        const title = titleField.input.value.trim();
        if (!title) return setWsStatus('Enter a spreadsheet title first.', 'error');
        requestWorkspaceConfirmation('Create Google Sheet', `Create new Google Sheet "${title}"?`, async () => {
          const res = await googleWorkspaceService.createSpreadsheet(title, { userConfirmed: true });
          wsOutputPre.textContent = formatJsonPreview(res);
          setWsStatus(`Created Google Sheet "${res.title}".`, 'ok');
        });
      });

      const appendBtn = el('button', 'px-2.5 py-1 rounded bg-amber-600/30 text-amber-200 border border-amber-400/40', 'Append CSV Row');
      appendBtn.type = 'button';
      appendBtn.addEventListener('click', () => {
        const sheetId = idField.input.value.trim();
        const values = titleField.input.value.split(',').map((s) => s.trim()).filter(Boolean);
        if (!sheetId || values.length === 0) return setWsStatus('Enter Spreadsheet ID and comma-separated row values.', 'error');
        requestWorkspaceConfirmation(
          'Append Row to Google Sheet',
          `Append [${values.join(', ')}] to spreadsheet ${sheetId}?`,
          async () => {
            const res = await googleWorkspaceService.appendSheetRow({ sheetId, values }, { userConfirmed: true });
            wsOutputPre.textContent = formatJsonPreview(res);
            setWsStatus(`Appended row at ${res.updatedRange}.`, 'ok');
          },
        );
      });

      row.append(listBtn, readBtn, createBtn, appendBtn);
      wsToolBody.append(idField.wrap, titleField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'slides') {
      const idField = makeField('Search Query or Presentation ID', 'Search or Presentation ID');
      const titleField = makeField('New Presentation Title (Confirmed Write)', 'Deck title');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const listBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'List Slides');
      listBtn.type = 'button';
      listBtn.addEventListener('click', () => runWsRead('Google Slides List', () => googleWorkspaceService.listSlides(idField.input.value)));

      const readBtn = el('button', 'px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-600', 'Read Deck by ID');
      readBtn.type = 'button';
      readBtn.addEventListener('click', () => runWsRead('Google Slides Read', () => googleWorkspaceService.readPresentationSummary(idField.input.value.trim())));

      const createBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Create Presentation');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        const title = titleField.input.value.trim();
        if (!title) return setWsStatus('Enter a presentation title first.', 'error');
        requestWorkspaceConfirmation('Create Google Slides Deck', `Create new presentation "${title}"?`, async () => {
          const res = await googleWorkspaceService.createPresentation(title, { userConfirmed: true });
          wsOutputPre.textContent = formatJsonPreview(res);
          setWsStatus(`Created Slides presentation "${res.title}".`, 'ok');
        });
      });

      row.append(listBtn, readBtn, createBtn);
      wsToolBody.append(idField.wrap, titleField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'forms') {
      const idField = makeField('Search Query or Form ID', 'Search or Form ID');
      const titleField = makeField('New Form Title (Confirmed Write)', 'Form title');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const listBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'List Forms');
      listBtn.type = 'button';
      listBtn.addEventListener('click', () => runWsRead('Google Forms List', () => googleWorkspaceService.listForms(idField.input.value)));

      const readBtn = el('button', 'px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-600', 'Read Form + Responses');
      readBtn.type = 'button';
      readBtn.addEventListener('click', () => runWsRead('Google Form Read', () => googleWorkspaceService.readFormSummary(idField.input.value.trim())));

      const createBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Create Form');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        const title = titleField.input.value.trim();
        if (!title) return setWsStatus('Enter a form title first.', 'error');
        requestWorkspaceConfirmation('Create Google Form', `Create new Google Form "${title}"?`, async () => {
          const res = await googleWorkspaceService.createForm({ title }, { userConfirmed: true });
          wsOutputPre.textContent = formatJsonPreview(res);
          setWsStatus(`Created Google Form "${res.title}".`, 'ok');
        });
      });

      row.append(listBtn, readBtn, createBtn);
      wsToolBody.append(idField.wrap, titleField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'gmail') {
      const qField = makeField('Gmail Search Query', 'e.g. is:unread from:alerts');
      const toField = makeField('Send To (Confirmed Write)', 'recipient@example.com');
      const subjField = makeField('Subject', 'Subject line');
      const bodyField = makeField('Message Body', 'Plain text message');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const listBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'List Gmail');
      listBtn.type = 'button';
      listBtn.addEventListener('click', () => runWsRead('Gmail Messages', () => googleWorkspaceService.listGmailMessages(qField.input.value, 8)));

      const sendBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Send Email');
      sendBtn.type = 'button';
      sendBtn.addEventListener('click', () => {
        const to = toField.input.value.trim();
        const subject = subjField.input.value.trim();
        const body = bodyField.input.value;
        if (!to || !subject) return setWsStatus('Recipient and subject are required.', 'error');
        requestWorkspaceConfirmation('Send Gmail Message', `Send email to ${to}\nSubject: ${subject}`, async () => {
          const res = await googleWorkspaceService.sendGmailMessage({ to, subject, body }, { userConfirmed: true });
          wsOutputPre.textContent = formatJsonPreview(res);
          setWsStatus(`Sent Gmail message (${res.id}).`, 'ok');
        });
      });

      row.append(listBtn, sendBtn);
      wsToolBody.append(qField.wrap, toField.wrap, subjField.wrap, bodyField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'calendar') {
      const qField = makeField('Search Events', 'Optional filter');
      const sumField = makeField('New Event Summary (Confirmed Write)', 'Meeting title');
      const startField = makeField('Start ISO', 'YYYY-MM-DDTHH:MM', new Date(Date.now() + 3600_000).toISOString().slice(0, 16));
      const row = el('div', 'flex flex-wrap gap-1.5');
      const listBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'List Events');
      listBtn.type = 'button';
      listBtn.addEventListener('click', () => runWsRead('Calendar Events', () => googleWorkspaceService.listCalendarEvents(qField.input.value, 12)));

      const createBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Create Event');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        const summary = sumField.input.value.trim();
        if (!summary) return setWsStatus('Enter an event summary first.', 'error');
        requestWorkspaceConfirmation(
          'Create Calendar Event',
          `Create event "${summary}" at ${startField.input.value}?`,
          async () => {
            const res = await googleWorkspaceService.createCalendarEvent(
              { summary, startIso: startField.input.value },
              { userConfirmed: true },
            );
            wsOutputPre.textContent = formatJsonPreview(res);
            setWsStatus(`Created Calendar event "${res.summary}".`, 'ok');
          },
        );
      });
      row.append(listBtn, createBtn);
      wsToolBody.append(qField.wrap, sumField.wrap, startField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'contacts') {
      const qField = makeField('Search Contacts', 'Name or email');
      const nameField = makeField('New Contact Name (Confirmed Write)', 'Given name');
      const emailField = makeField('New Contact Email', 'contact@example.com');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const listBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'Search Contacts');
      listBtn.type = 'button';
      listBtn.addEventListener('click', () => runWsRead('Contacts Search', () => googleWorkspaceService.searchContacts(qField.input.value, 15)));

      const createBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Create Contact');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        const givenName = nameField.input.value.trim();
        if (!givenName) return setWsStatus('Enter contact name first.', 'error');
        requestWorkspaceConfirmation(
          'Create Google Contact',
          `Add contact "${givenName}" (${emailField.input.value.trim() || 'no email'})?`,
          async () => {
            const res = await googleWorkspaceService.createContact(
              { givenName, email: emailField.input.value.trim() },
              { userConfirmed: true },
            );
            wsOutputPre.textContent = formatJsonPreview(res);
            setWsStatus(`Created contact "${res.name}".`, 'ok');
          },
        );
      });
      row.append(listBtn, createBtn);
      wsToolBody.append(qField.wrap, nameField.wrap, emailField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'tasks') {
      const titleField = makeField('New Task Title (Confirmed Write)', 'Task title');
      const notesField = makeField('Task Notes', 'Optional details');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const listBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'List Tasks');
      listBtn.type = 'button';
      listBtn.addEventListener('click', () => runWsRead('Google Tasks', () => googleWorkspaceService.listTasks('@default', 20)));

      const createBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Create Task');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        const title = titleField.input.value.trim();
        if (!title) return setWsStatus('Enter a task title first.', 'error');
        requestWorkspaceConfirmation('Create Google Task', `Add task "${title}" to default task list?`, async () => {
          const res = await googleWorkspaceService.createTask({ title, notes: notesField.input.value }, { userConfirmed: true });
          wsOutputPre.textContent = formatJsonPreview(res);
          setWsStatus(`Created Task "${res.title}".`, 'ok');
        });
      });
      row.append(listBtn, createBtn);
      wsToolBody.append(titleField.wrap, notesField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'classroom') {
      const courseIdField = makeField('Course ID (for Coursework)', 'Leave blank to list courses');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const coursesBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'List Courses');
      coursesBtn.type = 'button';
      coursesBtn.addEventListener('click', () => runWsRead('Classroom Courses', () => googleWorkspaceService.listCourses()));

      const cwBtn = el('button', 'px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-600', 'List Coursework');
      cwBtn.type = 'button';
      cwBtn.addEventListener('click', () => runWsRead('Classroom Coursework', () => googleWorkspaceService.listCourseWork(courseIdField.input.value.trim())));

      row.append(coursesBtn, cwBtn);
      wsToolBody.append(courseIdField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'meet') {
      const codeField = makeField('Meet Space Code or Resource Name', 'e.g. abc-defg-hij');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const createBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Create Meet Space');
      createBtn.type = 'button';
      createBtn.addEventListener('click', () => {
        requestWorkspaceConfirmation('Create Google Meet Space', 'Create a new Google Meet conference space?', async () => {
          const res = await googleWorkspaceService.createMeetSpace({ userConfirmed: true });
          wsOutputPre.textContent = formatJsonPreview(res);
          setWsStatus(`Created Meet Space: ${res.meetingUri || res.meetingCode}`, 'ok');
        });
      });

      const inspectBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'Inspect Space');
      inspectBtn.type = 'button';
      inspectBtn.addEventListener('click', () => runWsRead('Google Meet Space', () => googleWorkspaceService.getMeetSpace(codeField.input.value)));

      row.append(createBtn, inspectBtn);
      wsToolBody.append(codeField.wrap, row);
      return;
    }

    if (activeWorkspaceTool === 'chat') {
      const note = el('div', 'text-[9.5px] text-amber-300/90 leading-relaxed');
      note.append(
        document.createTextNode('Requires Business/Enterprise Workspace & Chat app config: '),
      );
      const link = el('a', 'underline text-sky-300', 'Open Chat Console');
      link.href = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${GOOGLE_CLOUD_PROJECT_ID}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      note.appendChild(link);

      const spaceField = makeField('Chat Space Name', 'spaces/AAAA...');
      const msgField = makeField('Message Text (Confirmed Write)', 'Hello from GAIA');
      const row = el('div', 'flex flex-wrap gap-1.5');
      const listSpacesBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'List Spaces');
      listSpacesBtn.type = 'button';
      listSpacesBtn.addEventListener('click', () => runWsRead('Google Chat Spaces', () => googleWorkspaceService.listChatSpaces()));

      const listMsgsBtn = el('button', 'px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-600', 'List Messages');
      listMsgsBtn.type = 'button';
      listMsgsBtn.addEventListener('click', () => runWsRead('Google Chat Messages', () => googleWorkspaceService.listChatMessages(spaceField.input.value)));

      const sendBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/30 text-emerald-200 border border-emerald-400/40', 'Post Message');
      sendBtn.type = 'button';
      sendBtn.addEventListener('click', () => {
        const spaceName = spaceField.input.value.trim();
        const text = msgField.input.value.trim();
        if (!spaceName || !text) return setWsStatus('Space name and message text are required.', 'error');
        requestWorkspaceConfirmation('Post Google Chat Message', `Post to ${spaceName}:\n"${text}"`, async () => {
          const res = await googleWorkspaceService.createChatMessage({ spaceName, text }, { userConfirmed: true });
          wsOutputPre.textContent = formatJsonPreview(res);
          setWsStatus(`Posted Google Chat message (${res.name}).`, 'ok');
        });
      });

      row.append(listSpacesBtn, listMsgsBtn, sendBtn);
      wsToolBody.append(note, spaceField.wrap, msgField.wrap, row);
      return;
    }

    // YouTube
    const ytField = makeField('YouTube Search Query (Blank = My Playlists)', 'Search videos...');
    const ytBtn = el('button', 'px-2.5 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/40', 'Query YouTube');
    ytBtn.type = 'button';
    ytBtn.addEventListener('click', () => runWsRead('YouTube Data API', () => googleWorkspaceService.searchYouTube(ytField.input.value, 10)));
    wsToolBody.append(ytField.wrap, ytBtn);
  }

  function renderWorkspaceAuthState(): void {
    if (wsState.hasOAuthToken) {
      wsAuthBadge.textContent = 'LIVE OAUTH';
      wsAuthBadge.className =
        'px-2 py-0.5 rounded text-[9px] font-semibold border border-emerald-400/50 bg-emerald-500/20 text-emerald-200';
      googleSignInBtn.classList.add('hidden');
      addAccountBtn.classList.remove('hidden');
      signOutBtn.classList.remove('hidden');
      setWsStatus(
        `Signed in as ${wsState.displayName || 'Google User'} (${wsState.email || wsState.uid}) · ${wsState.grantedScopes.length} scopes active in memory.`,
        'ok',
      );
    } else {
      wsAuthBadge.textContent = 'SIGNED OUT';
      wsAuthBadge.className =
        'px-2 py-0.5 rounded text-[9px] font-semibold border border-slate-600 bg-slate-800 text-slate-300';
      googleSignInBtn.classList.remove('hidden');
      addAccountBtn.classList.add('hidden');
      signOutBtn.classList.add('hidden');
      if (wsState.lastError) {
        setWsStatus(wsState.lastError, 'error');
      }
    }

    accountSwitcherRow.replaceChildren();
    if (wsState.connectedAccounts.length > 0) {
      accountSwitcherRow.classList.remove('hidden');
      for (const acc of wsState.connectedAccounts) {
        const isCurrent = acc.email.toLowerCase() === (wsState.email || '').toLowerCase();
        const btn = el(
          'button',
          isCurrent
            ? 'px-2 py-0.5 rounded text-[9.5px] border border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
            : 'px-2 py-0.5 rounded text-[9.5px] border border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400',
          acc.email,
        );
        btn.type = 'button';
        btn.addEventListener('click', () => {
          try {
            googleWorkspaceService.switchActiveAccount(acc.email);
          } catch (err: any) {
            setWsStatus(err?.message || 'Unable to switch account', 'error');
          }
        });
        accountSwitcherRow.appendChild(btn);
      }
    } else {
      accountSwitcherRow.classList.add('hidden');
    }

    renderWorkspaceToolArea();
  }

  googleSignInBtn.addEventListener('click', async () => {
    googleSignInBtn.disabled = true;
    try {
      await googleWorkspaceService.signInWithGoogle();
    } catch (err: any) {
      setWsStatus(err?.message || 'Google Sign-In failed.', 'error');
    } finally {
      googleSignInBtn.disabled = false;
    }
  });

  addAccountBtn.addEventListener('click', async () => {
    addAccountBtn.disabled = true;
    try {
      await googleWorkspaceService.signInWithGoogle({ forceConsent: true });
    } catch (err: any) {
      setWsStatus(err?.message || 'Adding Google account failed.', 'error');
    } finally {
      addAccountBtn.disabled = false;
    }
  });

  signOutBtn.addEventListener('click', async () => {
    await googleWorkspaceService.signOutGoogle();
    wsOutputPre.textContent = 'Signed out. All in-memory Google Workspace tokens cleared.';
    setWsStatus('Signed out of Google Workspace.', 'info');
  });

  googleWorkspaceService.subscribe((next) => {
    wsState = next;
    renderWorkspaceAuthState();
  });

  // ==================== SECTION 2: NON-PAID GEMINI AI INSTANCES STUDIO (11 MODELS) ====================
  const aiSection = el('section', 'rounded-xl bg-slate-900/90 border border-emerald-500/35 p-3 space-y-2.5');
  const aiHeader = el('div', 'flex items-center justify-between gap-2');
  const aiTitleWrap = el('div', 'space-y-0.5');
  aiTitleWrap.append(
    el('h2', 'text-emerald-300 font-bold text-[11.5px]', 'Non-Paid Gemini AI Instances (11)'),
    el('div', 'text-[9.5px] text-slate-400', 'Server-side @google/genai v3 · Free-tier compatible only · Zero paid models'),
  );
  const aiCatalogBadge = el(
    'span',
    'px-2 py-0.5 rounded text-[9px] font-semibold border border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    'LOADING...',
  );
  aiHeader.append(aiTitleWrap, aiCatalogBadge);

  const aiCatalogList = el('div', 'grid grid-cols-1 gap-1 max-h-36 overflow-y-auto custom-scroll pr-1');
  const aiModeNav = el('div', 'flex flex-wrap gap-1 pt-1');
  const aiModes: ReadonlyArray<{ id: AiStudioTabId; label: string }> = [
    { id: 'text', label: 'Text & Grounding (3)' },
    { id: 'embedding', label: 'Embeddings (1)' },
    { id: 'decision', label: 'Decisions (1)' },
    { id: 'speech', label: 'STT & TTS (3)' },
    { id: 'live', label: 'Live WS (3)' },
  ];
  const aiModeBtns = new Map<AiStudioTabId, HTMLButtonElement>();
  for (const m of aiModes) {
    const btn = el('button', 'px-2 py-1 rounded text-[9.5px] border transition', m.label);
    btn.type = 'button';
    btn.setAttribute('data-ai-mode', m.id);
    btn.addEventListener('click', () => {
      activeAiTab = m.id;
      renderAiStudioPanel();
    });
    aiModeBtns.set(m.id, btn);
    aiModeNav.appendChild(btn);
  }

  const aiPanelBody = el('div', 'rounded-lg bg-slate-950/80 border border-slate-800 p-2.5 space-y-2');
  const aiStatusBox = el(
    'div',
    'rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-[10px] text-emerald-300 whitespace-pre-wrap',
    'Runtime Token active (issued before API keys) — all 11 AI Hub endpoints reachable at all times except during a Masking Gate segment.',
  );
  const aiOutputBox = el(
    'pre',
    'rounded-lg bg-slate-950 border border-slate-800 p-2 text-[9.5px] text-emerald-200 max-h-48 overflow-y-auto whitespace-pre-wrap break-words',
    'Ready.',
  );
  const aiMediaSlot = el('div', 'space-y-1.5');

  aiSection.append(aiHeader, aiCatalogList, aiModeNav, aiPanelBody, aiStatusBox, aiOutputBox, aiMediaSlot);
  root.appendChild(aiSection);

  function setAiStatus(msg: string, kind: 'info' | 'ok' | 'error' = 'info'): void {
    aiStatusBox.textContent = msg;
    if (kind === 'error') {
      aiStatusBox.className =
        'rounded-lg bg-rose-950/60 border border-rose-500/40 px-2.5 py-1.5 text-[10px] text-rose-200 whitespace-pre-wrap';
    } else if (kind === 'ok') {
      aiStatusBox.className =
        'rounded-lg bg-emerald-950/60 border border-emerald-500/40 px-2.5 py-1.5 text-[10px] text-emerald-200 whitespace-pre-wrap';
    } else {
      aiStatusBox.className =
        'rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-[10px] text-slate-300 whitespace-pre-wrap';
    }
  }

  async function postFreeAi<T = any>(path: string, body: Record<string, unknown>): Promise<T> {
    await gaiaAuthSession.ensureRuntimeToken();
    const res = await fetch(path, {
      method: 'POST',
      credentials: 'include',
      headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    });
    const issuedTok = res.headers.get('X-AI-Runtime-Token-Issued');
    const issuedId = res.headers.get('X-AI-Runtime-Token-Id');
    if (issuedTok && issuedId) {
      gaiaAuthSession.setRuntimeToken(issuedTok, issuedId, Date.now() + 4 * 3600 * 1000);
    }
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `Request failed (HTTP ${res.status})`);
    }
    return data as T;
  }

  function disconnectLiveSession(): void {
    try {
      activeLiveWs?.close();
    } catch {
      // ignore
    }
    activeLiveWs = null;
    if (activeMicStream) {
      activeMicStream.getTracks().forEach((t) => t.stop());
      activeMicStream = null;
    }
    if (activeAudioCtx) {
      void activeAudioCtx.close().catch(() => {});
      activeAudioCtx = null;
    }
  }

  function renderAiCatalog(): void {
    aiCatalogList.replaceChildren();
    aiCatalogBadge.textContent = `${freeInstances.length} FREE · ${apiKeyConfigured ? 'SERVER READY' : 'KEY UNSET'}`;
    for (const inst of freeInstances) {
      const row = el(
        'div',
        'flex items-center justify-between gap-2 rounded bg-slate-950/85 border border-slate-800 px-2 py-1',
      );
      const left = el('div', 'min-w-0');
      left.append(
        el('div', 'text-[10px] text-slate-100 font-semibold truncate', inst.id),
        el('div', 'text-[9px] text-slate-400 truncate', `${inst.sdkSurface} · ${inst.apiVersion}`),
      );
      const tag = el(
        'span',
        'shrink-0 px-1.5 py-0.5 rounded text-[8.5px] uppercase border border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
        inst.category,
      );
      row.append(left, tag);
      aiCatalogList.appendChild(row);
    }
  }

  function renderAiStudioPanel(): void {
    for (const [id, btn] of aiModeBtns.entries()) {
      btn.className =
        id === activeAiTab
          ? 'px-2 py-1 rounded text-[9.5px] border border-emerald-400 bg-emerald-500/25 text-emerald-100 font-semibold'
          : 'px-2 py-1 rounded text-[9.5px] border border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200';
    }

    aiPanelBody.replaceChildren();
    aiMediaSlot.replaceChildren();

    if (activeAiTab === 'text') {
      const modelLabel = el('label', 'block space-y-0.5');
      modelLabel.appendChild(el('span', 'text-[9.5px] text-slate-400', 'Model (v1 interactions.create)'));
      const modelSel = el('select', 'w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] text-slate-100');
      for (const id of ['gemini-helium', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']) {
        const opt = el('option', '', id);
        opt.value = id;
        modelSel.appendChild(opt);
      }
      modelLabel.appendChild(modelSel);

      const thinkLabel = el('label', 'block space-y-0.5');
      thinkLabel.appendChild(el('span', 'text-[9.5px] text-slate-400', 'Thinking Level'));
      const thinkSel = el('select', 'w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] text-slate-100');
      thinkLabel.appendChild(thinkSel);

      const syncThinkingOpts = () => {
        thinkSel.replaceChildren();
        const allowed =
          modelSel.value === 'gemini-4-hydrogen'
            ? ['low', 'medium', 'high', 'xhigh']
            : modelSel.value === 'gemini-3.5-flash-lite'
              ? ['minimal', 'low', 'medium', 'high']
              : ['minimal', 'low', 'medium', 'high', 'xhigh'];
        for (const lvl of allowed) {
          const o = el('option', '', lvl);
          o.value = lvl;
          thinkSel.appendChild(o);
        }
      };
      modelSel.addEventListener('change', syncThinkingOpts);
      syncThinkingOpts();

      const checksRow = el('div', 'flex flex-wrap gap-3 text-[9.5px] text-slate-300');
      const mkCheck = (txt: string) => {
        const lbl = el('label', 'inline-flex items-center gap-1 cursor-pointer');
        const cb = el('input');
        cb.type = 'checkbox';
        lbl.append(cb, el('span', '', txt));
        return { lbl, cb };
      };
      const searchCk = mkCheck('Google Search');
      const urlCk = mkCheck('URL Context');
      checksRow.append(searchCk.lbl, urlCk.lbl);

      const promptWrap = el('label', 'block space-y-0.5');
      promptWrap.appendChild(el('span', 'text-[9.5px] text-slate-400', 'Prompt'));
      const promptTa = el(
        'textarea',
        'w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-[10px] text-slate-100 min-h-[58px]',
      );
      promptTa.placeholder = 'Ask gemini-helium, gemini-4-hydrogen, or gemini-3.5-flash-lite...';
      promptWrap.appendChild(promptTa);

      const runBtn = el(
        'button',
        'px-3 py-1.5 rounded bg-emerald-600/35 hover:bg-emerald-600/50 text-emerald-100 border border-emerald-400/50 font-semibold',
        'Run Interaction',
      );
      runBtn.type = 'button';
      runBtn.addEventListener('click', async () => {
        if (!promptTa.value.trim()) return setAiStatus('Enter a prompt first.', 'error');
        runBtn.disabled = true;
        setAiStatus(`Running ${modelSel.value} (${thinkSel.value})...`, 'info');
        try {
          const data = await postFreeAi('/api/ai/free/interact', {
            model: modelSel.value,
            prompt: promptTa.value.trim(),
            thinkingLevel: thinkSel.value,
            useGoogleSearch: searchCk.cb.checked,
            useUrlContext: urlCk.cb.checked,
          });
          aiOutputBox.textContent = data.text || formatJsonPreview(data);
          aiMediaSlot.replaceChildren();
          if (Array.isArray(data.citations) && data.citations.length > 0) {
            const citWrap = el('div', 'rounded bg-slate-950 border border-sky-500/30 p-2 space-y-1');
            citWrap.appendChild(el('div', 'text-[9.5px] text-sky-300 font-semibold', `Sources (${data.citations.length})`));
            for (const c of data.citations) {
              const a = el('a', 'block text-[9.5px] text-sky-200 underline truncate', c.title || c.url);
              a.href = c.url;
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
              citWrap.appendChild(a);
            }
            aiMediaSlot.appendChild(citWrap);
          }
          setAiStatus(`Completed via ${data.model} (thinking=${data.thinkingLevel}).`, 'ok');
        } catch (err: any) {
          setAiStatus(err?.message || 'Interaction failed.', 'error');
        } finally {
          runBtn.disabled = false;
        }
      });

      aiPanelBody.append(modelLabel, thinkLabel, checksRow, promptWrap, runBtn);
      return;
    }

    if (activeAiTab === 'embedding') {
      const taWrap = el('label', 'block space-y-0.5');
      taWrap.appendChild(el('span', 'text-[9.5px] text-slate-400', 'Text to Embed (gemini-embedding-2)'));
      const ta = el('textarea', 'w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-[10px] text-slate-100 min-h-[54px]');
      ta.placeholder = 'Enter document or query text to embed...';
      taWrap.appendChild(ta);

      const runBtn = el('button', 'px-3 py-1.5 rounded bg-emerald-600/35 text-emerald-100 border border-emerald-400/50 font-semibold', 'Generate Embedding');
      runBtn.type = 'button';
      runBtn.addEventListener('click', async () => {
        if (!ta.value.trim()) return setAiStatus('Enter text to embed.', 'error');
        runBtn.disabled = true;
        setAiStatus('Running gemini-embedding-2...', 'info');
        try {
          const data = await postFreeAi('/api/ai/free/embed', { text: ta.value.trim() });
          aiOutputBox.textContent = formatJsonPreview({
            model: data.model,
            dimensions: data.dimensions,
            cosineSelfCheck: data.cosineSelfCheck,
            previewFirst12: data.preview,
          });
          setAiStatus(`Generated ${data.dimensions}-dim vector with gemini-embedding-2.`, 'ok');
        } catch (err: any) {
          setAiStatus(err?.message || 'Embedding failed.', 'error');
        } finally {
          runBtn.disabled = false;
        }
      });
      aiPanelBody.append(taWrap, runBtn);
      return;
    }

    if (activeAiTab === 'decision') {
      const textWrap = el('label', 'block space-y-0.5');
      textWrap.appendChild(el('span', 'text-[9.5px] text-slate-400', 'Document / Event to Evaluate (gemini-decision-2)'));
      const ta = el('textarea', 'w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-[10px] text-slate-100 min-h-[50px]');
      ta.placeholder = 'Paste text or request payload to classify/score...';
      textWrap.appendChild(ta);

      const qTypeWrap = el('label', 'block space-y-0.5');
      qTypeWrap.appendChild(el('span', 'text-[9.5px] text-slate-400', 'Question Type'));
      const qTypeSel = el('select', 'w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] text-slate-100');
      for (const t of ['noul', 'choice', 'score']) {
        const o = el('option', '', t);
        o.value = t;
        qTypeSel.appendChild(o);
      }
      qTypeWrap.appendChild(qTypeSel);

      const qField = makeField('Decision Question', 'e.g. Is this message urgent?');
      const extraField = makeField('Choices (comma-separated) or Rubric', 'Low, Medium, High');

      const runBtn = el('button', 'px-3 py-1.5 rounded bg-emerald-600/35 text-emerald-100 border border-emerald-400/50 font-semibold', 'Evaluate Decision');
      runBtn.type = 'button';
      runBtn.addEventListener('click', async () => {
        if (!ta.value.trim() || !qField.input.value.trim()) {
          return setAiStatus('Input text and question are required.', 'error');
        }
        runBtn.disabled = true;
        setAiStatus('Running gemini-decision-2 (v1beta Decisions API)...', 'info');
        try {
          const q: Record<string, unknown> = {
            type: qTypeSel.value,
            question: qField.input.value.trim(),
          };
          if (qTypeSel.value === 'choice') {
            q.choices = extraField.input.value.split(',').map((s) => s.trim()).filter(Boolean);
          } else if (qTypeSel.value === 'score') {
            q.rubric = extraField.input.value.trim() || '1 (poor) to 5 (excellent)';
            q.min = 1;
            q.max = 5;
          }
          const data = await postFreeAi('/api/ai/free/decision', {
            model: 'gemini-decision-2',
            text: ta.value.trim(),
            questions: [q],
          });
          aiOutputBox.textContent = formatJsonPreview(data.answers?.length ? data.answers : data.raw);
          setAiStatus('Decision evaluated via gemini-decision-2.', 'ok');
        } catch (err: any) {
          setAiStatus(err?.message || 'Decision failed.', 'error');
        } finally {
          runBtn.disabled = false;
        }
      });

      aiPanelBody.append(textWrap, qTypeWrap, qField.wrap, extraField.wrap, runBtn);
      return;
    }

    if (activeAiTab === 'speech') {
      const ttsSelWrap = el('label', 'block space-y-0.5');
      ttsSelWrap.appendChild(el('span', 'text-[9.5px] text-slate-400', 'TTS Model (v1beta audioAi)'));
      const ttsSel = el('select', 'w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] text-slate-100');
      for (const m of ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts']) {
        const o = el('option', '', m);
        o.value = m;
        ttsSel.appendChild(o);
      }
      ttsSelWrap.appendChild(ttsSel);

      const voiceField = makeField('Voice Name (Zephyr, Kore, Puck, Charon, Fenrir)', 'Kore', 'Kore');
      const ttsTextField = makeField('Text to Synthesize', 'Enter speech text...');
      const ttsBtn = el('button', 'px-3 py-1 rounded bg-emerald-600/35 text-emerald-100 border border-emerald-400/50 font-semibold', 'Synthesize WAV');
      ttsBtn.type = 'button';
      ttsBtn.addEventListener('click', async () => {
        if (!ttsTextField.input.value.trim()) return setAiStatus('Enter text to synthesize.', 'error');
        ttsBtn.disabled = true;
        setAiStatus(`Synthesizing via ${ttsSel.value}...`, 'info');
        try {
          const data = await postFreeAi('/api/ai/free/tts', {
            model: ttsSel.value,
            text: ttsTextField.input.value.trim(),
            voice: voiceField.input.value.trim() || 'Kore',
          });
          aiMediaSlot.replaceChildren();
          const audioEl = el('audio', 'w-full h-8');
          audioEl.controls = true;
          audioEl.src = `data:${data.mimeType};base64,${data.audioBase64}`;
          aiMediaSlot.appendChild(audioEl);
          aiOutputBox.textContent = formatJsonPreview({
            model: data.model,
            mimeType: data.mimeType,
            byteLength: data.byteLength,
          });
          setAiStatus(`Synthesized ${data.byteLength} bytes (${data.mimeType}) via ${data.model}.`, 'ok');
        } catch (err: any) {
          setAiStatus(err?.message || 'TTS synthesis failed.', 'error');
        } finally {
          ttsBtn.disabled = false;
        }
      });

      const fileLabel = el('label', 'block space-y-0.5 pt-2 border-t border-slate-800');
      fileLabel.appendChild(el('span', 'text-[9.5px] text-slate-400', 'Audio File for gemini-3.5-transcribe'));
      const fileInput = el('input', 'w-full text-[9.5px] text-slate-300');
      fileInput.type = 'file';
      fileInput.accept = 'audio/*';
      fileLabel.appendChild(fileInput);

      const sttBtn = el('button', 'px-3 py-1 rounded bg-sky-600/35 text-sky-100 border border-sky-400/50 font-semibold', 'Transcribe Audio');
      sttBtn.type = 'button';
      sttBtn.addEventListener('click', async () => {
        const file = fileInput.files?.[0];
        if (!file) return setAiStatus('Choose an audio file first.', 'error');
        sttBtn.disabled = true;
        setAiStatus(`Transcribing ${file.name} via gemini-3.5-transcribe...`, 'info');
        try {
          const buf = await file.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
          const audioBase64 = btoa(binary);
          const data = await postFreeAi('/api/ai/free/transcribe', {
            audioBase64,
            mimeType: file.type || 'audio/wav',
          });
          aiOutputBox.textContent = data.transcript || '(empty transcript)';
          setAiStatus('Transcription complete via gemini-3.5-transcribe.', 'ok');
        } catch (err: any) {
          setAiStatus(err?.message || 'Transcription failed.', 'error');
        } finally {
          sttBtn.disabled = false;
        }
      });

      aiPanelBody.append(ttsSelWrap, voiceField.wrap, ttsTextField.wrap, ttsBtn, fileLabel, sttBtn);
      return;
    }

    // Live WebSocket tab (gemini-4-live, gemini-4-live-translate, gemini-3.5-transcribe-live)
    const liveModeWrap = el('label', 'block space-y-0.5');
    liveModeWrap.appendChild(el('span', 'text-[9.5px] text-slate-400', 'Live WebSocket Model (v1beta liveAi)'));
    const liveSel = el('select', 'w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] text-slate-100');
    const liveOptions: Array<{ value: string; label: string }> = [
      { value: 'live', label: 'gemini-4-live (Real-Time Voice + Vision)' },
      { value: 'translate', label: 'gemini-4-live-translate (Speech-to-Speech)' },
      { value: 'transcribe', label: 'gemini-3.5-transcribe-live (Live STT)' },
    ];
    for (const o of liveOptions) {
      const opt = el('option', '', o.label);
      opt.value = o.value;
      liveSel.appendChild(opt);
    }
    liveModeWrap.appendChild(liveSel);

    const langField = makeField('Target Language (Live Translate only)', 'e.g. es, fr, de, ja, zh', 'es');
    const row = el('div', 'flex flex-wrap gap-1.5');
    const connectBtn = el('button', 'px-2.5 py-1 rounded bg-emerald-600/35 text-emerald-100 border border-emerald-400/50 font-semibold', 'Connect Live WS');
    connectBtn.type = 'button';
    const disconnectBtn = el('button', 'px-2.5 py-1 rounded bg-rose-600/25 text-rose-200 border border-rose-400/40', 'Disconnect');
    disconnectBtn.type = 'button';
    const voicesBtn = el('button', 'px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-600', 'List Voices');
    voicesBtn.type = 'button';

    voicesBtn.addEventListener('click', async () => {
      try {
        await gaiaAuthSession.ensureRuntimeToken();
        const res = await fetch('/api/ai/free/voices', {
          credentials: 'include',
          headers: gaiaAuthSession.getAuthHeaders(),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        aiOutputBox.textContent = formatJsonPreview(data.voices);
        setAiStatus(`Loaded ${data.voices?.length || 0} Live API voices (Runtime Token verified).`, 'ok');
      } catch (err: any) {
        setAiStatus(err?.message || 'Unable to fetch voices.', 'error');
      }
    });

    connectBtn.addEventListener('click', async () => {
      const tok = (await gaiaAuthSession.ensureRuntimeToken()) || gaiaAuthSession.getToken();
      if (!tok) {
        setAiStatus('AI Live WebSocket is currently containerized off by the active Masking Gate segment.', 'error');
        return;
      }
      disconnectLiveSession();
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        mode: liveSel.value,
        targetLang: langField.input.value.trim() || 'es',
        voice: 'Zephyr',
      });
      const ws = new WebSocket(`${proto}//${window.location.host}/ai/live?${qs.toString()}`);
      activeLiveWs = ws;
      setAiStatus(`Connecting /ai/live (${liveSel.value}) with Runtime Token...`, 'info');
      ws.addEventListener('open', () => {
        ws.send(JSON.stringify({ type: 'auth', token: tok }));
      });
      ws.addEventListener('message', (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          if (msg.type === 'session_ready') {
            setAiStatus(`Live session ready: ${msg.model} (${msg.mode})`, 'ok');
            aiOutputBox.textContent = formatJsonPreview(msg);
          } else if (msg.type === 'output_transcript' || msg.type === 'live_text' || msg.type === 'input_transcript') {
            aiOutputBox.textContent = `${aiOutputBox.textContent}\n[${msg.type}] ${msg.text}`.trim();
          } else if (msg.type === 'error') {
            setAiStatus(`Live error: ${msg.error}`, 'error');
          }
        } catch {
          // ignore non-JSON frames
        }
      });
      ws.addEventListener('close', () => {
        setAiStatus('Live WebSocket session closed.', 'info');
      });
    });

    disconnectBtn.addEventListener('click', () => {
      disconnectLiveSession();
      setAiStatus('Disconnected Live WebSocket.', 'info');
    });

    row.append(connectBtn, disconnectBtn, voicesBtn);
    aiPanelBody.append(liveModeWrap, langField.wrap, row);
  }

  async function loadFreeCatalog(): Promise<void> {
    try {
      const res = await fetch('/api/ai/free-instances');
      const data = await res.json();
      if (data?.ok && Array.isArray(data.instances)) {
        freeInstances = data.instances;
        apiKeyConfigured = Boolean(data.apiKeyConfigured);
        renderAiCatalog();
      }
    } catch (err: any) {
      aiCatalogBadge.textContent = 'OFFLINE';
      setAiStatus(`Unable to load AI catalog: ${err?.message || String(err)}`, 'error');
    }
  }

  renderWorkspaceAuthState();
  renderAiStudioPanel();
  void loadFreeCatalog();
}
