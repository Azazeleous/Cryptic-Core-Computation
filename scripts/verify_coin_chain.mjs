#!/usr/bin/env node
/**
 * verify_coin_chain — read-only Bitcoin Core JSON-RPC admission probe.
 *
 * Required environment:
 *   BITCOIN_RPC_URL
 *   Either BITCOIN_RPC_COOKIE_FILE OR BITCOIN_RPC_USER + BITCOIN_RPC_PASSWORD
 *
 * The probe performs no writes, transaction submission, wallet access, or
 * credential output. A local fixture is never treated as live-chain evidence.
 */
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const MAINNET_GENESIS_HASH =
  '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f';
const HASH_RE = /^[0-9a-f]{64}$/i;
const CHAINWORK_RE = /^[0-9a-f]+$/i;
let rpcId = 0;

function rpcAuthorization() {
  const cookieFile = process.env.BITCOIN_RPC_COOKIE_FILE;
  if (cookieFile) {
    return fs.readFile(cookieFile, 'utf8').then((value) => {
      const cookie = value.trim();
      if (!cookie || !cookie.includes(':')) {
        throw new Error('Bitcoin Core cookie file is malformed');
      }
      return Buffer.from(cookie).toString('base64');
    });
  }

  const user = process.env.BITCOIN_RPC_USER;
  const password = process.env.BITCOIN_RPC_PASSWORD;
  if (!user || !password) {
    throw new Error(
      'Missing Bitcoin Core credentials: configure BITCOIN_RPC_COOKIE_FILE or both BITCOIN_RPC_USER and BITCOIN_RPC_PASSWORD',
    );
  }
  return Promise.resolve(Buffer.from(user + ':' + password).toString('base64'));
}

async function rpc(method, params = [], timeoutMs = 15000) {
  const endpoint = process.env.BITCOIN_RPC_URL;
  if (!endpoint) throw new Error('BITCOIN_RPC_URL is required');

  let parsed;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error('BITCOIN_RPC_URL must be an absolute HTTP(S) URL');
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error('BITCOIN_RPC_URL must use HTTP(S) and must not embed credentials');
  }

  const auth = await rpcAuthorization();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      authorization: 'Basic ' + auth,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Bitcoin Core RPC HTTP ${response.status}`);

  const payload = await response.json();
  if (!payload || payload.id !== rpcId) {
    throw new Error(`${method} RPC response ID mismatch`);
  }
  if (payload.error) {
    throw new Error(`${method} RPC error ${payload.error.code}: ${payload.error.message}`);
  }
  return payload.result;
}

function isUint(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export async function verifyCoinChain() {
  // Run the full local database consistency probe before taking a stable tip snapshot.
  const localVerifyChain = await rpc('verifychain', [4, 0], 900000) === true;
  const info = await rpc('getblockchaininfo');
  const checks = {
    mainnet: info?.chain === 'main',
    initial_block_download_complete: info?.initialblockdownload === false,
    block_count_well_formed: isUint(info?.blocks) && info.blocks > 0,
    header_count_well_formed: isUint(info?.headers),
    fully_synced: isUint(info?.blocks) && isUint(info?.headers) &&
      info.initialblockdownload === false && info.blocks === info.headers,
    best_hash_well_formed: HASH_RE.test(String(info?.bestblockhash || '')),
    full_local_verifychain: localVerifyChain,
  };

  if (!checks.block_count_well_formed || !checks.best_hash_well_formed) {
    return {
      schema: 'CRYPTIC.VERIFY_COIN_CHAIN.v1',
      status: 'FAIL',
      checks,
      reason: 'Invalid or empty active-chain tip',
      observed_at: new Date().toISOString(),
      evidence_source: 'live Bitcoin Core JSON-RPC',
    };
  }

  const genesisHash = await rpc('getblockhash', [0]);
  const genesisHeader = await rpc('getblockheader', [genesisHash, true]);
  checks.genesis_hash_matches_mainnet = genesisHash === MAINNET_GENESIS_HASH;
  checks.genesis_header_matches = genesisHeader?.hash === MAINNET_GENESIS_HASH &&
    genesisHeader?.height === 0;

  const indexedTipHash = await rpc('getblockhash', [info.blocks - 1]);
  const tip = await rpc('getblockheader', [info.bestblockhash, true]);
  checks.index_matches_tip = indexedTipHash === info.bestblockhash;
  checks.tip_header_matches = tip?.hash === info.bestblockhash &&
    tip?.height === info.blocks - 1;
  checks.tip_has_chainwork = CHAINWORK_RE.test(String(tip?.chainwork || ''));
  checks.tip_has_valid_bits = /^[0-9a-f]{8}$/i.test(String(tip?.bits || ''));
  checks.tip_confirmations_positive = isUint(tip?.confirmations) && tip.confirmations >= 1;

  let parent = null;
  if (tip?.height > 0 && HASH_RE.test(String(tip?.previousblockhash || ''))) {
    parent = await rpc('getblockheader', [tip.previousblockhash, true]);
    checks.parent_link = parent?.hash === tip.previousblockhash &&
      parent?.height === tip.height - 1;
    checks.parent_chainwork_well_formed = CHAINWORK_RE.test(String(parent?.chainwork || ''));
    checks.chainwork_increases = checks.tip_has_chainwork &&
      checks.parent_chainwork_well_formed &&
      BigInt('0x' + tip.chainwork) > BigInt('0x' + parent.chainwork);
  } else {
    checks.parent_link = tip?.height === 0;
    checks.parent_chainwork_well_formed = tip?.height === 0;
    checks.chainwork_increases = tip?.height === 0;
  }

  const chainTips = await rpc('getchaintips');
  const activeTips = Array.isArray(chainTips)
    ? chainTips.filter((item) => item?.status === 'active')
    : [];
  checks.active_chain_tip_unique = activeTips.length === 1;
  checks.active_chain_tip_matches = activeTips.length === 1 &&
    activeTips[0].hash === info.bestblockhash &&
    activeTips[0].height === tip.height;

  const template = await rpc('getblocktemplate', [{ rules: ['segwit'] }], 30000);
  const afterTemplateInfo = await rpc('getblockchaininfo');
  const txs = Array.isArray(template?.transactions) ? template.transactions : [];
  const txsWellFormed = txs.every((tx) =>
    HASH_RE.test(String(tx?.txid || '')) &&
    HASH_RE.test(String(tx?.hash || '')) &&
    /^[0-9a-f]+$/i.test(String(tx?.data || '')) &&
    isUint(tx?.fee),
  );
  const fees = txs.reduce((sum, tx) => sum + BigInt(isUint(tx?.fee) ? tx.fee : 0), 0n);
  const templateHeight = isUint(template?.height) ? template.height : 0;
  const halvings = Math.floor(templateHeight / 210000);
  const subsidy = halvings >= 64 ? 0n : (50n * 100000000n) >> BigInt(halvings);
  const expectedCoinbaseValue = subsidy + fees;
  const coinbaseValueValid = isUint(template?.coinbasevalue) &&
    BigInt(template.coinbasevalue) === expectedCoinbaseValue;
  const targetHex = String(template?.target || '').toLowerCase();
  const bitsHex = String(template?.bits || '').toLowerCase();
  const compact = /^[0-9a-f]{8}$/.test(bitsHex) ? Number.parseInt(bitsHex, 16) >>> 0 : 0;
  const exponent = compact >>> 24;
  const mantissa = compact & 0x007fffff;
  const negative = (compact & 0x00800000) !== 0;
  let compactTarget = 0n;
  if (!negative && mantissa > 0 && exponent > 0) {
    compactTarget = BigInt(mantissa);
    compactTarget = exponent <= 3
      ? compactTarget >> BigInt(8 * (3 - exponent))
      : compactTarget << BigInt(8 * (exponent - 3));
  }
  const compactTargetHex = compactTarget > 0n && compactTarget < (1n << 256n)
    ? compactTarget.toString(16).padStart(64, '0')
    : '';
  checks.mining_template_height_follows_tip = isUint(template?.height) &&
    template.height === info.blocks;
  checks.mining_template_parent_matches_tip = template?.previousblockhash === afterTemplateInfo?.bestblockhash;
  checks.mining_template_tip_stable = afterTemplateInfo?.bestblockhash === info.bestblockhash &&
    afterTemplateInfo?.blocks === info.blocks;
  checks.mining_template_bits_well_formed = /^[0-9a-f]{8}$/.test(bitsHex);
  checks.mining_template_target_well_formed = HASH_RE.test(targetHex);
  checks.mining_template_target_matches_compact_bits = Boolean(compactTargetHex) &&
    targetHex === compactTargetHex;
  checks.mining_template_coinbase_value_valid = coinbaseValueValid;
  checks.mining_template_transactions_well_formed = txsWellFormed;
  checks.mining_template_segwit_rule_present = Array.isArray(template?.rules) &&
    template.rules.includes('segwit');
  checks.mining_template_time_window_valid = isUint(template?.curtime) &&
    isUint(template?.mintime) && template.curtime >= template.mintime;
  checks.mining_template_longpoll_available = typeof template?.longpollid === 'string' &&
    template.longpollid.length > 0;

  const passed = Object.values(checks).every(Boolean);
  return {
    schema: 'CRYPTIC.VERIFY_COIN_CHAIN.v1',
    status: passed ? 'PASS' : 'FAIL',
    network: info.chain,
    height: tip.height,
    best_block_hash: info.bestblockhash,
    genesis_block_hash: genesisHash,
    chainwork: tip.chainwork,
    previous_block_hash: tip.previousblockhash ?? null,
    local_verifychain: localVerifyChain,
    mining_template: {
      height: template?.height ?? null,
      previousblockhash: template?.previousblockhash ?? null,
      bits: template?.bits ?? null,
      target: template?.target ?? null,
      coinbasevalue: template?.coinbasevalue ?? null,
      transaction_count: txs.length,
      witness_commitment_present: typeof template?.default_witness_commitment === 'string',
      curtime: template?.curtime ?? null,
      mintime: template?.mintime ?? null,
    },
    checks,
    observed_at: new Date().toISOString(),
    evidence_source: 'live Bitcoin Core JSON-RPC',
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await verifyCoinChain();
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    if (result.status !== 'PASS') process.exitCode = 1;
  } catch (error) {
    process.stderr.write(JSON.stringify({
      schema: 'CRYPTIC.VERIFY_COIN_CHAIN.v1',
      status: 'NOT_VERIFIED',
      reason: error instanceof Error ? error.message : String(error),
    }, null, 2) + '\n');
    process.exitCode = 2;
  }
}
