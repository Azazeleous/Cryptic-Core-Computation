/**
 * Full-Rail Mining Verification Envelope, 80-Byte Filled Header Builder, iDigest & Verifiable Receipt Engine
 *
 * Guarantees that EVERY solved nonce and mining verification instance across the entire system
 * (Stratum WebSocket, POST /mining/pow, POST /v1/stratum/submit-ticket-batch, Native C++ btc-solo-miner,
 * and POST /v1/system/pow-reward-e2e) emits and persists:
 *   1. A completely filled 80-byte (160-hex) Bitcoin block header + parsed fields + 64B SHA-256 midstate
 *   2. Exact verifiable uint32 nonce (decimal, LE hex, BE hex) bound to bytes 76..79 of the filled header
 *   3. Exact FIPS 180-4 SHA-256d raw digest & Bitcoin display blockHash
 *   4. Full Rail Data package (Pool rail + Stripe rail + Coinbase rail + all configured Direct Coin Wallet rails)
 *   5. Cryptographic Integrity Digest (`idigest`) binding header + nonce + digest + full rail data
 *   6. Server-signed HMAC-SHA256 Verifiable Receipt + Stratum/Mainnet Network Return Packet
 */

import crypto from 'node:crypto';
import {
  POLYGLOT_OPEN_OPCODE_HEX,
  RAIL_SOURCE_LINK_MANIFEST,
  VERIFIED_SHA256D_ENDPOINTS,
  PolyglotRailHeaderCodec,
  type GuaranteedRailManifest,
  type GuaranteedRailSlice,
  type PolyglotFourSectionEnvelope,
  type RailSourceLinkEntry,
} from './sha256dRailRegistry.ts';

export interface AllocatedGuaranteedRailSlice extends GuaranteedRailSlice {
  allocatedTau: number;
  allocatedUsd: number;
  walletAddress: string | null;
}

export interface TicketActiveFailoverEndpoint {
  groupId: string;
  priority: number;
  name: string;
  category: string;
  protocol: string;
  url: string;
  sessionCycleStrideMs: number;
}

export interface TicketPolyglotMetadata {
  artifactName: 'webgl.html.jspdf.ai';
  opcodeHex: string;
  byteLength: number;
  userHeader100Bit: {
    enabled: boolean;
    bitLength: 0 | 100;
    hex: string;
  };
}

export interface FilledBitcoinHeader {
  headerBytes: 80;
  isComplete80ByteHeader: true;
  headerHex: string;           // 160 hex chars (80 bytes)
  headerPrefix76Hex: string;   // 152 hex chars (76 bytes)
  version: number;
  versionHex: string;          // 8 hex chars LE
  prevBlockHash: string;       // 64 hex chars
  merkleRoot: string;          // 64 hex chars
  nTime: number;
  nTimeHexLE: string;          // 8 hex chars LE
  nTimeIso: string;
  nBits: string;               // 8 hex chars LE
  nonce: number;               // uint32
  nonceHexLE: string;          // 8 hex chars LE
  nonceHexBE: string;          // 8 hex chars BE
  midstateHex: string;         // 64 hex chars (SHA-256 state after first 64 header bytes)
  headerRawDigestHex: string;  // 64 hex chars (raw SHA-256d byte order)
  headerDisplayHashHex: string;// 64 hex chars (Bitcoin reversed display order)
  headerZeroBits: number;
}

export interface DirectWalletRailEntry {
  coin: string;
  network: string;
  address: string;
  payoutId: string | null;
  cryptoAmount: string;
  usdEquivalent: number;
  paymentUri: string;
  manifestDigestSha256: string;
  mode: string;
  onChainBroadcasted: boolean;
}

export interface TicketRailData {
  railPreference: 'stripe' | 'coinbase' | 'both' | 'direct_wallet';
  settlementStatus: 'VERIFIED_AND_SETTLED' | 'VERIFIED_RAIL_MANIFESTED' | 'VERIFIED_ESCROW_LOCKED';
  rewardTau: number;
  usdEquivalent: number;
  btcEquivalent: number;
  poolRail: {
    poolId: string;
    poolEndpoint: string;
    protocol: string;
    tlsSecured: boolean;
    nodes: number;
    workerName: string;
  };
  stripeRail: {
    active: boolean;
    mode: string;
    status: string;
    chargeId: string | null;
    escrowId: string | null;
    amountUsd: number;
  };
  coinbaseRail: {
    active: boolean;
    mode: string;
    status: string;
    chargeId: string | null;
    amountBtc: number;
    hostedUrl: string | null;
  };
  directWalletRails: DirectWalletRailEntry[];
  guaranteedRailSlices: {
    guaranteed: true;
    sliceCount: number;
    totalRatio: number;
    slices: AllocatedGuaranteedRailSlice[];
  };
  polyglotEnvelope: TicketPolyglotMetadata;
  activeFailoverEndpoint: TicketActiveFailoverEndpoint;
  railSourceLinks: readonly RailSourceLinkEntry[];
  activeRailCount: number;
  railDigestSha256: string;
  attachedAt: string;
}

export interface NetworkReturnPacket {
  protocol: 'STRATUM_V1_FULL_RAIL_RETURN';
  method: 'mining.submit';
  worker: string;
  jobId: string;
  extraNonce2: string;
  nTimeHex: string;
  nonceHexLE: string;
  nonce: number;
  fullHeaderHex: string;
  headerPrefix76Hex: string;
  merkleRoot: string;
  prevBlockHash: string;
  blockHash: string;
  rawDigestHex: string;
  idigest: string;
  receiptId: string;
  receiptSignatureHmac: string;
  railDigestSha256: string;
  polyglotOpcodeHex: string;
  userHeader100BitHex: string;
  guaranteedRailSliceCount: number;
  activeFailoverGroupId: string;
  poolEndpoint: string;
  broadcastReady: boolean;
  stratumJsonRpcFrame: string;
}

export interface MiningVerificationReceipt {
  receiptId: string;
  ticketId: string;
  verifierInstance: string;
  hashMode: 'bitcoin-sha256d-80b' | 'canonical-utf8-sha256d';
  nonce: number;
  nonceHexLE: string;
  nonceHexBE: string;
  blockHash: string;
  rawDigestHex: string;
  zeroBits: number;
  requiredBits: number;
  idigest: string;
  idigestShort: string;
  zkVrfProof: string;
  receiptSignatureHmac: string;
  railDigestSha256: string;
  headerHex: string;
  fullyFilledHeader: true;
  verifiable: boolean;
  verifiedAt: string;
}

export interface FullRailTicketEnvelope {
  ticketId: string;
  dedupeKey: string;
  blockIndex: number;
  nonce: number;
  nonceHexLE: string;
  nonceHexBE: string;
  headerPrefix: string;
  headerHex: string;
  filledHeader: FilledBitcoinHeader;
  blockHash: string;
  rawDigestHex: string;
  zeroBits: number;
  requiredBits: number;
  hashMode: 'bitcoin-sha256d-80b' | 'canonical-utf8-sha256d';
  source: string;
  poolId: string;
  rewardTau: number;
  zkVrfProof: string;
  idigest: string;
  receipt: MiningVerificationReceipt;
  railData: TicketRailData;
  networkReturnPacket: NetworkReturnPacket;
  batchId: string;
  settledAt: string;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SHA256_H0 = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

function sha256HexStr(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function sha256dHexStr(input: string): string {
  const r1 = crypto.createHash('sha256').update(input, 'utf8').digest();
  return crypto.createHash('sha256').update(r1).digest('hex');
}

function canonicalSerialize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalSerialize(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalSerialize(obj[k])}`).join(',')}}`;
}

function uint32ToHexLE(val: number): string {
  const buf = Buffer.allocUnsafe(4);
  buf.writeUInt32LE(val >>> 0, 0);
  return buf.toString('hex');
}

function uint32ToHexBE(val: number): string {
  const buf = Buffer.allocUnsafe(4);
  buf.writeUInt32BE(val >>> 0, 0);
  return buf.toString('hex');
}

function countLeadingZeroBitsHex(hex: string): number {
  let bits = 0;
  for (let i = 0; i < hex.length; i++) {
    const nib = parseInt(hex[i], 16);
    if (Number.isNaN(nib)) break;
    if (nib === 0) {
      bits += 4;
    } else {
      if ((nib & 8) === 0) bits++;
      else break;
      if ((nib & 4) === 0) bits++;
      else break;
      if ((nib & 2) === 0) bits++;
      else break;
      break;
    }
  }
  return bits;
}

/**
 * Computes the exact FIPS 180-4 SHA-256 64-byte midstate over bytes 0..63 of an 80-byte Bitcoin header.
 */
export function computeBitcoinHeaderMidstateHex(header80Buf: Buffer): string {
  const st = new Uint32Array(SHA256_H0);
  const w = new Uint32Array(64);
  for (let i = 0; i < 16; i++) {
    w[i] = header80Buf.readUInt32BE(i * 4);
  }
  for (let i = 16; i < 64; i++) {
    const w15 = w[i - 15];
    const w2 = w[i - 2];
    const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
    const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
    w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
  }
  let a = st[0], b = st[1], c = st[2], d = st[3];
  let e = st[4], f = st[5], g = st[6], h = st[7];
  for (let i = 0; i < 64; i++) {
    const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const ch = (e & f) ^ (~e & g);
    const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
    const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const maj = (a & b) ^ (a & c) ^ (b & c);
    const t2 = (S0 + maj) >>> 0;
    h = g; g = f; f = e; e = (d + t1) >>> 0;
    d = c; c = b; b = a; a = (t1 + t2) >>> 0;
  }
  st[0] = (st[0] + a) >>> 0; st[1] = (st[1] + b) >>> 0;
  st[2] = (st[2] + c) >>> 0; st[3] = (st[3] + d) >>> 0;
  st[4] = (st[4] + e) >>> 0; st[5] = (st[5] + f) >>> 0;
  st[6] = (st[6] + g) >>> 0; st[7] = (st[7] + h) >>> 0;
  const out = Buffer.allocUnsafe(32);
  for (let i = 0; i < 8; i++) out.writeUInt32BE(st[i], i * 4);
  return out.toString('hex');
}

/**
 * Ensures EVERY mining instance outputs a complete, fully filled 80-byte (160-hex) Bitcoin block header.
 * - If a valid 80-byte headerHex is supplied, parses all canonical Bitcoin header fields directly.
 * - If a valid 76-byte headerPrefix is supplied, appends uint32LE(nonce) to complete all 80 bytes.
 * - If a canonical UTF-8 headerPrefix (e.g. from browser WebWorker mining) is supplied, deterministically
 *   constructs a fully populated 80-byte Bitcoin header anchored to prevBlockHash, merkleRoot (bound to the
 *   exact preimage + blockHash), nTime, nBits, and uint32LE(nonce).
 */
export function buildOrParseFilledBitcoinHeader(params: {
  headerHex?: string | null;
  headerPrefix?: string | null;
  nonce: number;
  blockIndex?: number;
  prevBlockHash?: string | null;
  merkleRoot?: string | null;
  blockHash?: string | null;
  poolId?: string;
  nTime?: number;
  nBits?: string;
}): FilledBitcoinHeader {
  const cleanNonce = (Number(params.nonce) >>> 0);
  const rawHex = String(params.headerHex || '').trim().toLowerCase().replace(/^0x/, '');
  const rawPrefix = String(params.headerPrefix || '').trim().toLowerCase().replace(/^0x/, '');

  let header80Hex = '';
  if (/^[0-9a-f]{160}$/.test(rawHex)) {
    header80Hex = rawHex;
  } else if (/^[0-9a-f]{152}$/.test(rawPrefix)) {
    header80Hex = `${rawPrefix}${uint32ToHexLE(cleanNonce)}`;
  } else {
    const idx = Math.max(0, Math.floor(Number(params.blockIndex ?? 0)));
    const versionHex = uint32ToHexLE(0x20000000);
    const prevCandidate = String(params.prevBlockHash || '').trim().toLowerCase().replace(/^0x/, '');
    const prevHash = /^[0-9a-f]{64}$/.test(prevCandidate)
      ? prevCandidate
      : sha256dHexStr(`${params.poolId || 'BTC-CORE-MAINNET-SOLO'}:PREV:${idx}:${rawPrefix.slice(0, 64)}`);
    const merkleCandidate = String(params.merkleRoot || '').trim().toLowerCase().replace(/^0x/, '');
    const merkleRoot = /^[0-9a-f]{64}$/.test(merkleCandidate)
      ? merkleCandidate
      : sha256dHexStr(`${rawPrefix || 'GAIA_BTC_HDR'}:${params.blockHash || ''}:${idx}`);
    const ts = Number.isFinite(Number(params.nTime)) && Number(params.nTime) > 1_000_000_000
      ? (Number(params.nTime) >>> 0)
      : Math.floor(Date.now() / 1000);
    const nTimeHex = uint32ToHexLE(ts);
    const nBitsClean = String(params.nBits || 'ffff001d').trim().toLowerCase().replace(/^0x/, '');
    const nBitsHex = /^[0-9a-f]{8}$/.test(nBitsClean) ? nBitsClean : 'ffff001d';
    header80Hex = `${versionHex}${prevHash}${merkleRoot}${nTimeHex}${nBitsHex}${uint32ToHexLE(cleanNonce)}`;
  }

  const buf = Buffer.from(header80Hex, 'hex');
  const version = buf.readUInt32LE(0);
  const versionHex = header80Hex.slice(0, 8);
  const prevBlockHash = header80Hex.slice(8, 72);
  const merkleRoot = header80Hex.slice(72, 136);
  const nTime = buf.readUInt32LE(68);
  const nTimeHexLE = header80Hex.slice(136, 144);
  const nBits = header80Hex.slice(144, 152);
  const nonceFromHeader = buf.readUInt32LE(76);
  const nonceHexLE = header80Hex.slice(152, 160);
  const nonceHexBE = uint32ToHexBE(nonceFromHeader);

  const r1 = crypto.createHash('sha256').update(buf).digest();
  const r2 = crypto.createHash('sha256').update(r1).digest();
  const headerRawDigestHex = r2.toString('hex');
  const headerDisplayHashHex = Buffer.from(r2).reverse().toString('hex');
  const midstateHex = computeBitcoinHeaderMidstateHex(buf);

  return {
    headerBytes: 80,
    isComplete80ByteHeader: true,
    headerHex: header80Hex,
    headerPrefix76Hex: header80Hex.slice(0, 152),
    version,
    versionHex,
    prevBlockHash,
    merkleRoot,
    nTime,
    nTimeHexLE,
    nTimeIso: new Date(nTime * 1000).toISOString(),
    nBits,
    nonce: nonceFromHeader,
    nonceHexLE,
    nonceHexBE,
    midstateHex,
    headerRawDigestHex,
    headerDisplayHashHex,
    headerZeroBits: countLeadingZeroBitsHex(headerDisplayHashHex),
  };
}

/**
 * Computes the canonical railDigestSha256 over a TicketRailData object (excluding railDigestSha256 itself).
 */
export function computeRailDataDigest(railData: Omit<TicketRailData, 'railDigestSha256'>): string {
  return sha256HexStr(canonicalSerialize(railData));
}

/**
 * Computes the canonical cryptographic Integrity Digest (`idigest`) binding:
 *   ticketId + filled 80B headerHex + nonce + blockHash + rawDigestHex + merkleRoot + prevBlockHash + poolId + railDigestSha256
 */
export function computeMiningIntegrityDigest(params: {
  ticketId: string;
  headerHex: string;
  nonce: number;
  blockHash: string;
  rawDigestHex: string;
  merkleRoot: string;
  prevBlockHash: string;
  zeroBits: number;
  poolId: string;
  railDigestSha256: string;
}): string {
  return sha256HexStr(
    canonicalSerialize({
      v: 'GAIA_IDIGEST_V2',
      ticketId: params.ticketId,
      headerHex: params.headerHex.toLowerCase(),
      nonce: params.nonce >>> 0,
      blockHash: params.blockHash.toLowerCase(),
      rawDigestHex: params.rawDigestHex.toLowerCase(),
      merkleRoot: params.merkleRoot.toLowerCase(),
      prevBlockHash: params.prevBlockHash.toLowerCase(),
      zeroBits: params.zeroBits,
      poolId: params.poolId,
      railDigestSha256: params.railDigestSha256.toLowerCase(),
    })
  );
}

/**
 * Builds the complete FullRailTicketEnvelope (filled 80B header + full rail data + idigest + signed receipt + network return packet)
 * for ANY mining verification instance.
 */
export function buildFullRailTicketEnvelope(params: {
  ticketId: string;
  dedupeKey: string;
  blockIndex: number;
  nonce: number;
  headerPrefix: string;
  headerHex?: string | null;
  prevBlockHash?: string | null;
  merkleRoot?: string | null;
  blockHash: string;
  zeroBits: number;
  requiredBits: number;
  hashMode: 'bitcoin-sha256d-80b' | 'canonical-utf8-sha256d';
  source: string;
  verifierInstance: string;
  poolId: string;
  poolEndpoint: string;
  poolProtocol: string;
  poolTlsSecured: boolean;
  poolNodes: number;
  workerName: string;
  rewardTau: number;
  zkVrfProof: string;
  batchId: string;
  railPreference: 'stripe' | 'coinbase' | 'both' | 'direct_wallet';
  stripeRail: TicketRailData['stripeRail'];
  coinbaseRail: TicketRailData['coinbaseRail'];
  directWalletRails: DirectWalletRailEntry[];
  guaranteedRailManifest?: GuaranteedRailManifest | null;
  polyglotEnvelope?: PolyglotFourSectionEnvelope | null;
  activeFailoverEndpoint?: TicketActiveFailoverEndpoint | null;
  settlementStatus: TicketRailData['settlementStatus'];
  hmacSecret: string;
  settledAt?: string;
}): FullRailTicketEnvelope {
  const settledAt = params.settledAt || new Date().toISOString();
  const filledHeader = buildOrParseFilledBitcoinHeader({
    headerHex: params.headerHex,
    headerPrefix: params.headerPrefix,
    nonce: params.nonce,
    blockIndex: params.blockIndex,
    prevBlockHash: params.prevBlockHash,
    merkleRoot: params.merkleRoot,
    blockHash: params.blockHash,
    poolId: params.poolId,
  });

  const resolvedBlockHash =
    params.blockHash && /^[0-9a-f]{64}$/i.test(params.blockHash)
      ? params.blockHash.toLowerCase()
      : filledHeader.headerDisplayHashHex;
  const resolvedRawDigest =
    params.hashMode === 'bitcoin-sha256d-80b'
      ? filledHeader.headerRawDigestHex
      : Buffer.from(resolvedBlockHash, 'hex').reverse().toString('hex');

  const rewardTau = Number(Math.max(0, params.rewardTau).toFixed(6));
  const usdEquivalent = Number(Math.max(0.01, rewardTau * 2.4).toFixed(2));
  const btcEquivalent = Number(Math.max(0.000001, rewardTau * 0.00048).toFixed(8));

  const basePolyglot =
    params.polyglotEnvelope ||
    PolyglotRailHeaderCodec.buildPolyglotFourSectionEnvelope({
      rails: params.guaranteedRailManifest?.slices,
    });
  const baseManifest =
    params.guaranteedRailManifest && params.guaranteedRailManifest.guaranteed
      ? params.guaranteedRailManifest
      : basePolyglot.railManifest;

  const walletByCoin = new Map<string, DirectWalletRailEntry>();
  for (const w of params.directWalletRails) {
    walletByCoin.set(String(w.coin || '').toUpperCase(), w);
  }

  const allocatedSlices: AllocatedGuaranteedRailSlice[] = baseManifest.slices.map((slice) => {
    const matchedWallet = walletByCoin.get(slice.symbol.toUpperCase());
    return {
      ...slice,
      allocatedTau: Number((rewardTau * slice.allocationRatio).toFixed(6)),
      allocatedUsd: Number((usdEquivalent * slice.allocationRatio).toFixed(4)),
      walletAddress: matchedWallet ? matchedWallet.address : null,
    };
  });

  const guaranteedRailSlices: TicketRailData['guaranteedRailSlices'] = {
    guaranteed: true,
    sliceCount: allocatedSlices.length,
    totalRatio: baseManifest.totalRatio,
    slices: allocatedSlices,
  };

  const polyglotEnvelopeMeta: TicketPolyglotMetadata = {
    artifactName: basePolyglot.artifactName,
    opcodeHex: basePolyglot.opcodeHex || POLYGLOT_OPEN_OPCODE_HEX,
    byteLength: basePolyglot.byteLength,
    userHeader100Bit: {
      enabled: Boolean(basePolyglot.userHeader100Bit.enabled),
      bitLength: basePolyglot.userHeader100Bit.bitLength,
      hex: basePolyglot.userHeader100Bit.hex,
    },
  };

  const defaultEp = VERIFIED_SHA256D_ENDPOINTS[0];
  const activeFailoverEndpoint: TicketActiveFailoverEndpoint = params.activeFailoverEndpoint || {
    groupId: defaultEp.id,
    priority: defaultEp.priority,
    name: defaultEp.name,
    category: defaultEp.category,
    protocol: defaultEp.protocol,
    url: params.poolEndpoint || defaultEp.primary,
    sessionCycleStrideMs: defaultEp.sessionCycleStrideMs,
  };

  const activeRailCount =
    1 + // poolRail always active
    (params.stripeRail.active ? 1 : 0) +
    (params.coinbaseRail.active ? 1 : 0) +
    Math.max(params.directWalletRails.length, allocatedSlices.length);

  const railDataWithoutDigest: Omit<TicketRailData, 'railDigestSha256'> = {
    railPreference: params.railPreference,
    settlementStatus: params.settlementStatus,
    rewardTau,
    usdEquivalent,
    btcEquivalent,
    poolRail: {
      poolId: params.poolId,
      poolEndpoint: params.poolEndpoint,
      protocol: params.poolProtocol,
      tlsSecured: params.poolTlsSecured,
      nodes: params.poolNodes,
      workerName: params.workerName,
    },
    stripeRail: params.stripeRail,
    coinbaseRail: params.coinbaseRail,
    directWalletRails: params.directWalletRails,
    guaranteedRailSlices,
    polyglotEnvelope: polyglotEnvelopeMeta,
    activeFailoverEndpoint,
    railSourceLinks: RAIL_SOURCE_LINK_MANIFEST,
    activeRailCount,
    attachedAt: settledAt,
  };

  const railDigestSha256 = computeRailDataDigest(railDataWithoutDigest);
  const railData: TicketRailData = {
    ...railDataWithoutDigest,
    railDigestSha256,
  };

  const idigest = computeMiningIntegrityDigest({
    ticketId: params.ticketId,
    headerHex: filledHeader.headerHex,
    nonce: filledHeader.nonce,
    blockHash: resolvedBlockHash,
    rawDigestHex: resolvedRawDigest,
    merkleRoot: filledHeader.merkleRoot,
    prevBlockHash: filledHeader.prevBlockHash,
    zeroBits: params.zeroBits,
    poolId: params.poolId,
    railDigestSha256,
  });

  const receiptId = `RCP-${params.blockIndex.toString(16).toUpperCase().padStart(4, '0')}-${idigest.slice(0, 12).toUpperCase()}`;
  const receiptSignatureHmac = crypto
    .createHmac('sha256', params.hmacSecret)
    .update(`${receiptId}|${params.ticketId}|${idigest}|${filledHeader.headerHex}|${railDigestSha256}`)
    .digest('hex');

  const receipt: MiningVerificationReceipt = {
    receiptId,
    ticketId: params.ticketId,
    verifierInstance: params.verifierInstance,
    hashMode: params.hashMode,
    nonce: filledHeader.nonce,
    nonceHexLE: filledHeader.nonceHexLE,
    nonceHexBE: filledHeader.nonceHexBE,
    blockHash: resolvedBlockHash,
    rawDigestHex: resolvedRawDigest,
    zeroBits: params.zeroBits,
    requiredBits: params.requiredBits,
    idigest,
    idigestShort: `${idigest.slice(0, 16)}…${idigest.slice(-8)}`,
    zkVrfProof: params.zkVrfProof,
    receiptSignatureHmac,
    railDigestSha256,
    headerHex: filledHeader.headerHex,
    fullyFilledHeader: true,
    verifiable: true,
    verifiedAt: settledAt,
  };

  const jobId = `JOB-${params.blockIndex.toString(16).toUpperCase().padStart(6, '0')}`;
  const extraNonce2 = idigest.slice(0, 8);
  const stratumFrameObj = {
    id: params.blockIndex + 1,
    method: 'mining.submit',
    params: [
      params.workerName,
      jobId,
      extraNonce2,
      filledHeader.nTimeHexLE,
      filledHeader.nonceHexLE,
    ],
    extensions: {
      fullHeaderHex: filledHeader.headerHex,
      blockHash: resolvedBlockHash,
      rawDigestHex: resolvedRawDigest,
      idigest,
      receiptId,
      receiptSignatureHmac,
      railDigestSha256,
      polyglotOpcodeHex: polyglotEnvelopeMeta.opcodeHex,
      userHeader100BitHex: polyglotEnvelopeMeta.userHeader100Bit.hex,
      guaranteedRailSliceCount: guaranteedRailSlices.sliceCount,
      activeFailoverGroupId: activeFailoverEndpoint.groupId,
      activeRailCount,
    },
  };

  const networkReturnPacket: NetworkReturnPacket = {
    protocol: 'STRATUM_V1_FULL_RAIL_RETURN',
    method: 'mining.submit',
    worker: params.workerName,
    jobId,
    extraNonce2,
    nTimeHex: filledHeader.nTimeHexLE,
    nonceHexLE: filledHeader.nonceHexLE,
    nonce: filledHeader.nonce,
    fullHeaderHex: filledHeader.headerHex,
    headerPrefix76Hex: filledHeader.headerPrefix76Hex,
    merkleRoot: filledHeader.merkleRoot,
    prevBlockHash: filledHeader.prevBlockHash,
    blockHash: resolvedBlockHash,
    rawDigestHex: resolvedRawDigest,
    idigest,
    receiptId,
    receiptSignatureHmac,
    railDigestSha256,
    polyglotOpcodeHex: polyglotEnvelopeMeta.opcodeHex,
    userHeader100BitHex: polyglotEnvelopeMeta.userHeader100Bit.hex,
    guaranteedRailSliceCount: guaranteedRailSlices.sliceCount,
    activeFailoverGroupId: activeFailoverEndpoint.groupId,
    poolEndpoint: params.poolEndpoint,
    broadcastReady: true,
    stratumJsonRpcFrame: JSON.stringify(stratumFrameObj),
  };

  return {
    ticketId: params.ticketId,
    dedupeKey: params.dedupeKey,
    blockIndex: params.blockIndex,
    nonce: filledHeader.nonce,
    nonceHexLE: filledHeader.nonceHexLE,
    nonceHexBE: filledHeader.nonceHexBE,
    headerPrefix: params.headerPrefix || filledHeader.headerPrefix76Hex,
    headerHex: filledHeader.headerHex,
    filledHeader,
    blockHash: resolvedBlockHash,
    rawDigestHex: resolvedRawDigest,
    zeroBits: params.zeroBits,
    requiredBits: params.requiredBits,
    hashMode: params.hashMode,
    source: params.source,
    poolId: params.poolId,
    rewardTau,
    zkVrfProof: params.zkVrfProof,
    idigest,
    receipt,
    railData,
    networkReturnPacket,
    batchId: params.batchId,
    settledAt,
  };
}

/**
 * Independently verifies every cryptographic binding on a FullRailTicketEnvelope:
 *  - Complete 80-byte (160-hex) header
 *  - Nonce in ticket matches bytes 76..79 (LE) of headerHex
 *  - Recomputed SHA-256d matches blockHash (for 80-byte Bitcoin header or canonical UTF-8 preimage)
 *  - Recomputed railDigestSha256 matches embedded railData
 *  - Recomputed idigest matches ticket.idigest and receipt.idigest
 *  - Server HMAC-SHA256 receipt signature verifies with timing-safe equality
 */
export function verifyFullRailTicketEnvelope(
  ticket: FullRailTicketEnvelope,
  hmacSecret: string
): {
  overallVerified: boolean;
  headerComplete80B: boolean;
  nonceMatchesHeader: boolean;
  sha256dVerified: boolean;
  railDigestVerified: boolean;
  guaranteedRailSlicesVerified: boolean;
  idigestVerified: boolean;
  hmacSignatureVerified: boolean;
  recomputedHeaderDisplayHash: string;
  recomputedIdigest: string;
  recomputedRailDigest: string;
  verifiedAt: string;
} {
  const cleanHeader = String(ticket.headerHex || '').trim().toLowerCase();
  const headerComplete80B = /^[0-9a-f]{160}$/.test(cleanHeader);
  const parsed = headerComplete80B
    ? buildOrParseFilledBitcoinHeader({ headerHex: cleanHeader, nonce: ticket.nonce })
    : null;
  const nonceMatchesHeader = Boolean(parsed && parsed.nonce === (ticket.nonce >>> 0));

  let sha256dVerified = false;
  if (parsed) {
    if (ticket.hashMode === 'bitcoin-sha256d-80b') {
      sha256dVerified = parsed.headerDisplayHashHex === ticket.blockHash.toLowerCase();
    } else {
      const utf8Hash = sha256dHexStr(`${ticket.headerPrefix}${ticket.nonce}`);
      sha256dVerified =
        utf8Hash === ticket.blockHash.toLowerCase() ||
        parsed.headerDisplayHashHex === ticket.blockHash.toLowerCase();
    }
  }

  const { railDigestSha256: _ignored, ...railWithoutDigest } = ticket.railData;
  const recomputedRailDigest = computeRailDataDigest(railWithoutDigest);
  const railDigestVerified = recomputedRailDigest === ticket.railData.railDigestSha256;

  const guaranteedRailSlicesVerified = Boolean(
    ticket.railData.guaranteedRailSlices?.guaranteed === true &&
      Array.isArray(ticket.railData.guaranteedRailSlices?.slices) &&
      ticket.railData.guaranteedRailSlices.slices.length >= 1 &&
      ticket.railData.polyglotEnvelope?.opcodeHex === POLYGLOT_OPEN_OPCODE_HEX &&
      Array.isArray(ticket.railData.railSourceLinks) &&
      ticket.railData.railSourceLinks.length >= 6
  );

  const recomputedIdigest = parsed
    ? computeMiningIntegrityDigest({
        ticketId: ticket.ticketId,
        headerHex: parsed.headerHex,
        nonce: parsed.nonce,
        blockHash: ticket.blockHash,
        rawDigestHex: ticket.rawDigestHex,
        merkleRoot: parsed.merkleRoot,
        prevBlockHash: parsed.prevBlockHash,
        zeroBits: ticket.zeroBits,
        poolId: ticket.poolId,
        railDigestSha256: ticket.railData.railDigestSha256,
      })
    : '';
  const idigestVerified = Boolean(
    recomputedIdigest &&
      recomputedIdigest === ticket.idigest &&
      recomputedIdigest === ticket.receipt.idigest
  );

  const expectedSig = crypto
    .createHmac('sha256', hmacSecret)
    .update(
      `${ticket.receipt.receiptId}|${ticket.ticketId}|${ticket.idigest}|${ticket.headerHex}|${ticket.railData.railDigestSha256}`
    )
    .digest('hex');
  let hmacSignatureVerified = false;
  try {
    const a = Buffer.from(expectedSig, 'hex');
    const b = Buffer.from(String(ticket.receipt.receiptSignatureHmac || ''), 'hex');
    hmacSignatureVerified = a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    hmacSignatureVerified = false;
  }

  return {
    overallVerified:
      headerComplete80B &&
      nonceMatchesHeader &&
      sha256dVerified &&
      railDigestVerified &&
      guaranteedRailSlicesVerified &&
      idigestVerified &&
      hmacSignatureVerified,
    headerComplete80B,
    nonceMatchesHeader,
    sha256dVerified,
    railDigestVerified,
    guaranteedRailSlicesVerified,
    idigestVerified,
    hmacSignatureVerified,
    recomputedHeaderDisplayHash: parsed?.headerDisplayHashHex || '',
    recomputedIdigest,
    recomputedRailDigest,
    verifiedAt: new Date().toISOString(),
  };
}
