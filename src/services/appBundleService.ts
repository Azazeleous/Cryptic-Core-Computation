/**
 * Autocompile Full-System App Bundle Builder
 *
 * Generates genuine cross-platform bootstrap scripts (autocompile-bootstrap.mjs,
 * launch.sh, launch.bat, launch.ps1, hyperterminal.framework.json, START_HERE.md)
 * embedded into full-source ZIP exports so unzipping creates a single, self-configuring,
 * autocompiling full system application instance.
 */

import type { AdaptiveFrameworkProfile, FrameworkPresetId } from './adaptiveFrameworkService';
import type { AdoptedProjectContext } from './projectAdoptionService';

export interface AutocompileOverlayOptions {
  preset?: FrameworkPresetId;
  frameworkProfile?: Partial<AdaptiveFrameworkProfile>;
  adoptedProject?: {
    slug: string;
    name: string;
    stack?: string;
    files: Record<string, string>;
  } | null;
}

export function generateAutocompileBootstrapFiles(options?: {
  frameworkConfig?: Record<string, any>;
  adoptedSummary?: { name: string; slug: string; stack?: string; fileCount?: number } | null;
  preset?: string;
}): Record<string, string> {
  const preset = options?.preset || options?.frameworkConfig?.preset || 'adaptive-auto';
  const frameworkJson = JSON.stringify(
    {
      schemaVersion: 2,
      generatedAt: new Date().toISOString(),
      preset,
      runtime: {
        nodeMinVersion: '20.0.0',
        defaultPort: options?.frameworkConfig?.nodePort || 3000,
        autoCompileOnLaunch: true,
        autoConfigureHardwareFlags: true,
      },
      capabilities: {
        webusb: true,
        webaudio: true,
        bluetoothBle: true,
        webSerial: true,
        webHid: true,
        networkMesh: true,
      },
      chromiumHardwareFlags: options?.frameworkConfig?.chromiumHardwareFlags || [
        '--enable-experimental-web-platform-features',
        '--enable-features=UnrestrictedUsb,WebBluetoothNewPermissionsBackend,DirectSockets',
      ],
      adoptedProject: options?.adoptedSummary || null,
      ...(options?.frameworkConfig || {}),
    },
    null,
    2
  );

  const bootstrapMjs = `#!/usr/bin/env node
/**
 * HyperTerminal Polyglot Quine OS — Core Autocompile & Native Hardware Bootstrap
 * Run via: node scripts/autocompile-bootstrap.mjs [--with-browser] [--port 3000]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function log(msg) {
  console.log(\`[HYPERTERMINAL-BOOTSTRAP] \${msg}\`);
}

function run(cmd, cwd = ROOT) {
  log(\`Executing: \${cmd}\`);
  execSync(cmd, { cwd, stdio: 'inherit', env: process.env });
}

// 1. Inspect host OS & network capabilities
const nets = os.networkInterfaces();
const activeIps = Object.values(nets)
  .flat()
  .filter((n) => n && !n.internal && n.family === 'IPv4')
  .map((n) => n.address);

log(\`Host: \${os.platform()} \${os.arch()} · \${os.cpus().length} cores · \${Math.round(os.totalmem() / 1024 / 1024)} MB RAM\`);
log(\`Network Interfaces: \${activeIps.length ? activeIps.join(', ') : 'loopback-only'}\`);

// 2. Load adaptive framework configuration
const fwPath = path.join(ROOT, 'hyperterminal.framework.json');
let framework = { runtime: { defaultPort: 3000, autoCompileOnLaunch: true } };
if (fs.existsSync(fwPath)) {
  try {
    framework = JSON.parse(fs.readFileSync(fwPath, 'utf8'));
    log(\`Loaded Framework Profile: preset=\${framework.preset || 'adaptive-auto'}\`);
  } catch {}
}

// 3. Ensure .env exists from .env.example if missing
const envPath = path.join(ROOT, '.env');
const envExamplePath = path.join(ROOT, '.env.example');
if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
  fs.copyFileSync(envExamplePath, envPath);
  log('Created initial .env from .env.example (add GEMINI_API_KEY in .env for live AI tools).');
}

// 4. Auto-install dependencies when missing
if (!fs.existsSync(path.join(ROOT, 'node_modules'))) {
  log('Installing dependencies (first-run setup)...');
  run('npm install --no-audit --no-fund');
}

// 5. Auto-install dependencies for any adopted project inside adopted-projects/
const adoptedDir = path.join(ROOT, 'adopted-projects');
if (fs.existsSync(adoptedDir)) {
  for (const slug of fs.readdirSync(adoptedDir)) {
    const sub = path.join(adoptedDir, slug);
    const subPkg = path.join(sub, 'package.json');
    if (fs.existsSync(subPkg) && !fs.existsSync(path.join(sub, 'node_modules'))) {
      log(\`Installing dependencies for adopted project: \${slug}\`);
      try {
        run('npm install --no-audit --no-fund', sub);
      } catch (err) {
        log(\`Notice: adopted project \${slug} npm install skipped (\${err.message})\`);
      }
    }
  }
}

// 6. Autocompile TypeScript & Vite production bundle
if (framework.runtime?.autoCompileOnLaunch !== false) {
  log('Auto-compiling full system application (npm run build)...');
  run('npm run build');
}

// 7. Boot full-stack Node + Vite + WebSocket + Hardware Bridge server
const portIdx = process.argv.indexOf('--port');
const targetPort = portIdx !== -1 && process.argv[portIdx + 1]
  ? process.argv[portIdx + 1]
  : String(process.env.PORT || framework.runtime?.defaultPort || 3000);

log(\`Starting Core Source App Launch Instance on http://localhost:\${targetPort} ...\`);
const serverProc = spawn('npx', ['tsx', 'server.ts'], {
  cwd: ROOT,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    PORT: targetPort,
    HYPERTERMINAL_FRAMEWORK_PRESET: framework.preset || 'adaptive-auto',
  },
});

if (process.argv.includes('--with-browser')) {
  setTimeout(() => {
    const appUrl = \`http://localhost:\${targetPort}\`;
    const flags = Array.isArray(framework.chromiumHardwareFlags) ? framework.chromiumHardwareFlags : [];
    const candidates = process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
      : process.platform === 'win32'
        ? ['chrome.exe', 'msedge.exe']
        : ['google-chrome', 'chromium', 'chromium-browser'];
    for (const bin of candidates) {
      try {
        spawn(bin, [...flags, appUrl], { detached: true, stdio: 'ignore' }).unref();
        log(\`Opened Chromium hardware-enabled instance (\${bin})\`);
        break;
      } catch {}
    }
  }, 2200);
}

serverProc.on('exit', (code) => process.exit(code ?? 0));
`;

  const launchSh = `#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 20+ is required to compile and launch HyperTerminal OS."
  exit 1
fi

echo "=== HyperTerminal Polyglot Quine OS :: Autocompile & Launch ==="
node scripts/autocompile-bootstrap.mjs "$@"
`;

  const launchBat = `@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (
  echo Node.js 20+ is required. Install from https://nodejs.org/
  exit /b 1
)
echo === HyperTerminal Polyglot Quine OS :: Autocompile & Launch ===
node scripts\\autocompile-bootstrap.mjs %*
`;

  const launchPs1 = `$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "Node.js 20+ is required. Install from https://nodejs.org/"
  exit 1
}
Write-Host "=== HyperTerminal Polyglot Quine OS :: Autocompile & Launch ===" -ForegroundColor Cyan
node scripts/autocompile-bootstrap.mjs @args
`;

  const startHereMd = `# HyperTerminal Polyglot Quine OS — Autocompile App Bundle

Framework Preset: **${preset}**
Generated: **${new Date().toISOString()}**
${options?.adoptedSummary ? `Bundled Adopted Project: **${options.adoptedSummary.name}** (\`${options.adoptedSummary.stack || 'workspace'}\`)` : ''}

## 1-Step Autocompile & Launch After Unzipping

### macOS / Linux
\`\`\`bash
chmod +x launch.sh
./launch.sh
\`\`\`

### Windows (CMD / PowerShell)
\`\`\`powershell
.\\launch.bat
# or:
.\\launch.ps1
\`\`\`

### Cross-Platform Node Bootstrap (Auto-installs, Compiles, & Launches)
\`\`\`bash
node scripts/autocompile-bootstrap.mjs --with-browser
\`\`\`

## Hardware & Network Capabilities (USB, WebAudio, Bluetooth BLE, Network Mesh)
- Configured in \`hyperterminal.framework.json\`.
- Always launch on \`http://localhost:3000\` (or HTTPS) so Chromium authorizes **WebUSB**, **WebAudio DSP**, **Web Bluetooth / BLE**, **Web Serial**, and **File System Access**.
- Add your \`GEMINI_API_KEY\` in \`.env\` (copied from \`.env.example\`) to activate live AI tool orchestration locally.
`;

  return {
    'hyperterminal.framework.json': frameworkJson,
    'scripts/autocompile-bootstrap.mjs': bootstrapMjs,
    'launch.sh': launchSh,
    'launch.bat': launchBat,
    'launch.ps1': launchPs1,
    'START_HERE.md': startHereMd,
  };
}

export async function downloadAutocompileAppZip(options?: {
  filename?: string;
  archiveName?: string;
  preset?: FrameworkPresetId;
  frameworkProfile?: Partial<AdaptiveFrameworkProfile>;
  adoptedProject?: AdoptedProjectContext | null;
  projectFiles?: Record<string, string>;
  includeAdoptedProject?: boolean;
}): Promise<{ ok: boolean; filename: string; bytes: number }> {
  let frameworkProfile = options?.frameworkProfile || null;
  let adoptedProject = options?.adoptedProject || null;
  let projectFiles = options?.projectFiles;

  if (!frameworkProfile && typeof window !== 'undefined') {
    try {
      const { adaptiveFrameworkService } = await import('./adaptiveFrameworkService');
      frameworkProfile = adaptiveFrameworkService.getProfile();
    } catch {
      // ignore
    }
  }

  if (options?.includeAdoptedProject && (!adoptedProject || !projectFiles) && typeof window !== 'undefined') {
    try {
      const { projectAdoptionService } = await import('./projectAdoptionService');
      if (projectAdoptionService.getActiveProject()) {
        const built = projectAdoptionService.buildProjectPayloadMap();
        adoptedProject = built.project;
        projectFiles = built.files;
      }
    } catch {
      // ignore if no active project
    }
  }

  const res = await fetch('/api/system/export-app-zip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      preset: options?.preset || frameworkProfile?.preset || 'adaptive-auto',
      frameworkProfile,
      adoptedProject:
        adoptedProject && projectFiles
          ? {
              slug: adoptedProject.slug,
              name: adoptedProject.name,
              stack: adoptedProject.stack,
              files: projectFiles,
            }
          : null,
    }),
  });

  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    throw new Error(errPayload?.error || `Autocompile ZIP export failed (HTTP ${res.status})`);
  }

  const arrayBuffer = await res.arrayBuffer();
  const outName = options?.filename || options?.archiveName || 'HyperTerminal-OS-Autocompile.zip';
  const blob = new Blob([arrayBuffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = outName.endsWith('.zip') ? outName : `${outName}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);

  return {
    ok: true,
    filename: a.download,
    bytes: arrayBuffer.byteLength,
  };
}
