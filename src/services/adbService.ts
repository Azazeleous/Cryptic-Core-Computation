/// <reference types="w3c-web-usb" />
/**
 * Genuine ADB Protocol Service (WebUSB Internals + ADB Wireless Debugging via /ws/adb-tcp)
 * Built on @yume-chan/adb & @yume-chan/adb-daemon-webusb with WebCrypto RSA-2048 keys,
 * 24-byte binary packet framing for TCP-over-WebSocket, interactive pty shell,
 * sync file list/pull/push into VFS, getprop inspection, and tcpip enablement.
 */

import {
  Adb,
  AdbCredentialStore,
  AdbDaemonConnection,
  AdbDaemonTransport,
  AdbPacketData,
  AdbPacketInit,
  AdbPrivateKey,
  calculateChecksum,
} from '@yume-chan/adb';
import {
  AdbDaemonWebUsbDevice,
  AdbDaemonWebUsbDeviceManager,
} from '@yume-chan/adb-daemon-webusb';
import {
  Consumable,
  ReadableStream,
  WritableStream,
} from '@yume-chan/stream-extra';
import { parseAdbTcpEndpoint } from './adbTcpValidation';
import { vfs } from './vfsService';

export const ADB_KEY_STORAGE_KEY = 'hyperterminal_adb_rsa_pkcs8_v1';
export const MAX_ADB_PAYLOAD_BYTES = 16 * 1024 * 1024;

export interface AdbUsbEndpointDescriptor {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
  packetSize: number;
}

export interface AdbUsbInterfaceDescriptor {
  interfaceNumber: number;
  alternateSetting: number;
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  claimed: boolean;
  endpoints: AdbUsbEndpointDescriptor[];
}

export interface AdbUsbHardwareDetails {
  vendorId: string;
  productId: string;
  usbVersion: string;
  deviceClass: number;
  manufacturerName: string;
  productName: string;
  serialNumber: string;
  opened: boolean;
  configurationValue: number | null;
  interfaces: AdbUsbInterfaceDescriptor[];
}

export interface AdbRemoteEntry {
  name: string;
  size: number;
  isDir: boolean;
  mode: number;
  mtime: number;
}

export interface AdbConnectionState {
  status: 'disconnected' | 'connecting' | 'authenticating' | 'connected' | 'error';
  mode: 'none' | 'webusb' | 'wireless';
  serial: string | null;
  productName: string | null;
  endpoint: string | null;
  banner: {
    model?: string;
    product?: string;
    device?: string;
    features?: string[];
  } | null;
  maxPayloadSize: number;
  usbHardware: AdbUsbHardwareDetails | null;
  properties: Record<string, string>;
  error: string | null;
  connectedAt: string | null;
}

/**
 * Pure 24-byte ADB wire-packet binary serializer (header LE + payload).
 */
export function serializeAdbPacketBytes(packet: AdbPacketInit): Uint8Array {
  const payload = packet.payload instanceof Uint8Array ? packet.payload : new Uint8Array(0);
  const payloadLength = payload.byteLength;
  const checksum =
    typeof packet.checksum === 'number' ? packet.checksum >>> 0 : calculateChecksum(payload);
  const magic =
    typeof packet.magic === 'number' ? packet.magic >>> 0 : (packet.command ^ 0xffffffff) >>> 0;

  const out = new Uint8Array(24 + payloadLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, packet.command >>> 0, true);
  view.setUint32(4, packet.arg0 >>> 0, true);
  view.setUint32(8, packet.arg1 >>> 0, true);
  view.setUint32(12, payloadLength >>> 0, true);
  view.setUint32(16, checksum, true);
  view.setUint32(20, magic, true);
  if (payloadLength > 0) {
    out.set(payload, 24);
  }
  return out;
}

/**
 * Incremental streaming parser for raw TCP/WebSocket byte chunks into AdbPacketData frames.
 */
export class AdbBinaryPacketFramer {
  private buffer: Uint8Array = new Uint8Array(0);

  public push(chunk: Uint8Array): AdbPacketData[] {
    if (chunk.byteLength > 0) {
      const merged = new Uint8Array(this.buffer.byteLength + chunk.byteLength);
      merged.set(this.buffer, 0);
      merged.set(chunk, this.buffer.byteLength);
      this.buffer = merged;
    }

    const packets: AdbPacketData[] = [];
    while (this.buffer.byteLength >= 24) {
      const view = new DataView(this.buffer.buffer, this.buffer.byteOffset, this.buffer.byteLength);
      const command = view.getUint32(0, true);
      const arg0 = view.getUint32(4, true);
      const arg1 = view.getUint32(8, true);
      const payloadLength = view.getUint32(12, true);
      const magic = view.getUint32(20, true);

      if (((command ^ 0xffffffff) >>> 0) !== magic) {
        throw new Error(
          `ADB framing desync: invalid magic 0x${magic.toString(16)} for command 0x${command.toString(16)}`
        );
      }
      if (payloadLength > MAX_ADB_PAYLOAD_BYTES) {
        throw new Error(`ADB payload exceeds limit (${payloadLength} bytes)`);
      }

      const totalLength = 24 + payloadLength;
      if (this.buffer.byteLength < totalLength) {
        break;
      }

      const payload =
        payloadLength > 0
          ? new Uint8Array(this.buffer.subarray(24, totalLength))
          : new Uint8Array(0);

      packets.push({
        command,
        arg0,
        arg1,
        payload,
      });

      this.buffer =
        this.buffer.byteLength === totalLength
          ? new Uint8Array(0)
          : new Uint8Array(this.buffer.subarray(totalLength));
    }
    return packets;
  }
}

/**
 * Persistent WebCrypto RSA-2048 PKCS#8 ADB credential store.
 */
export class GaiaAdbWebCredentialStore implements AdbCredentialStore {
  private memoryKey: AdbPrivateKey | null = null;

  private loadStoredKey(): AdbPrivateKey | null {
    if (this.memoryKey) return this.memoryKey;
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(ADB_KEY_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (typeof parsed?.pkcs8Base64 !== 'string') return null;
      const bin = atob(parsed.pkcs8Base64);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      this.memoryKey = {
        buffer: buf,
        name: typeof parsed.name === 'string' ? parsed.name : 'HyperTerminal@gaia',
      };
      return this.memoryKey;
    } catch {
      return null;
    }
  }

  private saveStoredKey(key: AdbPrivateKey): void {
    this.memoryKey = key;
    if (typeof localStorage === 'undefined') return;
    try {
      let bin = '';
      for (let i = 0; i < key.buffer.length; i++) {
        bin += String.fromCharCode(key.buffer[i]);
      }
      localStorage.setItem(
        ADB_KEY_STORAGE_KEY,
        JSON.stringify({
          pkcs8Base64: btoa(bin),
          name: key.name || 'HyperTerminal@gaia',
        })
      );
    } catch {
      // Ignore storage quota issues
    }
  }

  public async generateKey(): Promise<AdbPrivateKey> {
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      throw new Error('WebCrypto SubtleCrypto is unavailable to generate ADB RSA-2048 identity');
    }
    const keyPair = await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify']
    );
    const pkcs8 = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
    const privateKey: AdbPrivateKey = {
      buffer: new Uint8Array(pkcs8),
      name: 'HyperTerminal@gaia',
    };
    this.saveStoredKey(privateKey);
    return privateKey;
  }

  public *iterateKeys(): Iterable<AdbPrivateKey> {
    const existing = this.loadStoredKey();
    if (existing) {
      yield existing;
    }
  }
}

export function inspectUsbDevice(device: USBDevice): AdbUsbHardwareDetails {
  const activeConfig = device.configuration || device.configurations?.[0] || null;
  const interfaces: AdbUsbInterfaceDescriptor[] = (activeConfig?.interfaces || []).map((iface) => {
    const alt = iface.alternate || iface.alternates?.[0];
    return {
      interfaceNumber: iface.interfaceNumber,
      alternateSetting: alt?.alternateSetting ?? 0,
      interfaceClass: alt?.interfaceClass ?? 0,
      interfaceSubclass: alt?.interfaceSubclass ?? 0,
      interfaceProtocol: alt?.interfaceProtocol ?? 0,
      claimed: Boolean(iface.claimed),
      endpoints: (alt?.endpoints || []).map((ep) => ({
        endpointNumber: ep.endpointNumber,
        direction: ep.direction,
        type: ep.type,
        packetSize: ep.packetSize,
      })),
    };
  });

  return {
    vendorId: `0x${device.vendorId.toString(16).padStart(4, '0')}`,
    productId: `0x${device.productId.toString(16).padStart(4, '0')}`,
    usbVersion: `${device.usbVersionMajor}.${device.usbVersionMinor}.${device.usbVersionSubminor}`,
    deviceClass: device.deviceClass,
    manufacturerName: device.manufacturerName || 'Unknown Vendor',
    productName: device.productName || 'Android USB Device',
    serialNumber: device.serialNumber || 'UNAVAILABLE',
    opened: device.opened,
    configurationValue: activeConfig?.configurationValue ?? null,
    interfaces,
  };
}

function createWebSocketAdbConnection(wsUrl: string): Promise<{
  connection: AdbDaemonConnection;
  closeSocket: () => void;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';
    const framer = new AdbBinaryPacketFramer();
    let settled = false;

    const timeoutId = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.close();
        } catch {}
        reject(new Error('ADB Wireless TCP bridge handshake timed out'));
      }
    }, 10000);

    ws.onopen = () => {
      clearTimeout(timeoutId);
      settled = true;

      const readable = new ReadableStream<AdbPacketData>({
        start(controller) {
          ws.onmessage = (event) => {
            try {
              const rawBytes =
                event.data instanceof ArrayBuffer
                  ? new Uint8Array(event.data)
                  : new Uint8Array(0);
              const frames = framer.push(rawBytes);
              for (const frame of frames) {
                controller.enqueue(frame);
              }
            } catch (err) {
              controller.error(err);
            }
          };
          ws.onclose = () => {
            try {
              controller.close();
            } catch {}
          };
          ws.onerror = () => {
            try {
              controller.error(new Error('ADB Wireless WebSocket transport error'));
            } catch {}
          };
        },
        cancel() {
          try {
            ws.close();
          } catch {}
        },
      });

      const writable = new WritableStream<Consumable<AdbPacketInit>>({
        write(consumable) {
          const bytes = serializeAdbPacketBytes(consumable.value);
          consumable.consume();
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(bytes.slice().buffer);
          } else {
            throw new Error('ADB Wireless socket is closed');
          }
        },
        close() {
          try {
            ws.close();
          } catch {}
        },
        abort() {
          try {
            ws.close();
          } catch {}
        },
      });

      resolve({
        connection: { readable, writable },
        closeSocket: () => {
          try {
            ws.close();
          } catch {}
        },
      });
    };

    ws.onerror = () => {
      if (!settled) {
        clearTimeout(timeoutId);
        settled = true;
        reject(new Error(`Unable to open ADB TCP bridge socket at ${wsUrl}`));
      }
    };

    ws.onclose = (ev) => {
      if (!settled) {
        clearTimeout(timeoutId);
        settled = true;
        reject(
          new Error(ev.reason || `ADB Wireless socket closed before opening (code ${ev.code})`)
        );
      }
    };
  });
}

const INITIAL_STATE: AdbConnectionState = {
  status: 'disconnected',
  mode: 'none',
  serial: null,
  productName: null,
  endpoint: null,
  banner: null,
  maxPayloadSize: 0,
  usbHardware: null,
  properties: {},
  error: null,
  connectedAt: null,
};

class GaiaAdbService {
  private adb: Adb | null = null;
  private activeCloser: (() => void) | null = null;
  private credentialStore = new GaiaAdbWebCredentialStore();
  private state: AdbConnectionState = { ...INITIAL_STATE };
  private listeners = new Set<(state: AdbConnectionState) => void>();

  public getState(): AdbConnectionState {
    return {
      ...this.state,
      properties: { ...this.state.properties },
    };
  }

  public isConnected(): boolean {
    return this.adb !== null && this.state.status === 'connected';
  }

  public isWebUsbSupported(): boolean {
    return Boolean(typeof navigator !== 'undefined' && AdbDaemonWebUsbDeviceManager.BROWSER);
  }

  public subscribe(listener: (state: AdbConnectionState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  private setState(patch: Partial<AdbConnectionState>) {
    this.state = { ...this.state, ...patch };
    const snap = this.getState();
    this.listeners.forEach((cb) => cb(snap));
  }

  public async listAuthorizedUsbDevices(): Promise<AdbDaemonWebUsbDevice[]> {
    const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
    if (!manager) return [];
    return manager.getDevices();
  }

  public async inspectAuthorizedUsbHardware(): Promise<AdbUsbHardwareDetails[]> {
    const devs = await this.listAuthorizedUsbDevices();
    return devs.map((d) => inspectUsbDevice(d.raw));
  }

  public async connectUsb(preselectedDevice?: AdbDaemonWebUsbDevice): Promise<AdbConnectionState> {
    const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
    if (!manager) {
      const msg = 'WebUSB is not supported in this browser or context.';
      this.setState({ status: 'error', error: msg });
      throw new Error(msg);
    }

    await this.disconnect();
    this.setState({ status: 'connecting', mode: 'webusb', error: null });

    try {
      const device = preselectedDevice || (await manager.requestDevice());
      if (!device) {
        this.setState({ ...INITIAL_STATE });
        throw new Error('No USB device selected.');
      }

      const hwBefore = inspectUsbDevice(device.raw);
      this.setState({
        status: 'authenticating',
        usbHardware: hwBefore,
        serial: device.serial,
        productName: device.name,
      });

      const connection = await device.connect();
      const transport = await AdbDaemonTransport.authenticate({
        serial: device.serial,
        connection,
        credentialStore: this.credentialStore,
      });

      const adbInstance = new Adb(transport);
      this.adb = adbInstance;
      this.watchDisconnect(transport);

      const hwAfter = inspectUsbDevice(device.raw);
      const props = await this.fetchCorePropertiesSafe(adbInstance);

      this.setState({
        status: 'connected',
        mode: 'webusb',
        serial: adbInstance.serial,
        productName: props['ro.product.model'] || hwAfter.productName || device.name,
        endpoint: `WebUSB ${hwAfter.vendorId}:${hwAfter.productId}`,
        banner: {
          model: adbInstance.banner.model,
          product: adbInstance.banner.product,
          device: adbInstance.banner.device,
          features: [...adbInstance.deviceFeatures],
        },
        maxPayloadSize: adbInstance.maxPayloadSize,
        usbHardware: hwAfter,
        properties: props,
        error: null,
        connectedAt: new Date().toISOString(),
      });

      return this.getState();
    } catch (err: any) {
      const msg = err?.message || 'WebUSB ADB connection failed';
      this.setState({ status: 'error', error: msg });
      throw new Error(msg);
    }
  }

  public async connectWireless(hostOrEndpoint: string, port?: number): Promise<AdbConnectionState> {
    const validated = parseAdbTcpEndpoint(hostOrEndpoint, port);
    await this.disconnect();

    this.setState({
      status: 'connecting',
      mode: 'wireless',
      endpoint: validated.normalized,
      serial: validated.normalized,
      error: null,
    });

    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/adb-tcp?host=${encodeURIComponent(
        validated.host
      )}&port=${encodeURIComponent(String(validated.port))}`;

      const { connection, closeSocket } = await createWebSocketAdbConnection(wsUrl);
      this.activeCloser = closeSocket;

      this.setState({ status: 'authenticating' });

      const transport = await AdbDaemonTransport.authenticate({
        serial: validated.normalized,
        connection,
        credentialStore: this.credentialStore,
      });

      const adbInstance = new Adb(transport);
      this.adb = adbInstance;
      this.watchDisconnect(transport);

      const props = await this.fetchCorePropertiesSafe(adbInstance);
      this.setState({
        status: 'connected',
        mode: 'wireless',
        serial: adbInstance.serial,
        productName: props['ro.product.model'] || adbInstance.banner.model || validated.normalized,
        endpoint: validated.normalized,
        banner: {
          model: adbInstance.banner.model,
          product: adbInstance.banner.product,
          device: adbInstance.banner.device,
          features: [...adbInstance.deviceFeatures],
        },
        maxPayloadSize: adbInstance.maxPayloadSize,
        usbHardware: null,
        properties: props,
        error: null,
        connectedAt: new Date().toISOString(),
      });

      return this.getState();
    } catch (err: any) {
      const msg = err?.message || `ADB Wireless connection failed (${validated.normalized})`;
      this.setState({ status: 'error', error: msg });
      throw new Error(msg);
    }
  }

  private watchDisconnect(transport: AdbDaemonTransport) {
    transport.disconnected
      .then(() => {
        if (this.adb?.transport === transport) {
          this.adb = null;
          this.activeCloser = null;
          this.setState({ ...INITIAL_STATE });
        }
      })
      .catch(() => {
        if (this.adb?.transport === transport) {
          this.adb = null;
          this.activeCloser = null;
          this.setState({ ...INITIAL_STATE });
        }
      });
  }

  private async fetchCorePropertiesSafe(adbInstance: Adb): Promise<Record<string, string>> {
    const keys = [
      'ro.product.model',
      'ro.product.manufacturer',
      'ro.build.version.release',
      'ro.build.version.sdk',
      'ro.product.cpu.abi',
    ];
    const props: Record<string, string> = {};
    for (const k of keys) {
      try {
        const val = await adbInstance.getProp(k);
        if (val) props[k] = val.trim();
      } catch {
        // Skip unsupported prop read
      }
    }
    return props;
  }

  public async disconnect(): Promise<void> {
    if (this.adb) {
      try {
        await this.adb.close();
      } catch {}
      this.adb = null;
    }
    if (this.activeCloser) {
      try {
        this.activeCloser();
      } catch {}
      this.activeCloser = null;
    }
    this.setState({ ...INITIAL_STATE });
  }

  public async runShellCommand(command: string): Promise<string> {
    if (!this.adb) {
      throw new Error('No active ADB device session. Connect USB or Wireless ADB first.');
    }
    const clean = command.trim();
    if (!clean) return '';
    if (this.adb.subprocess.shellProtocol?.isSupported) {
      const result = await this.adb.subprocess.shellProtocol.spawnWaitText(clean);
      return result.stdout || result.stderr || '';
    }
    return this.adb.subprocess.noneProtocol.spawnWaitText(clean);
  }

  public async openInteractiveShell(): Promise<{
    output: ReadableStream<Uint8Array>;
    writeText: (text: string) => Promise<void>;
    close: () => Promise<void>;
  }> {
    if (!this.adb) {
      throw new Error('No active ADB device session. Connect USB or Wireless ADB first.');
    }

    if (this.adb.subprocess.shellProtocol?.isSupported) {
      const pty = await this.adb.subprocess.shellProtocol.pty();
      const writer = pty.input.getWriter();
      const encoder = new TextEncoder();
      return {
        output: pty.output as ReadableStream<Uint8Array>,
        writeText: async (text: string) => {
          await writer.write(encoder.encode(text));
        },
        close: async () => {
          try {
            await pty.kill();
          } catch {}
        },
      };
    }

    const pty = await this.adb.subprocess.noneProtocol.pty();
    const writer = pty.input.getWriter();
    const encoder = new TextEncoder();
    return {
      output: pty.output as ReadableStream<Uint8Array>,
      writeText: async (text: string) => {
        await writer.write(encoder.encode(text));
      },
      close: async () => {
        try {
          await pty.kill();
        } catch {}
      },
    };
  }

  public async getProp(key: string): Promise<string> {
    if (!this.adb) {
      throw new Error('No active ADB device session.');
    }
    return (await this.adb.getProp(key)).trim();
  }

  public async enableTcpip(port = 5555): Promise<string> {
    if (!this.adb) {
      throw new Error('No active ADB device session.');
    }
    return this.adb.tcpip.setPort(port);
  }

  public async listRemoteDir(remotePath = '/sdcard'): Promise<AdbRemoteEntry[]> {
    if (!this.adb) {
      throw new Error('No active ADB device session.');
    }
    const sync = await this.adb.sync();
    try {
      const entries = await sync.readdir(remotePath);
      return entries
        .filter((e) => e.name !== '.' && e.name !== '..')
        .map((e) => ({
          name: e.name,
          size: Number(e.size || 0),
          isDir: (e.mode & 0o040000) === 0o040000,
          mode: e.mode,
          mtime: Number(e.mtime || 0),
        }))
        .sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));
    } finally {
      await sync.dispose();
    }
  }

  public async pullFileToVfs(
    remotePath: string,
    vfsTargetPath?: string
  ): Promise<{ vfsPath: string; byteLength: number }> {
    if (!this.adb) {
      throw new Error('No active ADB device session.');
    }
    const sync = await this.adb.sync();
    try {
      const reader = sync.read(remotePath).getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.byteLength;
        }
      }
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }

      const fileName = remotePath.split('/').filter(Boolean).pop() || 'pulled_file';
      const targetPath = vfsTargetPath || `/mnt/adb/${fileName}`;
      vfs.mkdir('/', '/mnt');
      vfs.mkdir('/', '/mnt/adb');

      let textValue: string;
      try {
        textValue = new TextDecoder('utf-8', { fatal: true }).decode(merged);
      } catch {
        let bin = '';
        for (let i = 0; i < merged.length; i++) bin += String.fromCharCode(merged[i]);
        textValue = JSON.stringify({
          __vfsBinary: true,
          source: remotePath,
          sizeBytes: merged.byteLength,
          base64: btoa(bin),
        });
      }

      const abs = vfs.writeFile('/', targetPath, textValue, false);
      vfs.recordOperation(
        'write',
        abs,
        vfs.getCurrentWorkingDirectory(),
        `ADB Pull ${remotePath} (${merged.byteLength}B)`,
        textValue.split('\n').slice(0, 6),
        'ok'
      );
      return { vfsPath: abs, byteLength: merged.byteLength };
    } finally {
      await sync.dispose();
    }
  }

  public async pushVfsFileToDevice(
    vfsPath: string,
    remotePath: string
  ): Promise<{ remotePath: string; byteLength: number }> {
    if (!this.adb) {
      throw new Error('No active ADB device session.');
    }
    const content = vfs.readFile(vfs.getCurrentWorkingDirectory(), vfsPath);
    let payloadBytes: Uint8Array;
    if (content.startsWith('{"__vfsBinary":true')) {
      const parsed = JSON.parse(content);
      const bin = atob(parsed.base64 || '');
      payloadBytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) payloadBytes[i] = bin.charCodeAt(i);
    } else {
      payloadBytes = new TextEncoder().encode(content);
    }

    const sync = await this.adb.sync();
    try {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(payloadBytes);
          controller.close();
        },
      });
      await sync.write({
        filename: remotePath,
        file: stream,
      });
      return { remotePath, byteLength: payloadBytes.byteLength };
    } finally {
      await sync.dispose();
    }
  }
}

export const adbService = new GaiaAdbService();
