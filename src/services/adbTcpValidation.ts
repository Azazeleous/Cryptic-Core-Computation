/**
 * Strict target validator for ADB Wireless Debugging TCP connections (`ip:port`).
 * Prevents SSRF against link-local / cloud metadata services and validates ephemeral/5555 ports.
 */

export interface AdbTcpTarget {
  host: string;
  port: number;
  normalized: string;
}

const IPV4_REGEX =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

const HOSTNAME_REGEX =
  /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;

const BLOCKED_HOSTS = new Set([
  'metadata',
  'metadata.google.internal',
  'instance-data',
  '169.254.169.254',
  '0.0.0.0',
  '::',
  '::1',
]);

export function parseAdbTcpEndpoint(
  hostOrEndpoint: string,
  explicitPort?: number | string
): AdbTcpTarget {
  const raw = (hostOrEndpoint || '').trim();
  if (!raw || /\s|\0/.test(raw)) {
    throw new Error('ADB wireless host is empty or contains invalid characters.');
  }

  let host = raw;
  let portNum: number | undefined =
    explicitPort !== undefined && explicitPort !== ''
      ? Number(explicitPort)
      : undefined;

  // Support "host:port" form
  const lastColon = raw.lastIndexOf(':');
  if (lastColon > 0 && !raw.includes(']')) {
    const maybePort = raw.slice(lastColon + 1);
    if (/^\d+$/.test(maybePort)) {
      host = raw.slice(0, lastColon);
      if (portNum === undefined) {
        portNum = Number(maybePort);
      }
    }
  } else if (raw.startsWith('[')) {
    throw new Error('Raw IPv6 literals are disabled for ADB TCP bridge; use IPv4 or mDNS hostname.');
  }

  if (portNum === undefined || Number.isNaN(portNum)) {
    portNum = 5555;
  }

  if (!Number.isInteger(portNum) || portNum < 1024 || portNum > 65535) {
    throw new Error(`Invalid ADB wireless port ${portNum}. Must be an integer between 1024 and 65535 (e.g. 5555).`);
  }

  const lowerHost = host.toLowerCase();
  if (BLOCKED_HOSTS.has(lowerHost) || lowerHost.startsWith('169.254.')) {
    throw new Error(`Blocked restricted address for ADB TCP bridge: ${host}`);
  }

  if (!IPV4_REGEX.test(host) && !HOSTNAME_REGEX.test(host)) {
    throw new Error(`Invalid ADB wireless hostname or IPv4 address: ${host}`);
  }

  // Block link-local 169.254.0.0/16 explicitly even if formatted unusually
  if (IPV4_REGEX.test(host)) {
    const [a, b] = host.split('.').map(Number);
    if (a === 0 || (a === 169 && b === 254)) {
      throw new Error(`Blocked reserved IPv4 range for ADB TCP bridge: ${host}`);
    }
  }

  return {
    host,
    port: portNum,
    normalized: `${host}:${portNum}`,
  };
}
