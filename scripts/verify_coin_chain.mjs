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
  const info = await rpc('getblockchaininfo');
  const checks = {
    mainnet: info?.chain === 'main',
    initial_block_download_complete: info?.initialblockdownload === false,
    block_count_well_formed: isUint(info?.blocks) && info.blocks > 0,
    header_count_well_formed: isUint(info?.headers),
    fully_synced: isUint(info?.blocks) && isUint(info?.headers) &&
      info.initialblockdownload === false && info.blocks === info.headers,
    best_hash_well_formed: HASH_RE.test(String(info?.bestblockhash || '')),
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
    parent = null;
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

  // Full local block-index / undo-data consistency check. This is still the
  // node's own validation report, not a substitute for a separately operated
  // node or external consensus review.
  checks.full_local_verifychain = await rpc('verifychain', [4, 0], 900000) === true;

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
    local_verifychain: checks.full_local_verifychain,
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
