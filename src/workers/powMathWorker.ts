/**
 * Dedicated Off-Main-Thread PoW & 4D Math Web Worker
 *
 * Offloads FIPS 180-4 SHA-256d double-hash nonce sweeps and 4D matrix rotation
 * computations off the UI/WebGL requestAnimationFrame thread so Android WebView
 * and desktop HUDs sustain smooth frame rates without blocking input.
 */

const SHA_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const W_WORDS = new Uint32Array(64);
const encoder = new TextEncoder();

function sha256Raw(bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const bitLen = len * 8;
  const totalLen = (((len + 8) >> 6) + 1) << 6;
  const buf = new Uint8Array(totalLen);
  buf.set(bytes);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  for (let off = 0; off < totalLen; off += 64) {
    for (let i = 0; i < 16; i++) W_WORDS[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((W_WORDS[i - 15] >>> 7) | (W_WORDS[i - 15] << 25)) ^
        ((W_WORDS[i - 15] >>> 18) | (W_WORDS[i - 15] << 14)) ^
        (W_WORDS[i - 15] >>> 3);
      const s1 =
        ((W_WORDS[i - 2] >>> 17) | (W_WORDS[i - 2] << 15)) ^
        ((W_WORDS[i - 2] >>> 19) | (W_WORDS[i - 2] << 13)) ^
        (W_WORDS[i - 2] >>> 10);
      W_WORDS[i] = (W_WORDS[i - 16] + s0 + W_WORDS[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA_K[i] + W_WORDS[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, h0, false);
  ov.setUint32(4, h1, false);
  ov.setUint32(8, h2, false);
  ov.setUint32(12, h3, false);
  ov.setUint32(16, h4, false);
  ov.setUint32(20, h5, false);
  ov.setUint32(24, h6, false);
  ov.setUint32(28, h7, false);
  return out;
}

function sha256dHex(bytes: Uint8Array): { hex: string; firstBytes: Uint8Array } {
  const digest = sha256Raw(sha256Raw(bytes));
  let hex = '';
  for (let i = 0; i < 32; i++) hex += digest[i].toString(16).padStart(2, '0');
  return { hex, firstBytes: digest };
}

function leadingZeroBits(bytes: Uint8Array): number {
  let bits = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0) {
      bits += 8;
    } else {
      bits += Math.clz32(b) - 24;
      break;
    }
  }
  return bits;
}

interface PowMineJobMessage {
  type: 'mine';
  jobId: number;
  headerPrefix: string;
  difficultyBits: number;
  startNonce: number;
  stride: number;
  maxIterations: number;
}

interface MathMatrixJobMessage {
  type: 'rot4d';
  jobId: number;
  angles: { xy: number; xz: number; yz: number; xw: number; yw: number; zw: number };
}

type WorkerInbound = PowMineJobMessage | MathMatrixJobMessage;

function compute4DRotationMatrix(angles: MathMatrixJobMessage['angles']): Float32Array {
  const m = new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
  const planes: Array<[number, number, number]> = [
    [0, 1, angles.xy],
    [0, 2, angles.xz],
    [1, 2, angles.yz],
    [0, 3, angles.xw],
    [1, 3, angles.yw],
    [2, 3, angles.zw],
  ];
  for (const [a, b, theta] of planes) {
    if (!theta) continue;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    for (let r = 0; r < 4; r++) {
      const va = m[r * 4 + a];
      const vb = m[r * 4 + b];
      m[r * 4 + a] = va * c - vb * s;
      m[r * 4 + b] = va * s + vb * c;
    }
  }
  return m;
}

self.onmessage = (event: MessageEvent<WorkerInbound>) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'rot4d') {
    const matrix = compute4DRotationMatrix(data.angles);
    self.postMessage({ type: 'rot4d_result', jobId: data.jobId, matrix }, [matrix.buffer] as unknown as WindowPostMessageOptions);
    return;
  }

  if (data.type === 'mine') {
    const startMs = performance.now();
    const stride = Math.max(1, Number(data.stride) || 1);
    const maxIterations = Math.min(250_000, Math.max(256, Number(data.maxIterations) || 16_384));
    const difficultyBits = Math.max(4, Math.min(24, Number(data.difficultyBits) || 8));
    let nonce = Number(data.startNonce) || 0;
    let hashes = 0;

    for (let i = 0; i < maxIterations; i++) {
      const payload = encoder.encode(`${data.headerPrefix}:${nonce}`);
      const { hex, firstBytes } = sha256dHex(payload);
      hashes++;
      const zBits = leadingZeroBits(firstBytes);
      if (zBits >= difficultyBits) {
        self.postMessage({
          type: 'found',
          jobId: data.jobId,
          nonce,
          hash: hex,
          leadingZeroBits: zBits,
          hashes,
          elapsedMs: Number((performance.now() - startMs).toFixed(2)),
        });
        return;
      }
      nonce += stride;
    }

    self.postMessage({
      type: 'batch_done',
      jobId: data.jobId,
      nextNonce: nonce,
      hashes,
      elapsedMs: Number((performance.now() - startMs).toFixed(2)),
    });
  }
};
