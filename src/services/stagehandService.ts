/**
 * Stagehand Client Automation & DOM/Web Orchestration Engine
 *
 * Implements Stagehand-compatible primitives inside Sovereign HyperTerminal OS:
 *   - observe(): Discover live interactive DOM elements & active subsystem controls
 *   - act(): Execute natural-language clicks, input fills, and UI triggers
 *   - extract(): Gather structured telemetry from DOM, VFS, or remote HTTPS pages
 *   - navigate(): Route system pages, VFS directories, or inspect remote HTTPS URLs
 *   - runAgent(): Multi-step Gemini-planned DOM or web workflow via /api/stagehand/execute
 */

import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { openSystemPage, SYSTEM_PAGES } from './nexusSystemRouter.mjs';
import { vfs } from './vfsService';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { EnvironmentState, StagehandDirective } from '../types';

export interface StagehandObservedElement {
  id: string;
  tag: string;
  role: string;
  label: string;
  selectorHint: string;
  disabled: boolean;
}

export interface StagehandHistoryEntry {
  id: string;
  action: StagehandDirective['action'];
  instruction: string;
  status: 'ok' | 'error';
  summary: string;
  timestamp: number;
  detail?: Record<string, any>;
}

const MODAL_EVENT_ALIASES: Record<string, string> = {
  logs: 'gaia:toggle-logs',
  log: 'gaia:toggle-logs',
  stagehand: 'gaia:open-stagehand',
  consciousness: 'gaia:open-consciousness-chat',
  chat: 'gaia:open-consciousness-chat',
  telemetry: 'gaia:open-resource-monitor',
  resources: 'gaia:open-resource-monitor',
  monitor: 'gaia:open-resource-monitor',
  emotion: 'gaia:open-emotion-map',
  voicesync: 'gaia:open-voice-sync',
  connectors: 'gaia:open-connector-settings',
  mail: 'gaia:open-mail',
  finance: 'gaia:open-finance',
  identity: 'gaia:open-identity',
  lineage: 'gaia:open-lineage-map',
  lifecycle: 'gaia:open-lifecycle',
  listening: 'gaia:open-listening',
  youtube: 'gaia:open-youtube-portal',
  resonance: 'gaia:toggle-resonance',
  cognition: 'gaia:toggle-cognition-panel',
  crossvoid: 'gaia:toggle-crossvoid',
  heartbeat: 'gaia:open-neural-heartbeat',
};

function setNativeInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor && descriptor.set) {
    descriptor.set.call(input, value);
  } else {
    input.value = value;
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

class StagehandService {
  private observedRefMap = new Map<string, WeakRef<HTMLElement>>();
  private lastObserved: StagehandObservedElement[] = [];
  private history: StagehandHistoryEntry[] = [];

  private recordHistory(
    action: StagehandDirective['action'],
    instruction: string,
    status: 'ok' | 'error',
    summary: string,
    detail?: Record<string, any>
  ): StagehandHistoryEntry {
    const entry: StagehandHistoryEntry = {
      id: `sh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      action,
      instruction,
      status,
      summary,
      timestamp: Date.now(),
      detail,
    };
    this.history = [entry, ...this.history].slice(0, 30);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:stagehand-updated', { detail: entry }));
    }
    this.syncAuditToFirestore(entry).catch(() => {});
    return entry;
  }

  private async syncAuditToFirestore(latest: StagehandHistoryEntry): Promise<void> {
    const uid = auth?.currentUser?.uid;
    if (!uid) return;
    const path = `userStates/${uid}/metadata/stagehand_latest`;
    try {
      await setDoc(
        doc(db, 'userStates', uid, 'metadata', 'stagehand_latest'),
        {
          lastAction: latest.action,
          summary: latest.summary.slice(0, 180),
          status: latest.status,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public getHistory(): StagehandHistoryEntry[] {
    return this.history.slice();
  }

  public getLastObserved(): StagehandObservedElement[] {
    return this.lastObserved.slice();
  }

  public observe(instruction?: string): StagehandObservedElement[] {
    if (typeof document === 'undefined') {
      return [];
    }

    const filterNeedle = (instruction || '').trim().toLowerCase();
    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>(
        'button, a[href], input, textarea, select, [role="button"], [role="tab"], [data-stagehand]'
      )
    );

    this.observedRefMap.clear();
    const results: StagehandObservedElement[] = [];

    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;

      const labelRaw =
        el.getAttribute('aria-label') ||
        el.getAttribute('data-stagehand') ||
        el.getAttribute('title') ||
        el.getAttribute('placeholder') ||
        el.textContent ||
        el.tagName;
      const label = labelRaw.replace(/\s+/g, ' ').trim().slice(0, 90);
      if (!label) continue;

      if (filterNeedle && !label.toLowerCase().includes(filterNeedle)) {
        continue;
      }

      const shId = `sh-${results.length}`;
      this.observedRefMap.set(shId, new WeakRef(el));

      const idAttr = el.id ? `#${el.id}` : '';
      const role = el.getAttribute('role') || el.tagName.toLowerCase();
      results.push({
        id: shId,
        tag: el.tagName.toLowerCase(),
        role,
        label,
        selectorHint: `${el.tagName.toLowerCase()}${idAttr}`,
        disabled: Boolean((el as HTMLButtonElement).disabled),
      });

      if (results.length >= 60) break;
    }

    this.lastObserved = results;
    this.recordHistory(
      'observe',
      instruction || 'Observe active interactive targets',
      'ok',
      `Observed ${results.length} visible DOM control(s)`
    );
    return results;
  }

  public async act(
    instruction: string,
    opts?: { targetId?: string; value?: string; url?: string }
  ): Promise<StagehandHistoryEntry> {
    const cleanInstruction = (instruction || '').trim();
    const lower = cleanInstruction.toLowerCase();

    // Check if an explicit remote URL was passed for backend Stagehand inspection
    if (opts?.url && /^https?:/i.test(opts.url)) {
      return this.executeRemote( 'act', cleanInstruction, opts.url );
    }

    // Check explicit observed element ID first
    if (opts?.targetId) {
      const ref = this.observedRefMap.get(opts.targetId)?.deref();
      if (ref && document.contains(ref)) {
        if (
          typeof opts.value === 'string' &&
          (ref instanceof HTMLInputElement || ref instanceof HTMLTextAreaElement)
        ) {
          ref.focus();
          setNativeInputValue(ref, opts.value);
          const entry = this.recordHistory(
            'act',
            cleanInstruction || opts.targetId,
            'ok',
            `Filled [${opts.targetId}] with "${opts.value.slice(0, 40)}"`
          );
          return entry;
        }
        ref.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        ref.click();
        return this.recordHistory(
          'act',
          cleanInstruction || opts.targetId,
          'ok',
          `Activated DOM element [${opts.targetId}]`
        );
      }
    }

    // Match subsystem modal/panel triggers semantically
    if (typeof window !== 'undefined') {
      for (const [alias, eventName] of Object.entries(MODAL_EVENT_ALIASES)) {
        if (
          lower.includes(alias) &&
          /\b(open|show|launch|toggle|display|view|go|switch)\b/.test(lower)
        ) {
          window.dispatchEvent(new CustomEvent(eventName));
          return this.recordHistory(
            'act',
            cleanInstruction,
            'ok',
            `Dispatched UI event ${eventName}`
          );
        }
      }
      if (/\bclose\b.*\b(modal|panel|window|all|dialog)\b/.test(lower)) {
        window.dispatchEvent(new CustomEvent('gaia:close-all-modals'));
        return this.recordHistory('act', cleanInstruction, 'ok', 'Closed open UI modals');
      }
    }

    // Refresh observed DOM list and perform semantic label match
    const snapshot = this.lastObserved.length > 0 ? this.lastObserved : this.observe();
    const words = lower
      .replace(/\b(click|press|tap|select|open|fill|type|into|on|the|button|tab)\b/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);

    let bestMatch: StagehandObservedElement | null = null;
    let bestScore = 0;
    for (const item of snapshot) {
      if (item.disabled) continue;
      const itemText = item.label.toLowerCase();
      let score = 0;
      for (const w of words) {
        if (itemText.includes(w)) score += w.length;
      }
      if (score > bestScore) {
        bestScore = score;
        bestMatch = item;
      }
    }

    if (bestMatch) {
      const targetEl = this.observedRefMap.get(bestMatch.id)?.deref();
      if (targetEl && document.contains(targetEl)) {
        if (
          typeof opts?.value === 'string' &&
          (targetEl instanceof HTMLInputElement || targetEl instanceof HTMLTextAreaElement)
        ) {
          targetEl.focus();
          setNativeInputValue(targetEl, opts.value);
          return this.recordHistory(
            'act',
            cleanInstruction,
            'ok',
            `Filled "${bestMatch.label}" with value`
          );
        }
        targetEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        targetEl.click();
        return this.recordHistory(
          'act',
          cleanInstruction,
          'ok',
          `Clicked "${bestMatch.label}" (${bestMatch.id})`
        );
      }
    }

    // Ask server Gemini Stagehand planner if local semantic match failed and browser env is active
    if (typeof fetch !== 'undefined' && typeof window !== 'undefined') {
      try {
        const resp = await fetch('/api/stagehand/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'act',
            instruction: cleanInstruction,
            domSnapshot: snapshot.slice(0, 35),
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && Array.isArray(data.plannedSteps) && data.plannedSteps.length > 0) {
          const first = data.plannedSteps[0];
          if (first.targetId) {
            const el = this.observedRefMap.get(first.targetId)?.deref();
            if (el) {
              el.click();
              return this.recordHistory(
                'act',
                cleanInstruction,
                'ok',
                data.summary || `Executed planned step on ${first.targetId}`
              );
            }
          }
          return this.recordHistory(
            'act',
            cleanInstruction,
            'ok',
            data.summary || 'Planned Stagehand action'
          );
        }
      } catch {
        // fall through to clear error entry
      }
    }

    return this.recordHistory(
      'act',
      cleanInstruction,
      'error',
      `No matching interactive target found for "${cleanInstruction}"`
    );
  }

  public extract(
    schemaPrompt?: string,
    envState?: Partial<EnvironmentState>
  ): {
    summary: string;
    activeDialogs: string[];
    headings: string[];
    observedControlsCount: number;
    vfs: ReturnType<typeof vfs.getDirectorySnapshot>;
    environment: Partial<EnvironmentState> | null;
  } {
    const activeDialogs =
      typeof document !== 'undefined'
        ? Array.from(document.querySelectorAll('[role="dialog"]'))
            .map((d) => d.getAttribute('aria-label') || 'Dialog')
            .slice(0, 8)
        : [];
    const headings =
      typeof document !== 'undefined'
        ? Array.from(document.querySelectorAll('h1, h2, h3'))
            .map((h) => (h.textContent || '').replace(/\s+/g, ' ').trim())
            .filter(Boolean)
            .slice(0, 14)
        : [];
    const observed = this.observe();
    const vfsSnap = vfs.getDirectorySnapshot();

    const payload = {
      summary: `Extracted ${activeDialogs.length} active dialog(s), ${observed.length} interactive control(s), VFS cwd ${vfsSnap.cwd}`,
      activeDialogs,
      headings,
      observedControlsCount: observed.length,
      vfs: vfsSnap,
      environment: envState || null,
    };

    this.recordHistory(
      'extract',
      schemaPrompt || 'Extract environment & DOM state',
      'ok',
      payload.summary
    );
    return payload;
  }

  public async navigate(target: string): Promise<StagehandHistoryEntry> {
    const clean = (target || '').trim();
    if (!clean) {
      return this.recordHistory('navigate', target, 'error', 'Empty navigation target');
    }

    if (/^https?:\/\//i.test(clean)) {
      return this.executeRemote('navigate', `Inspect ${clean}`, clean);
    }

    if (clean.startsWith('#/system/')) {
      const slug = clean.replace('#/system/', '').trim();
      openSystemPage(slug);
      return this.recordHistory('navigate', clean, 'ok', `Navigated to system page ${slug}`);
    }

    const matchedPage = SYSTEM_PAGES.find(
      (p) => p.slug === clean.toLowerCase() || p.title.toLowerCase() === clean.toLowerCase()
    );
    if (matchedPage) {
      openSystemPage(matchedPage.slug);
      return this.recordHistory(
        'navigate',
        clean,
        'ok',
        `Opened system module ${matchedPage.title}`
      );
    }

    if (clean.startsWith('/')) {
      const { node, absPath } = vfs.getNode('/', clean);
      if (node && node.type === 'directory') {
        vfs.setCurrentWorkingDirectory(absPath);
        vfs.recordOperation('cd', absPath, absPath, `Stagehand navigated VFS -> ${absPath}`);
        return this.recordHistory('navigate', clean, 'ok', `Navigated VFS cwd to ${absPath}`);
      }
    }

    return this.act(`open ${clean}`);
  }

  public async executeRemote(
    action: StagehandDirective['action'],
    instruction: string,
    url: string,
    envState?: Partial<EnvironmentState>
  ): Promise<StagehandHistoryEntry> {
    try {
      const resp = await fetch('/api/stagehand/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          instruction,
          url,
          currentEnv: envState || {},
          domSnapshot: this.lastObserved.slice(0, 30),
          vfsSnapshot: vfs.getDirectorySnapshot(),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        return this.recordHistory(
          action,
          instruction || url,
          'error',
          data.error || `Stagehand remote HTTP ${resp.status}`
        );
      }
      const title = data.remotePage?.outline?.title || url;
      return this.recordHistory(
        action,
        instruction || url,
        'ok',
        data.summary || `Inspected ${title}`,
        { remotePage: data.remotePage, extracted: data.extracted }
      );
    } catch (err: any) {
      return this.recordHistory(
        action,
        instruction || url,
        'error',
        String(err?.message || err)
      );
    }
  }
}

export const stagehandService = new StagehandService();
