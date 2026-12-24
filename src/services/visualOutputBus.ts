/**
 * Centralized Visual Output Bus
 *
 * Acts as the single reactive sink directing all terminal command inputs,
 * file-navigation results, system diagnostics, accessed file previews,
 * AI responses, and real-time AI voice transcriptions straight into the
 * centralized 100% visual background container (VisualRenderer3D).
 */

import { SentimentType, TerminalLine, TerminalLineAction } from '../types';

export interface VisualOutputEntry {
  id: string;
  kind: TerminalLine['type'];
  text: string;
  lines: string[];
  cwd: string;
  timestamp: string;
  glyph?: string;
  sentiment: SentimentType;
  accentColor: string;
  actions?: TerminalLineAction[];
}

export type FilePreviewCategory = 'code' | 'markdown' | 'json' | 'config' | 'text';

export interface VisualFilePreview {
  path: string;
  name: string;
  extension: string;
  previewType: FilePreviewCategory;
  size: number;
  lineCount: number;
  contentLines: string[];
  updatedAt: number;
}

export interface VisualVoiceTranscription {
  text: string;
  activeWord: string;
  wordIndex: number;
  isSpeaking: boolean;
  tone: string;
  sentiment: SentimentType;
  valence: number;
  arousal: number;
  profile: string;
  updatedAt: number;
}

export interface VisualOutputBusState {
  entries: VisualOutputEntry[];
  scrollOffset: number;
  activeFilePreview: VisualFilePreview | null;
  activeTranscription: VisualVoiceTranscription;
}

type BusListener = (state: VisualOutputBusState) => void;

const MAX_ENTRIES = 60;

export function inferFilePreviewCategory(filePath: string): {
  extension: string;
  previewType: FilePreviewCategory;
} {
  const base = filePath.split('/').pop() || '';
  const dotIdx = base.lastIndexOf('.');
  const extension = dotIdx > 0 ? base.slice(dotIdx + 1).toLowerCase() : 'txt';

  if (['ts', 'tsx', 'js', 'jsx', 'mjs', 'py', 'rs', 'go', 'c', 'cpp', 'sh'].includes(extension)) {
    return { extension, previewType: 'code' };
  }
  if (['md', 'mdx'].includes(extension)) {
    return { extension, previewType: 'markdown' };
  }
  if (['json', 'yaml', 'yml', 'toml'].includes(extension)) {
    return { extension, previewType: 'json' };
  }
  if (base.startsWith('.') || ['conf', 'ini', 'env', 'cfg'].includes(extension)) {
    return { extension, previewType: 'config' };
  }
  return { extension, previewType: 'text' };
}

class VisualOutputBus {
  private entries: VisualOutputEntry[] = [];
  private scrollOffset = 0;
  private activeFilePreview: VisualFilePreview | null = null;
  private activeTranscription: VisualVoiceTranscription = {
    text: '',
    activeWord: '',
    wordIndex: -1,
    isSpeaking: false,
    tone: 'Lucid & Analytical',
    sentiment: 'analytical',
    valence: 0.4,
    arousal: 0.45,
    profile: 'gemini_female',
    updatedAt: Date.now(),
  };
  private listeners: Set<BusListener> = new Set();

  public getState(): VisualOutputBusState {
    return {
      entries: this.entries.slice(),
      scrollOffset: this.scrollOffset,
      activeFilePreview: this.activeFilePreview,
      activeTranscription: { ...this.activeTranscription },
    };
  }

  public subscribe(listener: BusListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getState();
    this.listeners.forEach((listener) => {
      try {
        listener(snap);
      } catch (err) {
        console.error('VisualOutputBus listener error:', err);
      }
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:visual-output-updated', { detail: snap }));
    }
  }

  public dispatch(entry: Omit<VisualOutputEntry, 'id' | 'lines'> & { id?: string }): VisualOutputEntry {
    const splitLines = entry.text.split('\n');
    const full: VisualOutputEntry = {
      id: entry.id || `vob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind: entry.kind,
      text: entry.text,
      lines: splitLines,
      cwd: entry.cwd,
      timestamp: entry.timestamp,
      glyph: entry.glyph,
      sentiment: entry.sentiment,
      accentColor: entry.accentColor,
      actions: entry.actions,
    };

    const existingIdx = entry.id ? this.entries.findIndex((e) => e.id === entry.id) : -1;
    if (existingIdx >= 0) {
      this.entries[existingIdx] = full;
    } else {
      this.entries.push(full);
      if (this.entries.length > MAX_ENTRIES) {
        this.entries = this.entries.slice(this.entries.length - MAX_ENTRIES);
      }
      // Auto-follow newest output at bottom
      this.scrollOffset = 0;
    }

    this.emit();
    return full;
  }

  public setFilePreview(path: string, content: string): VisualFilePreview {
    const name = path.split('/').pop() || path;
    const { extension, previewType } = inferFilePreviewCategory(path);
    const contentLines = content.split('\n');
    const preview: VisualFilePreview = {
      path,
      name,
      extension,
      previewType,
      size: content.length,
      lineCount: contentLines.length,
      contentLines: contentLines.slice(0, 32),
      updatedAt: Date.now(),
    };
    this.activeFilePreview = preview;
    this.emit();
    return preview;
  }

  public clearFilePreview(): void {
    this.activeFilePreview = null;
    this.emit();
  }

  public updateTranscription(patch: Partial<VisualVoiceTranscription>): void {
    this.activeTranscription = {
      ...this.activeTranscription,
      ...patch,
      updatedAt: Date.now(),
    };
    this.emit();
  }

  public scroll(direction: 'up' | 'down' | 'top' | 'bottom', step = 5): number {
    const totalLines = this.entries.reduce((acc, e) => acc + e.lines.length, 0);
    if (direction === 'bottom') {
      this.scrollOffset = 0;
    } else if (direction === 'top') {
      this.scrollOffset = Math.max(0, totalLines - 12);
    } else if (direction === 'up') {
      this.scrollOffset = Math.min(Math.max(0, totalLines - 8), this.scrollOffset + step);
    } else {
      this.scrollOffset = Math.max(0, this.scrollOffset - step);
    }
    this.emit();
    return this.scrollOffset;
  }

  public clear(): void {
    this.entries = [];
    this.scrollOffset = 0;
    this.emit();
  }
}

export const visualOutputBus = new VisualOutputBus();
