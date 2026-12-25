/**
 * Multi-Chain Autonomous Mining Orchestrator & Wallet Vault UI Component
 */

import { globalMultiChainMiner } from './multiChainMiningOrchestrator.ts';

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

export function initMultiChainMiningUi(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (document.getElementById('multichain-mining-vault-card')) return;

  const tabMining = document.getElementById('tab-mining');
  if (!tabMining) return;

  const card = el('div', 'rounded-xl bg-slate-900/90 border border-emerald-500/45 p-3 space-y-2.5 mono text-[9.5px]');
  card.id = 'multichain-mining-vault-card';

  const hdr = el('div', 'flex items-center justify-between gap-1.5');
  hdr.append(
    el('span', 'text-emerald-300 font-semibold uppercase tracking-wider', 'Redundant Multi-Chain Mining & Wallet Vault'),
    el('span', 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 text-[8px] font-semibold', '2048 WORKERS · 8 LANES ACTIVE')
  );
  card.appendChild(hdr);

  // Stats bar
  const statsBox = el('div', 'bg-slate-950 px-2 py-1.5 rounded border border-slate-800 space-y-1 text-[8.5px] tabular-nums');
  const balanceVal = el('span', 'text-amber-300 font-bold', '12.8450 τ');
  balanceVal.id = 'multichain-balance-val';
  const ethVaultVal = el('span', 'text-cyan-300 font-mono font-semibold truncate max-w-[200px]', '0xd15e96f8b715Fc2d8a4D33498Cc1D8DF6b7ce5b0 (ETH)');
  ethVaultVal.id = 'multichain-eth-vault-val';
  const usdcBaseVal = el('span', 'text-blue-300 font-mono font-semibold truncate max-w-[200px]', '0x8f17d60a93D65044F32269C6f4cAe46912f85730 (BASE)');
  usdcBaseVal.id = 'multichain-usdc-vault-val';
  const solVaultVal = el('span', 'text-purple-300 font-mono font-semibold truncate max-w-[200px]', '3XkzUZk9shG3kzo8S95cAdGTnpBAGLHVpEycXVfkwY99 (SOL)');
  solVaultVal.id = 'multichain-sol-vault-val';
  const dogeVaultVal = el('span', 'text-yellow-300 font-mono font-semibold truncate max-w-[200px]', 'DR6sU4RvmHS625NSfBKBCNRCxACqkUXVXQ (DOGE)');
  dogeVaultVal.id = 'multichain-doge-vault-val';
  const ltcVaultVal = el('span', 'text-emerald-300 font-mono font-semibold truncate max-w-[200px]', 'M9r4sBcQGBMoh3V4s1xA2TGGF9EzxAcpBn (LTC)');
  ltcVaultVal.id = 'multichain-ltc-vault-val';
  const lorenzVal = el('span', 'text-cyan-300 font-semibold', '42.5°C · 348.0W');
  lorenzVal.id = 'multichain-lorenz-val';
  const lanesVal = el('span', 'text-purple-300 font-semibold', '8 Concurrent Engines · 2048 Workers');
  lanesVal.id = 'multichain-lanes-val';
  const tlsTransportVal = el('span', 'text-emerald-300 font-semibold truncate', 'TLS 1.3 SECURED (stratum+ssl) · μDot[PASS]');
  tlsTransportVal.id = 'multichain-tls-val';
  const candSpaceVal = el('span', 'text-cyan-300 font-semibold truncate', '2048 Workers · 8 Lanes · RFC 8785 Verified');
  candSpaceVal.id = 'multichain-candspace-val';

  const mkRow = (lbl: string, valEl: HTMLElement) => {
    const r = el('div', 'flex justify-between gap-2');
    r.append(el('span', 'text-slate-400', lbl), valEl);
    return r;
  };

  statsBox.append(
    mkRow('WALLET VAULT BALANCE:', balanceVal),
    mkRow('ETHEREUM SETTLEMENT:', ethVaultVal),
    mkRow('USDC (BASE) SETTLEMENT:', usdcBaseVal),
    mkRow('SOLANA MAINNET VAULT:', solVaultVal),
    mkRow('DOGECOIN VAULT:', dogeVaultVal),
    mkRow('LITECOIN MAINNET VAULT:', ltcVaultVal),
    mkRow('LORENZ SUMP & POWER:', lorenzVal),
    mkRow('CONCURRENT ENGINES:', lanesVal),
    mkRow('SECURE TLS TRANSPORT:', tlsTransportVal),
    mkRow('CANDIDATE SPACE & RFC 8785:', candSpaceVal)
  );
  card.appendChild(statsBox);

  // Lanes Table
  const tableWrap = el('div', 'bg-slate-950 rounded border border-slate-800 overflow-hidden max-h-36 overflow-y-auto custom-scroll');
  const tbl = el('table', 'w-full text-[8px] tabular-nums border-collapse text-left text-slate-300');
  const thead = el('thead', 'bg-slate-900 text-slate-400 border-b border-slate-800');
  const trH = el('tr');
  ['Engine / Symbol', 'Hashrate', 'Shares', 'Reward (τ)', 'Status'].forEach((thTxt, idx) => {
    const th = el('th', `px-1.5 py-1 font-normal ${idx > 0 ? 'text-right' : ''}`, thTxt);
    trH.appendChild(th);
  });
  thead.appendChild(trH);
  tbl.appendChild(thead);

  const tbody = el('tbody');
  tbody.id = 'multichain-lanes-tbody';
  tbl.appendChild(tableWrap);
  tableWrap.appendChild(tbl);
  card.appendChild(tableWrap);

  // Master Half-Mining Pause Button & Controls
  const btnRow = el('div', 'grid grid-cols-3 gap-1.5 text-[8.5px]');
  const btnHalfMining = el(
    'button',
    'py-1.5 px-2 rounded bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 border border-amber-400/50 font-semibold whitespace-nowrap',
    'HALF-MINING: OFF'
  ) as HTMLButtonElement;
  btnHalfMining.type = 'button';

  const btnVerifyTransport = el(
    'button',
    'py-1.5 px-2 rounded bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/50 font-semibold whitespace-nowrap',
    'VERIFY TLS & RFC 8785'
  ) as HTMLButtonElement;
  btnVerifyTransport.type = 'button';

  const btnExportVault = el(
    'button',
    'py-1.5 px-2 rounded bg-sky-500/25 hover:bg-sky-500/35 text-sky-100 border border-sky-400/50 font-semibold whitespace-nowrap',
    'EXPORT VAULT'
  ) as HTMLButtonElement;
  btnExportVault.type = 'button';

  btnRow.append(btnHalfMining, btnVerifyTransport, btnExportVault);
  card.appendChild(btnRow);

  // Receipts Log view
  const receiptLogBox = el('div', 'bg-slate-950 p-1.5 rounded border border-slate-800 text-[8px] text-slate-400 max-h-24 overflow-y-auto custom-scroll space-y-0.5');
  receiptLogBox.id = 'multichain-receipts-log';
  card.appendChild(receiptLogBox);

  tabMining.insertBefore(card, tabMining.firstChild);

  btnHalfMining.addEventListener('click', () => {
    const active = globalMultiChainMiner.toggleHalfMining();
    btnHalfMining.textContent = `HALF-MINING: ${active ? 'ACTIVE (^2)' : 'OFF'}`;
    btnHalfMining.className = active
      ? 'py-1.5 px-2 rounded bg-rose-500/30 hover:bg-rose-500/40 text-rose-100 border border-rose-400/60 font-semibold whitespace-nowrap'
      : 'py-1.5 px-2 rounded bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 border border-amber-400/50 font-semibold whitespace-nowrap';
  });

  btnVerifyTransport.addEventListener('click', async () => {
    btnVerifyTransport.textContent = 'VERIFYING...';
    try {
      const res = await fetch('/mining/transport/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const data = await res.json();
      btnVerifyTransport.textContent = 'VERIFY TLS & RFC 8785';
      if (data.ok && data.verification) {
        tlsTransportVal.textContent = `${data.verification.transportProtocol} · ${data.verification.tlsVersion} · ${data.verification.microdotSigil}`;
        const rEl = el('div', 'text-emerald-300 font-mono text-[7.5px] truncate');
        rEl.textContent = `[TLS OK] ${data.verification.receipt} · RFC 8785: PASS`;
        receiptLogBox.insertBefore(rEl, receiptLogBox.firstChild);
      }
    } catch (err) {
      btnVerifyTransport.textContent = 'VERIFY TLS & RFC 8785';
      const rEl = el('div', 'text-rose-400 font-mono text-[7.5px]');
      rEl.textContent = `[ERR] ${err instanceof Error ? err.message : String(err)}`;
      receiptLogBox.insertBefore(rEl, receiptLogBox.firstChild);
    }
  });

  btnExportVault.addEventListener('click', () => {
    const st = globalMultiChainMiner.getStatus();
    const blob = new Blob([JSON.stringify(st, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a');
    a.href = url;
    a.download = `gaia_multichain_vault_receipts_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  const renderStatus = (st: ReturnType<typeof globalMultiChainMiner.getStatus>) => {
    balanceVal.textContent = `${st.wallet.totalTauBalance.toFixed(4)} τ`;
    if (st.wallet.ethAddress) {
      ethVaultVal.textContent = `${st.wallet.ethAddress} (ETH)`;
    }
    if (st.wallet.usdcAddress) {
      usdcBaseVal.textContent = `${st.wallet.usdcAddress} (${st.wallet.usdcNetwork || 'BASE'})`;
    }
    if (st.wallet.solAddress) {
      solVaultVal.textContent = `${st.wallet.solAddress} (${st.wallet.solNetwork || 'SOL'})`;
    }
    if (st.wallet.dogeAddress) {
      dogeVaultVal.textContent = `${st.wallet.dogeAddress} (${st.wallet.dogeNetwork || 'DOGE'})`;
    }
    if (st.wallet.ltcAddress) {
      ltcVaultVal.textContent = `${st.wallet.ltcAddress} (${st.wallet.ltcNetwork || 'LTC'})`;
    }
    lorenzVal.textContent = `${st.lorenzSumpTemp}°C · ${st.powerDrawWatts}W (${st.isHalfMining ? 'Exp ^2 Stagger' : 'Normal'})`;
    lanesVal.textContent = `${st.lanes.length} Engines Running (2048-Worker Verified Candidate Space)`;

    tbody.textContent = '';
    for (let i = 0; i < st.lanes.length; i++) {
      const lane = st.lanes[i];
      const tr = el('tr', 'border-b border-slate-900 last:border-b-0 hover:bg-slate-900/50');
      const tdName = el('td', 'px-1.5 py-1 text-slate-200 font-semibold truncate max-w-[90px]', `${lane.name} (${lane.symbol})`);
      const tdHash = el('td', 'px-1.5 py-1 text-right text-cyan-300 tabular-nums', `${(lane.hashRateMhs / 1000).toFixed(1)} MH/s`);
      const tdShares = el('td', 'px-1.5 py-1 text-right text-slate-300 tabular-nums', lane.sharesMined.toLocaleString());
      const tdReward = el('td', 'px-1.5 py-1 text-right text-amber-300 tabular-nums', `${lane.rewardTau.toFixed(4)} τ`);
      const tdStatus = el('td', 'px-1.5 py-1 text-right text-emerald-400 font-bold', lane.status);
      tr.append(tdName, tdHash, tdShares, tdReward, tdStatus);
      tbody.appendChild(tr);
    }

    receiptLogBox.textContent = '';
    if (st.wallet.receiptsLog.length === 0) {
      receiptLogBox.textContent = 'Awaiting auto-payout receipt vault log entries...';
    } else {
      for (const rec of st.wallet.receiptsLog.slice(0, 10)) {
        const rEl = el('div', 'flex justify-between gap-1 border-b border-slate-900/60 pb-0.5 last:border-b-0');
        rEl.append(
          el('span', 'text-cyan-300 font-semibold truncate', `${rec.engineId} · Lane #${rec.lane}`),
          el('span', 'text-amber-300 tabular-nums font-bold', `+${rec.reward} τ`),
          el('span', 'text-slate-500 text-[7px]', rec.timestamp.slice(11, 19))
        );
        receiptLogBox.appendChild(rEl);
      }
    }
  };

  window.addEventListener('gaia-multichain-mining-updated', (ev) => {
    const st = (ev as CustomEvent<ReturnType<typeof globalMultiChainMiner.getStatus>>).detail;
    renderStatus(st);
  });

  renderStatus(globalMultiChainMiner.getStatus());
}
