import { INITIAL_WORKSPACE_SNAPSHOT } from '../data/seedState';
import type { WorkspaceSnapshot } from '../types/enclave';

const STORAGE_KEY = 'aetherbridge_enclave_workspace_v1';

export function loadWorkspaceSnapshot(): WorkspaceSnapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_WORKSPACE_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>;
    if (!Array.isArray(parsed.devices) || !Array.isArray(parsed.desktops) || !parsed.enclave || !parsed.policy) {
      return INITIAL_WORKSPACE_SNAPSHOT;
    }
    return {
      devices: parsed.devices,
      desktops: parsed.desktops,
      enclave: parsed.enclave,
      policy: parsed.policy,
      logs: Array.isArray(parsed.logs) ? parsed.logs : INITIAL_WORKSPACE_SNAPSHOT.logs,
      pendingPrompts: Array.isArray(parsed.pendingPrompts)
        ? parsed.pendingPrompts
        : INITIAL_WORKSPACE_SNAPSHOT.pendingPrompts,
    };
  } catch {
    return INITIAL_WORKSPACE_SNAPSHOT;
  }
}

export function saveWorkspaceSnapshot(snapshot: WorkspaceSnapshot): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetWorkspaceSnapshot(): WorkspaceSnapshot {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return INITIAL_WORKSPACE_SNAPSHOT;
}
