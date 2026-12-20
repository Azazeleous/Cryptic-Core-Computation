/**
 * PURE M.E.T.H.A.M.A.T.I.C.S. — WGS-84 Picosecond Geodesic, CRT Multi-Ring & Port-Octave Engine
 *
 * Isomorphic (Browser + Node.js) pure-TypeScript implementation using BigInt fixed-point arithmetic
 * (10^12 ps scale and 10^18 phi scale) for zero float drift in state transitions and chained SHA-256 receipts.
 */

export const SCALE_12 = 1_000_000_000_000n;
export const C_MPS = 299_792_458;
export const C_MPS_BIG = 299_792_458n;

// WGS-84 Ellipsoid Constants
export const WGS84_A_M = 6_378_137.0;
export const WGS84_F = 1.0 / 298.257223563;
export const WGS84_B_M = WGS84_A_M * (1.0 - WGS84_F);
export const WGS84_E2 = 2.0 * WGS84_F - WGS84_F * WGS84_F;
export const OMEGA_EARTH_RAD_S = 7.292115e-5;

// Exact Picosecond Circuit Constants (Integer Ticks)
export const T_EQ_PS = 133_675_866_808n;
export const T_MERID_PS = 133_451_865_951n;
export const SAGNAC_EQ_PS = 207_400_000n;

// Golden Ratio Fixed-Point (phi * 10^18)
export const SCALE_18 = 1_000_000_000_000_000_000n;
export const PHI_FIXED_18 = 1_618_033_988_749_894_848n;
export const PHI_FLOAT = (1 + Math.sqrt(5)) / 2;

// Historic Bitcoin Genesis Root Newspaper Mark (The Times 03/Jan/2009)
export const GENESIS_NEWSPAPER_UTC = '2009-01-03T18:15:05.000Z';
export const GENESIS_NEWSPAPER_MS = Date.parse(GENESIS_NEWSPAPER_UTC);
export const GENESIS_NEWSPAPER_HEADLINE =
  'The Times 03/Jan/2009 Chancellor on brink of second bailout for banks';

export interface PortOctaveClassification {
  portIndex: number;
  effectivePort: number;
  modulusM: number;
  totientPhi: number;
  isPrime: boolean;
  isPrimeTotient: boolean;
  gcdWithM: number;
  isCoprime: boolean;
  usageClass: 'PRIVATE_USE' | 'STANDARD_USE';
  piGoldenDivisor: number;
  harmonicTail: number;
  speedOfLightKmS: number;
  equatorialDelimiters: number;
  virtualPortOffset: number;
  reason: string;
}

export interface RingProjectionEntry {
  modulus: number;
  totient: number;
  residue: number;
  classification: 'PRIVATE_COPRIME' | 'STANDARD_HARMONIC';
  coprime: boolean;
  octaveBridgeAligned: boolean;
  virtualPortOffset: number;
}

export interface TickProjectionResult {
  rawTickPs: string;
  direction: 'eastbound' | 'westbound';
  sagnacOffsetPs: string;
  effectiveTickPs: string;
  equatorialPhaseNum: string;
  equatorialPhaseDen: string;
  activeModulus: number;
  activeRing: RingProjectionEntry;
  crtModulus: number;
  crtCanonicalSlot: number;
  parallelRings: Record<string, RingProjectionEntry>;
}

export interface GeodesicArcResult {
  origin: { lat: number; lon: number };
  destination: { lat: number; lon: number };
  geodesicDistanceM: number;
  eulerRadiusM: number;
  basePropagationPs: string;
  localSagnacShiftPs: string;
  eastbound: TickProjectionResult;
  westbound: TickProjectionResult;
  goldenAngleDelimiters: Array<{
    k: number;
    tickPs: string;
    crtSlot: number;
  }>;
}

// ============================================================================
// DETERMINISTIC SYNCHRONOUS PURE-TS SHA-256 & CANONICAL SERIALIZER
// ============================================================================

const K_SHA256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256BytesRaw(data: Uint8Array): Uint8Array {
  const l = data.length;
  const bitLenHi = Math.floor((l * 8) / 0x100000000);
  const bitLenLo = (l * 8) >>> 0;
  const paddedLen = ((l + 9 + 63) >> 6) << 6;
  const padded = new Uint8Array(paddedLen);
  padded.set(data, 0);
  padded[l] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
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
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K_SHA256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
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
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function sha256HexSync(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  return bytesToHex(sha256BytesRaw(bytes));
}

export function doubleSha256HexSync(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  return bytesToHex(sha256BytesRaw(sha256BytesRaw(bytes)));
}

function sortJsonValue(val: unknown): unknown {
  if (typeof val === 'number' && !Number.isFinite(val)) {
    throw new Error('Non-finite number (NaN/Infinity) rejected by canonicalSerialize (allow_nan=False)');
  }
  if (typeof val === 'bigint') {
    return val.toString();
  }
  if (Array.isArray(val)) {
    return val.map(sortJsonValue);
  }
  if (val !== null && typeof val === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>).sort()) {
      const v = (val as Record<string, unknown>)[key];
      if (v !== undefined) sorted[key] = sortJsonValue(v);
    }
    return sorted;
  }
  return val;
}

export function canonicalSerialize(data: unknown): string {
  return JSON.stringify(sortJsonValue(data));
}

// ============================================================================
// NUMBER THEORY & PORT-OCTAVE CHANNEL CLASSIFIER
// ============================================================================

export function gcdInt(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

export function isPrimeInt(n: number): boolean {
  const v = Math.trunc(n);
  if (v < 2) return false;
  if (v === 2 || v === 3) return true;
  if (v % 2 === 0 || v % 3 === 0) return false;
  for (let i = 5; i * i <= v; i += 6) {
    if (v % i === 0 || v % (i + 2) === 0) return false;
  }
  return true;
}

export function eulerTotient(n: number): number {
  const target = Math.trunc(n);
  if (target <= 0) return 0;
  let result = target;
  let p = 2;
  let temp = target;
  while (p * p <= temp) {
    if (temp % p === 0) {
      while (temp % p === 0) temp = Math.floor(temp / p);
      result -= Math.floor(result / p);
    }
    p++;
  }
  if (temp > 1) {
    result -= Math.floor(result / temp);
  }
  return result;
}

function modInverseBigInt(a: bigint, m: bigint): bigint {
  let m0 = m;
  let y = 0n;
  let x = 1n;
  if (m === 1n) return 0n;
  let a0 = ((a % m) + m) % m;
  while (a0 > 1n) {
    const q = a0 / m0;
    let t = m0;
    m0 = a0 % m0;
    a0 = t;
    t = y;
    y = x - q * y;
    x = t;
  }
  if (x < 0n) x += m;
  return x;
}

export function crtCombine(residues: number[], moduli: number[]): { value: bigint; modulus: bigint } {
  let M = 1n;
  for (const m of moduli) {
    M *= BigInt(m);
  }
  let total = 0n;
  for (let i = 0; i < residues.length; i++) {
    const mi = BigInt(moduli[i]);
    const ri = BigInt(((residues[i] % moduli[i]) + moduli[i]) % moduli[i]);
    const Mi = M / mi;
    const inv = modInverseBigInt(Mi, mi);
    total = (total + ri * Mi * inv) % M;
  }
  return { value: total, modulus: M };
}

/**
 * Classifies port p inside an M-port octave ring into PRIVATE_USE (prime totients or coprime)
 * or STANDARD_USE (Golden Angle pi-divisors with harmonic tail & speed-of-light globe delimiters).
 */
export function classifyPortOctaveChannel(portIndex: number, modulusM = 6): PortOctaveClassification {
  const M = Math.max(2, Math.trunc(modulusM));
  const rawIdx = ((Math.trunc(portIndex) % M) + M) % M;
  const p = rawIdx === 0 ? M : rawIdx;
  const phi = eulerTotient(p);
  const prime = isPrimeInt(p);
  const isPrimeTotient = prime && phi === p - 1;
  const g = gcdInt(p, M);
  const isCoprime = g === 1;
  const usageClass: 'PRIVATE_USE' | 'STANDARD_USE' =
    isPrimeTotient || isCoprime ? 'PRIVATE_USE' : 'STANDARD_USE';

  const piGoldenDivisor = Number((Math.PI / Math.pow(PHI_FLOAT, rawIdx + 1)).toFixed(8));
  const harmonicTail = Number(((Math.PI - 3.14159265) / Math.pow(PHI_FLOAT, rawIdx + 2)).toExponential(6));
  const speedOfLightKmS = C_MPS / 1000;
  const equatorialDelimiters = Number((T_EQ_PS / (BigInt(rawIdx + 1) * 1_000_000n)).toString());

  let reason = '';
  if (isPrimeTotient && isCoprime) {
    reason = `Prime totient φ(${p})=${phi} AND gcd(${p},${M})=1 -> Private Coprime Channel`;
  } else if (isPrimeTotient) {
    reason = `Prime totient φ(${p})=${phi}=${p}-1 -> Private Prime Channel`;
  } else if (isCoprime) {
    reason = `Coprime ring element gcd(${p},${M})=1 -> Private Coprime Channel`;
  } else {
    reason = `Harmonic composite p=${p} (gcd=${g}) -> Standard Golden-Angle π/${PHI_FLOAT.toFixed(3)}^${rawIdx + 1} Delimiter`;
  }

  return {
    portIndex: rawIdx,
    effectivePort: p,
    modulusM: M,
    totientPhi: phi,
    isPrime: prime,
    isPrimeTotient,
    gcdWithM: g,
    isCoprime,
    usageClass,
    piGoldenDivisor,
    harmonicTail,
    speedOfLightKmS,
    equatorialDelimiters,
    virtualPortOffset: 9000 + M * 100 + rawIdx,
    reason,
  };
}

// ============================================================================
// WGS-84 PICOSECOND GEODESIC & CRT MULTI-RING ENGINE
// ============================================================================

export class WGS84PicosecondEngine {
  public moduli: number[];
  public activeM: number;
  public crtModulus: number;

  constructor(moduli: number[] = [6, 7, 11], activeM = 6) {
    this.moduli = this.sanitizeModuli(moduli);
    this.activeM = activeM >= 2 ? Math.trunc(activeM) : this.moduli[0];
    this.crtModulus = this.moduli.reduce((acc, m) => acc * m, 1);
  }

  private sanitizeModuli(moduli: number[]): number[] {
    const clean = Array.from(new Set(moduli.map((m) => Math.trunc(Number(m))).filter((m) => m >= 2))).sort(
      (a, b) => a - b
    );
    return clean.length > 0 ? clean : [6, 7, 11];
  }

  public setModuli(moduli: number[], activeM?: number): void {
    this.moduli = this.sanitizeModuli(moduli);
    this.crtModulus = this.moduli.reduce((acc, m) => acc * m, 1);
    if (activeM !== undefined && activeM >= 2) {
      this.activeM = Math.trunc(activeM);
    } else if (!this.moduli.includes(this.activeM)) {
      this.activeM = this.moduli[0];
    }
  }

  public eulerCurvatureRadiusM(latDeg: number, azimuthDeg: number): number {
    const phi = (latDeg * Math.PI) / 180;
    const alpha = (azimuthDeg * Math.PI) / 180;
    const sinP = Math.sin(phi);
    const denom = 1.0 - WGS84_E2 * sinP * sinP;
    const MPhi = (WGS84_A_M * (1.0 - WGS84_E2)) / Math.pow(denom, 1.5);
    const NPhi = WGS84_A_M / Math.sqrt(denom);
    const cosA = Math.cos(alpha);
    const sinA = Math.sin(alpha);
    const invR = (cosA * cosA) / MPhi + (sinA * sinA) / NPhi;
    return 1.0 / invR;
  }

  public vincentyGeodesicM(lat1: number, lon1: number, lat2: number, lon2: number): number {
    if (Math.abs(lat1 - lat2) < 1e-13 && Math.abs(lon1 - lon2) < 1e-13) return 0.0;
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const L = ((lon2 - lon1) * Math.PI) / 180;
    const U1 = Math.atan((1.0 - WGS84_F) * Math.tan(phi1));
    const U2 = Math.atan((1.0 - WGS84_F) * Math.tan(phi2));
    const sinU1 = Math.sin(U1);
    const cosU1 = Math.cos(U1);
    const sinU2 = Math.sin(U2);
    const cosU2 = Math.cos(U2);

    let lam = L;
    let sinSigma = 0;
    let cosSigma = 0;
    let sigma = 0;
    let cosSqAlpha = 0;
    let cos2SigmaM = 0;

    for (let iter = 0; iter < 100; iter++) {
      const sinLam = Math.sin(lam);
      const cosLam = Math.cos(lam);
      sinSigma = Math.sqrt(
        (cosU2 * sinLam) ** 2 + (cosU1 * sinU2 - sinU1 * cosU2 * cosLam) ** 2
      );
      if (sinSigma === 0.0) return 0.0;
      cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLam;
      sigma = Math.atan2(sinSigma, cosSigma);
      const sinAlpha = (cosU1 * cosU2 * sinLam) / sinSigma;
      cosSqAlpha = 1.0 - sinAlpha * sinAlpha;
      cos2SigmaM = cosSqAlpha !== 0.0 ? cosSigma - (2.0 * sinU1 * sinU2) / cosSqAlpha : 0.0;
      const C = (WGS84_F / 16.0) * cosSqAlpha * (4.0 + WGS84_F * (4.0 - 3.0 * cosSqAlpha));
      const lamPrev = lam;
      lam =
        L +
        (1.0 - C) *
          WGS84_F *
          sinAlpha *
          (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1.0 + 2.0 * cos2SigmaM * cos2SigmaM)));
      if (Math.abs(lam - lamPrev) < 1e-12) break;
    }

    const uSq = (cosSqAlpha * (WGS84_A_M * WGS84_A_M - WGS84_B_M * WGS84_B_M)) / (WGS84_B_M * WGS84_B_M);
    const A = 1.0 + (uSq / 16384.0) * (4096.0 + uSq * (-768.0 + uSq * (320.0 - 175.0 * uSq)));
    const B = (uSq / 1024.0) * (256.0 + uSq * (-128.0 + uSq * (74.0 - 47.0 * uSq)));
    const deltaSigma =
      B *
      sinSigma *
      (cos2SigmaM +
        (B / 4.0) *
          (cosSigma * (-1.0 + 2.0 * cos2SigmaM * cos2SigmaM) -
            (B / 6.0) *
              cos2SigmaM *
              (-3.0 + 4.0 * sinSigma * sinSigma) *
              (-3.0 + 4.0 * cos2SigmaM * cos2SigmaM)));

    return WGS84_B_M * A * (sigma - deltaSigma);
  }

  public sagnacShiftPs(latDeg: number, lonSpanDeg: number): bigint {
    const phi = (latDeg * Math.PI) / 180;
    const denom = 1.0 - WGS84_E2 * Math.sin(phi) ** 2;
    const NPhi = WGS84_A_M / Math.sqrt(denom);
    const rParallel = NPhi * Math.cos(phi);
    const sectorFrac = (((lonSpanDeg % 360.0) + 360.0) % 360.0) / 360.0;
    const areaProj = Math.PI * rParallel * rParallel * sectorFrac;
    const dtSec = (4.0 * areaProj * OMEGA_EARTH_RAD_S) / (C_MPS * C_MPS);
    return BigInt(Math.round(dtSec * Number(SCALE_12)));
  }

  public goldenDelimiterTick(k: number, circuitPs: bigint = T_EQ_PS, tailPs = 0n): bigint {
    let phiPow = SCALE_18;
    for (let i = 0; i <= k; i++) {
      phiPow = (phiPow * PHI_FIXED_18) / SCALE_18;
    }
    const baseTick = (circuitPs * SCALE_18) / (2n * phiPow);
    return (((baseTick + tailPs) % circuitPs) + circuitPs) % circuitPs;
  }

  public projectTick(tickPsInput: bigint, direction: 'eastbound' | 'westbound' = 'eastbound'): TickProjectionResult {
    const sagnacOffset = direction === 'eastbound' ? SAGNAC_EQ_PS : -SAGNAC_EQ_PS;
    const effectiveTick = (((tickPsInput + sagnacOffset) % T_EQ_PS) + T_EQ_PS) % T_EQ_PS;
    const parallelRings: Record<string, RingProjectionEntry> = {};

    for (const m of this.moduli) {
      const mBig = BigInt(m);
      const r = Number(effectiveTick % mBig);
      const isCoprime = gcdInt(r, m) === 1;
      const octaveAligned = [0, 2, 3, 4].includes(Number(effectiveTick % 6n));
      parallelRings[String(m)] = {
        modulus: m,
        totient: eulerTotient(m),
        residue: r,
        classification: isCoprime ? 'PRIVATE_COPRIME' : 'STANDARD_HARMONIC',
        coprime: isCoprime,
        octaveBridgeAligned: octaveAligned,
        virtualPortOffset: 9000 + m * 100 + r,
      };
    }

    const crtCanonicalSlot = Number(effectiveTick % BigInt(this.crtModulus));
    const activeModBig = BigInt(this.activeM);
    const activeR = Number(effectiveTick % activeModBig);
    const activeCoprime = gcdInt(activeR, this.activeM) === 1;
    const activeRing: RingProjectionEntry =
      parallelRings[String(this.activeM)] || {
        modulus: this.activeM,
        totient: eulerTotient(this.activeM),
        residue: activeR,
        classification: activeCoprime ? 'PRIVATE_COPRIME' : 'STANDARD_HARMONIC',
        coprime: activeCoprime,
        octaveBridgeAligned: [0, 2, 3, 4].includes(Number(effectiveTick % 6n)),
        virtualPortOffset: 9000 + this.activeM * 100 + activeR,
      };

    return {
      rawTickPs: tickPsInput.toString(),
      direction,
      sagnacOffsetPs: sagnacOffset.toString(),
      effectiveTickPs: effectiveTick.toString(),
      equatorialPhaseNum: effectiveTick.toString(),
      equatorialPhaseDen: T_EQ_PS.toString(),
      activeModulus: this.activeM,
      activeRing,
      crtModulus: this.crtModulus,
      crtCanonicalSlot,
      parallelRings,
    };
  }

  public mapGeodesicArc(lat1: number, lon1: number, lat2: number, lon2: number): GeodesicArcResult {
    const distM = this.vincentyGeodesicM(lat1, lon1, lat2, lon2);
    const tauPs = BigInt(Math.floor((distM * Number(SCALE_12)) / C_MPS));
    const midLat = (lat1 + lat2) / 2.0;
    const lonSpan = (((lon2 - lon1) % 360.0) + 360.0) % 360.0;
    const dLonRad = ((lon2 - lon1) * Math.PI) / 180;
    const dLatRad = ((lat2 - lat1) * Math.PI) / 180;
    const azimuthDeg = ((Math.atan2(Math.sin(dLonRad), Math.cos(dLatRad)) * 180) / Math.PI + 360) % 360;
    const eulerRadiusM = this.eulerCurvatureRadiusM(midLat, azimuthDeg);
    const sagnacPs = this.sagnacShiftPs(midLat, lonSpan);

    const eastbound = this.projectTick(tauPs, 'eastbound');
    const westbound = this.projectTick(tauPs, 'westbound');

    const crtBig = BigInt(this.crtModulus);
    const goldenAngleDelimiters = Array.from({ length: 8 }, (_, k) => {
      const tickPs = this.goldenDelimiterTick(k, T_EQ_PS);
      return {
        k,
        tickPs: tickPs.toString(),
        crtSlot: Number(tickPs % crtBig),
      };
    });

    return {
      origin: { lat: lat1, lon: lon1 },
      destination: { lat: lat2, lon: lon2 },
      geodesicDistanceM: Number(distM.toFixed(6)),
      eulerRadiusM: Number(eulerRadiusM.toFixed(3)),
      basePropagationPs: tauPs.toString(),
      localSagnacShiftPs: sagnacPs.toString(),
      eastbound,
      westbound,
      goldenAngleDelimiters,
    };
  }

  public getOctaveRingTable(): PortOctaveClassification[] {
    return Array.from({ length: this.activeM }, (_, idx) =>
      classifyPortOctaveChannel(idx, this.activeM)
    );
  }
}

export const globalWgs84Engine = new WGS84PicosecondEngine([6, 7, 11], 6);
