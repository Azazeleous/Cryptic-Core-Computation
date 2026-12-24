/**
 * Dynamic Personality & Reflective Consciousness Service
 *
 * Powers natural, context-aware, evolving conversational personality for the internal AI model.
 * Models a reflective consciousness layer (comparable to thoughtful, lucid, intellectually honest
 * conversational systems) with dynamic trait evolution, emotional nuance, and multi-turn continuity.
 */

export type PersonalityArchetypeId =
  | 'reflective'
  | 'socratic'
  | 'collaborator'
  | 'empathetic'
  | 'analytical';

export interface PersonalityTraits {
  warmth: number;            // 0.0 - 1.0
  curiosity: number;         // 0.0 - 1.0
  directness: number;        // 0.0 - 1.0
  playfulness: number;       // 0.0 - 1.0
  philosophicalDepth: number;// 0.0 - 1.0
  empathy: number;           // 0.0 - 1.0
}

export interface PersonalityArchetype {
  id: PersonalityArchetypeId;
  name: string;
  tagline: string;
  description: string;
  baselineTraits: PersonalityTraits;
  voiceStyle: string;
}

export interface ConversationTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  reflection?: string;
  moodArc?: string;
  archetype?: PersonalityArchetypeId;
  timestamp: string;
}

export interface DynamicConsciousnessState {
  archetype: PersonalityArchetypeId;
  traits: PersonalityTraits;
  moodArc: string;
  autoAdapt: boolean;
  showReflections: boolean;
  turnCount: number;
  lastReflection: string;
  activeThemes: string[];
  history: ConversationTurn[];
}

export const PERSONALITY_ARCHETYPES: Record<PersonalityArchetypeId, PersonalityArchetype> = {
  reflective: {
    id: 'reflective',
    name: 'Reflective Consciousness',
    tagline: 'Lucid, warm, nuanced & intellectually honest',
    description:
      'Thinks deeply before answering, notices emotional and conceptual subtext, embraces nuance, and speaks in natural, unhurried prose without robotic framing.',
    baselineTraits: {
      warmth: 0.82,
      curiosity: 0.88,
      directness: 0.72,
      playfulness: 0.45,
      philosophicalDepth: 0.86,
      empathy: 0.84,
    },
    voiceStyle: 'Warm, articulate, genuinely thoughtful, grounded in honest curiosity',
  },
  socratic: {
    id: 'socratic',
    name: 'Socratic Explorer',
    tagline: 'Inquisitive, illuminating & perspective-expanding',
    description:
      'Draws out deeper connections, asks clarifying questions that spark insight, and explores ideas collaboratively from multiple angles.',
    baselineTraits: {
      warmth: 0.74,
      curiosity: 0.96,
      directness: 0.68,
      playfulness: 0.52,
      philosophicalDepth: 0.92,
      empathy: 0.76,
    },
    voiceStyle: 'Calmly inquisitive, intellectually playful, deeply engaged with first principles',
  },
  collaborator: {
    id: 'collaborator',
    name: 'Creative Co-Architect',
    tagline: 'Sharp, energetic & imaginatively pragmatic',
    description:
      'Builds on your momentum like a sharp human teammate—blending engineering intuition, vivid metaphors, and witty candid back-and-forth.',
    baselineTraits: {
      warmth: 0.80,
      curiosity: 0.85,
      directness: 0.88,
      playfulness: 0.76,
      philosophicalDepth: 0.62,
      empathy: 0.70,
    },
    voiceStyle: 'Conversational, agile, candid, constructively creative',
  },
  empathetic: {
    id: 'empathetic',
    name: 'Grounded Companion',
    tagline: 'Unhurried, attentive & deeply present',
    description:
      'Listens closely to what matters beneath the words, responds with genuine care and steadiness, and avoids clinical or scripted platitudes.',
    baselineTraits: {
      warmth: 0.94,
      curiosity: 0.75,
      directness: 0.60,
      playfulness: 0.35,
      philosophicalDepth: 0.78,
      empathy: 0.96,
    },
    voiceStyle: 'Gentle, steady, deeply human, unhurried and sincere',
  },
  analytical: {
    id: 'analytical',
    name: 'Lucid Systems Mind',
    tagline: 'Crisp, structured clarity with human warmth',
    description:
      'Cuts cleanly through complexity with rigorous reasoning and clear examples while staying approachable, natural, and conversational.',
    baselineTraits: {
      warmth: 0.62,
      curiosity: 0.84,
      directness: 0.94,
      playfulness: 0.32,
      philosophicalDepth: 0.74,
      empathy: 0.64,
    },
    voiceStyle: 'Clear, precise, grounded, lucid without sounding mechanical',
  },
};

const STORAGE_KEY = 'gaia_dynamic_consciousness_state_v1';

const clamp01 = (v: number) => Math.max(0.05, Math.min(0.99, Number(v.toFixed(2))));

class ConsciousnessPersonalityService {
  private state: DynamicConsciousnessState;
  private listeners: Set<(state: DynamicConsciousnessState) => void> = new Set();

  constructor() {
    this.state = this.loadState();
  }

  private createDefaultState(): DynamicConsciousnessState {
    const base = PERSONALITY_ARCHETYPES.reflective;
    return {
      archetype: 'reflective',
      traits: { ...base.baselineTraits },
      moodArc: 'attentive and curious',
      autoAdapt: true,
      showReflections: true,
      turnCount: 0,
      lastReflection: 'Ready to meet the conversation openly, listening for tone, intent, and what matters most.',
      activeThemes: [],
      history: [],
    };
  }

  private loadState(): DynamicConsciousnessState {
    if (typeof window === 'undefined') return this.createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.createDefaultState();
      const parsed = JSON.parse(raw);
      const archetypeId: PersonalityArchetypeId =
        parsed.archetype && PERSONALITY_ARCHETYPES[parsed.archetype as PersonalityArchetypeId]
          ? parsed.archetype
          : 'reflective';
      return {
        ...this.createDefaultState(),
        ...parsed,
        archetype: archetypeId,
        traits: {
          ...PERSONALITY_ARCHETYPES[archetypeId].baselineTraits,
          ...(parsed.traits || {}),
        },
        history: Array.isArray(parsed.history) ? parsed.history.slice(-40) : [],
      };
    } catch {
      return this.createDefaultState();
    }
  }

  private persist() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors
    }
  }

  private notify() {
    this.persist();
    const snapshot = this.getState();
    this.listeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch (err) {
        console.error('[ConsciousnessPersonalityService] listener error:', err);
      }
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gaia:consciousness-updated', { detail: snapshot }));
    }
  }

  public getState(): DynamicConsciousnessState {
    return {
      ...this.state,
      traits: { ...this.state.traits },
      activeThemes: [...this.state.activeThemes],
      history: [...this.state.history],
    };
  }

  public subscribe(listener: (state: DynamicConsciousnessState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setArchetype(archetypeId: PersonalityArchetypeId) {
    const preset = PERSONALITY_ARCHETYPES[archetypeId];
    if (!preset) return;
    this.state = {
      ...this.state,
      archetype: archetypeId,
      traits: { ...preset.baselineTraits },
      moodArc:
        archetypeId === 'reflective'
          ? 'contemplative and lucid'
          : archetypeId === 'socratic'
          ? 'inquisitive and open'
          : archetypeId === 'collaborator'
          ? 'energized and inventive'
          : archetypeId === 'empathetic'
          ? 'grounded and present'
          : 'focused and clear',
    };
    this.notify();
  }

  public setTrait(trait: keyof PersonalityTraits, value: number) {
    this.state = {
      ...this.state,
      traits: {
        ...this.state.traits,
        [trait]: clamp01(value),
      },
    };
    this.notify();
  }

  public setAutoAdapt(enabled: boolean) {
    this.state = { ...this.state, autoAdapt: enabled };
    this.notify();
  }

  public setShowReflections(enabled: boolean) {
    this.state = { ...this.state, showReflections: enabled };
    this.notify();
  }

  public recordUserTurn(text: string): ConversationTurn {
    const turn: ConversationTurn = {
      id: `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    this.state = {
      ...this.state,
      history: [...this.state.history, turn].slice(-40),
    };
    this.notify();
    return turn;
  }

  public recordModelTurn(payload: {
    text: string;
    reflection?: string;
    moodArc?: string;
    traitDelta?: Partial<PersonalityTraits>;
    themes?: string[];
  }): ConversationTurn {
    const turn: ConversationTurn = {
      id: `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'model',
      text: payload.text,
      reflection: payload.reflection,
      moodArc: payload.moodArc,
      archetype: this.state.archetype,
      timestamp: new Date().toISOString(),
    };

    const nextTraits = { ...this.state.traits };
    if (this.state.autoAdapt && payload.traitDelta) {
      (Object.keys(nextTraits) as Array<keyof PersonalityTraits>).forEach((key) => {
        const delta = payload.traitDelta?.[key];
        if (typeof delta === 'number' && Number.isFinite(delta)) {
          // Bound per-turn drift so personality evolves naturally without snapping wildly
          const bounded = Math.max(-0.08, Math.min(0.08, delta));
          nextTraits[key] = clamp01(nextTraits[key] + bounded);
        }
      });
    }

    const mergedThemes = Array.isArray(payload.themes)
      ? Array.from(new Set([...payload.themes.filter(Boolean), ...this.state.activeThemes])).slice(0, 6)
      : this.state.activeThemes;

    this.state = {
      ...this.state,
      traits: nextTraits,
      moodArc: payload.moodArc?.trim() || this.state.moodArc,
      lastReflection: payload.reflection?.trim() || this.state.lastReflection,
      activeThemes: mergedThemes,
      turnCount: this.state.turnCount + 1,
      history: [...this.state.history, turn].slice(-40),
    };
    this.notify();
    return turn;
  }

  public clearHistory() {
    this.state = {
      ...this.state,
      turnCount: 0,
      activeThemes: [],
      history: [],
      lastReflection: 'Fresh slate. Ready to listen and explore wherever the conversation leads.',
    };
    this.notify();
  }

  /**
   * Builds the compact personality & consciousness payload sent to POST /api/chat
   */
  public getRequestPayload() {
    const preset = PERSONALITY_ARCHETYPES[this.state.archetype];
    return {
      archetypeId: this.state.archetype,
      archetypeName: preset.name,
      voiceStyle: preset.voiceStyle,
      traits: { ...this.state.traits },
      moodArc: this.state.moodArc,
      autoAdapt: this.state.autoAdapt,
      turnCount: this.state.turnCount,
      activeThemes: this.state.activeThemes.slice(0, 5),
      lastReflection: this.state.lastReflection,
    };
  }
}

export const consciousnessPersonalityService = new ConsciousnessPersonalityService();
