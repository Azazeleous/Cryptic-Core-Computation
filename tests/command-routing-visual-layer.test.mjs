import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { parseCommandLine } from '../src/services/commandParser.ts';
import {
  resolveCommandRoute,
  commandRoutingEngine,
  computeSentimentRenderProfile,
} from '../src/services/commandRoutingEngine.ts';

describe('Command-to-Renderer Input Routing & Sentiment Visual Layer', () => {
  it('routes file navigation commands to vfs_navigation with exact fileVisual directives', () => {
    const lsRoute = resolveCommandRoute('ls /root', '/root');
    assert.ok(lsRoute.record);
    assert.equal(lsRoute.record.channel, 'vfs_navigation');
    assert.equal(lsRoute.record.directive.fileVisual?.action, 'list');
    assert.ok(lsRoute.record.targetSinks.includes('VirtualFileSystem'));
    assert.ok(lsRoute.record.targetSinks.includes('VisualRenderer3D'));

    const catRoute = resolveCommandRoute('cat gemini.md', '/root');
    assert.equal(catRoute.record?.channel, 'vfs_navigation');
    assert.equal(catRoute.record?.directive.fileVisual?.action, 'preview');
    assert.equal(catRoute.record?.directive.fileVisual?.path, 'gemini.md');

    const zipRoute = resolveCommandRoute('mountzip bundle.zip', '/root');
    assert.equal(zipRoute.record?.channel, 'vfs_navigation');
    assert.equal(zipRoute.record?.directive.fileVisual?.action, 'archive');
  });

  it('routes visual environment commands to geometry, palette, and motion directives', () => {
    const topo = resolveCommandRoute('render tesseract', '/root');
    assert.equal(topo.record?.channel, 'visual_environment');
    assert.equal(topo.record?.directive.geometryTarget?.topology, 'tesseract');

    const sent = resolveCommandRoute('sentiment tranquil', '/root');
    assert.equal(sent.record?.channel, 'visual_environment');
    assert.equal(sent.record?.directive.paletteShift?.sentiment, 'tranquil');

    const impulse = resolveCommandRoute('shatter', '/root');
    assert.equal(impulse.record?.directive.motionProfile?.impulse, 'shatter');
    assert.equal(impulse.record?.directive.pulseIntensity, 1.0);
  });

  it('routes AI dialogue and system architecture commands and records routing history', () => {
    const parsedRouteCmd = parseCommandLine('route');
    assert.equal(parsedRouteCmd.pipelines[0]?.stages[0]?.category, 'system_function');

    const aiRec = commandRoutingEngine.routeAndDispatch('gemini explain harmonic motion', '/root');
    assert.ok(aiRec);
    assert.equal(aiRec.channel, 'ai_dialogue');
    assert.ok(aiRec.targetSinks.includes('AudioVoiceService'));
    assert.equal(aiRec.directive.voiceVisual?.mode, 'speak');

    const summary = commandRoutingEngine.formatArchitectureSummary();
    assert.match(summary, /COMMAND-TO-RENDERER INPUT ROUTING ARCHITECTURE/);
    assert.match(summary, /ai_dialogue/);
  });

  it('adapts color palette, geometry scale, motion speed, and AI voice wave style to sentiment and tone', () => {
    const calm = computeSentimentRenderProfile('tranquil', 0.8, 0.2, 'Harmonic Equilibrium');
    const alarm = computeSentimentRenderProfile('alarm', -0.8, 0.95, 'Critical Warning');
    const cosmic = computeSentimentRenderProfile('cosmic', 0.5, 0.55, 'Resonant & Ethereal');
    const analytical = computeSentimentRenderProfile('analytical', 0.35, 0.45, 'Lucid & Analytical');

    assert.notEqual(calm.primaryHex, alarm.primaryHex);
    assert.ok(alarm.orbitalVelocity > calm.orbitalVelocity * 2);
    assert.ok(alarm.geometryScale > calm.geometryScale);
    assert.ok(alarm.motionTurbulence > calm.motionTurbulence * 3);

    assert.equal(calm.voiceWaveStyle, 'laminar');
    assert.equal(alarm.voiceWaveStyle, 'pulse');
    assert.equal(cosmic.voiceWaveStyle, 'orbital');
    assert.equal(analytical.voiceWaveStyle, 'harmonic');
  });
});
