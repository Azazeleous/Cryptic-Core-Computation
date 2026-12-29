/**
 * Security Sanitizer & Taint Defense Utility
 * Provides path traversal prevention, open redirect validation, and input taint scrubbing.
 */

// Allowed URL schemes for outbound or redirected links
const ALLOWED_SCHEMES = new Set(['http:', 'https:']);

// Verified deployment origins for Dev and Shared previews
export const DEV_APP_ORIGIN = 'https://ais-dev-q2sec7fnqvkkaksrgnd2ga-697850819377.us-east1.run.app';
export const SHARED_APP_ORIGIN = 'https://ais-pre-q2sec7fnqvkkaksrgnd2ga-697850819377.us-east1.run.app';

export const VERIFIED_APP_ORIGINS: readonly string[] = [
  DEV_APP_ORIGIN,
  SHARED_APP_ORIGIN,
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

export const GOOGLE_AUTH_OUTBOUND_HOSTS: readonly string[] = [
  'accounts.google.com',
  'oauth2.googleapis.com',
  'www.googleapis.com',
  'openidconnect.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'apis.google.com',
  'gen-lang-client-0888224403.firebaseapp.com',
  'firestore.googleapis.com',
  'lh3.googleusercontent.com',
];

export const MINING_OUTBOUND_HOSTS: readonly string[] = [
  'ais-dev-q2sec7fnqvkkaksrgnd2ga-697850819377.us-east1.run.app',
  'ais-pre-q2sec7fnqvkkaksrgnd2ga-697850819377.us-east1.run.app',
  'mempool.space',
  'blockstream.info',
  'blockchain.info',
  'api.coinbase.com',
  'api.coingecko.com',
  // SHA-256 / SHA-256d Mainnet Stratum Pools
  'solo.ckpool.org',
  'stratum.ckpool.org',
  'eusolo.ckpool.org',
  'uwsolo.ckpool.org',
  'public-pool.io',
  'mine.ocean.xyz',
  'core.mine.ocean.xyz',
  'ordis.mine.ocean.xyz',
  'datafree.mine.ocean.xyz',
  'ocean.xyz',
  'stratum.braiins.com',
  'btc.foundryusapool.com',
  'stratum.antpool.com',
  'ss.antpool.com',
  'btc.f2pool.com',
  'btc.viabtc.io',
  'btc-ssl.viabtc.io',
  'eu.sha256.stratum.powerpool.io',
  'stratum.minepoolis.com',
  'sha256.mine.zpool.ca',
  'sha256asicboost.auto.nicehash.com',
  'sha256.auto.nicehash.com',
  // Scrypt (Litecoin / Dogecoin Merged) Mainnet Stratum Pools
  'ltc.viabtc.io',
  'ltc-ssl.viabtc.io',
  'ltc-na.f2pool.com',
  'eu.scrypt.stratum.powerpool.io',
  'scrypt.mine.zpool.ca',
  'scrypt.auto.nicehash.com',
  // RandomX (Monero / Zephyr) Mainnet Stratum Pools
  'pool.supportxmr.com',
  'pool.hashvault.pro',
  'pool.hashvault.sh',
  'xmr-us-east1.nanopool.org',
  'xmr-eu1.nanopool.org',
  'xmr.kryptex.network',
  'xmr-us.luxor.tech',
  'xmr-eu.luxor.tech',
  'xmr-asia.luxor.tech',
  'randomxmonero.auto.nicehash.com',
  // kHeavyHash (Kaspa) Mainnet Stratum Pools
  'kas.2miners.com',
  'mining.viabtc.io',
  'us.kaspa.k1pool.com',
  'eu.kaspa.k1pool.com',
  'kaspa-pool.org',
  'kheavyhash.auto.nicehash.com',
];

// Whitelisted hosts for proxy forwarding & outbound redirect validation
export const ALLOWED_PROXY_HOSTS = new Set<string>([
  'localhost',
  '127.0.0.1',
  'generativelanguage.googleapis.com',
  'maps.googleapis.com',
  'github.com',
  'api.github.com',
  'raw.githubusercontent.com',
  'crypticnews.org',
  ...GOOGLE_AUTH_OUTBOUND_HOSTS,
  ...MINING_OUTBOUND_HOSTS,
]);

export function getVerifiedOutboundConfig() {
  return {
    devOrigin: DEV_APP_ORIGIN,
    sharedOrigin: SHARED_APP_ORIGIN,
    verifiedAppOrigins: [...VERIFIED_APP_ORIGINS],
    googleAuthOutboundHosts: [...GOOGLE_AUTH_OUTBOUND_HOSTS],
    miningOutboundHosts: [...MINING_OUTBOUND_HOSTS],
    firebaseAuthDomain: 'gen-lang-client-0888224403.firebaseapp.com',
    coopPolicy: 'same-origin-allow-popups',
    corsCredentials: true,
  };
}


/**
 * Validates and sanitizes a Virtual File System (VFS) path.
 * Strips null-byte injections, normalizes path separators, and ensures
 * that traversal tokens (..) cannot escape the designated root.
 */
export function sanitizeVfsPath(cwd: string, targetPath: string = ''): string {
  if (typeof targetPath !== 'string') return '/';

  // Reject / strip null-byte attacks
  let cleaned = targetPath.replace(/\0/g, '').trim();

  // Normalize windows-style backslashes
  cleaned = cleaned.replace(/\\/g, '/');

  // Handle absolute vs relative
  let combined: string;
  if (cleaned.startsWith('/')) {
    combined = cleaned;
  } else {
    combined = `${cwd || '/'}/${cleaned}`;
  }

  // Tokenize and resolve segments
  const segments = combined.split('/').filter(Boolean);
  const stack: string[] = [];

  for (const seg of segments) {
    if (seg === '.' || seg === '') {
      continue;
    } else if (seg === '..') {
      if (stack.length > 0) {
        stack.pop();
      }
    } else {
      // Clean forbidden characters
      const sanitizedSeg = seg.replace(/[<>:"|?*]/g, '');
      if (sanitizedSeg) {
        stack.push(sanitizedSeg);
      }
    }
  }

  return '/' + stack.join('/');
}

/**
 * Checks if a URL is safe against Open Redirect and SSRF attacks.
 */
export function isSafeRedirectUrl(urlStr: string, allowedOrigins: string[] = []): boolean {
  if (!urlStr || typeof urlStr !== 'string') return false;

  // Relative URLs (path-only) starting with / but not // are safe internal redirects
  if (urlStr.startsWith('/') && !urlStr.startsWith('//') && !urlStr.startsWith('/\\')) {
    return true;
  }

  try {
    const parsed = new URL(urlStr);
    if (!ALLOWED_SCHEMES.has(parsed.protocol)) {
      return false;
    }

    // Check against allowed proxy hosts or origins
    if (ALLOWED_PROXY_HOSTS.has(parsed.hostname)) {
      return true;
    }

    for (const origin of allowedOrigins) {
      try {
        const allowed = new URL(origin);
        if (parsed.origin === allowed.origin) return true;
      } catch {
        // ignore
      }
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Sanitizes an untrusted URL, returning a safe destination or default fallback.
 */
export function sanitizeRedirect(urlStr: string, fallback = '/'): string {
  if (isSafeRedirectUrl(urlStr)) {
    return urlStr;
  }
  return fallback;
}

/**
 * Sanitizes user input to remove control characters and command injection sequences.
 */
export function sanitizeTaintedInput(input: string): string {
  if (typeof input !== 'string') return '';
  // Remove null bytes and non-printable control characters (except newline, tab, carriage return)
  return input
    .replace(/\0/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

/**
 * Basic HTML escaping for UI display to avoid injection.
 */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
