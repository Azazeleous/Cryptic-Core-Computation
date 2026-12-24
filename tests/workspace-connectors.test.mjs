import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { parseCommandLine } from '../src/services/commandParser.ts';
import {
  resolveCommandRoute,
  computeSentimentRenderProfile,
} from '../src/services/commandRoutingEngine.ts';
import { mapSpeechToEvent } from '../src/services/speechCommandMapper.ts';
import {
  APPROVED_WORKSPACE_SCOPES,
  googleWorkspaceService,
} from '../src/services/googleWorkspaceService.ts';
import {
  DEFAULT_CONNECTORS,
  workspaceSearchService,
} from '../src/services/workspaceSearchService.ts';
import { neuralityEngine } from '../src/services/neuralityEngine.ts';
import { visualOutputBus } from '../src/services/visualOutputBus.ts';

describe('Google Workspace Connectors, Unified Search & CLI Navigation Hub', () => {
  it('parses Hub, Search, Connectors, and all Google Workspace CLI commands', () => {
    const cmds = [
      'hub',
      'nav',
      'features',
      'search gemini',
      'gsearch drive',
      'connectors',
      'workspace',
      'gmail',
      'calendar',
      'contacts',
      'tasks',
      'docs',
      'sheets',
      'slides',
      'forms',
      'classroom',
    ];

    for (const cmd of cmds) {
      const parsed = parseCommandLine(cmd);
      const stage = parsed.pipelines[0]?.stages[0];
      assert.ok(stage, `Expected parsed stage for '${cmd}'`);
      assert.equal(stage.category, 'system_function', `Expected system_function for '${cmd}'`);
    }
  });

  it('routes Workspace, Search, and Hub commands to VisualRenderer3D and SystemSubsystems', () => {
    const hubRoute = resolveCommandRoute('hub', '/root');
    assert.ok(hubRoute.record);
    assert.equal(hubRoute.record.channel, 'system_function');
    assert.ok(hubRoute.record.targetSinks.includes('VisualRenderer3D'));
    assert.ok(hubRoute.record.targetSinks.includes('VisualOutputBus'));
    assert.ok(hubRoute.record.targetSinks.includes('SystemSubsystems'));

    const searchRoute = resolveCommandRoute('search gemini', '/root');
    assert.ok(searchRoute.record);
    assert.equal(searchRoute.record.channel, 'system_function');
    assert.ok(searchRoute.record.targetSinks.includes('SystemSubsystems'));
    assert.equal(searchRoute.record.directive.pulseIntensity, 0.76);

    const gmailRoute = resolveCommandRoute('gmail list', '/root');
    assert.ok(gmailRoute.record);
    assert.equal(gmailRoute.record.channel, 'system_function');
    assert.ok(gmailRoute.record.targetSinks.includes('SystemSubsystems'));

    const calm = computeSentimentRenderProfile('tranquil', 0.85, 0.2, 'Harmonic Equilibrium');
    const alarm = computeSentimentRenderProfile('alarm', -0.8, 0.95, 'Critical Warning');
    assert.ok(alarm.orbitalVelocity > calm.orbitalVelocity * 2);
    assert.ok(alarm.motionTurbulence > calm.motionTurbulence * 2);
  });

  it('maps Workspace & Connector natural-language voice instructions accurately', () => {
    assert.equal(mapSpeechToEvent('open connectors'), 'gaia:open-connector-settings');
    assert.equal(mapSpeechToEvent('show google workspace'), 'gaia:open-connector-settings');
    assert.equal(mapSpeechToEvent('search workspace architecture'), 'gaia:open-connector-settings');
    assert.equal(mapSpeechToEvent('open classroom'), 'gaia:open-connector-settings');
    assert.equal(mapSpeechToEvent('open tasks'), 'gaia:open-connector-settings');
  });

  it('enforces all 19 Google Workspace scopes, in-memory token isolation, and write confirmations', async () => {
    assert.equal(APPROVED_WORKSPACE_SCOPES.length, 19);
    const expectedScopes = [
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
    ];
    for (const scope of expectedScopes) {
      assert.ok(APPROVED_WORKSPACE_SCOPES.includes(scope), `Missing approved scope: ${scope}`);
    }

    // In-memory token lifecycle verification
    googleWorkspaceService.setInMemoryToken('ephemeral-test-token');
    assert.equal(googleWorkspaceService.getAccessToken(), 'ephemeral-test-token');
    googleWorkspaceService.setInMemoryToken(null);
    assert.equal(googleWorkspaceService.getAccessToken(), null);

    // Explicit user confirmation gates on Google Workspace mutations
    await assert.rejects(
      () =>
        googleWorkspaceService.sendGmailMessage(
          { to: 'operator@example.com', subject: 'Test', body: 'Hello' },
          { userConfirmed: false }
        ),
      /Explicit user confirmation is required/
    );

    await assert.rejects(
      () =>
        googleWorkspaceService.createCalendarEvent(
          { summary: 'Sync', startIso: new Date().toISOString() },
          { userConfirmed: false }
        ),
      /Explicit user confirmation is required/
    );

    await assert.rejects(
      () =>
        googleWorkspaceService.createTask(
          { title: 'Verify build' },
          { userConfirmed: false }
        ),
      /Explicit user confirmation is required/
    );
  });

  it('runs unified search across local VFS and manages 15 personal connector states', async () => {
    assert.equal(DEFAULT_CONNECTORS.length, 15);
    const updated = await workspaceSearchService.setConnectorEnabled('google_vault', true);
    assert.ok(updated);
    assert.equal(updated.enabled, true);
    await workspaceSearchService.setConnectorEnabled('google_vault', false);

    const searchRes = await workspaceSearchService.unifiedSearch('gemini', { includeLive: false });
    assert.ok(searchRes.searchedSources.includes('vfs'));
    assert.ok(
      searchRes.results.some((r) => r.origin === 'vfs_local' && r.title.includes('gemini.md')),
      'Expected VFS search to find /root/gemini.md'
    );
  });

  it('modulates sentiment, valence, arousal, and transcription smoothly as AI speaks', () => {
    const alarmWindow = neuralityEngine.modulateSpeechWindow(
      'critical alert breach detected error failure',
      4
    );
    assert.equal(alarmWindow.sentiment, 'alarm');
    assert.ok(alarmWindow.arousal > 0.5);

    const calmWindow = neuralityEngine.modulateSpeechWindow(
      'calm peace gentle equilibrium breathe',
      8
    );
    assert.equal(calmWindow.sentiment, 'tranquil');
    assert.ok(calmWindow.valence > alarmWindow.valence);

    const snap = visualOutputBus.getState();
    assert.equal(snap.activeTranscription.sentiment, 'tranquil');
    assert.equal(snap.activeTranscription.wordIndex, 8);
    assert.equal(snap.activeTranscription.isSpeaking, true);
  });
});
