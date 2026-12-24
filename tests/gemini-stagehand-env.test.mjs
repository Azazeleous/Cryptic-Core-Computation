import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  WORKSPACE_ROOT,
  SANDBOX_WRITE_DIR,
  resolveSafeReadPath,
  resolveSafeWritePath,
  listWorkspaceFiles,
  readWorkspaceFile,
  searchWorkspaceFiles,
  writeSandboxFile,
} from '../src/services/dynamicFileAccess.ts';
import {
  isPrivateOrReservedIp,
  validateStagehandUrl,
  extractHtmlOutline,
} from '../src/services/stagehandValidation.ts';
import { sanitizeEnvMutations } from '../src/services/geminiEnvironmentController.ts';
import { parseCommandLine } from '../src/services/commandParser.ts';
import { mapSpeechToEvent } from '../src/services/speechCommandMapper.ts';

test('dynamicFileAccess blocks path traversal and protected secrets on read', () => {
  assert.equal(resolveSafeReadPath('../../etc/passwd').ok, false);
  assert.equal(resolveSafeReadPath('.env').ok, false);
  assert.equal(resolveSafeReadPath('.env.production').ok, false);
  assert.equal(resolveSafeReadPath('firebase-applet-config.json').ok, false);
  assert.equal(resolveSafeReadPath('firestore.rules').ok, false);
  assert.equal(resolveSafeReadPath('node_modules/express/package.json').ok, false);

  const safePkg = resolveSafeReadPath('package.json');
  assert.equal(safePkg.ok, true);
  assert.equal(safePkg.relativePath, 'package.json');
});

test('dynamicFileAccess restricts writes strictly inside workspace-data sandbox', () => {
  assert.equal(resolveSafeWritePath('../server.ts').ok, false);
  assert.equal(resolveSafeWritePath('.').ok, false);

  const safeTarget = resolveSafeWritePath('test-suite/stagehand-probe.txt');
  assert.equal(safeTarget.ok, true);
  assert.ok(safeTarget.resolvedPath.startsWith(SANDBOX_WRITE_DIR + path.sep));

  const wrote = writeSandboxFile('test-suite/stagehand-probe.txt', 'hello stagehand', false);
  assert.equal(wrote.ok, true);
  assert.equal(wrote.path, 'workspace-data/test-suite/stagehand-probe.txt');

  const readBack = readWorkspaceFile('workspace-data/test-suite/stagehand-probe.txt');
  assert.equal(readBack.ok, true);
  assert.equal(readBack.content, 'hello stagehand');

  // Cleanup scratch file & dir inside workspace-data
  const createdAbs = path.join(WORKSPACE_ROOT, 'workspace-data', 'test-suite', 'stagehand-probe.txt');
  if (fs.existsSync(createdAbs)) fs.unlinkSync(createdAbs);
  const createdDir = path.join(WORKSPACE_ROOT, 'workspace-data', 'test-suite');
  if (fs.existsSync(createdDir)) fs.rmdirSync(createdDir);
});

test('dynamicFileAccess lists and searches workspace source cleanly', () => {
  const listed = listWorkspaceFiles('src/services', 30);
  assert.equal(listed.ok, true);
  assert.ok(Array.isArray(listed.entries) && listed.entries.length > 0);

  const searched = searchWorkspaceFiles('StagehandUrlCheck', 'src/services', 10);
  assert.equal(searched.ok, true);
  assert.ok(searched.matches.some((m) => m.path.includes('stagehandValidation.ts')));
});

test('stagehandValidation rejects SSRF loopback, metadata, private IPs, and non-HTTPS schemes', () => {
  for (const blocked of [
    'http://example.com',
    'https://localhost/admin',
    'https://127.0.0.1:8080',
    'https://169.254.169.254/latest/meta-data/',
    'https://metadata.google.internal/computeMetadata/v1/',
    'https://10.0.0.5/internal',
    'https://192.168.1.1/cgi-bin/luci',
    'https://user:pass@example.com/',
    'file:///etc/passwd',
  ]) {
    const res = validateStagehandUrl(blocked);
    assert.equal(res.ok, false, `Expected URL blocked: ${blocked}`);
  }

  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:192.168.1.1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

  const okUrl = validateStagehandUrl('https://example.org/docs');
  assert.equal(okUrl.ok, true);
});

test('extractHtmlOutline strips script tags and extracts title, headings, links, and buttons', () => {
  const outline = extractHtmlOutline(
    '<html><head><title>Stagehand Probe</title><script>alert(1)</script></head><body><h1>Main Node</h1><button>Launch</button><a href="https://example.com">Docs</a></body></html>'
  );
  assert.equal(outline.title, 'Stagehand Probe');
  assert.deepEqual(outline.headings, ['Main Node']);
  assert.deepEqual(outline.interactiveHints, ['Launch']);
  assert.equal(outline.links[0].text, 'Docs');
  assert.equal(outline.textPreview.includes('alert(1)'), false);
});

test('sanitizeEnvMutations clamps numeric physics parameters and validates topologies', () => {
  const cleaned = sanitizeEnvMutations({
    topology: 'galaxy',
    sentiment: 'cosmic',
    primaryColor: '#00f2ff',
    secondaryColor: 'not-a-hex',
    speed: 99,
    gravity: -5,
    turbulence: 1.5,
    terminalOpacity: 0.1,
  });
  assert.equal(cleaned.topology, 'galaxy');
  assert.equal(cleaned.sentiment, 'cosmic');
  assert.equal(cleaned.primaryColor, '#00f2ff');
  assert.equal(cleaned.secondaryColor, undefined);
  assert.equal(cleaned.speed, 4.0);
  assert.equal(cleaned.gravity, 0.1);
  assert.equal(cleaned.turbulence, 1.5);
  assert.equal(cleaned.terminalOpacity, 0.2);
});

test('commandParser and speechCommandMapper route stagehand, fs, and envctl', () => {
  const p1 = parseCommandLine('stagehand observe');
  assert.equal(p1.pipelines[0].stages[0].canonicalCommand, 'stagehand');
  assert.equal(p1.pipelines[0].stages[0].category, 'system_function');

  const p2 = parseCommandLine('fs list src');
  assert.equal(p2.pipelines[0].stages[0].canonicalCommand, 'fs');
  assert.equal(p2.pipelines[0].stages[0].category, 'file_navigation');

  assert.equal(mapSpeechToEvent('please open stagehand panel'), 'gaia:open-stagehand');
});
