import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyBitcoinHeader80 } from '../src/oasis/core/oasisProofGate.ts';

test('rejects headers that are not exactly 80 bytes', () => {
  const result = verifyBitcoinHeader80({ headerHex: '00' });
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'HEADER_MUST_BE_EXACTLY_80_BYTES');
});

test('rejects a reported digest that differs from independent SHA-256d', () => {
  const header = Buffer.alloc(80);
  header.writeUInt32LE(0x1d00ffff, 72);
  const result = verifyBitcoinHeader80({ headerHex: header.toString('hex'), expectedDisplayedHashHex: '00'.repeat(32) });
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'REPORTED_HASH_MISMATCH');
});

test('rejects a digest that misses the nBits consensus target', () => {
  const header = Buffer.alloc(80);
  header.writeUInt32LE(0x1d00ffff, 72);
  const result = verifyBitcoinHeader80({ headerHex: header.toString('hex') });
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'CONSENSUS_TARGET_NOT_MET');
});

test('rejects a mismatched nonce even when header bytes are otherwise well formed', () => {
  const header = Buffer.alloc(80);
  header.writeUInt32LE(0x1d00ffff, 72);
  header.writeUInt32LE(7, 76);
  const result = verifyBitcoinHeader80({ headerHex: header.toString('hex'), expectedNonce: 8 });
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'NONCE_MISMATCH');
});

test('accepts the Bitcoin genesis header against its consensus nBits target', () => {
  const headerHex =
    '01000000' +
    '00'.repeat(32) +
    '3ba3edfd7a7b12b27ac72c3e67768f617fc81bc3888a51323a9fb8aa4b1e5e4a' +
    '29ab5f49' +
    'ffff001d' +
    '1dac2b7c';
  const result = verifyBitcoinHeader80({
    headerHex,
    expectedPreviousBlockHashHex: '00'.repeat(32),
    expectedMerkleRootHex: '3ba3edfd7a7b12b27ac72c3e67768f617fc81bc3888a51323a9fb8aa4b1e5e4a',
    expectedNonce: 2083236893,
    expectedDisplayedHashHex: '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f',
  });
  assert.equal(result.valid, true);
  assert.equal(result.meetsConsensusTarget, true);
  assert.equal(result.reason, null);
});

test('rejects a header whose previous-block reference differs from the expected job', () => {
  const header = Buffer.alloc(80);
  header.writeUInt32LE(0x1d00ffff, 72);
  const result = verifyBitcoinHeader80({
    headerHex: header.toString('hex'),
    expectedPreviousBlockHashHex: '11'.repeat(32),
  });
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'PREVIOUS_BLOCK_HASH_MISMATCH');
});
