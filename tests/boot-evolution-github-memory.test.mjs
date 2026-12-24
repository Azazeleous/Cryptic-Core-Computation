import test from 'node:test';
import assert from 'node:assert/strict';
import { createAxsResourceGovernor, octaveTrace } from '../src/services/axsResourceGovernor.mjs';
import { BackgroundEvolutionEngine } from '../src/services/backgroundEvolutionEngine.ts';
import { AutopoieticOrchestrator } from '../src/services/autopoieticOrchestrator.ts';
import {
  TARGET_GITHUB_HANDLES,
  VERIFIED_ALIAS_MAP,
  isValidGithubOwner,
  isValidGithubRepo,
  sanitizeGithubContentPath,
  classifyGithubRepoCapability,
} from '../src/services/githubValidation.ts';
import { parseCommandLine } from '../src/services/commandParser.ts';
import { executeGeminiToolCall } from '../src/services/geminiToolDefinitions.ts';

test('axsResourceGovernor tracks jitter EMA & damping factor while preserving tier budgets', () => {
  assert.equal(octaveTrace(0).x, 2.375);

  const gov = createAxsResourceGovernor({ maxParticles: 4000, windowSize: 24, reviewEvery: 12 });
  let status = gov.status();
  assert.equal(status.stabilityScore, 1);
  assert.equal(status.fpsCap, 60);
  assert.equal(status.particleCount, 4000);

  // Feed 6 steady 16.6ms frames then a jitter spike
  let ts = 1000;
  for (let i = 0; i < 6; i++) {
    status = gov.observe(3.5, ts);
    ts += 16.6;
  }
  assert.ok(status.frameDeltaEmaMs > 14 && status.frameDeltaEmaMs < 19);
  assert.ok(status.jitterMs < 2.0);

  status = gov.observe(4.2, ts + 45);
  assert.ok(status.jitterMs > 1.5);
  assert.ok(status.smoothDampingFactor < 1.0);
});

test('BackgroundEvolutionEngine & AutopoieticOrchestrator perform closed-loop co-evolution', () => {
  let feedback = AutopoieticOrchestrator.runCoEvolutionCycle({
    renderWorkMs: 3.8,
    jitterMs: 0.4,
    observedFps: 60,
  });
  for (let i = 0; i < 15; i++) {
    feedback = AutopoieticOrchestrator.runCoEvolutionCycle({
      renderWorkMs: 3.8,
      jitterMs: 0.4,
      observedFps: 60,
    });
  }

  assert.ok(feedback.coEvolutionCycle >= 16);
  assert.ok(feedback.stabilityScore > 0.7);
  assert.ok(feedback.recommendedBloom >= 1.0 && feedback.recommendedBloom <= 2.0);

  const updated = BackgroundEvolutionEngine.setCoEvolutionParameters({
    dampingLambda: 99,
    bloomCeiling: 0.2,
  });
  assert.equal(updated.dampingLambda, 12.0);
  assert.equal(updated.bloomCeiling, 0.6);

  // Verify fallback contract remains intact
  BackgroundEvolutionEngine.evolveBackgroundPosture(95.0, 1.0);
  assert.equal(BackgroundEvolutionEngine.getActiveRenderConfig().rayMarchingSteps, 128);
});

test('githubValidation validates handles, aliases, paths, and repository capability domains', () => {
  assert.deepEqual([...TARGET_GITHUB_HANDLES], ['machackabook', 'Azazeleousm']);
  assert.equal(VERIFIED_ALIAS_MAP.azazeleousm, 'Azazeleous');

  assert.equal(isValidGithubOwner('machackabook'), true);
  assert.equal(isValidGithubOwner('Azazeleousm'), true);
  assert.equal(isValidGithubOwner('../etc'), false);
  assert.equal(isValidGithubOwner('bad owner'), false);

  assert.equal(isValidGithubRepo('OMNI-KERNEL-The-Oracle-Singularity'), true);
  assert.equal(isValidGithubRepo('..'), false);

  assert.equal(sanitizeGithubContentPath('../secrets.txt').ok, false);
  assert.equal(sanitizeGithubContentPath('/README.md').path, 'README.md');

  const neural = classifyGithubRepoCapability({
    name: 'OMNI-KERNEL-The-Oracle-Singularity',
    description: 'Gemini oracle neural architecture',
    language: 'TypeScript',
  });
  assert.equal(neural.capabilityDomain, 'ai_orchestrator');
  assert.equal(neural.recommendedTopology, 'neural');

  const ledger = classifyGithubRepoCapability({
    name: 'nexus-ncbre-provenance-ledger-',
    description: 'Cryptographic integrity ledger',
    language: 'Python',
  });
  assert.equal(ledger.capabilityDomain, 'security_ledger');
  assert.equal(ledger.recommendedTopology, 'singularity');
});

test('commandParser routes gh, github, repos, evolution, showcase, and memory commands', () => {
  for (const cmd of ['gh sync', 'github list', 'repos', 'evolution status', 'evolve step', 'showcase', 'memory status']) {
    const parsed = parseCommandLine(cmd);
    assert.equal(parsed.pipelines[0].stages[0].category, 'system_function', `Expected system_function for ${cmd}`);
  }
});

test('geminiToolDefinitions executes tune_evolution_parameters & manage_persistent_memory directives', async () => {
  const collector = {};

  const evoRes = await executeGeminiToolCall(
    'tune_evolution_parameters',
    { autoRegulate: true, dampingLambda: 5.5, bloomCeiling: 1.5, triggerShowcase: true, showcaseDurationMs: 3200 },
    collector
  );
  assert.equal(evoRes.ok, true);
  assert.equal(collector.evolutionUpdates.length, 1);
  assert.equal(collector.evolutionUpdates[0].triggerShowcase, true);

  const memRes = await executeGeminiToolCall(
    'manage_persistent_memory',
    { action: 'save_engram', topic: 'coevolution', content: 'Verified latency feedback loop', tags: ['gaia', 'evo'] },
    collector
  );
  assert.equal(memRes.ok, true);
  assert.equal(collector.memoryOperations.length, 1);
  assert.equal(collector.memoryOperations[0].topic, 'coevolution');
});

import fs from 'node:fs';

test('enhanced WebGPU post-processing, SSE chat stream, and GitHub tree mount contracts exist', () => {
  const serverSrc = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.ok(serverSrc.includes("app.post('/api/chat/stream'"), 'server.ts should expose POST /api/chat/stream');
  assert.ok(serverSrc.includes("streamHandler: 'POST /api/chat/stream'"), 'runtime-status should advertise streamHandler');

  const rendererSrc = fs.readFileSync(new URL('../src/components/VisualRenderer3D.tsx', import.meta.url), 'utf8');
  assert.ok(rendererSrc.includes('THREE.RenderPipeline'), 'VisualRenderer3D should integrate WebGPU RenderPipeline');
  assert.ok(rendererSrc.includes("from 'three/addons/tsl/display/BloomNode.js'"), 'VisualRenderer3D should import TSL bloom');
  assert.ok(rendererSrc.includes("gaia:toggle-hud-overlay"), 'VisualRenderer3D should support Cinema HUD overlay toggle');

  const ghSvcSrc = fs.readFileSync(new URL('../src/services/githubProjectsService.ts', import.meta.url), 'utf8');
  assert.ok(ghSvcSrc.includes('mountRepoTreeToVfs('), 'githubProjectsService should expose mountRepoTreeToVfs');
});

import { generateAutocompileBootstrapFiles } from '../src/services/appBundleService.ts';

test('appBundleService generates cross-platform autocompile launchers and framework config', () => {
  const files = generateAutocompileBootstrapFiles({
    preset: 'hardware-studio',
    adoptedSummary: {
      name: 'sensor-rig',
      slug: 'sensor-rig',
      stack: 'web-hardware-dsp',
      fileCount: 6,
    },
  });

  assert.ok(files['launch.sh']?.includes('autocompile-bootstrap.mjs'));
  assert.ok(files['launch.bat']?.includes('autocompile-bootstrap.mjs'));
  assert.ok(files['launch.ps1']?.includes('autocompile-bootstrap.mjs'));
  assert.ok(files['START_HERE.md']?.includes('sensor-rig'));
  assert.ok(files['scripts/autocompile-bootstrap.mjs']?.includes('npm run build'));

  const fw = JSON.parse(files['hyperterminal.framework.json']);
  assert.equal(fw.preset, 'hardware-studio');
  assert.equal(fw.adoptedProject.slug, 'sensor-rig');
  assert.equal(fw.capabilities.webusb, true);
  assert.equal(fw.capabilities.webaudio, true);
  assert.equal(fw.capabilities.bluetoothBle, true);
});

test('server.ts exposes stage-adopted-project & export-app-zip with safe boundary checks', () => {
  const serverSrc = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.ok(serverSrc.includes("app.post('/api/system/stage-adopted-project'"));
  assert.ok(serverSrc.includes("app.post('/api/system/export-app-zip'"));
  assert.ok(serverSrc.includes('resolveSafeReadPath'));
  assert.ok(serverSrc.includes('isSymbolicLink()'));
});

test('commandParser and geminiToolDefinitions support adopt, framework, bootstrap, and autocompile', async () => {
  for (const cmd of ['adopt status', 'framework probe', 'bootstrap', 'autocompile']) {
    const parsed = parseCommandLine(cmd);
    assert.equal(parsed.pipelines[0].stages[0].category, 'system_function', `Expected system_function for ${cmd}`);
  }

  const collector = {};
  const res = await executeGeminiToolCall(
    'adopt_and_configure_workspace',
    { action: 'configure_framework', preset: 'hardware-studio', capability: 'usb' },
    collector
  );
  assert.equal(res.ok, true);
  assert.equal(collector.adoptionOperations.length, 1);
  assert.equal(collector.adoptionOperations[0].preset, 'hardware-studio');
  assert.equal(collector.adoptionOperations[0].capability, 'usb');
});

import { computeHumandroidSnapshot } from '../src/services/humandroidEmbodimentService.ts';
import { audioVoiceService } from '../src/services/audioVoiceService.ts';

test('humandroidEmbodimentService scales morphology and voice monotonically across computations, files, capabilities, and personality', () => {
  const baseline = computeHumandroidSnapshot({
    computationsCount: 1,
    coEvolutionCycles: 0,
    dialogueTurns: 0,
    vfsTotalFiles: 4,
    vfsTotalDirs: 2,
    adoptedProjectsCount: 0,
    mountedZipsCount: 0,
    githubReposCount: 0,
    supportedCapabilitiesCount: 1,
    activeCapabilitiesCount: 0,
    activeCapabilityIds: [],
    archetype: 'reflective',
    traits: { warmth: 0.7, curiosity: 0.7, directness: 0.6, playfulness: 0.4, philosophicalDepth: 0.75, empathy: 0.7 },
    moodArc: 'attentive',
  });
  assert.equal(baseline.stage, 'primordial_lattice');
  assert.ok(baseline.morphProgress < 0.25);

  const matured = computeHumandroidSnapshot({
    computationsCount: 160,
    coEvolutionCycles: 850,
    dialogueTurns: 36,
    vfsTotalFiles: 95,
    vfsTotalDirs: 22,
    adoptedProjectsCount: 3,
    mountedZipsCount: 2,
    githubReposCount: 14,
    supportedCapabilitiesCount: 7,
    activeCapabilitiesCount: 6,
    activeCapabilityIds: ['usb', 'webaudio', 'bluetooth', 'serial', 'hid', 'network'],
    archetype: 'empathetic',
    traits: { warmth: 0.94, curiosity: 0.88, directness: 0.65, playfulness: 0.55, philosophicalDepth: 0.92, empathy: 0.95 },
    moodArc: 'deeply connected',
  });
  assert.equal(matured.stage, 'sovereign_embodiment');
  assert.ok(matured.morphProgress >= 0.83);
  assert.ok(matured.visualStyle.solidArmorRatio > baseline.visualStyle.solidArmorRatio);
  assert.ok(matured.visualStyle.wireframeBlend < baseline.visualStyle.wireframeBlend);
  assert.equal(matured.visualStyle.silhouetteFlavor, 'serene');

  const analyticalSnapshot = computeHumandroidSnapshot({
    ...matured.signals,
    archetype: 'analytical',
    traits: { warmth: 0.45, curiosity: 0.75, directness: 0.95, playfulness: 0.35, philosophicalDepth: 0.72, empathy: 0.5 },
  });
  assert.equal(analyticalSnapshot.visualStyle.silhouetteFlavor, 'crystalline');
  assert.notEqual(analyticalSnapshot.scaledVoice.carrierFreqHz, matured.scaledVoice.carrierFreqHz);
  assert.ok(analyticalSnapshot.scaledVoice.effectiveRate > matured.scaledVoice.effectiveRate);

  const voiceScaled = audioVoiceService.applyDynamicPersonalityScaling(matured.scaledVoice, true);
  assert.equal(voiceScaled.autoScaleWithAvatar, true);
  assert.equal(voiceScaled.pitch, matured.scaledVoice.effectivePitch);
  assert.equal(voiceScaled.rate, matured.scaledVoice.effectiveRate);
});

test('commandParser and VisualRenderer3D support avatar/humandroid CLI and 3D embodiment group', () => {
  for (const cmd of ['avatar status', 'humandroid focus', 'embodiment studio', 'render humandroid']) {
    const parsed = parseCommandLine(cmd);
    assert.equal(parsed.pipelines[0].stages[0].category, 'system_function', `Expected system_function for ${cmd}`);
  }

  const typesSrc = fs.readFileSync(new URL('../src/types/index.ts', import.meta.url), 'utf8');
  assert.ok(typesSrc.includes("| 'humandroid'"));

  const rendererSrc = fs.readFileSync(new URL('../src/components/VisualRenderer3D.tsx', import.meta.url), 'utf8');
  assert.ok(rendererSrc.includes('humandroidGroup'));
  assert.ok(rendererSrc.includes('pHumandroidTargets'));
});


