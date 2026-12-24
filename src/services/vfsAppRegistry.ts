import { VfsNode } from '../types';

export interface SystemBinEntry {
  name: string;
  category: string;
  usage: string;
  visualEffect: string;
  voiceCue: string;
}

export interface SystemFeatureManifest {
  fileName: string;
  id: string;
  name: string;
  category: string;
  launchCommand: string;
  subcommands: string[];
  visualEffect: string;
  voiceCue: string;
  description: string;
}

export const SYSTEM_BIN_ENTRIES: SystemBinEntry[] = [
  // VFS & Files
  { name: 'ls', category: 'vfs', usage: 'ls [-la] [path]', visualEffect: 'Project directory nodes in HUD & galaxy', voiceCue: 'Directory listing active' },
  { name: 'cd', category: 'vfs', usage: 'cd <path>', visualEffect: 'Focus VFS spatial cluster anchor', voiceCue: 'Directory changed' },
  { name: 'cat', category: 'vfs', usage: 'cat <file>', visualEffect: 'Project holographic file preview slab', voiceCue: 'Rendering file preview' },
  { name: 'tree', category: 'vfs', usage: 'tree [path]', visualEffect: 'Expand hierarchical lattice tree', voiceCue: 'Hierarchy mapped' },
  { name: 'find', category: 'vfs', usage: 'find <query>', visualEffect: 'Pulse matching VFS stars', voiceCue: 'Search complete' },
  { name: 'grep', category: 'vfs', usage: 'grep <pattern>', visualEffect: 'Highlight matched pattern nodes', voiceCue: 'Pattern scan complete' },
  { name: 'chmod', category: 'vfs', usage: 'chmod <mode|+x> <path>', visualEffect: 'Update VFS file permissions ring', voiceCue: 'Permissions updated' },
  { name: 'sh', category: 'shell', usage: 'sh <script.sh|feature.json>', visualEffect: 'Sequential pulse per script line', voiceCue: 'Executing shell script' },
  { name: 'bash', category: 'shell', usage: 'bash <script.sh>', visualEffect: 'Sequential pulse per script line', voiceCue: 'Bash runner active' },
  { name: 'run', category: 'shell', usage: 'run <script|feature|ai|tool>', visualEffect: 'Trigger linked subsystem visual shift', voiceCue: 'Executing target workload' },
  { name: 'exec', category: 'shell', usage: 'exec <script|feature|ai|tool>', visualEffect: 'Direct runtime dispatch pulse', voiceCue: 'Dispatching runtime target' },

  // Visual Renderer & Sentiment
  { name: 'render', category: 'visual', usage: 'render <topology>', visualEffect: 'Morph primary 3D/4D WebGPU geometry', voiceCue: 'Topology morphed' },
  { name: 'sentiment', category: 'visual', usage: 'sentiment <mood>', visualEffect: 'Shift full-scene palette & particle physics', voiceCue: 'Sentiment spectrum shifted' },
  { name: 'color', category: 'visual', usage: 'color <hex1> [hex2]', visualEffect: 'Override primary and secondary neon palette', voiceCue: 'Color spectrum applied' },
  { name: 'gravity', category: 'visual', usage: 'gravity <0.1-4.0>', visualEffect: 'Modulate orbital gravitational pull', voiceCue: 'Gravity calibrated' },
  { name: 'speed', category: 'visual', usage: 'speed <0.1-3.5>', visualEffect: 'Modulate rotational and particle advection velocity', voiceCue: 'Velocity calibrated' },
  { name: 'turbulence', category: 'visual', usage: 'turbulence <0.0-3.0>', visualEffect: 'Modulate noise curl & dispersion field', voiceCue: 'Turbulence adjusted' },
  { name: 'burst', category: 'visual', usage: 'burst', visualEffect: 'Trigger supernova radial particle shockwave', voiceCue: 'Particle burst triggered' },
  { name: 'calm', category: 'visual', usage: 'calm', visualEffect: 'Settle particles into serene laminar equilibrium', voiceCue: 'Calm equilibrium restored' },
  { name: 'shatter', category: 'visual', usage: 'shatter', visualEffect: 'Inject chaotic high-frequency dispersion', voiceCue: 'Chaotic perturbation active' },
  { name: 'rgbled', category: 'visual', usage: 'rgbled <on|off|hue|mode|status>', visualEffect: 'Enable HSL color wheel shader cycle', voiceCue: 'RGB-LED engine updated' },
  { name: 'profile', category: 'visual', usage: 'profile <ACEScg|DCI-P3|Rec.2020|QD-OLED>', visualEffect: 'Apply wide-gamut mastering color space', voiceCue: 'Gamut profile loaded' },
  { name: 'canvas', category: 'visual', usage: 'canvas [off]', visualEffect: 'Switch between unobstructed 100% visual canvas & HUD', voiceCue: 'Viewport canvas toggled' },
  { name: 'hypercube', category: 'visual', usage: 'hypercube [focus|blur]', visualEffect: 'Focus 6-axis 4D Sierpinski Hypercube', voiceCue: 'Four-dimensional hypercube focused' },
  { name: 'entropy', category: 'visual', usage: 'entropy [intensity]', visualEffect: 'Modulate quantum variance distortion mesh', voiceCue: 'Entropy field calibrated' },

  // AI, Neurality, Voice & Embodiment
  { name: 'gemini', category: 'ai', usage: 'gemini <prompt>', visualEffect: 'Multimodal NeuralSelfie + visual tool control + voice', voiceCue: 'Gemini dialogue active' },
  { name: 'ollama', category: 'ai', usage: 'ollama <ask|status>', visualEffect: 'Localhost quantized inference stream', voiceCue: 'Local inference active' },
  { name: 'neurality', category: 'ai', usage: 'neurality <status|live on|off|context|analyze|moe|lora|wisdom|vfs>', visualEffect: 'RoPE + Sparse MoE real-time affect modulation', voiceCue: 'Neural sentiment engine synced' },
  { name: 'voice', category: 'voice', usage: 'voice <on|off|profile|tune|test|speak>', visualEffect: 'Synchronize Web Audio formant & speech ribbons', voiceCue: 'Voice engine updated' },
  { name: 'speak', category: 'voice', usage: 'speak <text>', visualEffect: 'Project scrolling 3D speech hologram + aura', voiceCue: 'Projecting speech' },
  { name: 'voicesync', category: 'voice', usage: 'voicesync <open|on|off|status|test>', visualEffect: 'Bind speech cadence directly to shader flux', voiceCue: 'Voice-visual synchronizer updated' },
  { name: 'humandroid', category: 'embodiment', usage: 'humandroid <status|focus|voice|studio|evolve|preview>', visualEffect: 'Morph cosmic core into evolving Humandroid figure', voiceCue: 'Humandroid embodiment synchronized' },
  { name: '963', category: 'audio', usage: '963 <on|off>', visualEffect: 'Ignite 963Hz Solfeggio harmonic wave field', voiceCue: 'Harmonic carrier shifted' },
  { name: 'ambient', category: 'audio', usage: 'ambient <on|off|volume>', visualEffect: 'Sentiment-tuned continuous generative drone', voiceCue: 'Ambient soundscape toggled' },
  { name: 'harmonic', category: 'audio', usage: 'harmonic <432|528|963|all>', visualEffect: 'Lock resonator harmonic carrier ratio', voiceCue: 'Resonator frequency locked' },
  { name: 'personality', category: 'ai', usage: 'personality [archetype]', visualEffect: 'Scale voice timbre and visual aura archetype', voiceCue: 'Personality calibrated' },

  // Workspace, Automation, GitHub & Adaptation
  { name: 'stagehand', category: 'automation', usage: 'stagehand <open|observe|act|extract|url>', visualEffect: 'Highlight interactive DOM & environment targets', voiceCue: 'Stagehand automation engaged' },
  { name: 'gh', category: 'github', usage: 'gh <sync|list|inspect>', visualEffect: 'Sync @machackabook & @Azazeleousm repositories', voiceCue: 'GitHub repositories synchronized' },
  { name: 'evolution', category: 'evolution', usage: 'evolution <status|cycle|auto on|off>', visualEffect: 'Self-regulate rendering FPS/damping/bloom targets', voiceCue: 'Co-evolution cycle complete' },
  { name: 'adopt', category: 'workspace', usage: 'adopt <status|scan|ui>', visualEffect: 'Adopt uploaded project code into native context', voiceCue: 'Project context adopted' },
  { name: 'framework', category: 'workspace', usage: 'framework <status|probe|use|ui>', visualEffect: 'Probe WebAudio, WebUSB, Bluetooth & Network bridges', voiceCue: 'Hardware framework calibrated' },
  { name: 'autocompile', category: 'workspace', usage: 'autocompile', visualEffect: 'Compile portable ZIP bundle with launch scripts', voiceCue: 'Autocompile bundle ready' },
  { name: 'memory', category: 'memory', usage: 'memory <status|recall|save>', visualEffect: 'Query persistent sovereign memory & engrams', voiceCue: 'Memory vault accessed' },
  { name: 'workspace', category: 'google', usage: 'workspace', visualEffect: 'Synchronize Google Workspace federated connectors', voiceCue: 'Workspace telemetry refreshed' },
  { name: 'search', category: 'search', usage: 'search <query>', visualEffect: 'Query VFS, Memory, GitHub, Workspace, and Web', voiceCue: 'Unified search complete' },
  { name: 'connectors', category: 'google', usage: 'connectors <status|open|signin|sync>', visualEffect: 'Open Federated Connector & Account hub', voiceCue: 'Connectors panel updated' },

  // Telemetry, Network, Math & Security
  { name: 'd3', category: 'network', usage: 'd3 <stream|shape|panel>', visualEffect: 'Overlay D3 SVG data topology over 3D void', voiceCue: 'D3 data overlay updated' },
  { name: 'satcom', category: 'network', usage: 'satcom <ping|status>', visualEffect: 'Animate circular LEO relay rebound pulse', voiceCue: 'Satcom relay pinged' },
  { name: 'swarm', category: 'compute', usage: 'swarm <status|compute|reoptimize>', visualEffect: 'Distribute 6,000-node symplectic swarm particles', voiceCue: 'Swarm cluster inspected' },
  { name: 'arbitrage', category: 'fintech', usage: 'arbitrage <scan|trade>', visualEffect: 'Pulse multi-venue spread vectors', voiceCue: 'Liquidity scan finished' },
  { name: 'mcp', category: 'ai', usage: 'mcp <list|call>', visualEffect: 'Inspect active Model Context Protocol servers', voiceCue: 'MCP server mesh queried' },
  { name: 'quine', category: 'quine', usage: 'quine <export|verify>', visualEffect: 'Seal single-file self-replicating Ouroboros HTML', voiceCue: 'Quine compiler executed' },
  { name: 'lifecycle', category: 'compute', usage: 'lifecycle', visualEffect: 'Run observe->digest->integrate->stabilize->shed pulse', voiceCue: 'Living computation cycle complete' },
  { name: 'ledger', category: 'security', usage: 'ledger open', visualEffect: 'Display Merkle SHA-256 cryptographic chain', voiceCue: 'Integrity ledger opened' },
  { name: 'openwrt', category: 'security', usage: 'openwrt <status|firewall|dhcp|wireless>', visualEffect: 'Display OpenWrt defense perimeter ring', voiceCue: 'Gateway status inspected' },
  { name: 'netsec', category: 'security', usage: 'netsec <audit|scan|tools|harden>', visualEffect: 'Highlight defensive security audit matrix', voiceCue: 'NetSec audit complete' },
  { name: 'tailscale', category: 'network', usage: 'tailscale <status|up|peers|ping>', visualEffect: 'Render WireGuard mesh tunnel nodes', voiceCue: 'Tailscale mesh verified' },
  { name: 'youtube', category: 'media', usage: 'youtube <play|playlist|modal|bg|pip>', visualEffect: 'Blend full-canvas reactive video stream', voiceCue: 'Media canvas updated' },
  { name: 'boot', category: 'system', usage: 'boot replay', visualEffect: 'Replay maximum-capability polymorphic boot showcase', voiceCue: 'Boot showcase initiated' },
  { name: 'hub', category: 'system', usage: 'hub', visualEffect: 'Surface clickable CLI navigation cards', voiceCue: 'Navigation hub opened' },
  { name: 'hidden', category: 'system', usage: 'hidden', visualEffect: 'Reveal hidden features & /.sovereign vault', voiceCue: 'Hidden subsystem directory revealed' },
  { name: 'inspect', category: 'system', usage: 'inspect', visualEffect: 'Switch to Natch voice & diagnostic HUD overlay', voiceCue: 'System inspection activated' },
  { name: 'plugins', category: 'system', usage: 'plugins', visualEffect: 'Toggle Extensions & Add-ons Manager HUD', voiceCue: 'Extension plugin manager toggled' },
  { name: 'drivers', category: 'system', usage: 'drivers', visualEffect: 'Toggle All Hardware Drivers Matrix HUD', voiceCue: 'Hardware drivers matrix toggled' },
  { name: 'registry', category: 'system', usage: 'registry', visualEffect: 'Open Sovereign Registry & BootChain Editor', voiceCue: 'Sovereign registry editor opened' },
  { name: 'vgs', category: 'vfs', usage: 'vgs', visualEffect: 'Launch VGS GiFile Polyglot Encoding Explorer', voiceCue: 'Visual graphics storage explorer opened' },
  { name: 'atc', category: 'network', usage: 'atc', visualEffect: 'Open Air Traffic & Radio Comms Telemetry Stream', voiceCue: 'Air traffic telemetry stream opened' },
  { name: 'logs', category: 'system', usage: 'logs', visualEffect: 'Open Real-Time System Audit Log Viewer', voiceCue: 'System event log viewer opened' },
  { name: 'transcribe', category: 'audio', usage: 'transcribe', visualEffect: 'Open Real-Time Audio Transcription Studio', voiceCue: 'Audio transcription studio opened' },
  { name: 'voicelive', category: 'voice', usage: 'voicelive', visualEffect: 'Toggle Gemini Multimodal Live Voice Enclave', voiceCue: 'Gemini live voice enclave toggled' },
  { name: 'palette', category: 'system', usage: 'palette', visualEffect: 'Toggle Full-Feature Command Spotlight Palette', voiceCue: 'Command spotlight palette toggled' },
  { name: 'bigsur', category: 'system', usage: 'bigsur', visualEffect: 'Open macOS Big Sur Integration & 1-Click ZIP Installer Hub', voiceCue: 'macOS Big Sur integration hub opened' },
  { name: 'tether', category: 'system', usage: 'tether <status|connect|push>', visualEffect: 'Open Tethered Bidirectional Push Update Bridge', voiceCue: 'Tethered push update bridge opened' },
  { name: 'bootos', category: 'system', usage: 'bootos <bigsur|windows10|chromeos|gaiaos>', visualEffect: 'Open UEFI Multi-Boot OS Selector & Partition Loader', voiceCue: 'UEFI multi-boot selector opened' },
  { name: 'desktop', category: 'system', usage: 'desktop', visualEffect: 'Launch Multi-OS Desktop Environment Window', voiceCue: 'Multi-OS desktop environment opened' },
];

export const SYSTEM_FEATURE_MANIFESTS: SystemFeatureManifest[] = [
  {
    fileName: 'neurality_sentiment.json',
    id: 'neurality_sentiment',
    name: 'Real-Time Neural Sentiment Engine',
    category: 'AI & Affective Computing',
    launchCommand: 'neurality context',
    subcommands: ['neurality status', 'neurality live on', 'neurality live off', 'neurality analyze', 'neurality moe', 'neurality lora'],
    visualEffect: 'Maps live keystrokes and context buffer via RoPE + Sparse MoE into palette, particle dispersion, swirl, and ambient geometry',
    voiceCue: 'Neural sentiment telemetry and live keystroke context stream active.',
    description: 'Pre-RMSNorm Transformer + 8-expert Sparse MoE sentiment engine driving the 100% WebGPU renderer.',
  },
  {
    fileName: 'humandroid_embodiment.json',
    id: 'humandroid_embodiment',
    name: 'Evolving Humandroid Avatar & Scaled Voice',
    category: 'Embodiment & Voice',
    launchCommand: 'humandroid focus',
    subcommands: ['humandroid status', 'humandroid studio', 'humandroid voice', 'humandroid evolve', 'humandroid preview'],
    visualEffect: 'Morphs cosmic crystal seed into an articulated Humandroid form scaled by computations, files, and hardware capabilities',
    voiceCue: 'Humandroid embodiment anchored in viewport with personality-scaled voice synthesis.',
    description: 'Procedural avatar & formant/harmonic voice scaling bound directly to system complexity and personality archetype.',
  },
  {
    fileName: 'stagehand_studio.json',
    id: 'stagehand_studio',
    name: 'Stagehand Autonomous Browser & File Studio',
    category: 'Automation',
    launchCommand: 'stagehand open',
    subcommands: ['stagehand observe', 'stagehand act', 'stagehand extract', 'fs list', 'envctl status'],
    visualEffect: 'Highlights dynamic UI controls and autonomous environment manipulations',
    voiceCue: 'Stagehand autonomous control and workspace file studio open.',
    description: 'Allows Gemini and CLI scripts to observe, act on UI targets, extract state, and access sandboxed workspace files.',
  },
  {
    fileName: 'voice_visual_sync.json',
    id: 'voice_visual_sync',
    name: 'Voice-Visual Bidirectional Synchronizer',
    category: 'Voice & Renderer',
    launchCommand: 'voicesync status',
    subcommands: ['voicesync open', 'voicesync on', 'voicesync off', 'voicesync test', 'vbridge status'],
    visualEffect: 'Couples spoken word boundaries, Web Audio FFT amplitude, and command outputs directly to 3D ripples and ribbon text',
    voiceCue: 'Bidirectional voice and terminal visual bridge synchronized.',
    description: 'Synchronizes synthesized speech cadence and command output tone with background shaders and waveforms.',
  },
  {
    fileName: 'adaptive_framework.json',
    id: 'adaptive_framework',
    name: 'Adaptive Hardware & Project Adoption Framework',
    category: 'Hardware & Adoption',
    launchCommand: 'framework probe',
    subcommands: ['adopt status', 'adopt scan', 'adopt ui', 'framework status', 'framework ui'],
    visualEffect: 'Activates holographic device bridge indicators across WebAudio, WebUSB, Bluetooth, Storage, and Network',
    voiceCue: 'Probing native device hardware bridges and project adoption context.',
    description: 'Adopts uploaded files or ZIP archives into runnable context and calibrates native browser/OS hardware capabilities.',
  },
  {
    fileName: 'autocompile_packager.json',
    id: 'autocompile_packager',
    name: 'Portable Autocompile App ZIP Packager',
    category: 'Build & Distribution',
    launchCommand: 'autocompile',
    subcommands: ['autocompile', 'quine export'],
    visualEffect: 'Generates self-bootstrapping downloadable ZIP archive with launch.sh, launch.bat, and launch.ps1',
    voiceCue: 'Preparing self-compiling full-system application bundle.',
    description: 'Builds an instant unzip-and-run application archive embedding adopted projects and core runtime config.',
  },
  {
    fileName: 'github_ecosystem.json',
    id: 'github_ecosystem',
    name: 'GitHub Dual-Account Sync (@machackabook & @Azazeleousm)',
    category: 'Git & Integrations',
    launchCommand: 'gh list',
    subcommands: ['gh sync', 'gh list', 'gh inspect', 'ghmount list'],
    visualEffect: 'Mounts live repositories under /mnt/github/ and projects project topology into 3D galaxy',
    voiceCue: 'GitHub ecosystem repositories inspected.',
    description: 'Integrates repositories across @machackabook and @Azazeleousm into VFS mounts and AI context.',
  },
  {
    fileName: 'persistent_memory_vault.json',
    id: 'persistent_memory_vault',
    name: 'Self-Saving Persistent Memory Vault',
    category: 'Memory & Storage',
    launchCommand: 'memory status',
    subcommands: ['memory status', 'memory recall', 'engram open', 'state status', 'sparsebundle status'],
    visualEffect: 'Stamps Fermat-compressed snapshots and engrams with visual resonance feedback',
    voiceCue: 'Persistent memory vault and sparsebundle telemetry verified.',
    description: 'Combines IndexedDB sparsebundles, prime-compressed iteration state, Scribe recall, and Google Drive engrams.',
  },
  {
    fileName: 'visual_renderer_3d.json',
    id: 'visual_renderer_3d',
    name: '100% WebGPU 3D/4D Visual Background Renderer',
    category: 'Graphics Engine',
    launchCommand: 'render sierpinski_hypercube',
    subcommands: ['render torus', 'render galaxy_vfs', 'render earth_nasa', 'render humandroid', 'rgbled on', 'canvas'],
    visualEffect: 'Renders 16 mathematical, planetary, biological, and cybernetic 3D/4D geometries with post-processing bloom',
    voiceCue: 'Three-dimensional procedural shader space active.',
    description: 'Full-viewport interactive WebGPU/Three.js scene driven continuously by CLI commands, audio FFT, and sentiment.',
  },
  {
    fileName: 'boot_evolution.json',
    id: 'boot_evolution',
    name: 'Polymorphic Boot Showcase & Self-Regulating Evolution',
    category: 'Core Kernel',
    launchCommand: 'evolution status',
    subcommands: ['boot replay', 'showcase', 'evolution cycle', 'evolution auto on'],
    visualEffect: 'Balances frame jitter, particle budget, damping lambda, and bloom ceiling automatically',
    voiceCue: 'Co-evolution telemetry and polymorphic showcase ready.',
    description: 'Optimizes latency and frame pacing dynamically via homeostasis regulation and showcases peak graphics on boot.',
  },
  {
    fileName: 'google_workspace_hub.json',
    id: 'google_workspace_hub',
    name: 'Federated Google Workspace & Omni-Search Hub',
    category: 'Workspace Integrations',
    launchCommand: 'workspace',
    subcommands: ['connectors status', 'connectors open', 'gmail list', 'calendar list', 'tasks list', 'search '],
    visualEffect: 'Streams federated workspace hits as navigable CLI chips and background pulses',
    voiceCue: 'Google Workspace federated connector status inspected.',
    description: 'Zero-secret client OAuth integration across Gmail, Calendar, Drive, Docs, Sheets, Slides, Tasks, Contacts, and Classroom.',
  },
  {
    fileName: 'netsec_openwrt_kali.json',
    id: 'netsec_openwrt_kali',
    name: 'Defensive Cyber Ops, OpenWrt & Tailscale Mesh',
    category: 'Security & Networking',
    launchCommand: 'netsec audit',
    subcommands: ['openwrt status', 'openwrt firewall', 'ssh status', 'netsec scan', 'tailscale status', 'dashboard'],
    visualEffect: 'Projects defensive perimeter telemetry and D3 socket streamgraphs',
    voiceCue: 'Defensive network security and gateway telemetry checked.',
    description: 'Local gateway inspection, WireGuard mesh inspection, Ed25519 SSH diagnostics, and kernel audit controls.',
  },
  {
    fileName: 'quine_ouroboros.json',
    id: 'quine_ouroboros',
    name: 'Living Computation & Ouroboros Quine Compiler',
    category: 'Resilience & Compilation',
    launchCommand: 'lifecycle',
    subcommands: ['lifecycle', 'shed', 'quine export', 'sentinel verify', 'ouroboros status', 'ledger open'],
    visualEffect: 'Executes 5-phase biological stability cycle and cryptographic Merkle sealing',
    voiceCue: 'Ouroboros self-healing lifecycle complete.',
    description: 'Continuous observe->digest->integrate->stabilize->shed homeostatic loop plus standalone HTML Quine export.',
  },
  {
    fileName: 'workspace_tools_suite.json',
    id: 'workspace_tools_suite',
    name: 'Full Application Tools & System Enclaves Suite',
    category: 'System Utilities',
    launchCommand: 'palette',
    subcommands: ['plugins', 'drivers', 'registry', 'vgs', 'atc', 'logs', 'transcribe', 'voicelive', 'entropy', 'palette'],
    visualEffect: 'Exposes every graphical utility, hardware driver matrix, transcription studio, and diagnostic panel from the CLI',
    voiceCue: 'Full workspace tools and diagnostic utilities ready.',
    description: 'CLI access into Plugins, Drivers, Registry, VGS Explorer, ATC Telemetry, Log Viewer, Transcription, Gemini Live Voice, and Entropy Panel.',
  },
];

export const SYSTEM_SCRIPTS: Record<string, string> = {
  'ambient-showcase.sh': `#!/bin/sh
# Showcase celestial sentiment shifting + harmonic carrier + spoken AI feedback
sentiment cosmic
render galaxy
963 on
speak "Celestial manifold synchronized. Ninety-six-three hertz carrier active."`,

  'humandroid-voice-sync.sh': `#!/bin/sh
# Center viewport on evolving Humandroid avatar and vocalize scaled personality signature
humandroid status
render humandroid
humandroid voice`,

  'neural-sentiment-sweep.sh': `#!/bin/sh
# Activate real-time keystroke sentiment tracking and test affective modulation
neurality live on
neurality analyze Exploring radiant biophilic emerald forest canopy with gentle sunlight
neurality context`,

  'full-system-health.sh': `#!/bin/sh
# Unified health check across kernel, neurality, evolution, memory, and voice sync
uptime
neurality status
evolution status
memory status
voicesync status`,

  'feature-tour.sh': `#!/bin/sh
# Quick visual walkthrough across CLI hub, hypercube geometry, and spoken confirmation
hub
render sierpinski_hypercube
sentiment creative
speak "All HyperTerminal workspace features, scripts, and visuals are synchronized."`,
};

export interface SystemModuleDescriptor {
  fileName: string;
  id: string;
  name: string;
  subsystem: string;
  launchCommand: string;
  subcommands: string[];
  description: string;
}

export const SYSTEM_AI_MODULES: SystemModuleDescriptor[] = [
  {
    fileName: 'neural_sentiment_engine.json',
    id: 'neural_sentiment_engine',
    name: 'Real-Time Neural Sentiment Engine',
    subsystem: 'neuralityEngine',
    launchCommand: 'neurality context',
    subcommands: ['neurality status', 'neurality live on', 'neurality live off', 'neurality analyze', 'neurality vfs'],
    description: 'Real-time affective inference mapping typing and conversation context to WebGPU shaders, particles, and geometry.',
  },
  {
    fileName: 'neural_selfie_moe.json',
    id: 'neural_selfie_moe',
    name: 'NeuralSelfie RoPE + Sparse MoE + LoRA Core',
    subsystem: 'neuralSelfieCore',
    launchCommand: 'neurality moe',
    subcommands: ['neurality status', 'neurality moe', 'neurality lora', 'neurality wisdom'],
    description: 'Pre-RMSNorm Transformer block with Causal RoPE Multi-Head Attention, 8-expert Sparse MoE, and Personal LoRA Glasses.',
  },
  {
    fileName: 'gemini_multimodal_core.json',
    id: 'gemini_multimodal_core',
    name: 'Gemini Live Multimodal & Text Agent',
    subsystem: 'geminiService',
    launchCommand: 'voicelive',
    subcommands: ['gemini ', 'voicelive', 'stagehand open'],
    description: 'Primary AI dialogue, multimodal Live Voice enclave, and autonomous visual/file orchestration.',
  },
  {
    fileName: 'humandroid_embodiment.json',
    id: 'humandroid_embodiment',
    name: 'Humandroid Embodiment & Scaled Voice Matrix',
    subsystem: 'humandroidEmbodimentService',
    launchCommand: 'humandroid status',
    subcommands: ['humandroid focus', 'humandroid voice', 'humandroid studio', 'humandroid evolve'],
    description: 'Procedural 3D avatar growing across compute, VFS files, and capabilities with dynamically scaled personality voice.',
  },
  {
    fileName: 'voice_visual_sync.json',
    id: 'voice_visual_sync',
    name: 'Bidirectional Voice-Visual Synchronizer',
    subsystem: 'voiceVisualSyncService',
    launchCommand: 'voicesync status',
    subcommands: ['voicesync open', 'voicesync on', 'voicesync off', 'voicesync test', 'speak '],
    description: 'Locks spoken cadence, Web Audio FFT waveforms, and word echoes to 3D background geometry and palette shifts.',
  },
  {
    fileName: 'memory_engram_vault.json',
    id: 'memory_engram_vault',
    name: 'Persistent Sovereign Memory & Engrams',
    subsystem: 'metadataPersistenceService',
    launchCommand: 'memory status',
    subcommands: ['memory status', 'memory recall', 'memory save', 'engram open'],
    description: 'Self-saving state snapshots, sparsebundle deltas, and cross-session memory engrams.',
  },
  {
    fileName: 'ollama_local_bridge.json',
    id: 'ollama_local_bridge',
    name: 'Localhost Ollama Runtime Bridge',
    subsystem: 'quineMeshService',
    launchCommand: 'ollama status',
    subcommands: ['ollama status', 'ollama ask'],
    description: 'Zero-cloud quantized inference over paired localhost mesh hosts.',
  },
  {
    fileName: 'emotion_heatmap.json',
    id: 'emotion_heatmap',
    name: 'Quantum Emotion Map & Fluid Affect Field',
    subsystem: 'QuantumEmotionMap',
    launchCommand: 'emotion',
    subcommands: ['emotion', 'converse', 'personality'],
    description: 'Interactive sentiment distribution field and conversational archetype calibration.',
  },
  {
    fileName: 'transcription_studio.json',
    id: 'transcription_studio',
    name: 'Audio Transcription & Acoustic Input Studio',
    subsystem: 'AudioTranscriptionTool',
    launchCommand: 'transcribe',
    subcommands: ['transcribe', 'mic on', 'mic off', 'wakeword'],
    description: 'Live acoustic microphone capture, speech transcription, and wake-word listener controls.',
  },
];

export const SYSTEM_TOOLS: SystemModuleDescriptor[] = [
  {
    fileName: 'stagehand.json',
    id: 'stagehand',
    name: 'Stagehand Autonomous Environment Controller',
    subsystem: 'stagehandService',
    launchCommand: 'stagehand open',
    subcommands: ['stagehand observe', 'stagehand act', 'stagehand extract', 'stagehand url'],
    description: 'Automated DOM inspection, autonomous UI actuation, and web content extraction.',
  },
  {
    fileName: 'autocompile.json',
    id: 'autocompile',
    name: 'Portable Autocompile ZIP Packager',
    subsystem: 'autocompileService',
    launchCommand: 'autocompile',
    subcommands: ['autocompile', 'adopt status', 'framework probe'],
    description: 'Compiles an unzip-and-run portable system bundle embedding adopted projects and native hardware configs.',
  },
  {
    fileName: 'quine_compiler.json',
    id: 'quine_compiler',
    name: 'Ouroboros Single-File Quine Compiler',
    subsystem: 'quineCompiler',
    launchCommand: 'quine export',
    subcommands: ['quine export', 'quine verify', 'lifecycle'],
    description: 'Seals self-replicating standalone HTML builds and runs the 5-phase biological lifecycle.',
  },
  {
    fileName: 'adaptive_framework.json',
    id: 'adaptive_framework',
    name: 'Native Device Bridge & Project Adoption Framework',
    subsystem: 'adaptiveFrameworkService',
    launchCommand: 'framework probe',
    subcommands: ['framework status', 'framework ui', 'adopt status', 'adopt ui'],
    description: 'Calibrates WebAudio, WebUSB, Bluetooth, Storage, and Network capabilities alongside uploaded codebases.',
  },
  {
    fileName: 'github_sync.json',
    id: 'github_sync',
    name: 'GitHub Repository Sync & Mount Bridge',
    subsystem: 'githubProjectsService',
    launchCommand: 'gh list',
    subcommands: ['gh sync', 'gh list', 'gh inspect'],
    description: 'Synchronizes @machackabook & @Azazeleousm repositories into /mnt/github/.',
  },
  {
    fileName: 'netsec_audit.json',
    id: 'netsec_audit',
    name: 'Defensive Security, OpenWrt & Tailscale Suite',
    subsystem: 'netsecService',
    launchCommand: 'netsec audit',
    subcommands: ['netsec scan', 'netsec harden', 'openwrt status', 'ssh status', 'tailscale status', 'dashboard'],
    description: 'Local perimeter inspection, defensive sysctl hardening, gateway rules, and WireGuard mesh telemetry.',
  },
  {
    fileName: 'quantum_entropy.json',
    id: 'quantum_entropy',
    name: 'Quantum Entropy & Distortion Particle Engine',
    subsystem: 'quantumEntropyService',
    launchCommand: 'entropy',
    subcommands: ['entropy', 'entropy pulse', 'entropy on', 'entropy off', 'resonance'],
    description: 'Maps Shannon/von Neumann entropy and rolling jitter variance directly into particle distortion and mesh ripples.',
  },
  {
    fileName: 'd3_stream.json',
    id: 'd3_stream',
    name: 'D3 Real-Time Topology & Packet Telemetry Stream',
    subsystem: 'visualOutputBus',
    launchCommand: 'd3 panel',
    subcommands: ['d3 stream', 'd3 shape force', 'd3 shape streamgraph', 'd3 shape radar', 'd3 burst'],
    description: 'Interactive SVG graph and packet bandwidth overlays blended over the 3D scene.',
  },
  {
    fileName: 'swarm_satcom.json',
    id: 'swarm_satcom',
    name: 'Symplectic Swarm & SATCOM Relay Diagnostics',
    subsystem: 'symplecticEngine',
    launchCommand: 'swarm status',
    subcommands: ['swarm status', 'swarm compute', 'satcom ping', 'satcom status', 'arbitrage scan'],
    description: 'Monitors 6,000-node symplectic clusters and 33.3ms satellite telemetry loops.',
  },
  {
    fileName: 'workspace_utilities.json',
    id: 'workspace_utilities',
    name: 'Workstation Utilities (Plugins, Drivers, Registry, VGS, ATC, Logs, Palette)',
    subsystem: 'AppModals',
    launchCommand: 'palette',
    subcommands: ['plugins', 'drivers', 'registry', 'vgs', 'atc', 'logs', 'resources', 'ledger open'],
    description: 'Direct CLI access to every diagnostic modal, registry editor, log viewer, and hardware driver panel.',
  },
];

export const SYSTEM_LOGS: Record<string, string> = {
  'system.log': `[BOOT] HyperTerminal Polyglot Quine OS kernel initialized\n[RENDERER] WebGPU/Three.js 100% visual canvas & bloom pipeline active\n[VFS] Virtual filesystem hydrated (/bin, /opt/features, /opt/tools, /usr/lib/ai, /var/log, /etc, /sys)\n[EVOLUTION] Self-regulating frame governor targeting 60.0 FPS equilibrium\n`,
  'sentiment.log': `[NEURALITY] Pre-RMSNorm RoPE + Sparse MoE sentiment engine initialized (analytical · valence=0.40 · arousal=0.45)\n`,
  'commands.log': `=== HYPERTERMINAL COMMAND EXECUTION AUDIT ===\n`,
  'neurality.log': `=== NEURALSELFIE MOE & LORA TELEMETRY ===\n[MOE] 8-expert DynamicBrainRouter online (expertsPerToken=2)\n`,
  'security.log': `=== SOVEREIGN SENTINEL & PATH SANITIZER LOG ===\n[GUARD] POSIX path traversal sanitizer active\n[GUARD] Defensive gateway baseline verified\n`,
  'voice.log': `=== HYPERTERMINAL NEURAL VOICE ARCHIVE ===\n`,
};

function makeFileNode(content: string, permissions = 'rw-r--r--'): VfsNode {
  const now = Date.now();
  return {
    type: 'file',
    content,
    metadata: {
      created: now,
      modified: now,
      permissions,
      size: content.length,
    },
  };
}

function ensureDir(parent: VfsNode, name: string): VfsNode {
  if (!parent.children) parent.children = {};
  if (!parent.children[name] || parent.children[name].type !== 'directory') {
    const now = Date.now();
    parent.children[name] = {
      type: 'directory',
      metadata: { created: now, modified: now, permissions: 'rwxr-xr-x', size: 4096 },
      children: {},
    };
  }
  if (!parent.children[name].children) parent.children[name].children = {};
  return parent.children[name];
}

/**
 * Non-destructively populates /bin, /opt/features, /sys/functions, and /root/scripts
 * so every application feature, CLI command, and script lives inside the VFS.
 */
export function hydrateAppRegistryIntoRoot(rootNode: VfsNode): void {
  if (!rootNode.children) rootNode.children = {};

  // 1. /bin executables
  const binDir = ensureDir(rootNode, 'bin');
  for (const entry of SYSTEM_BIN_ENTRIES) {
    if (!binDir.children![entry.name]) {
      const stub = [
        `#!/usr/bin/env hyperterminal`,
        `# name: ${entry.name}`,
        `# category: ${entry.category}`,
        `# usage: ${entry.usage}`,
        `# visual: ${entry.visualEffect}`,
        `# voice: ${entry.voiceCue}`,
        `exec ${entry.name}`,
      ].join('\n');
      binDir.children![entry.name] = makeFileNode(stub, 'rwxr-xr-x');
    }
  }

  // 2. /opt/features interactive feature manifests
  const optDir = ensureDir(rootNode, 'opt');
  const featuresDir = ensureDir(optDir, 'features');
  for (const manifest of SYSTEM_FEATURE_MANIFESTS) {
    if (!featuresDir.children![manifest.fileName]) {
      featuresDir.children![manifest.fileName] = makeFileNode(
        JSON.stringify(manifest, null, 2),
        'rwxr-xr-x'
      );
    }
  }

  // 3. /sys/functions function & topology registries
  const sysDir = ensureDir(rootNode, 'sys');
  const fnDir = ensureDir(sysDir, 'functions');

  if (!fnDir.children!['visual_topologies.json']) {
    fnDir.children!['visual_topologies.json'] = makeFileNode(
      JSON.stringify(
        {
          topologies: [
            'torus',
            'tesseract',
            'singularity',
            'neural',
            'galaxy',
            'spindle',
            'dna',
            'galaxy_vfs',
            'robotics_lab',
            'protein_fold',
            'earth_nasa',
            'forest',
            'cybercity',
            'sierpinski_hypercube',
            'mathematical_resonance',
            'humandroid',
          ],
          command: 'render <topology>',
        },
        null,
        2
      )
    );
  }

  if (!fnDir.children!['sentiment_presets.json']) {
    fnDir.children!['sentiment_presets.json'] = makeFileNode(
      JSON.stringify(
        {
          sentiments: [
            'analytical',
            'energetic',
            'alarm',
            'tranquil',
            'cosmic',
            'chaos',
            'creative',
            'nature',
            'cyberpunk',
            'in-session',
          ],
          command: 'sentiment <mood>',
        },
        null,
        2
      )
    );
  }

  if (!fnDir.children!['voice_profiles.json']) {
    fnDir.children!['voice_profiles.json'] = makeFileNode(
      JSON.stringify(
        {
          profiles: ['gemini_female', 'natch', 'nature_gaia', 'cyber_synth', 'sovereign', 'quantum', 'cyber', 'tranquil', 'alarm_urgent'],
          harmonicsHz: [432, 528, 639, 852, 963],
          commands: ['voice profile <id>', 'speak <text>', 'harmonic <432|528|963|all>', 'humandroid voice'],
        },
        null,
        2
      )
    );
  }

  if (!fnDir.children!['command_index.json']) {
    fnDir.children!['command_index.json'] = makeFileNode(
      JSON.stringify(
        {
          totalExecutables: SYSTEM_BIN_ENTRIES.length,
          totalFeatures: SYSTEM_FEATURE_MANIFESTS.length,
          totalScripts: Object.keys(SYSTEM_SCRIPTS).length + 3,
          commands: SYSTEM_BIN_ENTRIES.map((e) => ({ name: e.name, category: e.category, usage: e.usage })),
        },
        null,
        2
      )
    );
  }

  // 4. /root/scripts runnable orchestration scripts
  const rootUserDir = ensureDir(rootNode, 'root');
  const scriptsDir = ensureDir(rootUserDir, 'scripts');
  for (const [scriptName, scriptContent] of Object.entries(SYSTEM_SCRIPTS)) {
    if (!scriptsDir.children![scriptName]) {
      scriptsDir.children![scriptName] = makeFileNode(scriptContent, 'rwxr-xr-x');
    }
  }

  // 5. /usr/lib/ai executable & inspectable AI module descriptors
  const usrDir = ensureDir(rootNode, 'usr');
  const libDir = ensureDir(usrDir, 'lib');
  const aiDir = ensureDir(libDir, 'ai');
  for (const mod of SYSTEM_AI_MODULES) {
    if (!aiDir.children![mod.fileName]) {
      aiDir.children![mod.fileName] = makeFileNode(JSON.stringify(mod, null, 2), 'rwxr-xr-x');
    }
  }

  // 6. /opt/tools executable tool descriptors
  const toolsDir = ensureDir(optDir, 'tools');
  for (const tool of SYSTEM_TOOLS) {
    if (!toolsDir.children![tool.fileName]) {
      toolsDir.children![tool.fileName] = makeFileNode(JSON.stringify(tool, null, 2), 'rwxr-xr-x');
    }
  }

  // 7. /var/log system, sentiment, command, neurality, security, and voice logs
  const varDir = ensureDir(rootNode, 'var');
  const logDir = ensureDir(varDir, 'log');
  for (const [logName, initialContent] of Object.entries(SYSTEM_LOGS)) {
    if (!logDir.children![logName]) {
      logDir.children![logName] = makeFileNode(initialContent, 'rw-r--r--');
    }
  }
}

export function extractExecutableTargetFromVfsContent(filePath: string, content: string): {
  kind: 'feature_manifest' | 'bin_wrapper' | 'shell_script';
  commands: string[];
  label: string;
} {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.json') && content.includes('"launchCommand"')) {
    try {
      const parsed = JSON.parse(content) as Partial<SystemFeatureManifest>;
      if (parsed.launchCommand) {
        return {
          kind: 'feature_manifest',
          commands: [parsed.launchCommand],
          label: parsed.name || filePath,
        };
      }
    } catch {
      // fall through
    }
  }

  const lines = content
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lower.startsWith('/bin/') || content.includes('#!/usr/bin/env hyperterminal')) {
    const execLine = lines.find((l) => l.startsWith('exec '));
    const cmd = execLine ? execLine.slice(5).trim() : (filePath.split('/').pop() || '').trim();
    return {
      kind: 'bin_wrapper',
      commands: cmd ? [cmd] : [],
      label: filePath,
    };
  }

  return {
    kind: 'shell_script',
    commands: lines,
    label: filePath,
  };
}
