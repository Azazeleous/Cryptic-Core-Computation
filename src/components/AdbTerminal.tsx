import React, { useState, useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import {
  Usb,
  Wifi,
  Terminal as TerminalIcon,
  FolderSync,
  Cpu,
  Unplug,
  RefreshCw,
  ArrowDownToLine,
  ArrowUpFromLine,
  AlertCircle,
} from 'lucide-react';
import {
  adbService,
  AdbConnectionState,
  AdbRemoteEntry,
  AdbUsbHardwareDetails,
} from '../services/adbService';

interface AdbTerminalProps {
  onClose?: () => void;
}

export const AdbTerminal: React.FC<AdbTerminalProps> = ({ onClose }) => {
  const [adbState, setAdbState] = useState<AdbConnectionState>(adbService.getState());
  const [activeSubTab, setActiveSubTab] = useState<'shell' | 'usb' | 'sync' | 'props'>('shell');
  const [wirelessTarget, setWirelessTarget] = useState('192.168.1.50:5555');
  const [authorizedUsbList, setAuthorizedUsbList] = useState<AdbUsbHardwareDetails[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Sync tab state
  const [remoteDir, setRemoteDir] = useState('/sdcard');
  const [remoteEntries, setRemoteEntries] = useState<AdbRemoteEntry[]>([]);
  const [pushVfsPath, setPushVfsPath] = useState('/root/README.md');
  const [pushRemotePath, setPushRemotePath] = useState('/sdcard/Download/README.md');

  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);
  const shellSessionRef = useRef<{
    writeText: (t: string) => Promise<void>;
    close: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    const unsub = adbService.subscribe((next) => {
      setAdbState(next);
      if (next.error) setErrorBanner(next.error);
    });
    adbService.inspectAuthorizedUsbHardware().then(setAuthorizedUsbList).catch(() => {});
    return unsub;
  }, []);

  useEffect(() => {
    if (!terminalRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: 12,
      theme: {
        background: '#020617',
        foreground: '#facc15',
        cursor: '#00f2ff',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(terminalRef.current);
    fitAddon.fit();
    xtermRef.current = term;

    term.writeln('\x1b[1;36m[ADB ENGINE] WebUSB Internals + Wireless TCP Bridge Ready.\x1b[0m');
    term.writeln('\x1b[0;94mConnect a USB device or enter <ip:port> from Android Wireless Debugging.\x1b[0m');

    const dataDisposable = term.onData((data) => {
      if (shellSessionRef.current) {
        shellSessionRef.current.writeText(data).catch(() => {});
      }
    });

    const onResize = () => {
      try {
        fitAddon.fit();
      } catch {}
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      dataDisposable.dispose();
      shellSessionRef.current?.close().catch(() => {});
      shellSessionRef.current = null;
      term.dispose();
    };
  }, []);

  const attachInteractiveShell = async () => {
    if (!xtermRef.current) return;
    if (shellSessionRef.current) {
      await shellSessionRef.current.close().catch(() => {});
      shellSessionRef.current = null;
    }

    const term = xtermRef.current;
    term.writeln('\x1b[1;32m[ADB] Authenticated transport ready. Opening interactive shell...\x1b[0m');

    const session = await adbService.openInteractiveShell();
    shellSessionRef.current = {
      writeText: session.writeText,
      close: session.close,
    };

    const reader = session.output.getReader();
    const pump = async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            xtermRef.current?.write(new Uint8Array(value));
          }
        }
      } catch (err: any) {
        xtermRef.current?.writeln(`\r\n\x1b[1;31m[SHELL CLOSED] ${err?.message || 'EOF'}\x1b[0m`);
      }
    };
    pump();
  };

  const handleConnectUsb = async () => {
    setErrorBanner(null);
    setStatusMessage('Requesting WebUSB ADB interface permission & RSA key authentication...');
    try {
      const next = await adbService.connectUsb();
      setStatusMessage(`USB ADB Connected: ${next.productName} (${next.serial})`);
      await attachInteractiveShell();
      adbService.inspectAuthorizedUsbHardware().then(setAuthorizedUsbList).catch(() => {});
    } catch (err: any) {
      setErrorBanner(err?.message || 'WebUSB connection failed');
      setStatusMessage(null);
      xtermRef.current?.writeln(`\x1b[1;31m[USB ERROR] ${err?.message || err}\x1b[0m`);
    }
  };

  const handleConnectWireless = async () => {
    setErrorBanner(null);
    setStatusMessage(`Connecting ADB Wireless Debugging TCP bridge to ${wirelessTarget}...`);
    try {
      const next = await adbService.connectWireless(wirelessTarget);
      setStatusMessage(`Wireless ADB Connected: ${next.productName} (${next.endpoint})`);
      await attachInteractiveShell();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Wireless ADB connection failed');
      setStatusMessage(null);
      xtermRef.current?.writeln(`\x1b[1;31m[WIFI ADB ERROR] ${err?.message || err}\x1b[0m`);
    }
  };

  const handleEnableTcpip = async () => {
    setErrorBanner(null);
    try {
      const res = await adbService.enableTcpip(5555);
      setStatusMessage(`ADB TCP/IP port 5555 activated: ${res || 'OK'}`);
      xtermRef.current?.writeln(`\r\n\x1b[1;36m[TCPIP :5555] ${res || 'Daemon restarted in TCP/IP mode'}\x1b[0m`);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Failed to switch ADB daemon to TCP/IP :5555');
    }
  };

  const handleRefreshSyncDir = async (dir = remoteDir) => {
    setErrorBanner(null);
    try {
      const entries = await adbService.listRemoteDir(dir);
      setRemoteEntries(entries);
      setRemoteDir(dir);
      setStatusMessage(`Listed ${entries.length} entries in ${dir}`);
    } catch (err: any) {
      setErrorBanner(err?.message || `Failed to list ${dir}`);
    }
  };

  const handlePullEntry = async (entryName: string) => {
    setErrorBanner(null);
    const fullRemote = `${remoteDir.replace(/\/$/, '')}/${entryName}`;
    try {
      const pulled = await adbService.pullFileToVfs(fullRemote);
      setStatusMessage(`Pulled ${fullRemote} -> VFS ${pulled.vfsPath} (${pulled.byteLength} bytes)`);
    } catch (err: any) {
      setErrorBanner(err?.message || `Pull failed for ${fullRemote}`);
    }
  };

  const handlePushVfs = async () => {
    setErrorBanner(null);
    try {
      const pushed = await adbService.pushVfsFileToDevice(pushVfsPath, pushRemotePath);
      setStatusMessage(`Pushed VFS ${pushVfsPath} -> ${pushed.remotePath} (${pushed.byteLength} bytes)`);
      handleRefreshSyncDir(remoteDir).catch(() => {});
    } catch (err: any) {
      setErrorBanner(err?.message || 'Push failed');
    }
  };

  const handleDisconnect = async () => {
    await shellSessionRef.current?.close().catch(() => {});
    shellSessionRef.current = null;
    await adbService.disconnect();
    setStatusMessage('Disconnected active ADB transport');
    xtermRef.current?.writeln('\r\n\x1b[1;33m[ADB] Disconnected.\x1b[0m');
  };

  const connected = adbState.status === 'connected';

  return (
    <div className="flex flex-col h-full bg-slate-950 rounded-xl overflow-hidden border border-yellow-500/25 shadow-2xl font-mono text-xs">
      {/* Top Bar */}
      <div className="px-4 py-2.5 bg-slate-900/95 flex flex-wrap gap-2 justify-between items-center border-b border-yellow-500/15">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              connected
                ? 'bg-emerald-400 animate-pulse'
                : adbState.status === 'connecting' || adbState.status === 'authenticating'
                ? 'bg-amber-400 animate-ping'
                : 'bg-slate-600'
            }`}
          />
          <span className="text-[11px] font-bold text-yellow-400 uppercase tracking-wider">
            ADB {adbState.status.toUpperCase()}
            {connected && adbState.productName ? ` · ${adbState.productName}` : ''}
          </span>
          {adbState.mode !== 'none' && (
            <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 text-[10px] font-bold uppercase">
              {adbState.mode}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleConnectUsb}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25 text-[10px] font-bold uppercase cursor-pointer"
          >
            <Usb className="w-3.5 h-3.5" />
            <span>USB WebUSB</span>
          </button>

          <div className="flex items-center gap-1 bg-black/50 border border-slate-700 rounded-lg px-2 py-0.5">
            <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <input
              type="text"
              value={wirelessTarget}
              onChange={(e) => setWirelessTarget(e.target.value)}
              placeholder="192.168.1.50:5555"
              aria-label="ADB Wireless host and port"
              className="w-36 bg-transparent text-[11px] text-white outline-none"
            />
            <button
              type="button"
              onClick={handleConnectWireless}
              className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 text-[10px] font-bold uppercase cursor-pointer"
            >
              Wi-Fi ADB
            </button>
          </div>

          {connected && adbState.mode === 'webusb' && (
            <button
              type="button"
              onClick={handleEnableTcpip}
              className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-500/40 text-purple-300 hover:bg-purple-500/25 text-[10px] font-bold uppercase cursor-pointer"
              title="Enable adbd TCP/IP listener on port 5555"
            >
              TCP/IP :5555
            </button>
          )}

          {connected && (
            <button
              type="button"
              onClick={handleDisconnect}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 hover:bg-rose-500/25 text-[10px] font-bold uppercase cursor-pointer"
            >
              <Unplug className="w-3 h-3" />
              <span>Disconnect</span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-slate-500 hover:text-red-400 transition text-[10px] uppercase font-bold cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="px-4 py-1.5 bg-black/40 border-b border-slate-800 flex items-center gap-2 text-[10px]">
        {[
          { id: 'shell', label: 'Interactive Shell', icon: TerminalIcon },
          { id: 'usb', label: 'WebUSB Internals', icon: Usb },
          { id: 'sync', label: 'Sync Files <-> VFS', icon: FolderSync },
          { id: 'props', label: 'Device Props', icon: Cpu },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setActiveSubTab(t.id as any);
              if (t.id === 'sync' && connected && remoteEntries.length === 0) {
                handleRefreshSyncDir(remoteDir).catch(() => {});
              }
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-bold uppercase cursor-pointer transition ${
              activeSubTab === t.id
                ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <t.icon className="w-3.5 h-3.5" />
            <span>{t.label}</span>
          </button>
        ))}

        {statusMessage && (
          <span className="ml-auto text-emerald-400 truncate max-w-xs">{statusMessage}</span>
        )}
      </div>

      {/* Non-blocking Error Banner */}
      {errorBanner && (
        <div className="px-4 py-2 bg-rose-950/70 border-b border-rose-500/40 text-rose-300 flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Interactive Shell (always mounted so xterm state persists) */}
      <div className={activeSubTab === 'shell' ? 'flex-1 p-2 overflow-hidden' : 'hidden'}>
        <div ref={terminalRef} className="w-full h-full" />
      </div>

      {/* WebUSB Internals Descriptor Inspector */}
      {activeSubTab === 'usb' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-cyan-300 uppercase">
              WebUSB Hardware Descriptors &amp; ADB Endpoints (0xFF / 0x42 / 0x01)
            </h4>
            <button
              type="button"
              onClick={() => adbService.inspectAuthorizedUsbHardware().then(setAuthorizedUsbList)}
              className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-cyan-300 text-[10px] cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Rescan Permitted USB</span>
            </button>
          </div>

          {!adbService.isWebUsbSupported() && (
            <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-300">
              Browser WebUSB (`navigator.usb`) is unavailable in this environment. Use Wireless Debugging over TCP instead.
            </div>
          )}

          {(adbState.usbHardware ? [adbState.usbHardware] : authorizedUsbList).length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-slate-800 text-center text-slate-500">
              No WebUSB devices paired yet. Click <strong className="text-cyan-300">USB WebUSB</strong> above to inspect device descriptors and claim ADB endpoints.
            </div>
          ) : (
            (adbState.usbHardware ? [adbState.usbHardware] : authorizedUsbList).map((hw, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-slate-900/70 border border-cyan-500/30 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-sm font-bold text-white">{hw.productName}</div>
                    <div className="text-[11px] text-slate-400">
                      {hw.manufacturerName} · Serial: {hw.serialNumber}
                    </div>
                  </div>
                  <div className="text-right tabular-nums text-[10px] text-cyan-300">
                    <div>VID {hw.vendorId} · PID {hw.productId}</div>
                    <div>USB v{hw.usbVersion} · Config #{hw.configurationValue ?? 1}</div>
                  </div>
                </div>
                <div className="space-y-2">
                  {hw.interfaces.map((iface) => (
                    <div key={iface.interfaceNumber} className="p-2.5 rounded-lg bg-black/50 border border-slate-800 text-[10px]">
                      <div className="flex justify-between text-slate-300 font-bold">
                        <span>
                          Interface #{iface.interfaceNumber} (Class {iface.interfaceClass} / Sub {iface.interfaceSubclass} / Proto {iface.interfaceProtocol})
                        </span>
                        <span className={iface.claimed ? 'text-emerald-400' : 'text-slate-500'}>
                          {iface.claimed ? '● CLAIMED' : 'UNCLAIMED'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-1.5 text-slate-400">
                        {iface.endpoints.map((ep, ei) => (
                          <span key={ei} className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 tabular-nums">
                            EP {ep.endpointNumber} {ep.direction.toUpperCase()} · {ep.type} ({ep.packetSize}B)
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ADB Sync File Manager <-> VFS */}
      {activeSubTab === 'sync' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={remoteDir}
              onChange={(e) => setRemoteDir(e.target.value)}
              className="flex-1 bg-black/60 border border-slate-700 rounded-lg px-3 py-1.5 text-white"
            />
            <button
              type="button"
              disabled={!connected}
              onClick={() => handleRefreshSyncDir(remoteDir)}
              className="px-3 py-1.5 rounded-lg bg-cyan-600 disabled:opacity-40 text-white font-bold cursor-pointer"
            >
              List Directory
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 p-3 rounded-lg bg-slate-900/60 border border-slate-800">
            <input
              type="text"
              value={pushVfsPath}
              onChange={(e) => setPushVfsPath(e.target.value)}
              placeholder="VFS source (/root/README.md)"
              className="bg-black/60 border border-slate-700 rounded px-2.5 py-1 text-white"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={pushRemotePath}
                onChange={(e) => setPushRemotePath(e.target.value)}
                placeholder="Device destination (/sdcard/...)"
                className="flex-1 bg-black/60 border border-slate-700 rounded px-2.5 py-1 text-white"
              />
              <button
                type="button"
                disabled={!connected}
                onClick={handlePushVfs}
                className="flex items-center gap-1 px-3 py-1 rounded bg-emerald-600 disabled:opacity-40 text-white font-bold cursor-pointer"
              >
                <ArrowUpFromLine className="w-3.5 h-3.5" />
                <span>Push</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {remoteEntries.map((entry) => (
              <div
                key={entry.name}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/50 border border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (entry.isDir) {
                      handleRefreshSyncDir(`${remoteDir.replace(/\/$/, '')}/${entry.name}`);
                    }
                  }}
                  className={`text-left font-semibold ${
                    entry.isDir ? 'text-cyan-300 hover:underline cursor-pointer' : 'text-slate-200'
                  }`}
                >
                  {entry.isDir ? `[DIR] ${entry.name}/` : entry.name}
                </button>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="text-slate-500">{entry.isDir ? '—' : `${entry.size} B`}</span>
                  {!entry.isDir && (
                    <button
                      type="button"
                      onClick={() => handlePullEntry(entry.name)}
                      className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 text-cyan-300 font-bold cursor-pointer"
                    >
                      <ArrowDownToLine className="w-3 h-3" />
                      <span>Pull to VFS</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Device Properties */}
      {activeSubTab === 'props' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-1">
            <div className="text-cyan-300 font-bold">TRANSPORT BANNER &amp; CAPABILITIES</div>
            <div className="text-slate-300">Serial: {adbState.serial || 'None'} · MaxPayload: {adbState.maxPayloadSize} bytes</div>
            <div className="text-slate-400">Features: {adbState.banner?.features?.join(', ') || 'None'}</div>
          </div>

          <div className="space-y-1.5">
            {Object.entries(adbState.properties).map(([k, v]) => (
              <div key={k} className="flex justify-between px-3 py-1.5 rounded bg-black/50 border border-slate-800">
                <span className="text-slate-400">{k}</span>
                <span className="text-emerald-300 font-bold">{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

