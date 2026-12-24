import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  X,
  SlidersHorizontal,
  Trash2,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Volume2,
  AlertCircle,
  Bot,
} from 'lucide-react';
import { EnvironmentState, TopologyType, SentimentType, type GeminiToolTraceItem } from '../types';
import {
  consciousnessPersonalityService,
  DynamicConsciousnessState,
  PERSONALITY_ARCHETYPES,
  PersonalityArchetypeId,
  PersonalityTraits,
} from '../services/consciousnessPersonalityService';
import { audioVoiceService } from '../services/audioVoiceService';
import { neuralityEngine } from '../services/neuralityEngine';
import {
  collectClientContextSnapshot,
  applyGeminiEnvironmentDirectives,
} from '../services/geminiEnvironmentController';

interface ConsciousnessChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  envState: EnvironmentState;
  setEnvState: React.Dispatch<React.SetStateAction<EnvironmentState>>;
}

const TRAIT_CONTROLS: { key: keyof PersonalityTraits; label: string; low: string; high: string }[] = [
  { key: 'warmth', label: 'Warmth', low: 'Measured', high: 'Warm' },
  { key: 'curiosity', label: 'Curiosity', low: 'Focused', high: 'Inquisitive' },
  { key: 'philosophicalDepth', label: 'Reflective Depth', low: 'Practical', high: 'Philosophical' },
  { key: 'directness', label: 'Directness', low: 'Gentle', high: 'Candid' },
  { key: 'playfulness', label: 'Wit & Playfulness', low: 'Serious', high: 'Playful' },
  { key: 'empathy', label: 'Empathy', low: 'Objective', high: 'Attuned' },
];

export const ConsciousnessChatModal: React.FC<ConsciousnessChatModalProps> = ({
  isOpen,
  onClose,
  envState,
  setEnvState,
}) => {
  const [mindState, setMindState] = useState<DynamicConsciousnessState>(() =>
    consciousnessPersonalityService.getState()
  );
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSettingsRail, setShowSettingsRail] = useState(true);
  const [expandedReflections, setExpandedReflections] = useState<Record<string, boolean>>({});
  const [recentToolTrace, setRecentToolTrace] = useState<GeminiToolTraceItem[]>([]);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const liveSentimentTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (liveSentimentTimerRef.current !== null) {
        window.clearTimeout(liveSentimentTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const unsub = consciousnessPersonalityService.subscribe(setMindState);
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen, mindState.history.length]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activePreset = PERSONALITY_ARCHETYPES[mindState.archetype];

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;

    setInput('');
    setErrorMsg(null);
    setIsSending(true);

    // Record user turn immediately in shared consciousness memory & update neural sentiment context
    consciousnessPersonalityService.recordUserTurn(trimmed);
    if (envState.neuralityAuto) {
      const ctxTurns = mindState.history.slice(-6).map((t) => ({ role: t.role, text: t.text }));
      const liveState = neuralityEngine.analyze(trimmed, { conversationContext: ctxTurns });
      neuralityEngine.applyState(setEnvState, liveState);
    }

    try {
      const currentSnapshot = consciousnessPersonalityService.getState();
      const historyForApi = currentSnapshot.history
        .slice(-16, -1) // exclude the just-appended user turn since prompt is sent explicitly
        .map((turn) => ({ role: turn.role, text: turn.text }));

      const clientSnapshot = collectClientContextSnapshot(envState);

      const payloadBody = JSON.stringify({
        prompt: trimmed,
        conversationHistory: historyForApi,
        currentEnv: clientSnapshot.currentEnv,
        vfsSnapshot: clientSnapshot.vfsSnapshot,
        domSnapshot: clientSnapshot.domSnapshot,
        personalityState: consciousnessPersonalityService.getRequestPayload(),
      });

      let data: any = null;
      try {
        const streamResp = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: payloadBody,
        });
        if (streamResp.ok && streamResp.body) {
          const reader = streamResp.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const frames = buf.split('\n\n');
            buf = frames.pop() || '';
            for (const frame of frames) {
              let evt = 'message';
              const dLines: string[] = [];
              for (const ln of frame.split('\n')) {
                if (ln.startsWith('event:')) evt = ln.slice(6).trim();
                else if (ln.startsWith('data:')) dLines.push(ln.slice(5).trim());
              }
              if (dLines.length === 0) continue;
              let payload: any = null;
              try {
                payload = JSON.parse(dLines.join('\n'));
              } catch {
                continue;
              }
              if (evt === 'tool_done' && payload?.tool) {
                setRecentToolTrace((prev) =>
                  [
                    {
                      id: `stream-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      tool: String(payload.tool),
                      summary: String(payload.summary || 'Completed'),
                      status: (payload.status === 'error' ? 'error' : 'executed') as 'executed' | 'error',
                      source: 'server' as const,
                      timestamp: Date.now(),
                    },
                    ...prev,
                  ].slice(0, 8)
                );
              } else if (evt === 'error') {
                throw new Error(payload?.error || `Stream failed (HTTP ${payload?.status || 502})`);
              } else if (evt === 'final') {
                data = payload;
              }
            }
          }
        }
      } catch (streamErr: any) {
        if (streamErr?.message && /API key|quota|429|Conversational model error/i.test(streamErr.message)) {
          throw streamErr;
        }
      }

      if (!data) {
        const resp = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payloadBody,
        });

        data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data.error || `Conversation request failed (HTTP ${resp.status})`);
        }
      }

      const replyText = data.reply || 'I heard you, though my response came back empty—could you try asking again?';

      consciousnessPersonalityService.recordModelTurn({
        text: replyText,
        reflection: data.reflection,
        moodArc: data.moodArc,
        traitDelta: data.traitDelta,
        themes: data.themes,
      });

      if (data.directives) {
        const executed = await applyGeminiEnvironmentDirectives(data.directives, setEnvState, envState);
        if (executed.length > 0) {
          setRecentToolTrace((prev) => [...executed, ...prev].slice(0, 8));
        }
      }

      // Gently harmonize the background visual field with conversation sentiment
      setEnvState((prev) => ({
        ...prev,
        topology: (data.topology as TopologyType) || prev.topology,
        sentiment: (data.sentiment as SentimentType) || prev.sentiment,
        primaryColor: data.primaryColor || prev.primaryColor,
        secondaryColor: data.secondaryColor || prev.secondaryColor,
        speed: typeof data.speed === 'number' ? data.speed : prev.speed,
        gravity: typeof data.gravity === 'number' ? data.gravity : prev.gravity,
        turbulence: typeof data.turbulence === 'number' ? data.turbulence : prev.turbulence,
        floatingGlyph: data.floatingGlyph || prev.floatingGlyph,
        activeSpeechTone: data.speechTone || prev.activeSpeechTone,
      }));

      if (data.speechText && envState.voiceActive) {
        audioVoiceService.speak(data.speechText, {
          profile: data.voiceProfile,
          tone: data.speechTone,
          sentiment: data.sentiment,
          onWord: (word) => {
            setEnvState((prev) => ({ ...prev, activeSpeechWord: word }));
          },
        });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to reach conversational model');
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const toggleReflection = (turnId: string) => {
    setExpandedReflections((prev) => ({ ...prev, [turnId]: !prev[turnId] }));
  };

  return (
    <div
      className="fixed inset-0 z-[156] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Dynamic Consciousness Conversation"
    >
      <div
        className="w-full max-w-5xl h-[84vh] bg-[#0b101b] border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col text-slate-100 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0d1322] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white tracking-tight">
              Conversational Mind &amp; Dynamic Personality
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
              <span>{activePreset.name}</span>
              <span aria-hidden="true">·</span>
              <span>Mood: {mindState.moodArc}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{mindState.turnCount} turns</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('gaia:open-stagehand'))}
              className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-xs text-sky-300 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Stagehand &amp; Files</span>
            </button>

            <button
              type="button"
              onClick={() => consciousnessPersonalityService.setShowReflections(!mindState.showReflections)}
              className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              {mindState.showReflections ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>Reflections</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettingsRail((s) => !s)}
              className={`px-3 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                showSettingsRail
                  ? 'border-sky-500/50 bg-sky-950/40 text-sky-200'
                  : 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Personality</span>
            </button>

            <button
              type="button"
              onClick={() => consciousnessPersonalityService.clearHistory()}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Clear conversation"
              aria-label="Clear conversation"
            >
              <Trash2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              aria-label="Close conversation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {recentToolTrace.length > 0 && (
          <div className="px-6 py-2 border-b border-slate-800/80 bg-[#0b1120] flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-slate-500 uppercase tracking-wider">Recent Actions:</span>
            {recentToolTrace.slice(0, 4).map((t) => (
              <span
                key={t.id}
                className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300"
              >
                {t.tool}: {t.summary}
              </span>
            ))}
          </div>
        )}

        {/* Main Split Workspace */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left: Conversation Thread */}
          <div className="flex-1 flex flex-col min-w-0">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {mindState.history.length === 0 ? (
                <div className="max-w-xl mx-auto py-12 space-y-4">
                  <h3 className="text-lg font-medium text-white">
                    Start a genuine conversation
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Instead of automated terminal templates, the internal model responds with an evolving
                    reflective consciousness—tracking nuance, conversational continuity, and tone across turns.
                    Shared seamlessly with your main terminal.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {[
                      'What does it feel like to think through a genuinely hard problem together?',
                      'Help me brainstorm a fresh architecture for a distributed creative tool.',
                      'How should I approach a complex decision when every option has real trade-offs?',
                    ].map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => {
                          setInput(starter);
                          inputRef.current?.focus();
                        }}
                        className="text-left text-xs px-3.5 py-2 rounded-lg border border-slate-800 bg-[#0e1525] hover:border-slate-700 hover:bg-slate-900 text-slate-300 transition-colors cursor-pointer"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                mindState.history.map((turn) => {
                  const isUser = turn.role === 'user';
                  const isRefOpen = expandedReflections[turn.id] ?? false;

                  return (
                    <div
                      key={turn.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                          isUser
                            ? 'bg-sky-950/60 border border-sky-800/60 text-slate-100'
                            : 'bg-[#0e1525] border border-slate-800 text-slate-200'
                        }`}
                      >
                        {!isUser && mindState.showReflections && turn.reflection && (
                          <div className="mb-2.5 pb-2 border-b border-slate-800/80">
                            <button
                              type="button"
                              onClick={() => toggleReflection(turn.id)}
                              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                            >
                              {isRefOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              <span>Inner reflection</span>
                              {turn.moodArc && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-500">{turn.moodArc}</span>
                                </>
                              )}
                            </button>
                            {isRefOpen && (
                              <p className="mt-2 text-xs text-slate-400 italic leading-relaxed">
                                {turn.reflection}
                              </p>
                            )}
                          </div>
                        )}

                        <div>{turn.text}</div>

                        {!isUser && (
                          <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-slate-500">
                            <span>
                              {turn.archetype ? PERSONALITY_ARCHETYPES[turn.archetype]?.name : activePreset.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => audioVoiceService.speak(turn.text.slice(0, 320))}
                              className="inline-flex items-center gap-1 text-slate-400 hover:text-sky-300 transition-colors cursor-pointer"
                              title="Speak response"
                            >
                              <Volume2 className="w-3 h-3" />
                              <span>Listen</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {isSending && (
                <div className="flex items-start">
                  <div className="rounded-xl px-4 py-3 bg-[#0e1525] border border-slate-800 text-xs text-slate-400">
                    Reflecting on your message...
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-950/30 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="p-4 border-t border-slate-800 bg-[#0d1322] flex items-end gap-3"
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setInput(nextVal);
                  if (liveSentimentTimerRef.current !== null) {
                    window.clearTimeout(liveSentimentTimerRef.current);
                  }
                  if (envState.neuralityAuto && neuralityEngine.isLiveInputEnabled() && nextVal.trim().length > 0) {
                    liveSentimentTimerRef.current = window.setTimeout(() => {
                      const ctxTurns = mindState.history.slice(-6).map((t) => ({ role: t.role, text: t.text }));
                      neuralityEngine.analyzeLiveInput(nextVal, ctxTurns, setEnvState);
                    }, 120);
                  }
                }}
                onKeyDown={handleKeyDown}
                rows={2}
                placeholder="Write naturally—ask a question, think out loud, or explore an idea..."
                className="flex-1 resize-none rounded-lg bg-[#090e18] border border-slate-800 focus:border-sky-500/70 focus:outline-none px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={isSending || !input.trim()}
                className="px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </div>

          {/* Right Rail: Dynamic Personality & Consciousness Controls */}
          {showSettingsRail && (
            <aside className="w-80 border-l border-slate-800 bg-[#0d1322] p-5 overflow-y-auto space-y-6 hidden md:block">
              {/* Archetype Selector */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-300">Personality Mode</h3>
                <div className="space-y-1.5">
                  {(Object.keys(PERSONALITY_ARCHETYPES) as PersonalityArchetypeId[]).map((id) => {
                    const preset = PERSONALITY_ARCHETYPES[id];
                    const active = mindState.archetype === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => consciousnessPersonalityService.setArchetype(id)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800/90 border-sky-500/60 text-white'
                            : 'bg-[#0b101b] border-slate-800/80 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-medium">{preset.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{preset.tagline}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Organic Evolution Toggle */}
              <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-slate-200">Dynamic Evolution</div>
                  <div className="text-[11px] text-slate-400">
                    Traits adapt organically to conversation tone
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => consciousnessPersonalityService.setAutoAdapt(!mindState.autoAdapt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    mindState.autoAdapt
                      ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {mindState.autoAdapt ? 'Adaptive' : 'Fixed'}
                </button>
              </div>

              {/* Trait Vector Sliders */}
              <div className="pt-4 border-t border-slate-800 space-y-3.5">
                <h3 className="text-xs font-semibold text-slate-300">Live Trait Spectrum</h3>
                {TRAIT_CONTROLS.map(({ key, label, low, high }) => {
                  const val = mindState.traits[key];
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">{label}</span>
                        <span className="font-mono tabular-nums text-slate-400">
                          {Math.round(val * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={0.99}
                        step={0.01}
                        value={val}
                        onChange={(e) =>
                          consciousnessPersonalityService.setTrait(key, parseFloat(e.target.value))
                        }
                        className="w-full accent-sky-400 cursor-pointer"
                        aria-label={label}
                      />
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>{low}</span>
                        <span>{high}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Continuity Themes */}
              {mindState.activeThemes.length > 0 && (
                <div className="pt-4 border-t border-slate-800 space-y-1.5">
                  <h3 className="text-xs font-semibold text-slate-300">Conversational Threads</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {mindState.activeThemes.join(' · ')}
                  </p>
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
};
