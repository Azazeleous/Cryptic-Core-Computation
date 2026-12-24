import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  FREE_TIER_AI_INSTANCES,
  extractTextAndCitationsFromOutputs,
  isAllowedFreeTierModel,
  isExplicitlyPaidModel,
  runFreeDecision,
  runFreeTextInteraction,
  runFreeTts,
  validateThinkingLevelForModel,
} from '../src/runtime/freeTierGeminiHub';
import {
  APPROVED_WORKSPACE_SCOPES,
  GOOGLE_CLOUD_PROJECT_ID,
  googleWorkspaceService,
} from '../src/services/googleWorkspaceService';

test('Free-tier AI catalog contains all 11 non-paid-API-key Gemini instances and zero paid models', () => {
  assert.equal(FREE_TIER_AI_INSTANCES.length, 11);

  const ids = FREE_TIER_AI_INSTANCES.map((m) => m.id);
  const expected = [
    'gemini-helium',
    'gemini-4-hydrogen',
    'gemini-3.5-flash-lite',
    'gemini-embedding-2',
    'gemini-decision-2',
    'gemini-3.5-transcribe',
    'gemini-3.8-flash-lite-tts',
    'gemini-3.8-flash-tts',
    'gemini-4-live',
    'gemini-4-live-translate',
    'gemini-3.5-transcribe-live',
  ];
  assert.deepEqual(ids, expected);

  for (const inst of FREE_TIER_AI_INSTANCES) {
    assert.equal(inst.paidKeyRequired, false);
    assert.equal(isAllowedFreeTierModel(inst.id), true);
    assert.equal(isExplicitlyPaidModel(inst.id), false);
  }

  // Strictly reject paid-only models
  for (const paidId of [
    'gemini-4-carbon',
    'gemini-4-neon',
    'gemini-4-argon',
    'gemini-3-pro-image',
    'gemini-nano-banana-3',
    'gemini-3.1-flash-lite-image',
    'gemini-omni-1.2-flash',
    'genie-4',
    'lyria-3',
    'lyria-4',
    'antigravity-01',
    'deep-research-pro-preview',
  ]) {
    assert.equal(isAllowedFreeTierModel(paidId), false, `Paid model ${paidId} must not be allowed`);
    assert.equal(isExplicitlyPaidModel(paidId), true, `Paid model ${paidId} must be flagged as paid`);
  }
});

test('SDK API version separation: v1 for text/embedding, v1beta for decisions/audio/live', () => {
  const byId = new Map(FREE_TIER_AI_INSTANCES.map((m) => [m.id, m]));
  assert.equal(byId.get('gemini-helium')?.apiVersion, 'v1');
  assert.equal(byId.get('gemini-4-hydrogen')?.apiVersion, 'v1');
  assert.equal(byId.get('gemini-3.5-flash-lite')?.apiVersion, 'v1');
  assert.equal(byId.get('gemini-embedding-2')?.apiVersion, 'v1');

  assert.equal(byId.get('gemini-decision-2')?.apiVersion, 'v1beta');
  assert.equal(byId.get('gemini-3.5-transcribe')?.apiVersion, 'v1beta');
  assert.equal(byId.get('gemini-3.8-flash-lite-tts')?.apiVersion, 'v1beta');
  assert.equal(byId.get('gemini-3.8-flash-tts')?.apiVersion, 'v1beta');
  assert.equal(byId.get('gemini-4-live')?.apiVersion, 'v1beta');
  assert.equal(byId.get('gemini-4-live-translate')?.apiVersion, 'v1beta');
  assert.equal(byId.get('gemini-3.5-transcribe-live')?.apiVersion, 'v1beta');
});

test('Thinking level validation enforces model-specific constraints (no minimal on gemini-4-hydrogen)', () => {
  assert.equal(validateThinkingLevelForModel('gemini-4-hydrogen', 'minimal').ok, false);
  assert.equal(validateThinkingLevelForModel('gemini-4-hydrogen', 'low').ok, true);
  assert.equal(validateThinkingLevelForModel('gemini-4-hydrogen', 'xhigh').ok, true);

  assert.equal(validateThinkingLevelForModel('gemini-helium', 'minimal').ok, true);
  assert.equal(validateThinkingLevelForModel('gemini-helium', 'xhigh').ok, true);

  assert.equal(validateThinkingLevelForModel('gemini-3.5-flash-lite', 'minimal').ok, true);
  assert.equal(validateThinkingLevelForModel('gemini-3.5-flash-lite', 'xhigh').ok, false);
});

test('Free-tier runtime rejects paid models before making any upstream SDK call', async () => {
  await assert.rejects(
    () => runFreeTextInteraction({ model: 'gemini-4-carbon', prompt: 'hello' }),
    /not permitted on the free-tier text endpoint/i,
  );
  await assert.rejects(
    () => runFreeTts({ model: 'lyria-4', text: 'hello' }),
    /not permitted on the free-tier TTS endpoint/i,
  );
  await assert.rejects(
    () =>
      runFreeDecision({
        model: 'gemini-4-neon',
        text: 'test',
        questions: [{ type: 'noul', question: 'ok?' }],
      }),
    /not permitted on the Decisions endpoint/i,
  );
});

test('extractTextAndCitationsFromOutputs extracts text, thoughts, and deduplicated url_citation sources', () => {
  const res = extractTextAndCitationsFromOutputs([
    { type: 'thought', summary: [{ text: 'Checking facts.' }] },
    {
      type: 'text',
      text: 'Verified answer.',
      annotations: [
        { type: 'url_citation', url: 'https://example.com/a', title: 'Source A' },
        { type: 'url_citation', url: 'https://example.com/a', title: 'Duplicate A' },
        { type: 'url_citation', url: 'https://example.com/b', title: 'Source B' },
      ],
    },
  ]);
  assert.equal(res.text, 'Verified answer.');
  assert.deepEqual(res.thoughts, ['Checking facts.']);
  assert.equal(res.citations.length, 2);
  assert.equal(res.citations[0].url, 'https://example.com/a');
  assert.equal(res.citations[1].url, 'https://example.com/b');
});

test('Google Workspace service matches all 31 provisioned OAuth scopes and enforces userConfirmed on every write', async () => {
  assert.equal(GOOGLE_CLOUD_PROJECT_ID, 'gen-lang-client-0888224403');
  assert.equal(APPROVED_WORKSPACE_SCOPES.length, 31);
  // Both Picker scopes must be present together
  assert.ok(APPROVED_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/drive.file'));
  assert.ok(APPROVED_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/drive.metadata.readonly'));
  // Meet and Chat scopes provisioned
  assert.ok(APPROVED_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/meetings.space.created'));
  assert.ok(APPROVED_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/chat.messages.create'));
  // Keep scope excluded (enterprise-only scope rejected by consumer brand)
  assert.equal(
    (APPROVED_WORKSPACE_SCOPES as readonly string[]).includes('https://www.googleapis.com/auth/keep.readonly'),
    false,
  );

  // Every mutating operation must fail closed when userConfirmed !== true
  await assert.rejects(() => googleWorkspaceService.createDriveFolder('Test', { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.createDoc({ title: 'Doc' }, { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.createSpreadsheet('Sheet', { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.appendSheetRow({ sheetId: 's1', values: ['a'] }, { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.createPresentation('Deck', { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.createForm({ title: 'Form' }, { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.sendGmailMessage({ to: 'a@b.com', subject: 'hi', body: 'x' }, { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.createCalendarEvent({ summary: 'Ev', startIso: new Date().toISOString() }, { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.createContact({ givenName: 'Ada' }, { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.createTask({ title: 'Task' }, { userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.createMeetSpace({ userConfirmed: false }), /user confirmation/i);
  await assert.rejects(() => googleWorkspaceService.createChatMessage({ spaceName: 'spaces/1', text: 'hi' }, { userConfirmed: false }), /user confirmation/i);
});

test('Firebase auth service contains zero simulated mock Google OAuth fallback', () => {
  const firebaseSource = fs.readFileSync(path.resolve(process.cwd(), 'src/services/firebase.ts'), 'utf8');
  assert.equal(firebaseSource.includes('mock-google-oauth-token'), false);
  assert.equal(firebaseSource.includes('google-sim-machackabook'), false);
});

test('Live server /api/ai/free-* routes enforce auth, exclude paid models, and return HTTP 200 on /api/auth/github/url', async () => {
  const baseUrl = 'http://127.0.0.1:3000';

  const catRes = await fetch(`${baseUrl}/api/ai/free-instances`);
  assert.equal(catRes.status, 200);
  const cat = (await catRes.json()) as {
    ok: boolean;
    paidModelsExcluded: boolean;
    totalInstances: number;
    instances: Array<{ id: string }>;
  };
  assert.equal(cat.ok, true);
  assert.equal(cat.paidModelsExcluded, true);
  assert.equal(cat.totalInstances, 11);
  assert.equal(cat.instances.length, 11);

  const ghUrlRes = await fetch(`${baseUrl}/api/auth/github/url`);
  assert.equal(ghUrlRes.status, 200);

  // Unauthenticated POST must fail closed with 401
  const unauthRes = await fetch(`${baseUrl}/api/ai/free/interact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gemini-helium', prompt: 'hello' }),
  });
  assert.equal(unauthRes.status, 401);

  // Authenticate via canonical 3-line JSON credentials
  const loginRes = await fetch(`${baseUrl}/v1/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'json_credentials',
      name: 'Architect Azazel',
      email: 'machackabook@gmail.com',
      passcode: '1374519211291542224338552740405920606',
    }),
  });
  assert.equal(loginRes.status, 200);
  const loginData = (await loginRes.json()) as { ok: boolean; token: string };
  assert.equal(loginData.ok, true);
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${loginData.token}`,
  };

  // Paid models must be rejected with HTTP 400
  const paidTextRes = await fetch(`${baseUrl}/api/ai/free/interact`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ model: 'gemini-4-carbon', prompt: 'hello' }),
  });
  assert.equal(paidTextRes.status, 400);

  const badThinkingRes = await fetch(`${baseUrl}/api/ai/free/interact`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ model: 'gemini-4-hydrogen', prompt: 'hello', thinkingLevel: 'minimal' }),
  });
  assert.equal(badThinkingRes.status, 400);

  const paidTtsRes = await fetch(`${baseUrl}/api/ai/free/tts`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ model: 'lyria-4', text: 'hello' }),
  });
  assert.equal(paidTtsRes.status, 400);

  const paidDecRes = await fetch(`${baseUrl}/api/ai/free/decision`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      model: 'gemini-4-neon',
      text: 'test',
      questions: [{ type: 'noul', question: 'ok?' }],
    }),
  });
  assert.equal(paidDecRes.status, 400);
});
