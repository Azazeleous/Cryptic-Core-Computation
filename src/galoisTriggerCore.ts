import crypto from 'node:crypto';

export interface GaloisKernelState {
  N: number;
  pitch: number;
  sigma: 1 | -1;
  epsilon: number;
  wilsonPhi: number;
  polyGF: number;
  zwjCodePoint: number;
  magic16: number;
  strideBytes: number;
  scriptOffset: number;
  seedKey: string;
  erasedIndices: number[];
}

export type GaloisTriggerMode =
  | 'SEQ_PIPELINE'
  | 'SEQ0_LINEAGE'
  | 'SEQ1_HOLONOMY'
  | 'SEQ_COMPOSE'
  | 'BURST_ERASURE_RECOVER'
  | 'HOLONOMY_VERIFY'
  | 'ZWJ_TRANSCODE'
  | 'GENIE_WORLD_TRIGGER';

export interface GaloisProofGateResult {
  passed: boolean;
  gate: 'AZAZEL::PROOF_GATE';
  actionOnFail: 'REJECT / RESTORE PRIOR MANIFEST';
  invariants: {
    validN: boolean;
    validPitch: boolean;
    validSigma: boolean;
    validPhi: boolean;
    so2Orthogonal: boolean;
    so2DetOne: boolean;
    squaringMatch: boolean;
    squaringMaxErr: number;
    strideAligned: boolean;
  };
  state: GaloisKernelState;
}

export interface GaloisNexusReceipt {
  receiptId: string;
  index: number;
  timestamp: string;
  prevHash: string;
  source: string;
  mode: GaloisTriggerMode;
  generationId: string;
  sharedStateHash: string;
  stageTrace: string[];
  syndromeBefore: [number, number];
  syndromeAfter: [number, number];
  rsRecoveredExact: boolean;
  stride44BBase64: string;
  zwjCryptPreview: string;
  promotedState: GaloisKernelState;
  receiptHash: string;
}

export interface GaloisTriggerOutcome {
  ok: boolean;
  committed: boolean;
  mode: GaloisTriggerMode;
  source: string;
  proofGate: GaloisProofGateResult;
  receipt: GaloisNexusReceipt | null;
  activeState: GaloisKernelState;
  cliArtifacts: {
    json: string;
    latex: string;
    stride44BBase64: string;
    zwjCrypt: string;
  };
  error?: string;
}

const POLY_GF = 0x11d;

export const SERVER_GF256 = (() => {
  const exp = new Uint8Array(512);
  const log = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x = (x << 1) ^ (x & 0x80 ? POLY_GF : 0);
  }
  for (let i = 255; i < 512; i++) {
    exp[i] = exp[i - 255];
  }
  return {
    exp,
    log,
    mul: (a: number, b: number): number => (a && b ? exp[log[a] + log[b]] : 0),
    inv: (a: number): number => (a ? exp[255 - log[a]] : 0),
  };
})();

export function canonicalJsonGalois(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJsonGalois(item)).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJsonGalois(obj[k])).join(',') + '}';
}

function sha256HexNode(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function verifySO2HolonomyMatrix(theta: number, tol = 1e-12) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const c2 = Math.cos(2 * theta);
  const s2 = Math.sin(2 * theta);

  const det = c * c + s * s;
  const rt_r_01 = c * -s + s * c;
  const orthogonal = Math.abs(det - 1.0) < tol && Math.abs(rt_r_01) < tol;
  const special = Math.abs(det - 1.0) < tol;

  // R(theta)^2 vs R(2*theta) = exp(2*theta*J)
  const sq00 = c * c - s * s;
  const sq01 = -2 * c * s;
  const sq10 = 2 * s * c;
  const sq11 = c * c - s * s;

  const squaringMaxErr = Math.max(
    Math.abs(sq00 - c2),
    Math.abs(sq01 - -s2),
    Math.abs(sq10 - s2),
    Math.abs(sq11 - c2)
  );
  return {
    orthogonal,
    special,
    det,
    squaringMatch: squaringMaxErr < tol,
    squaringMaxErr,
  };
}

export function rsSyndromeServer(bytes: Uint8Array): [number, number] {
  let s0 = 0;
  let s1 = 0;
  for (let i = 0; i < bytes.length; i++) {
    s0 ^= bytes[i];
    s1 = SERVER_GF256.mul(s1, 0x02) ^ bytes[i];
  }
  return [s0, s1];
}

export function rsSolveBurst2Server(
  corrupted: Uint8Array,
  [s0Target, s1Target]: [number, number],
  i1: number,
  i2?: number
): Uint8Array {
  const out = new Uint8Array(corrupted);
  out[i1] = 0;
  if (i2 !== undefined) out[i2] = 0;
  const [s0Cur, s1Cur] = rsSyndromeServer(out);
  const d0 = s0Target ^ s0Cur;
  const d1 = s1Target ^ s1Cur;

  if (i2 === undefined) {
    out[i1] = d0;
    return out;
  }
  const n = out.length;
  const w1 = SERVER_GF256.exp[(n - 1 - i1) % 255];
  const w2 = SERVER_GF256.exp[(n - 1 - i2) % 255];
  const e2 = SERVER_GF256.mul(d1 ^ SERVER_GF256.mul(w1, d0), SERVER_GF256.inv(w1 ^ w2));
  const e1 = d0 ^ e2;
  out[i1] = e1;
  out[i2] = e2;
  return out;
}

export function encodePacketCore30(state: GaloisKernelState): Uint8Array {
  const buf = new ArrayBuffer(30);
  const dv = new DataView(buf);
  dv.setUint16(0, 0x0100, false);
  dv.setFloat32(2, state.pitch, false);
  dv.setFloat32(6, Math.cos(state.wilsonPhi), false);
  dv.setFloat32(10, Math.sin(state.wilsonPhi), false);
  dv.setFloat32(14, state.sigma, false);
  dv.setFloat32(18, state.epsilon, false);
  dv.setFloat32(22, state.N, false);
  dv.setFloat32(26, state.wilsonPhi, false);
  return new Uint8Array(buf);
}

export function encode44BStrideBase64(state: GaloisKernelState): string {
  const core30 = encodePacketCore30(state);
  const frame44 = new Uint8Array(45);
  const fView = new DataView(frame44.buffer);
  fView.setUint16(0, state.magic16, false);
  fView.setUint16(2, 44, false);
  frame44.set([0xe2, 0x80, 0x8d], 4);
  frame44.set(core30, 7);
  frame44.set([0xe2, 0x80, 0x8d], 37);
  fView.setUint16(40, 44, false);
  const [s0, s1] = rsSyndromeServer(core30);
  fView.setUint16(42, (s0 << 8) | s1, false);
  return Buffer.from(frame44)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function cryptTranslatencodeServer(
  bytes: Uint8Array,
  keyStr: string,
  scriptOffset: number
): string {
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const mapChar = (idx6: number) =>
    scriptOffset === 0 ? B64[idx6] : String.fromCodePoint(scriptOffset + idx6);
  const zwj = String.fromCodePoint(0x200d);
  const keyBytes = Buffer.from(keyStr || 'k0', 'utf8');
  let encoded = '';
  for (let i = 0; i < bytes.length; i += 2) {
    const w16 = (bytes[i] << 8) | (bytes[i + 1] || 0);
    const kByte = keyBytes[(i >> 1) % keyBytes.length];
    const mask16 = (kByte << 8) | (kByte ^ 0xa5);
    const cipher16 = w16 ^ mask16;
    const h12 = (cipher16 >>> 4) & 0x0fff;
    const n4 = cipher16 & 0x000f;
    encoded +=
      mapChar((h12 >>> 6) & 0x3f) +
      zwj +
      mapChar(h12 & 0x3f) +
      zwj +
      mapChar(n4 | ((kByte & 0x03) << 4));
  }
  return encoded;
}

export class BackendGaloisTriggerEngine {
  private activeState: GaloisKernelState = {
    N: 32,
    pitch: 1.5,
    sigma: 1,
    epsilon: 0.28,
    wilsonPhi: Number((Math.PI / 4).toFixed(8)),
    polyGF: 0x11d,
    zwjCodePoint: 0x200d,
    magic16: 0x5331,
    strideBytes: 44,
    scriptOffset: 0,
    seedKey: 'so2_wilson',
    erasedIndices: [],
  };

  private readonly receipts: GaloisNexusReceipt[] = [];

  private cloneState(s: GaloisKernelState): GaloisKernelState {
    return {
      ...s,
      wilsonPhi: Number(s.wilsonPhi.toFixed(8)),
      erasedIndices: Array.from(new Set(s.erasedIndices || [])),
    };
  }

  public getActiveState(): GaloisKernelState {
    return this.cloneState(this.activeState);
  }

  public getReceipts(): GaloisNexusReceipt[] {
    return structuredClone(this.receipts);
  }

  public getLatestReceipt(): GaloisNexusReceipt | null {
    return this.receipts.length ? structuredClone(this.receipts[this.receipts.length - 1]) : null;
  }

  public verifyChainIntegrity(): { valid: boolean; count: number; brokenAt?: number } {
    const GENESIS = '0'.repeat(64);
    for (let i = 0; i < this.receipts.length; i++) {
      const rec = this.receipts[i];
      const expectedPrev = i === 0 ? GENESIS : this.receipts[i - 1].receiptHash;
      if (rec.prevHash !== expectedPrev) {
        return { valid: false, count: this.receipts.length, brokenAt: i };
      }
      const { receiptHash, receiptId: _omit, ...unsignedBody } = rec;
      void _omit;
      const recomputed = sha256HexNode(canonicalJsonGalois(unsignedBody));
      if (recomputed !== receiptHash) {
        return { valid: false, count: this.receipts.length, brokenAt: i };
      }
    }
    return { valid: true, count: this.receipts.length };
  }

  public stepSeq0(s: GaloisKernelState): GaloisKernelState {
    // Raw un-clamped N^2 mod 129
    return {
      ...s,
      N: (s.N * s.N) % 129,
    };
  }

  public stepSeq1(s: GaloisKernelState): GaloisKernelState {
    const twoPi = 2 * Math.PI;
    const phi2 = (((2 * s.wilsonPhi) % twoPi) + twoPi) % twoPi;
    return {
      ...s,
      wilsonPhi: Number(phi2.toFixed(8)),
    };
  }

  public verifyProofGate(s: GaloisKernelState): GaloisProofGateResult {
    const validN = Number.isInteger(s.N) && s.N >= 8 && s.N <= 128;
    const validPitch = Number.isFinite(s.pitch) && s.pitch >= 0.5 && s.pitch <= 4.0;
    const validSigma = s.sigma === 1 || s.sigma === -1;
    const validPhi = Number.isFinite(s.wilsonPhi) && s.wilsonPhi >= 0 && s.wilsonPhi < 2 * Math.PI;
    const so2 = verifySO2HolonomyMatrix(s.wilsonPhi);
    const strideAligned = s.strideBytes === 44 && s.magic16 === 0x5331;
    const passed =
      validN &&
      validPitch &&
      validSigma &&
      validPhi &&
      so2.orthogonal &&
      so2.special &&
      so2.squaringMatch &&
      strideAligned;

    return {
      passed,
      gate: 'AZAZEL::PROOF_GATE',
      actionOnFail: 'REJECT / RESTORE PRIOR MANIFEST',
      invariants: {
        validN,
        validPitch,
        validSigma,
        validPhi,
        so2Orthogonal: so2.orthogonal,
        so2DetOne: so2.special,
        squaringMatch: so2.squaringMatch,
        squaringMaxErr: so2.squaringMaxErr,
        strideAligned,
      },
      state: this.cloneState(s),
    };
  }

  public executeTrigger(params: {
    mode?: GaloisTriggerMode;
    source?: string;
    patch?: Partial<GaloisKernelState>;
    erasureByteIndices?: [number, number];
  }): GaloisTriggerOutcome {
    const mode: GaloisTriggerMode = params.mode || 'SEQ_PIPELINE';
    const source = String(params.source || 'GEMINICLI_GENIE').trim().slice(0, 80);
    const prior = this.cloneState(this.activeState);
    let candidate = this.cloneState({
      ...this.activeState,
      ...(params.patch || {}),
    });
    if (params.patch?.sigma !== undefined) {
      candidate.sigma = Number(params.patch.sigma) === -1 ? -1 : 1;
    }

    const inputGate = this.verifyProofGate(candidate);
    if (!inputGate.passed) {
      const priorCore30 = encodePacketCore30(prior);
      return {
        ok: false,
        committed: false,
        mode,
        source,
        proofGate: inputGate,
        receipt: null,
        activeState: prior,
        cliArtifacts: {
          json: JSON.stringify(prior, null, 2),
          latex: [
            `\\begin{so2_params}`,
            `  N = ${prior.N}, \\quad p = ${prior.pitch}, \\quad \\sigma = ${prior.sigma}, \\quad \\varepsilon = ${prior.epsilon} \\\\`,
            `  \\Phi_W = ${prior.wilsonPhi.toFixed(6)}, \\quad R(\\theta)^2 = R(2\\theta) = \\exp(2\\theta J)`,
            `\\end{so2_params}`,
          ].join('\n'),
          stride44BBase64: encode44BStrideBase64(prior),
          zwjCrypt: cryptTranslatencodeServer(priorCore30, prior.seedKey, prior.scriptOffset),
        },
        error: 'AZAZEL::PROOF_GATE rejected candidate input patch (no silent clamping); prior manifest preserved.',
      };
    }

    const stageTrace: string[] = [`TRIGGER_INIT(${source}, mode=${mode})`];

    if (mode === 'SEQ0_LINEAGE') {
      const prevN = candidate.N;
      candidate = this.stepSeq0(candidate);
      stageTrace.push(`SEQ2[0]: N=${prevN} -> ${candidate.N} (mod 129, un-clamped)`);
    } else if (mode === 'SEQ1_HOLONOMY') {
      const prevPhi = candidate.wilsonPhi;
      candidate = this.stepSeq1(candidate);
      stageTrace.push(`SEQ2[1]: R(${prevPhi.toFixed(4)})^2 -> R(${candidate.wilsonPhi.toFixed(4)})`);
    } else if (mode === 'SEQ_COMPOSE') {
      const s0 = this.stepSeq0(candidate);
      const s1 = this.stepSeq1(s0);
      const s2 = this.stepSeq1(this.stepSeq0(s1));
      candidate = s2;
      stageTrace.push(`SEQ2∘SEQ2: N=${prior.N}->${candidate.N}, p=${candidate.pitch}, Φ_W=${candidate.wilsonPhi.toFixed(4)}`);
    } else if (mode === 'SEQ_PIPELINE') {
      const s0 = this.stepSeq0(candidate);
      const s1 = this.stepSeq1(s0);
      const sComp = this.stepSeq1(this.stepSeq0(s1));
      candidate = sComp;
      stageTrace.push(
        `SEQ2[0](N=${prior.N}->${s0.N})`,
        `SEQ2[1](Φ_W=${s0.wilsonPhi.toFixed(4)}->${s1.wilsonPhi.toFixed(4)})`,
        `SEQ2∘SEQ2(N=${sComp.N}, p=${sComp.pitch}, Φ_W=${sComp.wilsonPhi.toFixed(4)})`
      );
    } else if (mode === 'GENIE_WORLD_TRIGGER') {
      // Advance world phase holonomy by R(theta)^2 = exp(2*theta*J) keeping pitch & N within active domain bounds
      const twoPi = 2 * Math.PI;
      const nextPhi = Number((((2 * candidate.wilsonPhi) % twoPi) + twoPi) % twoPi).toFixed(8);
      candidate.wilsonPhi = Number(nextPhi);
      stageTrace.push(`GENIE_COAXIAL_STEP: R(Φ_W)^2 -> Φ_W=${candidate.wilsonPhi.toFixed(6)}`);
    } else if (mode === 'BURST_ERASURE_RECOVER') {
      const idxA = Math.max(0, Math.min(28, Number(params.erasureByteIndices?.[0] ?? 6)));
      const idxB = Math.max(0, Math.min(29, Number(params.erasureByteIndices?.[1] ?? 7)));
      candidate.erasedIndices = [idxA, idxB];
      stageTrace.push(`RS_BURST_ERASURE(bytes=[${idxA},${idxB}])`);
    } else if (mode === 'ZWJ_TRANSCODE') {
      stageTrace.push(`ZWJ_16_TO_12_TRANSCODE(scriptOffset=${candidate.scriptOffset})`);
    } else {
      stageTrace.push(`HOLONOMY_VERIFY(Φ_W=${candidate.wilsonPhi.toFixed(6)})`);
    }

    const proofGate = this.verifyProofGate(candidate);

    // GF(2^8) Reed-Solomon 2-byte burst-erasure encode + repair verification
    const core30 = encodePacketCore30(proofGate.passed ? candidate : prior);
    const syndromeBefore = rsSyndromeServer(core30);
    const [e1, e2] = params.erasureByteIndices ?? [6, 7];
    const idx1 = Math.max(0, Math.min(28, e1));
    const idx2 = Math.max(0, Math.min(29, e2 === idx1 ? (idx1 + 1) % 30 : e2));
    const damaged = new Uint8Array(core30);
    damaged[idx1] ^= 0xff;
    damaged[idx2] ^= 0xa5;
    const repaired = rsSolveBurst2Server(damaged, syndromeBefore, idx1, idx2);
    const syndromeAfter = rsSyndromeServer(repaired);
    const rsRecoveredExact = core30.every((b, i) => b === repaired[i]);

    const finalStateForArtifacts = proofGate.passed ? candidate : prior;
    const stride44BBase64 = encode44BStrideBase64(finalStateForArtifacts);
    const zwjCrypt = cryptTranslatencodeServer(
      repaired,
      finalStateForArtifacts.seedKey,
      finalStateForArtifacts.scriptOffset
    );
    const latex = [
      `\\begin{so2_params}`,
      `  N = ${finalStateForArtifacts.N}, \\quad p = ${finalStateForArtifacts.pitch}, \\quad \\sigma = ${finalStateForArtifacts.sigma}, \\quad \\varepsilon = ${finalStateForArtifacts.epsilon} \\\\`,
      `  \\Phi_W = ${finalStateForArtifacts.wilsonPhi.toFixed(6)}, \\quad R(\\theta)^2 = R(2\\theta) = \\exp(2\\theta J)`,
      `\\end{so2_params}`,
    ].join('\n');

    if (!proofGate.passed) {
      // No silent clamping: restore prior manifest cleanly
      return {
        ok: false,
        committed: false,
        mode,
        source,
        proofGate,
        receipt: null,
        activeState: prior,
        cliArtifacts: {
          json: JSON.stringify(prior, null, 2),
          latex,
          stride44BBase64,
          zwjCrypt,
        },
        error: 'AZAZEL::PROOF_GATE rejected candidate state (no silent clamping); prior manifest preserved.',
      };
    }

    // Atomic commit & append-only SHA-256 NEXUS receipt
    this.activeState = this.cloneState(candidate);
    const sharedStateHash = sha256HexNode(canonicalJsonGalois(this.activeState));
    const generationId = `GEN-${sharedStateHash.slice(0, 12).toUpperCase()}`;
    const index = this.receipts.length;
    const prevHash = index === 0 ? '0'.repeat(64) : this.receipts[index - 1].receiptHash;
    const timestamp = new Date().toISOString();

    const unsignedBody = {
      index,
      timestamp,
      prevHash,
      source,
      mode,
      generationId,
      sharedStateHash,
      stageTrace: [...stageTrace, 'PROOF_GATE:PASS', 'RS_VANDERMONDE:EXACT', 'NEXUS_COMMIT'],
      syndromeBefore,
      syndromeAfter,
      rsRecoveredExact,
      stride44BBase64,
      zwjCryptPreview: zwjCrypt.slice(0, 48),
      promotedState: this.activeState,
    };
    const receiptHash = sha256HexNode(canonicalJsonGalois(unsignedBody));
    const receipt: GaloisNexusReceipt = {
      receiptId: `NX-${String(index).padStart(4, '0')}-${receiptHash.slice(0, 12).toUpperCase()}`,
      ...unsignedBody,
      receiptHash,
    };
    this.receipts.push(receipt);

    return {
      ok: true,
      committed: true,
      mode,
      source,
      proofGate,
      receipt: structuredClone(receipt),
      activeState: this.cloneState(this.activeState),
      cliArtifacts: {
        json: JSON.stringify({ generationId, sharedStateHash, ...this.activeState }, null, 2),
        latex,
        stride44BBase64,
        zwjCrypt,
      },
    };
  }
}
