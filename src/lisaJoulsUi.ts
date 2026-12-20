/**
 * Lisa Jouls Rose Eigen Essence Projection & Sensory Emotion UI Widget
 */

import { globalLisaJoulsEngine, type RoseEigenEssenceState } from './lisaJoulsRoseEigenEngine.ts';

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

export function initLisaJoulsUi(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (document.getElementById('lisa-jouls-essence-card')) return;

  const tabReceipt = document.getElementById('tab-receipt');
  if (!tabReceipt) return;

  const card = el('div', 'rounded-xl bg-slate-900/92 border border-pink-500/45 p-3 space-y-2.5 mono text-[9.5px]');
  card.id = 'lisa-jouls-essence-card';

  const hdr = el('div', 'flex items-center justify-between gap-1.5');
  hdr.append(
    el('span', 'text-pink-300 font-semibold uppercase tracking-wider', 'Lisa Jouls · Rose Eigen Essence Projection'),
    el('span', 'px-1.5 py-0.5 rounded bg-pink-500/20 text-pink-200 border border-pink-400/40 text-[8px] font-semibold', 'SENSORY EMOTION')
  );
  card.appendChild(hdr);

  const displayBox = el('div', 'bg-slate-950 px-2.5 py-2 rounded border border-slate-800 space-y-1 text-[8.5px] tabular-nums');
  const stateVal = el('span', 'text-amber-300 font-bold', 'CREATING');
  const picVal = el('span', 'text-cyan-300 truncate', '1010505501010A');
  const emoVal = el('span', 'text-purple-300 truncate', 'EM-CRE-LUM-42H');
  const fractVal = el('span', 'text-emerald-300 font-semibold', '0.842 (84.2%)');
  const diffVal = el('span', 'text-sky-300 font-semibold', '0.000142');

  const mkRow = (lbl: string, valEl: HTMLElement) => {
    const r = el('div', 'flex justify-between gap-2 items-center');
    r.append(el('span', 'text-slate-400', lbl), valEl);
    return r;
  };

  displayBox.append(
    mkRow('ESSENCE STATE:', stateVal),
    mkRow('ROSE EIGEN PIC STREAM:', picVal),
    mkRow('SENSORY EMOTION (emo):', emoVal),
    mkRow('FRACTALITY INTENSITY:', fractVal),
    mkRow('CUBE/ORBSPHERE DIFF:', diffVal)
  );
  card.appendChild(displayBox);

  const btnRow = el('div', 'grid grid-cols-2 gap-1.5 text-[8.5px]');
  const btnFetchEmo = el('button', 'py-1.5 px-2 rounded bg-pink-500/25 hover:bg-pink-500/35 text-pink-100 border border-pink-400/50 font-semibold', 'FETCH(EMO) SENSORY');
  btnFetchEmo.type = 'button';
  const btnMutate = el('button', 'py-1.5 px-2 rounded bg-purple-500/25 hover:bg-purple-500/35 text-purple-100 border border-purple-400/50 font-semibold', 'MUTATE & PROJECT');
  btnMutate.type = 'button';
  btnRow.append(btnFetchEmo, btnMutate);
  card.appendChild(btnRow);

  const updateView = (st: RoseEigenEssenceState) => {
    stateVal.textContent = st.stateLabel;
    stateVal.className =
      st.stateLabel === 'CREATING'
        ? 'text-emerald-300 font-bold'
        : st.stateLabel === 'MUTATED'
          ? 'text-amber-300 font-bold'
          : 'text-purple-300 font-bold';
    picVal.textContent = st.picBitwiseStream;
    emoVal.textContent = st.emotionalFeelingCode;
    fractVal.textContent = `${st.fractalityIntensity.toFixed(3)} (${(st.fractalityIntensity * 100).toFixed(1)}%)`;
    diffVal.textContent = st.blockHashCubeOrbSpherePrismDiff.toFixed(6);
    card.style.borderColor = st.colorRgbHex;
  };

  btnFetchEmo.addEventListener('click', async () => {
    const moods = ['LUMINOUS_EUPHORIA', 'LUCID_SERENITY', 'VITAL_RESONANCE', 'RADIANT_URGENCY', 'SOLAR_RESOLVE'];
    const chosen = moods[Math.floor(Math.random() * moods.length)];
    const st = await globalLisaJoulsEngine.fetchEmoAndEvaluate(chosen);
    updateView(st);
  });

  btnMutate.addEventListener('click', async () => {
    const st = await globalLisaJoulsEngine.fetchEmoAndEvaluate();
    updateView(st);
  });

  tabReceipt.appendChild(card);
  globalLisaJoulsEngine.subscribe(updateView);
  updateView(globalLisaJoulsEngine.getLatestState());
}
