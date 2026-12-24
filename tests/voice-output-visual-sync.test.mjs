import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  parseTerminalOutputForVisualState,
  terminalOutputVisualBridge,
} from '../src/services/terminalOutputVisualBridge.ts';
import {
  analyzeSpokenTextAndTone,
  voiceVisualSyncService,
} from '../src/services/voiceVisualSyncService.ts';
import { parseCommandLine } from '../src/services/commandParser.ts';
import { resolveCommandRoute } from '../src/services/commandRoutingEngine.ts';
import { mapSpeechToEvent } from '../src/services/speechCommandMapper.ts';

describe('Terminal Output Visual Bridge & Sentiment Triggers', () => {
  it('parses error traces into high-energy alarm states and shatter impulses', () => {
    const ev = parseTerminalOutputForVisualState(
      'Fatal error: WebSocket connection timeout (code 500)',
      { lineType: 'error' }
    );
    assert.equal(ev.signalKind, 'error_trace');
    assert.equal(ev.sentiment, 'alarm');
    assert.equal(ev.impulse, 'shatter');
    assert.ok(ev.solenoidalFlux > 1.2);
    assert.ok(ev.turbulence > 1.0);
  });

  it('parses healthy verification summaries into tranquil harmonic calm states', () => {
    const ev = parseTerminalOutputForVisualState(
      'All 24 tests passed with 0 errors and 100% coherence.',
      { lineType: 'success' }
    );
    assert.equal(ev.signalKind, 'success_harmonic');
    assert.equal(ev.sentiment, 'tranquil');
    assert.equal(ev.impulse, 'calm');
    assert.ok(ev.solenoidalFlux < 0.6);
    assert.ok(ev.turbulence < 0.4);
  });

  it('extracts domain cues, hex colors, and explicit sentiment data', () => {
    const ev = parseTerminalOutputForVisualState(
      'Cosmic singularity orbital sync locked #a855f7 #38bdf8',
      {
        lineType: 'output',
        autoTopologyOnOutput: true,
        sentimentData: { valence: 0.65, arousal: 0.5 },
      }
    );
    assert.equal(ev.signalKind, 'cosmic_resonance');
    assert.equal(ev.sentiment, 'cosmic');
    assert.equal(ev.primaryHex, '#a855f7');
    assert.equal(ev.secondaryHex, '#38bdf8');
    assert.equal(ev.topology, 'singularity');
  });

  it('guards against self-trigger loops and respects neuralityAuto lock', () => {
    terminalOutputVisualBridge.clearHistory();
    const before = terminalOutputVisualBridge.getState().totalParsed;

    const ignored = terminalOutputVisualBridge.processCommandOutput(
      '[VOICE-SYNC] Status output ignored cleanly',
      'table'
    );
    assert.equal(ignored, null);
    assert.equal(terminalOutputVisualBridge.getState().totalParsed, before);

    let mockEnv = {
      topology: 'torus',
      sentiment: 'analytical',
      primaryColor: '#00f2ff',
      secondaryColor: '#818cf8',
      speed: 1.0,
      gravity: 1.0,
      turbulence: 0.4,
      bloomIntensity: 1.2,
      neuralityAuto: false,
    };

    const parsedOnly = terminalOutputVisualBridge.processCommandOutput(
      'Warning: packet latency threshold exceeded',
      'warn',
      mockEnv,
      (updater) => {
        mockEnv = typeof updater === 'function' ? updater(mockEnv) : updater;
      }
    );
    assert.ok(parsedOnly);
    assert.equal(mockEnv.sentiment, 'analytical'); // Unchanged while neuralityAuto is false
    assert.ok(terminalOutputVisualBridge.getState().totalParsed >= before + 1);
  });
});

describe('AI Synthesized Voice <-> Visual Renderer Synchronizer', () => {
  it('differentiates calm analytical speech from urgent energetic speech across flux, speed, and turbulence', () => {
    const calm = analyzeSpokenTextAndTone(
      'Verification steady. Analytical baseline invariant coherent across channels.'
    );
    const urgent = analyzeSpokenTextAndTone(
      'Warning! Critical anomaly breach detected in telemetry stream!'
    );

    assert.equal(calm.tonalRegister, 'calm_analytical');
    assert.equal(calm.sentiment, 'analytical');
    assert.equal(urgent.tonalRegister, 'urgent_alert');
    assert.equal(urgent.sentiment, 'alarm');

    // Run through synchronizer lifecycle
    let envSnapshot = {
      topology: 'torus',
      sentiment: 'tranquil',
      primaryColor: '#10b981',
      secondaryColor: '#06b6d4',
      speed: 1.0,
      gravity: 1.0,
      turbulence: 0.3,
      bloomIntensity: 1.1,
      activeSpeechText: '',
      activeSpeechWord: '',
      activeSpeechTone: '',
      neuralityAuto: true,
    };
    const setter = (updater) => {
      envSnapshot = typeof updater === 'function' ? updater(envSnapshot) : updater;
    };

    voiceVisualSyncService.clearHistory();
    voiceVisualSyncService.setAutoGeometryShift(true);

    const calmShift = voiceVisualSyncService.synchronizeSpeechStart(
      'Verification steady. Analytical baseline invariant coherent across channels.',
      setter,
      { force: true }
    );
    const urgentShift = voiceVisualSyncService.synchronizeSpeechStart(
      'Warning! Critical anomaly breach detected in telemetry stream!',
      setter,
      { force: true }
    );

    assert.ok(
      calmShift.motionShift.solenoidalFlux < urgentShift.motionShift.solenoidalFlux,
      'Calm analytical speech should drive gentler solenoidal flux than urgent alert'
    );
    assert.ok(calmShift.motionShift.speed < urgentShift.motionShift.speed);
    assert.ok(calmShift.motionShift.turbulence < urgentShift.motionShift.turbulence);
    assert.notEqual(calmShift.colorShift.primaryHex, urgentShift.colorShift.primaryHex);
    assert.equal(envSnapshot.sentiment, 'alarm');
    assert.equal(envSnapshot.topology, 'singularity');
    assert.equal(voiceVisualSyncService.getSnapshot().isSpeaking, true);

    const wordShift = voiceVisualSyncService.synchronizeWordProgress(
      'Warning! Critical anomaly breach detected in telemetry stream!',
      'anomaly',
      2,
      8,
      setter,
      { force: true }
    );
    assert.ok(wordShift);
    assert.equal(envSnapshot.activeSpeechWord, 'anomaly');

    const endShift = voiceVisualSyncService.synchronizeSpeechEnd(setter);
    assert.equal(endShift.phase, 'end');
    assert.equal(voiceVisualSyncService.getSnapshot().isSpeaking, false);
    assert.equal(envSnapshot.activeSpeechWord, '');
  });

  it('registers CLI commands and natural speech mappings for VoiceVisualSyncPanel', () => {
    const parsed = parseCommandLine('voicesync status');
    assert.equal(parsed.pipelines[0]?.stages[0]?.canonicalCommand, 'voicesync');
    assert.equal(parsed.pipelines[0]?.stages[0]?.category, 'system_function');

    const route = resolveCommandRoute('vbridge status', '/root');
    assert.equal(route.record?.channel, 'visual_environment');

    assert.equal(mapSpeechToEvent('please open voice sync panel'), 'gaia:open-voice-sync');
  });
});
