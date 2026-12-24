/**
 * Stagehand Server-Side URL & Target Safety Validator + HTML Outline Parser
 *
 * Enforces strict SSRF validation before any server-side Stagehand remote fetch,
 * blocking loopback, private RFC1918/RFC4193/link-local ranges, cloud metadata hosts,
 * and non-HTTPS schemes.
 */

import dns from 'dns/promises';
import net from 'net';

export interface StagehandUrlCheck {
  ok: boolean;
  normalizedUrl?: string;
  reason?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase();
  if (!cleaned) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (cleaned.startsWith('::ffff:')) {
    const v4 = cleaned.slice('::ffff:'.length);
    if (net.isIPv4(v4)) return isPrivateOrReservedIp(v4);
  }

  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, loopback
    if (a === 169 && b === 254) return true; // link-local & cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(cleaned)) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('fe80:') || cleaned.startsWith('fc') || cleaned.startsWith('fd')) {
      return true;
    }
    return false;
  }

  return true;
}

export function validateStagehandUrl(rawUrl: string): StagehandUrlCheck {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, reason: 'URL cannot be empty' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'Invalid URL syntax' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only HTTPS public URLs are permitted for remote Stagehand inspection' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded URL credentials are not permitted' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, reason: `Blocked internal/metadata hostname: ${host}` };
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    return { ok: false, reason: `Blocked private or reserved IP literal: ${host}` };
  }

  return { ok: true, normalizedUrl: parsed.toString() };
}

export async function resolveAndVerifyPublicHost(rawUrl: string): Promise<StagehandUrlCheck> {
  const staticCheck = validateStagehandUrl(rawUrl);
  if (!staticCheck.ok || !staticCheck.normalizedUrl) return staticCheck;

  const host = new URL(staticCheck.normalizedUrl).hostname;
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, reason: 'Private IP blocked' };
    }
    return staticCheck;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) {
      return { ok: false, reason: `Could not resolve hostname: ${host}` };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { ok: false, reason: `Hostname resolved to restricted network address: ${rec.address}` };
      }
    }
    return staticCheck;
  } catch {
    return { ok: false, reason: `DNS lookup failed for ${host}` };
  }
}

export interface ParsedHtmlOutline {
  title: string;
  headings: string[];
  links: { text: string; href: string }[];
  interactiveHints: string[];
  textPreview: string;
}

export function extractHtmlOutline(html: string): ParsedHtmlOutline {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 140) : 'Untitled Page';

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');

  const headings: string[] = [];
  const headingRx = /<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi;
  let m: RegExpExecArray | null;
  while ((m = headingRx.exec(stripped)) && headings.length < 20) {
    const text = m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (text) headings.push(text.slice(0, 120));
  }

  const links: { text: string; href: string }[] = [];
  const linkRx = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  while ((m = linkRx.exec(stripped)) && links.length < 25) {
    const href = m[1].trim();
    const text = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (text && href && !href.startsWith('javascript:')) {
      links.push({ text: text.slice(0, 80), href: href.slice(0, 160) });
    }
  }

  const interactiveHints: string[] = [];
  const btnRx = /<button[^>]*>([\s\S]*?)<\/button>/gi;
  while ((m = btnRx.exec(stripped)) && interactiveHints.length < 20) {
    const text = m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (text) interactiveHints.push(text.slice(0, 80));
  }

  const plainText = stripped
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    title,
    headings,
    links,
    interactiveHints,
    textPreview: plainText.slice(0, 4000),
  };
}
