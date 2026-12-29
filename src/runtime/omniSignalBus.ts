/**
 * ============================================================================
 * OMNI SIGNAL BUS — Gaia / Azazel Server-Authoritative Real-Time Broadcast Layer
 * ============================================================================
 * - Real WebSocket pub/sub channel broadcast (`/ws/omni-signal`) with default
 *   channel `gaia_azazel_signal`.
 * - Every broadcast frame is cryptographically stamped by the Azazel Remembral
 *   Kernel (FNV-1a32 + meta-taint microdot + Intelligence Interaction ID) and
 *   persisted atomically to `workspace/omni_signal_bus.json`.
 * - Idempotent signal delivery (`signalId` deduplication), live presence count,
 *   channel isolation, and initial state sync on connect/reconnect.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { WebSocket } from 'ws';
import { azazelRemembralKernel } from '../azazelRemembralKernel.ts';

export const OMNI_DEFAULT_CHANNEL = 'gaia_azazel_signal';
const VALID_CHANNEL_RE = /^[a-zA-Z0-9._:-]{1,64}$/;
const MAX_PAYLOAD_CHARS = 2048;
const MAX_HISTORY_ENTRIES = 256;

export interface OmniSignalFrame {
  signalId: string;
  channel: string;
  payload: string;
  origin: string;
  sender: string;
  time: number;
  isoUtc: string;
  fnv1a32: string;
  azazelMicrodot: string;
  azazelGeneration: number;
  azazelIIId: string;
}

interface OmniClientConnection {
  clientId: string;
  ws: WebSocket;
  channel: string;
  origin: string;
  sender: string;
  connectedAt: string;
}

interface OmniDiskSnapshot {
  schema: 'gaia.omni-signal-bus/v1';
  updatedAt: string;
  totalBroadcasts: number;
  history: OmniSignalFrame[];
}

export function normalizeOmniChannel(raw: unknown): string {
  const cleaned = typeof raw === 'string' ? raw.trim() : '';
  if (cleaned && VALID_CHANNEL_RE.test(cleaned)) {
    return cleaned;
  }
  return OMNI_DEFAULT_CHANNEL;
}

function sanitizeShortText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

export type OmniSignalListener = (frame: OmniSignalFrame) => void;

export class OmniSignalBus {
  private readonly clients = new Map<string, OmniClientConnection>();
  private readonly history: OmniSignalFrame[] = [];
  private readonly seenSignalIds = new Set<string>();
  private readonly broadcastListeners = new Set<OmniSignalListener>();
  private readonly persistFile: string;
  private totalBroadcasts = 0;

  public subscribe(listener: OmniSignalListener): () => void {
    this.broadcastListeners.add(listener);
    return () => {
      this.broadcastListeners.delete(listener);
    };
  }

  constructor(persistFile?: string) {
    this.persistFile = persistFile || path.resolve(process.cwd(), 'workspace', 'omni_signal_bus.json');
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.persistFile)) return;
      const raw = fs.readFileSync(this.persistFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<OmniDiskSnapshot>;
      if (typeof parsed.totalBroadcasts === 'number' && Number.isFinite(parsed.totalBroadcasts)) {
        this.totalBroadcasts = parsed.totalBroadcasts;
      }
      if (Array.isArray(parsed.history)) {
        for (const item of parsed.history.slice(-MAX_HISTORY_ENTRIES)) {
          if (!item || typeof item.signalId !== 'string' || typeof item.payload !== 'string') continue;
          if (this.seenSignalIds.has(item.signalId)) continue;
          this.seenSignalIds.add(item.signalId);
          this.history.push(item);
        }
      }
    } catch {
      // start with empty history if file unreadable
    }
  }

  private saveToDisk(): void {
    try {
      const dir = path.dirname(this.persistFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const payload: OmniDiskSnapshot = {
        schema: 'gaia.omni-signal-bus/v1',
        updatedAt: new Date().toISOString(),
        totalBroadcasts: this.totalBroadcasts,
        history: this.history.slice(-MAX_HISTORY_ENTRIES),
      };
      const tmp = `${this.persistFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, this.persistFile);
      try {
        fs.chmodSync(this.persistFile, 0o600);
      } catch {
        // ignore chmod errors
      }
    } catch {
      // non-fatal persist error
    }
  }

  private sendJson(ws: WebSocket, obj: Record<string, unknown>): void {
    if (ws.readyState === 1) {
      try {
        ws.send(JSON.stringify(obj));
      } catch {
        // ignore broken pipe
      }
    }
  }

  public getChannelPeerCount(channel: string): number {
    const ch = normalizeOmniChannel(channel);
    let count = 0;
    for (const c of this.clients.values()) {
      if (c.channel === ch) count++;
    }
    return count;
  }

  public getHistory(channel?: string, limit = 40): OmniSignalFrame[] {
    const bounded = Math.max(1, Math.min(MAX_HISTORY_ENTRIES, Math.floor(limit || 40)));
    const filtered = channel
      ? this.history.filter((f) => f.channel === normalizeOmniChannel(channel))
      : this.history;
    return filtered.slice(-bounded);
  }

  public registerClient(
    ws: WebSocket,
    opts?: { channel?: string; origin?: string; sender?: string }
  ): { clientId: string; channel: string; peers: number } {
    const clientId = `omni_${crypto.randomBytes(6).toString('hex')}`;
    const channel = normalizeOmniChannel(opts?.channel);
    const origin = sanitizeShortText(opts?.origin, 'gaia-nexus', 120);
    const sender = sanitizeShortText(opts?.sender, 'OMNI_OPERATOR', 80);

    const conn: OmniClientConnection = {
      clientId,
      ws,
      channel,
      origin,
      sender,
      connectedAt: new Date().toISOString(),
    };
    this.clients.set(clientId, conn);

    const peers = this.getChannelPeerCount(channel);
    // Initial authoritative state sync on connect/reconnect
    this.sendJson(ws, {
      type: 'sync',
      channel,
      clientId,
      peers,
      totalClients: this.clients.size,
      totalBroadcasts: this.totalBroadcasts,
      history: this.getHistory(channel, 32),
      serverTime: Date.now(),
    });

    this.broadcastPresence(channel, 'peer:joined', clientId, sender);
    return { clientId, channel, peers };
  }

  public switchChannel(clientId: string, nextChannelRaw: string): { channel: string; peers: number } | null {
    const conn = this.clients.get(clientId);
    if (!conn) return null;
    const prevChannel = conn.channel;
    const nextChannel = normalizeOmniChannel(nextChannelRaw);
    if (prevChannel === nextChannel) {
      return { channel: nextChannel, peers: this.getChannelPeerCount(nextChannel) };
    }
    conn.channel = nextChannel;
    this.broadcastPresence(prevChannel, 'peer:left', clientId, conn.sender);
    const peers = this.getChannelPeerCount(nextChannel);
    this.sendJson(conn.ws, {
      type: 'sync',
      channel: nextChannel,
      clientId,
      peers,
      totalClients: this.clients.size,
      totalBroadcasts: this.totalBroadcasts,
      history: this.getHistory(nextChannel, 32),
      serverTime: Date.now(),
    });
    this.broadcastPresence(nextChannel, 'peer:joined', clientId, conn.sender);
    return { channel: nextChannel, peers };
  }

  public removeClient(clientId: string): void {
    const conn = this.clients.get(clientId);
    if (!conn) return;
    this.clients.delete(clientId);
    this.broadcastPresence(conn.channel, 'peer:left', clientId, conn.sender);
  }

  private broadcastPresence(
    channel: string,
    event: 'peer:joined' | 'peer:left',
    clientId: string,
    sender: string
  ): void {
    const peers = this.getChannelPeerCount(channel);
    const frame = JSON.stringify({
      type: 'presence',
      event,
      channel,
      clientId,
      sender,
      peers,
      totalClients: this.clients.size,
      time: Date.now(),
    });
    for (const c of this.clients.values()) {
      if (c.channel !== channel) continue;
      if (c.ws.readyState === 1) {
        try {
          c.ws.send(frame);
        } catch {
          // ignore broken pipe
        }
      }
    }
  }

  public broadcast(input: {
    channel?: string;
    payload: string;
    origin?: string;
    sender?: string;
    signalId?: string;
  }): { ok: boolean; duplicate?: boolean; deliveredCount: number; frame?: OmniSignalFrame; error?: string } {
    const channel = normalizeOmniChannel(input.channel);
    const payload = sanitizeShortText(input.payload, '', MAX_PAYLOAD_CHARS);
    if (!payload) {
      return { ok: false, deliveredCount: 0, error: 'EMPTY_SIGNAL_PAYLOAD' };
    }
    const origin = sanitizeShortText(input.origin, 'gaia-nexus-server', 120);
    const sender = sanitizeShortText(input.sender, 'OMNI-KERNEL', 80);

    // Idempotent duplicate guard
    const requestedId =
      typeof input.signalId === 'string' && /^[a-zA-Z0-9._:-]{6,64}$/.test(input.signalId.trim())
        ? input.signalId.trim()
        : `sig_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;

    if (this.seenSignalIds.has(requestedId)) {
      const existing = this.history.find((f) => f.signalId === requestedId);
      return { ok: true, duplicate: true, deliveredCount: 0, frame: existing };
    }

    const nowMs = Date.now();
    const isoUtc = new Date(nowMs).toISOString();
    const fnv1a32 = azazelRemembralKernel.computeFnv1a32(`${channel}|${origin}|${sender}|${payload}|${nowMs}`);
    const microdot = azazelRemembralKernel.forgeMetaTaintMicrodot(`OMNI:${channel}`, isoUtc, fnv1a32);
    const ii = azazelRemembralKernel.intelligenceInteraction(
      'OMNI_SIGNAL_BROADCAST',
      {
        signalId: requestedId,
        channel,
        origin,
        sender,
        payloadLength: payload.length,
        fnv1a32,
      },
      { channel }
    );

    const frame: OmniSignalFrame = {
      signalId: requestedId,
      channel,
      payload,
      origin,
      sender,
      time: nowMs,
      isoUtc,
      fnv1a32,
      azazelMicrodot: microdot.sigil,
      azazelGeneration: microdot.generation,
      azazelIIId: ii.id,
    };

    this.seenSignalIds.add(requestedId);
    this.history.push(frame);
    if (this.history.length > MAX_HISTORY_ENTRIES) {
      const dropped = this.history.shift();
      if (dropped) this.seenSignalIds.delete(dropped.signalId);
    }
    this.totalBroadcasts += 1;
    this.saveToDisk();

    // Emit frame matching the OmniBus `{ channel, payload, origin, time, ... }` contract
    const serialized = JSON.stringify({
      type: 'signal',
      ...frame,
      peers: this.getChannelPeerCount(channel),
    });

    let deliveredCount = 0;
    for (const c of this.clients.values()) {
      if (c.channel !== channel) continue;
      if (c.ws.readyState === 1) {
        try {
          c.ws.send(serialized);
          deliveredCount++;
        } catch {
          // ignore broken pipe
        }
      }
    }

    for (const listener of this.broadcastListeners) {
      try {
        listener(frame);
      } catch {
        // isolate downstream subscriber errors from bus broadcast
      }
    }

    return { ok: true, deliveredCount, frame };
  }

  public getStatus(channel?: string) {
    const activeChannels = new Map<string, number>();
    for (const c of this.clients.values()) {
      activeChannels.set(c.channel, (activeChannels.get(c.channel) || 0) + 1);
    }
    const targetChannel = channel ? normalizeOmniChannel(channel) : OMNI_DEFAULT_CHANNEL;
    return {
      ok: true,
      defaultChannel: OMNI_DEFAULT_CHANNEL,
      channel: targetChannel,
      wsEndpoint: '/ws/omni-signal',
      persistedFile: 'workspace/omni_signal_bus.json',
      connectedClients: this.clients.size,
      channelPeers: this.getChannelPeerCount(targetChannel),
      totalBroadcasts: this.totalBroadcasts,
      activeChannels: Object.fromEntries(activeChannels.entries()),
      recentSignals: this.getHistory(targetChannel, 25),
    };
  }
}

export const omniSignalBus = new OmniSignalBus();
