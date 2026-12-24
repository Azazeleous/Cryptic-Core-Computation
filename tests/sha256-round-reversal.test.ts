import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256RoundForward, sha256RoundInverse, sameSha256State, type Sha256WorkingState } from '../src/sha256RoundReversal.ts';

const state: Sha256WorkingState = {
  a: 0x6a09e667, b: 0xbb67ae85, c: 0x3c6ef372, d: 0xa54ff53a,
  e: 0x510e527f, f: 0x9b05688c, g: 0x1f83d9ab, h: 0x5be0cd19,
};

test('SHA-256 round inverse reconstructs all eight working registers', () => {
  const input = { state, word: 0x61626380, constant: 0x428a2f98 };
  const next = sha256RoundForward(input);
  const recovered = sha256RoundInverse({ ...input, state: next });
  assert.equal(sameSha256State(state, recovered), true);
});

test('round reversal works across uint32 wraparound values', () => {
  const edge: Sha256WorkingState = {
    a: 0xffffffff, b: 0, c: 0x80000000, d: 0x7fffffff,
    e: 0xfffffffe, f: 1, g: 0xaaaaaaaa, h: 0x55555555,
  };
  const input = { state: edge, word: 0xffffffff, constant: 0xfffffffe };
  assert.equal(sameSha256State(edge, sha256RoundInverse({ ...input, state: sha256RoundForward(input) })), true);
});

test('invalid round words are rejected', () => {
  assert.throws(() => sha256RoundForward({ state, word: -1, constant: 0 }), RangeError);
});
