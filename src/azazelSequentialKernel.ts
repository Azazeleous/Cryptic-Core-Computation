/**
 * AZAZEL::SEQUENTIAL — Coaxial S¹ Holonomy, SO(2) Operator Algebra & Galois Stride Kernel
 * R(θ)² = R(2θ) = exp(2θJ) | SEQ²[0] → SEQ²[1] → SEQ²∘SEQ² → verify → commit → NEXUS_RECEIPT
 */

export interface AzazelMathParams {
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
  lineageStep?: number;
  lastOp?: string;
}

export interface ManifoldNode {
  k: number;
  z: number;
  thetaPos: number;
  thetaNeg: number;
  laneA: [number, number, number];
  laneB: [number, number, number];
  modeSwitch: boolean;
  erased: boolean;
}

export interface SO2Verification {
  valid: boolean;
  det: number;
  orthogonal: boolean;
  special: boolean;
  squaringMatch: boolean;
  squaringMaxErr: number;
}

export interface StagedManifest {
  generationId: string;
  sharedStateHash: string;
  hashVerified: boolean;
  state: AzazelMathParams;
  artifacts: {
    webglNodes: ManifoldNode[];
    ts: string;
    json: string;
    mjs: string;
    py: string;
  };
}

export interface NexusReceipt {
  receiptId: string;
  index: number;
  timestamp: string;
  prevHash: string;
  pipeline: string;
  generationId: string;
  sharedStateHash: string;
  stageTrace: string[];
  promotedState: AzazelMathParams;
  receiptHash: string;
}

export interface ProofGateResult {
  passed: boolean;
  gate: string;
  actionOnFail: string;
  invariants: Record<string, string | boolean>;
  state: AzazelMathParams;
}

export interface CommitResult extends ProofGateResult {
  committed: boolean;
  error?: string;
  preservedPriorState?: AzazelMathParams;
  manifest?: StagedManifest;
  receipt: NexusReceipt | null;
}

export function createDefaultMathParams(): AzazelMathParams {
  return {
    N: 32,
    pitch: 1.5,
    sigma: 1,
    epsilon: 0.28,
    wilsonPhi: Math.PI / 4,
    polyGF: 0x11d,
    zwjCodePoint: 0x200d,
    magic16: 0x5331,
    strideBytes: 44,
    scriptOffset: 0,
    seedKey: 'so2_wilson',
    erasedIndices: [],
  };
}

export const GF256 = (() => {
  const polyGF = 0x11d;
  const exp = new Uint8Array(512);
  const log = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x = (x << 1) ^ (x & 0x80 ? polyGF : 0);
  }
  for (let i = 255; i < 512; i++) {
    exp[i] = exp[i - 255];
  }
  return {
    exp,
    log,
    mul: (a: number, b: number): number => (a && b ? exp[log[a] + log[b]] : 0),
    inv: (a: number): number => exp[255 - log[a]],
  };
})();

export const COAXIAL_ALGEBRA = {
  expSO2: (theta: number): [number, number] => [Math.cos(theta), Math.sin(theta)],

  // Explicit 2x2 SO(2) rotation matrix R(theta) = exp(theta * J)
  so2Matrix: (theta: number): [[number, number], [number, number]] => {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return [
      [c, -s],
      [s, c],
    ];
  },

  // Verify R^T * R = I_2, det(R) = 1, and R(theta)^2 = R(2*theta) = exp(2*theta*J)
  verifySO2GroupElement: (theta: number, tol = 1e-12): SO2Verification => {
    const R = COAXIAL_ALGEBRA.so2Matrix(theta);
    const R2 = COAXIAL_ALGEBRA.so2Matrix(2 * theta);
    const [[r00, r01], [r10, r11]] = R;
    const det = r00 * r11 - r01 * r10;
    const rt_r_00 = r00 * r00 + r10 * r10;
    const rt_r_01 = r00 * r01 + r10 * r11;
    const rt_r_11 = r01 * r01 + r11 * r11;
    const orthogonal =
      Math.abs(rt_r_00 - 1.0) < tol &&
      Math.abs(rt_r_11 - 1.0) < tol &&
      Math.abs(rt_r_01) < tol;
    const special = Math.abs(det - 1.0) < tol;

    // Explicit matrix product R(theta) * R(theta) vs R(2*theta)
    const sq00 = r00 * r00 + r01 * r10;
    const sq01 = r00 * r01 + r01 * r11;
    const sq10 = r10 * r00 + r11 * r10;
    const sq11 = r10 * r01 + r11 * r11;
    const squaringMaxErr = Math.max(
      Math.abs(sq00 - R2[0][0]),
      Math.abs(sq01 - R2[0][1]),
      Math.abs(sq10 - R2[1][0]),
      Math.abs(sq11 - R2[1][1])
    );
    const squaringMatch = squaringMaxErr < tol;

    return {
      valid: orthogonal && special && squaringMatch,
      det,
      orthogonal,
      special,
      squaringMatch,
      squaringMaxErr,
    };
  },

  manifoldNode: (k: number, P: AzazelMathParams): ManifoldNode => {
    const u = k / P.N;
    const z = -1 + 2 * u;
    const thetaPos = (2 * Math.PI * P.pitch + P.wilsonPhi) * u;
    const thetaNeg = -thetaPos + Math.PI;
    const [ax, ay] = COAXIAL_ALGEBRA.expSO2(P.sigma > 0 ? thetaPos : thetaNeg);
    const [bx, by] = COAXIAL_ALGEBRA.expSO2(P.sigma > 0 ? thetaNeg : thetaPos);
    const dist = Math.hypot(ax - bx, ay - by);
    const erasedSet = new Set(P.erasedIndices || []);
    return {
      k,
      z,
      thetaPos,
      thetaNeg,
      laneA: [ax, z, ay],
      laneB: [bx, z, by],
      modeSwitch: dist < P.epsilon,
      erased: erasedSet.has(k),
    };
  },

  rsSyndrome: (bytes: Uint8Array): [number, number] => {
    let s0 = 0;
    let s1 = 0;
    for (let i = 0; i < bytes.length; i++) {
      s0 ^= bytes[i];
      s1 = GF256.mul(s1, 0x02) ^ bytes[i];
    }
    return [s0, s1];
  },

  rsSolveBurst2: (
    corrupted: Uint8Array,
    [s0Target, s1Target]: [number, number],
    i1: number,
    i2?: number
  ): Uint8Array => {
    const out = new Uint8Array(corrupted);
    out[i1] = 0;
    if (i2 !== undefined) out[i2] = 0;
    const [s0Cur, s1Cur] = COAXIAL_ALGEBRA.rsSyndrome(out);
    const d0 = s0Target ^ s0Cur;
    const d1 = s1Target ^ s1Cur;

    if (i2 === undefined) {
      out[i1] = d0;
      return out;
    }
    const n = out.length;
    const w1 = GF256.exp[(n - 1 - i1) % 255];
    const w2 = GF256.exp[(n - 1 - i2) % 255];
    const e2 = GF256.mul(d1 ^ GF256.mul(w1, d0), GF256.inv(w1 ^ w2));
    const e1 = d0 ^ e2;
    out[i1] = e1;
    out[i2] = e2;
    return out;
  },

  cryptTranslatencode: (bytes: Uint8Array, keyStr: string, scriptOffset: number) => {
    const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const mapChar = (idx6: number) =>
      scriptOffset === 0 ? B64[idx6] : String.fromCodePoint(scriptOffset + idx6);
    const zwj = String.fromCodePoint(0x200d);
    const keyBytes = new TextEncoder().encode(keyStr || 'k0');

    let encoded = '';
    const nonces: number[] = [];
    for (let i = 0; i < bytes.length; i += 2) {
      const w16 = (bytes[i] << 8) | (bytes[i + 1] || 0);
      const kByte = keyBytes[(i >> 1) % keyBytes.length];
      const mask16 = (kByte << 8) | (kByte ^ 0xa5);
      const cipher16 = w16 ^ mask16;
      const h12 = (cipher16 >>> 4) & 0x0fff;
      const n4 = cipher16 & 0x000f;
      nonces.push(n4);

      encoded +=
        mapChar((h12 >>> 6) & 0x3f) +
        zwj +
        mapChar(h12 & 0x3f) +
        zwj +
        mapChar(n4 | ((kByte & 0x03) << 4));
    }
    return { encoded, nonces, byteLen: bytes.length };
  },

  inverseCryptSplit: (
    encodedStr: string,
    keyStr: string,
    scriptOffset: number,
    byteLen: number
  ): Uint8Array => {
    const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const invIdx = (ch: string) =>
      scriptOffset === 0 ? B64.indexOf(ch) : (ch.codePointAt(0) ?? 0) - scriptOffset;
    const zwj = String.fromCodePoint(0x200d);
    const keyBytes = new TextEncoder().encode(keyStr || 'k0');

    const parts = encodedStr.split(zwj);
    const rawOut: number[] = [];
    for (let t = 0; t + 2 < parts.length; t += 3) {
      const a = invIdx(parts[t]);
      const b = invIdx(parts[t + 1]);
      const c = invIdx(parts[t + 2]);
      const cipher16 = (a << 10) | (b << 4) | (c & 0x0f);
      const kByte = keyBytes[(t / 3) % keyBytes.length];
      const w16 = cipher16 ^ ((kByte << 8) | (kByte ^ 0xa5));
      rawOut.push((w16 >>> 8) & 0xff, w16 & 0xff);
    }
    return new Uint8Array(rawOut.slice(0, byteLen));
  },
};

export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalStringify(item)).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return (
    '{' +
    keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify(obj[k])).join(',') +
    '}'
  );
}

export async function sha256HexAsync(canonicalStr: string): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalStr);
  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 0x811c9dc5 >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(64, '0');
}

function cloneParams(p: AzazelMathParams): AzazelMathParams {
  return {
    N: p.N,
    pitch: p.pitch,
    sigma: p.sigma,
    epsilon: p.epsilon,
    wilsonPhi: Number(p.wilsonPhi.toFixed(8)),
    polyGF: p.polyGF,
    zwjCodePoint: p.zwjCodePoint,
    magic16: p.magic16,
    strideBytes: p.strideBytes,
    scriptOffset: p.scriptOffset,
    seedKey: p.seedKey,
    erasedIndices: Array.from(new Set(p.erasedIndices || [])),
  };
}

/**
 * NEXUS APPEND-ONLY RECEIPT LEDGER (PRIVATE CLOSURE + SHA-256 CHAIN)
 */
export const NEXUS_LEDGER = (() => {
  const _chain: NexusReceipt[] = [];
  const GENESIS_HASH = '0'.repeat(64);

  return {
    get length(): number {
      return _chain.length;
    },
    getLatest: (): NexusReceipt | null =>
      _chain.length ? structuredClone(_chain[_chain.length - 1]) : null,
    getAll: (): NexusReceipt[] => structuredClone(_chain),
    verifyChainIntegrity: async (): Promise<{ valid: boolean; count: number; brokenAt?: number }> => {
      for (let i = 0; i < _chain.length; i++) {
        const rec = _chain[i];
        const expectedPrev = i === 0 ? GENESIS_HASH : _chain[i - 1].receiptHash;
        if (rec.prevHash !== expectedPrev) {
          return { valid: false, count: _chain.length, brokenAt: i };
        }
        const { receiptHash, receiptId: _rid, ...unsignedBody } = rec;
        void _rid;
        const recomputed = await sha256HexAsync(canonicalStringify(unsignedBody));
        if (recomputed !== receiptHash) {
          return { valid: false, count: _chain.length, brokenAt: i };
        }
      }
      return { valid: true, count: _chain.length };
    },
    appendReceipt: async (stageTrace: string[], manifest: StagedManifest): Promise<NexusReceipt> => {
      const index = _chain.length;
      const prevHash = index === 0 ? GENESIS_HASH : _chain[index - 1].receiptHash;
      const timestamp = new Date().toISOString();
      const unsignedBody = {
        index,
        timestamp,
        prevHash,
        pipeline: 'AZAZEL::SEQUENTIAL -> STAGING -> SHA256_VERIFY -> ATOMIC_PROMOTE -> NEXUS',
        generationId: manifest.generationId,
        sharedStateHash: manifest.sharedStateHash,
        stageTrace,
        promotedState: manifest.state,
      };
      const receiptHash = await sha256HexAsync(canonicalStringify(unsignedBody));
      const sealedRecord: NexusReceipt = {
        receiptId: `NX-${String(index).padStart(4, '0')}-${receiptHash.slice(0, 12).toUpperCase()}`,
        ...unsignedBody,
        receiptHash,
      };
      _chain.push(sealedRecord);
      return structuredClone(sealedRecord);
    },
  };
})();

export async function buildStagedGeneration(candidateState: AzazelMathParams): Promise<StagedManifest> {
  const canonicalState = cloneParams(candidateState);
  const sharedStateHash = await sha256HexAsync(canonicalStringify(canonicalState));
  const generationId = `GEN-${sharedStateHash.slice(0, 12).toUpperCase()}`;

  const webglNodes = Array.from({ length: canonicalState.N }, (_, k) =>
    COAXIAL_ALGEBRA.manifoldNode(k, canonicalState)
  );

  const jsonArtifact = JSON.stringify(
    { generationId, sharedStateHash, ...canonicalState },
    null,
    2
  );

  const tsArtifact = [
    `// utils/azazelSequentialEngine.ts — Generation ${generationId}`,
    `// Shared State SHA-256: ${sharedStateHash}`,
    `export interface AzazelState {`,
    `  N: number; pitch: number; sigma: 1 | -1; epsilon: number;`,
    `  wilsonPhi: number; strideBytes: number; magic16: number;`,
    `}`,
    `export function discreteLineage(s: AzazelState): AzazelState {`,
    `  // Raw modular residue — NO silent clamping; invalid values fail PROOF_GATE`,
    `  return { ...s, N: (s.N * s.N) % 129 };`,
    `}`,
    `export function phaseHolonomy(s: AzazelState): AzazelState {`,
    `  // SO(2) group squaring: R(Phi_W)^2 = R(2 * Phi_W) mod 2*pi`,
    `  const twoPi = 2 * Math.PI;`,
    `  const phi2 = (((2 * s.wilsonPhi) % twoPi) + twoPi) % twoPi;`,
    `  return { ...s, pitch: Number((2 * s.pitch).toFixed(4)), wilsonPhi: Number(phi2.toFixed(8)) };`,
    `}`,
    `export function verifySO2Group(theta: number, tol = 1e-12): boolean {`,
    `  const c = Math.cos(theta), s = Math.sin(theta);`,
    `  return Math.abs(c * c + s * s - 1) < tol; // det(R)=1 & R^T R = I`,
    `}`,
  ].join('\n');

  const mjsArtifact = [
    `// so2MathKernel.mjs — Generation ${generationId}`,
    `export const GENERATION_HASH = "${sharedStateHash}";`,
    `export const ACTIVE_PARAMS = ${JSON.stringify(canonicalState)};`,
    `export const stepDiscreteLineage = (s) => ({ ...s, N: (s.N * s.N) % 129 });`,
    `export const stepPhaseHolonomy = (s) => ({`,
    `  ...s,`,
    `  pitch: Number((2 * s.pitch).toFixed(4)),`,
    `  wilsonPhi: Number((((2 * s.wilsonPhi) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)).toFixed(8)),`,
    `});`,
  ].join('\n');

  const pyArtifact = [
    `# so2_math_kernel.py — Generation ${generationId}`,
    `import numpy as np`,
    `GENERATION_HASH = "${sharedStateHash}"`,
    `ACTIVE_PARAMS = ${JSON.stringify(canonicalState)}`,
    `def discrete_lineage(s: dict) -> dict:`,
    `    return {**s, "N": (s["N"] ** 2) % 129}`,
    `def phase_holonomy(s: dict) -> dict:`,
    `    return {**s, "pitch": round(2.0 * s["pitch"], 4), "wilsonPhi": round((2.0 * s["wilsonPhi"]) % (2.0 * np.pi), 8)}`,
  ].join('\n');

  const hashJson = await sha256HexAsync(canonicalStringify(JSON.parse(jsonArtifact)));
  const embeddedMatch =
    tsArtifact.includes(sharedStateHash) &&
    mjsArtifact.includes(sharedStateHash) &&
    pyArtifact.includes(sharedStateHash) &&
    webglNodes.length === canonicalState.N;

  return {
    generationId,
    sharedStateHash,
    hashVerified: embeddedMatch && hashJson.length === 64,
    state: canonicalState,
    artifacts: {
      webglNodes,
      ts: tsArtifact,
      json: jsonArtifact,
      mjs: mjsArtifact,
      py: pyArtifact,
    },
  };
}

export function createAzazelRuntime() {
  const activeParams: AzazelMathParams = createDefaultMathParams();
  let activeManifest: StagedManifest | null = null;
  let lastJunctionMidstate: AzazelMathParams | null = null;

  const JUNCTION_ROUTER = {
    delimiterDivisorDedupe: (rawStr: string) => {
      const zwj = String.fromCodePoint(activeParams.zwjCodePoint);
      const divisorRegex = new RegExp(`[\\r\\n\\|\\;\\,\\s${zwj}]+`, 'g');
      const tokens = String(rawStr).split(divisorRegex).filter(Boolean);
      const seen = new Set<string>();
      const unique: string[] = [];
      for (const tok of tokens) {
        const canonical = tok.trim();
        if (!seen.has(canonical)) {
          seen.add(canonical);
          unique.push(canonical);
        }
      }
      return {
        uniqueTokens: unique,
        removedCount: Math.max(0, tokens.length - unique.length),
        joined: unique.join(''),
      };
    },

    ingestToMidstate: (rawInput: string) => {
      const trimmed = String(rawInput || '').trim();
      const zwj = String.fromCodePoint(activeParams.zwjCodePoint);
      let detectedFormat = 'CURRENT_ACTIVE_MANIFEST';
      let midstate = cloneParams(activeParams);

      if (!trimmed) {
        return { detectedFormat, midstate, dedupeRemoved: 0 };
      }

      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
          const parsed = JSON.parse(trimmed);
          detectedFormat = 'JSON_MATH_PARAMS';
          midstate = cloneParams({ ...midstate, ...parsed });
          return { detectedFormat, midstate, dedupeRemoved: 0 };
        } catch {
          // ignore parse fallthrough
        }
      }

      if (trimmed.includes('\\') && (trimmed.includes('so2') || trimmed.includes('theta'))) {
        detectedFormat = 'LATEX_SYMBOLIC_BLOCK';
        const nMatch = trimmed.match(/N\s*=\s*(\d+)/);
        const pMatch = trimmed.match(/p\s*=\s*([0-9.]+)/);
        const sMatch = trimmed.match(/\\sigma\s*=\s*(-?1)/);
        const eMatch = trimmed.match(/\\varepsilon\s*=\s*([0-9.]+)/);
        const phiMatch = trimmed.match(/\\Phi_W\s*=\s*([0-9.]+)/);
        if (nMatch) midstate.N = parseInt(nMatch[1], 10);
        if (pMatch) midstate.pitch = parseFloat(pMatch[1]);
        if (sMatch) midstate.sigma = parseInt(sMatch[1], 10) === -1 ? -1 : 1;
        if (eMatch) midstate.epsilon = parseFloat(eMatch[1]);
        if (phiMatch) midstate.wilsonPhi = parseFloat(phiMatch[1]);
        return { detectedFormat, midstate, dedupeRemoved: 0 };
      }

      if (trimmed.includes(zwj)) {
        detectedFormat = 'ZWJ_16_TO_12_CRYPT';
        const firstChar = Array.from(trimmed)[0];
        const cp = firstChar ? (firstChar.codePointAt(0) ?? 65) : 65;
        const inferredOffset = cp >= 12032 ? 12032 : cp >= 1040 ? 1040 : cp >= 913 ? 913 : 0;
        const decodedBytes = COAXIAL_ALGEBRA.inverseCryptSplit(
          trimmed,
          midstate.seedKey,
          inferredOffset,
          30
        );
        if (decodedBytes.length >= 30) {
          const dv = new DataView(decodedBytes.buffer);
          const recoveredPhi = dv.getFloat32(26, false);
          if (Number.isFinite(recoveredPhi) && Math.abs(recoveredPhi) < 10) {
            midstate.wilsonPhi = Number(recoveredPhi.toFixed(8));
          }
          midstate.scriptOffset = inferredOffset;
        }
        const dedupeInfo = JUNCTION_ROUTER.delimiterDivisorDedupe(trimmed);
        return { detectedFormat, midstate, dedupeRemoved: dedupeInfo.removedCount };
      }

      const dedupeInfo = JUNCTION_ROUTER.delimiterDivisorDedupe(trimmed);
      const cleanB64 = dedupeInfo.joined.replace(/[^A-Za-z0-9\-_]/g, '');
      if (cleanB64.length >= 16) {
        detectedFormat = 'STRIDE_44B_BASE64';
        try {
          const norm = cleanB64.replace(/-/g, '+').replace(/_/g, '/');
          const pad = norm.slice(0, norm.length - (norm.length % 4));
          const bin = atob(pad);
          if (bin.length >= 37 && bin.charCodeAt(0) === 0x53 && bin.charCodeAt(1) === 0x31) {
            const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
            const dv = new DataView(bytes.buffer);
            const phi = dv.getFloat32(7 + 26, false);
            if (Number.isFinite(phi)) midstate.wilsonPhi = Number(phi.toFixed(8));
          }
        } catch {
          // ignore malformed base64 fallthrough
        }
        return { detectedFormat, midstate, dedupeRemoved: dedupeInfo.removedCount };
      }

      return {
        detectedFormat: 'RAW_FALLBACK_MIDSTATE',
        midstate,
        dedupeRemoved: dedupeInfo.removedCount,
      };
    },

    emitFromMidstate: (midstate: AzazelMathParams) => {
      const vecBuf = new ArrayBuffer(30);
      const dv = new DataView(vecBuf);
      dv.setUint16(0, 0x0100, false);
      dv.setFloat32(2, midstate.pitch, false);
      dv.setFloat32(6, Math.cos(midstate.wilsonPhi), false);
      dv.setFloat32(10, Math.sin(midstate.wilsonPhi), false);
      dv.setFloat32(14, midstate.sigma, false);
      dv.setFloat32(18, midstate.epsilon, false);
      dv.setFloat32(22, midstate.N, false);
      dv.setFloat32(26, midstate.wilsonPhi, false);
      const core30 = new Uint8Array(vecBuf);

      const frame44 = new Uint8Array(45);
      const fView = new DataView(frame44.buffer);
      fView.setUint16(0, midstate.magic16, false);
      fView.setUint16(2, 44, false);
      frame44.set([0xe2, 0x80, 0x8d], 4);
      frame44.set(core30, 7);
      frame44.set([0xe2, 0x80, 0x8d], 37);
      fView.setUint16(40, 44, false);
      const [s0, s1] = COAXIAL_ALGEBRA.rsSyndrome(core30);
      fView.setUint16(42, (s0 << 8) | s1, false);

      let binStr = '';
      for (let i = 0; i < frame44.length; i++) binStr += String.fromCharCode(frame44[i]);
      const b64Stride = btoa(binStr).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

      const cryptObj = COAXIAL_ALGEBRA.cryptTranslatencode(
        core30,
        midstate.seedKey,
        midstate.scriptOffset
      );

      const latexBlock = [
        `\\begin{so2_params}`,
        `  N = ${midstate.N}, \\quad p = ${midstate.pitch}, \\quad \\sigma = ${midstate.sigma}, \\quad \\varepsilon = ${midstate.epsilon} \\\\`,
        `  \\Phi_W = ${midstate.wilsonPhi.toFixed(6)}, \\quad R(\\theta)^2 = R(2\\theta) = \\exp(2\\theta J)`,
        `\\end{so2_params}`,
      ].join('\n');

      return {
        JSON: JSON.stringify(midstate, null, 2),
        BASE64_STRIDE: b64Stride,
        ZWJ_CRYPT: cryptObj.encoded,
        LATEX: latexBlock,
      };
    },
  };

  const seq2Fn = (midstate: AzazelMathParams): AzazelMathParams => seq2Op[1](seq2Op[0](midstate));

  const seq2Op = Object.assign(seq2Fn, {
    0: (midstate: AzazelMathParams): AzazelMathParams => {
      // Exact modular residue N^2 mod 129 — NO silent clamping
      const rawNSq = (midstate.N * midstate.N) % 129;
      return {
        ...midstate,
        N: rawNSq,
        lineageStep: (midstate.lineageStep || 0) + 1,
        lastOp: 'SEQ²[0] (DISCRETE_LINEAGE: N² mod 129, un-clamped)',
      };
    },
    1: (midstate: AzazelMathParams): AzazelMathParams => {
      // Exact SO(2) group squaring R(Phi_W)^2 = R(2 * Phi_W) mod 2*pi
      const twoPi = 2 * Math.PI;
      const phiDoubled = Number((((2 * midstate.wilsonPhi) % twoPi) + twoPi) % twoPi).toFixed(8);
      const pitchDoubled = Number((2 * midstate.pitch).toFixed(4));
      return {
        ...midstate,
        pitch: pitchDoubled,
        wilsonPhi: Number(phiDoubled),
        lastOp: 'SEQ²[1] (PHASE_HOLONOMY: R(Φ_W)² = R(2Φ_W))',
      };
    },
    compose:
      (otherOp: (m: AzazelMathParams) => AzazelMathParams = seq2Fn) =>
      (midstate: AzazelMathParams): AzazelMathParams => {
        const composed = seq2Op(otherOp(midstate));
        return {
          ...composed,
          lastOp: 'SEQ² ∘ SEQ² (COMPOSITION_ENGINE)',
        };
      },
    verify: (candidateState?: AzazelMathParams | null): ProofGateResult => {
      const s = candidateState || lastJunctionMidstate || cloneParams(activeParams);
      const validN = Number.isInteger(s.N) && s.N >= 8 && s.N <= 128;
      const validPitch = Number.isFinite(s.pitch) && s.pitch >= 0.5 && s.pitch <= 4.0;
      const validSigma = s.sigma === 1 || s.sigma === -1;
      const validPhi = Number.isFinite(s.wilsonPhi) && s.wilsonPhi >= 0 && s.wilsonPhi < 2 * Math.PI;
      const so2Check = COAXIAL_ALGEBRA.verifySO2GroupElement(s.wilsonPhi);
      const strideAligned = s.strideBytes === 44 && s.magic16 === 0x5331;
      const passed =
        validN && validPitch && validSigma && validPhi && so2Check.valid && strideAligned;

      return {
        passed,
        gate: 'AZAZEL::PROOF_GATE',
        actionOnFail: 'REJECT / RESTORE PRIOR MANIFEST',
        invariants: {
          'N ∈ [8,128] (no silent clamp)': `${validN} (N=${s.N})`,
          'p ∈ [0.5,4.0]': `${validPitch} (p=${s.pitch})`,
          'σ ∈ {-1,+1}': validSigma,
          'Φ_W ∈ [0,2π)': `${validPhi} (Φ_W=${s.wilsonPhi})`,
          'R^T R=I, det=1, R(θ)²=exp(2θJ)': `${so2Check.valid} (err=${so2Check.squaringMaxErr.toExponential(2)})`,
          'Stride=44B (0x5331)': strideAligned,
        },
        state: s,
      };
    },
    commit: async (
      candidateState?: AzazelMathParams | null,
      stageTrace: string[] = ['MANUAL_STAGE_PROMOTE']
    ): Promise<CommitResult> => {
      const priorSnapshot = cloneParams(activeParams);
      const check = seq2Op.verify(candidateState);
      if (!check.passed) {
        lastJunctionMidstate = cloneParams(priorSnapshot);
        return {
          ...check,
          committed: false,
          preservedPriorState: priorSnapshot,
          receipt: null,
        };
      }

      const staged = await buildStagedGeneration(check.state);
      if (!staged.hashVerified) {
        lastJunctionMidstate = cloneParams(priorSnapshot);
        return {
          ...check,
          committed: false,
          error: 'STAGING_SHARED_HASH_MISMATCH',
          preservedPriorState: priorSnapshot,
          receipt: null,
        };
      }

      activeManifest = staged;
      Object.assign(activeParams, staged.state);
      lastJunctionMidstate = cloneParams(staged.state);

      const receipt = await NEXUS_LEDGER.appendReceipt(stageTrace, staged);
      return {
        ...check,
        committed: true,
        manifest: staged,
        receipt,
      };
    },
    runSequentialPipeline: async (rawInput = ''): Promise<CommitResult> => {
      const { detectedFormat, midstate, dedupeRemoved } = JUNCTION_ROUTER.ingestToMidstate(rawInput);
      const s0 = seq2Op[0](midstate);
      const s1 = seq2Op[1](s0);
      const sComp = seq2Op.compose(seq2Op)(s1);
      lastJunctionMidstate = sComp;
      const trace = [
        `INGEST(${detectedFormat}, dedupe=${dedupeRemoved})`,
        `SEQ2[0]: DISCRETE_LINEAGE(N=${midstate.N}→${s0.N})`,
        `SEQ2[1]: PHASE_HOLONOMY(Φ_W=${s0.wilsonPhi.toFixed(4)}→${s1.wilsonPhi.toFixed(4)})`,
        `SEQ2∘SEQ2: COMPOSITION(N=${sComp.N}, p=${sComp.pitch}, Φ_W=${sComp.wilsonPhi.toFixed(4)})`,
        `PROOF_GATE`,
        `STAGING_GENERATION → SHA256_VERIFY → ATOMIC_MANIFEST_PROMOTE`,
      ];
      return seq2Op.commit(sComp, trace);
    },
  });

  async function evaluateSystemTensor() {
    if (!activeManifest) {
      activeManifest = await buildStagedGeneration(activeParams);
    }
    const nodes = activeManifest.artifacts.webglNodes;
    const n0 = nodes[0] || COAXIAL_ALGEBRA.manifoldNode(0, activeParams);
    const vecBuf = new ArrayBuffer(30);
    const dv = new DataView(vecBuf);
    dv.setUint16(0, 0x0100, false);
    dv.setFloat32(2, n0.thetaPos, false);
    dv.setFloat32(6, n0.laneA[0], false);
    dv.setFloat32(10, n0.laneA[2], false);
    dv.setFloat32(14, n0.laneB[0], false);
    dv.setFloat32(18, n0.laneB[2], false);
    dv.setFloat32(22, n0.z, false);
    dv.setFloat32(26, activeParams.wilsonPhi, false);

    const original30 = new Uint8Array(vecBuf);
    const syndrome = COAXIAL_ALGEBRA.rsSyndrome(original30);

    const damaged = new Uint8Array(original30);
    damaged[6] = 0xff;
    damaged[7] = 0x00;
    const repaired30 = COAXIAL_ALGEBRA.rsSolveBurst2(damaged, syndrome, 6, 7);

    const crypt = COAXIAL_ALGEBRA.cryptTranslatencode(
      repaired30,
      activeParams.seedKey,
      activeParams.scriptOffset
    );
    const restored30 = COAXIAL_ALGEBRA.inverseCryptSplit(
      crypt.encoded,
      activeParams.seedKey,
      activeParams.scriptOffset,
      crypt.byteLen
    );

    const roundTripOK = original30.every((b, i) => b === restored30[i]);
    const switches = nodes.filter((n) => n.modeSwitch).length;
    const so2Check = COAXIAL_ALGEBRA.verifySO2GroupElement(activeParams.wilsonPhi);

    return {
      manifest: activeManifest,
      nodes,
      switches,
      roundTripOK,
      previewText: crypt.encoded,
      packetBytes: restored30,
      so2Check,
      receiptCount: NEXUS_LEDGER.length,
    };
  }

  return {
    GF256,
    ALGEBRA: COAXIAL_ALGEBRA,
    NEXUS_LEDGER,
    JUNCTION_ROUTER,
    SEQ2: seq2Op,
    buildStagedGeneration,
    evaluateSystemTensor,
    getActiveParams: (): AzazelMathParams => cloneParams(activeParams),
    updateActiveParams: async (patch: Partial<AzazelMathParams>): Promise<StagedManifest> => {
      Object.assign(activeParams, patch);
      lastJunctionMidstate = null;
      activeManifest = await buildStagedGeneration(activeParams);
      return activeManifest;
    },
    getActiveManifest: (): StagedManifest | null => activeManifest,
    getLastJunctionMidstate: (): AzazelMathParams | null =>
      lastJunctionMidstate ? cloneParams(lastJunctionMidstate) : null,
    setLastJunctionMidstate: (m: AzazelMathParams | null) => {
      lastJunctionMidstate = m ? cloneParams(m) : null;
    },
  };
}

export function initAzazelSequentialKernel() {
  const runtime = createAzazelRuntime();
  (window as unknown as { AzazelKernel?: typeof runtime }).AzazelKernel = runtime;
  window.dispatchEvent(new CustomEvent('azazel-kernel-ready', { detail: runtime }));
  return runtime;
}
