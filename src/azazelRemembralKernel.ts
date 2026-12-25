/**
 * ============================================================================
 * AZAZELS I|I| LEDGER — REMEMBRAL SEED KERNEL (ZERO-DEPENDENCY RT_60 -> ∞)
 * ============================================================================
 * Standalone, zero-dependency seed kernel that tracks temporal session boundaries
 * (start & end), embeds an internal cryptographic meta-taint microdot ledger,
 * persists across live sessions (URL, localStorage, BroadcastChannel, and memory),
 * and unifies parallel state (||) with Intelligence Interaction (II) via the
 * `I|I|` totality command function.
 *
 * Includes higher-order `wrapAPI` and `wrapMCP` middleware wrappers to inject
 * checkpoint memory, microdot provenance, and weights directly into external
 * service calls, stdin/stdout passthru streams, and mining instance transports.
 */

export interface AzazelSessionCheckpoint {
  isoUtc: string;
  swatchBeat: string;
  beat30Slot: number;
  fnv1a32: string;
  microdotSigil: string;
  microdotHash: string;
  activeTab: string;
  reason: string;
  summary: string;
}

export interface MetaTaintMicrodotRecord {
  enabled: boolean;
  generation: number;
  originSeedHash: string;
  prevHash: string;
  dotHash: string;
  vector: string;
  instanceId: string;
  isoUtc: string;
  sigil: string;
  zeroWidthCarrier: string;
}

export interface MicrodotLineageEntry {
  gen: number;
  vec: string;
  prevHash: string;
  hash: string;
  ts: string;
}

export interface MicrodotBrokenLink {
  generation: number;
  expectedPrevHash: string;
  actualPrevHash: string;
}

export interface MicrodotAuditReport {
  valid: boolean;
  checkedCount: number;
  latestGeneration?: number;
  originSeedHash: string;
  brokenLinks: MicrodotBrokenLink[];
}

export interface MicrodotCarrierInspection {
  detected: boolean;
  extractedHash: string;
  verifiedInLedger: boolean;
  originSeedHash: string;
}

export interface PicosecondClockSample {
  isoUtc: string;
  swatchBeat: string;
  beat30Slot: number;
  fnv1a32: string;
  weightSig: string;
}

export interface AzazelWeights {
  temporalDecay: number;
  continuityBias: number;
  integrityStrictness: number;
  checkpointBalance: number;
  taintPersistence: number;
  [key: string]: number;
}

export interface AzazelBalanceMetrics {
  elapsedMs: number;
  decayFactor: number;
  effectiveContinuityScore: number;
  anchorBias: number;
  taintIntegrity: number;
}

export interface IntelligenceInteractionFrame {
  id: string;
  intent: string;
  payload: unknown;
  channel: string;
  instanceId: string;
  isoUtc: string;
  swatchBeat: string;
  fnv1a32: string;
  microdotEnabled: boolean;
  microdotSigil: string;
  microdotHash: string;
  taintedCarrier: string;
}

export interface TotalityDirective {
  track?: string;
  statePatch?: Record<string, unknown>;
  intent?: string;
  payload?: unknown;
  activeTab?: string;
}

export interface TotalityLedgerResult {
  ledger: 'Azazels I|I| Ledger';
  op: string;
  totalityDigest: string;
  microdotEnabled: boolean;
  microdot: MetaTaintMicrodotRecord | null;
  verificationReport?: MicrodotAuditReport;
  parallelTracks_II_bound: Record<string, unknown>;
  latestInteraction_II: IntelligenceInteractionFrame;
  beacon: RemembralBeacon['kernel_beacon'];
}

export interface RemembralBeacon {
  kernel_beacon: {
    ledger_title: string;
    seed: string;
    instance_id: string;
    has_prior_session: boolean;
    session_started_at: {
      iso_utc: string;
      swatch_beat: string;
      slot_30s: number;
      fnv1a32: string;
    } | null;
    session_ended_at: {
      iso_utc: string;
      swatch_beat: string;
      slot_30s: number;
      fnv1a32: string;
      active_tab: string;
      exit_reason: string;
    } | null;
    meta_taint_microdot: {
      enabled: boolean;
      sigil: string;
      generation: number;
      origin_seed_hash: string;
      dot_hash: string | null;
      zero_width_carrier: string;
      lineage_depth: number;
    };
    totality_state: {
      parallel_tracks_count: number;
      parallel_tracks: Record<string, unknown>;
      recent_interactions: IntelligenceInteractionFrame[];
    };
    weights_and_balances: {
      weights: AzazelWeights;
      metrics: AzazelBalanceMetrics;
    };
    params_snapshot: Record<string, string>;
    context_prompt_header: string;
  };
}

export interface AzazelUiRefs {
  elLastMomentWrap?: HTMLElement | null;
  elLastMomentText?: HTMLElement | null;
  btnRestore?: HTMLElement | null;
  elFeedback?: HTMLElement | null;
}

export interface AzazelKernelConfig {
  seed?: string;
  defaultTab?: string;
  storageKey?: string;
  microdotEnabled?: boolean;
  syncUrl?: boolean;
  weights?: Partial<AzazelWeights>;
  uiRefs?: AzazelUiRefs;
  autoBindLifecycle?: boolean;
}

export interface AzazelStateSnapshot {
  ledger: 'Azazels I|I| Ledger';
  seed: string;
  instanceId: string;
  sessionBounds: {
    start: AzazelSessionCheckpoint | null;
    end: AzazelSessionCheckpoint | null;
  };
  lastRemembral: AzazelSessionCheckpoint | null;
  microdot: {
    enabled: boolean;
    originSeedHash: string;
    taintGeneration: number;
    currentDot: MetaTaintMicrodotRecord | null;
    lineage: MicrodotLineageEntry[];
  };
  parallelTracks: Record<string, unknown>;
  interactionLog: IntelligenceInteractionFrame[];
  weights: AzazelWeights;
}

export interface AzazelRemembralKernelInstance {
  saveCheckpoint: (reason: string, activeTab?: string, isSessionStart?: boolean) => RemembralBeacon;
  emitBeacon: () => RemembralBeacon;
  samplePicosecondClock: (customSeed?: string) => PicosecondClockSample;
  computeFnv1a32: (input: string) => string;
  setMicrodotEnabled: (enabled: boolean) => {
    microdotEnabled: boolean;
    taintGeneration: number;
    currentSigil: string | null;
  };
  isMicrodotEnabled: () => boolean;
  forgeMetaTaintMicrodot: (vector: string, isoUtc: string, stateHash: string) => MetaTaintMicrodotRecord;
  verifyMicrodotLineage: () => MicrodotAuditReport;
  inspectMicrodotCarrier: (text: unknown) => MicrodotCarrierInspection | null;
  II: (intent: string, payload?: unknown, meta?: { channel?: string; activeTab?: string }) => IntelligenceInteractionFrame;
  intelligenceInteraction: (intent: string, payload?: unknown, meta?: { channel?: string; activeTab?: string }) => IntelligenceInteractionFrame;
  'I|I|': (op?: string, directive?: TotalityDirective) => TotalityLedgerResult;
  executeTotalityCommand: (op?: string, directive?: TotalityDirective) => TotalityLedgerResult;
  tuneWeights: (updates?: Partial<AzazelWeights>) => AzazelWeights;
  computeBalanceMetrics: () => AzazelBalanceMetrics;
  syncParams: (broadcast?: boolean) => Record<string, string>;
  hydrateParams: (source?: unknown) => boolean;
  syncCheckpointUI: () => void;
  wrapAPI: <T, R>(apiFn: (payload: T, ctx: { beacon: RemembralBeacon['kernel_beacon']; headers: Record<string, string>; queryParams: Record<string, string> }) => Promise<R>, options?: { operationName?: string; activeTab?: string }) => (payload?: T, callOptions?: { headers?: Record<string, string> }) => Promise<{ data: R; _remembral: RemembralBeacon['kernel_beacon'] }>;
  wrapMCP: <TReq, TRes>(mcpHandler: (req: TReq & { remembralContext: RemembralBeacon['kernel_beacon'] }, kernel: AzazelRemembralKernelInstance) => Promise<TRes>, options?: { toolName?: string; activeTab?: string }) => (mcpRequest?: TReq & { params?: { _remembral_params?: unknown }; _meta?: { params?: unknown } }) => Promise<TRes & { _meta?: Record<string, unknown> }>;
  getState: () => AzazelStateSnapshot;
}

/**
 * Instantiates a self-contained Azazels I|I| Ledger Seed Kernel.
 * Runs standalone in browser, Node.js, Edge Workers, or embedded runtimes.
 */
export function createRemembralKernel(config: AzazelKernelConfig = {}): AzazelRemembralKernelInstance {
  const {
    seed = 'azazel-prime-seed',
    defaultTab = 'Inspector',
    storageKey = 'azazels_iii_ledger_v1',
    microdotEnabled = true,
    syncUrl = false,
    weights: initialWeights = {},
    uiRefs = {},
    autoBindLifecycle = true,
  } = config;

  // Ephemeral runtime instance identifier for live cross-session lineage
  const instanceId = `NODE-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  // Internal Kernel State
  const state: {
    seed: string;
    instanceId: string;
    sessionBounds: {
      start: AzazelSessionCheckpoint | null;
      end: AzazelSessionCheckpoint | null;
    };
    lastRemembral: AzazelSessionCheckpoint | null;
    microdot: {
      enabled: boolean;
      originSeedHash: string;
      taintGeneration: number;
      currentDot: MetaTaintMicrodotRecord | null;
      lineage: MicrodotLineageEntry[];
    };
    parallelTracks: Map<string, unknown>;
    interactionLog: IntelligenceInteractionFrame[];
    weights: AzazelWeights;
    memoryParams: Map<string, string>;
  } = {
    seed,
    instanceId,
    sessionBounds: {
      start: null,
      end: null,
    },
    lastRemembral: null,
    microdot: {
      enabled: Boolean(microdotEnabled),
      originSeedHash: '',
      taintGeneration: 0,
      currentDot: null,
      lineage: [],
    },
    parallelTracks: new Map<string, unknown>(),
    interactionLog: [],
    weights: {
      temporalDecay: 0.85,
      continuityBias: 1.0,
      integrityStrictness: 1.0,
      checkpointBalance: 0.5,
      taintPersistence: 1.0,
      ...initialWeights,
    },
    memoryParams: new Map<string, string>(),
  };

  let liveChannel: BroadcastChannel | null = null;

  // ==========================================================================
  // 1. DETERMINISTIC CRYPTOGRAPHIC, MICRODOT TAINT & TEMPORAL PRIMITIVES
  // ==========================================================================

  function computeFnv1a32(input: string): string {
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  }

  // Initialize immutable origin seed microdot anchor
  state.microdot.originSeedHash = computeFnv1a32(`AZAZEL_ORIGIN|${seed}`);

  function setMicrodotEnabled(enabled: boolean): {
    microdotEnabled: boolean;
    taintGeneration: number;
    currentSigil: string | null;
  } {
    state.microdot.enabled = Boolean(enabled);
    syncParams(true);
    syncCheckpointUI();
    return {
      microdotEnabled: state.microdot.enabled,
      taintGeneration: state.microdot.taintGeneration,
      currentSigil: state.microdot.currentDot?.sigil || null,
    };
  }

  function forgeMetaTaintMicrodot(vector: string, isoUtc: string, stateHash: string): MetaTaintMicrodotRecord {
    if (!state.microdot.enabled) {
      return {
        enabled: false,
        generation: state.microdot.taintGeneration,
        originSeedHash: state.microdot.originSeedHash,
        prevHash: state.microdot.currentDot?.dotHash || state.microdot.originSeedHash,
        dotHash: '00000000',
        vector,
        instanceId: state.instanceId,
        isoUtc,
        sigil: 'μDot[OFF]',
        zeroWidthCarrier: '',
      };
    }

    state.microdot.taintGeneration += 1;
    const prevHash = state.microdot.currentDot
      ? state.microdot.currentDot.dotHash
      : state.microdot.originSeedHash;

    const rawPayload = `${state.microdot.originSeedHash}:${prevHash}:${state.microdot.taintGeneration}:${vector}:${state.instanceId}:${isoUtc}:${stateHash}`;
    const dotHash = computeFnv1a32(rawPayload);

    // Compact dot signature: ORIGIN.GEN.NODE.HASH
    const sigil = `μDot[${state.microdot.originSeedHash.slice(0, 4)}.${state.microdot.taintGeneration}.${state.instanceId.slice(-4)}.${dotHash}]`;

    // Zero-width binary microdot encoding (U+200B = 0, U+200C = 1) for invisible text/payload embedding
    const hexBits = parseInt(dotHash, 16).toString(2).padStart(32, '0');
    const zeroWidthCarrier = `\u200D${hexBits
      .split('')
      .map((b) => (b === '1' ? '\u200C' : '\u200B'))
      .join('')}\u200D`;

    const dotRecord: MetaTaintMicrodotRecord = {
      enabled: true,
      generation: state.microdot.taintGeneration,
      originSeedHash: state.microdot.originSeedHash,
      prevHash,
      dotHash,
      vector,
      instanceId: state.instanceId,
      isoUtc,
      sigil,
      zeroWidthCarrier,
    };

    state.microdot.currentDot = dotRecord;
    state.microdot.lineage.push({
      gen: dotRecord.generation,
      vec: vector,
      prevHash,
      hash: dotHash,
      ts: isoUtc,
    });

    if (state.microdot.lineage.length > 64) {
      state.microdot.lineage.shift();
    }

    return dotRecord;
  }

  function verifyMicrodotLineage(): MicrodotAuditReport {
    const chain = state.microdot.lineage;
    if (chain.length === 0) {
      return {
        valid: true,
        checkedCount: 0,
        originSeedHash: state.microdot.originSeedHash,
        brokenLinks: [],
      };
    }

    const brokenLinks: MicrodotBrokenLink[] = [];
    for (let i = 1; i < chain.length; i++) {
      const prevEntry = chain[i - 1];
      const currEntry = chain[i];
      if (currEntry.prevHash && currEntry.prevHash !== prevEntry.hash) {
        brokenLinks.push({
          generation: currEntry.gen,
          expectedPrevHash: prevEntry.hash,
          actualPrevHash: currEntry.prevHash,
        });
      }
    }

    return {
      valid: brokenLinks.length === 0,
      checkedCount: chain.length,
      latestGeneration: chain[chain.length - 1].gen,
      originSeedHash: state.microdot.originSeedHash,
      brokenLinks,
    };
  }

  function inspectMicrodotCarrier(text: unknown): MicrodotCarrierInspection | null {
    if (typeof text !== 'string') return null;
    const match = text.match(/\u200D([\u200B\u200C]{32})\u200D/);
    if (!match) return null;

    const bits = match[1]
      .split('')
      .map((ch) => (ch === '\u200C' ? '1' : '0'))
      .join('');
    const extractedHash = parseInt(bits, 2).toString(16).toUpperCase().padStart(8, '0');
    const isKnownInLineage =
      extractedHash === state.microdot.originSeedHash ||
      state.microdot.lineage.some((entry) => entry.hash === extractedHash);

    return {
      detected: true,
      extractedHash,
      verifiedInLedger: isKnownInLineage,
      originSeedHash: state.microdot.originSeedHash,
    };
  }

  function samplePicosecondClock(customSeed = state.seed): PicosecondClockSample {
    const now = new Date();
    const isoUtc = now.toISOString();

    const utcSeconds =
      now.getUTCHours() * 3600 +
      now.getUTCMinutes() * 60 +
      now.getUTCSeconds() +
      now.getUTCMilliseconds() / 1000;
    const bmtSeconds = (utcSeconds + 3600) % 86400;
    const beats = (bmtSeconds / 86.4).toFixed(2).padStart(6, '0');
    const swatchBeat = `@${beats}`;

    const beat30Slot = Math.floor(now.getTime() / 30000);

    const weightSig = Object.entries(state.weights)
      .map(([k, v]) => `${k}:${Number(v).toFixed(3)}`)
      .join(',');

    const fnv1a32 = computeFnv1a32(
      `${customSeed}|${isoUtc}|${beat30Slot}|${weightSig}|G${state.microdot.taintGeneration}`
    );

    return {
      isoUtc,
      swatchBeat,
      beat30Slot,
      fnv1a32,
      weightSig,
    };
  }

  // ==========================================================================
  // 2. WEIGHTS, BALANCES & LIVE CROSS-SESSION PARAMETER SYNC ENGINE
  // ==========================================================================

  function tuneWeights(updates: Partial<AzazelWeights> = {}): AzazelWeights {
    for (const [key, val] of Object.entries(updates)) {
      if (typeof val === 'number' && !Number.isNaN(val)) {
        state.weights[key] = Math.max(0, Math.min(10, val));
      }
    }
    syncParams(true);
    return { ...state.weights };
  }

  function computeBalanceMetrics(): AzazelBalanceMetrics {
    const { start, end } = state.sessionBounds;
    if (!start || !end) {
      return {
        elapsedMs: 0,
        decayFactor: 1.0,
        effectiveContinuityScore: 0,
        anchorBias: state.weights.checkpointBalance,
        taintIntegrity: state.weights.taintPersistence,
      };
    }

    const elapsedMs = Math.max(
      0,
      new Date(end.isoUtc).getTime() - new Date(start.isoUtc).getTime()
    );
    const elapsedMinutes = elapsedMs / 60000;
    const decayFactor = Math.exp(-(1 - state.weights.temporalDecay) * (elapsedMinutes / 60));
    const effectiveContinuityScore = Number(
      (decayFactor * state.weights.continuityBias).toFixed(4)
    );

    return {
      elapsedMs,
      decayFactor: Number(decayFactor.toFixed(4)),
      effectiveContinuityScore,
      anchorBias: state.weights.checkpointBalance,
      taintIntegrity: state.weights.taintPersistence,
    };
  }

  function syncParams(broadcast = true): Record<string, string> {
    const entries: Record<string, string> = {};

    if (state.sessionBounds.start) {
      entries.ckpt_start_iso = state.sessionBounds.start.isoUtc;
      entries.ckpt_start_beat = state.sessionBounds.start.swatchBeat;
      entries.ckpt_start_slot = String(state.sessionBounds.start.beat30Slot);
      entries.ckpt_start_fnv = state.sessionBounds.start.fnv1a32;
    }

    if (state.sessionBounds.end) {
      entries.ckpt_end_iso = state.sessionBounds.end.isoUtc;
      entries.ckpt_end_beat = state.sessionBounds.end.swatchBeat;
      entries.ckpt_end_slot = String(state.sessionBounds.end.beat30Slot);
      entries.ckpt_end_fnv = state.sessionBounds.end.fnv1a32;
      entries.ckpt_tab = state.sessionBounds.end.activeTab || defaultTab;
      entries.ckpt_reason = state.sessionBounds.end.reason || 'auto';
    }

    entries.ckpt_microdot_on = state.microdot.enabled ? '1' : '0';
    if (state.microdot.currentDot) {
      entries.ckpt_microdot = state.microdot.currentDot.sigil;
      entries.ckpt_taint_gen = String(state.microdot.taintGeneration);
    }

    entries.ckpt_weights = Object.entries(state.weights)
      .map(([k, v]) => `${k}=${v}`)
      .join(';');

    for (const [k, v] of Object.entries(entries)) {
      state.memoryParams.set(k, v);
    }

    const liveLedgerSnapshot = {
      seed: state.seed,
      updatedBy: state.instanceId,
      sessionBounds: state.sessionBounds,
      lastRemembral: state.lastRemembral,
      microdot: state.microdot,
      parallelTracks: Object.fromEntries(state.parallelTracks.entries()),
      interactionLog: state.interactionLog.slice(-32),
      weights: state.weights,
      params: entries,
    };

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(liveLedgerSnapshot));
      } catch (_) {
        // Ignore quota/private browsing errors
      }
    }

    if (broadcast && liveChannel) {
      try {
        liveChannel.postMessage({
          type: 'AZAZEL_LEDGER_SYNC',
          sourceInstance: state.instanceId,
          snapshot: liveLedgerSnapshot,
        });
      } catch (_) {
        // Ignore channel errors
      }
    }

    if (syncUrl && typeof window !== 'undefined' && window.location && window.history) {
      try {
        const url = new URL(window.location.href);
        for (const [k, v] of Object.entries(entries)) {
          url.searchParams.set(k, v);
        }
        window.history.replaceState(
          {
            sessionBounds: state.sessionBounds,
            weights: state.weights,
            microdot: state.microdot.currentDot,
          },
          '',
          url.toString()
        );
      } catch (_) {
        // Ignore sandboxed errors
      }
    }

    return Object.fromEntries(state.memoryParams.entries());
  }

  function hydrateParams(source?: unknown): boolean {
    let hydratedFromLiveStorage = false;

    if (!source && typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.seed === state.seed) {
            if (parsed.weights) Object.assign(state.weights, parsed.weights);
            if (parsed.sessionBounds) state.sessionBounds = parsed.sessionBounds;
            if (parsed.lastRemembral) state.lastRemembral = parsed.lastRemembral;
            if (parsed.microdot) {
              if (typeof parsed.microdot.enabled === 'boolean') {
                state.microdot.enabled = parsed.microdot.enabled;
              }
              state.microdot.taintGeneration = Math.max(
                state.microdot.taintGeneration,
                parsed.microdot.taintGeneration || 0
              );
              state.microdot.currentDot = parsed.microdot.currentDot || state.microdot.currentDot;
              if (Array.isArray(parsed.microdot.lineage)) {
                state.microdot.lineage = parsed.microdot.lineage.slice(-64);
              }
            }
            if (parsed.parallelTracks) {
              state.parallelTracks = new Map(Object.entries(parsed.parallelTracks));
            }
            if (Array.isArray(parsed.interactionLog)) {
              state.interactionLog = parsed.interactionLog.slice(-32);
            }
            hydratedFromLiveStorage = Boolean(
              parsed.sessionBounds?.start || parsed.sessionBounds?.end
            );
          }
        }
      } catch (_) {
        // Fallback
      }
    }

    let getter = (key: string): string | null => state.memoryParams.get(key) || null;
    if (typeof source === 'string') {
      const sp = new URLSearchParams(source);
      getter = (key: string) => sp.get(key);
    } else if (source && typeof source === 'object') {
      const obj = source as Record<string, unknown>;
      getter = (key: string) => (key in obj ? String(obj[key]) : null);
    } else if (typeof window !== 'undefined' && window.location && window.location.search) {
      const sp = new URLSearchParams(window.location.search);
      getter = (key: string) => sp.get(key);
    }

    const microdotFlag = getter('ckpt_microdot_on');
    if (microdotFlag === '1' || microdotFlag === '0') {
      state.microdot.enabled = microdotFlag === '1';
    }

    const rawWeights = getter('ckpt_weights');
    if (rawWeights) {
      rawWeights.split(';').forEach((pair) => {
        const [k, v] = pair.split('=');
        if (k && v !== undefined && !Number.isNaN(Number(v))) {
          state.weights[k] = Number(v);
        }
      });
    }

    const startIso = getter('ckpt_start_iso');
    const endIso = getter('ckpt_end_iso');

    if (startIso) {
      state.sessionBounds.start = {
        isoUtc: startIso,
        swatchBeat: getter('ckpt_start_beat') || '@000.00',
        beat30Slot: Number(getter('ckpt_start_slot') || 0),
        fnv1a32: getter('ckpt_start_fnv') || '00000000',
        activeTab: getter('ckpt_tab') || defaultTab,
        reason: 'Restored Session Start',
        summary: `Session Start @ ${getter('ckpt_start_beat') || '@000.00'}`,
        microdotSigil: getter('ckpt_microdot') || 'μDot[RESTORED]',
        microdotHash: getter('ckpt_start_fnv') || '00000000',
      };
    }

    if (endIso) {
      state.sessionBounds.end = {
        isoUtc: endIso,
        swatchBeat: getter('ckpt_end_beat') || '@000.00',
        beat30Slot: Number(getter('ckpt_end_slot') || 0),
        fnv1a32: getter('ckpt_end_fnv') || '00000000',
        activeTab: getter('ckpt_tab') || defaultTab,
        reason: getter('ckpt_reason') || 'Restored Session End',
        summary: `${getter('ckpt_reason') || 'Saved'} @ ${getter('ckpt_end_beat') || '@000.00'} (30s#${getter('ckpt_end_slot') || 0})`,
        microdotSigil: getter('ckpt_microdot') || 'μDot[RESTORED]',
        microdotHash: getter('ckpt_end_fnv') || '00000000',
      };
      state.lastRemembral = state.sessionBounds.end;
    }

    return Boolean(hydratedFromLiveStorage || startIso || endIso);
  }

  // ==========================================================================
  // 3. INTELLIGENCE INTERACTION (II) & PARALLEL TOTALITY (I|I|) COMMAND ENGINE
  // ==========================================================================

  function intelligenceInteraction(
    intent: string,
    payload: unknown = {},
    meta: { channel?: string; activeTab?: string } = {}
  ): IntelligenceInteractionFrame {
    const sample = samplePicosecondClock(state.seed);
    const microdot = forgeMetaTaintMicrodot(`II:${intent}`, sample.isoUtc, sample.fnv1a32);

    const frame: IntelligenceInteractionFrame = {
      id: `II-${sample.beat30Slot}-${microdot.generation}`,
      intent,
      payload,
      channel: meta.channel || 'live_session',
      instanceId: state.instanceId,
      isoUtc: sample.isoUtc,
      swatchBeat: sample.swatchBeat,
      fnv1a32: sample.fnv1a32,
      microdotEnabled: state.microdot.enabled,
      microdotSigil: microdot.sigil,
      microdotHash: microdot.dotHash,
      taintedCarrier:
        typeof payload === 'string'
          ? `${payload}${microdot.zeroWidthCarrier}`
          : microdot.zeroWidthCarrier,
    };

    state.interactionLog.push(frame);
    if (state.interactionLog.length > 32) {
      state.interactionLog.shift();
    }

    saveCheckpoint(
      `II:${intent}`,
      meta.activeTab || state.lastRemembral?.activeTab || defaultTab,
      false
    );

    return frame;
  }

  function executeTotalityCommand(
    op = 'SYNC',
    directive: TotalityDirective = {}
  ): TotalityLedgerResult {
    const normalizedOp = String(op).toUpperCase();
    const {
      track = 'primary',
      statePatch = {},
      intent = `TOTALITY_${normalizedOp}`,
      payload = {},
      activeTab = state.lastRemembral?.activeTab || defaultTab,
    } = directive;

    const sample = samplePicosecondClock(state.seed);
    let verificationReport: MicrodotAuditReport | undefined;

    if (normalizedOp === 'FORK') {
      const existing = (state.parallelTracks.get(track) as Record<string, unknown>) || {};
      state.parallelTracks.set(track, {
        ...existing,
        ...statePatch,
        forkedAt: sample.isoUtc,
        forkedFromGen: state.microdot.taintGeneration,
        status: 'ACTIVE_PARALLEL',
      });
    } else if (normalizedOp === 'MERGE') {
      const sourceTrack = (state.parallelTracks.get(track) as Record<string, unknown>) || {};
      const primaryTrack = (state.parallelTracks.get('primary') as Record<string, unknown>) || {};
      state.parallelTracks.set('primary', {
        ...primaryTrack,
        ...sourceTrack,
        ...statePatch,
        lastMergedTrack: track,
        mergedAt: sample.isoUtc,
      });
      if (track !== 'primary') {
        state.parallelTracks.set(track, {
          ...sourceTrack,
          status: 'MERGED_INTO_TOTALITY',
          mergedAt: sample.isoUtc,
        });
      }
    } else if (normalizedOp === 'SYNC') {
      const currentTrack = (state.parallelTracks.get(track) as Record<string, unknown>) || {};
      state.parallelTracks.set(track, {
        ...currentTrack,
        ...statePatch,
        updatedAt: sample.isoUtc,
        status: 'SYNCHRONIZED',
      });
    } else if (normalizedOp === 'VERIFY') {
      verificationReport = verifyMicrodotLineage();
    }

    const iiFrame = intelligenceInteraction(
      `I|I|:${normalizedOp}[${track}]->${intent}`,
      {
        op: normalizedOp,
        track,
        statePatch,
        payload,
        ...(verificationReport ? { verificationReport } : {}),
      },
      { channel: 'totality_bus', activeTab }
    );

    const totalityDigest = computeFnv1a32(
      `${state.microdot.currentDot?.dotHash || state.microdot.originSeedHash}|${JSON.stringify(Object.fromEntries(state.parallelTracks))}|${iiFrame.microdotHash}`
    );

    return {
      ledger: 'Azazels I|I| Ledger',
      op: normalizedOp,
      totalityDigest,
      microdotEnabled: state.microdot.enabled,
      microdot: state.microdot.currentDot,
      ...(verificationReport ? { verificationReport } : {}),
      parallelTracks_II_bound: Object.fromEntries(state.parallelTracks.entries()),
      latestInteraction_II: iiFrame,
      beacon: emitBeacon().kernel_beacon,
    };
  }

  // ==========================================================================
  // 4. UI SYNC & BEACON CHECKPOINTING
  // ==========================================================================

  function syncCheckpointUI(): void {
    const { elLastMomentWrap, elLastMomentText, btnRestore } = uiRefs;
    if (!elLastMomentWrap) return;

    if (!state.lastRemembral) {
      elLastMomentWrap.classList.add('hidden');
      elLastMomentWrap.classList.remove('md:inline-flex');
      if (btnRestore) {
        btnRestore.classList.add('hidden');
        btnRestore.classList.remove('inline-flex');
      }
      return;
    }

    const startLabel = state.sessionBounds.start
      ? `Start: ${state.sessionBounds.start.swatchBeat} (${state.sessionBounds.start.isoUtc.slice(11, 19)}Z)`
      : 'Start: N/A';
    const endLabel = `End: ${state.lastRemembral.swatchBeat} (${state.lastRemembral.isoUtc.slice(11, 19)}Z)`;
    const dotLabel = state.microdot.enabled
      ? state.microdot.currentDot
        ? ` · ${state.microdot.currentDot.sigil}`
        : ''
      : ' · μDot[OFF]';

    elLastMomentWrap.classList.remove('hidden');
    elLastMomentWrap.classList.add('md:inline-flex');
    elLastMomentWrap.title = `Azazels I|I| Ledger: ${state.lastRemembral.summary}\n${startLabel} -> ${endLabel}${dotLabel}`;

    if (elLastMomentText) {
      elLastMomentText.textContent = `Last Moment: ${state.lastRemembral.swatchBeat} (${state.lastRemembral.isoUtc.slice(11, 19)}Z) · FNV:${state.lastRemembral.fnv1a32}${dotLabel}`;
    }

    if (btnRestore) {
      btnRestore.classList.remove('hidden');
      btnRestore.classList.add('inline-flex');
      btnRestore.title = `Restore saved moment (${state.lastRemembral.activeTab}, ${startLabel} -> ${state.lastRemembral.isoUtc})`;
    }
  }

  function emitBeacon(): RemembralBeacon {
    const { start, end } = state.sessionBounds;
    const balanceMetrics = computeBalanceMetrics();

    return {
      kernel_beacon: {
        ledger_title: 'Azazels I|I| Ledger',
        seed: state.seed,
        instance_id: state.instanceId,
        has_prior_session: Boolean(start && end),
        session_started_at: start
          ? {
              iso_utc: start.isoUtc,
              swatch_beat: start.swatchBeat,
              slot_30s: start.beat30Slot,
              fnv1a32: start.fnv1a32,
            }
          : null,
        session_ended_at: end
          ? {
              iso_utc: end.isoUtc,
              swatch_beat: end.swatchBeat,
              slot_30s: end.beat30Slot,
              fnv1a32: end.fnv1a32,
              active_tab: end.activeTab,
              exit_reason: end.reason,
            }
          : null,
        meta_taint_microdot: {
          enabled: state.microdot.enabled,
          sigil: state.microdot.enabled
            ? state.microdot.currentDot?.sigil || 'μDot:INIT'
            : 'μDot[OFF]',
          generation: state.microdot.taintGeneration,
          origin_seed_hash: state.microdot.originSeedHash,
          dot_hash: state.microdot.currentDot?.dotHash || null,
          zero_width_carrier: state.microdot.enabled
            ? state.microdot.currentDot?.zeroWidthCarrier || ''
            : '',
          lineage_depth: state.microdot.lineage.length,
        },
        totality_state: {
          parallel_tracks_count: state.parallelTracks.size,
          parallel_tracks: Object.fromEntries(state.parallelTracks.entries()),
          recent_interactions: state.interactionLog.slice(-5),
        },
        weights_and_balances: {
          weights: { ...state.weights },
          metrics: balanceMetrics,
        },
        params_snapshot: Object.fromEntries(state.memoryParams.entries()),
        context_prompt_header:
          start && end
            ? `[AZAZELS_I|I|_LEDGER | START:${start.isoUtc}(${start.swatchBeat},FNV:${start.fnv1a32}) | END:${end.isoUtc}(${end.swatchBeat},FNV:${end.fnv1a32}) | ${state.microdot.enabled ? state.microdot.currentDot?.sigil || 'μDot:INIT' : 'μDot[OFF]'} | CONTINUITY:${balanceMetrics.effectiveContinuityScore} | TAB:${end.activeTab}]`
            : `[AZAZELS_I|I|_LEDGER | NEW_SESSION | SEED:${state.seed} | ${state.microdot.enabled ? state.microdot.currentDot?.sigil || 'μDot:INIT' : 'μDot[OFF]'}]`,
      },
    };
  }

  function saveCheckpoint(reason: string, activeTab = defaultTab, isSessionStart = false): RemembralBeacon {
    const sample = samplePicosecondClock(state.seed);
    const microdot = forgeMetaTaintMicrodot(`CKPT:${reason}`, sample.isoUtc, sample.fnv1a32);

    const checkpoint: AzazelSessionCheckpoint = {
      isoUtc: sample.isoUtc,
      swatchBeat: sample.swatchBeat,
      beat30Slot: sample.beat30Slot,
      fnv1a32: sample.fnv1a32,
      microdotSigil: microdot.sigil,
      microdotHash: microdot.dotHash,
      activeTab,
      reason,
      summary: `${reason} @ ${sample.swatchBeat} (30s#${sample.beat30Slot}) [${microdot.sigil}]`,
    };

    if (isSessionStart || !state.sessionBounds.start) {
      state.sessionBounds.start = { ...checkpoint, reason: 'Session Start' };
    }

    state.sessionBounds.end = checkpoint;
    state.lastRemembral = checkpoint;

    syncParams(true);
    syncCheckpointUI();

    return emitBeacon();
  }

  // ==========================================================================
  // 5. HIGHER-ORDER WRAPPERS (API & MCP SERVER INTEGRATION)
  // ==========================================================================

  function wrapAPI<T, R>(
    apiFn: (payload: T, ctx: { beacon: RemembralBeacon['kernel_beacon']; headers: Record<string, string>; queryParams: Record<string, string> }) => Promise<R>,
    options: { operationName?: string; activeTab?: string } = {}
  ) {
    const { operationName = apiFn.name || 'api_call', activeTab = defaultTab } = options;

    return async function wrappedApiCall(
      payload: T = {} as T,
      callOptions: { headers?: Record<string, string> } = {}
    ): Promise<{ data: R; _remembral: RemembralBeacon['kernel_beacon'] }> {
      const preBeacon = saveCheckpoint(`API_START:${operationName}`, activeTab, false);
      const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

      const enrichedContext = {
        beacon: preBeacon.kernel_beacon,
        headers: {
          'X-Remembral-Beacon': preBeacon.kernel_beacon.context_prompt_header,
          'X-Remembral-Microdot': preBeacon.kernel_beacon.meta_taint_microdot?.sigil || '',
          'X-Remembral-Start-FNV': preBeacon.kernel_beacon.session_started_at?.fnv1a32 || '',
          'X-Remembral-End-FNV': preBeacon.kernel_beacon.session_ended_at?.fnv1a32 || '',
          ...(callOptions.headers || {}),
        },
        queryParams: preBeacon.kernel_beacon.params_snapshot,
      };

      try {
        const result = await apiFn(payload, enrichedContext);
        const endTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const elapsed = endTime - startTime;

        if (elapsed < 2000) {
          tuneWeights({ continuityBias: Math.min(2.0, state.weights.continuityBias + 0.02) });
        }

        const postBeacon = saveCheckpoint(`API_OK:${operationName}`, activeTab, false);
        return {
          data: result,
          _remembral: postBeacon.kernel_beacon,
        };
      } catch (error) {
        saveCheckpoint(`API_ERR:${operationName}`, activeTab, false);
        throw error;
      }
    };
  }

  function wrapMCP<TReq, TRes>(
    mcpHandler: (req: TReq & { remembralContext: RemembralBeacon['kernel_beacon'] }, kernel: AzazelRemembralKernelInstance) => Promise<TRes>,
    options: { toolName?: string; activeTab?: string } = {}
  ) {
    const { toolName = 'mcp_tool', activeTab = 'MCP_Server' } = options;

    return async function wrappedMcpHandler(
      mcpRequest: TReq & { params?: { _remembral_params?: unknown }; _meta?: { params?: unknown } } = ({} as unknown) as (TReq & { params?: { _remembral_params?: unknown }; _meta?: { params?: unknown } })
    ): Promise<TRes & { _meta?: Record<string, unknown> }> {
      const incomingParams = mcpRequest?.params?._remembral_params || mcpRequest?._meta?.params;
      if (incomingParams) {
        hydrateParams(incomingParams);
      }

      const entryBeacon = saveCheckpoint(`MCP_INVOKE:${toolName}`, activeTab, false);
      const mcpResponse = await mcpHandler(
        {
          ...mcpRequest,
          remembralContext: entryBeacon.kernel_beacon,
        },
        kernelInstance
      );

      const exitBeacon = saveCheckpoint(`MCP_COMPLETE:${toolName}`, activeTab, false);

      return {
        ...mcpResponse,
        _meta: {
          ...(typeof mcpResponse === 'object' && mcpResponse !== null && '_meta' in mcpResponse
            ? (mcpResponse as Record<string, unknown>)._meta as Record<string, unknown>
            : {}),
          remembral_beacon: exitBeacon.kernel_beacon,
          remembral_params: exitBeacon.kernel_beacon.params_snapshot,
          meta_taint_microdot: exitBeacon.kernel_beacon.meta_taint_microdot,
        },
      };
    };
  }

  // ==========================================================================
  // 6. LIVE CROSS-SESSION & LIFECYCLE INITIALIZATION
  // ==========================================================================

  if (autoBindLifecycle) {
    const restored = hydrateParams();
    if (restored) {
      saveCheckpoint(
        'Live Session Resumed',
        state.lastRemembral?.activeTab || defaultTab,
        false
      );
    } else {
      saveCheckpoint('Kernel Seed Initialized', defaultTab, true);
    }

    if (typeof window !== 'undefined') {
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          liveChannel = new BroadcastChannel(`${storageKey}_bus`);
          liveChannel.onmessage = (event) => {
            const msg = event?.data;
            if (
              msg?.type === 'AZAZEL_LEDGER_SYNC' &&
              msg.sourceInstance !== state.instanceId &&
              msg.snapshot
            ) {
              const snap = msg.snapshot;
              if (snap.sessionBounds) state.sessionBounds = snap.sessionBounds;
              if (snap.lastRemembral) state.lastRemembral = snap.lastRemembral;
              if (snap.weights) Object.assign(state.weights, snap.weights);
              if (snap.microdot) state.microdot = snap.microdot;
              if (snap.parallelTracks) {
                state.parallelTracks = new Map(Object.entries(snap.parallelTracks));
              }
              if (Array.isArray(snap.interactionLog)) {
                state.interactionLog = snap.interactionLog;
              }
              syncCheckpointUI();
            }
          };
        } catch (_) {
          // Ignore BroadcastChannel errors in restricted contexts
        }
      }

      if (window.addEventListener) {
        window.addEventListener('storage', (e) => {
          if (e.key === storageKey && e.newValue) {
            hydrateParams();
            syncCheckpointUI();
          }
        });

        window.addEventListener('beforeunload', () => {
          saveCheckpoint(
            'Session End (Unload)',
            state.lastRemembral?.activeTab || defaultTab,
            false
          );
          if (liveChannel) {
            liveChannel.close();
          }
        });
      }
    }
  }

  const kernelInstance: AzazelRemembralKernelInstance = {
    saveCheckpoint,
    emitBeacon,
    samplePicosecondClock,
    computeFnv1a32,
    setMicrodotEnabled,
    isMicrodotEnabled: () => state.microdot.enabled,
    forgeMetaTaintMicrodot,
    verifyMicrodotLineage,
    inspectMicrodotCarrier,
    II: intelligenceInteraction,
    intelligenceInteraction,
    'I|I|': executeTotalityCommand,
    executeTotalityCommand,
    tuneWeights,
    computeBalanceMetrics,
    syncParams,
    hydrateParams,
    syncCheckpointUI,
    wrapAPI,
    wrapMCP,
    getState: () => ({
      ledger: 'Azazels I|I| Ledger',
      seed: state.seed,
      instanceId: state.instanceId,
      sessionBounds: { ...state.sessionBounds },
      lastRemembral: state.lastRemembral ? { ...state.lastRemembral } : null,
      microdot: {
        ...state.microdot,
        lineage: [...state.microdot.lineage],
      },
      parallelTracks: Object.fromEntries(state.parallelTracks.entries()),
      interactionLog: [...state.interactionLog],
      weights: { ...state.weights },
    }),
  };

  return kernelInstance;
}

/**
 * Global authoritative singleton of Azazels I|I| Ledger Seed Kernel.
 */
export const azazelRemembralKernel = createRemembralKernel({
  seed: 'azazel-prime-seed',
  defaultTab: 'Inspector',
  microdotEnabled: true,
  syncUrl: false,
  weights: {
    temporalDecay: 0.9,
    continuityBias: 1.2,
    checkpointBalance: 0.75,
    taintPersistence: 1.0,
  },
});
