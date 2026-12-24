import test from 'node:test';
import assert from 'node:assert/strict';

import { neuralityEngine } from '../src/services/neuralityEngine.ts';
import { vfs } from '../src/services/vfsService.ts';
import { parseCommandLine, classifyCommandCategory } from '../src/services/commandParser.ts';
import {
  SYSTEM_BIN_ENTRIES,
  SYSTEM_FEATURE_MANIFESTS,
  SYSTEM_SCRIPTS,
  extractExecutableTargetFromVfsContent,
} from '../src/services/vfsAppRegistry.ts';
import {
  resolveCommandRoute,
  resolveCommandVoiceResponse,
} from '../src/services/commandRoutingEngine.ts';
import { parseTerminalOutputForVisualState } from '../src/services/terminalOutputVisualBridge.ts';

test('Real-Time Neural Sentiment Engine & Conversation Context Fusion', async (t) => {
  await t.test('analyzeLiveInput smoothly maps emotional text to palette, particle dynamics & ambient geometry', () => {
    neuralityEngine.clearContext();
    neuralityEngine.setLiveInputEnabled(true);

    const serene = neuralityEngine.analyzeLiveInput(
      'I feel deeply peaceful and calm walking through a quiet emerald forest',
      [],
      undefined,
      { forceTopologyShift: true }
    );
    assert.ok(['nature', 'tranquil'].includes(serene.sentiment), `Expected nature/tranquil sentiment, got ${serene.sentiment}`);
    assert.ok(serene.valence > 0.25, `Expected positive serene valence, got ${serene.valence}`);
    assert.ok(serene.particleDynamics.speedMod > 0 && serene.particleDynamics.speedMod < 1.5);
    assert.ok(serene.ambientGeometry.breathingRate > 0);

    const urgent = neuralityEngine.analyzeLiveInput(
      'CRITICAL ALERT! Everything is crashing and broken, emergency failure!!',
      [],
      undefined,
      { forceTopologyShift: true }
    );
    assert.equal(urgent.sentiment, 'alarm');
    assert.equal(urgent.topology, 'singularity');
    assert.equal(urgent.primaryColor, '#ef4444');
    assert.ok(urgent.particleDynamics.speedMod > serene.particleDynamics.speedMod, 'Alarm state must accelerate particle speed vs serene');
    assert.ok(urgent.particleDynamics.dispersion > serene.particleDynamics.dispersion, 'Alarm state must widen particle dispersion');
    assert.ok(urgent.arousal > serene.arousal);
  });

  await t.test('analyzeLiveInput previews explicit render/sentiment drafts including humandroid', () => {
    neuralityEngine.setLiveInputEnabled(true);
    const previewHum = neuralityEngine.analyzeLiveInput('render humandroid');
    assert.equal(previewHum.topology, 'humandroid');
    assert.equal(previewHum.ambientGeometry.topology, 'humandroid');

    const previewMood = neuralityEngine.analyzeLiveInput('sentiment cosmic');
    assert.equal(previewMood.sentiment, 'cosmic');
  });

  await t.test('conversation context buffer weights trailing emotional turns organically', () => {
    neuralityEngine.clearContext();
    const cosmicTurn = [
      { role: 'user', text: 'Let us explore cosmic nebulae, distant galaxies, and orbital starlight together' },
      { role: 'model', text: 'Harmonic celestial manifold drifting across interstellar horizons.' },
    ];
    const followUp = neuralityEngine.analyze('Tell me more about what we see out there', {
      conversationContext: cosmicTurn,
    });
    assert.equal(followUp.sentiment, 'cosmic');
    assert.equal(followUp.topology, 'galaxy');
    assert.equal(followUp.contextWindowDepth, 2);

    const snap = neuralityEngine.getContextSnapshot();
    assert.ok(snap.contextDepth >= 1);
    assert.equal(snap.liveInputEnabled, true);
  });

  await t.test('pure Unix shell navigation drafts keep active ambient topology stable without flicker', () => {
    neuralityEngine.setDomain('cosmic');
    const before = neuralityEngine.getCurrentState();
    assert.equal(before.topology, 'galaxy');

    const afterLs = neuralityEngine.analyzeLiveInput('ls -la /root');
    assert.equal(afterLs.topology, 'galaxy');
    assert.equal(afterLs.emotionalTrajectory, 'focused');
  });

  await t.test('analyzeCommandInput updates affective context on executed CLI commands and adapts topology on natural-language prompts', () => {
    neuralityEngine.clearContext();
    neuralityEngine.setDomain('cosmic');
    const cmdState = neuralityEngine.analyzeCommandInput('netsec scan critical breach firewall alert');
    assert.equal(cmdState.sentiment, 'alarm');
    assert.equal(cmdState.topology, 'galaxy', 'Short CLI security utility should preserve current topology');
    assert.ok(cmdState.contextWindowDepth >= 1);
    assert.ok(cmdState.particleDynamics.turbulence > 0.4);

    const naturalState = neuralityEngine.analyzeCommandInput(
      'I feel calm and peaceful walking through an emerald forest under warm sunlight'
    );
    assert.ok(['nature', 'tranquil'].includes(naturalState.sentiment));
    assert.ok(['forest', 'torus'].includes(naturalState.topology));
    assert.ok(naturalState.valence > 0.2);
  });
});

test('VFS Unified App Registry (/bin, /opt/features, /sys/functions, /root/scripts) & Extended CLI Parser', async (t) => {
  await t.test('VFS includes hidden dotfiles and /.sovereign vault with includeHidden filtering', () => {
    const visibleOnly = vfs.listDir('/root', '.', { includeHidden: false });
    const allEntries = vfs.listDir('/root', '.', { includeHidden: true });

    assert.ok(allEntries.length > visibleOnly.length, 'includeHidden=true must reveal hidden dotfiles in /root');
    assert.ok(!visibleOnly.some((e) => e.name.startsWith('.')), 'includeHidden=false must hide dotfiles');
    assert.ok(allEntries.some((e) => e.name === '.hidden_features.json'));
    assert.ok(allEntries.some((e) => e.name === '.neural_calibration.json'));
    assert.ok(vfs.countHiddenInDir('/root', '.') >= 4);

    const matrix = vfs.readFile('/', '/.sovereign/unlock_matrix.md');
    assert.ok(matrix.includes('neurality live on'));

    const hiddenManifest = JSON.parse(vfs.readFile('/root', '.hidden_features.json'));
    assert.equal(hiddenManifest.schema, 'nexus.hidden_features.v2');
    assert.ok(Array.isArray(hiddenManifest.subsystems) && hiddenManifest.subsystems.length >= 5);
  });

  await t.test('VFS houses comprehensive app features, /bin executables, /sys/functions & runnable scripts', () => {
    const binList = vfs.listDir('/', '/bin');
    assert.ok(binList.length >= 45, `Expected comprehensive /bin catalog, got ${binList.length}`);
    assert.ok(SYSTEM_BIN_ENTRIES.some((b) => b.name === 'humandroid'));
    assert.ok(SYSTEM_BIN_ENTRIES.some((b) => b.name === 'stagehand'));
    assert.ok(SYSTEM_BIN_ENTRIES.some((b) => b.name === 'neurality'));

    const featuresList = vfs.listDir('/', '/opt/features');
    assert.equal(featuresList.length, SYSTEM_FEATURE_MANIFESTS.length);
    const stagehandManifest = vfs.readFile('/', '/opt/features/stagehand_studio.json');
    const extractedManifest = extractExecutableTargetFromVfsContent('/opt/features/stagehand_studio.json', stagehandManifest);
    assert.equal(extractedManifest.kind, 'feature_manifest');
    assert.deepEqual(extractedManifest.commands, ['stagehand open']);

    const binWrapper = vfs.readFile('/', '/bin/render');
    const extractedBin = extractExecutableTargetFromVfsContent('/bin/render', binWrapper);
    assert.equal(extractedBin.kind, 'bin_wrapper');
    assert.deepEqual(extractedBin.commands, ['render']);

    const fnFiles = vfs.listDir('/', '/sys/functions');
    assert.ok(fnFiles.some((f) => f.name === 'visual_topologies.json'));
    assert.ok(fnFiles.some((f) => f.name === 'sentiment_presets.json'));
    assert.ok(fnFiles.some((f) => f.name === 'voice_profiles.json'));
    assert.ok(fnFiles.some((f) => f.name === 'command_index.json'));

    const scriptContent = vfs.readFile('/root', 'scripts/ambient-showcase.sh');
    const extractedScript = extractExecutableTargetFromVfsContent('/root/scripts/ambient-showcase.sh', scriptContent);
    assert.equal(extractedScript.kind, 'shell_script');
    assert.ok(extractedScript.commands.length >= Object.keys(SYSTEM_SCRIPTS).length - 2);
    assert.ok(extractedScript.commands.includes('render galaxy'));
  });

  await t.test('commandParser parses ll, la, hidden, /bin paths, sh scripts, and env assignments', () => {
    assert.equal(classifyCommandCategory('ll'), 'file_navigation');
    assert.equal(classifyCommandCategory('la'), 'file_navigation');
    assert.equal(classifyCommandCategory('hidden'), 'system_function');
    assert.equal(classifyCommandCategory('mood'), 'system_function');
    assert.equal(classifyCommandCategory('context'), 'system_function');
    assert.equal(classifyCommandCategory('sh'), 'system_function');
    assert.equal(classifyCommandCategory('run'), 'system_function');
    assert.equal(classifyCommandCategory('humandroid'), 'system_function');

    const parsed = parseCommandLine('cd /.sovereign && ls -la ; hidden --all');
    assert.equal(parsed.pipelines.length, 3);
    assert.equal(parsed.pipelines[0].stages[0].canonicalCommand, 'cd');
    assert.deepEqual(parsed.pipelines[0].stages[0].args, ['/.sovereign']);
    assert.equal(parsed.pipelines[1].stages[0].canonicalCommand, 'ls');
    assert.deepEqual(parsed.pipelines[1].stages[0].flags, ['l', 'a']);
    assert.equal(parsed.pipelines[2].stages[0].canonicalCommand, 'hidden');
    assert.equal(parsed.pipelines[2].stages[0].longFlags.all, true);

    const binParsed = parseCommandLine('MOOD=cosmic /bin/render humandroid');
    assert.equal(binParsed.pipelines[0].stages[0].canonicalCommand, 'render');
    assert.equal(binParsed.pipelines[0].stages[0].executablePath, '/bin/render');
    assert.deepEqual(binParsed.pipelines[0].stages[0].args, ['humandroid']);

    const scriptParsed = parseCommandLine('./scripts/humandroid-voice-sync.sh');
    assert.equal(scriptParsed.pipelines[0].stages[0].executablePath, './scripts/humandroid-voice-sync.sh');
    assert.equal(scriptParsed.pipelines[0].stages[0].category, 'system_function');
  });

  await t.test('terminal execution routes directly to 3D visuals and AI voice activation', () => {
    const humRoute = resolveCommandRoute('render humandroid', '/root');
    assert.ok(humRoute.record);
    assert.equal(humRoute.record.directive.geometryTarget?.topology, 'humandroid');

    const shRoute = resolveCommandRoute('sh /root/scripts/ambient-showcase.sh', '/root');
    assert.ok(shRoute.record);
    assert.ok(shRoute.record.targetSinks.includes('AudioVoiceService'));
    assert.ok(shRoute.record.targetSinks.includes('VisualRenderer3D'));

    const renderVoice = resolveCommandVoiceResponse(humRoute.sequence.pipelines[0].stages[0], 'success');
    assert.equal(renderVoice.shouldSpeak, true);
    assert.equal(renderVoice.preserveManualVisuals, true);
    assert.match(renderVoice.spokenText, /humandroid/i);

    const geminiStage = parseCommandLine('gemini explain gravity').pipelines[0].stages[0];
    const geminiVoice = resolveCommandVoiceResponse(geminiStage, 'success');
    assert.equal(geminiVoice.shouldSpeak, false, 'Self-voicing chat commands must not double-speak');

    const visualEvt = parseTerminalOutputForVisualState('Topology morphed to humandroid cleanly.', {
      lineType: 'success',
      autoTopologyOnOutput: true,
    });
    assert.equal(visualEvt.topology, 'humandroid');

    for (const toolCmd of ['plugins', 'drivers', 'registry', 'vgs', 'atc', 'logs', 'transcribe', 'voicelive', 'palette', 'entropy', 'chmod']) {
      assert.ok(SYSTEM_BIN_ENTRIES.some((b) => b.name === toolCmd), `Missing /bin/${toolCmd}`);
      const routed = resolveCommandRoute(toolCmd, '/root');
      assert.ok(routed.record, `Expected route for ${toolCmd}`);
      const stage = routed.sequence.pipelines[0].stages[0];
      const voice = resolveCommandVoiceResponse(stage, 'success');
      assert.equal(voice.shouldSpeak, true, `Expected voice feedback for ${toolCmd}`);
      assert.ok(voice.spokenText.length > 0);
    }
  });

  await t.test('VFS houses /var/log, /usr/lib/ai modules, /opt/tools, and supports chmod & live log streaming', () => {
    const logs = vfs.listDir('/', '/var/log');
    for (const name of ['system.log', 'sentiment.log', 'commands.log', 'neurality.log', 'security.log', 'voice.log']) {
      assert.ok(logs.some((l) => l.name === name), `Missing /var/log/${name}`);
    }

    const aiMods = vfs.listDir('/', '/usr/lib/ai');
    assert.ok(aiMods.length >= 9, `Expected >= 9 AI modules in /usr/lib/ai, got ${aiMods.length}`);
    const sentModRaw = vfs.readFile('/', '/usr/lib/ai/neural_sentiment_engine.json');
    const extractedAi = extractExecutableTargetFromVfsContent('/usr/lib/ai/neural_sentiment_engine.json', sentModRaw);
    assert.equal(extractedAi.kind, 'feature_manifest');
    assert.deepEqual(extractedAi.commands, ['neurality context']);

    const tools = vfs.listDir('/', '/opt/tools');
    assert.ok(tools.length >= 10, `Expected >= 10 tools in /opt/tools, got ${tools.length}`);
    const stagehandTool = extractExecutableTargetFromVfsContent(
      '/opt/tools/stagehand.json',
      vfs.readFile('/', '/opt/tools/stagehand.json')
    );
    assert.deepEqual(stagehandTool.commands, ['stagehand open']);

    // Direct path parser support for /usr/lib/ai and /opt/tools
    const aiParsed = parseCommandLine('/usr/lib/ai/humandroid_embodiment.json');
    assert.equal(aiParsed.pipelines[0].stages[0].executablePath, '/usr/lib/ai/humandroid_embodiment.json');
    assert.equal(aiParsed.pipelines[0].stages[0].category, 'system_function');

    // chmod manipulation + live log streaming
    vfs.writeFile('/root', 'test_tool.sh', 'echo hello\n', false);
    const chmodRes = vfs.chmod('/root', 'test_tool.sh', '755');
    assert.equal(chmodRes.permissions, 'rwxr-xr-x');
    vfs.remove('/root', 'test_tool.sh');

    vfs.appendLog('sentiment.log', '[TEST] valence=0.80 mood=nature');
    const updatedSentLog = vfs.readFile('/', '/var/log/sentiment.log');
    assert.ok(updatedSentLog.includes('valence=0.80 mood=nature'));
  });
});

