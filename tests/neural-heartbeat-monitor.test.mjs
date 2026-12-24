import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeAudioFlux,
  computeTargetHeartbeatBpm,
  sampleNeuralQrsWaveform,
  normalizeHeartbeatThresholds,
  evaluateHeartbeatThresholds,
} from '../src/services/neuralHeartbeatService.ts';
import { NextBenchUpPulse } from '../src/services/raveneytePulseEngine.ts';
import { parseCommandLine } from '../src/services/commandParser.ts';

test('Neural Heartbeat Service & RavenEye Pulse Synchronization', async (t) => {
  await t.test('computeAudioFlux derives normalized RMS, spectral centroid, and peak energy', () => {
    const silent = computeAudioFlux(null, 0);
    assert.equal(silent.rms, 0);
    assert.equal(silent.spectralCentroidNorm, 0);
    assert.equal(silent.peakEnergy, 0);

    const fft = new Uint8Array(64);
    fft[16] = 220;
    fft[24] = 180;
    fft[32] = 160;
    const active = computeAudioFlux(fft, 0.2);
    assert.ok(active.rms >= 0.2 && active.rms <= 1.0);
    assert.ok(active.peakEnergy >= 220 / 255 - 1e-4);
    assert.ok(active.spectralCentroidNorm > 0.1 && active.spectralCentroidNorm < 0.7);
  });

  await t.test('computeTargetHeartbeatBpm locks BPM when neuralityAuto is false and adapts dynamically when true', () => {
    const locked = computeTargetHeartbeatBpm({
      neuralityAuto: false,
      baseBpm: 96,
      arousal: 0.95,
      valence: -0.8,
      sentiment: 'alarm',
      speed: 2.0,
      audioRms: 0.9,
      audioReactiveLevel: 2.0,
      isSpeaking: true,
    });
    assert.equal(locked.targetBpm, 96);
    assert.equal(locked.cadenceZone, 'locked');
    assert.equal(locked.beatIntervalMs, Math.round(60000 / 96));

    const calmAuto = computeTargetHeartbeatBpm({
      neuralityAuto: true,
      baseBpm: 96,
      arousal: 0.2,
      valence: 0.85,
      sentiment: 'tranquil',
      speed: 0.75,
      audioRms: 0.05,
      audioReactiveLevel: 1.0,
      isSpeaking: false,
    });

    const surgeAuto = computeTargetHeartbeatBpm({
      neuralityAuto: true,
      baseBpm: 96,
      arousal: 0.92,
      valence: -0.7,
      sentiment: 'alarm',
      speed: 1.8,
      audioRms: 0.75,
      audioReactiveLevel: 1.5,
      isSpeaking: true,
    });

    assert.ok(calmAuto.targetBpm < 85, `Expected calm adaptive BPM < 85, got ${calmAuto.targetBpm}`);
    assert.ok(surgeAuto.targetBpm > 125, `Expected surge adaptive BPM > 125, got ${surgeAuto.targetBpm}`);
    assert.ok(surgeAuto.targetBpm > calmAuto.targetBpm);
    assert.equal(surgeAuto.cadenceZone, 'surge');
  });

  await t.test('sampleNeuralQrsWaveform generates finite QRS deflection amplified by audio flux', () => {
    const baseline = sampleNeuralQrsWaveform(0.02, 0.4, 0.0);
    const rPeakQuiet = sampleNeuralQrsWaveform(0.275, 0.5, 0.0);
    const rPeakLoud = sampleNeuralQrsWaveform(0.275, 0.5, 0.8);

    assert.ok(Number.isFinite(baseline) && Math.abs(baseline) < 0.05);
    assert.ok(rPeakQuiet > 0.7);
    assert.ok(rPeakLoud > rPeakQuiet, 'Audio flux must amplify QRS R-peak amplitude');
  });

  await t.test('NextBenchUpPulse supports clamped runtime setBpm without invalid intervals', () => {
    const engine = new NextBenchUpPulse(96, 4);
    assert.equal(engine.getBpm(), 96);

    engine.setBpm(128);
    assert.equal(engine.getBpm(), 128);

    engine.setBpm(10);
    assert.equal(engine.getBpm(), 40);

    engine.setBpm(400);
    assert.equal(engine.getBpm(), 190);
  });

  await t.test('commandParser routes heartbeat command under system_function', () => {
    const parsed = parseCommandLine('heartbeat auto off');
    assert.equal(parsed.pipelines[0].stages[0].canonicalCommand, 'heartbeat');
    assert.equal(parsed.pipelines[0].stages[0].category, 'system_function');
    assert.deepEqual(parsed.pipelines[0].stages[0].args, ['auto', 'off']);

    const thresholdCmd = parseCommandLine('heartbeat threshold 60 110');
    assert.equal(thresholdCmd.pipelines[0].stages[0].canonicalCommand, 'heartbeat');
    assert.deepEqual(thresholdCmd.pipelines[0].stages[0].args, ['threshold', '60', '110']);
  });

  await t.test('normalizeHeartbeatThresholds enforces valid min/max spread and bounds', () => {
    const inverted = normalizeHeartbeatThresholds({ lowBpm: 140, highBpm: 110 });
    assert.equal(inverted.lowBpm, 140);
    assert.equal(inverted.highBpm, 145);

    const outOfRange = normalizeHeartbeatThresholds({ lowBpm: 5, highBpm: 300 });
    assert.equal(outOfRange.lowBpm, 30);
    assert.equal(outOfRange.highBpm, 200);
  });

  await t.test('evaluateHeartbeatThresholds triggers explicit warning_low, warning_high, and muted normal states', () => {
    const cfg = normalizeHeartbeatThresholds({
      lowBpm: 60,
      highBpm: 115,
      alertsEnabled: true,
      soundEnabled: true,
    });

    const okEval = evaluateHeartbeatThresholds(88, cfg);
    assert.equal(okEval.status, 'normal');
    assert.equal(okEval.isWarning, false);

    const lowEval = evaluateHeartbeatThresholds(48, cfg);
    assert.equal(lowEval.status, 'warning_low');
    assert.equal(lowEval.isWarning, true);
    assert.equal(lowEval.deltaBpm, 12);
    assert.match(lowEval.label, /LOW BPM WARNING/);

    const highEval = evaluateHeartbeatThresholds(132, cfg);
    assert.equal(highEval.status, 'warning_high');
    assert.equal(highEval.isWarning, true);
    assert.equal(highEval.deltaBpm, 17);
    assert.match(highEval.label, /HIGH BPM WARNING/);

    const mutedEval = evaluateHeartbeatThresholds(150, { ...cfg, alertsEnabled: false });
    assert.equal(mutedEval.status, 'normal');
    assert.equal(mutedEval.isWarning, false);
  });
});
