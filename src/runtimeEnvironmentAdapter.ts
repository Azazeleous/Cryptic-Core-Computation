/**
 * RUNTIME ENVIRONMENT ADAPTER & CONDITIONAL SWITCH (Spec v1.0)
 * =============================================================
 * Implements an environment-based adaptive switch:
 *   - If match (process.env.BITCOIN_RPC_ENABLED === 'true' & BITCOIN_RPC_URL configured):
 *       Routes shares and block templates directly to external Bitcoin Core RPC / Stratum node.
 *   - Else:
 *       Routes shares through the local Bitcoin 80-byte SHA-256d Stratum verification node.
 */

import http from 'http';
import https from 'https';

export interface RuntimeAdapterConfig {
  enabled: boolean;
  rpcUrl: string;
  rpcUser?: string;
  rpcPassword?: string;
  stratumPoolTarget?: string;
}

export function getRuntimeAdapterConfig(): RuntimeAdapterConfig {
  const rpcUrl = (process.env.BITCOIN_RPC_URL || '').trim();
  const isLoopback = /(127\.0\.0\.1|localhost|::1|0\.0\.0\.0)/i.test(rpcUrl);
  const enabled = process.env.BITCOIN_RPC_ENABLED === 'true' && Boolean(rpcUrl) && !isLoopback;
  const rpcUser = process.env.BITCOIN_RPC_USER;
  const rpcPassword = process.env.BITCOIN_RPC_PASSWORD;
  const stratumPoolTarget = process.env.STRATUM_POOL_TARGET || 'stratum+tcp://solo.ckpool.org:3333';

  return {
    enabled,
    rpcUrl: isLoopback ? '' : rpcUrl,
    rpcUser,
    rpcPassword,
    stratumPoolTarget,
  };
}

export async function dispatchRpcCallToNode(method: string, params: unknown[] = []): Promise<any> {
  const config = getRuntimeAdapterConfig();
  if (!config.enabled || !config.rpcUrl) {
    throw new Error('LIVE_REMOTE_RPC_REQUIRED: External non-loopback BITCOIN_RPC_URL must be configured; local 127.0.0.1 non-broadcasting instances are prohibited.');
  }

  const url = new URL(config.rpcUrl);
  const body = JSON.stringify({
    jsonrpc: '2.0',
    id: `nexus-${Date.now()}`,
    method,
    params,
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body).toString(),
  };

  if (config.rpcUser && config.rpcPassword) {
    const auth = Buffer.from(`${config.rpcUser}:${config.rpcPassword}`).toString('base64');
    headers['Authorization'] = `Basic ${auth}`;
  }

  const lib = url.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 8332),
        path: url.pathname || '/',
        method: 'POST',
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            if (json.error) {
              reject(new Error(`Bitcoin RPC Error: ${JSON.stringify(json.error)}`));
            } else {
              resolve(json.result);
            }
          } catch (err) {
            reject(new Error(`Failed to parse RPC response: ${data}`));
          }
        });
      }
    );

    req.on('error', (err) => {
      reject(err);
    });

    req.write(body);
    req.end();
  });
}
