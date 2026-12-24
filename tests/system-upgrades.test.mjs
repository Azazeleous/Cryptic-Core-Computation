import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { zipSync, strToU8, unzipSync, strFromU8 } from 'fflate';

import {
  loadZipIntoVfs,
  exportVfsPathAsZip,
  sanitizeZipEntryPath,
  listMountedZips,
} from '../src/services/zipArchiveService.ts';
import { vfs } from '../src/services/vfsService.ts';
import { vfsPackageManager } from '../src/services/vfsPackageManager.ts';
import { parseAdbTcpEndpoint } from '../src/services/adbTcpValidation.ts';
import { parseCommandLine } from '../src/services/commandParser.ts';
import { FALLBACK_SHOW_METADATA, getTvGuidePosterForTitle } from '../src/services/tvGuideService.ts';
import {
  YOUTUBE_PRESET_TRACKS,
  CURATED_DYNAMIC_PLAYLISTS,
} from '../src/services/youtubeService.ts';

// Helper matching ADB 24-byte packet binary framing specification
function buildAdbPacket(command, arg0, arg1, payloadBytes) {
  const payload = payloadBytes instanceof Uint8Array ? payloadBytes : new Uint8Array(0);
  let checksum = 0;
  for (let i = 0; i < payload.length; i++) checksum = (checksum + payload[i]) >>> 0;
  const magic = (command ^ 0xffffffff) >>> 0;
  const out = new Uint8Array(24 + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, command >>> 0, true);
  view.setUint32(4, arg0 >>> 0, true);
  view.setUint32(8, arg1 >>> 0, true);
  view.setUint32(12, payload.length >>> 0, true);
  view.setUint32(16, checksum, true);
  view.setUint32(20, magic, true);
  out.set(payload, 24);
  return out;
}

test('System Upgrades Verification Suite', async (t) => {
  await t.test('ZIP Archive Service extracts, registers package.json, blocks Zip Slip, and round-trips VFS export', () => {
    assert.throws(() => sanitizeZipEntryPath('../../etc/passwd'), /Zip Slip/);
    assert.throws(() => sanitizeZipEntryPath('bad\0entry.txt'), /null byte/);
    assert.throws(() => sanitizeZipEntryPath('C:\\Windows\\system32.dll'), /drive prefix/);
    assert.equal(sanitizeZipEntryPath('nested//demo/app.ts'), 'nested/demo/app.ts');

    const pkgJson = JSON.stringify({
      name: 'hyper-zip-plugin',
      version: '1.2.3',
      description: 'Test ZIP bundle',
    });

    const zipped = zipSync({
      'package.json': strToU8(pkgJson),
      'src/hello.txt': strToU8('Hello Polyglot VFS Archive'),
    });

    const mounted = loadZipIntoVfs(zipped, 'sample_bundle.zip');
    assert.equal(mounted.mountPoint, '/mnt/zip/sample_bundle');
    assert.equal(mounted.fileCount, 2);
    assert.ok(mounted.packagesRegistered.includes('hyper-zip-plugin'));
    assert.ok(vfsPackageManager.getPackages().some((p) => p.name === 'hyper-zip-plugin'));

    const extractedText = vfs.readFile('/', `${mounted.mountPoint}/src/hello.txt`);
    assert.equal(extractedText, 'Hello Polyglot VFS Archive');
    assert.ok(listMountedZips().some((z) => z.mountPoint === '/mnt/zip/sample_bundle'));

    const exportedBytes = exportVfsPathAsZip('/', mounted.mountPoint);
    const reUnzipped = unzipSync(exportedBytes);
    assert.equal(strFromU8(reUnzipped['src/hello.txt']), 'Hello Polyglot VFS Archive');
  });

  await t.test('ADB Wireless TCP endpoint validator prevents SSRF and validates ports', () => {
    const valid = parseAdbTcpEndpoint('192.168.1.42:5555');
    assert.equal(valid.host, '192.168.1.42');
    assert.equal(valid.port, 5555);
    assert.equal(valid.normalized, '192.168.1.42:5555');

    const defaultPort = parseAdbTcpEndpoint('pixel-dev.local');
    assert.equal(defaultPort.port, 5555);

    assert.throws(() => parseAdbTcpEndpoint('169.254.169.254:5555'), /Blocked/);
    assert.throws(() => parseAdbTcpEndpoint('metadata.google.internal:5555'), /Blocked/);
    assert.throws(() => parseAdbTcpEndpoint('0.0.0.0:5555'), /Blocked/);
    assert.throws(() => parseAdbTcpEndpoint('192.168.1.10:80'), /Invalid ADB wireless port/);
  });

  await t.test('ADB packet framer cleanly detects magic desync & handles split frames', async () => {
    const { AdbBinaryPacketFramer, serializeAdbPacketBytes } = await import('../src/services/adbService.ts');
    const payload = strToU8('host::features=shell_v2');
    const frameBytes = serializeAdbPacketBytes({
      command: 0x4e584e43, // CNXN
      arg0: 0x01000001,
      arg1: 1024 * 1024,
      payload,
    });
    assert.deepEqual(frameBytes, buildAdbPacket(0x4e584e43, 0x01000001, 1024 * 1024, payload));

    const framer = new AdbBinaryPacketFramer();
    assert.equal(framer.push(frameBytes.subarray(0, 10)).length, 0);
    const completed = framer.push(frameBytes.subarray(10));
    assert.equal(completed.length, 1);
    assert.equal(completed[0].command, 0x4e584e43);
    assert.equal(strFromU8(completed[0].payload), 'host::features=shell_v2');

    const corrupt = new Uint8Array(frameBytes);
    corrupt[20] ^= 0xff;
    assert.throws(() => new AdbBinaryPacketFramer().push(corrupt), /framing desync/i);
  });

  await t.test('Media catalogs contain zero broken IDs or Unsplash URLs and boot/media assets exist on disk', () => {
    const brokenIds = new Set([
      'jfKfPfyJRdk',
      'wOM_ep_eW68',
      'S_MOd40tx54',
      '9ZfF_0UvZ_8',
      '6rre0l65ZTY',
      '5Z13P8n3VqM',
    ]);

    for (const track of YOUTUBE_PRESET_TRACKS) {
      assert.ok(!brokenIds.has(track.id), `Broken preset track ID found: ${track.id}`);
      assert.ok(!track.thumbnail.includes('unsplash.com'), `Unsplash URL found on ${track.id}`);
    }

    for (const pl of CURATED_DYNAMIC_PLAYLISTS) {
      assert.ok(!pl.thumbnail.includes('unsplash.com'), `Unsplash URL found on playlist ${pl.id}`);
      for (const tr of pl.tracks) {
        assert.ok(!brokenIds.has(tr.id), `Broken track ID ${tr.id} inside ${pl.id}`);
      }
    }

    assert.equal(getTvGuidePosterForTitle('Westworld (HBO)'), '/assets/media-westworld.jpg');
    assert.equal(getTvGuidePosterForTitle('2001: A Space Odyssey (1968)'), '/assets/media-odyssey-2001.jpg');
    assert.ok(Object.keys(FALLBACK_SHOW_METADATA).length >= 6);

    const requiredAssets = [
      'public/assets/os-boot-splash.jpg',
      'public/assets/media-westworld.jpg',
      'public/assets/media-odyssey-2001.jpg',
      'public/assets/media-synthwave.jpg',
      'public/assets/media-space-solfeggio.jpg',
      'public/assets/media-lofi-classical.jpg',
    ];
    for (const rel of requiredAssets) {
      const abs = path.resolve(process.cwd(), rel);
      assert.ok(fs.existsSync(abs), `Required asset missing: ${rel}`);
      assert.ok(fs.statSync(abs).size > 1000, `Required asset empty: ${rel}`);
    }
  });

  await t.test('CommandParser routes boot and zip/unzip/mountzip accurately', () => {
    const bootParsed = parseCommandLine('boot replay');
    assert.equal(bootParsed.pipelines[0].stages[0].canonicalCommand, 'boot');
    assert.equal(bootParsed.pipelines[0].stages[0].category, 'system_function');

    for (const cmd of ['zip list', 'unzip', 'mountzip']) {
      const p = parseCommandLine(cmd);
      assert.equal(p.pipelines[0].stages[0].category, 'file_navigation');
    }
  });

  await t.test('server.ts registers all required endpoints before Vite fallback middleware', () => {
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    const vitePos = serverSrc.indexOf('app.use(vite.middlewares)');
    assert.ok(vitePos > 0, 'Vite middleware registration expected in server.ts');

    const requiredEndpoints = [
      "app.get('/api/key-status'",
      "app.post('/api/keys/add'",
      "app.post('/api/codex'",
      "app.get('/api/boot/status'",
      "app.post('/api/media/verify-thumbnails'",
      "app.post('/api/youtube/resolve'",
      "app.get('/api/abda/status'",
      "app.post('/api/gemini/transcribe'",
      "app.get('/api/finance/crypto/prices'",
    ];

    for (const ep of requiredEndpoints) {
      const idx = serverSrc.indexOf(ep);
      assert.ok(idx > 0 && idx < vitePos, `Endpoint ${ep} must be mounted BEFORE app.use(vite.middlewares)`);
    }

    assert.ok(serverSrc.includes("pathname === '/ws/adb-tcp'"), 'WebSocket upgrade handler for /ws/adb-tcp required');
  });
});
