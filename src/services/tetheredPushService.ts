/**
 * Tethered Bidirectional Push Update Service
 * Manages live tethered connections (WebUSB, Wireless ADB, WebSocket bridge)
 * to push application updates, VFS file changes, and compiled bundles bidirectionally.
 */

import { adbService } from './adbService';
import { vfs } from './vfsService';
import { bigSurIntegrationService } from './bigSurIntegrationService';

export interface TetherPushState {
  status: 'idle' | 'pushing' | 'pulling' | 'success' | 'error';
  targetDevice: string;
  lastOperation: string;
  filesSynced: number;
  bytesTransferred: number;
  error: string | null;
  timestamp: string | null;
}

const listeners = new Set<(state: TetherPushState) => void>();

let currentState: TetherPushState = {
  status: 'idle',
  targetDevice: 'None (Connect WebUSB / ADB)',
  lastOperation: 'Ready for bidirectional sync',
  filesSynced: 0,
  bytesTransferred: 0,
  error: null,
  timestamp: null,
};

function setState(patch: Partial<TetherPushState>) {
  currentState = { ...currentState, ...patch };
  listeners.forEach((cb) => cb({ ...currentState }));
}

export class TetheredPushService {
  public getState(): TetherPushState {
    return { ...currentState };
  }

  public subscribe(cb: (state: TetherPushState) => void): () => void {
    listeners.add(cb);
    cb(this.getState());
    return () => listeners.delete(cb);
  }

  /**
   * Pushes the entire application VFS bundle or Big Sur package to a connected tethered device
   * via ADB push or WebSocket bridge.
   */
  public async pushUpdateToDevice(targetRemotePath = '/sdcard/Download/GaiaOS_Update'): Promise<TetherPushState> {
    const adbState = adbService.getState();
    if (!adbService.isConnected()) {
      const err = 'No active ADB or tethered connection. Connect WebUSB or Wireless ADB first.';
      setState({ status: 'error', error: err, lastOperation: 'Push update failed' });
      throw new Error(err);
    }

    setState({
      status: 'pushing',
      targetDevice: adbState.productName || adbState.serial || 'Connected Device',
      lastOperation: `Pushing app bundle to ${targetRemotePath}...`,
      error: null,
      timestamp: new Date().toISOString(),
    });

    try {
      // Generate Big Sur zip/bundle for transfer
      const { fileName, bytes } = bigSurIntegrationService.generateBigSurAppZip();
      const remoteFile = `${targetRemotePath}/${fileName}`;

      // Write bundle to VFS temporarily
      const tmpVfsPath = `/mnt/tether_out/${fileName}`;
      vfs.mkdir('/', '/mnt');
      vfs.mkdir('/', '/mnt/tether_out');

      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const base64Payload = JSON.stringify({
        __vfsBinary: true,
        source: 'bigsur_push_bundle',
        sizeBytes: bytes.byteLength,
        base64: btoa(bin),
      });

      vfs.writeFile('/', tmpVfsPath, base64Payload, false);

      // Push via adbService
      await adbService.pushVfsFileToDevice(tmpVfsPath, remoteFile);

      // Also push a quick launcher verification script
      const scriptPath = `/mnt/tether_out/run_update.sh`;
      vfs.writeFile('/', scriptPath, `#!/usr/bin/env bash\necho "Gaia OS Big Sur update received at ${new Date().toISOString()}"\n`, false);
      await adbService.pushVfsFileToDevice(scriptPath, `${targetRemotePath}/run_update.sh`);

      // Run remote setup
      await adbService.runShellCommand(`chmod +x ${targetRemotePath}/run_update.sh && ${targetRemotePath}/run_update.sh`);

      const finalState: TetherPushState = {
        status: 'success',
        targetDevice: adbState.productName || adbState.serial || 'Connected Device',
        lastOperation: `Successfully pushed ${fileName} (${(bytes.byteLength / 1024).toFixed(1)} KB) to ${targetRemotePath}`,
        filesSynced: 2,
        bytesTransferred: bytes.byteLength,
        error: null,
        timestamp: new Date().toISOString(),
      };

      setState(finalState);
      vfs.appendLog('/var/log/tether-sync.log', `[PUSH SUCCESS] Pushed ${fileName} to ${remoteFile} (${bytes.byteLength} bytes)`);
      return finalState;
    } catch (err: any) {
      const msg = err?.message || 'Tether push update failed';
      setState({
        status: 'error',
        error: msg,
        lastOperation: 'Push update failed with error',
        timestamp: new Date().toISOString(),
      });
      vfs.appendLog('/var/log/tether-sync.log', `[PUSH ERROR] ${msg}`);
      throw new Error(msg);
    }
  }

  /**
   * Pulls system logs or remote device state back into the VFS.
   */
  public async pullUpdateFromDevice(remotePath = '/sdcard/Download/system_telemetry.log'): Promise<string> {
    if (!adbService.isConnected()) {
      throw new Error('No active tethered device connected.');
    }

    setState({
      status: 'pulling',
      lastOperation: `Pulling ${remotePath} from device...`,
      error: null,
      timestamp: new Date().toISOString(),
    });

    try {
      const result = await adbService.pullFileToVfs(remotePath, '/mnt/tether_in/pulled_telemetry.log');
      setState({
        status: 'success',
        lastOperation: `Successfully pulled ${result.byteLength} bytes from ${remotePath}`,
        bytesTransferred: result.byteLength,
        timestamp: new Date().toISOString(),
      });
      vfs.appendLog('/var/log/tether-sync.log', `[PULL SUCCESS] Pulled ${remotePath} (${result.byteLength} bytes)`);
      return result.vfsPath;
    } catch (err: any) {
      const msg = err?.message || 'Tether pull failed';
      setState({
        status: 'error',
        error: msg,
        lastOperation: 'Pull failed',
        timestamp: new Date().toISOString(),
      });
      throw new Error(msg);
    }
  }
}

export const tetheredPushService = new TetheredPushService();
