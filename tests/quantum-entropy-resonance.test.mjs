import test from 'node:test';
import assert from 'node:assert/strict';

test('Quantum Entropy & Mathematical Resonance Pipeline Suite', async (t) => {
  // Test Shannon Entropy logic
  await t.test('Computes valid Shannon Entropy in bits without NaN/Infinity', () => {
    function computeShannonEntropy(jitterMs, packetLossPct) {
      const p = new Array(8).fill(0);
      const normalizedJitter = Math.min(1.0, jitterMs / 50.0);
      const normalizedLoss = Math.min(1.0, packetLossPct / 15.0);

      let sum = 0;
      for (let i = 0; i < 8; i++) {
        const x = i / 7;
        const peak1 = Math.exp(-Math.pow(x - normalizedJitter, 2) / 0.12);
        const peak2 = Math.exp(-Math.pow(x - normalizedLoss, 2) / 0.18) * (packetLossPct > 0 ? 0.6 : 0.1);
        const val = Math.max(0.001, peak1 + peak2 + 0.05);
        p[i] = val;
        sum += val;
      }

      let entropy = 0;
      for (let i = 0; i < 8; i++) {
        const prob = p[i] / sum;
        if (prob > 0) {
          entropy -= prob * Math.log2(prob);
        }
      }

      return parseFloat(Math.min(8.0, Math.max(0.5, entropy * 1.8)).toFixed(3));
    }

    const lowEntropy = computeShannonEntropy(2.0, 0.0);
    const midEntropy = computeShannonEntropy(18.5, 2.4);
    const highEntropy = computeShannonEntropy(45.0, 12.0);

    assert.ok(lowEntropy >= 0.5 && lowEntropy <= 8.0, `Low entropy within bounds: ${lowEntropy}`);
    assert.ok(midEntropy >= 0.5 && midEntropy <= 8.0, `Mid entropy within bounds: ${midEntropy}`);
    assert.ok(highEntropy >= 0.5 && highEntropy <= 8.0, `High entropy within bounds: ${highEntropy}`);
    assert.ok(!Number.isNaN(lowEntropy) && Number.isFinite(lowEntropy));
    assert.ok(!Number.isNaN(highEntropy) && Number.isFinite(highEntropy));
  });

  await t.test('Computes von Neumann Quantum Entropy within [0, 1] range', () => {
    function computeVonNeumannEntropy(shannonBits, packetLossPct) {
      const mixedness = Math.min(1.0, (shannonBits / 5.0) * 0.7 + (packetLossPct / 15.0) * 0.3);
      const p1 = 0.5 + 0.5 * Math.sqrt(Math.max(0, 1 - mixedness * mixedness));
      const p2 = 1.0 - p1;
      let s = 0;
      if (p1 > 0.0001) s -= p1 * Math.log(p1);
      if (p2 > 0.0001) s -= p2 * Math.log(p2);
      return parseFloat(Math.min(1.0, Math.max(0.0, s / Math.LN2)).toFixed(3));
    }

    const sNominal = computeVonNeumannEntropy(1.8, 0.2);
    const sDecoherent = computeVonNeumannEntropy(6.5, 14.0);

    assert.ok(sNominal >= 0.0 && sNominal <= 1.0, `sNominal within bounds: ${sNominal}`);
    assert.ok(sDecoherent >= 0.0 && sDecoherent <= 1.0, `sDecoherent within bounds: ${sDecoherent}`);
    assert.ok(sDecoherent >= sNominal, 'High entropy yields higher von Neumann mixedness');
  });

  await t.test('Computes Distortion Amplitude coupled to Dirichlet Systemic Factor', () => {
    function computeDistortionAmplitude(jitterMs, packetLossPct, shannonEntropy, dirichletFactor = 2.0) {
      const baseAmp = 3.5;
      const jitterWeight = jitterMs * 0.28;
      const packetLossWeight = packetLossPct * 0.95;
      const entropyWeight = shannonEntropy * 1.45;
      const dirichletScale = dirichletFactor / 2.0;

      const amplitude = (baseAmp + jitterWeight + packetLossWeight + entropyWeight) * dirichletScale;
      return parseFloat(Math.min(38.0, Math.max(1.5, amplitude)).toFixed(2));
    }

    const ampLow = computeDistortionAmplitude(5.0, 0.1, 1.5, 2.0);
    const ampHigh = computeDistortionAmplitude(35.0, 8.5, 4.8, 2.6);

    assert.ok(ampLow >= 1.5 && ampLow <= 38.0, `Low amp in bounds: ${ampLow}`);
    assert.ok(ampHigh > ampLow, `Higher jitter/loss increases distortion amplitude: ${ampHigh} > ${ampLow}`);
  });

  await t.test('Evaluates background manifold mesh vertex displacement deltaZ(x, y, t)', () => {
    function calculateMeshDeformation(x, y, t, m) {
      const kx = 0.045;
      const ky = 0.045;
      const phase = m.phaseJitterRad;
      const kappa = m.curvatureDistortion;
      const r = Math.sqrt(x * x + y * y);

      const wave1 = Math.sin(kx * x + t * 1.8 + phase) * Math.cos(ky * y - t * 1.4);
      const wave2 = 0.45 * Math.sin(kx * 1.8 * x * kappa - t * 2.2) * Math.cos(ky * 1.8 * y * kappa + t);
      const wave3 = 0.38 * Math.sin(r * 0.075 - t * 3.0 + phase) * (m.shannonEntropy / 4.0);
      const shudder = 0.18 * Math.sin((x + y) * 0.15 + t * 6.0) * (m.jitterMs / 25.0);
      const dirichletScale = Math.max(0.5, m.dirichletFactor / 2.0);

      return (wave1 + wave2 + wave3 + shudder) * m.distortionAmplitude * dirichletScale;
    }

    const metrics = {
      jitterMs: 14.2,
      packetLossPct: 1.1,
      shannonEntropy: 3.12,
      phaseJitterRad: 0.89,
      curvatureDistortion: 0.28,
      distortionAmplitude: 12.4,
      dirichletFactor: 2.15,
    };

    // Test across a grid of points
    for (let x = -100; x <= 100; x += 50) {
      for (let y = -100; y <= 100; y += 50) {
        for (let time = 0; time <= 2.0; time += 1.0) {
          const dz = calculateMeshDeformation(x, y, time, metrics);
          assert.ok(!Number.isNaN(dz), `dz is not NaN at (${x}, ${y}, ${time})`);
          assert.ok(Number.isFinite(dz), `dz is finite at (${x}, ${y}, ${time})`);
        }
      }
    }
  });

  await t.test('Pipeline synchronization: Solfeggio carrier maps to expected frequencies', () => {
    const carriers = ['432', '528', '963'];
    function carrierToColorHex(carrierHz) {
      return carrierHz === '528' ? 0xf59e0b : carrierHz === '432' ? 0x10b981 : 0x00f2ff;
    }

    assert.equal(carrierToColorHex('432'), 0x10b981);
    assert.equal(carrierToColorHex('528'), 0xf59e0b);
    assert.equal(carrierToColorHex('963'), 0x00f2ff);
  });

  await t.test('Computes rolling entropy variance and scales Entropy Distortion intensity monotonically', () => {
    function computeSampleVariance(samples) {
      if (samples.length < 2) return { variance: 0, stdDev: 0 };
      const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
      const variance = samples.reduce((acc, s) => acc + (s - mean) ** 2, 0) / samples.length;
      return {
        variance: parseFloat(variance.toFixed(4)),
        stdDev: parseFloat(Math.sqrt(variance).toFixed(4)),
      };
    }

    function computeDistortionIntensity(entropyVariance, shannonEntropy, jitterMs, packetLossPct, sensitivity = 1.0, surgeLevel = 0) {
      const varianceComponent = Math.min(1.0, Math.sqrt(Math.max(0, entropyVariance) * 3.8));
      const jitterComponent = Math.min(1.0, Math.max(0, jitterMs) / 45.0) * 0.35;
      const lossComponent = Math.min(1.0, Math.max(0, packetLossPct) / 12.0) * 0.32;
      const entropyBias = Math.max(0, (shannonEntropy - 2.2) / 5.8) * 0.22;
      const raw = (varianceComponent * 0.72 + jitterComponent + lossComponent + entropyBias + surgeLevel * 0.55) * sensitivity;
      return parseFloat(Math.max(0.04, Math.min(1.0, raw)).toFixed(4));
    }

    const calmWindow = [2.4, 2.42, 2.39, 2.41, 2.4, 2.41];
    const turbulentWindow = [1.8, 4.9, 2.1, 5.4, 1.5, 5.8];

    const calmStats = computeSampleVariance(calmWindow);
    const turbulentStats = computeSampleVariance(turbulentWindow);

    assert.ok(turbulentStats.variance > calmStats.variance * 100, 'Turbulent entropy samples yield dramatically higher variance');

    const calmIntensity = computeDistortionIntensity(calmStats.variance, 2.4, 4.0, 0.1, 1.0, 0);
    const turbulentIntensity = computeDistortionIntensity(turbulentStats.variance, 4.8, 32.0, 6.0, 1.0, 0);

    assert.ok(calmIntensity >= 0.04 && calmIntensity <= 1.0, `Calm intensity bounded: ${calmIntensity}`);
    assert.ok(turbulentIntensity >= 0.04 && turbulentIntensity <= 1.0, `Turbulent intensity bounded: ${turbulentIntensity}`);
    assert.ok(turbulentIntensity > calmIntensity, `High entropy variance intensifies distortion drive: ${turbulentIntensity} > ${calmIntensity}`);
  });

  await t.test('Entropy Distortion particle offset intensifies with variance without NaN/Infinity', () => {
    function computeParticleDistortionOffset(bx, by, bz, phaseSeed, t, intensity, phaseJitterRad) {
      const clamped = Math.max(0, Math.min(1.0, intensity));
      const energy = clamped * clamped * 0.65 + clamped * 0.35;
      const freq = 1.2 + clamped * 4.2;
      const swirlAngle = energy * 2.4 * Math.sin(t * (0.9 + clamped * 1.8) + phaseSeed + phaseJitterRad);

      const cosA = Math.cos(swirlAngle);
      const sinA = Math.sin(swirlAngle);
      const rx = bx * cosA - bz * sinA - bx;
      const rz = bx * sinA + bz * cosA - bz;

      const radialScale = energy * 26.0;
      const rippleX = Math.sin(by * 0.045 + t * freq + phaseSeed) * radialScale;
      const rippleY = Math.cos(bx * 0.045 - t * freq * 1.15 + phaseSeed * 1.3 + phaseJitterRad) * radialScale;
      const rippleZ = Math.sin((bx - by) * 0.038 + t * freq * 0.85 + phaseSeed * 0.7) * radialScale;

      return {
        dx: rx * 0.55 + rippleX,
        dy: rippleY,
        dz: rz * 0.55 + rippleZ,
      };
    }

    const low = computeParticleDistortionOffset(60, 20, -40, 1.1, 1.5, 0.1, 0.2);
    const high = computeParticleDistortionOffset(60, 20, -40, 1.1, 1.5, 0.9, 1.6);

    const lowMag = Math.hypot(low.dx, low.dy, low.dz);
    const highMag = Math.hypot(high.dx, high.dy, high.dz);

    assert.ok(Number.isFinite(lowMag) && !Number.isNaN(lowMag));
    assert.ok(Number.isFinite(highMag) && !Number.isNaN(highMag));
    assert.ok(highMag > lowMag * 4, `High entropy variance amplifies particle displacement: ${highMag.toFixed(2)} > ${lowMag.toFixed(2)}`);
  });
});
