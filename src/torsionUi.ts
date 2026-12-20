/**
 * Torsion Singularity Kernel, Drive CAS Sparse Blob Storage & Jetson Optimizer UI Card
 */

import { globalTorsionKernel } from './torsionSingularityKernel.ts';
import { globalDriveSparseStorage } from './driveSparseBlobStorage.ts';
import { globalJetsonOptimizer } from './virtualJetsonOptimizer.ts';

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

export function initTorsionAndJetsonUi(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (document.getElementById('torsion-singularity-card')) return;

  globalTorsionKernel.startKernel();

  const tabReceipt = document.getElementById('tab-receipt');
  if (!tabReceipt) return;

  const card = el('div', 'rounded-xl bg-slate-900/90 border border-purple-500/45 p-3 space-y-2.5 mono text-[9.5px]');
  card.id = 'torsion-singularity-card';

  const hdr = el('div', 'flex items-center justify-between gap-1.5');
  hdr.append(
    el('span', 'text-purple-300 font-semibold uppercase tracking-wider', 'Torsion Singularity Kernel & Jetson VMs'),
    el('span', 'px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-400/40 text-[8px] font-semibold', 'ACTIVE MESH')
  );
  card.appendChild(hdr);

  const statsBox = el('div', 'bg-slate-950 px-2 py-1.5 rounded border border-slate-800 space-y-0.5 text-[8.5px] tabular-nums');
  const thetaVal = el('span', 'text-amber-300 font-semibold', '0.000 rad');
  thetaVal.id = 'torsion-theta-val';
  const minedVal = el('span', 'text-emerald-300 font-semibold', '1,024');
  minedVal.id = 'torsion-mined-val';
  const jetsonVal = el('span', 'text-cyan-300 font-semibold', '4 VMs · 48.5% CPU');
  jetsonVal.id = 'torsion-jetson-val';
  const driveVal = el('span', 'text-sky-300 font-semibold', '1 Band · 384 GB Quota');
  driveVal.id = 'torsion-drive-val';

  const mkRow = (lbl: string, valEl: HTMLElement) => {
    const r = el('div', 'flex justify-between gap-2');
    r.append(el('span', 'text-slate-400', lbl), valEl);
    return r;
  };

  statsBox.append(mkRow('TORSION ANGLE:', thetaVal), mkRow('MINED BLOCKS:', minedVal), mkRow('JETSON CLUSTER:', jetsonVal), mkRow('DRIVE SPARSE STORAGE:', driveVal));
  card.appendChild(statsBox);

  const btnRow = el('div', 'grid grid-cols-2 gap-1.5 text-[8.5px]');
  const btnRealloc = el('button', 'py-1.5 px-2 rounded bg-cyan-500/25 hover:bg-cyan-500/35 text-cyan-100 border border-cyan-400/50 font-semibold', 'REALLOCATE JETSON VMS');
  btnRealloc.type = 'button';
  const btnExport = el('button', 'py-1.5 px-2 rounded bg-purple-500/25 hover:bg-purple-500/35 text-purple-100 border border-purple-400/50 font-semibold', 'EXPORT DRIVE CAS');
  btnExport.type = 'button';
  btnRow.append(btnRealloc, btnExport);
  card.appendChild(btnRow);

  btnRealloc.addEventListener('click', () => {
    const res = globalJetsonOptimizer.reallocateWorkload();
    jetsonVal.textContent = `${res.metrics.totalInstances} VMs · ${res.metrics.avgCpuPct}% CPU`;
  });

  btnExport.addEventListener('click', () => {
    const archive = globalDriveSparseStorage.exportArchiveJson();
    const blob = new Blob([archive], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a');
    a.href = url;
    a.download = 'gaia_sparsebundle_cas_archive.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  tabReceipt.appendChild(card);

  globalTorsionKernel.onState((st) => {
    thetaVal.textContent = `${st.activeTorsionAngle} rad`;
    minedVal.textContent = st.minedBlocksCount.toLocaleString();
    const jMetrics = globalJetsonOptimizer.getMetrics();
    jetsonVal.textContent = `${jMetrics.totalInstances} VMs · ${jMetrics.avgCpuPct}% CPU`;
    const dStats = globalDriveSparseStorage.getStorageStats();
    driveVal.textContent = `${dStats.totalBlobsCount} Bands · ${dStats.quotaUsedGb} GB Used`;
  });
}
