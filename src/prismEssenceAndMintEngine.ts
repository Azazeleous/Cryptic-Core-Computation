/**
 * Inner-Prism Procedural Receipt Essence, American CNN (Cryptic News Network) Daily Running Mint
 * & Canonical 12-Table SG-9 Provenance ER Store.
 *
 * Implements:
 *  1. Direct procedural receipt string embedding into each block's inner prism data.
 *  2. Deterministic Zodiac Sign + Coin Mint Location Weather & Hue + Emotional Feeling Code Structure.
 *  3. Genesis Root Newspaper Stamp Mark (2009-01-03T18:15:05Z) <-> Live American CNN (Cryptic News Network) correlation.
 *  4. Daily running mint ledger upon first coin mined per day:
 *     1 Coin Given · 1 Coin Taken · 1 Coin for Private Use ($charity).
 *  5. Canonical 12-table Provenance & Topology Store matching the ER diagram with strict REDACTED_* guards.
 */

import {
  GENESIS_NEWSPAPER_HEADLINE,
  GENESIS_NEWSPAPER_MS,
  GENESIS_NEWSPAPER_UTC,
  WGS84_A_M,
  canonicalSerialize,
  sha256HexSync,
} from './wgs84PicosecondEngine.ts';

export interface ZodiacProfile {
  sign: string;
  symbol: string;
  element: 'Fire' | 'Earth' | 'Air' | 'Water';
  month: number;
  day: number;
  cuspWindow: string;
}

export interface WeatherHueProfile {
  lat: number;
  lon: number;
  locationLabel: string;
  condition: string;
  temperatureC: number;
  solarPhase: 'Dawn' | 'Zenith' | 'Dusk' | 'Nocturne';
  hueDeg: number;
  saturationPct: number;
  lightnessPct: number;
  rgbHex: string;
  rgbNormalized: [number, number, number];
}

export interface EmotionalCodeStructure {
  code: string;
  moodLabel: string;
  valence: number; // -1..+1
  arousal: number; // 0..1
  resonanceNote: string;
}

export interface PrismEssenceRecord {
  blockIndex: number;
  prismId: number;
  receiptString: string;
  receiptDigestSha256: string;
  genesisRootStampUtc: string;
  genesisHeadline: string;
  liveCnnStampUtc: string;
  cnnEditionHeader: string;
  elapsedDaysSinceGenesis: number;
  elapsedPicosecondsSinceGenesis: string;
  zodiac: ZodiacProfile;
  weatherHue: WeatherHueProfile;
  emotionalCode: EmotionalCodeStructure;
  dailyMintAllocation: {
    dayKey: string;
    cycleIndex: number;
    coinsGiven: 1;
    coinsTaken: 1;
    coinsPrivateCharity: 1;
    triadicTag: '1_GIVEN / 1_TAKEN / 1_PRIVATE_CHARITY';
  };
}

export interface CnnDailyMintState {
  publicationName: string;
  edition: 'AMERICAN_US';
  genesisStampUtc: string;
  genesisHeadline: string;
  activeDayKey: string;
  firstCoinMinedToday: boolean;
  firstCoinTimestampUtc: string | null;
  liveStampUtc: string;
  elapsedDaysFromGenesis: number;
  elapsedSecondsFromGenesis: number;
  elapsedPicosecondsFromGenesis: string;
  dailyMintCycles: number;
  coinsGiven: number;
  coinsTaken: number;
  coinsPrivateCharity: number;
  totalDailyMinted: number;
  dailyHistory: Array<{
    cycle: number;
    blockIndex: number;
    timestampUtc: string;
    moodCode: string;
    zodiacSign: string;
    hueHex: string;
    given: number;
    taken: number;
    privateCharity: number;
  }>;
}

// ============================================================================
// 12-TABLE CANONICAL SG-9 PROVENANCE ER SCHEMA (STRICT REDACTED_* ENFORCEMENT)
// ============================================================================

export interface ErNodeRow {
  node_id: string;
  node_label: string;
  os_family: string;
  architecture: string;
  trust_state: string;
  host_key_sha256: string;
  auth_secret_ref: 'REDACTED_CREDENTIAL';
  last_seen_utc: string;
}

export interface ErDeviceRow {
  device_id: string;
  node_id: string;
  device_class: string;
  transport_interface: string;
  hw_fingerprint_sha256: string;
  hardware_serial: 'REDACTED_PII';
  adb_private_key: 'REDACTED_PRIVATE_KEY';
  registered_utc: string;
}

export interface ErIdentityRow {
  identity_id: string;
  principal_type: string;
  role_scope: string;
  public_key_sha256: string;
  operator_email: 'REDACTED_PII';
  password_hash: 'REDACTED_CREDENTIAL';
  oauth_token_blob: 'REDACTED_OAUTH_TOKEN';
  session_cookie: 'REDACTED_COOKIE';
}

export interface ErRoutingPolicyRow {
  policy_id: string;
  node_id: string;
  source_subsystem: string;
  target_adapter: string;
  fallback_policy_id: string | null;
  provider_api_key: 'REDACTED_API_KEY';
  effective_from_utc: string;
}

export interface ErMemorySegmentRow {
  segment_id: string;
  origin_node_id: string;
  parent_segment_id: string | null;
  engram_namespace: string;
  tier_class: string;
  content_sha256: string;
  byte_size: number;
  captured_utc: string;
}

export interface ErSyncSessionRow {
  session_id: string;
  source_node_id: string;
  target_node_id: string;
  source_device_id: string;
  transport_protocol: string;
  direction_mode: string;
  manifest_sha256: string;
  started_utc: string;
}

export interface ErEventRow {
  event_id: string;
  node_id: string;
  device_id: string | null;
  identity_id: string;
  sync_session_id: string;
  event_type: string;
  command_digest_sha256: string;
  occurred_utc: string;
}

export interface ErCommandRow {
  command_id: string;
  event_id: string;
  node_id: string;
  device_id: string | null;
  identity_id: string;
  sync_session_id: string;
  executable_name: string;
  command_digest_sha256: string;
  argv_secret_literal: 'REDACTED_CREDENTIAL';
  exit_code: number;
  executed_utc: string;
}

export interface ErArtifactRow {
  artifact_id: string;
  origin_node_id: string;
  canonical_path: string;
  sha256_digest: string;
  byte_size: number;
  git_first_commit_sha: string;
  sensitivity_level: string;
  fs_mtime_utc: string;
}

export interface ErSnapshotRow {
  snapshot_id: string;
  node_id: string;
  sync_session_id: string;
  parent_snapshot_id: string | null;
  root_tree_sha256: string;
  storage_backend: string;
  created_utc: string;
}

export interface ErRollbackPointRow {
  rollback_id: string;
  snapshot_id: string;
  triggered_by_event_id: string;
  target_node_id: string;
  pre_rollback_sha256: string;
  post_rollback_sha256: string;
  executed_utc: string;
}

export interface ErProvenanceRecordRow {
  provenance_id: string;
  artifact_id: string;
  event_id: string;
  segment_id: string;
  verified_by_identity_id: string;
  command_id: string;
  parent_provenance_id: string | null;
  lineage_stage: string;
  evidence_class: string;
  entry_sha256: string;
}

export interface Sg9ProvenanceDatabase {
  nodes: ErNodeRow[];
  devices: ErDeviceRow[];
  identities: ErIdentityRow[];
  routing_policies: ErRoutingPolicyRow[];
  memory_segments: ErMemorySegmentRow[];
  sync_sessions: ErSyncSessionRow[];
  events: ErEventRow[];
  commands: ErCommandRow[];
  artifacts: ErArtifactRow[];
  snapshots: ErSnapshotRow[];
  rollback_points: ErRollbackPointRow[];
  provenance_records: ErProvenanceRecordRow[];
}

// ============================================================================
// ZODIAC, WEATHER HUE & EMOTIONAL CODE COMPUTATION
// ============================================================================

export function computeZodiacProfile(dateInput: Date): ZodiacProfile {
  const month = dateInput.getUTCMonth() + 1;
  const day = dateInput.getUTCDate();

  const signs: Array<{
    sign: string;
    symbol: string;
    element: 'Fire' | 'Earth' | 'Air' | 'Water';
    startMonth: number;
    startDay: number;
    endMonth: number;
    endDay: number;
    window: string;
  }> = [
    { sign: 'Capricorn', symbol: '♑', element: 'Earth', startMonth: 12, startDay: 22, endMonth: 1, endDay: 19, window: 'Dec 22 – Jan 19' },
    { sign: 'Aquarius', symbol: '♒', element: 'Air', startMonth: 1, startDay: 20, endMonth: 2, endDay: 18, window: 'Jan 20 – Feb 18' },
    { sign: 'Pisces', symbol: '♓', element: 'Water', startMonth: 2, startDay: 19, endMonth: 3, endDay: 20, window: 'Feb 19 – Mar 20' },
    { sign: 'Aries', symbol: '♈', element: 'Fire', startMonth: 3, startDay: 21, endMonth: 4, endDay: 19, window: 'Mar 21 – Apr 19' },
    { sign: 'Taurus', symbol: '♉', element: 'Earth', startMonth: 4, startDay: 20, endMonth: 5, endDay: 20, window: 'Apr 20 – May 20' },
    { sign: 'Gemini', symbol: '♊', element: 'Air', startMonth: 5, startDay: 21, endMonth: 6, endDay: 20, window: 'May 21 – Jun 20' },
    { sign: 'Cancer', symbol: '♋', element: 'Water', startMonth: 6, startDay: 21, endMonth: 7, endDay: 22, window: 'Jun 21 – Jul 22' },
    { sign: 'Leo', symbol: '♌', element: 'Fire', startMonth: 7, startDay: 23, endMonth: 8, endDay: 22, window: 'Jul 23 – Aug 22' },
    { sign: 'Virgo', symbol: '♍', element: 'Earth', startMonth: 8, startDay: 23, endMonth: 9, endDay: 22, window: 'Aug 23 – Sep 22' },
    { sign: 'Libra', symbol: '♎', element: 'Air', startMonth: 9, startDay: 23, endMonth: 10, endDay: 22, window: 'Sep 23 – Oct 22' },
    { sign: 'Scorpio', symbol: '♏', element: 'Water', startMonth: 10, startDay: 23, endMonth: 11, endDay: 21, window: 'Oct 23 – Nov 21' },
    { sign: 'Sagittarius', symbol: '♐', element: 'Fire', startMonth: 11, startDay: 22, endMonth: 12, endDay: 21, window: 'Nov 22 – Dec 21' },
  ];

  for (const s of signs) {
    if (s.startMonth === 12) {
      if ((month === 12 && day >= s.startDay) || (month === 1 && day <= s.endDay)) {
        return { sign: s.sign, symbol: s.symbol, element: s.element, month, day, cuspWindow: s.window };
      }
    } else if ((month === s.startMonth && day >= s.startDay) || (month === s.endMonth && day <= s.endDay)) {
      return { sign: s.sign, symbol: s.symbol, element: s.element, month, day, cuspWindow: s.window };
    }
  }
  return { sign: 'Sagittarius', symbol: '♐', element: 'Fire', month, day, cuspWindow: 'Nov 22 – Dec 21' };
}

function hslToRgbTuple(hDeg: number, sPct: number, lPct: number): { hex: string; norm: [number, number, number] } {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const r = s === 0 ? l : hue2rgb(h + 1 / 3);
  const g = s === 0 ? l : hue2rgb(h);
  const b = s === 0 ? l : hue2rgb(h - 1 / 3);
  const toHex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return {
    hex: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
    norm: [Number(r.toFixed(4)), Number(g.toFixed(4)), Number(b.toFixed(4))],
  };
}

export function computeLocationWeatherHue(
  lat: number,
  lon: number,
  locationLabel: string,
  dateInput: Date,
  receiptDigest: string,
  zodiac: ZodiacProfile
): WeatherHueProfile {
  const month = dateInput.getUTCMonth() + 1;
  const utcHour = dateInput.getUTCHours() + dateInput.getUTCMinutes() / 60;
  const localSolarHour = (((utcHour + lon / 15) % 24) + 24) % 24;

  let solarPhase: WeatherHueProfile['solarPhase'] = 'Nocturne';
  if (localSolarHour >= 5 && localSolarHour < 9.5) solarPhase = 'Dawn';
  else if (localSolarHour >= 9.5 && localSolarHour < 16.5) solarPhase = 'Zenith';
  else if (localSolarHour >= 16.5 && localSolarHour < 20.5) solarPhase = 'Dusk';

  const absLat = Math.abs(lat);
  const seasonalCos = Math.cos(((month - (lat >= 0 ? 7 : 1)) / 12) * Math.PI * 2);
  const baseTemp = 28 - absLat * 0.48 + seasonalCos * 11.5;
  const entropyByte = parseInt(receiptDigest.slice(0, 4), 16) || 0;
  const entropyFrac = (entropyByte % 1000) / 1000;
  const temperatureC = Number((baseTemp + (entropyFrac - 0.5) * 6.0).toFixed(1));

  const conditionsByElement: Record<ZodiacProfile['element'], string[]> = {
    Fire: ['Clear Solar Radiance', 'Dry Amber Thermal', 'Stratospheric Prism Glow'],
    Earth: ['Crisp Barometric Calm', 'High-Pressure Jade Haze', 'Frost-Lit Granite Sky'],
    Air: ['Jetstream Cirrus', 'Electrified Ionosphere', 'Clear Azure Meridian'],
    Water: ['Oceanic Mist Front', 'Rain-Washed Cobalt Dawn', 'Auroral Vapor Drift'],
  };
  const condList = conditionsByElement[zodiac.element];
  const condition = condList[entropyByte % condList.length];

  // Deterministic celestial + weather + digest hue blend
  const elementBaseHue: Record<ZodiacProfile['element'], number> = {
    Fire: 28,    // ember / gold
    Earth: 142,  // jade / emerald
    Air: 196,    // azure / cyan
    Water: 258,  // cobalt / violet
  };
  const solarShift = solarPhase === 'Dawn' ? 18 : solarPhase === 'Zenith' ? 0 : solarPhase === 'Dusk' ? -24 : 38;
  const digestMod = (parseInt(receiptDigest.slice(4, 8), 16) % 54) - 27;
  const hueDeg = (((elementBaseHue[zodiac.element] + solarShift + digestMod) % 360) + 360) % 360;
  const saturationPct = Math.round(72 + (entropyByte % 24));
  const lightnessPct = solarPhase === 'Zenith' ? 58 : solarPhase === 'Nocturne' ? 48 : 54;
  const { hex, norm } = hslToRgbTuple(hueDeg, saturationPct, lightnessPct);

  return {
    lat,
    lon,
    locationLabel,
    condition,
    temperatureC,
    solarPhase,
    hueDeg,
    saturationPct,
    lightnessPct,
    rgbHex: hex,
    rgbNormalized: norm,
  };
}

export function computeEmotionalCode(
  zodiac: ZodiacProfile,
  weather: WeatherHueProfile,
  receiptDigest: string
): EmotionalCodeStructure {
  const b0 = parseInt(receiptDigest.slice(8, 10), 16) || 128;
  const b1 = parseInt(receiptDigest.slice(10, 12), 16) || 128;
  const valence = Number((((b0 / 255) * 1.4 - 0.35)).toFixed(3));
  const arousal = Number((0.35 + (b1 / 255) * 0.62).toFixed(3));

  const moods: Array<{ minV: number; minA: number; label: string; codePrefix: string }> = [
    { minV: 0.45, minA: 0.65, label: 'LUMINOUS_EUPHORIA', codePrefix: 'EM-LUM' },
    { minV: 0.20, minA: 0.50, label: 'LUCID_SERENITY', codePrefix: 'EM-LUC' },
    { minV: 0.0, minA: 0.70, label: 'FOCUSED_IGNITION', codePrefix: 'EM-IGN' },
    { minV: -0.2, minA: 0.35, label: 'CONTEMPLATIVE_DRIFT', codePrefix: 'EM-CNT' },
    { minV: -1.0, minA: 0.0, label: 'SOLAR_RESOLVE', codePrefix: 'EM-RSL' },
  ];
  const matched = moods.find((m) => valence >= m.minV && arousal >= m.minA) || moods[moods.length - 1];
  const code = `${matched.codePrefix}-${zodiac.sign.slice(0, 3).toUpperCase()}-${Math.round(weather.hueDeg)}H-${receiptDigest.slice(0, 6).toUpperCase()}`;

  return {
    code,
    moodLabel: matched.label,
    valence,
    arousal,
    resonanceNote: `${zodiac.symbol} ${zodiac.sign} (${zodiac.element}) · ${weather.condition} (${weather.temperatureC}°C, ${weather.solarPhase}) · Hue ${Math.round(weather.hueDeg)}°`,
  };
}

// ============================================================================
// MAIN PRISM ESSENCE + CNN DAILY MINT + SG-9 ER STORE MANAGER
// ============================================================================

export class PrismEssenceAndCnnMintEngine {
  private prismEssenceMap = new Map<number, PrismEssenceRecord>();
  private latestEssence: PrismEssenceRecord | null = null;
  private defaultLocation = { lat: 34.7465, lon: -92.2896, label: 'Little Rock US · CNN Mirror' };

  private cnnMint: CnnDailyMintState;
  private sg9Db: Sg9ProvenanceDatabase;

  constructor() {
    const now = new Date();
    const dayKey = now.toISOString().slice(0, 10);
    const deltaMs = Math.max(0, now.getTime() - GENESIS_NEWSPAPER_MS);
    const deltaPs = BigInt(deltaMs) * 1_000_000_000n;

    this.cnnMint = {
      publicationName: 'CNN (Cryptic News Network)',
      edition: 'AMERICAN_US',
      genesisStampUtc: GENESIS_NEWSPAPER_UTC,
      genesisHeadline: GENESIS_NEWSPAPER_HEADLINE,
      activeDayKey: dayKey,
      firstCoinMinedToday: false,
      firstCoinTimestampUtc: null,
      liveStampUtc: now.toISOString(),
      elapsedDaysFromGenesis: Number((deltaMs / 86_400_000).toFixed(4)),
      elapsedSecondsFromGenesis: Math.floor(deltaMs / 1000),
      elapsedPicosecondsFromGenesis: deltaPs.toString(),
      dailyMintCycles: 0,
      coinsGiven: 0,
      coinsTaken: 0,
      coinsPrivateCharity: 0,
      totalDailyMinted: 0,
      dailyHistory: [],
    };

    const bootIso = now.toISOString();
    const hostKeySha = sha256HexSync(`GAIA_HOST|${WGS84_A_M}|${bootIso}`);
    this.sg9Db = {
      nodes: [
        {
          node_id: 'NODE-GAIA-PRIMARY',
          node_label: 'GAIA-NEXUS-4D-WEBGL',
          os_family: 'Browser/Linux-Node',
          architecture: 'x86_64/wasm-simd',
          trust_state: 'VERIFIED_GENESIS',
          host_key_sha256: hostKeySha,
          auth_secret_ref: 'REDACTED_CREDENTIAL',
          last_seen_utc: bootIso,
        },
        {
          node_id: 'NODE-CNN-QUINE-RELAY',
          node_label: 'CNN-US-QUINE-SPINDLE',
          os_family: 'Express-TS/Py3',
          architecture: 'x86_64/crt-462',
          trust_state: 'SYNCHRONIZED',
          host_key_sha256: sha256HexSync(`QUINE_RELAY|${hostKeySha}`),
          auth_secret_ref: 'REDACTED_CREDENTIAL',
          last_seen_utc: bootIso,
        },
      ],
      devices: [
        {
          device_id: 'DEV-SIMD-MINER-01',
          node_id: 'NODE-GAIA-PRIMARY',
          device_class: 'WEB_WORKER_SIMD_ARRAY',
          transport_interface: 'BroadcastChannel/WASM',
          hw_fingerprint_sha256: sha256HexSync(`HW|SIMD|${bootIso}`),
          hardware_serial: 'REDACTED_PII',
          adb_private_key: 'REDACTED_PRIVATE_KEY',
          registered_utc: bootIso,
        },
      ],
      identities: [
        {
          identity_id: 'ID-ARCHITECT-CRYPTIC',
          principal_type: 'ARCHITECT_EXAMINER',
          role_scope: 'SG9_PROVENANCE_AUDIT',
          public_key_sha256: sha256HexSync('The Architect / Nexus / Cryptic News LLC'),
          operator_email: 'REDACTED_PII',
          password_hash: 'REDACTED_CREDENTIAL',
          oauth_token_blob: 'REDACTED_OAUTH_TOKEN',
          session_cookie: 'REDACTED_COOKIE',
        },
      ],
      routing_policies: [
        {
          policy_id: 'POL-OCTAVE-M6',
          node_id: 'NODE-GAIA-PRIMARY',
          source_subsystem: 'STRATUM_POW_WORKER',
          target_adapter: 'QUINE_CRT_462_SPROCKET',
          fallback_policy_id: 'POL-STANDARD-GOLDEN',
          provider_api_key: 'REDACTED_API_KEY',
          effective_from_utc: bootIso,
        },
      ],
      memory_segments: [],
      sync_sessions: [],
      events: [],
      commands: [],
      artifacts: [],
      snapshots: [],
      rollback_points: [],
      provenance_records: [],
    };
  }

  public setLocation(lat: number, lon: number, label?: string): void {
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      this.defaultLocation = {
        lat,
        lon,
        label: label || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
      };
    }
  }

  public getLocation(): { lat: number; lon: number; label: string } {
    return { ...this.defaultLocation };
  }

  public bindProceduralReceiptToPrism(params: {
    blockIndex: number;
    prismId?: number;
    receiptString: string;
    timestampIso?: string;
    lat?: number;
    lon?: number;
    locationLabel?: string;
    advanceCnnDailyMint?: boolean;
  }): PrismEssenceRecord {
    const now = params.timestampIso ? new Date(params.timestampIso) : new Date();
    const validDate = Number.isNaN(now.getTime()) ? new Date() : now;
    const liveIso = validDate.toISOString();
    const dayKey = liveIso.slice(0, 10);

    // Roll over daily running mint on UTC publication day change
    if (this.cnnMint.activeDayKey !== dayKey) {
      this.cnnMint.activeDayKey = dayKey;
      this.cnnMint.firstCoinMinedToday = false;
      this.cnnMint.firstCoinTimestampUtc = null;
      this.cnnMint.dailyMintCycles = 0;
      this.cnnMint.coinsGiven = 0;
      this.cnnMint.coinsTaken = 0;
      this.cnnMint.coinsPrivateCharity = 0;
      this.cnnMint.totalDailyMinted = 0;
      this.cnnMint.dailyHistory = [];
    }

    const deltaMs = Math.max(0, validDate.getTime() - GENESIS_NEWSPAPER_MS);
    const deltaPs = BigInt(deltaMs) * 1_000_000_000n;
    const elapsedDays = Number((deltaMs / 86_400_000).toFixed(4));

    const receiptDigestSha256 = sha256HexSync(
      `${params.receiptString}|${GENESIS_NEWSPAPER_UTC}|${liveIso}|BLK=${params.blockIndex}`
    );

    const zodiac = computeZodiacProfile(validDate);
    const lat = params.lat ?? this.defaultLocation.lat;
    const lon = params.lon ?? this.defaultLocation.lon;
    const locLabel = params.locationLabel ?? this.defaultLocation.label;
    const weatherHue = computeLocationWeatherHue(lat, lon, locLabel, validDate, receiptDigestSha256, zodiac);
    const emotionalCode = computeEmotionalCode(zodiac, weatherHue, receiptDigestSha256);

    const shouldAdvanceMint = params.advanceCnnDailyMint !== false;
    if (shouldAdvanceMint) {
      if (!this.cnnMint.firstCoinMinedToday) {
        this.cnnMint.firstCoinMinedToday = true;
        this.cnnMint.firstCoinTimestampUtc = liveIso;
      }
      this.cnnMint.dailyMintCycles += 1;
      // Strict triadic rule: 1 coin given · 1 coin taken · 1 coin for private use ($charity)
      this.cnnMint.coinsGiven += 1;
      this.cnnMint.coinsTaken += 1;
      this.cnnMint.coinsPrivateCharity += 1;
      this.cnnMint.totalDailyMinted =
        this.cnnMint.coinsGiven + this.cnnMint.coinsTaken + this.cnnMint.coinsPrivateCharity;
      this.cnnMint.liveStampUtc = liveIso;
      this.cnnMint.elapsedDaysFromGenesis = elapsedDays;
      this.cnnMint.elapsedSecondsFromGenesis = Math.floor(deltaMs / 1000);
      this.cnnMint.elapsedPicosecondsFromGenesis = deltaPs.toString();

      this.cnnMint.dailyHistory.push({
        cycle: this.cnnMint.dailyMintCycles,
        blockIndex: params.blockIndex,
        timestampUtc: liveIso,
        moodCode: emotionalCode.code,
        zodiacSign: `${zodiac.symbol} ${zodiac.sign}`,
        hueHex: weatherHue.rgbHex,
        given: this.cnnMint.coinsGiven,
        taken: this.cnnMint.coinsTaken,
        privateCharity: this.cnnMint.coinsPrivateCharity,
      });
      if (this.cnnMint.dailyHistory.length > 120) {
        this.cnnMint.dailyHistory.shift();
      }
    }

    const prismId = params.prismId ?? params.blockIndex * 4;
    const record: PrismEssenceRecord = {
      blockIndex: params.blockIndex,
      prismId,
      receiptString: params.receiptString,
      receiptDigestSha256,
      genesisRootStampUtc: GENESIS_NEWSPAPER_UTC,
      genesisHeadline: GENESIS_NEWSPAPER_HEADLINE,
      liveCnnStampUtc: liveIso,
      cnnEditionHeader: `CNN (Cryptic News Network) · US Edition · ${dayKey}`,
      elapsedDaysSinceGenesis: elapsedDays,
      elapsedPicosecondsSinceGenesis: deltaPs.toString(),
      zodiac,
      weatherHue,
      emotionalCode,
      dailyMintAllocation: {
        dayKey,
        cycleIndex: this.cnnMint.dailyMintCycles,
        coinsGiven: 1,
        coinsTaken: 1,
        coinsPrivateCharity: 1,
        triadicTag: '1_GIVEN / 1_TAKEN / 1_PRIVATE_CHARITY',
      },
    };

    this.prismEssenceMap.set(params.blockIndex, record);
    this.latestEssence = record;

    // Record inside canonical SG-9 12-table Provenance ER Database
    this.recordSg9ProvenanceCycle(record);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia-prism-essence-updated', { detail: record }));
      window.dispatchEvent(new CustomEvent('gaia-cnn-mint-updated', { detail: this.getCnnMintStatus() }));
    }

    return record;
  }

  public recordSg9ProvenanceCycle(essence: PrismEssenceRecord, artifactPath?: string): void {
    const idx = this.sg9Db.provenance_records.length + 1;
    const nowIso = essence.liveCnnStampUtc;
    const sessionId = `SESS-CNN-${idx}`;
    const segId = `SEG-PRISM-${essence.blockIndex}`;
    const evtId = `EVT-MINT-${idx}`;
    const cmdId = `CMD-RECEIPT-${idx}`;
    const artId = `ART-PRISM-${idx}`;
    const snapId = `SNAP-${idx}`;
    const rbId = `RB-${idx}`;
    const provId = `PROV-${idx}`;

    const prevSeg = this.sg9Db.memory_segments.at(-1)?.segment_id ?? null;
    const prevSnap = this.sg9Db.snapshots.at(-1)?.snapshot_id ?? null;
    const prevProv = this.sg9Db.provenance_records.at(-1)?.provenance_id ?? null;

    const cmdDigest = sha256HexSync(`bindProceduralReceiptToPrism|blk=${essence.blockIndex}|${essence.receiptDigestSha256}`);
    const manifestSha = sha256HexSync(canonicalSerialize(essence));

    this.sg9Db.sync_sessions.push({
      session_id: sessionId,
      source_node_id: 'NODE-GAIA-PRIMARY',
      target_node_id: 'NODE-CNN-QUINE-RELAY',
      source_device_id: 'DEV-SIMD-MINER-01',
      transport_protocol: 'QUINE_WEBSOCKET_CRT462',
      direction_mode: 'BIDIRECTIONAL_ISOMORPHIC',
      manifest_sha256: manifestSha,
      started_utc: nowIso,
    });

    this.sg9Db.memory_segments.push({
      segment_id: segId,
      origin_node_id: 'NODE-GAIA-PRIMARY',
      parent_segment_id: prevSeg,
      engram_namespace: `prism.essence.${essence.zodiac.sign.toLowerCase()}`,
      tier_class: 'INNER_PRISM_EMOTIONAL_CORE',
      content_sha256: essence.receiptDigestSha256,
      byte_size: new TextEncoder().encode(essence.receiptString).length,
      captured_utc: nowIso,
    });

    this.sg9Db.events.push({
      event_id: evtId,
      node_id: 'NODE-GAIA-PRIMARY',
      device_id: 'DEV-SIMD-MINER-01',
      identity_id: 'ID-ARCHITECT-CRYPTIC',
      sync_session_id: sessionId,
      event_type: 'PRISM_RECEIPT_BOUND_AND_CNN_MINTED',
      command_digest_sha256: cmdDigest,
      occurred_utc: nowIso,
    });

    this.sg9Db.commands.push({
      command_id: cmdId,
      event_id: evtId,
      node_id: 'NODE-GAIA-PRIMARY',
      device_id: 'DEV-SIMD-MINER-01',
      identity_id: 'ID-ARCHITECT-CRYPTIC',
      sync_session_id: sessionId,
      executable_name: 'bindProceduralReceiptToPrism',
      command_digest_sha256: cmdDigest,
      argv_secret_literal: 'REDACTED_CREDENTIAL',
      exit_code: 0,
      executed_utc: nowIso,
    });

    this.sg9Db.artifacts.push({
      artifact_id: artId,
      origin_node_id: 'NODE-GAIA-PRIMARY',
      canonical_path: artifactPath || `runtime://prism/block/${essence.blockIndex}/essence.json`,
      sha256_digest: manifestSha,
      byte_size: canonicalSerialize(essence).length,
      git_first_commit_sha: sha256HexSync(GENESIS_NEWSPAPER_UTC),
      sensitivity_level: 'INTERNAL_AUDIT_VERIFIED',
      fs_mtime_utc: nowIso,
    });

    this.sg9Db.snapshots.push({
      snapshot_id: snapId,
      node_id: 'NODE-GAIA-PRIMARY',
      sync_session_id: sessionId,
      parent_snapshot_id: prevSnap,
      root_tree_sha256: manifestSha,
      storage_backend: 'JSZIP_VHD_INDEXEDDB',
      created_utc: nowIso,
    });

    this.sg9Db.rollback_points.push({
      rollback_id: rbId,
      snapshot_id: snapId,
      triggered_by_event_id: evtId,
      target_node_id: 'NODE-GAIA-PRIMARY',
      pre_rollback_sha256: this.sg9Db.snapshots.at(-2)?.root_tree_sha256 ?? '0'.repeat(64),
      post_rollback_sha256: manifestSha,
      executed_utc: nowIso,
    });

    this.sg9Db.provenance_records.push({
      provenance_id: provId,
      artifact_id: artId,
      event_id: evtId,
      segment_id: segId,
      verified_by_identity_id: 'ID-ARCHITECT-CRYPTIC',
      command_id: cmdId,
      parent_provenance_id: prevProv,
      lineage_stage: `CNN_DAY_${essence.dailyMintAllocation.dayKey}_CYCLE_${essence.dailyMintAllocation.cycleIndex}`,
      evidence_class: 'KNOWN_PRESENT_VERIFIED',
      entry_sha256: sha256HexSync(`${provId}|${manifestSha}|${cmdDigest}`),
    });

    // Cap rolling memory arrays to prevent unbounded heap growth
    for (const arr of [
      this.sg9Db.sync_sessions,
      this.sg9Db.memory_segments,
      this.sg9Db.events,
      this.sg9Db.commands,
      this.sg9Db.artifacts,
      this.sg9Db.snapshots,
      this.sg9Db.rollback_points,
      this.sg9Db.provenance_records,
    ] as Array<unknown[]>) {
      if (arr.length > 64) arr.shift();
    }
  }

  public getEssenceForBlock(blockIndex: number): PrismEssenceRecord | null {
    return this.prismEssenceMap.get(blockIndex) ?? null;
  }

  public getLatestEssence(): PrismEssenceRecord | null {
    return this.latestEssence;
  }

  public getAllEssences(): PrismEssenceRecord[] {
    return Array.from(this.prismEssenceMap.values());
  }

  public getCnnMintStatus(): CnnDailyMintState {
    const now = new Date();
    const deltaMs = Math.max(0, now.getTime() - GENESIS_NEWSPAPER_MS);
    return {
      ...this.cnnMint,
      liveStampUtc: now.toISOString(),
      elapsedDaysFromGenesis: Number((deltaMs / 86_400_000).toFixed(4)),
      elapsedSecondsFromGenesis: Math.floor(deltaMs / 1000),
      elapsedPicosecondsFromGenesis: (BigInt(deltaMs) * 1_000_000_000n).toString(),
      dailyHistory: [...this.cnnMint.dailyHistory],
    };
  }

  public getSg9ProvenanceDb(): Sg9ProvenanceDatabase {
    return {
      nodes: [...this.sg9Db.nodes],
      devices: [...this.sg9Db.devices],
      identities: [...this.sg9Db.identities],
      routing_policies: [...this.sg9Db.routing_policies],
      memory_segments: [...this.sg9Db.memory_segments],
      sync_sessions: [...this.sg9Db.sync_sessions],
      events: [...this.sg9Db.events],
      commands: [...this.sg9Db.commands],
      artifacts: [...this.sg9Db.artifacts],
      snapshots: [...this.sg9Db.snapshots],
      rollback_points: [...this.sg9Db.rollback_points],
      provenance_records: [...this.sg9Db.provenance_records],
    };
  }
}

export const globalPrismEssenceEngine = new PrismEssenceAndCnnMintEngine();
