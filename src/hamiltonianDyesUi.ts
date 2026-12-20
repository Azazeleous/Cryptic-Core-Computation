/**
 * Hamiltonian Dyes V6.2 & Universal Binary Ledger UI Widget
 */

import { globalHamiltonianLedger } from './hamiltonianDyesEngine.ts';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function initHamiltonianDyesUi(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (document.getElementById('hamiltonian-dyes-card')) return;

  const tabReceipt = document.getElementById('tab-receipt');
  if (!tabReceipt) return;

  const card = el('div', 'rounded-xl bg-slate-900/92 border border-emerald-500/45 p-3 space-y-2.5 mono text-[9.5px]');
  card.id = 'hamiltonian-dyes-card';

  const hdr = el('div', 'flex items-center justify-between gap-1.5');
  hdr.append(
    el('span', 'text-emerald-300 font-semibold uppercase tracking-wider', 'Hamiltonian Dyes V6.2 · Universal Binary Ledger'),
    el('span', 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 text-[8px] font-semibold', 'LINKED MESH')
  );
  card.appendChild(hdr);

  const displayBox = el('div', 'bg-slate-950 px-2.5 py-2 rounded border border-slate-800 space-y-1 text-[8.5px] tabular-nums');
  const recordCountVal = el('span', 'text-amber-300 font-bold', '1 Record');
  const headHashVal = el('span', 'text-cyan-300 truncate', '00000000000000000000000000000000');
  const statusVal = el('span', 'text-emerald-300 font-bold', 'VALID (0 Failures)');

  const mkRow = (lbl: string, valEl: HTMLElement) => {
    const r = el('div', 'flex justify-between gap-2 items-center');
    r.append(el('span', 'text-slate-400', lbl), valEl);
    return r;
  };

  displayBox.append(
    mkRow('LEDGER RECORDS:', recordCountVal),
    mkRow('HEAD CHAIN HASH:', headHashVal),
    mkRow('INTEGRITY STATUS:', statusVal)
  );
  card.appendChild(displayBox);

  const btnRow = el('div', 'grid grid-cols-2 gap-1.5 text-[8.5px]');
  const btnAppend = el('button', 'py-1.5 px-2 rounded bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/50 font-semibold', 'APPEND DYE RECORD');
  btnAppend.type = 'button';
  const btnVerify = el('button', 'py-1.5 px-2 rounded bg-cyan-500/25 hover:bg-cyan-500/35 text-cyan-100 border border-cyan-400/50 font-semibold', 'VERIFY LEDGER CHAIN');
  btnVerify.type = 'button';
  btnRow.append(btnAppend, btnVerify);
  card.appendChild(btnRow);

  const refreshState = () => {
    const recs = globalHamiltonianLedger.getRecords();
    const v = globalHamiltonianLedger.verify();
    recordCountVal.textContent = `${recs.length} Record(s)`;
    headHashVal.textContent = v.headHash.slice(0, 24) + '...';
    statusVal.textContent = v.valid ? 'VALID (0 Failures)' : 'INVALID CHAIN';
    statusVal.className = v.valid ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold';
  };

  // Seed initial record
  globalHamiltonianLedger.append('genesis_dye', 'HD-INIT', { version: '6.2.0', status: 'LOCKED' });
  refreshState();

  btnAppend.addEventListener('click', () => {
    const idx = globalHamiltonianLedger.getRecords().length + 1;
    globalHamiltonianLedger.append('dyes_orientation', `HD-CLI-${idx}`, {
      timestamp: new Date().toISOString(),
      entropy: Math.random(),
      primeStride: '39-digit-coprime',
    });
    refreshState();
  });

  btnVerify.addEventListener('click', () => {
    refreshState();
  });

  tabReceipt.appendChild(card);
}
