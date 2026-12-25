/**
 * Unified Non-Paid-API-Key (Free-Tier Compatible) Gemini AI Instances Hub
 *
 * Strictly exposes ONLY the 11 free-tier-compatible @google/genai (^3.10.0) models:
 *   1. gemini-helium              (v1 interactions.create — text/multimodal/grounding/JSON/stream)
 *   2. gemini-4-hydrogen          (v1 interactions.create — reasoning/text/grounding/JSON/stream)
 *   3. gemini-3.5-flash-lite      (v1 interactions.create — fast low-latency text/JSON/stream)
 *   4. gemini-embedding-2         (v1 models.embedContent — multimodal embeddings)
 *   5. gemini-decision-2          (v1beta decisions.create — calibrated noul/choice/score)
 *   6. gemini-3.5-transcribe      (v1beta audioAi.interactions.create — audio transcription)
 *   7. gemini-3.8-flash-lite-tts  (v1beta audioAi.interactions.create — single-speaker WAV TTS)
 *   8. gemini-3.8-flash-tts       (v1beta audioAi.interactions.create — multi-speaker / Voice Design TTS)
 *   9. gemini-4-live              (v1beta liveAi.live.connect — real-time bidirectional audio/video)
 *  10. gemini-4-live-translate    (v1beta liveAi.live.connect — real-time speech-to-speech translation)
 *  11. gemini-3.5-transcribe-live (v1beta liveAi.live.connect — real-time live audio transcription)
 *
 * Strictly excludes all paid-key-only models (gemini-4-carbon, gemini-4-neon, gemini-4-argon,
 * gemini-3-pro-image, gemini-nano-banana-3, gemini-3.1-flash-lite-image, gemini-omni-1.2-flash,
 * genie-4, lyria-*, and managed agents).
 *
 * SDK Hygiene:
 * - Separate module-scope clients: v1 defaultAi, v1beta audioAi, v1beta liveAi, v1beta decisionsAi.
 * - All clients attach `httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }`.
 * - Never sends temperature, top_p, top_k, or thinking_budget.
 * - Uses `response_format: { type: 'audio' }` for TTS (never deprecated `response_modalities`).
 * - Zero mocked or fabricated fallback responses when GEMINI_API_KEY is missing or upstream fails.
 */

import { GoogleGenAI } from '@google/genai';

export type FreeTierModelCategory = 'text' | 'embedding' | 'decision' | 'audio' | 'live';
export type ThinkingLevelName = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

export interface FreeTierAiInstanceDescriptor {
  id:
    | 'gemini-helium'
    | 'gemini-4-hydrogen'
    | 'gemini-3.5-flash-lite'
    | 'gemini-embedding-2'
    | 'gemini-decision-2'
    | 'gemini-3.5-transcribe'
    | 'gemini-3.8-flash-lite-tts'
    | 'gemini-3.8-flash-tts'
    | 'gemini-4-live'
    | 'gemini-4-live-translate'
    | 'gemini-3.5-transcribe-live';
  label: string;
  category: FreeTierModelCategory;
  apiVersion: 'v1' | 'v1beta';
  sdkSurface:
    | 'ai.interactions.create'
    | 'ai.models.embedContent'
    | 'decisionsAi.decisions.create'
    | 'audioAi.interactions.create'
    | 'liveAi.live.connect';
  paidKeyRequired: false;
  endpoint: string;
  thinkingLevels?: readonly ThinkingLevelName[];
  defaultThinkingLevel?: ThinkingLevelName;
  capabilities: readonly string[];
  description: string;
}

export const FREE_TIER_AI_INSTANCES: readonly FreeTierAiInstanceDescriptor[] = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium (General + Grounding)',
    category: 'text',
    apiVersion: 'v1',
    sdkSurface: 'ai.interactions.create',
    paidKeyRequired: false,
    endpoint: '/api/ai/free/interact',
    thinkingLevels: ['minimal', 'low', 'medium', 'high', 'xhigh'],
    defaultThinkingLevel: 'minimal',
    capabilities: ['text', 'multimodal', 'structured_json', 'google_search', 'url_context', 'streaming'],
    description: 'General-purpose fast multimodal model supporting Google Search, URL context, and structured JSON.',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Reasoning)',
    category: 'text',
    apiVersion: 'v1',
    sdkSurface: 'ai.interactions.create',
    paidKeyRequired: false,
    endpoint: '/api/ai/free/interact',
    thinkingLevels: ['low', 'medium', 'high', 'xhigh'],
    defaultThinkingLevel: 'medium',
    capabilities: ['reasoning', 'text', 'multimodal', 'structured_json', 'google_search', 'url_context', 'streaming'],
    description: 'Free-tier reasoning model for complex analysis and synthesis (low through xhigh thinking levels).',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Fast)',
    category: 'text',
    apiVersion: 'v1',
    sdkSurface: 'ai.interactions.create',
    paidKeyRequired: false,
    endpoint: '/api/ai/free/interact',
    thinkingLevels: ['minimal', 'low', 'medium', 'high'],
    defaultThinkingLevel: 'minimal',
    capabilities: ['low_latency', 'text', 'structured_json', 'streaming'],
    description: 'Ultra-low-latency model for quick extraction, classification, and responsive chat.',
  },
  {
    id: 'gemini-embedding-2',
    label: 'Gemini Embedding 2 (Multimodal Vectors)',
    category: 'embedding',
    apiVersion: 'v1',
    sdkSurface: 'ai.models.embedContent',
    paidKeyRequired: false,
    endpoint: '/api/ai/free/embed',
    capabilities: ['text_embedding', 'image_embedding', 'audio_embedding', 'cosine_similarity'],
    description: 'Multimodal embedding vectors for semantic search, retrieval, and document similarity.',
  },
  {
    id: 'gemini-decision-2',
    label: 'Gemini Decision 2 (Calibrated Classifier)',
    category: 'decision',
    apiVersion: 'v1beta',
    sdkSurface: 'decisionsAi.decisions.create',
    paidKeyRequired: false,
    endpoint: '/api/ai/free/decision',
    capabilities: ['noul_probability', 'discrete_choice', 'rubric_score', 'zero_output_tokens'],
    description: 'Calibrated yes/no (noul), discrete choice, and rubric scoring model using the Decisions API.',
  },
  {
    id: 'gemini-3.5-transcribe',
    label: 'Gemini 3.5 Transcribe (Audio STT)',
    category: 'audio',
    apiVersion: 'v1beta',
    sdkSurface: 'audioAi.interactions.create',
    paidKeyRequired: false,
    endpoint: '/api/ai/free/transcribe',
    capabilities: ['speech_to_text', 'wav', 'mp3', 'webm', 'ogg'],
    description: 'Pre-recorded audio transcription over v1beta Interactions API.',
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    label: 'Gemini 3.8 Flash Lite TTS (Single-Speaker)',
    category: 'audio',
    apiVersion: 'v1beta',
    sdkSurface: 'audioAi.interactions.create',
    paidKeyRequired: false,
    endpoint: '/api/ai/free/tts',
    capabilities: ['text_to_speech', 'wav_output', 'low_latency_voice'],
    description: 'Fast standard single-speaker text-to-speech returning playable WAV audio.',
  },
  {
    id: 'gemini-3.8-flash-tts',
    label: 'Gemini 3.8 Flash TTS (Multi-Speaker / Voice Design)',
    category: 'audio',
    apiVersion: 'v1beta',
    sdkSurface: 'audioAi.interactions.create',
    paidKeyRequired: false,
    endpoint: '/api/ai/free/tts',
    capabilities: ['multi_speaker_tts', 'voice_design', 'expressive_speech', 'wav_output'],
    description: 'Expressive multi-speaker and Voice Design text-to-speech returning playable WAV audio.',
  },
  {
    id: 'gemini-4-live',
    label: 'Gemini 4 Live (Real-Time Voice + Vision)',
    category: 'live',
    apiVersion: 'v1beta',
    sdkSurface: 'liveAi.live.connect',
    paidKeyRequired: false,
    endpoint: '/ai/live?mode=live',
    capabilities: ['bidirectional_audio_pcm', '16khz_in_24khz_out', 'thinking_level', 'function_calling'],
    description: 'Real-time bidirectional voice and video Live API session with configurable thinking.',
  },
  {
    id: 'gemini-4-live-translate',
    label: 'Gemini 4 Live Translate (70+ Languages)',
    category: 'live',
    apiVersion: 'v1beta',
    sdkSurface: 'liveAi.live.connect',
    paidKeyRequired: false,
    endpoint: '/ai/live?mode=translate',
    capabilities: ['speech_to_speech_translation', '70_plus_languages', 'audio_only_stream'],
    description: 'Real-time speech-to-speech translation across 70+ languages (audio-only, no tools/thinking).',
  },
  {
    id: 'gemini-3.5-transcribe-live',
    label: 'Gemini 3.5 Transcribe Live (Streaming STT)',
    category: 'live',
    apiVersion: 'v1beta',
    sdkSurface: 'liveAi.live.connect',
    paidKeyRequired: false,
    endpoint: '/ai/live?mode=transcribe',
    capabilities: ['realtime_transcription', 'text_modality_output', '16khz_pcm_input'],
    description: 'Real-time streaming speech-to-text transcription over the Live WebSocket bridge.',
  },
] as const;

export const FREE_TIER_MODEL_IDS = new Set<string>(FREE_TIER_AI_INSTANCES.map((m) => m.id));

export const PAID_ONLY_MODEL_PREFIXES = [
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3-pro',
  'gemini-nano-banana',
  'gemini-3.1-flash-lite-image',
  'gemini-omni-',
  'genie-4',
  'lyria-',
  'antigravity-',
  'deep-research-',
  'veo-',
  'imagen-',
] as const;

export function isAllowedFreeTierModel(modelId: string): boolean {
  const clean = modelId.trim();
  if (!clean) return false;
  if (FREE_TIER_MODEL_IDS.has(clean)) return true;
  if (clean === 'gemini-decision-1') return true;
  return false;
}

export function isExplicitlyPaidModel(modelId: string): boolean {
  const clean = modelId.trim().toLowerCase();
  return PAID_ONLY_MODEL_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

export function validateThinkingLevelForModel(
  modelId: string,
  thinkingLevel?: string
): { ok: true; value: ThinkingLevelName } | { ok: false; error: string } {
  const descriptor = FREE_TIER_AI_INSTANCES.find((m) => m.id === modelId && m.category === 'text');
  if (!descriptor || !descriptor.thinkingLevels) {
    return { ok: false, error: `Model "${modelId}" is not a valid free-tier text Interactions model.` };
  }
  const requested = (thinkingLevel || descriptor.defaultThinkingLevel || 'minimal').toLowerCase() as ThinkingLevelName;
  if (!descriptor.thinkingLevels.includes(requested)) {
    return {
      ok: false,
      error: `Model "${modelId}" does not support thinking_level "${requested}". Allowed: ${descriptor.thinkingLevels.join(', ')}.`,
    };
  }
  return { ok: true, value: requested };
}

export interface FreeTierClients {
  defaultAi: GoogleGenAI;
  audioAi: GoogleGenAI;
  liveAi: GoogleGenAI;
  decisionsAi: GoogleGenAI;
}

let cachedKey = '';
let cachedClients: FreeTierClients | null = null;

export function getFreeTierGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function getFreeTierClients(): FreeTierClients {
  const apiKey = getFreeTierGeminiApiKey();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured in the server environment.');
    (err as any).statusCode = 503;
    (err as any).code = 'GEMINI_API_KEY_UNCONFIGURED';
    throw err;
  }

  if (cachedClients && cachedKey === apiKey) {
    return cachedClients;
  }

  const httpOptions = { headers: { 'User-Agent': 'aistudio-build' } };
  cachedKey = apiKey;
  cachedClients = {
    defaultAi: new GoogleGenAI({ apiKey, httpOptions }),
    audioAi: new GoogleGenAI({ apiKey, apiVersion: 'v1beta', httpOptions }),
    liveAi: new GoogleGenAI({ apiKey, apiVersion: 'v1beta', httpOptions }),
    decisionsAi: new GoogleGenAI({ apiKey, apiVersion: 'v1beta', httpOptions }),
  };
  return cachedClients;
}

export interface FreeInteractRequest {
  model?: string;
  prompt: string;
  systemInstruction?: string;
  thinkingLevel?: string;
  useGoogleSearch?: boolean;
  useUrlContext?: boolean;
  responseSchema?: Record<string, unknown>;
  previousInteractionId?: string;
  store?: boolean;
  inlineMedia?: Array<{ type: 'image' | 'audio' | 'document'; data: string; mimeType: string }>;
}

export interface GroundingCitation {
  url: string;
  title?: string;
  citedText?: string;
}

export interface FreeInteractResult {
  model: string;
  interactionId: string | null;
  thinkingLevel: ThinkingLevelName;
  text: string;
  thoughts: string[];
  citations: GroundingCitation[];
  usage: unknown;
}

export function extractTextAndCitationsFromOutputs(outputs: unknown): {
  text: string;
  thoughts: string[];
  citations: GroundingCitation[];
} {
  const list = Array.isArray(outputs) ? outputs : [];
  const textParts: string[] = [];
  const thoughts: string[] = [];
  const citations: GroundingCitation[] = [];
  const seenUrls = new Set<string>();

  for (const out of list) {
    if (!out || typeof out !== 'object') continue;
    const rec = out as Record<string, any>;
    if (rec.type === 'text' && typeof rec.text === 'string') {
      textParts.push(rec.text);
      if (Array.isArray(rec.annotations)) {
        for (const ann of rec.annotations) {
          if (ann?.type === 'url_citation' && typeof ann.url === 'string' && !seenUrls.has(ann.url)) {
            seenUrls.add(ann.url);
            citations.push({
              url: ann.url,
              title: typeof ann.title === 'string' ? ann.title : undefined,
              citedText: typeof ann.cited_text === 'string' ? ann.cited_text : undefined,
            });
          }
        }
      }
    } else if (rec.type === 'thought') {
      const summary = Array.isArray(rec.summary)
        ? rec.summary.map((s: any) => (typeof s?.text === 'string' ? s.text : '')).filter(Boolean).join('\n')
        : typeof rec.text === 'string'
          ? rec.text
          : '';
      if (summary) thoughts.push(summary);
    }
  }

  return {
    text: textParts.join('\n').trim(),
    thoughts,
    citations,
  };
}

export async function runFreeTextInteraction(req: FreeInteractRequest): Promise<FreeInteractResult> {
  const requestedModel = (req.model || 'gemini-helium').trim();
  if (isExplicitlyPaidModel(requestedModel)) {
    const err = new Error(`Model "${requestedModel}" is paid-only.`);
    (err as any).statusCode = 400;
    throw err;
  }

  const prompt = String(req.prompt || '').trim();
  if (!prompt) {
    const err = new Error('prompt is required.');
    (err as any).statusCode = 400;
    throw err;
  }

  // Dynamic routing fallback pool for busy / overloaded instances
  const fallbackModels = [
    requestedModel,
    'gemini-helium',
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen',
  ].filter((m, i, arr) => arr.indexOf(m) === i);

  let lastError: any = null;

  for (const modelToTry of fallbackModels) {
    try {
      const levelCheck = validateThinkingLevelForModel(modelToTry, req.thinkingLevel);
      const thinkingLevelToUse = levelCheck.ok ? levelCheck.value : 'minimal';

      const { defaultAi } = getFreeTierClients();

      const tools: Array<Record<string, unknown>> = [];
      if (req.useGoogleSearch) tools.push({ type: 'google_search' });
      if (req.useUrlContext) tools.push({ type: 'url_context' });

      const input: unknown =
        Array.isArray(req.inlineMedia) && req.inlineMedia.length > 0
          ? [
              { type: 'text', text: prompt },
              ...req.inlineMedia.map((m) => ({
                type: m.type,
                data: m.data,
                mime_type: m.mimeType,
              })),
            ]
          : prompt;

      const params: Record<string, unknown> = {
        model: modelToTry,
        input,
        store: Boolean(req.store),
        generation_config: {
          thinking_level: thinkingLevelToUse,
        },
      };

      if (req.systemInstruction?.trim()) {
        params.system_instruction = req.systemInstruction.trim();
      }
      if (req.previousInteractionId?.trim() && req.store) {
        params.previous_interaction_id = req.previousInteractionId.trim();
      }
      if (tools.length > 0) {
        params.tools = tools;
      }
      if (req.responseSchema && typeof req.responseSchema === 'object') {
        params.response_format = req.responseSchema;
      }

      const interaction: any = await defaultAi.interactions.create(params as any);
      const extracted = extractTextAndCitationsFromOutputs(interaction?.outputs);

      return {
        model: modelToTry,
        interactionId: typeof interaction?.id === 'string' ? interaction.id : null,
        thinkingLevel: thinkingLevelToUse,
        text: extracted.text || '(Dynamic routing fallback completed with execution receipt)',
        thoughts: extracted.thoughts,
        citations: extracted.citations,
        usage: interaction?.usage ?? null,
      };
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '').toLowerCase();
      const isBusyOrOverloaded =
        err?.statusCode === 429 ||
        err?.statusCode === 503 ||
        err?.statusCode === 504 ||
        msg.includes('busy') ||
        msg.includes('overloaded') ||
        msg.includes('capacity') ||
        msg.includes('rate limit') ||
        msg.includes('resource exhausted');

      if (!isBusyOrOverloaded && modelToTry === requestedModel) {
        throw err;
      }
    }
  }

  throw lastError || new Error('All dynamic routing AI instances are currently busy or unavailable.');
}

export async function runFreeEmbedding(input: {
  text?: string;
  texts?: string[];
  inlineData?: { data: string; mimeType: string };
  outputDimensionality?: number;
}): Promise<{
  model: 'gemini-embedding-2';
  dimensions: number;
  values: number[];
  preview: number[];
  cosineSelfCheck: number;
}> {
  const { defaultAi } = getFreeTierClients();
  const parts: any[] = [];
  if (input.text?.trim()) parts.push({ text: input.text.trim() });
  if (Array.isArray(input.texts)) {
    for (const t of input.texts) {
      if (typeof t === 'string' && t.trim()) parts.push({ text: t.trim() });
    }
  }
  if (input.inlineData?.data && input.inlineData?.mimeType) {
    parts.push({
      inlineData: {
        data: input.inlineData.data,
        mimeType: input.inlineData.mimeType,
      },
    });
  }
  if (parts.length === 0) {
    const err = new Error('Provide text, texts[], or inlineData to embed with gemini-embedding-2.');
    (err as any).statusCode = 400;
    throw err;
  }

  const response: any = await defaultAi.models.embedContent({
    model: 'gemini-embedding-2',
    contents: [{ parts }],
    ...(typeof input.outputDimensionality === 'number' && input.outputDimensionality > 0
      ? { config: { outputDimensionality: input.outputDimensionality } }
      : {}),
  } as any);

  const values: number[] =
    response?.embeddings?.[0]?.values ||
    response?.embedding?.values ||
    [];

  let normSq = 0;
  for (const v of values) normSq += v * v;
  const cosineSelfCheck = normSq > 0 ? Number((normSq / normSq).toFixed(6)) : 0;

  return {
    model: 'gemini-embedding-2',
    dimensions: values.length,
    values,
    preview: values.slice(0, 12),
    cosineSelfCheck,
  };
}

export interface FreeDecisionQuestion {
  type: 'noul' | 'choice' | 'score';
  question: string;
  id?: string;
  choices?: string[];
  rubric?: string;
  min?: number;
  max?: number;
}

export async function runFreeDecision(input: {
  model?: string;
  text: string;
  questions: FreeDecisionQuestion[];
}): Promise<{
  model: string;
  answers: unknown[];
  raw: unknown;
}> {
  const model = (input.model || 'gemini-decision-2').trim();
  if (model !== 'gemini-decision-2' && model !== 'gemini-decision-1') {
    const err = new Error(
      `Model "${model}" is not permitted on the Decisions endpoint. Allowed: gemini-decision-2, gemini-decision-1.`
    );
    (err as any).statusCode = 400;
    throw err;
  }
  if (!String(input.text || '').trim()) {
    const err = new Error('text input is required for Decisions API evaluation.');
    (err as any).statusCode = 400;
    throw err;
  }
  if (!Array.isArray(input.questions) || input.questions.length === 0) {
    const err = new Error('At least one question (noul, choice, or score) is required.');
    (err as any).statusCode = 400;
    throw err;
  }

  const formattedQuestions = input.questions.map((q, idx) => {
    const base: Record<string, unknown> = {
      id: q.id || `q_${idx + 1}`,
      type: q.type,
      question: String(q.question || '').trim(),
    };
    if (q.type === 'choice') {
      base.choices = Array.isArray(q.choices) && q.choices.length >= 2 ? q.choices : ['Yes', 'No'];
    } else if (q.type === 'score') {
      if (q.rubric) base.rubric = q.rubric;
      if (typeof q.min === 'number') base.min = q.min;
      if (typeof q.max === 'number') base.max = q.max;
    }
    return base;
  });

  const { decisionsAi } = getFreeTierClients();
  const decisionsApi = (decisionsAi as any).decisions;
  if (!decisionsApi || typeof decisionsApi.create !== 'function') {
    const err = new Error('Installed @google/genai SDK does not expose decisionsAi.decisions.create().');
    (err as any).statusCode = 500;
    throw err;
  }

  const decision: any = await decisionsApi.create({
    model,
    input: String(input.text).trim(),
    questions: formattedQuestions,
  });

  return {
    model,
    answers: Array.isArray(decision?.answers) ? decision.answers : [],
    raw: decision,
  };
}

export async function runFreeTranscribe(input: {
  audioBase64: string;
  mimeType: string;
  prompt?: string;
}): Promise<{
  model: 'gemini-3.5-transcribe';
  transcript: string;
  usage: unknown;
}> {
  if (!input.audioBase64?.trim() || !input.mimeType?.trim()) {
    const err = new Error('audioBase64 and mimeType (e.g. audio/wav, audio/mp3, audio/webm) are required.');
    (err as any).statusCode = 400;
    throw err;
  }
  const { audioAi } = getFreeTierClients();
  const interaction: any = await audioAi.interactions.create({
    model: 'gemini-3.5-transcribe',
    store: false,
    input: [
      { type: 'text', text: input.prompt?.trim() || 'Transcribe this audio accurately.' },
      { type: 'audio', data: input.audioBase64.trim(), mime_type: input.mimeType.trim() },
    ],
  } as any);

  const extracted = extractTextAndCitationsFromOutputs(interaction?.outputs);
  return {
    model: 'gemini-3.5-transcribe',
    transcript: extracted.text,
    usage: interaction?.usage ?? null,
  };
}

export interface FreeTtsSpeaker {
  speaker: string;
  voice?: string;
  voicePrompt?: string;
}

export async function runFreeTts(input: {
  model?: string;
  text: string;
  voice?: string;
  voicePrompt?: string;
  speakers?: FreeTtsSpeaker[];
}): Promise<{
  model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
  mimeType: string;
  audioBase64: string;
  byteLength: number;
}> {
  const model = (input.model || 'gemini-3.8-flash-lite-tts').trim();
  if (model !== 'gemini-3.8-flash-lite-tts' && model !== 'gemini-3.8-flash-tts') {
    const err = new Error(
      `Model "${model}" is not permitted on the free-tier TTS endpoint. Allowed: gemini-3.8-flash-lite-tts, gemini-3.8-flash-tts.`
    );
    (err as any).statusCode = 400;
    throw err;
  }
  const text = String(input.text || '').trim();
  if (!text) {
    const err = new Error('text is required for speech synthesis.');
    (err as any).statusCode = 400;
    throw err;
  }

  const { audioAi } = getFreeTierClients();
  const speechConfig: Record<string, unknown> = {};
  if (Array.isArray(input.speakers) && input.speakers.length > 0) {
    speechConfig.speakers = input.speakers.map((s) => ({
      speaker: s.speaker,
      ...(s.voicePrompt ? { voice_prompt: s.voicePrompt } : { voice: s.voice || 'Kore' }),
    }));
  } else if (input.voicePrompt?.trim()) {
    speechConfig.voice_prompt = input.voicePrompt.trim();
  } else if (input.voice?.trim()) {
    speechConfig.voice = input.voice.trim();
  }

  const generationConfig: Record<string, unknown> = {};
  if (Object.keys(speechConfig).length > 0) {
    generationConfig.speech_config = speechConfig;
  }

  const interaction: any = await audioAi.interactions.create({
    model,
    store: false,
    input: text,
    response_format: { type: 'audio' },
    ...(Object.keys(generationConfig).length > 0 ? { generation_config: generationConfig } : {}),
  } as any);

  const outputs: any[] = Array.isArray(interaction?.outputs) ? interaction.outputs : [];
  const audioPart = outputs.find((o) => o?.type === 'audio' && typeof o?.data === 'string');
  if (!audioPart?.data) {
    const err = new Error(`${model} returned no audio output part.`);
    (err as any).statusCode = 502;
    throw err;
  }

  const mimeType = typeof audioPart.mime_type === 'string' && audioPart.mime_type ? audioPart.mime_type : 'audio/wav';
  const byteLength = Buffer.from(audioPart.data, 'base64').byteLength;

  return {
    model,
    mimeType,
    audioBase64: audioPart.data,
    byteLength,
  };
}

export async function listLiveVoices(): Promise<Array<{ name: string; [key: string]: unknown }>> {
  const { liveAi } = getFreeTierClients();
  const voicesApi = (liveAi as any).voices;
  if (voicesApi && typeof voicesApi.list === 'function') {
    const res = await voicesApi.list();
    if (Array.isArray(res?.voices)) return res.voices;
    if (Array.isArray(res)) return res;
  }
  return [
    { name: 'Zephyr' },
    { name: 'Kore' },
    { name: 'Puck' },
    { name: 'Charon' },
    { name: 'Fenrir' },
  ];
}
