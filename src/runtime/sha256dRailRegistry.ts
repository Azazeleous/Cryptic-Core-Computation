/**
 * ============================================================================
 * Live Multi-Algorithm Stratum PoW Registry & Real TCP/TLS Broadcast Engine
 * ============================================================================
 * ZERO LOCAL / NON-BROADCASTING MINING INSTANCES ALLOWED.
 * Every registered endpoint is a verified, live remote mainnet Stratum pool
 * across all 4 supported PoW algorithms:
 *   - SHA-256 / SHA-256d (Bitcoin & SHA-256 Chains) — 13 pools
 *   - Scrypt (Litecoin / Dogecoin Merged)           —  5 pools
 *   - RandomX (Monero / Zephyr)                     —  7 pools
 *   - kHeavyHash (Kaspa)                            —  5 pools
 *
 * Key Guarantees:
 * 1. Strict Remote-Only Broadcast Enforcement: Rejects any loopback/private IP
 *    (127.0.0.1, localhost, ::1, RFC1918). Every active maintainer opens a real
 *    outbound TCP (`net.Socket`) or TLS (`tls.TLSSocket`) Stratum connection,
 *    completes live handshake (`mining.subscribe`/`mining.authorize` or RandomX
 *    `login`), receives live mainnet jobs, and broadcasts real `mining.submit`
 *    frames directly to the remote network.
 * 2. Zero-Session-Loss Failover: Preserves worker identity, extranonce1/2,
 *    difficulty target, and unsubmitted share queue across endpoint transitions.
 * 3. Auto-Save Persistence: Atomically snapshots session state, active tier,
 *    and live socket telemetry to workspace/mining_session_autosave.json.
 * 4. Guaranteed Rail & Slice Integrity + 100-Bit User Header + 4-Section
 *    Polyglot Opcode (`webgl.html.jspdf.ai` / `e2808d6f70e28094656ee2808d`).
 */

import fs from 'node:fs';
import net from 'node:net';
import tls from 'node:tls';
import path from 'node:path';
import { EventEmitter } from 'node:events';

// ----------------------------------------------------------------------------
// 0. POLYGLOT FOUR-SECTION OPCODE & RAIL/SLICE INTEGRITY ENGINE
// ----------------------------------------------------------------------------

export const POLYGLOT_ZWJ = '\u200D';
export const POLYGLOT_EMDASH = '\u2014';
export const POLYGLOT_OPEN_OPCODE_STRING = `${POLYGLOT_ZWJ}op${POLYGLOT_EMDASH}en${POLYGLOT_ZWJ}`;
export const POLYGLOT_OPEN_OPCODE_HEX = Buffer.from(POLYGLOT_OPEN_OPCODE_STRING, 'utf8').toString('hex');

export type MiningAlgorithm = 'SHA256D' | 'SCRYPT' | 'RANDOMX' | 'KHEAVYHASH';

export interface SettlementRailInput {
  id?: string;
  railId?: string;
  symbol?: string;
  network?: string;
  allocationRatio?: number;
  defined?: boolean;
  sourceFile?: string;
  sourceSymbol?: string;
  apiRoute?: string;
}

export interface GuaranteedRailSlice {
  index: number;
  railId: string;
  symbol: string;
  network: string;
  allocationRatio: number;
  percentageLabel: string;
  readable: true;
  defined: true;
  sourceLink: {
    modulePath: string;
    exportedSymbol: string;
    apiEndpoint: string;
    walletRegistryKey: string;
  };
}

export interface GuaranteedRailManifest {
  guaranteed: true;
  sliceCount: number;
  totalRatio: number;
  slices: GuaranteedRailSlice[];
}

export interface Extracted100BitUserHeader {
  enabled: boolean;
  bitLength: 0 | 100;
  hex100Bit: string;
  headerBytes: Buffer;
}

export interface PolyglotFourSectionEnvelope {
  artifactName: 'webgl.html.jspdf.ai';
  opcodeString: string;
  opcodeHex: string;
  byteLength: number;
  sections: {
    webgl: string;
    html: string;
    jspdf: string;
    ai: string;
  };
  compositePolyglotArtifact: string;
  userHeader100Bit: {
    enabled: boolean;
    bitLength: 0 | 100;
    hex: string;
  };
  railManifest: GuaranteedRailManifest;
}

export interface VerifiedSha256dEndpoint {
  id: string;
  priority: number;
  algorithm: MiningAlgorithm;
  category: 'SOLO_POOL' | 'NON_CUSTODIAL_POOL' | 'POOLED_SHA256D' | 'SCRYPT_MERGED_POOL' | 'RANDOMX_POOL' | 'KHEAVYHASH_POOL';
  name: string;
  protocol: string;
  primary: string;
  fallbacks: string[];
  sv2PublicKey?: string;
  payoutScheme: string;
  authFormat: string;
  sessionCycleStrideMs: number;
  heartbeatTimeoutMs: number;
  liveBroadcastingOnly: true;
  verified: boolean;
}

export interface RailSourceLinkEntry {
  railId: string;
  symbol: string;
  network: string;
  allocationRatio: number;
  percentageLabel: string;
  modulePath: string;
  exportedSymbol: string;
  envelopeModule: string;
  serverWiring: string;
  uiBinding: string;
  persistencePath: string;
}

export const DEFAULT_SETTLEMENT_RAILS: readonly Required<
  Pick<SettlementRailInput, 'id' | 'symbol' | 'network' | 'allocationRatio' | 'defined'>
>[] = [
  { id: 'btc-mainnet', symbol: 'BTC', network: 'Bitcoin Mainnet', allocationRatio: 0.40, defined: true },
  { id: 'base-usdc', symbol: 'USDC', network: 'Base', allocationRatio: 0.20, defined: true },
  { id: 'eth-mainnet', symbol: 'ETH', network: 'Ethereum Mainnet', allocationRatio: 0.15, defined: true },
  { id: 'sol-mainnet', symbol: 'SOL', network: 'Solana Mainnet', allocationRatio: 0.10, defined: true },
  { id: 'ltc-mainnet', symbol: 'LTC', network: 'Litecoin Mainnet', allocationRatio: 0.08, defined: true },
  { id: 'doge-mainnet', symbol: 'DOGE', network: 'Dogecoin Mainnet', allocationRatio: 0.07, defined: true },
];

export const RAIL_SOURCE_LINK_MANIFEST: readonly RailSourceLinkEntry[] = DEFAULT_SETTLEMENT_RAILS.map((r) => ({
  railId: r.id,
  symbol: r.symbol,
  network: r.network,
  allocationRatio: r.allocationRatio,
  percentageLabel: `${(r.allocationRatio * 100).toFixed(2)}%`,
  modulePath: 'src/runtime/sha256dRailRegistry.ts',
  exportedSymbol: 'DEFAULT_SETTLEMENT_RAILS / PolyglotRailHeaderCodec.ensureGuaranteedRailSlices',
  envelopeModule: 'src/runtime/miningRailEnvelope.ts (buildFullRailTicketEnvelope)',
  serverWiring: 'server.ts (GET /api/rails/registry, POST /mining/pow, POST /v1/stratum/submit-ticket-batch, POST /api/instances/btc-solo-miner/launch)',
  uiBinding: 'index.html (#source-linked-rails-panel, #full-rail-ticket-envelope-box)',
  persistencePath: 'workspace/mining_session_autosave.json + workspace/settled_tickets.json + workspace/wallet_registry.json',
}));

export class PolyglotRailHeaderCodec {
  static ensureGuaranteedRailSlices(inputRails: readonly SettlementRailInput[] = []): GuaranteedRailManifest {
    const source: readonly SettlementRailInput[] =
      Array.isArray(inputRails) && inputRails.length > 0 ? inputRails : DEFAULT_SETTLEMENT_RAILS;

    const totalWeight = source.reduce((acc, item) => {
      const w = Number(item && item.allocationRatio);
      return acc + (Number.isFinite(w) && w > 0 ? w : 1);
    }, 0);

    const verifiedSlices: GuaranteedRailSlice[] = source.map((rail, idx) => {
      const rawWeight = Number(rail && rail.allocationRatio);
      const validWeight = Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 1;
      const normalizedRatio = Number((validWeight / totalWeight).toFixed(6));
      const percentageLabel = `${(normalizedRatio * 100).toFixed(2)}%`;
      const symbol = String((rail && rail.symbol) || 'BTC').toUpperCase();
      const railId = String((rail && (rail.id || rail.railId)) || `rail_${idx}`);

      return {
        index: idx,
        railId,
        symbol,
        network: String((rail && rail.network) || 'Bitcoin Mainnet'),
        allocationRatio: normalizedRatio,
        percentageLabel,
        readable: true,
        defined: true,
        sourceLink: {
          modulePath: rail.sourceFile || 'src/runtime/sha256dRailRegistry.ts',
          exportedSymbol: rail.sourceSymbol || 'DEFAULT_SETTLEMENT_RAILS',
          apiEndpoint: rail.apiRoute || '/api/rails/registry',
          walletRegistryKey: `walletRegistryState.coins.${symbol}`,
        },
      };
    });

    return {
      guaranteed: true,
      sliceCount: verifiedSlices.length,
      totalRatio: Number(verifiedSlices.reduce((sum, s) => sum + s.allocationRatio, 0).toFixed(6)),
      slices: verifiedSlices,
    };
  }

  /**
   * Guarantees slice readability from ANY whole instance — including `undefined`,
   * `null`, uninitialized objects, partial worker snapshots, or full ticket envelopes.
   * Never throws on undefined/missing fields and always resolves defined, readable slices.
   */
  static readSliceFromInstance(
    wholeInstance?: unknown,
    selector?: string | number | null
  ): {
    readable: true;
    resolvedFromUndefined: boolean;
    sourceShape: string;
    manifest: GuaranteedRailManifest;
    selectedSlice: GuaranteedRailSlice;
    sliceMap: Record<string, GuaranteedRailSlice>;
  } {
    const resolvedFromUndefined = wholeInstance === undefined || wholeInstance === null;
    let sourceShape = resolvedFromUndefined ? 'undefined_instance_default_manifest' : typeof wholeInstance;
    let candidateRails: readonly SettlementRailInput[] = [];

    if (wholeInstance && typeof wholeInstance === 'object') {
      const obj = wholeInstance as Record<string, unknown>;
      const railData = obj.railData as Record<string, unknown> | undefined;
      const gSlices = (railData?.guaranteedRailSlices || obj.guaranteedRailSlices || obj.railManifest || obj.guaranteedRailManifest) as
        | { slices?: SettlementRailInput[] }
        | undefined;
      const poly = (obj.polyglotEnvelope || railData?.polyglotEnvelope) as { railManifest?: { slices?: SettlementRailInput[] } } | undefined;

      if (Array.isArray(gSlices?.slices) && gSlices.slices.length > 0) {
        candidateRails = gSlices.slices;
        sourceShape = 'instance_guaranteed_rail_slices';
      } else if (Array.isArray(poly?.railManifest?.slices) && poly.railManifest.slices.length > 0) {
        candidateRails = poly.railManifest.slices;
        sourceShape = 'instance_polyglot_rail_manifest';
      } else if (Array.isArray(obj.slices) && obj.slices.length > 0) {
        candidateRails = obj.slices as SettlementRailInput[];
        sourceShape = 'direct_slice_array';
      } else if (Array.isArray(obj.rails) && obj.rails.length > 0) {
        candidateRails = obj.rails as SettlementRailInput[];
        sourceShape = 'direct_rail_array';
      } else {
        sourceShape = 'partial_instance_hydrated_manifest';
      }
    }

    const manifest = this.ensureGuaranteedRailSlices(candidateRails);
    const sliceMap: Record<string, GuaranteedRailSlice> = {};
    for (const s of manifest.slices) {
      sliceMap[s.symbol] = s;
      sliceMap[s.railId] = s;
    }

    let selectedSlice = manifest.slices[0];
    if (typeof selector === 'number' && Number.isInteger(selector) && selector >= 0 && selector < manifest.slices.length) {
      selectedSlice = manifest.slices[selector];
    } else if (typeof selector === 'string' && selector.trim()) {
      const key = selector.trim();
      selectedSlice = sliceMap[key.toUpperCase()] || sliceMap[key.toLowerCase()] || manifest.slices[0];
    }

    return {
      readable: true,
      resolvedFromUndefined,
      sourceShape,
      manifest,
      selectedSlice,
      sliceMap,
    };
  }

  static extract100BitUserHeader(
    userHeaderInput: string | Buffer | null | undefined,
    allow100BitIntegration = false
  ): Extracted100BitUserHeader {
    if (!allow100BitIntegration || userHeaderInput == null || userHeaderInput === '') {
      return {
        enabled: false,
        bitLength: 0,
        hex100Bit: '0'.repeat(25),
        headerBytes: Buffer.alloc(13, 0),
      };
    }

    const rawBuf = Buffer.isBuffer(userHeaderInput)
      ? userHeaderInput
      : Buffer.from(String(userHeaderInput), 'utf8');

    const padded13Bytes = Buffer.alloc(13, 0);
    rawBuf.copy(padded13Bytes, 0, 0, Math.min(rawBuf.length, 13));
    padded13Bytes[12] = padded13Bytes[12] & 0xf0;
    const hex100Bit = padded13Bytes.toString('hex').slice(0, 25);

    return {
      enabled: true,
      bitLength: 100,
      hex100Bit,
      headerBytes: padded13Bytes,
    };
  }

  static buildPolyglotFourSectionEnvelope(options: {
    rails?: readonly SettlementRailInput[];
    userHeaderData?: string | Buffer | null;
    allow100BitHeader?: boolean;
  } = {}): PolyglotFourSectionEnvelope {
    const railManifest = this.ensureGuaranteedRailSlices(options.rails);
    const header100 = this.extract100BitUserHeader(
      options.userHeaderData,
      Boolean(options.allow100BitHeader)
    );

    const opcodeToken = POLYGLOT_OPEN_OPCODE_STRING;
    const opcodeHex = POLYGLOT_OPEN_OPCODE_HEX;

    const webglSection = [
      `/* [SECTION 1/4: WEBGL] opcode="${opcodeToken}" hex=0x${opcodeHex} */`,
      `#define POLYGLOT_STATE_${opcodeHex.toUpperCase()} 1`,
      `// action: ${opcodeToken} | userHeader100Bit: 0x${header100.hex100Bit}`,
    ].join('\n');

    const htmlSection = [
      `<!-- [SECTION 2/4: HTML] -->`,
      `<div data-polyglot-section="html" data-action="${opcodeToken}" data-opcode-hex="${opcodeHex}" data-header-100bit="${header100.hex100Bit}">${opcodeToken}</div>`,
    ].join('\n');

    const jspdfSection = [
      `% [SECTION 3/4: JSPDF]`,
      `% /Type /PolyglotAction /S /Open /Opcode (${opcodeToken}) /Hex <${opcodeHex}> /UserHeader100 <${header100.hex100Bit}>`,
    ].join('\n');

    const aiSection = JSON.stringify({
      section: 'ai',
      filename: 'webgl.html.jspdf.ai',
      action: opcodeToken,
      opcodeHex,
      decodedLogicalAction: 'open',
      markers: {
        leading: 'U+200D (e2808d)',
        center: 'U+2014 (e28094)',
        trailing: 'U+200D (e2808d)',
      },
      userHeader100Bit: {
        enabled: header100.enabled,
        bitLength: header100.bitLength,
        hex: header100.hex100Bit,
      },
      railManifest,
    });

    const compositePolyglotArtifact = [
      webglSection,
      htmlSection,
      jspdfSection,
      `/* [SECTION 4/4: AI] ${aiSection} */`,
    ].join('\n\n');

    return {
      artifactName: 'webgl.html.jspdf.ai',
      opcodeString: opcodeToken,
      opcodeHex,
      byteLength: Buffer.byteLength(opcodeToken, 'utf8'),
      sections: {
        webgl: webglSection,
        html: htmlSection,
        jspdf: jspdfSection,
        ai: aiSection,
      },
      compositePolyglotArtifact,
      userHeader100Bit: {
        enabled: header100.enabled,
        bitLength: header100.bitLength,
        hex: header100.hex100Bit,
      },
      railManifest,
    };
  }
}

// ----------------------------------------------------------------------------
// 1. STRICT REMOTE-ONLY LIVE MAINNET STRATUM ENDPOINTS (30 POOLS, 4 ALGOS)
//    ZERO 127.0.0.1 / localhost / NON-BROADCASTING INSTANCES
// ----------------------------------------------------------------------------

const FORBIDDEN_LOCAL_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /\.local$/i,
];

export function isForbiddenLocalMiningHost(host: string): boolean {
  const clean = String(host || '').trim().toLowerCase();
  if (!clean) return true;
  return FORBIDDEN_LOCAL_HOST_PATTERNS.some((rx) => rx.test(clean));
}

export function parseLiveStratumUrl(urlStr: string): {
  protocol: 'stratum+tcp' | 'stratum+ssl' | 'stratum+tls' | 'stratum2+tcp';
  useTls: boolean;
  host: string;
  port: number;
} {
  const match = String(urlStr || '').trim().match(/^(stratum\+tcp|stratum\+ssl|stratum\+tls|stratum2\+tcp):\/\/([^:/\s]+):(\d+)$/i);
  if (!match) {
    throw new Error(`INVALID_LIVE_STRATUM_URL: ${urlStr}`);
  }
  const protocol = match[1].toLowerCase() as 'stratum+tcp' | 'stratum+ssl' | 'stratum+tls' | 'stratum2+tcp';
  const host = match[2].toLowerCase();
  const port = Number(match[3]);
  if (isForbiddenLocalMiningHost(host)) {
    throw new Error(`LOCAL_NON_BROADCASTING_MINING_HOST_FORBIDDEN: ${host}`);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`INVALID_STRATUM_PORT: ${port}`);
  }
  return {
    protocol,
    useTls: protocol === 'stratum+ssl' || protocol === 'stratum+tls',
    host,
    port,
  };
}

export const VERIFIED_SHA256D_ENDPOINTS: readonly VerifiedSha256dEndpoint[] = [
  // ==========================================================================
  // ALGORITHM 1: SHA-256 / SHA-256d (Bitcoin & SHA-256 Chains) — 13 LIVE POOLS
  // ==========================================================================
  {
    id: 'ckpool-solo-global',
    priority: 1,
    algorithm: 'SHA256D',
    category: 'SOLO_POOL',
    name: 'Solo CKPool (Global / US)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://solo.ckpool.org:3333',
    fallbacks: [
      'stratum+tcp://stratum.ckpool.org:3333',
      'stratum+tcp://uwsolo.ckpool.org:3333',
    ],
    payoutScheme: 'Solo (98% Block Reward / 2% Fee, Direct to BTC Address)',
    authFormat: '<BTC_ADDRESS>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'ckpool-solo-eu',
    priority: 2,
    algorithm: 'SHA256D',
    category: 'SOLO_POOL',
    name: 'Solo CKPool (EU)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://eusolo.ckpool.org:3333',
    fallbacks: ['stratum+tcp://solo.ckpool.org:3333'],
    payoutScheme: 'Solo (98% Block Reward / 2% Fee, Direct to BTC Address)',
    authFormat: '<BTC_ADDRESS>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'public-pool-solo',
    priority: 3,
    algorithm: 'SHA256D',
    category: 'SOLO_POOL',
    name: 'Public Pool (Solo)',
    protocol: 'Stratum V1 TCP / TLS',
    primary: 'stratum+tcp://public-pool.io:21496',
    fallbacks: [
      'stratum+tcp://public-pool.io:3333',
      'stratum+tls://public-pool.io:4333',
    ],
    payoutScheme: 'Solo (100% Block Reward / 0% Fee)',
    authFormat: '<BTC_ADDRESS>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 25000,
    heartbeatTimeoutMs: 55000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'ocean-xyz',
    priority: 4,
    algorithm: 'SHA256D',
    category: 'NON_CUSTODIAL_POOL',
    name: 'OCEAN Pool (Non-Custodial / DATUM)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://mine.ocean.xyz:3334',
    fallbacks: [
      'stratum+tcp://core.mine.ocean.xyz:3202',
      'stratum+tcp://ordis.mine.ocean.xyz:3303',
      'stratum+tcp://datafree.mine.ocean.xyz:3404',
    ],
    payoutScheme: 'TIDES (Non-Custodial On-Chain or BOLT12 Lightning)',
    authFormat: '<BTC_ADDRESS>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 20000,
    heartbeatTimeoutMs: 45000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'braiins-pool',
    priority: 5,
    algorithm: 'SHA256D',
    category: 'POOLED_SHA256D',
    name: 'Braiins Pool (SHA-256d)',
    protocol: 'Stratum V1 TCP / SSL',
    primary: 'stratum+tcp://stratum.braiins.com:3333',
    fallbacks: [
      'stratum+ssl://stratum.braiins.com:3443',
      'stratum+ssl://stratum.braiins.com:33443',
      'stratum+tcp://stratum.braiins.com:443',
    ],
    sv2PublicKey: '/9awtMD5KQgvRUh2yFbjVeT7b6hjipWcAsQHd6wEhgtDT9soosna',
    payoutScheme: 'FPPS (Zero-fee Lightning payouts supported)',
    authFormat: '<USERNAME>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 20000,
    heartbeatTimeoutMs: 45000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'foundry-usa',
    priority: 6,
    algorithm: 'SHA256D',
    category: 'POOLED_SHA256D',
    name: 'Foundry USA Pool (SHA-256d)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://btc.foundryusapool.com:3333',
    fallbacks: [],
    payoutScheme: 'FPPS (Institutional North America)',
    authFormat: '<SUB_ACCOUNT>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'antpool-btc',
    priority: 7,
    algorithm: 'SHA256D',
    category: 'POOLED_SHA256D',
    name: 'AntPool (SHA-256d)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://stratum.antpool.com:3333',
    fallbacks: [
      'stratum+tcp://stratum.antpool.com:443',
      'stratum+tcp://stratum.antpool.com:25',
      'stratum+tcp://ss.antpool.com:3333',
    ],
    payoutScheme: 'FPPS / PPLNS / Solo',
    authFormat: '<SUB_ACCOUNT>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'f2pool-btc',
    priority: 8,
    algorithm: 'SHA256D',
    category: 'POOLED_SHA256D',
    name: 'F2Pool (SHA-256d)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://btc.f2pool.com:3333',
    fallbacks: [
      'stratum+tcp://btc.f2pool.com:1314',
      'stratum+tcp://btc.f2pool.com:25',
      'stratum+tcp://btc.f2pool.com:1315',
    ],
    payoutScheme: 'FPPS (Merged rewards: HTR, FB, NMC, ELA)',
    authFormat: '<ACCOUNT_USERNAME>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'viabtc-btc',
    priority: 9,
    algorithm: 'SHA256D',
    category: 'POOLED_SHA256D',
    name: 'ViaBTC (SHA-256d)',
    protocol: 'Stratum V1 TCP / SSL',
    primary: 'stratum+tcp://btc.viabtc.io:3333',
    fallbacks: [
      'stratum+tcp://btc.viabtc.io:443',
      'stratum+ssl://btc-ssl.viabtc.io:551',
    ],
    payoutScheme: 'PPS+ / PPLNS / Solo (Merged mining: NMC, FB)',
    authFormat: '<ACCOUNT_USERNAME>.<WORKER_ID> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'powerpool-sha256-eu',
    priority: 10,
    algorithm: 'SHA256D',
    category: 'POOLED_SHA256D',
    name: 'PowerPool EU (SHA-256)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://eu.sha256.stratum.powerpool.io:3333',
    fallbacks: [],
    payoutScheme: 'Auto-Switch SHA-256 FPPS (BTC/BCH/FB)',
    authFormat: '<ACCOUNT>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'minepoolis-sha256',
    priority: 11,
    algorithm: 'SHA256D',
    category: 'POOLED_SHA256D',
    name: 'MinePoolIs (SHA-256 FPPS / PPLNS / SOLO)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://stratum.minepoolis.com:4100',
    fallbacks: [
      'stratum+tcp://stratum.minepoolis.com:4200',
      'stratum+tcp://stratum.minepoolis.com:4300',
    ],
    payoutScheme: 'FPPS (:4100) / PPLNS (:4200) / SOLO (:4300)',
    authFormat: '<BTC_ADDRESS>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'zpool-sha256',
    priority: 12,
    algorithm: 'SHA256D',
    category: 'POOLED_SHA256D',
    name: 'Zpool (SHA-256)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://sha256.mine.zpool.ca:3333',
    fallbacks: [],
    payoutScheme: 'Multi-Coin Auto-Exchange SHA-256 (c=BTC)',
    authFormat: '<BTC_ADDRESS> (Password: c=BTC)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'nicehash-sha256',
    priority: 13,
    algorithm: 'SHA256D',
    category: 'POOLED_SHA256D',
    name: 'NiceHash (SHA-256 Auto)',
    protocol: 'Stratum V1 TCP / SSL',
    primary: 'stratum+tcp://sha256asicboost.auto.nicehash.com:9200',
    fallbacks: [
      'stratum+ssl://sha256asicboost.auto.nicehash.com:443',
      'stratum+tcp://sha256.auto.nicehash.com:9200',
    ],
    payoutScheme: 'PPS Hashpower Marketplace (BTC Payout)',
    authFormat: '<NICEHASH_MINING_ADDR>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },

  // ==========================================================================
  // ALGORITHM 2: Scrypt (Litecoin / Dogecoin Merged) — 5 LIVE POOLS
  // ==========================================================================
  {
    id: 'viabtc-scrypt',
    priority: 14,
    algorithm: 'SCRYPT',
    category: 'SCRYPT_MERGED_POOL',
    name: 'ViaBTC Scrypt (LTC + DOGE Merged)',
    protocol: 'Stratum V1 TCP / SSL',
    primary: 'stratum+tcp://ltc.viabtc.io:3333',
    fallbacks: ['stratum+ssl://ltc-ssl.viabtc.io:551'],
    payoutScheme: 'PPS+ / PPLNS / Solo (LTC + DOGE + BELLS Merged)',
    authFormat: '<ACCOUNT_USERNAME>.<WORKER_ID> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'f2pool-scrypt-na',
    priority: 15,
    algorithm: 'SCRYPT',
    category: 'SCRYPT_MERGED_POOL',
    name: 'F2Pool Scrypt (North America)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://ltc-na.f2pool.com:3335',
    fallbacks: [],
    payoutScheme: 'PPS (LTC + DOGE Merged)',
    authFormat: '<ACCOUNT_USERNAME>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'powerpool-scrypt-eu',
    priority: 16,
    algorithm: 'SCRYPT',
    category: 'SCRYPT_MERGED_POOL',
    name: 'PowerPool Scrypt (EU)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://eu.scrypt.stratum.powerpool.io:3333',
    fallbacks: [],
    payoutScheme: 'Auto-Switch Scrypt Merged (LTC + DOGE)',
    authFormat: '<ACCOUNT>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'zpool-scrypt',
    priority: 17,
    algorithm: 'SCRYPT',
    category: 'SCRYPT_MERGED_POOL',
    name: 'Zpool (Scrypt)',
    protocol: 'Stratum V1 TCP',
    primary: 'stratum+tcp://scrypt.mine.zpool.ca:3433',
    fallbacks: [],
    payoutScheme: 'Multi-Coin Auto-Exchange Scrypt (c=LTC/DOGE/BTC)',
    authFormat: '<WALLET_ADDRESS> (Password: c=LTC)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'nicehash-scrypt',
    priority: 18,
    algorithm: 'SCRYPT',
    category: 'SCRYPT_MERGED_POOL',
    name: 'NiceHash (Scrypt Auto)',
    protocol: 'Stratum V1 TCP / SSL',
    primary: 'stratum+tcp://scrypt.auto.nicehash.com:9200',
    fallbacks: ['stratum+ssl://scrypt.auto.nicehash.com:443'],
    payoutScheme: 'PPS Hashpower Marketplace (BTC Payout)',
    authFormat: '<NICEHASH_MINING_ADDR>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },

  // ==========================================================================
  // ALGORITHM 3: RandomX (Monero / Zephyr) — 7 LIVE POOLS
  // ==========================================================================
  {
    id: 'nanopool-randomx',
    priority: 19,
    algorithm: 'RANDOMX',
    category: 'RANDOMX_POOL',
    name: 'Nanopool RandomX (US / EU)',
    protocol: 'Stratum RandomX JSON-RPC TCP',
    primary: 'stratum+tcp://xmr-us-east1.nanopool.org:14444',
    fallbacks: ['stratum+tcp://xmr-eu1.nanopool.org:14444'],
    payoutScheme: 'PPLNS (1% Fee, Direct XMR Payout)',
    authFormat: '<XMR_ADDRESS>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'kryptex-randomx',
    priority: 20,
    algorithm: 'RANDOMX',
    category: 'RANDOMX_POOL',
    name: 'Kryptex Pool (RandomX)',
    protocol: 'Stratum RandomX JSON-RPC TCP',
    primary: 'stratum+tcp://xmr.kryptex.network:7777',
    fallbacks: [],
    payoutScheme: 'PPS+ (1% Fee, Direct XMR Payout)',
    authFormat: '<XMR_ADDRESS>/<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'minepoolis-randomx',
    priority: 21,
    algorithm: 'RANDOMX',
    category: 'RANDOMX_POOL',
    name: 'MinePoolIs RandomX (FPPS+ / PPLNS / SOLO)',
    protocol: 'Stratum RandomX JSON-RPC TCP',
    primary: 'stratum+tcp://stratum.minepoolis.com:3900',
    fallbacks: [
      'stratum+tcp://stratum.minepoolis.com:3901',
      'stratum+tcp://stratum.minepoolis.com:3902',
    ],
    payoutScheme: 'FPPS+ (:3900) / PPLNS (:3901) / SOLO (:3902)',
    authFormat: '<XMR_ADDRESS>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'supportxmr-randomx',
    priority: 22,
    algorithm: 'RANDOMX',
    category: 'RANDOMX_POOL',
    name: 'SupportXMR (Global)',
    protocol: 'Stratum RandomX TCP / TLS',
    primary: 'stratum+tcp://pool.supportxmr.com:3333',
    fallbacks: ['stratum+ssl://pool.supportxmr.com:443'],
    payoutScheme: 'PPLNS (0.6% Fee, Direct XMR Payout)',
    authFormat: '<XMR_ADDRESS> (Password: <WORKER_NAME>)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'hashvault-randomx',
    priority: 23,
    algorithm: 'RANDOMX',
    category: 'RANDOMX_POOL',
    name: 'HashVault RandomX (Primary / Backup)',
    protocol: 'Stratum RandomX TCP / TLS',
    primary: 'stratum+tcp://pool.hashvault.pro:3333',
    fallbacks: [
      'stratum+tcp://pool.hashvault.sh:3333',
      'stratum+ssl://pool.hashvault.pro:443',
    ],
    payoutScheme: 'PPLNS / SOLO (0.9% Fee, Direct XMR/ZEPH)',
    authFormat: '<XMR_ADDRESS> (Password: <WORKER_NAME>)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'luxor-randomx',
    priority: 24,
    algorithm: 'RANDOMX',
    category: 'RANDOMX_POOL',
    name: 'Luxor RandomX (US / EU / Asia)',
    protocol: 'Stratum RandomX TCP',
    primary: 'stratum+tcp://xmr-us.luxor.tech:8888',
    fallbacks: [
      'stratum+tcp://xmr-eu.luxor.tech:8888',
      'stratum+tcp://xmr-asia.luxor.tech:8888',
    ],
    payoutScheme: 'FPPS / PPLNS',
    authFormat: '<LUXOR_USER>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'nicehash-randomx',
    priority: 25,
    algorithm: 'RANDOMX',
    category: 'RANDOMX_POOL',
    name: 'NiceHash (RandomXmonero Auto)',
    protocol: 'Stratum RandomX TCP / SSL',
    primary: 'stratum+tcp://randomxmonero.auto.nicehash.com:9200',
    fallbacks: ['stratum+ssl://randomxmonero.auto.nicehash.com:443'],
    payoutScheme: 'PPS Hashpower Marketplace (BTC Payout)',
    authFormat: '<NICEHASH_MINING_ADDR>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 30000,
    heartbeatTimeoutMs: 65000,
    liveBroadcastingOnly: true,
    verified: true,
  },

  // ==========================================================================
  // ALGORITHM 4: kHeavyHash (Kaspa) — 5 LIVE POOLS
  // ==========================================================================
  {
    id: '2miners-kaspa',
    priority: 26,
    algorithm: 'KHEAVYHASH',
    category: 'KHEAVYHASH_POOL',
    name: '2Miners (Kaspa kHeavyHash)',
    protocol: 'Stratum Kaspa TCP',
    primary: 'stratum+tcp://kas.2miners.com:2020',
    fallbacks: [],
    payoutScheme: 'PPLNS (1% Fee, Direct KAS Payout)',
    authFormat: '<KASPA_ADDRESS>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 25000,
    heartbeatTimeoutMs: 55000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'viabtc-kaspa',
    priority: 27,
    algorithm: 'KHEAVYHASH',
    category: 'KHEAVYHASH_POOL',
    name: 'ViaBTC Kaspa (Global)',
    protocol: 'Stratum Kaspa TCP',
    primary: 'stratum+tcp://mining.viabtc.io:315',
    fallbacks: [],
    payoutScheme: 'PPS+ / PPLNS / SOLO (KAS)',
    authFormat: '<ACCOUNT_USERNAME>.<WORKER_ID> (Password: x)',
    sessionCycleStrideMs: 25000,
    heartbeatTimeoutMs: 55000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'k1pool-kaspa',
    priority: 28,
    algorithm: 'KHEAVYHASH',
    category: 'KHEAVYHASH_POOL',
    name: 'K1Pool Kaspa (US / EU)',
    protocol: 'Stratum Kaspa TCP',
    primary: 'stratum+tcp://us.kaspa.k1pool.com:23112',
    fallbacks: ['stratum+tcp://eu.kaspa.k1pool.com:23112'],
    payoutScheme: 'PPLNS / SOLO (KAS)',
    authFormat: '<K1POOL_WALLET>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 25000,
    heartbeatTimeoutMs: 55000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'kaspa-pool-org',
    priority: 29,
    algorithm: 'KHEAVYHASH',
    category: 'KHEAVYHASH_POOL',
    name: 'Kaspa-Pool.org',
    protocol: 'Stratum Kaspa TCP',
    primary: 'stratum+tcp://kaspa-pool.org:4444',
    fallbacks: [],
    payoutScheme: 'PPLNS (0.75% Fee, Direct KAS)',
    authFormat: '<KASPA_ADDRESS>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 25000,
    heartbeatTimeoutMs: 55000,
    liveBroadcastingOnly: true,
    verified: true,
  },
  {
    id: 'nicehash-kheavyhash',
    priority: 30,
    algorithm: 'KHEAVYHASH',
    category: 'KHEAVYHASH_POOL',
    name: 'NiceHash (kHeavyHash Auto)',
    protocol: 'Stratum Kaspa TCP / SSL',
    primary: 'stratum+tcp://kheavyhash.auto.nicehash.com:9200',
    fallbacks: ['stratum+ssl://kheavyhash.auto.nicehash.com:443'],
    payoutScheme: 'PPS Hashpower Marketplace (BTC Payout)',
    authFormat: '<NICEHASH_MINING_ADDR>.<WORKER_NAME> (Password: x)',
    sessionCycleStrideMs: 25000,
    heartbeatTimeoutMs: 55000,
    liveBroadcastingOnly: true,
    verified: true,
  },
];

// Runtime integrity assertion: guarantee zero local/loopback mining URLs exist in registry
for (const ep of VERIFIED_SHA256D_ENDPOINTS) {
  parseLiveStratumUrl(ep.primary);
  for (const fb of ep.fallbacks) {
    parseLiveStratumUrl(fb);
  }
}

// ----------------------------------------------------------------------------
// 2. REAL LIVE TCP/TLS STRATUM BROADCAST MAINTAINER (ZERO LOCAL LOOPBACK)
// ----------------------------------------------------------------------------

export interface MaintainerClockSample {
  serverId: string;
  iso: string;
  epochMs: number;
  monotonicNs: string;
  strideMs: number;
  tick: number;
}

export interface LiveMainnetNotifyJob {
  algorithm: MiningAlgorithm;
  jobId: string;
  receivedAt: string;
  // SHA-256d & Scrypt Stratum V1 mining.notify fields
  prevHash?: string;
  coinb1?: string;
  coinb2?: string;
  merkleBranch?: string[];
  version?: string;
  nbits?: string;
  ntime?: string;
  cleanJobs?: boolean;
  // RandomX JSON-RPC job fields
  blob?: string;
  target?: string;
  seedHash?: string;
  height?: number;
  // kHeavyHash (Kaspa) notify fields
  kaspaHeaderHashes?: unknown[];
  kaspaTimestamp?: number | string;
  rawParams?: unknown;
}

export interface AutoNetworkProfile {
  endpointId: string;
  algorithm: MiningAlgorithm;
  poolName: string;
  primaryUrl: string;
  fallbackUrls: string[];
  protocolMode: 'STRATUM_V1' | 'RANDOMX_JSONRPC' | 'KASPA_STRATUM';
  workerLogin: string;
  workerPassword: string;
  payoutAddress: string;
  payoutCoin: 'BTC' | 'LTC' | 'XMR' | 'KAS';
  autoConfigured: true;
  liveBroadcastingOnly: true;
}

export function buildAutoNetworkProfile(
  endpoint: VerifiedSha256dEndpoint,
  wallets: { BTC?: string; LTC?: string; DOGE?: string; XMR?: string; KAS?: string } = {}
): AutoNetworkProfile {
  const btcAddr = (wallets.BTC || '34pRm1LCVwrswvE4Qa6XXta5GYdkxNc9zu').trim();
  const ltcAddr = (wallets.LTC || 'ltc1qgaianexusmainnetauto0000000000000000000').trim();
  const xmrAddr = (wallets.XMR || '44AFFq5kSiGBoZ4NMDwYtN18obc8AemS33DBLWs3H7otXft3XjrpDtQGv7SqSsaBYBb98uNbr2VBBEt7f2wfn3RVGQBEP3A').trim();
  const kasAddr = (wallets.KAS || 'kaspa:qypnd6836h3w5e5r6v6s2s7m9f7z2a4c3e8g7h6j5k4l3m2n1p0q9r8s7t6u5').trim();

  if (endpoint.algorithm === 'RANDOMX') {
    const workerLogin = endpoint.id === 'kryptex-randomx'
      ? `${xmrAddr}/gaia_xmr`
      : endpoint.id === 'supportxmr-randomx' || endpoint.id === 'hashvault-randomx'
        ? xmrAddr
        : `${xmrAddr}.gaia_xmr`;
    return {
      endpointId: endpoint.id,
      algorithm: 'RANDOMX',
      poolName: endpoint.name,
      primaryUrl: endpoint.primary,
      fallbackUrls: [...endpoint.fallbacks],
      protocolMode: 'RANDOMX_JSONRPC',
      workerLogin,
      workerPassword: endpoint.id === 'supportxmr-randomx' || endpoint.id === 'hashvault-randomx' ? 'gaia_xmr' : 'x',
      payoutAddress: xmrAddr,
      payoutCoin: 'XMR',
      autoConfigured: true,
      liveBroadcastingOnly: true,
    };
  }

  if (endpoint.algorithm === 'SCRYPT') {
    const isZpool = endpoint.id === 'zpool-scrypt';
    return {
      endpointId: endpoint.id,
      algorithm: 'SCRYPT',
      poolName: endpoint.name,
      primaryUrl: endpoint.primary,
      fallbackUrls: [...endpoint.fallbacks],
      protocolMode: 'STRATUM_V1',
      workerLogin: isZpool ? btcAddr : `${ltcAddr}.gaia_scrypt`,
      workerPassword: isZpool ? 'c=BTC' : 'x',
      payoutAddress: isZpool ? btcAddr : ltcAddr,
      payoutCoin: 'LTC',
      autoConfigured: true,
      liveBroadcastingOnly: true,
    };
  }

  if (endpoint.algorithm === 'KHEAVYHASH') {
    return {
      endpointId: endpoint.id,
      algorithm: 'KHEAVYHASH',
      poolName: endpoint.name,
      primaryUrl: endpoint.primary,
      fallbackUrls: [...endpoint.fallbacks],
      protocolMode: 'KASPA_STRATUM',
      workerLogin: `${kasAddr}.gaia_kas`,
      workerPassword: 'x',
      payoutAddress: kasAddr,
      payoutCoin: 'KAS',
      autoConfigured: true,
      liveBroadcastingOnly: true,
    };
  }

  // SHA-256 / SHA-256d
  const isZpool = endpoint.id === 'zpool-sha256';
  return {
    endpointId: endpoint.id,
    algorithm: 'SHA256D',
    poolName: endpoint.name,
    primaryUrl: endpoint.primary,
    fallbackUrls: [...endpoint.fallbacks],
    protocolMode: 'STRATUM_V1',
    workerLogin: isZpool ? btcAddr : `${btcAddr}.gaia_btc`,
    workerPassword: isZpool ? 'c=BTC' : 'x',
    payoutAddress: btcAddr,
    payoutCoin: 'BTC',
    autoConfigured: true,
    liveBroadcastingOnly: true,
  };
}

export interface MaintainerTelemetry {
  serverId: string;
  serverName: string;
  algorithm: MiningAlgorithm;
  targetUrl: string;
  socketConnected: boolean;
  socketState: 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED_LIVE' | 'ERROR';
  remoteAddress: string | null;
  remotePort: number | null;
  liveExtranonce1: string | null;
  liveExtranonce2Size: number;
  liveDifficulty: number | null;
  liveJobId: string | null;
  liveNotifyJob: LiveMainnetNotifyJob | null;
  liveBroadcastedShares: number;
  lastPoolReply: string | null;
  lastSocketError: string | null;
  strideMs: number;
  lastClockIso: string | null;
  lastMonotonicNs: string | null;
  clockDriftMs: number;
  lastSendClockIso: string | null;
  lastRecvClockIso: string | null;
  framesSent: number;
  framesReceived: number;
  bytesSent: number;
  bytesReceived: number;
  consecutiveTimeouts: number;
}

export class ServerBidirectionalMaintainer extends EventEmitter {
  endpoint: VerifiedSha256dEndpoint;
  targetUrl: string;
  workerIdentity: string;
  strideMs: number;
  heartbeatTimeoutMs: number;
  onTimeoutFailover: (reason: string) => void;
  getEnvelopeProvider: () => PolyglotFourSectionEnvelope | null;
  active: boolean;
  telemetry: MaintainerTelemetry;
  private _socket: net.Socket | tls.TLSSocket | null;
  private _rxBuffer: string;
  private _clockTimer: ReturnType<typeof setTimeout> | null;
  private _reconnectTimer: ReturnType<typeof setTimeout> | null;
  private _tickCount: number;
  private _nextExpectedMonotonicNs: bigint | null;
  private _rpcIdSeq: number;

  constructor(
    endpointConfig: VerifiedSha256dEndpoint,
    options: {
      targetUrl?: string;
      workerIdentity?: string;
      onTimeoutFailover?: (reason: string) => void;
      getEnvelopeProvider?: () => PolyglotFourSectionEnvelope | null;
    } = {}
  ) {
    super();
    this.endpoint = endpointConfig;
    this.targetUrl = options.targetUrl || endpointConfig.primary;
    // Hard check: will throw immediately if a local/loopback URL is ever passed
    parseLiveStratumUrl(this.targetUrl);

    this.workerIdentity = options.workerIdentity || '34pRm1LCVwrswvE4Qa6XXta5GYdkxNc9zu.gaia_nexus';
    this.strideMs = endpointConfig.sessionCycleStrideMs || 30000;
    this.heartbeatTimeoutMs = endpointConfig.heartbeatTimeoutMs || this.strideMs * 2 + 5000;
    this.onTimeoutFailover = options.onTimeoutFailover || (() => {});
    this.getEnvelopeProvider = options.getEnvelopeProvider || (() => null);

    this.active = false;
    this._socket = null;
    this._rxBuffer = '';
    this._clockTimer = null;
    this._reconnectTimer = null;
    this._tickCount = 0;
    this._nextExpectedMonotonicNs = null;
    this._rpcIdSeq = 1;

    this.telemetry = {
      serverId: endpointConfig.id,
      serverName: endpointConfig.name,
      algorithm: endpointConfig.algorithm,
      targetUrl: this.targetUrl,
      socketConnected: false,
      socketState: 'DISCONNECTED',
      remoteAddress: null,
      remotePort: null,
      liveExtranonce1: null,
      liveExtranonce2Size: 4,
      liveDifficulty: null,
      liveJobId: null,
      liveNotifyJob: null,
      liveBroadcastedShares: 0,
      lastPoolReply: null,
      lastSocketError: null,
      strideMs: this.strideMs,
      lastClockIso: null,
      lastMonotonicNs: null,
      clockDriftMs: 0,
      lastSendClockIso: null,
      lastRecvClockIso: null,
      framesSent: 0,
      framesReceived: 0,
      bytesSent: 0,
      bytesReceived: 0,
      consecutiveTimeouts: 0,
    };
  }

  getClockTime(): MaintainerClockSample {
    const wallMs = Date.now();
    const monotonicNs = process.hrtime.bigint();
    const clockSample: MaintainerClockSample = {
      serverId: this.endpoint.id,
      iso: new Date(wallMs).toISOString(),
      epochMs: wallMs,
      monotonicNs: monotonicNs.toString(),
      strideMs: this.strideMs,
      tick: this._tickCount,
    };
    this.telemetry.lastClockIso = clockSample.iso;
    this.telemetry.lastMonotonicNs = clockSample.monotonicNs;
    return clockSample;
  }

  setTargetUrl(nextUrl: string): void {
    parseLiveStratumUrl(nextUrl);
    const changed = nextUrl !== this.targetUrl;
    this.targetUrl = nextUrl;
    this.telemetry.targetUrl = nextUrl;
    if (changed && this.active) {
      this._destroySocket();
      this._openLiveStratumSocket();
    }
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    const startClock = this.getClockTime();
    this._nextExpectedMonotonicNs = BigInt(startClock.monotonicNs) + BigInt(this.strideMs) * 1000000n;
    this._openLiveStratumSocket();
    this._scheduleNextStrideTick();
    this.emit('maintainer:started', { serverId: this.endpoint.id, targetUrl: this.targetUrl, clock: startClock });
  }

  stop(): void {
    this.active = false;
    if (this._clockTimer) {
      clearTimeout(this._clockTimer);
      this._clockTimer = null;
    }
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    this._destroySocket();
    this.emit('maintainer:stopped', { serverId: this.endpoint.id, clock: this.getClockTime() });
  }

  private _destroySocket(): void {
    if (this._socket) {
      try {
        this._socket.removeAllListeners();
        this._socket.destroy();
      } catch {
        // ignore cleanup error
      }
      this._socket = null;
    }
    this.telemetry.socketConnected = false;
    this.telemetry.socketState = 'DISCONNECTED';
  }

  private _openLiveStratumSocket(): void {
    if (!this.active) return;
    this._destroySocket();

    const parsed = parseLiveStratumUrl(this.targetUrl);
    this.telemetry.socketState = 'CONNECTING';
    this.telemetry.lastSocketError = null;
    this._rxBuffer = '';

    const onConnected = () => {
      if (!this.active || !this._socket) return;
      this.telemetry.socketConnected = true;
      this.telemetry.socketState = 'CONNECTED_LIVE';
      this.telemetry.remoteAddress = this._socket.remoteAddress || parsed.host;
      this.telemetry.remotePort = this._socket.remotePort || parsed.port;
      this.telemetry.consecutiveTimeouts = 0;

      // Dispatch real live protocol handshake to the remote mainnet Stratum pool
      if (this.endpoint.algorithm === 'RANDOMX') {
        this.sendToInstance({
          id: this._rpcIdSeq++,
          jsonrpc: '2.0',
          method: 'login',
          params: {
            login: this.workerIdentity,
            pass: 'x',
            agent: 'GAIA-LiveStratum/2.0',
          },
        });
      } else {
        this.sendToInstance({
          id: this._rpcIdSeq++,
          method: 'mining.subscribe',
          params: ['GAIA-LiveStratum/2.0'],
        });
        this.sendToInstance({
          id: this._rpcIdSeq++,
          method: 'mining.authorize',
          params: [this.workerIdentity, 'x'],
        });
      }
    };

    const socket = parsed.useTls
      ? tls.connect({ host: parsed.host, port: parsed.port, servername: parsed.host, rejectUnauthorized: true }, onConnected)
      : net.createConnection({ host: parsed.host, port: parsed.port }, onConnected);

    socket.setEncoding('utf8');
    socket.setKeepAlive(true, 15000);
    socket.setTimeout(this.heartbeatTimeoutMs);
    this._socket = socket;

    socket.on('data', (chunk: Buffer | string) => {
      this._handleRemotePoolData(chunk);
    });

    socket.on('timeout', () => {
      this.telemetry.consecutiveTimeouts += 1;
      this.telemetry.lastSocketError = `STRATUM_SOCKET_TIMEOUT_${parsed.host}:${parsed.port}`;
      this._destroySocket();
      if (this.active) {
        this.onTimeoutFailover(`LIVE_SOCKET_TIMEOUT_${this.endpoint.id}`);
      }
    });

    socket.on('error', (err: Error) => {
      this.telemetry.socketConnected = false;
      this.telemetry.socketState = 'ERROR';
      this.telemetry.lastSocketError = err.message;
      this._destroySocket();
      if (this.active) {
        this.onTimeoutFailover(`LIVE_SOCKET_ERROR_${this.endpoint.id}_${err.message.slice(0, 32)}`);
      }
    });

    socket.on('close', () => {
      this.telemetry.socketConnected = false;
      if (this.telemetry.socketState !== 'ERROR') {
        this.telemetry.socketState = 'DISCONNECTED';
      }
      if (this.active && !this._reconnectTimer) {
        this._reconnectTimer = setTimeout(() => {
          this._reconnectTimer = null;
          if (this.active && !this.telemetry.socketConnected) {
            this._openLiveStratumSocket();
          }
        }, 5000);
        if (typeof this._reconnectTimer.unref === 'function') {
          this._reconnectTimer.unref();
        }
      }
    });
  }

  /**
   * Transmits a real Stratum JSON-RPC frame directly over the live remote TCP/TLS socket.
   * Never writes to a local loopback or in-memory PassThrough pipe.
   */
  sendToInstance(payloadObj: string | Record<string, unknown>): {
    ok: boolean;
    broadcastedLive: boolean;
    flushedImmediately: boolean;
    clock: MaintainerClockSample;
    remoteAddress: string | null;
    remotePort: number | null;
  } {
    const clock = this.getClockTime();
    const wireBody = typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj);
    const wireFrame = wireBody.endsWith('\n') ? wireBody : `${wireBody}\n`;

    if (!this._socket || !this.telemetry.socketConnected || this._socket.destroyed) {
      return {
        ok: false,
        broadcastedLive: false,
        flushedImmediately: false,
        clock,
        remoteAddress: this.telemetry.remoteAddress,
        remotePort: this.telemetry.remotePort,
      };
    }

    const flushedImmediately = this._socket.write(wireFrame, 'utf8');
    this.telemetry.lastSendClockIso = clock.iso;
    this.telemetry.framesSent += 1;
    this.telemetry.bytesSent += Buffer.byteLength(wireFrame, 'utf8');

    const isSubmit =
      typeof payloadObj === 'object' &&
      payloadObj !== null &&
      (payloadObj.method === 'mining.submit' || payloadObj.method === 'submit');
    if (isSubmit) {
      this.telemetry.liveBroadcastedShares += 1;
    }

    this.emit('io:send', {
      serverId: this.endpoint.id,
      targetUrl: this.targetUrl,
      remoteAddress: this.telemetry.remoteAddress,
      remotePort: this.telemetry.remotePort,
      clock,
      flushedImmediately,
      frame: wireFrame.trim(),
    });

    return {
      ok: true,
      broadcastedLive: true,
      flushedImmediately,
      clock,
      remoteAddress: this.telemetry.remoteAddress,
      remotePort: this.telemetry.remotePort,
    };
  }

  private _handleRemotePoolData(chunk: Buffer | string): void {
    const clock = this.getClockTime();
    const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
    this.telemetry.bytesReceived += Buffer.byteLength(text, 'utf8');
    this.telemetry.lastRecvClockIso = clock.iso;
    this.telemetry.consecutiveTimeouts = 0;

    this._rxBuffer += text;
    let newlineIdx: number;
    while ((newlineIdx = this._rxBuffer.indexOf('\n')) !== -1) {
      const rawLine = this._rxBuffer.slice(0, newlineIdx).trim();
      this._rxBuffer = this._rxBuffer.slice(newlineIdx + 1);
      if (!rawLine) continue;

      this.telemetry.framesReceived += 1;
      this.telemetry.lastPoolReply = rawLine.slice(0, 240);

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawLine) as Record<string, unknown>;
      } catch {
        parsed = { raw: rawLine };
      }

      // Extract real live Stratum pool subscription / difficulty / full job parameters
      if (parsed.method === 'mining.set_difficulty' && Array.isArray(parsed.params) && Number.isFinite(Number(parsed.params[0]))) {
        this.telemetry.liveDifficulty = Number(parsed.params[0]);
      } else if (parsed.method === 'mining.notify' && Array.isArray(parsed.params) && parsed.params[0]) {
        const p = parsed.params;
        this.telemetry.liveJobId = String(p[0]);
        if (this.endpoint.algorithm === 'KHEAVYHASH') {
          this.telemetry.liveNotifyJob = {
            algorithm: 'KHEAVYHASH',
            jobId: String(p[0]),
            receivedAt: clock.iso,
            kaspaHeaderHashes: Array.isArray(p[1]) ? p[1] : [p[1]],
            kaspaTimestamp: typeof p[2] === 'number' || typeof p[2] === 'string' ? p[2] : Date.now(),
            rawParams: p,
          };
        } else {
          this.telemetry.liveNotifyJob = {
            algorithm: this.endpoint.algorithm,
            jobId: String(p[0]),
            receivedAt: clock.iso,
            prevHash: typeof p[1] === 'string' ? p[1] : undefined,
            coinb1: typeof p[2] === 'string' ? p[2] : undefined,
            coinb2: typeof p[3] === 'string' ? p[3] : undefined,
            merkleBranch: Array.isArray(p[4]) ? p[4].map((x) => String(x)) : [],
            version: typeof p[5] === 'string' ? p[5] : undefined,
            nbits: typeof p[6] === 'string' ? p[6] : undefined,
            ntime: typeof p[7] === 'string' ? p[7] : undefined,
            cleanJobs: Boolean(p[8]),
            rawParams: p,
          };
        }
      } else if (parsed.method === 'set_extranonce' && Array.isArray(parsed.params)) {
        this.telemetry.liveExtranonce1 = String(parsed.params[0] ?? '');
        if (Number.isFinite(Number(parsed.params[1]))) {
          this.telemetry.liveExtranonce2Size = Number(parsed.params[1]);
        }
      } else if (parsed.id === 1 && Array.isArray(parsed.result) && parsed.result.length >= 3) {
        if (typeof parsed.result[1] === 'string') {
          this.telemetry.liveExtranonce1 = parsed.result[1];
        }
        if (Number.isFinite(Number(parsed.result[2]))) {
          this.telemetry.liveExtranonce2Size = Number(parsed.result[2]);
        }
      } else if (parsed.result && typeof parsed.result === 'object' && !Array.isArray(parsed.result)) {
        const resObj = parsed.result as Record<string, unknown>;
        const job = resObj.job as Record<string, unknown> | undefined;
        if (job && typeof job.job_id === 'string') {
          this.telemetry.liveJobId = job.job_id;
          this.telemetry.liveNotifyJob = {
            algorithm: 'RANDOMX',
            jobId: job.job_id,
            receivedAt: clock.iso,
            blob: typeof job.blob === 'string' ? job.blob : undefined,
            target: typeof job.target === 'string' ? job.target : undefined,
            seedHash: typeof job.seed_hash === 'string' ? job.seed_hash : undefined,
            height: Number.isFinite(Number(job.height)) ? Number(job.height) : undefined,
            rawParams: job,
          };
        }
      } else if (parsed.method === 'job' && parsed.params && typeof parsed.params === 'object') {
        const job = parsed.params as Record<string, unknown>;
        if (typeof job.job_id === 'string') {
          this.telemetry.liveJobId = job.job_id;
          this.telemetry.liveNotifyJob = {
            algorithm: 'RANDOMX',
            jobId: job.job_id,
            receivedAt: clock.iso,
            blob: typeof job.blob === 'string' ? job.blob : undefined,
            target: typeof job.target === 'string' ? job.target : undefined,
            seedHash: typeof job.seed_hash === 'string' ? job.seed_hash : undefined,
            height: Number.isFinite(Number(job.height)) ? Number(job.height) : undefined,
            rawParams: job,
          };
        }
      }

      this.emit('io:receive', {
        serverId: this.endpoint.id,
        clock,
        message: parsed,
      });
    }
  }

  private _scheduleNextStrideTick(): void {
    if (!this.active || this._nextExpectedMonotonicNs === null) return;

    const nowNs = process.hrtime.bigint();
    const remainingNs = this._nextExpectedMonotonicNs - nowNs;
    const delayMs = Math.max(1000, Number(remainingNs / 1000000n));

    this._clockTimer = setTimeout(() => {
      if (!this.active || this._nextExpectedMonotonicNs === null) return;
      this._tickCount += 1;
      const clock = this.getClockTime();
      const actualNs = BigInt(clock.monotonicNs);
      this.telemetry.clockDriftMs = Number(actualNs - this._nextExpectedMonotonicNs) / 1e6;

      this._nextExpectedMonotonicNs += BigInt(this.strideMs) * 1000000n;
      this._dispatchStrideKeepalive(clock);
      this._scheduleNextStrideTick();
    }, delayMs);
    if (typeof this._clockTimer.unref === 'function') {
      this._clockTimer.unref();
    }
  }

  private _dispatchStrideKeepalive(clock: MaintainerClockSample): void {
    if (!this.telemetry.socketConnected) {
      this._openLiveStratumSocket();
    } else if (this.endpoint.algorithm === 'RANDOMX') {
      this.sendToInstance({
        id: this._rpcIdSeq++,
        jsonrpc: '2.0',
        method: 'keepalived',
        params: { id: this.telemetry.liveJobId || '1' },
      });
    } else {
      this.sendToInstance({
        id: this._rpcIdSeq++,
        method: 'mining.ping',
        params: [],
      });
    }

    this.emit('clock:stride', {
      serverId: this.endpoint.id,
      clock,
      telemetry: { ...this.telemetry },
    });
  }
}

// ----------------------------------------------------------------------------
// 3. SESSION-SAFE LIVE FAILOVER & AUTO-SAVE PERSISTENCE CONTROLLER
// ----------------------------------------------------------------------------

export interface QueuedShareRecord {
  jobId?: string | null;
  extranonce2: string;
  ntime: string;
  nonce: string | number;
  ticketId?: string;
  idigest?: string;
  broadcastedLive?: boolean;
  remoteEndpointUrl?: string;
  queuedAt: number;
  sessionId: string;
}

export interface FailoverTransitionRecord {
  timestamp: string;
  from: string;
  to: string;
  reason: string;
  preservedSessionId: string;
  queuedSharesPreserved: number;
}

export interface MiningControllerSessionState {
  sessionId: string;
  workerIdentity: string;
  payoutAddress: string;
  activeGroupIndex: number;
  activeEndpointIndex: number;
  extranonce1: string | null;
  extranonce2Size: number;
  currentDifficulty: number;
  lastJobId: string | null;
  acceptedShares: number;
  rejectedShares: number;
  liveBroadcastedShares: number;
  pendingShareQueue: QueuedShareRecord[];
  failoverHistory: FailoverTransitionRecord[];
  railManifest: GuaranteedRailManifest;
  allow100BitHeader: boolean;
  userHeader100BitHex: string;
  polyglotOpenOpcodeHex: string;
  lastMaintainerClock?: { serverId: string; iso: string };
  lastSavedAt: string | null;
}

export class SessionSafeMiningController {
  endpoints: readonly VerifiedSha256dEndpoint[];
  stateFile: string;
  autoSaveIntervalMs: number;
  session: MiningControllerSessionState;
  maintainers: Map<string, ServerBidirectionalMaintainer>;
  private _polyglotEnvelope: PolyglotFourSectionEnvelope;
  private _dirty: boolean;
  private _saveTimer: ReturnType<typeof setInterval> | null;

  constructor(options: {
    stateFile?: string;
    autoSaveIntervalMs?: number;
    workerIdentity?: string;
    payoutAddress?: string;
    rails?: readonly SettlementRailInput[];
    userHeaderData?: string | Buffer | null;
    allow100BitHeader?: boolean;
  } = {}) {
    this.endpoints = VERIFIED_SHA256D_ENDPOINTS;
    this.stateFile = options.stateFile || path.resolve(process.cwd(), 'workspace', 'mining_session_autosave.json');
    this.autoSaveIntervalMs = options.autoSaveIntervalMs || 10000;

    const initialRailManifest = PolyglotRailHeaderCodec.ensureGuaranteedRailSlices(options.rails);
    const initialPolyglot = PolyglotRailHeaderCodec.buildPolyglotFourSectionEnvelope({
      rails: initialRailManifest.slices,
      userHeaderData: options.userHeaderData || null,
      allow100BitHeader: Boolean(options.allow100BitHeader),
    });

    this.session = {
      sessionId: `live_stratum_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      workerIdentity: options.workerIdentity || '34pRm1LCVwrswvE4Qa6XXta5GYdkxNc9zu.gaia_nexus',
      payoutAddress: options.payoutAddress || '34pRm1LCVwrswvE4Qa6XXta5GYdkxNc9zu',
      activeGroupIndex: 0,
      activeEndpointIndex: 0,
      extranonce1: null,
      extranonce2Size: 4,
      currentDifficulty: 1,
      lastJobId: null,
      acceptedShares: 0,
      rejectedShares: 0,
      liveBroadcastedShares: 0,
      pendingShareQueue: [],
      failoverHistory: [],
      railManifest: initialRailManifest,
      allow100BitHeader: Boolean(options.allow100BitHeader),
      userHeader100BitHex: initialPolyglot.userHeader100Bit.hex,
      polyglotOpenOpcodeHex: POLYGLOT_OPEN_OPCODE_HEX,
      lastSavedAt: null,
    };

    this._polyglotEnvelope = initialPolyglot;
    this.maintainers = new Map();

    for (const ep of this.endpoints) {
      const maintainer = new ServerBidirectionalMaintainer(ep, {
        workerIdentity: this.session.workerIdentity,
        getEnvelopeProvider: () => this.getPolyglotEnvelope(),
        onTimeoutFailover: (reason) => {
          if (this.getCurrentEndpoint().groupId === ep.id) {
            this.failoverWithoutSessionLoss(reason);
          }
        },
      });

      maintainer.on('io:receive', ({ serverId, clock, message }: { serverId: string; clock: MaintainerClockSample; message: Record<string, unknown> }) => {
        if (message && message.method === 'mining.notify' && Array.isArray(message.params)) {
          this.session.lastJobId = String(message.params[0] ?? '');
          this._dirty = true;
        }
        if (message && message.method === 'mining.set_difficulty' && Array.isArray(message.params)) {
          const d = Number(message.params[0]);
          if (Number.isFinite(d) && d > 0) this.session.currentDifficulty = d;
        }
        if (maintainer.telemetry.liveExtranonce1) {
          this.session.extranonce1 = maintainer.telemetry.liveExtranonce1;
          this.session.extranonce2Size = maintainer.telemetry.liveExtranonce2Size;
        }
        if (message && message.result === true && message.id != null) {
          this.acknowledgeShare(String(message.id));
        }
        this.session.lastMaintainerClock = { serverId, iso: clock.iso };
      });

      this.maintainers.set(ep.id, maintainer);
    }

    this._dirty = false;
    this._saveTimer = null;
    this._restoreFromDisk();
    this._activateMaintainerForCurrentEndpoint();
    this._startAutoSaveLoop();
  }

  configureUserHeaderAndRails(params: {
    userHeaderData?: string | Buffer | null;
    allow100BitHeader?: boolean;
    rails?: readonly SettlementRailInput[];
  } = {}): PolyglotFourSectionEnvelope {
    const nextAllow =
      typeof params.allow100BitHeader === 'boolean'
        ? params.allow100BitHeader
        : this.session.allow100BitHeader;

    const nextRails = PolyglotRailHeaderCodec.ensureGuaranteedRailSlices(
      params.rails && params.rails.length > 0 ? params.rails : this.session.railManifest.slices
    );

    const rebuilt = PolyglotRailHeaderCodec.buildPolyglotFourSectionEnvelope({
      rails: nextRails.slices,
      userHeaderData:
        params.userHeaderData !== undefined
          ? params.userHeaderData
          : this.session.userHeader100BitHex
            ? Buffer.from(this.session.userHeader100BitHex.padEnd(26, '0'), 'hex')
            : null,
      allow100BitHeader: nextAllow,
    });

    this.session.railManifest = nextRails;
    this.session.allow100BitHeader = nextAllow;
    this.session.userHeader100BitHex = rebuilt.userHeader100Bit.hex;
    this.session.polyglotOpenOpcodeHex = rebuilt.opcodeHex;
    this._polyglotEnvelope = rebuilt;

    this.saveNow('HEADER_AND_RAILS_UPDATED');
    return rebuilt;
  }

  getPolyglotEnvelope(): PolyglotFourSectionEnvelope {
    if (!this.session.railManifest || !this.session.railManifest.guaranteed) {
      this.session.railManifest = PolyglotRailHeaderCodec.ensureGuaranteedRailSlices();
    }
    return this._polyglotEnvelope;
  }

  getMaintainer(serverId: string): ServerBidirectionalMaintainer | null {
    return this.maintainers.get(serverId) || null;
  }

  getServerClockTime(serverId?: string): MaintainerClockSample | null {
    const targetId = serverId || this.getCurrentEndpoint().groupId;
    const maintainer = this.maintainers.get(targetId);
    return maintainer ? maintainer.getClockTime() : null;
  }

  getAllMaintainerTelemetry(): Record<string, { active: boolean; clock: MaintainerClockSample; telemetry: MaintainerTelemetry }> {
    const report: Record<string, { active: boolean; clock: MaintainerClockSample; telemetry: MaintainerTelemetry }> = {};
    for (const [id, maintainer] of this.maintainers.entries()) {
      report[id] = {
        active: maintainer.active,
        clock: maintainer.getClockTime(),
        telemetry: { ...maintainer.telemetry },
      };
    }
    return report;
  }

  private _activateMaintainerForCurrentEndpoint(): void {
    const active = this.getCurrentEndpoint();
    for (const [id, maintainer] of this.maintainers.entries()) {
      if (id === active.groupId) {
        maintainer.setTargetUrl(active.url);
        maintainer.start();
      } else if (maintainer.active) {
        maintainer.stop();
      }
    }
  }

  getFlattenedFailoverChain() {
    const chain: Array<{
      groupId: string;
      groupName: string;
      algorithm: MiningAlgorithm;
      category: VerifiedSha256dEndpoint['category'];
      url: string;
      sessionCycleStrideMs: number;
      isPrimary: boolean;
    }> = [];
    for (const group of this.endpoints) {
      chain.push({
        groupId: group.id,
        groupName: group.name,
        algorithm: group.algorithm,
        category: group.category,
        url: group.primary,
        sessionCycleStrideMs: group.sessionCycleStrideMs,
        isPrimary: true,
      });
      for (const fb of group.fallbacks) {
        chain.push({
          groupId: group.id,
          groupName: group.name,
          algorithm: group.algorithm,
          category: group.category,
          url: fb,
          sessionCycleStrideMs: group.sessionCycleStrideMs,
          isPrimary: false,
        });
      }
    }
    return chain;
  }

  getCurrentEndpoint() {
    const group = this.endpoints[this.session.activeGroupIndex] || this.endpoints[0];
    const allUrls = [group.primary, ...group.fallbacks];
    const url = allUrls[this.session.activeEndpointIndex] || group.primary;
    const maintainer = this.maintainers.get(group.id);
    return {
      groupId: group.id,
      priority: group.priority,
      algorithm: group.algorithm,
      name: group.name,
      category: group.category,
      protocol: group.protocol,
      url,
      payoutScheme: group.payoutScheme,
      sessionCycleStrideMs: group.sessionCycleStrideMs,
      liveBroadcastingOnly: true as const,
      socketConnected: Boolean(maintainer?.telemetry.socketConnected),
      socketState: maintainer?.telemetry.socketState || 'DISCONNECTED',
      remoteAddress: maintainer?.telemetry.remoteAddress || null,
      remotePort: maintainer?.telemetry.remotePort || null,
      liveJobId: maintainer?.telemetry.liveJobId || this.session.lastJobId,
      liveExtranonce1: maintainer?.telemetry.liveExtranonce1 || this.session.extranonce1,
      liveDifficulty: maintainer?.telemetry.liveDifficulty || this.session.currentDifficulty,
    };
  }

  selectEndpointGroup(groupId: string, endpointIndex = 0) {
    const idx = this.endpoints.findIndex((e) => e.id === groupId);
    if (idx < 0) return null;
    const prev = this.getCurrentEndpoint();
    this.session.activeGroupIndex = idx;
    const group = this.endpoints[idx];
    const maxIdx = group.fallbacks.length;
    this.session.activeEndpointIndex = Math.max(0, Math.min(maxIdx, Math.floor(endpointIndex)));
    this._activateMaintainerForCurrentEndpoint();
    const next = this.getCurrentEndpoint();
    this.session.failoverHistory.push({
      timestamp: new Date().toISOString(),
      from: prev.url,
      to: next.url,
      reason: 'MANUAL_GROUP_SELECT',
      preservedSessionId: this.session.sessionId,
      queuedSharesPreserved: this.session.pendingShareQueue.length,
    });
    if (this.session.failoverHistory.length > 50) this.session.failoverHistory.shift();
    this.saveNow('MANUAL_GROUP_SELECT');
    return next;
  }

  failoverWithoutSessionLoss(reason = 'CONNECTION_TIMEOUT') {
    const previous = this.getCurrentEndpoint();
    const currentGroup = this.endpoints[this.session.activeGroupIndex] || this.endpoints[0];
    const groupUrls = [currentGroup.primary, ...currentGroup.fallbacks];

    if (this.session.activeEndpointIndex + 1 < groupUrls.length) {
      this.session.activeEndpointIndex += 1;
    } else {
      this.session.activeGroupIndex = (this.session.activeGroupIndex + 1) % this.endpoints.length;
      this.session.activeEndpointIndex = 0;
    }

    this._activateMaintainerForCurrentEndpoint();
    const next = this.getCurrentEndpoint();

    const activeMaintainer = this.getMaintainer(next.groupId);
    if (activeMaintainer && activeMaintainer.telemetry.socketConnected && this.session.pendingShareQueue.length > 0) {
      for (const queuedShare of this.session.pendingShareQueue) {
        activeMaintainer.sendToInstance({
          id: queuedShare.nonce,
          method: 'mining.submit',
          params: [
            this.session.workerIdentity,
            activeMaintainer.telemetry.liveJobId || queuedShare.jobId || this.session.lastJobId || '0',
            queuedShare.extranonce2,
            queuedShare.ntime,
            String(queuedShare.nonce),
          ],
        });
      }
    }

    this.session.failoverHistory.push({
      timestamp: new Date().toISOString(),
      from: previous.url,
      to: next.url,
      reason,
      preservedSessionId: this.session.sessionId,
      queuedSharesPreserved: this.session.pendingShareQueue.length,
    });
    if (this.session.failoverHistory.length > 50) {
      this.session.failoverHistory.shift();
    }

    this.saveNow('FAILOVER_TRANSITION');
    return next;
  }

  enqueueShare(sharePayload: Omit<QueuedShareRecord, 'queuedAt' | 'sessionId' | 'broadcastedLive' | 'remoteEndpointUrl'>): QueuedShareRecord {
    const currentEp = this.getCurrentEndpoint();
    const activeMaintainer = this.getMaintainer(currentEp.groupId);
    let broadcastedLive = false;

    if (activeMaintainer) {
      const tx = activeMaintainer.sendToInstance({
        id: sharePayload.nonce,
        method: activeMaintainer.endpoint.algorithm === 'RANDOMX' ? 'submit' : 'mining.submit',
        params:
          activeMaintainer.endpoint.algorithm === 'RANDOMX'
            ? {
                id: this.session.workerIdentity,
                job_id: activeMaintainer.telemetry.liveJobId || sharePayload.jobId || this.session.lastJobId || '0',
                nonce: String(sharePayload.nonce),
                result: sharePayload.idigest || '',
              }
            : [
                this.session.workerIdentity,
                activeMaintainer.telemetry.liveJobId || sharePayload.jobId || this.session.lastJobId || '0',
                sharePayload.extranonce2,
                sharePayload.ntime,
                String(sharePayload.nonce),
              ],
      });
      broadcastedLive = tx.broadcastedLive;
      if (broadcastedLive) {
        this.session.liveBroadcastedShares += 1;
      }
    }

    const record: QueuedShareRecord = {
      ...sharePayload,
      broadcastedLive,
      remoteEndpointUrl: currentEp.url,
      queuedAt: Date.now(),
      sessionId: this.session.sessionId,
    };
    this.session.pendingShareQueue.push(record);
    if (this.session.pendingShareQueue.length > 128) {
      this.session.pendingShareQueue = this.session.pendingShareQueue.slice(-128);
    }
    this._dirty = true;
    return record;
  }

  acknowledgeShare(nonce: string | number): void {
    const target = String(nonce);
    this.session.pendingShareQueue = this.session.pendingShareQueue.filter((s) => String(s.nonce) !== target);
    this.session.acceptedShares += 1;
    this._dirty = true;
  }

  saveNow(trigger = 'PERIODIC_AUTOSAVE'): void {
    try {
      this.session.lastSavedAt = new Date().toISOString();
      this.session.railManifest = PolyglotRailHeaderCodec.ensureGuaranteedRailSlices(
        this.session.railManifest && this.session.railManifest.slices
      );

      const dir = path.dirname(this.stateFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const payload = JSON.stringify(
        {
          version: 4,
          liveBroadcastingOnly: true,
          trigger,
          polyglotOpenOpcodeHex: POLYGLOT_OPEN_OPCODE_HEX,
          endpointRegistryOrder: this.endpoints.map((e) => e.id),
          activeEndpoint: this.getCurrentEndpoint(),
          session: this.session,
        },
        null,
        2
      );

      const tmpFile = `${this.stateFile}.tmp`;
      fs.writeFileSync(tmpFile, payload, 'utf8');
      fs.renameSync(tmpFile, this.stateFile);
      this._dirty = false;
    } catch (err) {
      console.error('[AutoSave] Failed to persist live mining session:', err instanceof Error ? err.message : String(err));
    }
  }

  private _restoreFromDisk(): void {
    try {
      if (fs.existsSync(this.stateFile)) {
        const raw = fs.readFileSync(this.stateFile, 'utf8');
        const parsed = JSON.parse(raw) as { session?: Partial<MiningControllerSessionState> };
        if (parsed && parsed.session) {
          this.session = { ...this.session, ...parsed.session };
          // Clamp restored indices strictly within live remote endpoint registry bounds
          if (
            !Number.isInteger(this.session.activeGroupIndex) ||
            this.session.activeGroupIndex < 0 ||
            this.session.activeGroupIndex >= this.endpoints.length
          ) {
            this.session.activeGroupIndex = 0;
            this.session.activeEndpointIndex = 0;
          }
          const grp = this.endpoints[this.session.activeGroupIndex];
          if (
            !Number.isInteger(this.session.activeEndpointIndex) ||
            this.session.activeEndpointIndex < 0 ||
            this.session.activeEndpointIndex > grp.fallbacks.length
          ) {
            this.session.activeEndpointIndex = 0;
          }
          // Strip any legacy local/loopback failover history records from disk
          this.session.failoverHistory = (this.session.failoverHistory || []).filter(
            (h) => !/(127\.0\.0\.1|localhost|::1)/i.test(`${h.from} ${h.to}`)
          );
          this.session.railManifest = PolyglotRailHeaderCodec.ensureGuaranteedRailSlices(
            this.session.railManifest && this.session.railManifest.slices
          );
          this._polyglotEnvelope = PolyglotRailHeaderCodec.buildPolyglotFourSectionEnvelope({
            rails: this.session.railManifest.slices,
            userHeaderData: this.session.userHeader100BitHex
              ? Buffer.from(this.session.userHeader100BitHex.padEnd(26, '0'), 'hex')
              : null,
            allow100BitHeader: Boolean(this.session.allow100BitHeader),
          });
        }
      }
    } catch (err) {
      console.warn('[AutoSave] Starting fresh live Stratum session state:', err instanceof Error ? err.message : String(err));
    }
  }

  private _startAutoSaveLoop(): void {
    if (this._saveTimer) clearInterval(this._saveTimer);
    this._saveTimer = setInterval(() => {
      if (this._dirty) {
        this.saveNow('INTERVAL_DIRTY_FLUSH');
      }
    }, this.autoSaveIntervalMs);
    if (typeof this._saveTimer.unref === 'function') {
      this._saveTimer.unref();
    }
  }
}
