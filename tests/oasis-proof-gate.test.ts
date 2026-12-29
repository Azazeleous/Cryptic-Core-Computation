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
