import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  BookOpen,
  Search,
  Send,
  X,
  FileText,
  FolderArchive,
  ChevronRight,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { gaiaAuthSession } from '../authSessionClient.ts';

interface CorpusDocItem {
  relativePath: string;
  fileName: string;
  directory: string;
  ext: string;
  category: string;
  sizeBytes: number;
  modifiedAt: string;
  readable: boolean;
  publicUrl: string;
  summary: string;
  detectedKeywords: string[];
  zipEntryCount?: number;
  zipEntriesPreview?: string[];
}

interface CorpusSearchHit {
  relativePath: string;
  zipEntry?: string;
  category: string;
  score: number;
  matchCount: number;
  offsetChars: number;
  snippet: string;
}

interface DocumentChunkView {
  relativePath: string;
  zipEntry?: string;
  category: string;
  sizeBytes: number;
  totalChars: number;
  offsetChars: number;
  returnedChars: number;
  hasMore: boolean;
  nextOffset: number | null;
  lineCount: number;
  content: string;
  zipEntries?: Array<{
    name: string;
    uncompressedSize: number;
    isDirectory: boolean;
    readableText: boolean;
  }>;
  note?: string;
}

interface SolChatMessage {
  id: string;
  role: 'user' | 'sol';
  text: string;
  toolsUsed?: Array<{ name: string; summary: string }>;
  latencyMs?: number;
  timestamp: string;
}

export interface SolDocumentCorpusPanelProps {
  open: boolean;
  onClose: () => void;
  onCorpusCountLoaded?: (count: number) => void;
}

const CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'code', label: 'Code' },
  { id: 'text', label: 'Text' },
  { id: 'json', label: 'JSON' },
  { id: 'html', label: 'HTML' },
  { id: 'zip', label: 'ZIP' },
  { id: 'pdf', label: 'PDF' },
  { id: 'hex_archive', label: 'Hex' },
  { id: 'bits_archive', label: 'Bits' },
  { id: 'media', label: 'Media' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SolDocumentCorpusPanel: React.FC<SolDocumentCorpusPanelProps> = ({
  open,
  onClose,
  onCorpusCountLoaded,
}) => {
  const [loadingIndex, setLoadingIndex] = useState(false);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [totalFiles, setTotalFiles] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [readableFiles, setReadableFiles] = useState(0);
  const [zipArchives, setZipArchives] = useState(0);
  const [subdirectories, setSubdirectories] = useState<string[]>([]);
  const [documents, setDocuments] = useState<CorpusDocItem[]>([]);

  const [category, setCategory] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [deepSearchHits, setDeepSearchHits] = useState<CorpusSearchHit[] | null>(null);
  const [searchingDeep, setSearchingDeep] = useState(false);

  const [selectedChunk, setSelectedChunk] = useState<DocumentChunkView | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  const [solPrompt, setSolPrompt] = useState('');
  const [pinSelectedDoc, setPinSelectedDoc] = useState(false);
  const [askingSol, setAskingSol] = useState(false);
  const [solError, setSolError] = useState<string | null>(null);
  const [messages, setMessages] = useState<SolChatMessage[]>([]);
  const [needsPasscode, setNeedsPasscode] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');

  const loadCorpusIndex = useCallback(async () => {
    setLoadingIndex(true);
    setIndexError(null);
    try {
      const res = await fetch('/v1/archive/corpus?limit=500');
      const data = (await res.json()) as {
        ok?: boolean;
        totalFilesInCorpus?: number;
        totalBytes?: number;
        readableFiles?: number;
        zipArchives?: number;
        subdirectories?: string[];
        documents?: CorpusDocItem[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Failed to load document library (HTTP ${res.status})`);
      }
      const docs = data.documents || [];
      setTotalFiles(data.totalFilesInCorpus ?? docs.length);
      setTotalBytes(data.totalBytes ?? 0);
      setReadableFiles(data.readableFiles ?? 0);
      setZipArchives(data.zipArchives ?? 0);
      setSubdirectories(data.subdirectories || []);
      setDocuments(docs);
      onCorpusCountLoaded?.(data.totalFilesInCorpus ?? docs.length);
    } catch (err) {
      setIndexError(err instanceof Error ? err.message : 'Unable to load uploaded documents');
    } finally {
      setLoadingIndex(false);
    }
  }, [onCorpusCountLoaded]);

  useEffect(() => {
    void loadCorpusIndex();
  }, [loadCorpusIndex]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredDocs = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return documents.filter((d) => {
      if (category !== 'all' && d.category !== category) return false;
      if (!q) return true;
      const hay = `${d.relativePath} ${d.summary} ${d.detectedKeywords.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [documents, category, searchInput]);

  const runDeepSearch = useCallback(async () => {
    const q = searchInput.trim();
    if (!q) {
      setDeepSearchHits(null);
      return;
    }
    setSearchingDeep(true);
    try {
      const res = await fetch(`/v1/archive/search?q=${encodeURIComponent(q)}&maxResults=35`);
      const data = (await res.json()) as { ok?: boolean; hits?: CorpusSearchHit[]; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || 'Search failed');
      setDeepSearchHits(data.hits || []);
    } catch (err) {
      setIndexError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setSearchingDeep(false);
    }
  }, [searchInput]);

  const openDocumentChunk = useCallback(
    async (relativePath: string, offsetChars = 0, zipEntry?: string) => {
      setLoadingDoc(true);
      setDocError(null);
      try {
        const params = new URLSearchParams({
          path: relativePath,
          offset: String(offsetChars),
          limit: '18000',
        });
        if (zipEntry) params.set('entry', zipEntry);
        const res = await fetch(`/v1/archive/read?${params.toString()}`);
        const data = (await res.json()) as DocumentChunkView & { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `Unable to read ${relativePath}`);
        }
        setSelectedChunk(data);
      } catch (err) {
        setDocError(err instanceof Error ? err.message : 'Failed to read document');
      } finally {
        setLoadingDoc(false);
      }
    },
    []
  );

  const ensureSolAuthSession = useCallback(async (): Promise<boolean> => {
    if (gaiaAuthSession.getToken()) return true;
    const status = await gaiaAuthSession.refreshStatus();
    if (status.authenticated && gaiaAuthSession.getToken()) return true;
    if (status.passcodeRequired && !passcodeInput.trim()) {
      setNeedsPasscode(true);
      return false;
    }
    await gaiaAuthSession.authenticateOperatorPreview('sol-operator@gaia', passcodeInput.trim());
    setNeedsPasscode(false);
    return true;
  }, [passcodeInput]);

  const handleAskSol = useCallback(async () => {
    const promptText = solPrompt.trim();
    if (!promptText || askingSol) return;
    setSolError(null);
    setAskingSol(true);

    try {
      const authed = await ensureSolAuthSession();
      if (!authed) {
        setAskingSol(false);
        return;
      }

      const userMsg: SolChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: promptText,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setSolPrompt('');

      const res = await fetch('/ai/sol/ask', {
        method: 'POST',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          prompt: promptText,
          focusPath: pinSelectedDoc && selectedChunk ? selectedChunk.relativePath : undefined,
          focusZipEntry: pinSelectedDoc && selectedChunk ? selectedChunk.zipEntry : undefined,
          thinkingLevel: 'HIGH',
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        text?: string;
        toolsUsed?: Array<{ name: string; summary: string }>;
        latencyMs?: number;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Sol request failed (HTTP ${res.status})`);
      }

      const replyMsg: SolChatMessage = {
        id: `s-${Date.now()}`,
        role: 'sol',
        text: data.text || 'Sol returned an empty response.',
        toolsUsed: data.toolsUsed || [],
        latencyMs: data.latencyMs,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, replyMsg]);
    } catch (err) {
      setSolError(err instanceof Error ? err.message : 'Unable to reach Sol');
    } finally {
      setAskingSol(false);
    }
  }, [askingSol, ensureSolAuthSession, pinSelectedDoc, selectedChunk, solPrompt]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sol Uploaded Document Library"
      className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4 pointer-events-auto"
      style={{ zIndex: 60 }}
    >
      <div className="w-full max-w-[1320px] h-[min(88vh,860px)] rounded-xl bg-slate-950 border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-100 truncate">
                Sol Full Uploaded Document Library
              </h2>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-400 tabular-nums">
              <span>{totalFiles} files indexed</span>
              <span aria-hidden="true">·</span>
              <span>{readableFiles} full-text readable</span>
              <span aria-hidden="true">·</span>
              <span>{zipArchives} ZIP archives unpacked</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(totalBytes)} total</span>
              {subdirectories.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{subdirectories.length} subdirectories</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadCorpusIndex()}
              disabled={loadingIndex}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingIndex ? 'animate-spin' : ''}`} />
              <span>Re-Index</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Sol Document Library"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main 2-column split workspace */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          {/* Left 7 columns: Corpus Browser & Paginated Reader */}
          <div className="lg:col-span-7 flex flex-col min-h-0">
            {/* Search & Category Controls */}
            <div className="p-4 border-b border-slate-800 space-y-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      if (!e.target.value.trim()) setDeepSearchHits(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void runDeepSearch();
                    }}
                    placeholder="Filter filenames or press Enter for full-text search across all files & ZIPs…"
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void runDeepSearch()}
                  disabled={searchingDeep || !searchInput.trim()}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 text-sky-100 border border-sky-400/40 whitespace-nowrap shrink-0 transition-colors"
                >
                  {searchingDeep ? 'Searching…' : 'Deep Search'}
                </button>
                {deepSearchHits && (
                  <button
                    type="button"
                    onClick={() => setDeepSearchHits(null)}
                    className="px-2.5 py-2 rounded-lg text-xs text-slate-300 hover:text-white bg-slate-900 border border-slate-700 whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCategory(tab.id);
                      setDeepSearchHits(null);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      category === tab.id
                        ? 'bg-slate-800 text-sky-200 border border-slate-600'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {indexError && (
                <div className="text-xs text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded-lg px-3 py-2">
                  {indexError}
                </div>
              )}
            </div>

            {/* File list OR Document Reader */}
            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-800">
              {/* Document List */}
              <div className="md:col-span-5 overflow-y-auto divide-y divide-slate-900">
                {deepSearchHits ? (
                  deepSearchHits.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400">
                      No matches found across the corpus for &ldquo;{searchInput}&rdquo;.
                    </div>
                  ) : (
                    deepSearchHits.map((hit, i) => (
                      <button
                        key={`${hit.relativePath}-${hit.zipEntry || ''}-${i}`}
                        type="button"
                        onClick={() =>
                          void openDocumentChunk(
                            hit.relativePath,
                            Math.max(0, hit.offsetChars - 200),
                            hit.zipEntry
                          )
                        }
                        className="w-full text-left px-3.5 py-2.5 hover:bg-slate-900/90 transition-colors block"
                      >
                        <div className="text-xs font-medium text-sky-200 truncate">
                          {hit.relativePath}
                          {hit.zipEntry ? ` :: ${hit.zipEntry}` : ''}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">
                          {hit.snippet}
                        </div>
                        <div className="mt-1 text-[10px] text-slate-500 tabular-nums">
                          {hit.category} · {hit.matchCount} match{hit.matchCount === 1 ? '' : 'es'} · offset {hit.offsetChars.toLocaleString()}
                        </div>
                      </button>
                    ))
                  )
                ) : filteredDocs.length === 0 ? (
                  <div className="p-4 text-xs text-slate-400">
                    {loadingIndex ? 'Indexing uploaded documents…' : 'No documents match this filter.'}
                  </div>
                ) : (
                  filteredDocs.map((doc) => {
                    const isSelected = selectedChunk?.relativePath === doc.relativePath;
                    return (
                      <button
                        key={doc.relativePath}
                        type="button"
                        onClick={() => void openDocumentChunk(doc.relativePath, 0)}
                        className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start gap-2.5 ${
                          isSelected ? 'bg-slate-900 text-white' : 'hover:bg-slate-900/60 text-slate-200'
                        }`}
                      >
                        {doc.category === 'zip' ? (
                          <FolderArchive className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium truncate">{doc.relativePath}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums truncate">
                            {doc.category} · {formatBytes(doc.sizeBytes)}
                            {doc.zipEntryCount ? ` · ${doc.zipEntryCount} entries` : ''}
                          </div>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-600 mt-0.5 shrink-0" />
                      </button>
                    );
                  })
                )}
              </div>

              {/* Document Content Preview */}
              <div className="md:col-span-7 flex flex-col min-h-0 bg-slate-950/60">
                {loadingDoc ? (
                  <div className="p-5 text-xs text-slate-400">Loading document contents…</div>
                ) : docError ? (
                  <div className="p-5 text-xs text-rose-300">{docError}</div>
                ) : !selectedChunk ? (
                  <div className="p-5 text-xs text-slate-400 leading-relaxed space-y-2">
                    <div className="font-medium text-slate-200">Select any uploaded document to inspect</div>
                    <p>
                      Sol can search, unpack ZIP archives, decode hex/bit dumps, read PDFs, and traverse every file in full without truncation. Pick a document on the left to inspect it directly, or ask Sol across the entire library on the right.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {selectedChunk.relativePath}
                          {selectedChunk.zipEntry ? ` :: ${selectedChunk.zipEntry}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {formatBytes(selectedChunk.sizeBytes)} · {selectedChunk.totalChars.toLocaleString()} chars · showing {selectedChunk.offsetChars.toLocaleString()}–{(selectedChunk.offsetChars + selectedChunk.returnedChars).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {selectedChunk.offsetChars > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              void openDocumentChunk(
                                selectedChunk.relativePath,
                                Math.max(0, selectedChunk.offsetChars - 18000),
                                selectedChunk.zipEntry
                              )
                            }
                            className="px-2.5 py-1 rounded text-[11px] bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 whitespace-nowrap"
                          >
                            Prev
                          </button>
                        )}
                        {selectedChunk.hasMore && selectedChunk.nextOffset !== null && (
                          <button
                            type="button"
                            onClick={() =>
                              void openDocumentChunk(
                                selectedChunk.relativePath,
                                selectedChunk.nextOffset!,
                                selectedChunk.zipEntry
                              )
                            }
                            className="px-2.5 py-1 rounded text-[11px] bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 border border-sky-400/40 whitespace-nowrap"
                          >
                            Next Chunk
                          </button>
                        )}
                      </div>
                    </div>

                    {selectedChunk.zipEntries && selectedChunk.zipEntries.length > 0 && !selectedChunk.zipEntry && (
                      <div className="px-4 py-2 border-b border-slate-800 bg-slate-900/50 max-h-36 overflow-y-auto shrink-0">
                        <div className="text-[11px] font-medium text-amber-200 mb-1.5">
                          Archive Entries ({selectedChunk.zipEntries.length}) — click any entry to open:
                        </div>
                        <div className="space-y-0.5">
                          {selectedChunk.zipEntries
                            .filter((e) => !e.isDirectory)
                            .slice(0, 80)
                            .map((entry) => (
                              <button
                                key={entry.name}
                                type="button"
                                onClick={() =>
                                  void openDocumentChunk(selectedChunk.relativePath, 0, entry.name)
                                }
                                className="w-full text-left px-2 py-1 rounded hover:bg-slate-800 text-[11px] text-sky-200 flex justify-between gap-2 tabular-nums"
                              >
                                <span className="truncate">{entry.name}</span>
                                <span className="text-slate-400 shrink-0">
                                  {formatBytes(entry.uncompressedSize)}
                                </span>
                              </button>
                            ))}
                        </div>
                      </div>
                    )}

                    <pre className="flex-1 min-h-0 overflow-auto p-4 text-[11px] leading-relaxed font-mono text-slate-200 whitespace-pre-wrap break-words">
                      {selectedChunk.content}
                    </pre>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right 5 columns: Ask Sol (Full-Corpus Multi-Tool Reasoning) */}
          <div className="lg:col-span-5 flex flex-col min-h-0 bg-slate-950">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div>
                <div className="text-xs font-semibold text-amber-200">Ask Sol</div>
                <div className="text-[11px] text-slate-400">
                  Full-corpus tool access across all {totalFiles} uploaded documents
                </div>
              </div>
              {selectedChunk && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={pinSelectedDoc}
                    onChange={(e) => setPinSelectedDoc(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>Focus open file</span>
                </label>
              )}
            </div>

            {/* Conversation History */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="space-y-3 text-xs text-slate-400">
                  <p className="leading-relaxed">
                    Sol can search, cross-reference, unpack ZIP archives, decode hex/bit files, and read every uploaded document end-to-end.
                  </p>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-300">Try asking Sol:</div>
                    {[
                      'Summarize the architecture of the latest GAIA Omega 6 paste and cross-reference it with the uploaded sparsebundle mountkit.',
                      'List every uploaded ZIP archive and summarize what modules are packaged inside them.',
                      'Search across all uploaded documents for 4D audio spectrum resonance, Solfeggio frequencies, and Merkle verification specs.',
                    ].map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => setSolPrompt(suggestion)}
                        className="w-full text-left p-2.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 border border-slate-800 text-[11px] text-slate-300 hover:text-slate-100 transition-colors"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg p-3 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-slate-900 border border-slate-700/80 text-slate-100'
                        : 'bg-slate-900/40 border border-amber-500/25 text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5 tabular-nums">
                      <span className="font-semibold text-slate-200">
                        {msg.role === 'user' ? 'You' : 'Sol'}
                      </span>
                      <span>
                        {msg.timestamp}
                        {typeof msg.latencyMs === 'number' ? ` · ${(msg.latencyMs / 1000).toFixed(1)}s` : ''}
                      </span>
                    </div>
                    <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                    {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-800 text-[11px] text-slate-400 space-y-0.5">
                        <div className="font-medium text-amber-200/90">
                          Documents &amp; tools consulted ({msg.toolsUsed.length})
                        </div>
                        {msg.toolsUsed.map((t, idx) => (
                          <div key={`${t.name}-${idx}`} className="truncate font-mono text-[10px]">
                            {t.summary}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}

              {askingSol && (
                <div className="rounded-lg p-3 bg-slate-900/40 border border-slate-800 text-xs text-slate-300">
                  Sol is searching and reading your uploaded documents…
                </div>
              )}

              {needsPasscode && (
                <div className="rounded-lg p-3 bg-amber-950/40 border border-amber-500/40 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 text-amber-200 font-medium">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Operator passcode required for AI session</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      placeholder="Enter operator passcode…"
                      className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAskSol()}
                      className="px-3 py-1.5 rounded bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 border border-amber-400/40 text-xs font-medium whitespace-nowrap"
                    >
                      Unlock &amp; Send
                    </button>
                  </div>
                </div>
              )}

              {solError && (
                <div className="rounded-lg p-3 bg-rose-950/50 border border-rose-500/30 text-xs text-rose-200">
                  {solError}
                </div>
              )}
            </div>

            {/* Prompt Input */}
            <div className="p-4 border-t border-slate-800 space-y-2 shrink-0">
              <textarea
                rows={3}
                value={solPrompt}
                onChange={(e) => setSolPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleAskSol();
                  }
                }}
                placeholder="Ask Sol anything across all uploaded documents, codebases, ZIPs, PDFs, or hex/bit archives…"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 p-2.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-amber-400 resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  Ctrl/Cmd + Enter to send
                </span>
                <button
                  type="button"
                  onClick={() => void handleAskSol()}
                  disabled={askingSol || !solPrompt.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500/25 hover:bg-amber-500/35 disabled:opacity-40 text-amber-100 border border-amber-400/50 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{askingSol ? 'Analyzing…' : 'Ask Sol'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SolDocumentCorpusPanel;
