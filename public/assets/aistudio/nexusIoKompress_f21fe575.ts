/**
 * NEXUS I/O-KOMPRESS v1.0 — Shared ReversibleARX & Digest Validation Core
 *
 * Bit-exact TypeScript port of the ReversibleARX 8x32-bit state transform
 * with bijective even/odd bit interlacing and LCG potential chains.
 *
 * NOTE: ReversibleARX is an experimental reversible state transform.
 * It is NOT a cryptographic hash or encryption algorithm.
 */

export const MASK = 0xffffffff;
export const EVEN = 0x55555555;
export const ODD = 0xaaaaaaaa;

export const DEFAULT_IOKOMPRESS_PAYLOAD =
  'Bijective digit interlacing and probabilistic potential optimization chains.';

export const DEFAULT_ARX_INITIAL: number[] = [
  0x12345678, 0x87654321,
  0xabcdef01, 0x10fedcba,
  0x5555aaaa, 0xaaaa5555,
  0x11112222, 0x33334444,
];

export const DEFAULT_ARX_SEED_HEX =
  '55AA55AAFF00FF00EEDDEECCBBAA99887766554433221100F0E0D0C0B0A09080';

export const DEFAULT_ARX_CONSTANTS: number[] = [
  0x11111111, 0x22222222, 0x33333333, 0x44444444,
];

export interface DigestFormatCheck {
  format: 'MD5_CANDIDATE' | 'SHA256_CANDIDATE' | 'UNKNOWN';
  valid_hex_format: boolean;
  characters: number;
}

export interface NexusIoKompressAudit {
  system: 'NEXUS_IO_KOMPRESS';
  version: '1.0';
  transport: {
    encoding: 'C' | 'R';
    original_bytes: number;
    transferred_bytes: number;
    saved_bytes: number;
    compression_ratio: number;
    frame_header_hex: string;
    frame_total_bytes: number;
    length_verified: boolean;
  };
  cryptography: {
    sha256: string;
    sha256_verified: boolean;
    sha256_format: DigestFormatCheck;
    md5_legacy: string;
    md5_format: DigestFormatCheck;
  };
  reversible_arx: {
    roundtrip_verified: boolean;
    state_words: number;
    word_size: number;
    is_cryptographic_hash: false;
    initial_hex: string;
    transformed_hex: string;
    recovered_hex: string;
  };
  performance: {
    processing_seconds: number;
  };
  status: 'PASS' | 'FAIL';
}

export function rotateLeft32(x: number, n: number): number {
  const u = x >>> 0;
  return (((u << n) | (u >>> (32 - n))) & MASK) >>> 0;
}

export function rotateRight32(x: number, n: number): number {
  const u = x >>> 0;
  return (((u >>> n) | (u << (32 - n))) & MASK) >>> 0;
}

export function interlace32(x: number, y: number): [number, number] {
  const ux = x >>> 0;
  const uy = y >>> 0;
  return [
    (((ux & EVEN) | (uy & ODD)) & MASK) >>> 0,
    (((uy & EVEN) | (ux & ODD)) & MASK) >>> 0,
  ];
}

export function deinterlace32(x: number, y: number): [number, number] {
  const ux = x >>> 0;
  const uy = y >>> 0;
  return [
    (((ux & EVEN) | (uy & ODD)) & MASK) >>> 0,
    (((uy & EVEN) | (ux & ODD)) & MASK) >>> 0,
  ];
}

export function parseSeed256ToWords(seedHex: string): number[] {
  const cleaned = seedHex.trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]{1,64}$/.test(cleaned)) {
    throw new Error('Seed must be a valid hexadecimal string up to 64 hex characters.');
  }
  const seedBig = BigInt(`0x${cleaned}`);
  const words: number[] = [];
  for (let i = 0; i < 8; i++) {
    words.push(Number((seedBig >> BigInt(32 * i)) & BigInt(0xffffffff)) >>> 0);
  }
  return words;
}

export class ReversibleARX {
  public state: number[];
  private readonly r: number[];

  constructor(state: number[], seedHex: string = DEFAULT_ARX_SEED_HEX) {
    if (state.length !== 8) {
      throw new Error('Exactly eight 32-bit words required.');
    }
    this.state = state.map((x) => (x & MASK) >>> 0);
    this.r = parseSeed256ToWords(seedHex);
  }

  private potential(word: number, i: number): number {
    const x = (((word ^ this.r[i]) + i) & MASK) >>> 0;
    return ((Math.imul(x, 1103515245) + 12345) & MASK) >>> 0;
  }

  public cleanForward(): void {
    let [a, b, c, d, e, f, g, h] = this.state;
    a = (a + this.potential(b, 0)) >>> 0;
    b = (b ^ this.potential(c, 1)) >>> 0;
    c = (c + this.potential(d, 2)) >>> 0;
    d = (d ^ this.potential(e, 3)) >>> 0;
    e = (e + this.potential(f, 4)) >>> 0;
    f = (f ^ this.potential(g, 5)) >>> 0;
    g = (g + this.potential(h, 6)) >>> 0;
    h = (h ^ this.potential(a, 7)) >>> 0;
    this.state = [a, b, c, d, e, f, g, h];
  }

  public cleanReverse(): void {
    let [a, b, c, d, e, f, g, h] = this.state;
    h = (h ^ this.potential(a, 7)) >>> 0;
    g = (g - this.potential(h, 6)) >>> 0;
    f = (f ^ this.potential(g, 5)) >>> 0;
    e = (e - this.potential(f, 4)) >>> 0;
    d = (d ^ this.potential(e, 3)) >>> 0;
    c = (c - this.potential(d, 2)) >>> 0;
    b = (b ^ this.potential(c, 1)) >>> 0;
    a = (a - this.potential(b, 0)) >>> 0;
    this.state = [a, b, c, d, e, f, g, h];
  }

  public forward(constant: number): void {
    const k = constant >>> 0;
    let [a, b, c, d, e, f, g, h] = this.state;
    a = (a + k + this.r[0]) >>> 0;
    b = (b ^ rotateLeft32(a, 7)) >>> 0;
    c = (c + b + this.r[2]) >>> 0;
    d = (d ^ rotateRight32(c, 11)) >>> 0;
    e = (e + d + this.r[4]) >>> 0;
    f = (f ^ rotateLeft32(e, 13)) >>> 0;
    g = (g + f + this.r[6]) >>> 0;
    h = (h ^ rotateRight32(g, 17)) >>> 0;

    [a, b] = interlace32(a, b);
    [c, d] = interlace32(c, d);
    [e, f] = interlace32(e, f);
    [g, h] = interlace32(g, h);

    this.state = [a, b, c, d, e, f, g, h];
    this.cleanForward();
  }

  public backward(constant: number): void {
    const k = constant >>> 0;
    this.cleanReverse();
    let [a, b, c, d, e, f, g, h] = this.state;

    [a, b] = deinterlace32(a, b);
    [c, d] = deinterlace32(c, d);
    [e, f] = deinterlace32(e, f);
    [g, h] = deinterlace32(g, h);

    h = (h ^ rotateRight32(g, 17)) >>> 0;
    g = (g - f - this.r[6]) >>> 0;
    f = (f ^ rotateLeft32(e, 13)) >>> 0;
    e = (e - d - this.r[4]) >>> 0;
    d = (d ^ rotateRight32(c, 11)) >>> 0;
    c = (c - b - this.r[2]) >>> 0;
    b = (b ^ rotateLeft32(a, 7)) >>> 0;
    a = (a - k - this.r[0]) >>> 0;

    this.state = [a, b, c, d, e, f, g, h];
  }

  public hex(): string {
    return this.state.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
}

export function validateDigest(value: string): DigestFormatCheck {
  const trimmed = value.trim();
  const isHex = /^[0-9a-fA-F]+$/.test(trimmed);
  if (trimmed.length === 32) {
    return {
      format: 'MD5_CANDIDATE',
      valid_hex_format: isHex,
      characters: trimmed.length,
    };
  }
  if (trimmed.length === 64) {
    return {
      format: 'SHA256_CANDIDATE',
      valid_hex_format: isHex,
      characters: trimmed.length,
    };
  }
  return {
    format: 'UNKNOWN',
    valid_hex_format: false,
    characters: trimmed.length,
  };
}

export function runReversibleArxRoundTrip(
  initial: number[] = DEFAULT_ARX_INITIAL,
  seedHex: string = DEFAULT_ARX_SEED_HEX,
  constants: number[] = DEFAULT_ARX_CONSTANTS
): {
  verified: boolean;
  initialHex: string;
  transformedHex: string;
  recoveredHex: string;
} {
  const normalizedInitial = initial.map((w) => (w & MASK) >>> 0);
  const engine = new ReversibleARX(normalizedInitial, seedHex);
  const initialHex = engine.hex();

  for (const constant of constants) {
    engine.forward(constant);
  }
  const transformedHex = engine.hex();

  for (let i = constants.length - 1; i >= 0; i--) {
    engine.backward(constants[i]);
  }
  const recoveredHex = engine.hex();
  const verified = engine.state.every((w, idx) => w === normalizedInitial[idx]);

  return {
    verified,
    initialHex,
    transformedHex,
    recoveredHex,
  };
}
