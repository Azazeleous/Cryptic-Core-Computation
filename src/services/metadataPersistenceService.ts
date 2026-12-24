import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth, waitForAuthReady } from './firebase';
import { EnvironmentState } from '../types';

export interface MetadataSyncEvent {
  type: 'ENV_SAVED' | 'VFS_SAVED' | 'LIFECYCLE_SAVED' | 'HYDRATED';
  timestamp: number;
  source: 'FIRESTORE' | 'LOCAL';
  details?: string;
}

export interface MemoryEngram {
  id: string;
  topic: string;
  content: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface PersistentMemorySnapshot {
  version: number;
  savedAt: number;
  envState?: Partial<EnvironmentState>;
  evolutionState?: {
    autoRegulate: boolean;
    dampingLambda: number;
    particleBudgetRatio: number;
    bloomCeiling: number;
    targetPixelRatio: number;
    smoothTimeScale: number;
    coEvolutionCycle: number;
  };
  neuralDomain?: string;
  engrams?: MemoryEngram[];
  githubSyncedCount?: number;
}

const LOCAL_STORAGE_KEY_ENV = 'hyperterminal_env_state_v1';
const LOCAL_STORAGE_KEY_VFS_META = 'hyperterminal_vfs_meta_v1';
const LOCAL_STORAGE_KEY_LIFECYCLE = 'hyperterminal_lifecycle_meta_v1';
const LOCAL_STORAGE_KEY_MEMORY_SNAPSHOT = 'hyperterminal_memory_snapshot_v1';
const LOCAL_STORAGE_KEY_ENGRAMS = 'hyperterminal_memory_engrams_v1';

class MetadataPersistenceService {
  private debouncedTimer: any = null;
  private pendingEnvPayload: Partial<EnvironmentState> | null = null;
  private listeners: Set<(event: MetadataSyncEvent) => void> = new Set();
  private autoSaveProvider: (() => PersistentMemorySnapshot) | null = null;
  private autoSaveInterval: any = null;
  private unloadHandlersAttached = false;

  constructor() {
    this.initAuthListener();
  }

  private initAuthListener() {
    if (typeof window === 'undefined') return;
    window.addEventListener('gaia:auth-state-changed', (e: any) => {
      // Re-hydrate or push pending metadata when auth state transitions
      if (e?.detail?.isAuthenticated) {
        this.flushPendingSync();
      }
    });
  }

  public subscribe(cb: (event: MetadataSyncEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(event: MetadataSyncEvent) {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error('[MetadataPersistenceService] Subscriber error:', err);
      }
    }
  }

  /**
   * Self-Saving Memory Snapshot Sync (localStorage + Cloud Firestore when signed in)
   */
  public loadMemorySnapshotSync(): PersistentMemorySnapshot | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY_MEMORY_SNAPSHOT);
      if (!raw) return null;
      return JSON.parse(raw) as PersistentMemorySnapshot;
    } catch {
      return null;
    }
  }

  public async saveMemorySnapshot(snapshot: PersistentMemorySnapshot): Promise<PersistentMemorySnapshot> {
    const engrams = this.listMemoryEngrams();
    const fullSnapshot: PersistentMemorySnapshot = {
      ...snapshot,
      version: 1,
      savedAt: Date.now(),
      engrams: snapshot.engrams && snapshot.engrams.length > 0 ? snapshot.engrams : engrams,
    };

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY_MEMORY_SNAPSHOT, JSON.stringify(fullSnapshot));
      } catch (e) {
        console.warn('[MetadataPersistenceService] Snapshot write warning:', e);
      }
    }

    const user = auth.currentUser;
    if (user?.uid) {
      try {
        const docRef = doc(db, 'userStates', user.uid, 'metadata', 'memory_snapshot');
        await setDoc(
          docRef,
          { snapshot: fullSnapshot, updatedAt: serverTimestamp() },
          { merge: true }
        );
      } catch {
        // Offline-safe
      }
    }

    return fullSnapshot;
  }

  public async loadMemorySnapshot(): Promise<PersistentMemorySnapshot | null> {
    const user = auth.currentUser ?? (await waitForAuthReady(800));
    if (user?.uid) {
      try {
        const docRef = doc(db, 'userStates', user.uid, 'metadata', 'memory_snapshot');
        const snap = await getDoc(docRef);
        if (snap.exists() && snap.data()?.snapshot) {
          return snap.data()?.snapshot as PersistentMemorySnapshot;
        }
      } catch {
        // Fallback to local
      }
    }
    return this.loadMemorySnapshotSync();
  }

  public listMemoryEngrams(): MemoryEngram[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY_ENGRAMS);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public async saveMemoryEngram(
    topic: string,
    content: string,
    tags: string[] = []
  ): Promise<MemoryEngram> {
    const cleanTopic = (topic || 'general').trim().slice(0, 80);
    const cleanContent = (content || '').trim().slice(0, 4000);
    const list = this.listMemoryEngrams();
    const existingIdx = list.findIndex((item) => item.topic.toLowerCase() === cleanTopic.toLowerCase());
    const now = Date.now();
    const record: MemoryEngram = {
      id: existingIdx >= 0 ? list[existingIdx].id : `mem-${now.toString(36)}`,
      topic: cleanTopic,
      content: cleanContent,
      tags: Array.from(new Set(tags.map((t) => String(t).trim()).filter(Boolean))).slice(0, 8),
      createdAt: existingIdx >= 0 ? list[existingIdx].createdAt : now,
      updatedAt: now,
    };

    const next =
      existingIdx >= 0
        ? list.map((item, idx) => (idx === existingIdx ? record : item))
        : [record, ...list].slice(0, 80);

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY_ENGRAMS, JSON.stringify(next));
      } catch {}
    }

    const currentSnap = this.loadMemorySnapshotSync() || { version: 1, savedAt: now };
    await this.saveMemorySnapshot({ ...currentSnap, engrams: next });
    return record;
  }

  public enableAutoSave(provider: () => PersistentMemorySnapshot, intervalMs = 15000): () => void {
    this.autoSaveProvider = provider;
    if (this.autoSaveInterval) clearInterval(this.autoSaveInterval);

    this.autoSaveInterval = setInterval(() => {
      if (this.autoSaveProvider) {
        this.saveMemorySnapshot(this.autoSaveProvider()).catch(() => {});
      }
    }, Math.max(4000, intervalMs));

    if (typeof window !== 'undefined' && !this.unloadHandlersAttached) {
      this.unloadHandlersAttached = true;
      const flushNow = () => {
        if (this.autoSaveProvider) {
          this.saveMemorySnapshot(this.autoSaveProvider()).catch(() => {});
        }
        this.flushPendingSync().catch(() => {});
      };
      window.addEventListener('pagehide', flushNow);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flushNow();
        }
      });
    }

    return () => {
      if (this.autoSaveInterval) {
        clearInterval(this.autoSaveInterval);
        this.autoSaveInterval = null;
      }
    };
  }

  /**
   * Persists EnvironmentState metadata with local cache + debounced Firestore persistence (when authenticated)
   */
  public async saveEnvironmentMetadata(envState: EnvironmentState): Promise<void> {
    // 1. Immediately cache in localStorage for instant reload & offline resilience
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY_ENV, JSON.stringify(envState));
      } catch (e) {
        console.warn('[MetadataPersistenceService] localStorage write warning:', e);
      }
    }

    this.pendingEnvPayload = envState;

    // 2. Debounce cloud Firestore sync by 800ms to eliminate write thrashing
    if (this.debouncedTimer) clearTimeout(this.debouncedTimer);
    this.debouncedTimer = setTimeout(() => {
      this.flushPendingSync();
    }, 800);
  }

  /**
   * Flushes pending environment state to Firestore only when authenticated.
   */
  public async flushPendingSync(): Promise<void> {
    if (!this.pendingEnvPayload) return;
    const payload = { ...this.pendingEnvPayload };

    const user = auth.currentUser;
    const userId = user?.uid;

    // Avoid unauthenticated Firestore writes (disallowed by security rules & causes offline timeouts)
    if (!userId) {
      this.emit({
        type: 'ENV_SAVED',
        timestamp: Date.now(),
        source: 'LOCAL',
        details: 'Saved to local storage (sign in to synchronize cloud metadata)',
      });
      return;
    }

    this.pendingEnvPayload = null;

    try {
      const userDocRef = doc(db, 'userStates', userId, 'metadata', 'system_state');
      await setDoc(
        userDocRef,
        {
          env: payload,
          updatedAt: serverTimestamp(),
          userEmail: user?.email || 'machackabook@gmail.com',
        },
        { merge: true }
      );

      this.emit({
        type: 'ENV_SAVED',
        timestamp: Date.now(),
        source: 'FIRESTORE',
        details: 'Environment metadata synchronized to Firestore database',
      });
    } catch (err: any) {
      // Offline fallback: state remains safely persisted in localStorage
      this.emit({
        type: 'ENV_SAVED',
        timestamp: Date.now(),
        source: 'LOCAL',
        details: `Saved to local storage (Cloud pending: ${err?.message || 'offline'})`,
      });
    }
  }

  /**
   * Loads persisted environment metadata, checking Firestore when authenticated and falling back to localStorage
   */
  public async loadEnvironmentMetadata(): Promise<Partial<EnvironmentState> | null> {
    const user = auth.currentUser ?? (await waitForAuthReady(1200));
    const userId = user?.uid;

    // 1. Try Firestore only when authenticated to avoid unauthenticated backend timeout noise
    if (userId) {
      try {
        const userDocRef = doc(db, 'userStates', userId, 'metadata', 'system_state');
        const snap = await getDoc(userDocRef);
        if (snap.exists() && snap.data()?.env) {
          this.emit({
            type: 'HYDRATED',
            timestamp: Date.now(),
            source: 'FIRESTORE',
            details: 'Hydrated user metadata from Firestore',
          });
          return snap.data()?.env;
        }
      } catch {
        // Fallback to local storage
      }
    }

    // 2. Fallback to localStorage
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY_ENV);
        if (raw) {
          this.emit({
            type: 'HYDRATED',
            timestamp: Date.now(),
            source: 'LOCAL',
            details: 'Hydrated metadata from local storage cache',
          });
          return JSON.parse(raw);
        }
      } catch (e) {
        console.warn('[MetadataPersistenceService] localStorage read error:', e);
      }
    }

    return null;
  }

  /**
   * Persists VFS file metadata updates
   */
  public async saveVfsFileMetadata(
    filePath: string,
    metadata: Record<string, any>
  ): Promise<void> {
    const user = auth.currentUser;
    const userId = user?.uid;

    // Cache locally
    if (typeof window !== 'undefined') {
      try {
        const existing = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY_VFS_META) || '{}');
        existing[filePath] = { ...metadata, updatedAt: Date.now() };
        localStorage.setItem(LOCAL_STORAGE_KEY_VFS_META, JSON.stringify(existing));
      } catch {}
    }

    if (!userId) {
      this.emit({
        type: 'VFS_SAVED',
        timestamp: Date.now(),
        source: 'LOCAL',
        details: `VFS metadata for ${filePath} stored in local cache`,
      });
      return;
    }

    // Persist to Firestore for authenticated user
    try {
      const sanitizedDocId = filePath.replace(/[^a-zA-Z0-9_-]/g, '_');
      const vfsDocRef = doc(db, 'userStates', userId, 'metadata', `vfs_${sanitizedDocId}`);
      await setDoc(vfsDocRef, { filePath, metadata, updatedAt: serverTimestamp() }, { merge: true });

      this.emit({
        type: 'VFS_SAVED',
        timestamp: Date.now(),
        source: 'FIRESTORE',
        details: `VFS metadata for ${filePath} persisted to Firestore`,
      });
    } catch {
      this.emit({
        type: 'VFS_SAVED',
        timestamp: Date.now(),
        source: 'LOCAL',
        details: `VFS metadata for ${filePath} stored in local cache`,
      });
    }
  }

  /**
   * Persists Living Computation Lifecycle telemetry
   */
  public async saveLifecycleMetadata(data: Record<string, any>): Promise<void> {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY_LIFECYCLE, JSON.stringify(data));
      } catch {}
    }

    const user = auth.currentUser;
    const userId = user?.uid;
    if (!userId) return;

    try {
      const docRef = doc(db, 'userStates', userId, 'metadata', 'living_computation');
      await setDoc(docRef, { lifecycle: data, updatedAt: serverTimestamp() }, { merge: true });
      this.emit({
        type: 'LIFECYCLE_SAVED',
        timestamp: Date.now(),
        source: 'FIRESTORE',
        details: 'Lifecycle telemetry persisted to Firestore',
      });
    } catch {}
  }
}

export const metadataPersistenceService = new MetadataPersistenceService();
