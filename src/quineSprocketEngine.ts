/**
 * Isomorphic Quine-of-Quines Front-Gate <-> Back-Port Knock/ACK Spindle,
 * 5-Mode universalPortMatchWrapper Fill/Mirror Engine &
 * Telemetry Aggregated Routed Sprocket (TARS) Cluster Coordinator
 *
 * Unifies:
 *  - QUINE_OF_QUINES (SO2 rotation, omega39, tumbler, hilbert, twisted-pair encoding,
 *    orderRoutes sequential/alternating/universal, input/output socket verification)
 *  - quineArrowSpindle (QuineA.js <-> QuineB.js 1:1 sequential port pipe & redirect)
 *  - universalPortMatchWrapper (all 5 fill/mirror modes: filledContentTable,
 *    forwardAlternating, inverseMirror, inverseMirrorInverse, inverseOfInversedForward)
 *  - Port-Octave Channel Classification + WGS-84 CRT slot routing + Master Hue Gradient Sync
 */

import {
  classifyPortOctaveChannel,
  globalWgs84Engine,
  sha256HexSync,
  canonicalSerialize,
  PortOctaveClassification,
  TickProjectionResult,
} from './wgs84PicosecondEngine.ts';
import {
  computeBlockPrismMerkleHueProfile,
  getMasterSyncState,
  type QuineFillOrderMode,
} from './umetaSprocketEngine.ts';

export const QUINE_JOINER = '—\u200D\u2063—';
export const QUINE_WIRE_FRAME = '/0/0emdash nullreturn.~:0\0/\0/emdash :-&;';
export const QUINE_INVERSE_MIRROR = '><---';

// ============================================================================
// 1. QUINE_OF_QUINES (SO2 · TWISTED PAIR · ROUTE PROPAGATOR)
// ============================================================================

export type QuineOrderRouteMode = 'sequential' | 'alternating' | 'universal';
export type QuineFlowMode = 'direct' | 'consume';

export interface QuineRouteSocket {
  socket: 'start' | 'end';
  locationId: string;
  elementName: string;
  format: string;
  serialized: string;
  packedAtTick: number;
  [extra: string]: unknown;
}

export interface QuineTwistedPair {
  angle: number;
  pos: number[];
  neg: number[];
  length: number;
}

export interface QuineRouteEntry {
  index: number;
  locationId: string;
  fixedTheta: number;
  alignment: number;
  action: 'consumed' | 'directed';
  bidirectional: { inFrom: number; outTo: number; duplex: boolean };
  sockets: { start: QuineRouteSocket; end: QuineRouteSocket };
  pair: QuineTwistedPair;
}

export interface QuineOfQuinesConfig {
  protocol?: string;
  event?: string;
  endpoint?: string;
  canvasId?: string;
  nodeId?: string;
  theta?: number;
  stepDelta?: number;
  direction?: 1 | -1;
  stageBytes?: number;
  omega39?: string;
  tumbler?: string;
  hilbert?: { l2: number; entropyS: number; spinS6: number };
  nbits?: string;
  sha256d?: string;
  tickCount?: number;
  linkedNodes?: string[];
  attachedAngles?: number[];
  flowMode?: QuineFlowMode;
  orderMode?: QuineOrderRouteMode;
}

export interface QuineOfQuinesState {
  protocol: string;
  event: string;
  endpoint: string;
  canvasId: string;
  nodeId: string;
  theta: number;
  stepDelta: number;
  direction: 1 | -1;
  stageBytes: number;
  SO2: [[number, number], [number, number]];
  omega39: string;
  tumbler: string;
  hilbert: { l2: number; entropyS: number; spinS6: number };
  nbits: string;
  sha256d: string;
  tickCount: number;
  linkedNodes: string[];
  attachedAngles: number[];
  flowMode: QuineFlowMode;
  orderMode: QuineOrderRouteMode;
  midstate: {
    tick: number;
    theta: number;
    orderMode: QuineOrderRouteMode;
    inputVerification: { ok: boolean; socket: 'input'; locationId: string; errors: string[] };
    pairEncoding: QuineTwistedPair;
    routes: QuineRouteEntry[];
  };
  outputAlert: {
    socket: 'output';
    triggered: boolean;
    formatApplied: string;
    orderMode: QuineOrderRouteMode;
    flowMode: QuineFlowMode;
    locationId: string;
    message: string;
  };
  quineSelf: (overrides?: QuineOfQuinesConfig) => QuineOfQuinesState;
  transferPipeline: (flowMode?: QuineFlowMode, overrides?: QuineOfQuinesConfig) => QuineOfQuinesState;
  turnstile: (
    orderMode?: QuineOrderRouteMode,
    flowMode?: QuineFlowMode,
    overrides?: QuineOfQuinesConfig
  ) => QuineOfQuinesState;
}

export function runQuineOfQuines(cfg: QuineOfQuinesConfig = {}): QuineOfQuinesState {
  const master = getMasterSyncState();
  const baseTheta = 4.79966242 + (master.simTimeSec * Math.PI) / 180;
  const stateBase = {
    protocol: 'HTTPDFS_QUINE_V1',
    event: 'STREAM_TICK',
    endpoint: 'httpdfs://gaia.nexus/omnimesh',
    canvasId: 'canvas-so2-root',
    nodeId: 'node-alpha',
    theta: baseTheta,
    stepDelta: master.dThetaMag * master.speedMultiplier,
    direction: master.dThetaSign,
    stageBytes: 4096,
    omega39: '536659082846967296000000000000000000000',
    tumbler: '161803398874989484820458683436592351002',
    hilbert: { l2: 0.529167, entropyS: 0.16782, spinS6: 0.00002 },
    nbits: '0x1d00ffff',
    sha256d: '62786ef5ba06a923811a25bbf853d04bc37e9189e1a3368c0589535b26ca5c35',
    tickCount: 0,
    linkedNodes: [] as string[],
    attachedAngles: [0, Math.PI / 4, Math.PI / 2, Math.PI],
    flowMode: 'direct' as QuineFlowMode,
    orderMode: 'sequential' as QuineOrderRouteMode,
    ...cfg,
  };

  const nextTheta = Number((stateBase.theta + stateBase.stepDelta * stateBase.direction).toFixed(8));
  const SO2: [[number, number], [number, number]] = [
    [Number(Math.cos(nextTheta).toFixed(6)), Number(Math.sin(nextTheta).toFixed(6))],
    [Number((-Math.sin(nextTheta)).toFixed(6)), Number(Math.cos(nextTheta).toFixed(6))],
  ];
  const tickCount = stateBase.tickCount + 1;

  const encodeTwistedPair = (payload: unknown, angle: number): QuineTwistedPair => {
    const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const bytes = Array.from(raw, (ch) => ch.charCodeAt(0));
    const phase = Math.cos(angle);
    const quad = Math.sin(angle);
    const pos = bytes.map((b, i) => Number((b + phase * (i % 2 === 0 ? 1 : -1)).toFixed(4)));
    const neg = bytes.map((b, i) => Number((b - quad * (i % 2 === 0 ? 1 : -1)).toFixed(4)));
    return { angle: Number(angle.toFixed(8)), pos, neg, length: bytes.length };
  };

  const orderRoutes = (angles: number[], mode: QuineOrderRouteMode): number[] => {
    const list = angles.slice();
    if (mode === 'alternating') {
      const sorted = list.slice().sort((a, b) => a - b);
      const out: number[] = [];
      let lo = 0;
      let hi = sorted.length - 1;
      while (lo <= hi) {
        out.push(sorted[lo++]);
        if (lo <= hi) out.push(sorted[hi--]);
      }
      return out;
    }
    if (mode === 'universal') {
      return list.slice().sort((a, b) => Math.cos(b - nextTheta) - Math.cos(a - nextTheta));
    }
    return list;
  };

  const orderedAngles = orderRoutes(stateBase.attachedAngles, stateBase.orderMode);
  const routeCount = Math.max(1, orderedAngles.length);

  const packSocket = (
    socketRole: 'start' | 'end',
    pipeId: number,
    elementName: string,
    payload: unknown
  ): QuineRouteSocket => ({
    socket: socketRole,
    locationId: `pipeid#${pipeId}+element(${elementName})`,
    elementName,
    format: typeof payload === 'object' ? 'json-object' : typeof payload,
    serialized: JSON.stringify(payload),
    packedAtTick: tickCount,
  });

  const routes: QuineRouteEntry[] = orderedAngles.map((fixedTheta, idx) => {
    const delta = Number((fixedTheta - nextTheta).toFixed(8));
    const alignment = Number(Math.cos(delta).toFixed(6));
    const prevIdx = (idx - 1 + routeCount) % routeCount;
    const nextIdx = (idx + 1) % routeCount;
    const action: 'consumed' | 'directed' = stateBase.flowMode === 'consume' ? 'consumed' : 'directed';
    const elementName = `route_${idx}`;
    const pair = encodeTwistedPair(`route:${idx}:${fixedTheta.toFixed(4)}`, fixedTheta);
    return {
      index: idx,
      locationId: `pipeid#${idx}+element(${elementName})`,
      fixedTheta: Number(fixedTheta.toFixed(8)),
      alignment,
      action,
      bidirectional: { inFrom: prevIdx, outTo: nextIdx, duplex: true },
      sockets: {
        start: packSocket('start', idx, elementName, pair),
        end: packSocket('end', idx, elementName, { alignment, action }),
      },
      pair,
    };
  });

  const errors: string[] = [];
  if (!Number.isFinite(nextTheta)) errors.push('invalid_theta_type');
  if (!Array.isArray(stateBase.attachedAngles) || stateBase.attachedAngles.length === 0) {
    errors.push('empty_attached_angles');
  }
  if (!stateBase.nodeId.trim()) errors.push('missing_node_id');

  const midstate = {
    tick: tickCount,
    theta: nextTheta,
    orderMode: stateBase.orderMode,
    inputVerification: {
      ok: errors.length === 0,
      socket: 'input' as const,
      locationId: `pipeid#${tickCount}+element(${stateBase.nodeId})`,
      errors,
    },
    pairEncoding: encodeTwistedPair(
      `${stateBase.protocol}:${stateBase.nodeId}:${tickCount}:${nextTheta}`,
      nextTheta
    ),
    routes,
  };

  const outputAlert = {
    socket: 'output' as const,
    triggered: true,
    formatApplied: 'json-object/twisted-pair',
    orderMode: stateBase.orderMode,
    flowMode: stateBase.flowMode,
    locationId: `pipeid#${tickCount}+element(${stateBase.nodeId})`,
    message: `[OUTPUT ALERT] ${stateBase.protocol} emitted ${routeCount} routes (${stateBase.orderMode}/${stateBase.flowMode}) as json-object/twisted-pair`,
  };

  const fullState: QuineOfQuinesState = {
    ...stateBase,
    theta: nextTheta,
    SO2,
    tickCount,
    midstate,
    outputAlert,
    quineSelf(overrides = {}) {
      return runQuineOfQuines({ ...stateBase, theta: nextTheta, tickCount, ...overrides });
    },
    transferPipeline(flowMode = 'direct', overrides = {}) {
      return runQuineOfQuines({ ...stateBase, theta: nextTheta, tickCount, flowMode, ...overrides });
    },
    turnstile(orderMode = 'sequential', flowMode = stateBase.flowMode, overrides = {}) {
      return runQuineOfQuines({ ...stateBase, theta: nextTheta, tickCount, orderMode, flowMode, ...overrides });
    },
  };
  return fullState;
}

// ============================================================================
// 2. QUINE ARROW SPINDLE & 5-MODE UNIVERSAL PORT MATCH WRAPPER
// ============================================================================

export interface SpindlePortSlot {
  port: number;
  locationId: string;
  packets: Array<{
    instant: number;
    port: number;
    ratio: '1:1';
    arrow: string;
    byteCount: number;
    autoApplied: boolean;
    locationId: string;
  }>;
}

export interface QuineArrowSpindleResult {
  spindle: string;
  middleQuines: { A: QuineOfQuinesState; B: QuineOfQuinesState };
  handoffReceipt: { byteCount: number; autoAccepted: boolean; hexPreview: string };
  portPipe: {
    portCount: number;
    evenDistributionRatio: '1:1';
    ports: SpindlePortSlot[];
  };
}

export function createQuineArrowSpindle(
  payloadBytes: string | number[] = 'QUINE_SPINDLE_SEED',
  topCfg: QuineOfQuinesConfig = {},
  bottomCfg: QuineOfQuinesConfig = {},
  portCount = 6
): QuineArrowSpindleResult {
  const bytes =
    typeof payloadBytes === 'string'
      ? Array.from(payloadBytes, (ch) => ch.charCodeAt(0))
      : Array.from(payloadBytes);
  const byteCount = bytes.length;
  const hexPreview = bytes
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const middleA = runQuineOfQuines({
    ...topCfg,
    nodeId: 'QuineA.js',
    stageBytes: byteCount,
    linkedNodes: ['socket_left', 'QuineA.js', 'QuineB.js', 'socket_right'],
  });
  const middleB = runQuineOfQuines({
    ...bottomCfg,
    nodeId: 'QuineB.js',
    stageBytes: byteCount,
    theta: middleA.theta,
    linkedNodes: ['socket_left', 'QuineA.js', 'QuineB.js', 'socket_right'],
  });

  const normalizedPortCount = Math.max(1, Math.trunc(portCount) || 6);
  const ports: SpindlePortSlot[] = Array.from({ length: normalizedPortCount }, (_, portIdx) => ({
    port: portIdx,
    locationId: `pipeid#${portIdx}+element(port_${portIdx})`,
    packets: [],
  }));

  // Distribute packets 1:1 across ports anchored to bytes / chunks
  const packetCount = Math.max(normalizedPortCount, Math.min(12, Math.max(1, bytes.length)));
  for (let i = 0; i < packetCount; i++) {
    const targetPort = i % normalizedPortCount;
    ports[targetPort].packets.push({
      instant: i + 1,
      port: targetPort,
      ratio: '1:1',
      arrow: `socket_left > QuineA.js > QuineB.js > socket_right [port:${targetPort}]`,
      byteCount: Math.max(1, Math.ceil(byteCount / packetCount)),
      autoApplied: true,
      locationId: `pipeid#${targetPort}+element(packet_${i + 1})`,
    });
  }

  return {
    spindle: 'socket_left > QuineA.js <-> QuineB.js > socket_right',
    middleQuines: { A: middleA, B: middleB },
    handoffReceipt: { byteCount, autoAccepted: true, hexPreview },
    portPipe: {
      portCount: normalizedPortCount,
      evenDistributionRatio: '1:1',
      ports,
    },
  };
}

export interface QuineFilledPortRow {
  index: number;
  port: number;
  locationId: string;
  rowKey: string;
  phase: 'start' | 'load' | 'return';
  forwardedTo: string | null;
  skippedNextSpace: boolean;
  matchedSameSame: boolean;
  matchesLast: boolean;
  lockStatus: 'green' | 'red';
  packetCount: number;
  alignedPosition: number;
  backOrderPosition?: number;
  percentile: number;
  hueDeg: number;
  hslGradient: string;
  fillOrder: string;
  mirrored?: boolean;
  inverseOfMirror?: boolean;
  displayLine: string;
}

export interface QuineModeTableResult {
  mode: string;
  fillOrder: string;
  mirroredFromPhase: string;
  lastMatchedPort: number | null;
  filledContentTable: QuineFilledPortRow[];
  consoleOutput: string[];
}

export interface UniversalPortMatchResult {
  phase: 'start' | 'load' | 'return';
  spindle: QuineArrowSpindleResult;
  lastMatchedPort: number | null;
  resizeAligned: boolean;
  alerts: Array<{
    occurred: boolean;
    when: string;
    port: number;
    what: string;
    why: string;
    lockStatus: 'red';
    hue: string;
  }>;
  filledContentTable: QuineFilledPortRow[];
  consoleOutput: string[];
  forwardAlternating: QuineModeTableResult;
  inverseMirror: QuineModeTableResult;
  inverseMirrorInverse: QuineModeTableResult;
  inverseOfInversedForward: QuineModeTableResult;
  onloadSeedRequest: {
    loc: 'onload';
    mode: 'query_seed_fetch_only';
    query: string;
    accepted: boolean;
  } | null;
}

export function runUniversalPortMatchWrapper(options: {
  payloadBytes?: string | number[];
  portCount?: number;
  phase?: 'start' | 'load' | 'return';
  directedPorts?: Record<number, string>;
  datasetTable?: Array<{ matched?: boolean }>;
  seedQuery?: string | null;
  topCfg?: QuineOfQuinesConfig;
  bottomCfg?: QuineOfQuinesConfig;
} = {}): UniversalPortMatchResult {
  const {
    payloadBytes = 'QUINE_SPINDLE_SEED',
    portCount = 6,
    phase = 'load',
    directedPorts = {},
    datasetTable = [],
    seedQuery = getMasterSyncState().activeLinkHref,
    topCfg = {},
    bottomCfg = {},
  } = options;

  const spindle = createQuineArrowSpindle(payloadBytes, topCfg, bottomCfg, portCount);
  const rawPorts = spindle.portPipe.ports;
  const alerts: UniversalPortMatchResult['alerts'] = [];
  let lastMatchedPort: SpindlePortSlot | null = null;

  const evaluatedRows = rawPorts.map((slot, idx) => {
    const directedTarget = directedPorts[slot.port];
    const isForwarded = Boolean(directedTarget);
    const matchesLast = lastMatchedPort !== null && lastMatchedPort.port === slot.port;
    const isSameSame = !isForwarded && (slot.packets.length > 0 || matchesLast);

    if (isForwarded) {
      alerts.push({
        occurred: true,
        when: phase,
        port: slot.port,
        what: 'port_directed_elsewhere',
        why: `forwarded_to:${directedTarget}_skip_next_space`,
        lockStatus: 'red',
        hue: 'hsl(0, 78%, 48%)',
      });
    } else if (isSameSame) {
      lastMatchedPort = slot;
    }

    const rowKey = isForwarded ? `out:${slot.port}` : `in:${slot.port}`;
    return {
      index: idx,
      port: slot.port,
      locationId: slot.locationId,
      rowKey,
      phase,
      forwardedTo: directedTarget || null,
      skippedNextSpace: isForwarded,
      matchedSameSame: isSameSame,
      matchesLast,
      lockStatus: (isForwarded ? 'red' : 'green') as 'green' | 'red',
      packetCount: slot.packets.length,
    };
  });

  const seenKeys = new Set<string>();
  const realignedRows = evaluatedRows
    .slice()
    .sort((a, b) => Number(a.skippedNextSpace) - Number(b.skippedNextSpace) || a.port - b.port)
    .filter((row) => {
      if (seenKeys.has(row.rowKey)) return false;
      seenKeys.add(row.rowKey);
      return true;
    });

  const totalRows = Math.max(1, realignedRows.length);
  const matchedTableCount =
    datasetTable.length > 0
      ? datasetTable.filter((entry) => entry && entry.matched).length
      : realignedRows.filter((r) => r.lockStatus === 'green').length;
  const basePercentile = Math.round(
    (matchedTableCount / Math.max(1, datasetTable.length || totalRows)) * 100
  );

  const computeRowGradient = (status: 'green' | 'red', pct: number): { hueDeg: number; hsl: string } => {
    const clampedPct = Math.max(0, Math.min(100, pct));
    const hueDeg =
      status === 'green'
        ? 120 + Math.round((clampedPct / 100) * 20)
        : Math.max(0, 12 - Math.round((clampedPct / 100) * 12));
    const light = Math.max(30, Math.min(62, 36 + Math.round(clampedPct * 0.24)));
    return { hueDeg, hsl: `hsl(${hueDeg}, 76%, ${light}%)` };
  };

  // Mode 1: Sequential Forward (filledContentTable)
  const filledContentTable: QuineFilledPortRow[] = realignedRows.map((row, pos) => {
    const slotPct = Math.min(100, Math.max(0, Math.round(((pos + 1) / totalRows) * basePercentile)));
    const { hueDeg, hsl } = computeRowGradient(row.lockStatus, slotPct);
    return {
      ...row,
      alignedPosition: pos,
      percentile: slotPct,
      hueDeg,
      hslGradient: hsl,
      fillOrder: 'sequential',
      displayLine: `<__> loc=console color=${hsl} port=${row.port} status=${row.lockStatus} pct=${slotPct}% phase=${phase}`,
    };
  });

  // Mode 2: Forward Alternating (lo/hi interleave)
  const fwdAltSource: QuineFilledPortRow[] = [];
  let fwdLo = 0;
  let fwdHi = filledContentTable.length - 1;
  while (fwdLo <= fwdHi) {
    fwdAltSource.push(filledContentTable[fwdLo++]);
    if (fwdLo <= fwdHi) fwdAltSource.push(filledContentTable[fwdHi--]);
  }
  const forwardAlternatingTable: QuineFilledPortRow[] = fwdAltSource.map((row, pos) => ({
    ...row,
    alignedPosition: pos,
    fillOrder: 'alternating_forward',
    displayLine: `<__> loc=console[forward:alternating] color=${row.hslGradient} port=${row.port} status=${row.lockStatus} pct=${row.percentile}% phase=${phase}`,
  }));

  // Mode 3: Inverse Mirror
  const inverseMirrorTable: QuineFilledPortRow[] = filledContentTable
    .slice()
    .reverse()
    .map((row, mirrorPos) => {
      const mirroredStatus: 'green' | 'red' = row.lockStatus === 'green' ? 'red' : 'green';
      const mirroredPercentile = 100 - row.percentile;
      const { hueDeg, hsl } = computeRowGradient(mirroredStatus, mirroredPercentile);
      return {
        ...row,
        mirrored: true,
        alignedPosition: mirrorPos,
        lockStatus: mirroredStatus,
        percentile: mirroredPercentile,
        hueDeg,
        hslGradient: hsl,
        fillOrder: 'inverse_mirror',
        displayLine: `<__> loc=console[inverse_mirror] color=${hsl} port=${row.port} status=${mirroredStatus} pct=${mirroredPercentile}% phase=${phase}`,
      };
    });

  // Mode 4: Inverse-of-Inverse-Mirror (alternating lo/hi)
  const restoredFromMirror = inverseMirrorTable
    .slice()
    .reverse()
    .map((row) => {
      const restoredStatus: 'green' | 'red' = row.lockStatus === 'green' ? 'red' : 'green';
      const restoredPercentile = 100 - row.percentile;
      const { hueDeg, hsl } = computeRowGradient(restoredStatus, restoredPercentile);
      return {
        ...row,
        mirrored: false,
        inverseOfMirror: true,
        lockStatus: restoredStatus,
        percentile: restoredPercentile,
        hueDeg,
        hslGradient: hsl,
      };
    });
  const altRestored: QuineFilledPortRow[] = [];
  let altLo = 0;
  let altHi = restoredFromMirror.length - 1;
  while (altLo <= altHi) {
    altRestored.push(restoredFromMirror[altLo++]);
    if (altLo <= altHi) altRestored.push(restoredFromMirror[altHi--]);
  }
  const inverseMirrorInverseTable: QuineFilledPortRow[] = altRestored.map((row, altPos) => ({
    ...row,
    alignedPosition: altPos,
    fillOrder: 'alternating',
    displayLine: `<__> loc=console[inverse_mirror_inverse:alternating] color=${row.hslGradient} port=${row.port} status=${row.lockStatus} pct=${row.percentile}% phase=${phase}`,
  }));

  // Mode 5: Inverse-of-Inversed Forward (back_order tail down to 0)
  const backOrderSource = inverseMirrorInverseTable.slice().reverse();
  const inverseOfInversedForwardTable: QuineFilledPortRow[] = backOrderSource.map((row, idx) => {
    const backOrderPosition = backOrderSource.length - 1 - idx;
    const restoredStatus: 'green' | 'red' = row.lockStatus === 'green' ? 'red' : 'green';
    const restoredPercentile = 100 - row.percentile;
    const { hueDeg, hsl } = computeRowGradient(restoredStatus, restoredPercentile);
    return {
      ...row,
      alignedPosition: idx,
      backOrderPosition,
      fillOrder: 'back_order',
      lockStatus: restoredStatus,
      percentile: restoredPercentile,
      hueDeg,
      hslGradient: hsl,
      displayLine: `<__> loc=console[inverse_of_inversed_forward:back_order] color=${hsl} port=${row.port} status=${restoredStatus} pct=${restoredPercentile}% backPos=${backOrderPosition} phase=${phase}`,
    };
  });

  const onloadSeedRequest = seedQuery
    ? {
        loc: 'onload' as const,
        mode: 'query_seed_fetch_only' as const,
        query: String(seedQuery),
        accepted: true,
      }
    : null;

  const resolvedLastPort = (lastMatchedPort as SpindlePortSlot | null)?.port ?? null;

  return {
    phase,
    spindle,
    lastMatchedPort: resolvedLastPort,
    resizeAligned: alerts.length > 0,
    alerts,
    filledContentTable,
    consoleOutput: filledContentTable.map((r) => r.displayLine),
    forwardAlternating: {
      mode: 'forward_alternating',
      fillOrder: 'alternating_forward',
      mirroredFromPhase: phase,
      lastMatchedPort: resolvedLastPort,
      filledContentTable: forwardAlternatingTable,
      consoleOutput: forwardAlternatingTable.map((r) => r.displayLine),
    },
    inverseMirror: {
      mode: 'inverse_mirror',
      fillOrder: 'inverse_mirror',
      mirroredFromPhase: phase,
      lastMatchedPort: resolvedLastPort,
      filledContentTable: inverseMirrorTable,
      consoleOutput: inverseMirrorTable.map((r) => r.displayLine),
    },
    inverseMirrorInverse: {
      mode: 'inverse_mirror_inverse',
      fillOrder: 'alternating',
      mirroredFromPhase: phase,
      lastMatchedPort: resolvedLastPort,
      filledContentTable: inverseMirrorInverseTable,
      consoleOutput: inverseMirrorInverseTable.map((r) => r.displayLine),
    },
    inverseOfInversedForward: {
      mode: 'inverse_of_inversed_forward',
      fillOrder: 'back_order',
      mirroredFromPhase: phase,
      lastMatchedPort: resolvedLastPort,
      filledContentTable: inverseOfInversedForwardTable,
      consoleOutput: inverseOfInversedForwardTable.map((r) => r.displayLine),
    },
    onloadSeedRequest,
  };
}

// ============================================================================
// 3. QUINE SPROCKET CLUSTER COORDINATOR (LINKED TO MASTER CLOCK & HUE PROFILE)
// ============================================================================

export interface QuineClusterNode {
  nodeId: string;
  ipRange: string;
  portIndex: number;
  octaveClass: PortOctaveClassification;
  virtualPort: number;
  crtSlot: number;
  quineFrame: string;
  mirrorFrame: string;
  sha256Ack: string;
  syncedAt: string;
  status: 'SYNCHRONIZED' | 'STANDBY' | 'CONFLICT_GUARD';
  forwardHueHex: string;
  inverseHueHex: string;
  fillSlotPosition: number;
}

export interface QuineClusterTelemetry {
  cycle: number;
  joinerToken: string;
  wireFrame: string;
  inverseMirror: string;
  tickProjection: TickProjectionResult;
  activeNodes: QuineClusterNode[];
  sprocketDigest: string;
  aggregateBandwidthKbps: number;
  activeFillMode: QuineFillOrderMode;
  portMatchSuite: UniversalPortMatchResult;
}

export class QuineSprocketCluster {
  private cycle = 0;
  private latestTelemetry: QuineClusterTelemetry | null = null;

  constructor() {
    this.syncCluster({
      sourceEvent: 'BOOT_QUINE_SPINDLE',
      subnets: ['192.0.2.0/24', '198.51.100.0/24', '203.0.113.0/24', '10.6.7.0/24', '172.16.11.0/24', '100.64.46.0/24'],
    });
  }

  public buildQuineSpindleFrame(seedTag: string, crtSlot: number, portOffset: number): {
    forwardFrame: string;
    mirrorFrame: string;
    selfHash: string;
  } {
    const cleanTag = seedTag.replace(/\s+/g, '_').slice(0, 32);
    const forwardFrame = `${QUINE_WIRE_FRAME}${QUINE_JOINER}CRT=${crtSlot}:PORT=${portOffset}:TAG=${cleanTag}`;
    const mirrorFrame = `${QUINE_INVERSE_MIRROR}${QUINE_JOINER}${Array.from(cleanTag).reverse().join('')}:PORT=${portOffset}`;
    const selfHash = sha256HexSync(canonicalSerialize({ forwardFrame, mirrorFrame, crtSlot, portOffset }));
    return { forwardFrame, mirrorFrame, selfHash };
  }

  public syncCluster(opts: {
    sourceEvent?: string;
    subnets?: string[];
    tickPs?: bigint;
    direction?: 'eastbound' | 'westbound';
    blocksMined?: number;
    hashRate?: number;
    directedPorts?: Record<number, string>;
  } = {}): QuineClusterTelemetry {
    this.cycle++;
    const master = getMasterSyncState();
    const nowPs = opts.tickPs ?? BigInt(Date.now()) * 1_000_000_000n;
    const dir = opts.direction ?? (master.directionMode === 'INVERSE_RETURN' ? 'westbound' : 'eastbound');
    const proj = globalWgs84Engine.projectTick(nowPs, dir);
    const subnets =
      opts.subnets && opts.subnets.length > 0
        ? opts.subnets
        : ['192.0.2.0/24', '198.51.100.0/24', '203.0.113.0/24', '10.6.7.0/24', '172.16.11.0/24', '100.64.46.0/24'];

    const activeM = globalWgs84Engine.activeM;
    const count = Math.max(6, Math.min(12, activeM));
    const nextNodes: QuineClusterNode[] = [];

    for (let p = 0; p < count; p++) {
      const oct = classifyPortOctaveChannel(p, activeM);
      const ipRange = subnets[p % subnets.length];
      const vPort = oct.virtualPortOffset;
      const crtSlot = (proj.crtCanonicalSlot + p * 7) % globalWgs84Engine.crtModulus;
      const { forwardFrame, mirrorFrame, selfHash } = this.buildQuineSpindleFrame(
        `${opts.sourceEvent || 'TARS'}_${ipRange}_C${this.cycle}`,
        crtSlot,
        vPort
      );
      const hueProf = computeBlockPrismMerkleHueProfile({
        index: p,
        total: count,
        mode: master.fillOrderMode,
        simTimeSec: master.simTimeSec,
        speed: master.speedMultiplier,
      });

      nextNodes.push({
        nodeId: `QUINE-N${p}-M${activeM}`,
        ipRange,
        portIndex: p,
        octaveClass: oct,
        virtualPort: vPort,
        crtSlot,
        quineFrame: forwardFrame,
        mirrorFrame,
        sha256Ack: selfHash,
        syncedAt: new Date().toISOString(),
        status: oct.usageClass === 'PRIVATE_USE' ? 'SYNCHRONIZED' : 'STANDBY',
        forwardHueHex: hueProf.forwardHex,
        inverseHueHex: hueProf.inverseHex,
        fillSlotPosition: hueProf.slotPosition,
      });
    }

    const portMatchSuite = runUniversalPortMatchWrapper({
      payloadBytes: `${opts.sourceEvent || 'QUINE'}_${master.meta}_${this.cycle}`,
      portCount: count,
      phase: master.directionMode === 'INVERSE_RETURN' ? 'return' : 'load',
      directedPorts: opts.directedPorts ?? { [count - 1]: `VP-${9000 + activeM * 100}` },
      datasetTable: nextNodes.map((n) => ({ matched: n.status === 'SYNCHRONIZED' })),
      seedQuery: master.activeLinkHref,
      topCfg: {
        orderMode: master.fillOrderMode === 'forwardAlternating' ? 'alternating' : 'sequential',
      },
      bottomCfg: {
        orderMode: master.fillOrderMode === 'inverseOfInversedForward' ? 'universal' : 'sequential',
      },
    });

    const sprocketDigest = sha256HexSync(
      canonicalSerialize({
        cycle: this.cycle,
        crtSlot: proj.crtCanonicalSlot,
        fillMode: master.fillOrderMode,
        nodes: nextNodes.map((n) => ({ id: n.nodeId, port: n.virtualPort, ack: n.sha256Ack })),
      })
    );

    const hashContribution =
      typeof opts.hashRate === 'number' && opts.hashRate > 0
        ? Math.round((opts.hashRate / 1000) % 4096)
        : 512;

    const telemetry: QuineClusterTelemetry = {
      cycle: this.cycle,
      joinerToken: QUINE_JOINER,
      wireFrame: QUINE_WIRE_FRAME,
      inverseMirror: QUINE_INVERSE_MIRROR,
      tickProjection: proj,
      activeNodes: nextNodes,
      sprocketDigest,
      aggregateBandwidthKbps: 1200 + nextNodes.length * 144 + hashContribution,
      activeFillMode: master.fillOrderMode,
      portMatchSuite,
    };

    this.latestTelemetry = telemetry;

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia-quine-cluster-updated', { detail: telemetry }));
    }

    return telemetry;
  }

  public getTelemetry(): QuineClusterTelemetry {
    if (!this.latestTelemetry) {
      return this.syncCluster({ sourceEvent: 'LAZY_INIT' });
    }
    return this.latestTelemetry;
  }
}

export const globalQuineCluster = new QuineSprocketCluster();
