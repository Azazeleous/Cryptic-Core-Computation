import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RMSNorm,
  applyRoPE,
  MultiHeadAttention,
  SwiGLUExpert,
  DynamicBrainRouter,
  LoRAAdapter,
  NeuralSelfie,
  encodeTextToTensor,
} from '../src/services/neuralSelfieCore.ts';
import { neuralityEngine, MOE_EXPERT_SPECIALIZATIONS } from '../src/services/neuralityEngine.ts';
import { vfs } from '../src/services/vfsService.ts';

test('NeuralSelfie Core Architecture (RMSNorm, RoPE, Sparse MoE, LoRA, Era Wisdom)', async (t) => {
  await t.test('RMSNorm preserves shape and normalizes vector RMS magnitude', () => {
    const norm = new RMSNorm(8);
    const input = [[[3, 4, -2, 1, 5, -1, 2, -4]]];
    const out = norm.forward(input);
    assert.equal(out.length, 1);
    assert.equal(out[0].length, 1);
    assert.equal(out[0][0].length, 8);
    const rms = Math.sqrt(out[0][0].reduce((acc, v) => acc + v * v, 0) / 8);
    assert.ok(Math.abs(rms - 1.0) < 1e-4, `Expected unit RMS after RMSNorm, got ${rms}`);
  });

  await t.test('applyRoPE rotates 2D vector pairs while preserving Euclidean norm', () => {
    const vec = [1.0, 0.0, 2.0, -1.0, 0.5, -0.5, 1.5, 0.25];
    const rot = applyRoPE(vec, 3);
    assert.equal(rot.length, vec.length);
    const normBefore = Math.hypot(...vec);
    const normAfter = Math.hypot(...rot);
    assert.ok(Math.abs(normBefore - normAfter) < 1e-6, 'RoPE must preserve Euclidean vector norm');
    assert.ok(Math.abs(rot[0] - vec[0]) > 1e-3, 'RoPE at pos=3 must rotate coordinates');
  });

  await t.test('MultiHeadAttention + SwiGLUExpert execute cleanly with finite outputs', () => {
    const attn = new MultiHeadAttention(16, 4);
    const expert = new SwiGLUExpert(16, 32);
    const x = encodeTextToTensor('quantum harmonic neural resonance field matrix', 16, 6);
    const attnOut = attn.forward(x, true);
    assert.equal(attnOut.length, 1);
    assert.equal(attnOut[0].length, 6);
    assert.equal(attnOut[0][0].length, 16);
    const expOut = expert.forward(attnOut);
    assert.equal(expOut[0].length, 6);
    assert.equal(expOut[0][0].length, 16);
    assert.ok(expOut[0][0].every((v) => Number.isFinite(v)));
  });

  await t.test('DynamicBrainRouter routes Top-K experts per token and computes positive Switch Aux Loss', () => {
    const router = new DynamicBrainRouter(16, 8, 2);
    const x = encodeTextToTensor('biophilic lush forest ecosystem waterfall sanctuary', 16, 6);
    const res = router.forward(x, true);
    assert.equal(res.output[0].length, 6);
    assert.equal(res.expertProbs.length, 8);
    assert.ok(res.activeExperts.length >= 2 && res.activeExperts.length <= 8);
    const probSum = res.expertProbs.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(probSum - 1.0) < 1e-2, `Router probabilities must sum to ~1, got ${probSum}`);
    assert.ok(Number.isFinite(res.auxLoss) && res.auxLoss >= 0, 'Aux loss must be finite and non-negative');
    const totalRouted = router.expertUsageCounts.reduce((a, b) => a + b, 0);
    assert.equal(totalRouted, 6 * 2, 'Each of 6 tokens routes to Top-2 experts');
  });

  await t.test('LoRAAdapter and NeuralSelfie support live weight adaptation & Era Wisdom deep integration', () => {
    const selfie = new NeuralSelfie(16, 4, 8, 2);
    const lora = new LoRAAdapter(16, 4, 8.0);
    const x = encodeTextToTensor('cyberpunk neon matrix neural city grid', 16, 6);

    const pass0 = selfie.forward(x, lora, false);
    assert.equal(pass0.loraDeltaNorm, 0, 'Fresh LoRA B=0 produces exact zero initial delta');

    const tokenVec = x[0][0];
    lora.updateWeights(tokenVec, tokenVec, 0.08);
    assert.equal(lora.adaptationSteps, 1);

    const pass1 = selfie.forward(x, lora, false);
    assert.equal(pass1.output[0][0].length, 16);
    assert.ok(pass1.loraDeltaNorm > 0, 'Adapted LoRA Glasses produces non-zero delta norm');
    assert.ok(pass1.auxLoss >= 0);

    selfie.deepIntegrate(pass1.pooledEmbedding);
    assert.equal(selfie.wisdomAnchors.length, 1);
    const pass2 = selfie.forward(x, lora, false);
    assert.ok(pass2.subconsciousMagnitude > 0, 'Subconscious bias magnitude becomes positive after deepIntegrate');
  });
});

test('Polymorphic Neurality Engine & VFS Integration', async (t) => {
  await t.test('neuralityEngine analyzes sentiment/context and routes across 8 MoE experts', () => {
    assert.equal(MOE_EXPERT_SPECIALIZATIONS.length, 8);
    const bio = neuralityEngine.analyze('peaceful green forest nature sanctuary');
    assert.equal(bio.sentiment, 'nature');
    assert.equal(bio.topology, 'forest');
    assert.ok(bio.neuralTelemetry.activeExperts.length >= 2);
    assert.equal(bio.neuralTelemetry.expertProbs.length, 8);
    assert.ok(bio.valence > 0, 'Nature prompt should carry positive valence');

    const alarm = neuralityEngine.analyze('critical breach emergency alert firewall danger');
    assert.equal(alarm.sentiment, 'alarm');
    assert.ok(alarm.valence < 0, 'Alarm prompt should carry negative valence');
    assert.ok(alarm.arousal > 0.5, 'Alarm prompt should carry elevated arousal');

    const loraTel = neuralityEngine.adaptLoRA('symplectic resonance manifold');
    assert.ok(loraTel.loraAdaptationSteps >= 1 && loraTel.loraDeltaNorm > 0);

    const wisdomTel = neuralityEngine.deepIntegrateWisdom('preserve sovereign coherence across eras');
    assert.ok(wisdomTel.wisdomAnchorCount >= 1 && wisdomTel.subconsciousMagnitude > 0);
  });

  await t.test('VFS supports mkdir, write, read, copyNode, moveNode, remove, snapshot, and operation log', () => {
    const testDir = '/root/__test_vfs_suite';
    try { vfs.remove('/root', '__test_vfs_suite'); } catch {}

    const createdDir = vfs.mkdir('/root', '__test_vfs_suite');
    assert.equal(createdDir, testDir);

    vfs.writeFile(testDir, 'alpha.txt', 'hello polymorphic world');
    assert.equal(vfs.readFile(testDir, 'alpha.txt'), 'hello polymorphic world');

    const copied = vfs.copyNode(testDir, 'alpha.txt', 'beta.txt');
    assert.equal(copied.dstAbs, `${testDir}/beta.txt`);
    assert.equal(vfs.readFile(testDir, 'beta.txt'), 'hello polymorphic world');

    const moved = vfs.moveNode(testDir, 'beta.txt', 'gamma.txt');
    assert.equal(moved.dstAbs, `${testDir}/gamma.txt`);
    assert.equal(vfs.readFile(testDir, 'gamma.txt'), 'hello polymorphic world');
    assert.throws(() => vfs.readFile(testDir, 'beta.txt'));

    vfs.setCurrentWorkingDirectory(testDir);
    assert.equal(vfs.getCurrentWorkingDirectory(), testDir);
    const snap = vfs.getDirectorySnapshot();
    assert.equal(snap.cwd, testDir);
    assert.ok(snap.totalDirs >= 1 && snap.totalFiles >= 2);
    assert.ok(snap.treeLines.length > 0);

    const opEvt = vfs.recordOperation('mv', moved.dstAbs, testDir, 'Moved beta.txt -> gamma.txt', ['hello polymorphic world'], 'ok');
    assert.equal(opEvt.op, 'mv');
    assert.equal(vfs.getRecentOperations()[0].id, opEvt.id);

    // Clean up test directory
    vfs.remove('/root', '__test_vfs_suite');
    vfs.setCurrentWorkingDirectory('/root');
  });
});
