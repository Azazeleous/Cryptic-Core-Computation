/**
 * Command-Line Parser & AST Interpreter for the Terminal-Only Interface
 *
 * Tokenizes, parses, classifies, and resolves file-navigation commands,
 * system functions, pipelines, output redirections, and AI dialogue prompts
 * so all outputs can be directed into the centralized 100% visual background container.
 */

export type CommandDomainCategory =
  | 'file_navigation'
  | 'system_function'
  | 'ai_dialogue'
  | 'subsystem';

export interface CommandRedirection {
  mode: 'overwrite' | 'append';
  target: string;
}

export interface ParsedCommandStage {
  raw: string;
  command: string;
  canonicalCommand: string;
  executablePath?: string;
  args: string[];
  rawArgString: string;
  flags: string[];
  longFlags: Record<string, string | boolean>;
  category: CommandDomainCategory;
  redirect: CommandRedirection | null;
}

export interface ParsedCommandPipeline {
  raw: string;
  stages: ParsedCommandStage[];
  isPiped: boolean;
  primaryCategory: CommandDomainCategory;
}

export interface ParsedCommandSequence {
  raw: string;
  pipelines: ParsedCommandPipeline[];
}

const COMMAND_ALIASES: Record<string, string> = {
  dir: 'ls',
  cls: 'clear',
  read: 'cat',
  more: 'cat',
  less: 'cat',
  type: 'cat',
  del: 'rm',
  erase: 'rm',
  copy: 'cp',
  move: 'mv',
  rename: 'mv',
  chdir: 'cd',
  '?': 'help',
};

const FILE_NAVIGATION_COMMANDS = new Set([
  'ls',
  'll',
  'la',
  'cd',
  'pwd',
  'cat',
  'view',
  'head',
  'tail',
  'tree',
  'find',
  'grep',
  'touch',
  'mkdir',
  'rm',
  'cp',
  'mv',
  'write',
  'edit',
  'nano',
  'vim',
  'stat',
  'vfs',
  'preview',
  'zip',
  'unzip',
  'mountzip',
  'fs',
  'chmod',
]);

const SYSTEM_FUNCTION_COMMANDS = new Set([
  'help',
  'clear',
  'boot',
  'route',
  'router',
  'architecture',
  'date',
  'uptime',
  'whoami',
  'top',
  'theme',
  'render',
  'sentiment',
  'color',
  'gravity',
  'speed',
  'turbulence',
  'bloom',
  'burst',
  'calm',
  'shatter',
  'voice',
  'speak',
  'mic',
  'listen',
  'wakeword',
  '963',
  'ambient',
  'harmonic',
  'entropy',
  'resonance',
  'neurality',
  'heartbeat',
  'rgbled',
  'profile',
  'd3',
  'telemetry',
  'history',
  'dock',
  'opacity',
  'canvas',
  'chromevox',
  'contrast',
  'ui',
  'hud',
  'scroll',
  'inspect',
  'diagnostics',
  'auth',
  'login',
  'logout',
  'unlock',
  'echo',
  'search',
  'gsearch',
  'connectors',
  'connect',
  'workspace',
  'google',
  'gsuite',
  'gmail',
  'calendar',
  'contacts',
  'tasks',
  'docs',
  'sheets',
  'slides',
  'forms',
  'classroom',
  'hub',
  'nav',
  'features',
  'hidden',
  'mood',
  'affect',
  'context',
  'voicesync',
  'vsync',
  'vbridge',
  'outputsync',
  'gaianode',
  'aesss',
  'ledger',
  'stagehand',
  'envctl',
  'gh',
  'github',
  'repos',
  'evolution',
  'evolve',
  'showcase',
  'memory',
  'adopt',
  'framework',
  'bootstrap',
  'autocompile',
  'avatar',
  'humandroid',
  'embodiment',
  'sh',
  'bash',
  'source',
  'exec',
  'run',
  'lifecycle',
  'living',
  'pulse',
  'shed',
  'state',
  'resources',
  'emotion',
  'converse',
  'personality',
  'math',
  'quadratic',
  'hypercube',
  'mathematica',
  'openwrt',
  'gateway',
  'ssh',
  'netsec',
  'kali',
  'tailscale',
  'tunnel',
  'synapse',
  'sparsebundle',
  'sparse',
  'prime',
  'youtube',
  'music',
  'forge',
  'swarm',
  'satcom',
  'arbitrage',
  'voip',
  'mcp',
  'git',
  'singularity',
  'quine',
  'codex',
  'openai',
  'keys',
  'vault',
  'apikey',
  'diff',
  'merge',
  'consolidate',
  'selfeval',
  'eu-ai',
  'compliance-seal',
  'zk-proof',
  'merkle',
  'plugins',
  'drivers',
  'registry',
  'vgs',
  'atc',
  'logs',
  'transcribe',
  'voicelive',
  'live',
  'palette',
]);

const AI_DIALOGUE_COMMANDS = new Set(['gemini', 'ai', 'ask', 'ollama']);

export function classifyCommandCategory(canonicalCommand: string): CommandDomainCategory {
  if (FILE_NAVIGATION_COMMANDS.has(canonicalCommand)) return 'file_navigation';
  if (SYSTEM_FUNCTION_COMMANDS.has(canonicalCommand)) return 'system_function';
  if (AI_DIALOGUE_COMMANDS.has(canonicalCommand)) return 'ai_dialogue';
  return 'subsystem';
}

/**
 * Quote-aware shell tokenizer supporting single quotes, double quotes,
 * backslash escaping, pipes (`|`), command separators (`;`, `&&`), and redirection (`>`, `>>`).
 */
export function tokenizeCommandLine(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;

  const flush = () => {
    if (current.length > 0) {
      tokens.push(current);
      current = '';
    }
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }

    if (ch === '\\' && quote !== "'") {
      escaped = true;
      continue;
    }

    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (/\s/.test(ch)) {
      flush();
      continue;
    }

    // Two-character operators: >> and &&
    const next = input[i + 1];
    if ((ch === '>' && next === '>') || (ch === '&' && next === '&')) {
      flush();
      tokens.push(ch + next);
      i++;
      continue;
    }

    // Single-character structural operators: |, ;, >
    if (ch === '|' || ch === ';' || ch === '>') {
      flush();
      tokens.push(ch);
      continue;
    }

    current += ch;
  }

  flush();
  return tokens;
}

function splitTokensBy(tokens: string[], delimiters: string[]): string[][] {
  const groups: string[][] = [];
  let current: string[] = [];

  for (const tok of tokens) {
    if (delimiters.includes(tok)) {
      if (current.length > 0) {
        groups.push(current);
        current = [];
      }
    } else {
      current.push(tok);
    }
  }

  if (current.length > 0) {
    groups.push(current);
  }
  return groups;
}

function parseStageTokens(tokens: string[]): ParsedCommandStage {
  // Detect output redirection (`>` or `>>`) at the tail of a stage
  let redirect: CommandRedirection | null = null;
  const cleanTokens: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if ((tok === '>' || tok === '>>') && i + 1 < tokens.length) {
      redirect = {
        mode: tok === '>>' ? 'append' : 'overwrite',
        target: tokens[i + 1],
      };
      i++; // Skip target filename
    } else {
      cleanTokens.push(tok);
    }
  }

  // Allow leading environment variable assignments (e.g. MOOD=cosmic render galaxy)
  let tokenStart = 0;
  while (
    tokenStart + 1 < cleanTokens.length &&
    /^[A-Za-z_][A-Za-z0-9_]*=.*/.test(cleanTokens[tokenStart])
  ) {
    tokenStart++;
  }

  const rawCommandToken = cleanTokens[tokenStart] || '';
  const rawCommand = rawCommandToken.toLowerCase();
  const isBinPath = rawCommand.startsWith('/bin/') && rawCommand.length > 5;
  const isVfsScriptOrFeature =
    rawCommand.startsWith('./') ||
    rawCommand.endsWith('.sh') ||
    rawCommand.startsWith('/opt/features/') ||
    rawCommand.startsWith('/opt/tools/') ||
    rawCommand.startsWith('/usr/lib/ai/') ||
    rawCommand.startsWith('/root/scripts/') ||
    rawCommand.startsWith('scripts/');

  const normalizedHead = isBinPath ? rawCommand.slice('/bin/'.length) : rawCommand;
  const canonicalCommand = isVfsScriptOrFeature
    ? rawCommand
    : (COMMAND_ALIASES[normalizedHead] || normalizedHead);
  const executablePath = isBinPath || isVfsScriptOrFeature ? rawCommandToken : undefined;
  const rest = cleanTokens.slice(tokenStart + 1);

  const flags: string[] = [];
  const longFlags: Record<string, string | boolean> = {};
  const args: string[] = [];

  for (const tok of rest) {
    if (tok.startsWith('--') && tok.length > 2) {
      const eqIdx = tok.indexOf('=');
      if (eqIdx > -1) {
        longFlags[tok.slice(2, eqIdx)] = tok.slice(eqIdx + 1);
      } else {
        longFlags[tok.slice(2)] = true;
      }
    } else if (tok.startsWith('-') && tok.length > 1 && !/^-\d+(\.\d+)?$/.test(tok)) {
      for (let c = 1; c < tok.length; c++) {
        flags.push(tok[c]);
      }
    } else {
      args.push(tok);
    }
  }

  return {
    raw: cleanTokens.slice(tokenStart).join(' '),
    command: rawCommand,
    canonicalCommand,
    ...(executablePath ? { executablePath } : {}),
    args,
    rawArgString: rest.join(' '),
    flags,
    longFlags,
    category: isVfsScriptOrFeature ? 'system_function' : classifyCommandCategory(canonicalCommand),
    redirect,
  };
}

/**
 * Parses a full user command line into sequential pipelines and AST stages.
 */
export function parseCommandLine(rawInput: string): ParsedCommandSequence {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { raw: '', pipelines: [] };
  }

  const tokens = tokenizeCommandLine(trimmed);
  const sequenceGroups = splitTokensBy(tokens, [';', '&&']);

  const pipelines: ParsedCommandPipeline[] = sequenceGroups.map((seqTokens) => {
    const pipeGroups = splitTokensBy(seqTokens, ['|']);
    const stages = pipeGroups.map(parseStageTokens);
    return {
      raw: seqTokens.join(' '),
      stages,
      isPiped: stages.length > 1,
      primaryCategory: stages[0]?.category || 'system_function',
    };
  });

  return {
    raw: trimmed,
    pipelines,
  };
}
