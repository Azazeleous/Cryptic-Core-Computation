import test from 'node:test';
import assert from 'node:assert/strict';

import {
  tokenizeCommandLine,
  parseCommandLine,
  classifyCommandCategory,
} from '../src/services/commandParser.ts';
import {
  visualOutputBus,
  inferFilePreviewCategory,
} from '../src/services/visualOutputBus.ts';
import { neuralityEngine } from '../src/services/neuralityEngine.ts';

test('Command-Line Parser & Tokenizer', async (t) => {
  await t.test('tokenizeCommandLine preserves quoted strings, escaped spaces, and structural operators', () => {
    const tokens = tokenizeCommandLine('write notes.txt "hello \\"quantum\\" world" >> log.txt');
    assert.deepEqual(tokens, ['write', 'notes.txt', 'hello "quantum" world', '>>', 'log.txt']);

    const pipedTokens = tokenizeCommandLine("cat /welcome.txt | grep 'neural lattice' ; pwd");
    assert.deepEqual(pipedTokens, ['cat', '/welcome.txt', '|', 'grep', 'neural lattice', ';', 'pwd']);
  });

  await t.test('parseCommandLine normalizes aliases, short/long flags, pipelines, sequences, and redirections', () => {
    const seq = parseCommandLine('dir -la --sort=size ; read /config/app.json | grep "port" > filtered.txt');
    assert.equal(seq.pipelines.length, 2);

    const p1 = seq.pipelines[0];
    assert.equal(p1.isPiped, false);
    assert.equal(p1.primaryCategory, 'file_navigation');
    assert.equal(p1.stages[0].command, 'dir');
    assert.equal(p1.stages[0].canonicalCommand, 'ls');
    assert.deepEqual(p1.stages[0].flags, ['l', 'a']);
    assert.equal(p1.stages[0].longFlags.sort, 'size');

    const p2 = seq.pipelines[1];
    assert.equal(p2.isPiped, true);
    assert.equal(p2.stages.length, 2);
    assert.equal(p2.stages[0].canonicalCommand, 'cat');
    assert.deepEqual(p2.stages[0].args, ['/config/app.json']);
    assert.equal(p2.stages[1].canonicalCommand, 'grep');
    assert.deepEqual(p2.stages[1].args, ['port']);
    assert.deepEqual(p2.stages[1].redirect, { mode: 'overwrite', target: 'filtered.txt' });
  });

  await t.test('parseCommandLine preserves negative numeric args without treating them as flags', () => {
    const seq = parseCommandLine('gravity -0.5');
    assert.equal(seq.pipelines[0].stages[0].canonicalCommand, 'gravity');
    assert.deepEqual(seq.pipelines[0].stages[0].args, ['-0.5']);
    assert.deepEqual(seq.pipelines[0].stages[0].flags, []);
  });

  await t.test('classifyCommandCategory routes commands into expected domains', () => {
    assert.equal(classifyCommandCategory('ls'), 'file_navigation');
    assert.equal(classifyCommandCategory('cd'), 'file_navigation');
    assert.equal(classifyCommandCategory('sentiment'), 'system_function');
    assert.equal(classifyCommandCategory('render'), 'system_function');
    assert.equal(classifyCommandCategory('gemini'), 'ai_dialogue');
    assert.equal(classifyCommandCategory('unknown_custom'), 'subsystem');
  });
});

test('Visual Output Bus & Real-Time Canvas State', async (t) => {
  await t.test('inferFilePreviewCategory classifies code, markdown, json, config, and text accurately', () => {
    assert.deepEqual(inferFilePreviewCategory('/src/App.tsx'), { extension: 'tsx', previewType: 'code' });
    assert.deepEqual(inferFilePreviewCategory('/docs/README.md'), { extension: 'md', previewType: 'markdown' });
    assert.deepEqual(inferFilePreviewCategory('/package.json'), { extension: 'json', previewType: 'json' });
    assert.deepEqual(inferFilePreviewCategory('/.env.example'), { extension: 'example', previewType: 'config' });
    assert.deepEqual(inferFilePreviewCategory('/notes/readme.txt'), { extension: 'txt', previewType: 'text' });
  });

  await t.test('dispatch, MAX_ENTRIES cap, scroll, filePreview, transcription, clear, and subscribe work reactively', () => {
    visualOutputBus.clear();
    let notifications = 0;
    const unsub = visualOutputBus.subscribe(() => {
      notifications += 1;
    });

    for (let i = 0; i < 65; i++) {
      visualOutputBus.dispatch({
        kind: 'output',
        text: `line ${i}\nline ${i}.2`,
        cwd: '/',
        timestamp: '12:00:00',
        sentiment: 'analytical',
        accentColor: '#00f2ff',
      });
    }

    let snap = visualOutputBus.getState();
    assert.equal(snap.entries.length, 60);
    assert.equal(snap.entries[0].text, 'line 5\nline 5.2');
    assert.equal(snap.scrollOffset, 0);

    const scrolledUp = visualOutputBus.scroll('up', 10);
    assert.equal(scrolledUp, 10);
    visualOutputBus.scroll('down', 4);
    assert.equal(visualOutputBus.getState().scrollOffset, 6);
    visualOutputBus.scroll('bottom');
    assert.equal(visualOutputBus.getState().scrollOffset, 0);

    const preview = visualOutputBus.setFilePreview('/src/main.ts', 'const a = 1;\nexport default a;');
    assert.equal(preview.previewType, 'code');
    assert.equal(preview.lineCount, 2);
    assert.equal(visualOutputBus.getState().activeFilePreview?.name, 'main.ts');

    visualOutputBus.clearFilePreview();
    assert.equal(visualOutputBus.getState().activeFilePreview, null);

    visualOutputBus.updateTranscription({
      text: 'Harmonic neural lattice synchronized',
      activeWord: 'Harmonic',
      wordIndex: 0,
      isSpeaking: true,
      sentiment: 'calm',
      valence: 0.8,
      arousal: 0.25,
    });
    snap = visualOutputBus.getState();
    assert.equal(snap.activeTranscription.isSpeaking, true);
    assert.equal(snap.activeTranscription.activeWord, 'Harmonic');
    assert.equal(snap.activeTranscription.sentiment, 'calm');
    assert.ok(notifications > 60);

    unsub();
    visualOutputBus.clear();
    assert.equal(visualOutputBus.getState().entries.length, 0);
  });
});

test('Neurality Engine Sentiment & Affective Output', async (t) => {
  await t.test('analyze shifts affective valence, arousal, and environment mood by message sentiment', () => {
    const calmState = neuralityEngine.analyze('peaceful serene calm relax quiet tranquil stillness meditation');
    assert.equal(calmState.sentiment, 'tranquil');
    assert.ok(calmState.valence > 0.3, `Expected positive calm valence, got ${calmState.valence}`);
    assert.ok(calmState.arousal < 0.7, `Expected moderate/low calm arousal, got ${calmState.arousal}`);

    const errState = neuralityEngine.analyze('critical fatal panic glitch anomaly crash failure!!!');
    assert.ok(errState.valence < 0, `Expected negative valence on critical anomaly, got ${errState.valence}`);
    assert.ok(errState.arousal > 0.5, `Expected heightened arousal on critical anomaly, got ${errState.arousal}`);
  });

  await t.test('setDomain directly switches affective domain and emits consistent state', () => {
    const natureState = neuralityEngine.setDomain('nature');
    assert.equal(natureState.domain, 'nature');
    assert.equal(neuralityEngine.getCurrentState().domain, 'nature');
  });
});
