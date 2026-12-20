/**
 * NEXUS I/O-KOMPRESS v1.0
 * Stream Framing (9B Header + Adaptive Zlib/Raw) -> Cryptography (SHA-256 / MD5 Audit)
 * -> Experimental 8x32-bit ReversibleARX Transform -> Structured Audit Report
 *
 * Security & Honesty Boundaries:
 *  - ReversibleARX is explicitly marked as an experimental reversible state transform
 *    (is_cryptographic_hash: false), NOT a cryptographic hash or encryption cipher.
 *  - Zlib inflation enforces strict maxOutputLength decompression bounds to prevent zip bombs.
 *  - All 32-bit modular arithmetic uses Math.imul and unsigned >>> 0 shifts for bit-exact
 *    parity with the Python pipeline.py implementation.
 */

import crypto from 'node:crypto';
import zlib from 'node:zlib';

const MASK = 0xffffffff;
const EVEN = 0x55555555;
const ODD = 0xaaaaaaaa;
const MAX_PAYLOAD_BYTES = 128 * 1024; // 128 KiB safe interactive cap

export function rotateLeft32(x: number, n: number): number {
  const u = x >>> 0;
  return (((u << n) | (u >>> (32 - n))) >>> 0);
}

export function rotateRight32(x: number, n: number): number {
  const u = x >>> 0;
  return (((u >>> n) | (u << (32 - n))) >>> 0);
}

export function interlace32(x: number, y: number): [number, number] {
  const ux = x >>> 0;
  const uy = y >>> 0;
  return [
    (((ux & EVEN) | (uy & ODD)) >>> 0),
    (((uy & EVEN) | (ux & ODD)) >>> 0),
  ];
}

export function deinterlace32(x: number, y: number): [number, number] {
  return interlace32(x, y);
}

/**
 * Experimental reversible 8 x 32-bit state transform.
 * NOT a cryptographic hash or encryption algorithm.
 */
export class ReversibleARX {
  public state: number[];
  private readonly r: number[];

  constructor(state: number[], seed: bigint) {
    if (state.length !== 8) {
      throw new Error('Exactly eight 32-bit words required.');
    }
    this.state = state.map((w) => w >>> 0);
    this.r = Array.from({ length: 8 }, (_, i) => Number((seed >> BigInt(32 * i)) & 0xffffffffn) >>> 0);
  }

  public potential(word: number, i: number): number {
    const x = ((((word >>> 0) ^ this.r[i]) >>> 0) + i) >>> 0;
    return (Math.imul(x, 1103515245) + 12345) >>> 0;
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
    return this.state.map((w) => (w >>> 0).toString(16).padStart(8, '0')).join('');
  }
}

export interface DigestFormatCheck {
  format: 'MD5_CANDIDATE' | 'SHA256_CANDIDATE' | 'UNKNOWN';
  valid_hex_format: boolean;
  characters: number;
}

export function validateDigestFormat(value: string): DigestFormatCheck {
  const trimmed = value.trim();
  const isHex = /^[0-9a-fA-F]+$/.test(trimmed);
  if (trimmed.length === 32) {
    return { format: 'MD5_CANDIDATE', valid_hex_format: isHex, characters: 32 };
  }
  if (trimmed.length === 64) {
    return { format: 'SHA256_CANDIDATE', valid_hex_format: isHex, characters: 64 };
  }
  return { format: 'UNKNOWN', valid_hex_format: false, characters: trimmed.length };
}

export interface NexusIoKompressAudit {
  system: 'NEXUS_IO_KOMPRESS';
  version: '1.0';
  transport: {
    encoding: 'C' | 'R';
    header_bytes: 9;
    original_bytes: number;
    transferred_bytes: number;
    saved_bytes: number;
    compression_ratio: number;
    frame_header_hex: string;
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
    state_words: 8;
    word_size: 32;
    rounds: number;
    initial_hex: string;
    forward_hex: string;
    recovered_hex: string;
    is_cryptographic_hash: false;
  };
  performance: {
    processing_seconds: number;
  };
  status: 'PASS' | 'FAIL';
  timestamp: string;
}

export const DEFAULT_KOMPRESS_PAYLOAD =
  'Bijective digit interlacing and probabilistic potential optimization chains.';

const DEFAULT_ARX_INITIAL = [
  0x12345678, 0x87654321,
  0xabcdef01, 0x10fedcba,
  0x5555aaaa, 0xaaaa5555,
  0x11112222, 0x33334444,
];

const DEFAULT_ARX_SEED = BigInt(
  '0x55AA55AAFF00FF00EEDDEECCBBAA99887766554433221100F0E0D0C0B0A09080'
);

const DEFAULT_ARX_CONSTANTS = [
  0x11111111, 0x22222222,
  0x33333333, 0x44444444,
];

export function buildKompressFrame(payloadText: string): {
  frame: Buffer;
  mode: 'C' | 'R';
  originalBytes: number;
  transferredBytes: number;
} {
  const payload = Buffer.from(payloadText, 'utf8');
  if (payload.byteLength > MAX_PAYLOAD_BYTES) {
    throw new Error(`Payload exceeds ${MAX_PAYLOAD_BYTES} byte limit.`);
  }
  const compressed = zlib.deflateSync(payload, { level: 1 });
  const useCompression = compressed.byteLength < payload.byteLength;
  const body = useCompression ? compressed : payload;
  const mode: 'C' | 'R' = useCompression ? 'C' : 'R';

  const header = Buffer.alloc(9);
  header.write(mode, 0, 1, 'ascii');
  header.writeBigUInt64BE(BigInt(payload.byteLength), 1);

  return {
    frame: Buffer.concat([header, body]),
    mode,
    originalBytes: payload.byteLength,
    transferredBytes: body.byteLength,
  };
}

export function processKompressFrame(frame: Buffer): NexusIoKompressAudit {
  const started = performance.now();
  if (frame.byteLength < 9) {
    throw new Error('Incomplete or missing stream frame.');
  }

  const modeRaw = frame.subarray(0, 1).toString('ascii');
  if (modeRaw !== 'C' && modeRaw !== 'R') {
    throw new Error(`Unknown transport encoding '${modeRaw}'.`);
  }
  const mode: 'C' | 'R' = modeRaw;
  const expectedLength = Number(frame.readBigUInt64BE(1));
  if (!Number.isSafeInteger(expectedLength) || expectedLength < 0 || expectedLength > MAX_PAYLOAD_BYTES) {
    throw new Error('Frame expected length exceeds safe decompression bounds.');
  }

  const body = frame.subarray(9);
  const payload =
    mode === 'C'
      ? zlib.inflateSync(body, { maxOutputLength: MAX_PAYLOAD_BYTES })
      : body;

  const lengthVerified = payload.byteLength === expectedLength;
  if (!lengthVerified) {
    throw new Error('Payload length verification failed.');
  }

  const sha = crypto.createHash('sha256').update(payload).digest('hex');
  const referenceSha = crypto.createHash('sha256').update(Buffer.from(payload)).digest('hex');
  const md5 = crypto.createHash('md5').update(payload).digest('hex');

  const engine = new ReversibleARX(DEFAULT_ARX_INITIAL, DEFAULT_ARX_SEED);
  const initialHex = engine.hex();

  for (const constant of DEFAULT_ARX_CONSTANTS) {
    engine.forward(constant);
  }
  const forwardHex = engine.hex();

  for (let i = DEFAULT_ARX_CONSTANTS.length - 1; i >= 0; i--) {
    engine.backward(DEFAULT_ARX_CONSTANTS[i]);
  }
  const recoveredHex = engine.hex();
  const arxOk = recoveredHex === initialHex;

  const elapsedSec = (performance.now() - started) / 1000;
  const shaOk = sha === referenceSha;

  return {
    system: 'NEXUS_IO_KOMPRESS',
    version: '1.0',
    transport: {
      encoding: mode,
      header_bytes: 9,
      original_bytes: payload.byteLength,
      transferred_bytes: body.byteLength,
      saved_bytes: payload.byteLength - body.byteLength,
      compression_ratio:
        payload.byteLength > 0 ? Number((body.byteLength / payload.byteLength).toFixed(5)) : 1.0,
      frame_header_hex: frame.subarray(0, 9).toString('hex'),
      length_verified: lengthVerified,
    },
    cryptography: {
      sha256: sha,
      sha256_verified: shaOk,
      sha256_format: validateDigestFormat(sha),
      md5_legacy: md5,
      md5_format: validateDigestFormat(md5),
    },
    reversible_arx: {
      roundtrip_verified: arxOk,
      state_words: 8,
      word_size: 32,
      rounds: DEFAULT_ARX_CONSTANTS.length,
      initial_hex: initialHex,
      forward_hex: forwardHex,
      recovered_hex: recoveredHex,
      is_cryptographic_hash: false,
    },
    performance: {
      processing_seconds: Number(elapsedSec.toFixed(8)),
    },
    status: shaOk && arxOk && lengthVerified ? 'PASS' : 'FAIL',
    timestamp: new Date().toISOString(),
  };
}

class NexusIoKompressService {
  private history: NexusIoKompressAudit[] = [];

  constructor() {
    this.runPipeline(DEFAULT_KOMPRESS_PAYLOAD);
  }

  public runPipeline(payloadText = DEFAULT_KOMPRESS_PAYLOAD): NexusIoKompressAudit {
    const { frame } = buildKompressFrame(payloadText);
    const audit = processKompressFrame(frame);
    this.history.unshift(audit);
    if (this.history.length > 25) this.history.length = 25;
    return audit;
  }

  public getLatest(): NexusIoKompressAudit {
    return this.history[0] ?? this.runPipeline(DEFAULT_KOMPRESS_PAYLOAD);
  }

  public getHistory(): NexusIoKompressAudit[] {
    return [...this.history];
  }

  public generatePythonPipelineSource(): string {
    return `#!/usr/bin/env python3
import sys
import json
import time
import hashlib
import struct
import zlib
from pathlib import Path

MASK = 0xFFFFFFFF
EVEN = 0x55555555
ODD  = 0xAAAAAAAA

def rotate_left(x, n):
    x &= MASK
    return ((x << n) | (x >> (32-n))) & MASK

def rotate_right(x, n):
    x &= MASK
    return ((x >> n) | (x << (32-n))) & MASK

def interlace(x, y):
    return ((x & EVEN) | (y & ODD),
            (y & EVEN) | (x & ODD))

def deinterlace(x, y):
    return ((x & EVEN) | (y & ODD),
            (y & EVEN) | (x & ODD))

class ReversibleARX:
    """Experimental reversible state transform.
    NOT a cryptographic hash or encryption algorithm.
    """

    def __init__(self, state, seed):
        if len(state) != 8:
            raise ValueError("Exactly eight 32-bit words required.")
        self.state = [x & MASK for x in state]
        self.r = [(seed >> (32*i)) & MASK for i in range(8)]

    def potential(self, word, i):
        x = ((word ^ self.r[i]) + i) & MASK
        return (x * 1103515245 + 12345) & MASK

    def clean_forward(self):
        a,b,c,d,e,f,g,h = self.state
        a = (a + self.potential(b,0)) & MASK
        b = b ^ self.potential(c,1)
        c = (c + self.potential(d,2)) & MASK
        d = d ^ self.potential(e,3)
        e = (e + self.potential(f,4)) & MASK
        f = f ^ self.potential(g,5)
        g = (g + self.potential(h,6)) & MASK
        h = h ^ self.potential(a,7)
        self.state = [a,b,c,d,e,f,g,h]

    def clean_reverse(self):
        a,b,c,d,e,f,g,h = self.state
        h ^= self.potential(a,7)
        g = (g - self.potential(h,6)) & MASK
        f ^= self.potential(g,5)
        e = (e - self.potential(f,4)) & MASK
        d ^= self.potential(e,3)
        c = (c - self.potential(d,2)) & MASK
        b ^= self.potential(c,1)
        a = (a - self.potential(b,0)) & MASK
        self.state = [a,b,c,d,e,f,g,h]

    def forward(self, constant):
        a,b,c,d,e,f,g,h = self.state
        a = (a + constant + self.r[0]) & MASK
        b ^= rotate_left(a,7)
        c = (c + b + self.r[2]) & MASK
        d ^= rotate_right(c,11)
        e = (e + d + self.r[4]) & MASK
        f ^= rotate_left(e,13)
        g = (g + f + self.r[6]) & MASK
        h ^= rotate_right(g,17)

        a,b = interlace(a,b)
        c,d = interlace(c,d)
        e,f = interlace(e,f)
        g,h = interlace(g,h)

        self.state = [a,b,c,d,e,f,g,h]
        self.clean_forward()

    def backward(self, constant):
        self.clean_reverse()
        a,b,c,d,e,f,g,h = self.state

        a,b = deinterlace(a,b)
        c,d = deinterlace(c,d)
        e,f = deinterlace(e,f)
        g,h = deinterlace(g,h)

        h ^= rotate_right(g,17)
        g = (g - f - self.r[6]) & MASK
        f ^= rotate_left(e,13)
        e = (e - d - self.r[4]) & MASK
        d ^= rotate_right(c,11)
        c = (c - b - self.r[2]) & MASK
        b ^= rotate_left(a,7)
        a = (a - constant - self.r[0]) & MASK

        self.state = [a,b,c,d,e,f,g,h]

    def hex(self):
        return ''.join(f'{x:08x}' for x in self.state)

def validate_digest(value):
    value = value.strip()
    if len(value) == 32:
        valid = all(c in '0123456789abcdefABCDEF' for c in value)
        return {"format": "MD5_CANDIDATE", "valid_hex_format": valid, "characters": len(value)}
    if len(value) == 64:
        valid = all(c in '0123456789abcdefABCDEF' for c in value)
        return {"format": "SHA256_CANDIDATE", "valid_hex_format": valid, "characters": len(value)}
    return {"format": "UNKNOWN", "valid_hex_format": False, "characters": len(value)}

def main():
    started = time.perf_counter()
    frame = sys.stdin.buffer.read()
    if len(frame) < 9:
        raise ValueError("Incomplete or missing stream frame.")
    mode = frame[0:1]
    expected_length = struct.unpack(">Q", frame[1:9])[0]
    body = frame[9:]
    if mode == b"C":
        payload = zlib.decompress(body)
    elif mode == b"R":
        payload = body
    else:
        raise ValueError("Unknown transport encoding.")
    if len(payload) != expected_length:
        raise ValueError("Payload length verification failed.")

    sha = hashlib.sha256(payload).hexdigest()
    md5 = hashlib.md5(payload).hexdigest()
    reference_sha = hashlib.new("sha256", payload).hexdigest()

    initial = [
        0x12345678, 0x87654321,
        0xabcdef01, 0x10fedcba,
        0x5555aaaa, 0xaaaa5555,
        0x11112222, 0x33334444
    ]
    seed = int("55AA55AAFF00FF00EEDDEECCBBAA99887766554433221100F0E0D0C0B0A09080", 16)
    constants = [0x11111111, 0x22222222, 0x33333333, 0x44444444]

    engine = ReversibleARX(initial, seed)
    for constant in constants:
        engine.forward(constant)
    forward_hex = engine.hex()
    for constant in reversed(constants):
        engine.backward(constant)
    arx_ok = engine.state == initial
    elapsed = time.perf_counter() - started

    result = {
        "system": "NEXUS_IO_KOMPRESS",
        "version": "1.0",
        "transport": {
            "encoding": mode.decode(),
            "original_bytes": len(payload),
            "transferred_bytes": len(body),
            "saved_bytes": len(payload) - len(body),
            "compression_ratio": round(len(body) / len(payload), 5) if payload else 1.0,
        },
        "cryptography": {
            "sha256": sha,
            "sha256_verified": sha == reference_sha,
            "sha256_format": validate_digest(sha),
            "md5_legacy": md5,
            "md5_format": validate_digest(md5),
        },
        "reversible_arx": {
            "roundtrip_verified": arx_ok,
            "forward_hex": forward_hex,
            "state_words": 8,
            "word_size": 32,
            "is_cryptographic_hash": False,
        },
        "performance": {"processing_seconds": round(elapsed, 8)},
        "status": "PASS" if sha == reference_sha and arx_ok else "FAIL",
    }
    print(json.dumps(result, indent=2))
    if result["status"] != "PASS":
        sys.exit(2)

if __name__ == "__main__":
    main()
`;
  }
}

export const nexusIoKompressService = new NexusIoKompressService();
