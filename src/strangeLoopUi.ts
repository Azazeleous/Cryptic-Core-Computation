/**
 * Strange Loop, OpenQASM 3.0 Grover Parity & Primrose Eigen-Bridge UI (#tab-strangeloop)
 *
 * Renders:
 *  - HiDPI Canvas Primrose Eigen-Loop (2πe standardized loop + alternating golden-ray spirals)
 *  - Exact 5-qubit OpenQASM 3.0 Grover & Parity Lock verifier (k=0..6, peak 63001/65536 = 96.1319%)
 *  - Big-Endian (|0101⟩ = 0x5) ↔ Little-Endian (|1010⟩ = 0xA) complement duality & parity lock
 *  - Exponential Forward Sequence & Palindromic π-Tail Inversion (16 -> 256 -> 4096 -> 65536 -> 4096 -> 256 -> 16)
 *  - BERH Hermitian-Hamiltonian Boson Bridge (HERMES-PEP & HERMES-HAM inverse mirror + W <-> VV esserrette tag)
 *  - Tail-to-Tail 6-Spin Strange Loop recursion tree
 */

import { globalStrangeLoopEngine, StrangeLoopNode } from './strangeLoopEngine.ts';
import { GroverParityVerificationReport } from './quantumGroverParity.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderStrangeLoopPanel(container: HTMLElement): void {
  let currentTree: StrangeLoopNode = globalStrangeLoopEngine.getRoot();
  let currentReport: GroverParityVerificationReport = globalStrangeLoopEngine.getLatestQuantumReport();
  let selectedK = currentReport.iterations;
  let selectedShots = currentReport.shots;
  let selectedSeed = currentReport.seed;
  let primrosePhase = 0;
  let animStarted = false;

  function drawPrimroseCanvas(): void {
    const canvas = container.querySelector('#strangeloop-primrose-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || canvas.clientWidth || 320));
    const h = Math.max(150, Math.round(rect.height || canvas.clientHeight || 165));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Deep cosmic radial backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#1e1b4b');
    bg.addColorStop(0.6, '#090d1f');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const R = Math.min(w, h) * 0.37;

    // 1. Standardized 2π reference ring & π/2 quarter-wave ceiling marker
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // π/2 ceiling arc vs current Grover angle (2k+1)*θ
    const groverAngle = currentReport.rotationAngleRad;
    ctx.strokeStyle = groverAngle > Math.PI / 2 ? '#fbbf24' : '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.94, -Math.PI / 2, -Math.PI / 2 + groverAngle);
    ctx.stroke();

    // π/2 ceiling tick
    const ceilX = cx + R * Math.cos(0);
    const ceilY = cy + R * Math.sin(0);
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(ceilX, ceilY, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // 2. Alternating Golden-Angle Spiral Rays (137.507764°)
    const goldenRad = (137.507764 * Math.PI) / 180;
    const rayCount = 48;
    for (let i = 1; i <= rayCount; i++) {
      const paritySign = i % 2 === 0 ? 1 : -1;
      const theta = i * goldenRad + primrosePhase * 0.35 * paritySign;
      const rad = R * 0.14 + Math.sqrt(i / rayCount) * (R * 0.84);
      const px = cx + rad * Math.cos(theta);
      const py = cy + rad * Math.sin(theta);

      ctx.strokeStyle =
        paritySign > 0 ? 'rgba(251, 191, 36, 0.28)' : 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = paritySign > 0 ? '#fbbf24' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(px, py, i % 6 === 0 ? 2.1 : 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Primrose 6-Petal Eigen-Curve (solved at 6th spin)
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const petals = currentReport.berhBridge.primroseEigenPetals; // 6
    const steps = 180;
    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * Math.PI * 2;
      const amp = 0.36 + 0.56 * Math.abs(Math.cos((petals * 0.5) * t + primrosePhase));
      const rx = cx + R * amp * Math.cos(t);
      const ry = cy + R * amp * Math.sin(t);
      if (s === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.stroke();

    // 4. Big-Endian (0x5) & Little-Endian (0xA) Dual Complement Axis
    const beAngle = -Math.PI / 2 + groverAngle;
    const leAngle = beAngle + Math.PI;
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + R * 0.72 * Math.cos(beAngle), cy + R * 0.72 * Math.sin(beAngle));
    ctx.lineTo(cx + R * 0.72 * Math.cos(leAngle), cy + R * 0.72 * Math.sin(leAngle));
    ctx.stroke();

    // HUD labels
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(
      `PRIMROSE 6-SPIN EIGEN · k=${currentReport.iterations} (${currentReport.exactFractionStr} = ${currentReport.targetProbabilityPct.toFixed(4)}%)`,
      6,
      11
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = currentReport.parityInvariantPassed ? '#34d399' : '#f43f5e';
    ctx.fillText(
      `P=${currentReport.endianDuality.bigEndian.parity} · ERR=${currentReport.parityErrors}`,
      w - 6,
      11
    );
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(
      `2πe=${currentReport.berhBridge.twoPiExpLoopScale.toFixed(3)} · θ₇=${currentReport.rotationAngleRad.toFixed(4)} rad`,
      6,
      h - 6
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c084fc';
    ctx.fillText(`BERH: W↔VV`, w - 6, h - 6);
  }

  function startAnimation(): void {
    if (animStarted) return;
    animStarted = true;
    const tick = () => {
      const tabEl = document.getElementById('tab-strangeloop');
      if (tabEl && !tabEl.classList.contains('hidden')) {
        primrosePhase += 0.018;
        drawPrimroseCanvas();
      }
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  }

  function renderTreeHTML(node: StrangeLoopNode): string {
    const isRunning = node.status === 'RUNNING';
    const isVerified = node.status === 'VERIFIED' || node.status === 'RECURSED';
    const badgeClass = isRunning
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/45'
      : isVerified
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45'
      : 'bg-slate-900/70 text-slate-400 border-slate-700/70';

    return `
      <div class="border ${badgeClass} rounded-lg p-2.5 mb-2 transition-all">
        <div class="flex items-center justify-between gap-1 mb-1">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="px-1.5 py-0.5 rounded bg-slate-950 text-cyan-300 border border-cyan-500/30 text-[8px] font-bold">SPIN #${node.depth}</span>
            <span class="font-bold text-[9.5px] text-slate-100 truncate">${escapeHtml(node.phase)}</span>
          </div>
          <span class="text-[8px] px-1.5 py-0.5 rounded border ${badgeClass} font-semibold">${escapeHtml(node.status)}</span>
        </div>
        <div class="grid grid-cols-3 gap-1 text-[8px] my-1.5">
          <div class="bg-slate-950/85 p-1.5 rounded border border-slate-800">
            <div class="text-slate-400">BE q[0..3]</div>
            <div class="text-cyan-200 font-bold">|${node.quantumState.bigEndianBits.join('')}⟩ ${escapeHtml(node.quantumState.bigEndianHex)}</div>
          </div>
          <div class="bg-slate-950/85 p-1.5 rounded border border-slate-800">
            <div class="text-slate-400">LE q[3..0]</div>
            <div class="text-purple-200 font-bold">|${node.quantumState.littleEndianBits.join('')}⟩ ${escapeHtml(node.quantumState.littleEndianHex)}</div>
          </div>
          <div class="bg-slate-950/85 p-1.5 rounded border border-slate-800">
            <div class="text-slate-400">Grover / Parity</div>
            <div class="text-emerald-300 font-bold">${escapeHtml(node.quantumState.groverFraction)} | P=${node.quantumState.parity}</div>
          </div>
        </div>
        <div class="flex items-center justify-between text-[8px] text-slate-400 bg-slate-950/60 px-2 py-1 rounded border border-slate-800/80">
          <span class="truncate">${escapeHtml(node.containerSecurity.sandboxId)}</span>
          <span class="text-emerald-400 font-semibold">+${node.containerSecurity.netSumGain}%</span>
        </div>
        ${
          node.children.length > 0
            ? `<div class="mt-2 pl-2.5 border-l border-cyan-500/30">${node.children.map(renderTreeHTML).join('')}</div>`
            : `<div class="mt-2 text-center text-[8px] text-cyan-300 bg-cyan-950/25 py-1 rounded border border-cyan-500/25">↺ TAIL-TO-TAIL 6TH SPIN PARITY SOLVED (W ↔ VV CLOSED)</div>`
        }
      </div>
    `;
  }

  function updateView(): void {
    const r = currentReport;
    const d = r.endianDuality;
    const berh = r.berhBridge;

    container.innerHTML = `
      <div class="space-y-2.5">
        <!-- 1. Primrose Eigen-Loop & Controls -->
        <div class="rounded-xl bg-slate-900/85 border border-purple-500/40 p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-amber-300 uppercase tracking-wider">
                Primrose Eigen · OpenQASM 3.0 &amp; BERH
              </div>
              <div class="text-[8px] text-slate-400">
                π/2 Ceiling Peak: 63001/65536 (96.1319%) · Palindromic π-Tail Unwind · 6th-Spin Parity Lock
              </div>
            </div>
            <span class="px-1.5 py-0.5 rounded text-[8px] font-bold ${
              r.parityInvariantPassed
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
            }">${r.parityInvariantPassed ? 'PARITY LOCKED (0 ERR)' : 'PARITY FAULT'}</span>
          </div>

          <canvas id="strangeloop-primrose-canvas" class="w-full h-40 rounded-lg bg-slate-950 border border-purple-500/30"></canvas>

          <div class="grid grid-cols-3 gap-1.5 text-[8.5px]">
            <label class="space-y-0.5">
              <span class="text-slate-400 text-[7.5px]">GROVER SPINS (k)</span>
              <select id="sl-grover-k" class="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-amber-200 font-semibold outline-none">
                ${[0, 1, 2, 3, 4, 5, 6]
                  .map(
                    (k) =>
                      `<option value="${k}" ${k === selectedK ? 'selected' : ''}>k=${k}${
                        k === 3 ? ' (96.13% PEAK)' : k === 2 ? ' (QASM3)' : k === 6 ? ' (6TH SPIN)' : ''
                      }</option>`
                  )
                  .join('')}
              </select>
            </label>
            <label class="space-y-0.5">
              <span class="text-slate-400 text-[7.5px]">SHOTS</span>
              <select id="sl-grover-shots" class="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-cyan-200 font-semibold outline-none">
                ${[1000, 10000, 50000]
                  .map((s) => `<option value="${s}" ${s === selectedShots ? 'selected' : ''}>${s.toLocaleString()}</option>`)
                  .join('')}
              </select>
            </label>
            <label class="space-y-0.5">
              <span class="text-slate-400 text-[7.5px]">RNG SEED</span>
              <input id="sl-grover-seed" type="number" value="${selectedSeed}" class="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-emerald-200 font-semibold outline-none" />
            </label>
          </div>

          <div class="grid grid-cols-2 gap-1.5 text-[9px]">
            <button id="btn-sl-verify-qasm" type="button" class="py-1.5 px-2 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-100 border border-cyan-400/45 font-semibold">RUN QASM3 + BERH AUDIT</button>
            <button id="btn-sl-peak-k3" type="button" class="py-1.5 px-2 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 border border-amber-400/45 font-semibold">LOCK k=3 π/2 PEAK</button>
          </div>
        </div>

        <!-- 2. Big-Endian & Little-Endian Pair Duality -->
        <div class="rounded-xl bg-slate-900/80 border border-cyan-500/35 p-2.5 space-y-1.5">
          <div class="flex items-center justify-between text-[9px]">
            <span class="text-cyan-300 font-semibold uppercase">1. Big / Little-Endian Duality (0101 ↔ 1010)</span>
            <span class="text-emerald-300 font-bold">0101 ⊕ 1010 = ${d.xorComplementBinary} (${d.xorComplementDec})</span>
          </div>
          <div class="grid grid-cols-2 gap-1.5 text-[8px]">
            <div class="bg-slate-950 p-1.5 rounded border border-slate-800">
              <div class="text-slate-400">Big-Endian (${escapeHtml(d.bigEndian.layout)})</div>
              <div class="text-cyan-200 font-bold">${escapeHtml(d.bigEndian.ket)} · ${escapeHtml(d.bigEndian.hex)}</div>
            </div>
            <div class="bg-slate-950 p-1.5 rounded border border-slate-800">
              <div class="text-slate-400">Little-Endian (${escapeHtml(d.littleEndian.layout)})</div>
              <div class="text-purple-200 font-bold">${escapeHtml(d.littleEndian.ket)} · ${escapeHtml(d.littleEndian.hex)}</div>
            </div>
          </div>
          <div class="bg-slate-950 px-2 py-1 rounded border border-slate-800 text-[8px] text-slate-300 flex justify-between">
            <span>Sum: ${d.bigEndian.dec} + ${d.littleEndian.dec} = ${d.algebraicSum} (2⁴-1)</span>
            <span class="text-emerald-300">P = q[0]⊕q[1]⊕q[2]⊕q[3] = ${d.bigEndian.parity}</span>
          </div>
        </div>

        <!-- 3. Exponential Forward & Palindromic π-Tail Inversion -->
        <div class="rounded-xl bg-slate-900/80 border border-amber-500/35 p-2.5 space-y-1.5">
          <div class="flex items-center justify-between text-[9px]">
            <span class="text-amber-300 font-semibold uppercase">2. Forward 2⁴ᵏ⁺⁴ &amp; Palindromic π-Tail</span>
            <span class="text-slate-400 text-[8px]">θ = arcsin(1/4)</span>
          </div>
          <div class="space-y-1 text-[8px]">
            ${r.sweep0to6
              .map(
                (pt) => `
              <div class="flex items-center justify-between px-1.5 py-1 rounded border ${
                pt.k === r.iterations
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-100 font-bold'
                  : 'bg-slate-950 border-slate-800/80 text-slate-300'
              }">
                <span>k=${pt.k} (${pt.thetaMultiple}θ=${pt.angleRad.toFixed(3)}r)</span>
                <span class="${pt.k === 3 ? 'text-amber-300' : 'text-cyan-300'}">${pt.exactFraction} (${pt.targetProbPct.toFixed(4)}%)</span>
                <span class="text-purple-300">↔ 1/${pt.palindromicMirrorDenom}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <!-- 4. Exact Statevector & Shot Sampling Readout -->
        <div class="rounded-xl bg-slate-900/80 border border-emerald-500/35 p-2.5 space-y-1.5">
          <div class="flex items-center justify-between text-[9px]">
            <span class="text-emerald-300 font-semibold uppercase">3. Statevector &amp; ${r.shots.toLocaleString()} Shot Parity Lock</span>
            <span class="text-emerald-400 font-bold">Mismatches: ${r.parityErrors}</span>
          </div>
          <div class="bg-slate-950 p-2 rounded border border-slate-800 text-[8px] space-y-0.5 max-h-36 overflow-y-auto custom-scroll">
            ${r.statevectorEntries
              .slice(0, 8)
              .map(
                (e) => `
              <div class="flex justify-between ${e.isTarget ? 'text-emerald-300 font-bold' : 'text-slate-400'}">
                <span>q=${e.qBe} | p[0]=${e.pBit}</span>
                <span>amp=${e.ampRe >= 0 ? '+' : ''}${e.ampRe.toFixed(5)}</span>
                <span>${e.probPct.toFixed(4)}%${e.isTarget ? ' ★' : ''}</span>
              </div>
            `
              )
              .join('')}
          </div>
          <div class="bg-slate-950 p-2 rounded border border-slate-800 text-[8px] space-y-0.5">
            <div class="text-slate-400 mb-0.5">Top Shot Outcomes (seed=${r.seed}):</div>
            ${r.topShotCounts
              .slice(0, 4)
              .map(
                (s) => `
              <div class="flex justify-between ${s.isTarget ? 'text-cyan-300 font-bold' : 'text-slate-400'}">
                <span>${escapeHtml(s.label)}</span>
                <span>${s.count.toLocaleString()} (${s.pct.toFixed(2)}%)</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <!-- 5. BERH Rosen-Einstein-Hamiltonian Boson Bridge -->
        <div class="rounded-xl bg-slate-900/80 border border-fuchsia-500/35 p-2.5 space-y-1.5">
          <div class="flex items-center justify-between text-[9px]">
            <span class="text-fuchsia-300 font-semibold uppercase">4. BERH Bridge (HERMES-PEP + HAM)</span>
            <span class="text-emerald-300 text-[8px] font-bold">${escapeHtml(berh.dualTag)}</span>
          </div>
          <div class="grid grid-cols-2 gap-1 text-[8px]">
            <div class="bg-slate-950 p-1.5 rounded border border-slate-800">
              <div class="text-slate-400">HERMES-PEP (*-Palindromic)</div>
              <div class="${berh.hermesPepPassed ? 'text-emerald-300' : 'text-rose-300'} font-bold">
                ${berh.hermesPepPassed ? 'PROVED' : 'FAIL'} · err=${berh.hermesPepMaxBackwardError.toExponential(1)}
              </div>
            </div>
            <div class="bg-slate-950 p-1.5 rounded border border-slate-800">
              <div class="text-slate-400">HERMES-HAM &amp; Cayley</div>
              <div class="${berh.hermesHamPassed ? 'text-emerald-300' : 'text-rose-300'} font-bold">
                ${berh.hermesHamPassed ? 'PROVED' : 'FAIL'} · J-err=${
                  berh.hermesCayleyUnitarityError !== null
                    ? berh.hermesCayleyUnitarityError.toExponential(1)
                    : 'SINGULAR'
                }
              </div>
            </div>
          </div>
          <div class="bg-slate-950 p-1.5 rounded border border-slate-800 text-[7.5px] text-slate-300 space-y-0.5">
            <div>Bridge ID: <span class="text-cyan-300">${escapeHtml(berh.bridgeId)}</span> · Chain: ${berh.hermesLedgerCount} (${berh.hermesLedgerChainValid ? 'VALID' : 'BROKEN'})</div>
            ${berh.mirrorPairsSample
              .slice(0, 4)
              .map(
                (m) => `
              <div class="flex justify-between text-slate-400">
                <span>λ_${m.index} ↔ λ_${m.partnerIndex} (${escapeHtml(m.pairType)})</span>
                <span>${m.eigenvalueRe !== null ? `${m.eigenvalueRe.toFixed(3)}${(m.eigenvalueIm ?? 0) >= 0 ? '+' : ''}${(m.eigenvalueIm ?? 0).toFixed(3)}i` : '∞'}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <!-- 6. OpenQASM 3.0 Source Preview -->
        <details class="rounded-xl bg-slate-900/80 border border-slate-700 p-2.5">
          <summary class="cursor-pointer text-[9px] text-sky-300 font-semibold uppercase select-none">5. OpenQASM 3.0 Source (ctrl(3) @ z + Parity Lock)</summary>
          <pre id="sl-qasm-pre" class="mt-2 bg-slate-950 p-2 rounded border border-slate-800 text-[7.5px] text-slate-300 max-h-40 overflow-y-auto custom-scroll whitespace-pre-wrap"></pre>
        </details>

        <!-- 7. Tail-to-Tail 6-Spin Strange Loop Tree -->
        <div class="rounded-xl bg-slate-900/80 border border-purple-500/35 p-2.5 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-purple-300 font-semibold uppercase text-[9px]">6. Tail-to-Tail 6-Spin Strange Loop</span>
            <div class="flex items-center gap-1.5">
              <button id="step-loop-btn" type="button" class="px-2 py-1 bg-cyan-600/80 hover:bg-cyan-500 text-white text-[8.5px] font-bold rounded border border-cyan-400/40">Step ↺</button>
              <button id="reset-loop-btn" type="button" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[8.5px] font-bold rounded border border-slate-600">Reset</button>
            </div>
          </div>
          <div>${renderTreeHTML(currentTree)}</div>
        </div>
      </div>
    `;

    // Safely assign QASM3 text via textContent
    const qasmPre = container.querySelector('#sl-qasm-pre');
    if (qasmPre) {
      qasmPre.textContent = currentReport.qasm3Source;
    }

    const kSel = container.querySelector('#sl-grover-k') as HTMLSelectElement | null;
    const shotsSel = container.querySelector('#sl-grover-shots') as HTMLSelectElement | null;
    const seedInput = container.querySelector('#sl-grover-seed') as HTMLInputElement | null;

    const runVerification = async (overrideK?: number) => {
      const k = overrideK !== undefined ? overrideK : Number(kSel?.value ?? selectedK);
      const shots = Number(shotsSel?.value ?? selectedShots);
      const seed = Number(seedInput?.value ?? selectedSeed);
      selectedK = k;
      selectedShots = shots;
      selectedSeed = seed;

      try {
        const res = await fetch('/v1/quantum/grover-parity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ iterations: k, shots, seed }),
        });
        const data = await res.json();
        if (data.ok && data.report) {
          currentReport = data.report as GroverParityVerificationReport;
          currentTree = globalStrangeLoopEngine.runQuantumVerification({ iterations: k, shots, seed }) && globalStrangeLoopEngine.getRoot();
          updateView();
          return;
        }
      } catch {
        // Fallback to local exact simulator if offline
      }

      currentReport = globalStrangeLoopEngine.runQuantumVerification({
        iterations: k,
        shots,
        seed,
      });
      currentTree = globalStrangeLoopEngine.getRoot();
      updateView();
    };

    container.querySelector('#btn-sl-verify-qasm')?.addEventListener('click', () => {
      void runVerification();
    });
    container.querySelector('#btn-sl-peak-k3')?.addEventListener('click', () => {
      void runVerification(3);
    });
    kSel?.addEventListener('change', () => {
      void runVerification();
    });
    shotsSel?.addEventListener('change', () => {
      void runVerification();
    });

    container.querySelector('#step-loop-btn')?.addEventListener('click', () => {
      currentTree = globalStrangeLoopEngine.stepRecursion();
      updateView();
    });
    container.querySelector('#reset-loop-btn')?.addEventListener('click', () => {
      currentTree = globalStrangeLoopEngine.reset();
      updateView();
    });

    drawPrimroseCanvas();
    startAnimation();
  }

  updateView();
}

export function initStrangeLoopUi(): void {
  if (typeof document === 'undefined') return;
  const container = document.getElementById('tab-strangeloop');
  if (container) {
    renderStrangeLoopPanel(container);
  }
}
