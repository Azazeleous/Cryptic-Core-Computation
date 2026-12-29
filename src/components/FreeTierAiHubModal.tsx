import React, { useState, useEffect } from 'react';
import { Sparkles, Cpu, Mic, Volume2, Search, CheckCircle2, FileText, Brain, Shield, X, RefreshCw, Send, Play } from 'lucide-react';
import { FREE_TIER_AI_INSTANCES, type FreeTierAiInstanceDescriptor } from '../runtime/freeTierGeminiHub';
import { gaiaAuthSession } from '../authSessionClient';

interface FreeTierAiHubModalProps {
  open: boolean;
  onClose: () => void;
}

export function FreeTierAiHubModal({ open, onClose }: FreeTierAiHubModalProps) {
  const [activeTab, setActiveTab] = useState<'models' | 'chat' | 'embed' | 'decision' | 'transcribe' | 'tts'>('models');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runtimeGateStatus, setRuntimeGateStatus] = useState<{
    tokenId: string | null;
    maskingGateActive: boolean;
    aiReachable: boolean;
  }>({
    tokenId: gaiaAuthSession.getState().runtimeTokenId ?? null,
    maskingGateActive: Boolean(gaiaAuthSession.getState().maskingGateActive),
    aiReachable: gaiaAuthSession.getState().aiReachable !== false,
  });

  useEffect(() => {
    if (!open) return;
    let active = true;
    void gaiaAuthSession.ensureRuntimeToken().then(() => {
      if (!active) return;
      const st = gaiaAuthSession.getState();
      setRuntimeGateStatus({
        tokenId: st.runtimeTokenId ?? null,
        maskingGateActive: Boolean(st.maskingGateActive),
        aiReachable: st.aiReachable !== false,
      });
    });
    return () => {
      active = false;
    };
  }, [open]);

  // Chat / Interact state
  const [chatModel, setChatModel] = useState<string>('gemini-helium');
  const [chatPrompt, setChatPrompt] = useState<string>('');
  const [chatSystem, setChatSystem] = useState<string>('You are SOL AI Core, an expert assistant on GAIA NEXUS protocols.');
  const [thinkingLevel, setThinkingLevel] = useState<string>('minimal');
  const [useGoogleSearch, setUseGoogleSearch] = useState<boolean>(true);
  const [useUrlContext, setUseUrlContext] = useState<boolean>(false);
  const [chatResult, setChatResult] = useState<{
    model: string;
    text: string;
    thoughts: string[];
    citations: Array<{ url: string; title?: string }>;
  } | null>(null);

  // Embedding state
  const [embedText, setEmbedText] = useState<string>('GAIA NEXUS Universal Factorial Lattice Core');
  const [embedResult, setEmbedResult] = useState<{
    dimensions: number;
    preview: number[];
    cosineSelfCheck: number;
  } | null>(null);

  // Decision state
  const [decisionText, setDecisionText] = useState<string>('The SHA-256 hash-chain receipt matches the genesis anchor and satisfies ADAM proof gates.');
  const [decisionQuestion, setDecisionQuestion] = useState<string>('Is this SHA-256 block chain receipt valid and secure?');
  const [decisionType, setDecisionType] = useState<'noul' | 'choice' | 'score'>('noul');
  const [decisionResult, setDecisionResult] = useState<any>(null);

  // TTS state
  const [ttsModel, setTtsModel] = useState<string>('gemini-3.8-flash-lite-tts');
  const [ttsText, setTtsText] = useState<string>('Welcome to GAIA NEXUS SOL. All 11 non-API-key AI instances are fully operational.');
  const [ttsVoice, setTtsVoice] = useState<string>('Kore');
  const [ttsResult, setTtsResult] = useState<{ mimeType: string; audioBase64: string; byteLength: number } | null>(null);

  if (!open) return null;

  async function handleRunChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatPrompt.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await gaiaAuthSession.ensureRuntimeToken();
      const res = await fetch('/api/ai/free/interact', {
        method: 'POST',
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          model: chatModel,
          prompt: chatPrompt,
          systemInstruction: chatSystem,
          thinkingLevel,
          useGoogleSearch,
          useUrlContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Interaction failed');
      setChatResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRunEmbed(e: React.FormEvent) {
    e.preventDefault();
    if (!embedText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await gaiaAuthSession.ensureRuntimeToken();
      const res = await fetch('/api/ai/free/embed', {
        method: 'POST',
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ text: embedText, outputDimensionality: 256 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Embedding failed');
      setEmbedResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRunDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!decisionText.trim() || !decisionQuestion.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await gaiaAuthSession.ensureRuntimeToken();
      const res = await fetch('/api/ai/free/decision', {
        method: 'POST',
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          model: 'gemini-decision-2',
          text: decisionText,
          questions: [
            {
              id: 'q1',
              type: decisionType,
              question: decisionQuestion,
              choices: decisionType === 'choice' ? ['Yes', 'No', 'Maybe'] : undefined,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Decision failed');
      setDecisionResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRunTts(e: React.FormEvent) {
    e.preventDefault();
    if (!ttsText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await gaiaAuthSession.ensureRuntimeToken();
      const res = await fetch('/api/ai/free/tts', {
        method: 'POST',
        credentials: 'include',
        headers: gaiaAuthSession.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          model: ttsModel,
          text: ttsText,
          voice: ttsVoice,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'TTS failed');
      setTtsResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div className="w-full max-w-5xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/25 border border-sky-400/40 text-sky-300">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white tracking-wide">SOL Non-API-Key AI Hub</h2>
              <p className="text-xs text-slate-400">Unified server-side Google GenAI runtime connecting all 11 free-tier capabilities.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-800 bg-slate-950/30 px-6 gap-2 overflow-x-auto">
          {[
            { id: 'models', label: '11 AI Models & Status', icon: Cpu },
            { id: 'chat', label: 'Chat & Search Grounding', icon: Sparkles },
            { id: 'embed', label: 'Multimodal Embedding 2', icon: Brain },
            { id: 'decision', label: 'Decision 2 Classifier', icon: CheckCircle2 },
            { id: 'tts', label: 'Flash TTS Audio', icon: Volume2 },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 py-3 px-4 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'border-sky-400 text-sky-300 bg-sky-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs">
              {error}
            </div>
          )}

          {activeTab === 'models' && (
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <h3 className="text-sm font-medium text-slate-200">Active Free-Tier Model Registry (11 Models)</h3>
                <span className={`text-xs font-mono ${runtimeGateStatus.maskingGateActive ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {runtimeGateStatus.maskingGateActive
                    ? 'MASKING GATE ACTIVE · AI Containerized Off (HTTP 423)'
                    : `Runtime Token First (${runtimeGateStatus.tokenId || 'auto'}) · Always Reachable`}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {FREE_TIER_AI_INSTANCES.map((m) => (
                  <div key={m.id} className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-col justify-between space-y-2">
                    <div>
                      <div className="flex justify-between items-start">
                        <span className="text-xs font-semibold text-sky-300">{m.label}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">{m.apiVersion}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{m.description}</p>
                    </div>
                    <div className="pt-2 border-t border-slate-900 flex flex-wrap gap-1">
                      {m.capabilities.map((c) => (
                        <span key={c} className="text-[9px] px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 font-mono">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleRunChat} className="space-y-4 bg-slate-950/50 p-4 rounded-xl border border-slate-800">
                <h3 className="text-sm font-medium text-slate-200">Interact with Text & Grounded Models</h3>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Model Selection</label>
                  <select
                    value={chatModel}
                    onChange={(e) => setChatModel(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="gemini-helium">Gemini Helium (General + Google Search)</option>
                    <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Reasoning)</option>
                    <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Low-Latency)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">System Instruction</label>
                  <input
                    type="text"
                    value={chatSystem}
                    onChange={(e) => setChatSystem(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Prompt / Query</label>
                  <textarea
                    rows={4}
                    value={chatPrompt}
                    onChange={(e) => setChatPrompt(e.target.value)}
                    placeholder="Ask anything or request grounded search analysis..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 resize-none"
                  />
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-300">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useGoogleSearch}
                      onChange={(e) => setUseGoogleSearch(e.target.checked)}
                      className="accent-sky-400"
                    />
                    <span>Google Search Grounding</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useUrlContext}
                      onChange={(e) => setUseUrlContext(e.target.checked)}
                      className="accent-sky-400"
                    />
                    <span>URL Context</span>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Execute Interaction</span>
                </button>
              </form>

              <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800 flex flex-col space-y-3">
                <h3 className="text-sm font-medium text-slate-200">Response & Grounding Citations</h3>
                <div className="flex-1 bg-slate-900/80 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 overflow-y-auto space-y-3 min-h-[260px]">
                  {chatResult ? (
                    <>
                      {chatResult.thoughts.length > 0 && (
                        <div className="p-2.5 rounded bg-sky-950/30 border border-sky-500/30 text-sky-200 text-[11px]">
                          <span className="font-semibold block mb-1">Reasoning / Thoughts:</span>
                          {chatResult.thoughts.join('\n')}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap leading-relaxed">{chatResult.text}</div>
                      {chatResult.citations.length > 0 && (
                        <div className="pt-2 border-t border-slate-800 space-y-1">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase">Citations:</span>
                          {chatResult.citations.map((c, i) => (
                            <a
                              key={i}
                              href={c.url}
                              target="_blank"
                              rel="noreferrer"
                              className="block text-[11px] text-sky-400 hover:underline truncate"
                            >
                              {c.title || c.url}
                            </a>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-500 italic">No interaction response yet. Submit prompt on the left.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'embed' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleRunEmbed} className="space-y-4 bg-slate-950/50 p-4 rounded-xl border border-slate-800">
                <h3 className="text-sm font-medium text-slate-200">Gemini Embedding 2 (Multimodal Vectors)</h3>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Input Text for Vectorization</label>
                  <textarea
                    rows={4}
                    value={embedText}
                    onChange={(e) => setEmbedText(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
                  <span>Compute Embedding Vectors</span>
                </button>
              </form>

              <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800 flex flex-col space-y-3">
                <h3 className="text-sm font-medium text-slate-200">Embedding Vector Output</h3>
                <div className="flex-1 bg-slate-900/80 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 overflow-y-auto space-y-3 min-h-[260px]">
                  {embedResult ? (
                    <div className="space-y-2 font-mono text-[11px]">
                      <div>Dimensions: <span className="text-sky-300">{embedResult.dimensions}</span></div>
                      <div>Cosine Self-Check: <span className="text-emerald-300">{embedResult.cosineSelfCheck}</span></div>
                      <div>Vector Preview (First 12):</div>
                      <div className="p-2 bg-slate-950 rounded border border-slate-800 text-slate-400 break-all">
                        [{embedResult.preview.map((v) => v.toFixed(4)).join(', ')}, ...]
                      </div>
                    </div>
                  ) : (
                    <span className="text-slate-500 italic">Compute embeddings to view vector preview.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'decision' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleRunDecision} className="space-y-4 bg-slate-950/50 p-4 rounded-xl border border-slate-800">
                <h3 className="text-sm font-medium text-slate-200">Gemini Decision 2 Classifier</h3>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Context Document / Statement</label>
                  <textarea
                    rows={3}
                    value={decisionText}
                    onChange={(e) => setDecisionText(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 resize-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Question / Check</label>
                  <input
                    type="text"
                    value={decisionQuestion}
                    onChange={(e) => setDecisionQuestion(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Decision Type</label>
                  <select
                    value={decisionType}
                    onChange={(e) => setDecisionType(e.target.value as any)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="noul">Noul (Calibrated Yes/No Probability)</option>
                    <option value="choice">Discrete Choice (Select from options)</option>
                    <option value="score">Rubric Score (Numeric scale)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Evaluate Decision</span>
                </button>
              </form>

              <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800 flex flex-col space-y-3">
                <h3 className="text-sm font-medium text-slate-200">Decision Result</h3>
                <div className="flex-1 bg-slate-900/80 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 overflow-y-auto space-y-3 min-h-[260px]">
                  {decisionResult ? (
                    <pre className="text-[11px] font-mono text-slate-300 whitespace-pre-wrap">
                      {JSON.stringify(decisionResult, null, 2)}
                    </pre>
                  ) : (
                    <span className="text-slate-500 italic">Run decision evaluation to view calibrated output.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tts' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleRunTts} className="space-y-4 bg-slate-950/50 p-4 rounded-xl border border-slate-800">
                <h3 className="text-sm font-medium text-slate-200">Gemini Flash TTS Audio Synthesis</h3>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">TTS Model</label>
                  <select
                    value={ttsModel}
                    onChange={(e) => setTtsModel(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="gemini-3.8-flash-lite-tts">Gemini 3.8 Flash Lite TTS (Single-Speaker)</option>
                    <option value="gemini-3.8-flash-tts">Gemini 3.8 Flash TTS (Multi-Speaker / Voice Design)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Voice Persona</label>
                  <select
                    value={ttsVoice}
                    onChange={(e) => setTtsVoice(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="Kore">Kore</option>
                    <option value="Puck">Puck</option>
                    <option value="Charon">Charon</option>
                    <option value="Fenrir">Fenrir</option>
                    <option value="Zephyr">Zephyr</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Text to Synthesize</label>
                  <textarea
                    rows={4}
                    value={ttsText}
                    onChange={(e) => setTtsText(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Volume2 className="w-4 h-4" />}
                  <span>Synthesize Audio</span>
                </button>
              </form>

              <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800 flex flex-col space-y-3">
                <h3 className="text-sm font-medium text-slate-200">Playable Audio Output</h3>
                <div className="flex-1 bg-slate-900/80 border border-slate-800 rounded-lg p-4 flex flex-col items-center justify-center text-center space-y-3 min-h-[260px]">
                  {ttsResult ? (
                    <>
                      <div className="text-xs text-emerald-400 font-mono">
                        Synthesized {ttsResult.byteLength} bytes ({ttsResult.mimeType})
                      </div>
                      <audio
                        controls
                        src={`data:${ttsResult.mimeType};base64,${ttsResult.audioBase64}`}
                        className="w-full max-w-sm"
                      />
                    </>
                  ) : (
                    <span className="text-slate-500 italic">Synthesize text to generate playable audio.</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
