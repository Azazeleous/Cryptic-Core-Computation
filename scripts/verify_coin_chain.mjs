#!/usr/bin/env node
/**
 * verify_coin_chain — live Bitcoin Core JSON-RPC sidecar probe.
 *
 * Required environment:
 *   BITCOIN_RPC_URL
 *   Either BITCOIN_RPC_COOKIE_FILE OR BITCOIN_RPC_USER + BITCOIN_RPC_PASSWORD
 *
 * The probe is read-only. It never submits transactions, changes node state,
 * prints credentials, or treats local PoW fixtures as live-chain evidence.
 */
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

let rpcId = 0;

async function rpc(method, params = []) {
  const endpoint = process.env.BITCOIN_RPC_URL;
  if (!endpoint) throw new Error('BITCOIN_RPC_URL is required');

  let auth;
  const cookieFile = process.env.BITCOIN_RPC_COOKIE_FILE;
  if (cookieFile) {
    const cookie = (await fs.readFile(cookieFile, 'utf8')).trim();
    if (!cookie || !cookie.includes(':')) throw new Error('Bitcoin Core cookie file is malformed');
    auth = Buffer.from(cookie).toString('base64');
  } else {
    const user = process.env.BITCOIN_RPC_USER;
    const password = process.env.BITCOIN_RPC_PASSWORD;
    if (!user || !password) throw new Error('Provide BITCOIN_RPC_COOKIE_FILE or both RPC user/password');
    auth = Buffer.from(user + ':' + password).toString('base64');
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      authorization: 'Basic ' + auth,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Bitcoin Core RPC HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.error) throw new Error(`${method} RPC error ${payload.error.code}: ${payload.error.message}`);
  return payload.result;
}

export async function verifyCoinChain() {
  const info = await rpc('getblockchaininfo');
  const checks = {
    mainnet: info.chain === 'main',
    fully_synced: info.initialblockdownload === false && info.blocks === info.headers,
    nonempty_chain: Number.isInteger(info.blocks) && info.blocks > 0,
    best_hash_well_formed: /^[0-9a-f]{64}$/i.test(String(info.bestblockhash || '')),
  };

  if (!checks.best_hash_well_formed || !checks.nonempty_chain) {
    return { schema: 'CRYPTIC.VERIFY_COIN_CHAIN.v1', status: 'FAIL', checks, reason: 'Invalid or empty active-chain tip' };
  }

  const indexedTipHash = await rpc('getblockhash', [info.blocks - 1]);
  const tip = await rpc('getblockheader', [info.bestblockhash, true]);
  checks.index_matches_tip = indexedTipHash === info.bestblockhash;
  checks.tip_header_matches = tip.hash === info.bestblockhash && tip.height === info.blocks - 1;
  checks.tip_has_chainwork = /^[0-9a-f]+$/i.test(String(tip.chainwork || ''));

  let parent = null;
  if (tip.height > 0) {
    parent = await rpc('getblockheader', [tip.previousblockhash, true]);
    checks.parent_link = parent.hash === tip.previousblockhash && parent.height === tip.height - 1;
    checks.chainwork_increases = BigInt('0x' + tip.chainwork) > BigInt('0x' + parent.chainwork);
  } else {
    checks.parent_link = true;
    checks.chainwork_increases = true;
  }

  const passed = Object.values(checks).every(Boolean);
  return {
    schema: 'CRYPTIC.VERIFY_COIN_CHAIN.v1',
    status: passed ? 'PASS' : 'FAIL',
    network: info.chain,
    height: tip.height,
    best_block_hash: info.bestblockhash,
    chainwork: tip.chainwork,
    previous_block_hash: tip.previousblockhash ?? null,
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
