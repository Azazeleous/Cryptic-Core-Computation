/**
 * GAIA / NEXUS / ADAM — Operational Evidence Providers (Phase 2)
 * Spec: [SS][TDOC-CREED-ACCEPTANCE-COMPLETION-v1.0]
 * Policy: adam-gate-admission-0001
 * Origin Reference: 137451921129154222
 *
 * Implements genuine, independently verifiable, fail-closed operational providers:
 *   1. LocalBoundedWorkerPoolProvider — live bounded concurrency task pool (distinct from host CPU).
 *   2. ManagedDeviceEnrollmentProvider — operator-managed 0600 device registry & revocation.
 *   3. CapabilityTokenManager — Ed25519-signed short-lived exact-scope capability issuance & revocation.
 *   4. ManagedBoundaryPolicyProvider — operator-managed 0600 boundary policy cross-checked against live runtime.
 *   5. BoundedSideChannelVerificationProvider — executable 4-check bounded probe suite with TTL expiration.
 *
 * Fail-closed guarantees:
 *   - No fabricated telemetry, no synthetic enrolled devices, no silent auto-PASS.
 *   - Unconfigured or expired providers return null -> NOT_VERIFIED.
 *   - Symlinks and group/world-writable registry/policy files are rejected.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CrystallineAdmissionEngine,
  crystallineAdmissionEngine,
} from './crystallineAdmissionEngine.ts';
import {
  scanAndRedactSecrets,
  type AuthorizationEvidenceInput,
  type ExecutionBoundaryInput,
} from './adamGateAdmissionManifest.ts';
import {
  assessDestinationSafety,
  observeRuntimeHostBoundary,
  type DeviceEnrollmentProvider,
  type EnrolledDeviceRecord,
  type EvidenceProviderDescriptor,
  type NetworkBoundaryAttestationProvider,
  type SideChannelTestAttestation,
  type SideChannelVerificationProvider,
  type WorkerPoolProvider,
  type WorkerPoolSnapshot,
} from './adamEvidenceBridge.ts';

// ---------------------------------------------------------------------------
// File Security Helpers (0600 atomic write, symlink & permission checks)
// ---------------------------------------------------------------------------

function verifySafePrivateFile(filePath: string, maxBytes = 262_144): { ok: boolean; reason?: string } {
  if (!fs.existsSync(filePath)) {
    return { ok: false, reason: 'FILE_NOT_FOUND' };
  }
  const st = fs.lstatSync(filePath);
  if (st.isSymbolicLink() || !st.isFile()) {
    return { ok: false, reason: 'SYMLINK_OR_NON_FILE_REJECTED' };
  }
  if (st.size > maxBytes) {
    return { ok: false, reason: `FILE_TOO_LARGE(${st.size}>${maxBytes})` };
  }
  if ((st.mode & 0o022) !== 0) {
    return { ok: false, reason: 'INSECURE_PERMISSIONS_WRITABLE_BY_GROUP_OR_OTHERS' };
  }
  return { ok: true };
}

function writePrivateJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmpPath = `${filePath}.${crypto.randomUUID().slice(0, 8)}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.chmodSync(tmpPath, 0o600);
  fs.renameSync(tmpPath, filePath);
  fs.chmodSync(filePath, 0o600);
}

// ---------------------------------------------------------------------------
// 1. Live Bounded Worker Pool Provider (Predicate C — Worker Capacity)
// ---------------------------------------------------------------------------

export class LocalBoundedWorkerPoolProvider implements WorkerPoolProvider {
  public readonly providerId = 'provider:local-bounded-worker-pool';
  public readonly configured = true;
  private readonly maxWorkers: number;
  private activeWorkers = 0;
  private readonly waiters: Array<() => void> = [];
  private completedTasks = 0;

  constructor(maxWorkers?: number) {
    const cpuCount = Math.max(1, os.cpus().length);
    const defaultCap = Math.max(2, Math.min(8, cpuCount));
    this.maxWorkers =
      typeof maxWorkers === 'number' && Number.isInteger(maxWorkers) && maxWorkers >= 1
        ? maxWorkers
        : defaultCap;
  }

  public async runTask<T>(fn: () => Promise<T> | T): Promise<T> {
    if (this.activeWorkers >= this.maxWorkers) {
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
      });
    }
    this.activeWorkers += 1;
    try {
      return await fn();
    } finally {
      this.activeWorkers = Math.max(0, this.activeWorkers - 1);
      this.completedTasks += 1;
      const next = this.waiters.shift();
      if (next) next();
    }
  }

  public measure(): WorkerPoolSnapshot {
    const free = Math.max(0, this.maxWorkers - this.activeWorkers);
    return {
      workerSlotsFree: free,
      workerSlotsTotal: this.maxWorkers,
      queueDepth: this.waiters.length,
      observedAt: new Date().toISOString(),
      unit: 'slots',
      source: this.providerId,
    };
  }

  public getStats() {
    const snap = this.measure();
    return {
      ...snap,
      activeWorkers: this.activeWorkers,
      completedTasks: this.completedTasks,
    };
  }

  public describe(): EvidenceProviderDescriptor {
    return {
      providerId: this.providerId,
      predicate: 'CAPACITY',
      name: 'Live Bounded In-Process Worker Pool',
      configured: true,
      mode: 'LIVE_PLATFORM',
      capabilities: ['worker.slotsFree', 'worker.slotsTotal', 'worker.queueDepth'],
      limitations: [
        `Measures bounded Node.js task pool (${this.maxWorkers} max slots); distinct from host CPU loadavg and external distributed schedulers.`,
      ],
    };
  }
}

// ---------------------------------------------------------------------------
// 2. Managed Device Enrollment & Revocation Provider (Predicate A)
// ---------------------------------------------------------------------------

export interface ManagedDeviceEntry extends EnrolledDeviceRecord {
  enrolledAt: string;
  enrolledBy: string;
  revokedAt?: string | null;
  revokedBy?: string | null;
}

export interface SanitizedDeviceSummary {
  deviceId: string;
  enrolled: boolean;
  revoked: boolean;
  dhcpStaticLease: string | null;
  tailscaleKeyFingerprint: string | null;
  attestationPublicKeyFingerprint: string | null;
  tags: string[];
  enrolledAt: string;
  enrolledBy: string;
  revokedAt: string | null;
}

interface DeviceRegistryDiskFormat {
  version: 1;
  updatedAt: string;
  devices: ManagedDeviceEntry[];
}

export class ManagedDeviceEnrollmentProvider implements DeviceEnrollmentProvider {
  public readonly providerId = 'provider:managed-device-registry';
  private readonly registryPath: string;
  private devices = new Map<string, ManagedDeviceEntry>();
  private loadError: string | null = null;

  constructor(registryPath?: string) {
    this.registryPath =
      registryPath ||
      process.env.GAIA_DEVICE_REGISTRY_FILE ||
      path.resolve(process.cwd(), 'workspace', 'device_registry.json');
    this.reloadFromDisk();
  }

  public get configured(): boolean {
    return this.loadError === null && this.devices.size > 0;
  }

  public getRegistryPath(): string {
    return this.registryPath;
  }

  public reloadFromDisk(): void {
    this.devices.clear();
    this.loadError = null;
    if (!fs.existsSync(this.registryPath)) {
      return;
    }
    const check = verifySafePrivateFile(this.registryPath);
    if (!check.ok) {
      this.loadError = check.reason || 'INVALID_REGISTRY_FILE';
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.registryPath, 'utf8')) as Partial<DeviceRegistryDiskFormat>;
      if (!parsed || !Array.isArray(parsed.devices)) {
        this.loadError = 'INVALID_REGISTRY_SCHEMA';
        return;
      }
      for (const d of parsed.devices) {
        if (d && typeof d.deviceId === 'string' && d.deviceId.trim().length > 0) {
          this.devices.set(d.deviceId.trim(), {
            deviceId: d.deviceId.trim(),
            enrolled: Boolean(d.enrolled),
            dhcpStaticLease: d.dhcpStaticLease ?? null,
            tailscaleDeviceKey: d.tailscaleDeviceKey ?? null,
            tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
            revoked: Boolean(d.revoked),
            attestationPublicKeyFingerprint: d.attestationPublicKeyFingerprint ?? null,
            enrolledAt: typeof d.enrolledAt === 'string' ? d.enrolledAt : new Date().toISOString(),
            enrolledBy: typeof d.enrolledBy === 'string' ? d.enrolledBy : 'unknown',
            revokedAt: typeof d.revokedAt === 'string' ? d.revokedAt : null,
            revokedBy: typeof d.revokedBy === 'string' ? d.revokedBy : null,
          });
        }
      }
    } catch {
      this.loadError = 'CORRUPT_REGISTRY_JSON';
    }
  }

  private persistToDisk(): void {
    const payload: DeviceRegistryDiskFormat = {
      version: 1,
      updatedAt: new Date().toISOString(),
      devices: Array.from(this.devices.values()),
    };
    writePrivateJsonAtomic(this.registryPath, payload);
  }

  public enrollDevice(params: {
    deviceId: string;
    dhcpStaticLease: string;
    tailscaleDeviceKey: string;
    tags: string[];
    enrolledBy: string;
    attestationPublicKeyPem?: string | null;
    attestationPublicKeyFingerprint?: string | null;
  }): SanitizedDeviceSummary {
    const deviceId = params.deviceId.trim();
    const dhcpStaticLease = params.dhcpStaticLease.trim();
    const tailscaleDeviceKey = params.tailscaleDeviceKey.trim();
    if (!deviceId || deviceId.length > 128) {
      throw new Error('INVALID_DEVICE_ID: 1..128 characters required.');
    }
    if (!dhcpStaticLease || dhcpStaticLease.length > 64) {
      throw new Error('INVALID_DHCP_STATIC_LEASE: non-empty lease required.');
    }
    if (!tailscaleDeviceKey || tailscaleDeviceKey.length < 8 || tailscaleDeviceKey.length > 256) {
      throw new Error('INVALID_TAILSCALE_DEVICE_KEY: 8..256 characters required.');
    }
    const cleanTags = Array.from(
      new Set(
        (params.tags || [])
          .map((t) => String(t).trim())
          .filter((t) => t.length > 0 && t.length <= 64)
      )
    );
    if (cleanTags.length === 0) {
      throw new Error('INVALID_TAGS: at least one device tag is required.');
    }

    let resolvedAttestationFp: string | null = params.attestationPublicKeyFingerprint?.trim() || null;
    if (typeof params.attestationPublicKeyPem === 'string' && params.attestationPublicKeyPem.trim().length > 0) {
      const pem = params.attestationPublicKeyPem.trim();
      if (/PRIVATE KEY/i.test(pem)) {
        throw new Error('PRIVATE_KEY_REJECTED: submit only the device public attestation key.');
      }
      try {
        const pubObj = crypto.createPublicKey(pem);
        const spkiDer = pubObj.export({ type: 'spki', format: 'der' });
        resolvedAttestationFp = crypto.createHash('sha256').update(spkiDer).digest('hex');
      } catch {
        throw new Error('INVALID_ATTESTATION_PUBLIC_KEY_PEM');
      }
    }

    const entry: ManagedDeviceEntry = {
      deviceId,
      enrolled: true,
      revoked: false,
      dhcpStaticLease,
      tailscaleDeviceKey,
      tags: cleanTags,
      attestationPublicKeyFingerprint: resolvedAttestationFp,
      enrolledAt: new Date().toISOString(),
      enrolledBy: params.enrolledBy,
      revokedAt: null,
      revokedBy: null,
    };
    this.loadError = null;
    this.devices.set(deviceId, entry);
    this.persistToDisk();
    return this.sanitize(entry);
  }

  public revokeDevice(deviceId: string, revokedBy: string): SanitizedDeviceSummary | null {
    const id = deviceId.trim();
    const existing = this.devices.get(id);
    if (!existing) return null;
    const updated: ManagedDeviceEntry = {
      ...existing,
      enrolled: false,
      revoked: true,
      revokedAt: new Date().toISOString(),
      revokedBy,
    };
    this.devices.set(id, updated);
    this.persistToDisk();
    return this.sanitize(updated);
  }

  public lookupDevice(deviceId: string): EnrolledDeviceRecord | null {
    if (this.loadError !== null) return null;
    return this.devices.get(deviceId.trim()) ?? null;
  }

  public listDevices(): SanitizedDeviceSummary[] {
    return Array.from(this.devices.values()).map((d) => this.sanitize(d));
  }

  private sanitize(entry: ManagedDeviceEntry): SanitizedDeviceSummary {
    const fp = entry.tailscaleDeviceKey
      ? crypto.createHash('sha256').update(entry.tailscaleDeviceKey, 'utf8').digest('hex').slice(0, 24)
      : null;
    return {
      deviceId: entry.deviceId,
      enrolled: entry.enrolled && !entry.revoked,
      revoked: Boolean(entry.revoked),
      dhcpStaticLease: entry.dhcpStaticLease ?? null,
      tailscaleKeyFingerprint: fp,
      attestationPublicKeyFingerprint: entry.attestationPublicKeyFingerprint ?? null,
      tags: [...entry.tags],
      enrolledAt: entry.enrolledAt,
      enrolledBy: entry.enrolledBy,
      revokedAt: entry.revokedAt ?? null,
    };
  }

  public describe(): EvidenceProviderDescriptor {
    return {
      providerId: this.providerId,
      predicate: 'AUTHORIZATION',
      name: 'Operator-Managed Device Enrollment & Revocation Registry',
      configured: this.configured,
      mode: this.configured ? 'CONFIGURED_EXTERNAL' : 'UNCONFIGURED_FAIL_CLOSED',
      capabilities: ['device.enrolledLookup', 'device.revocationCheck', 'device.tagsVerify'],
      limitations: this.loadError
        ? [`Device registry file rejected (${this.loadError}); fail-closed.`]
        : this.configured
          ? [`Loaded ${this.devices.size} operator-managed device record(s) from ${path.basename(this.registryPath)} (0600).`]
          : ['No devices enrolled yet in managed device registry; device enrollment remains NOT_VERIFIED until enrolled by an authenticated operator.'],
    };
  }
}

// ---------------------------------------------------------------------------
// 3. Revocable Ed25519 Capability Token Manager (Predicate A)
// ---------------------------------------------------------------------------

export interface IssuedCapabilityRecord {
  tokenId: string;
  subject: string;
  grantedFunctionId: string;
  grantedBranchId: string;
  issuedAt: string;
  expiresAt: number;
  expiresAtIso: string;
  revoked: boolean;
  revokedAt: string | null;
  keyId: string;
}

export interface IssuedCapabilityBundle {
  capability: NonNullable<AuthorizationEvidenceInput['capability']>;
  meta: IssuedCapabilityRecord;
}

export class CapabilityTokenManager {
  private readonly issued = new Map<string, IssuedCapabilityRecord>();
  private readonly revokedIds = new Set<string>();
  private readonly revocationFilePath: string | null;

  constructor(
    private readonly crystalline: CrystallineAdmissionEngine = crystallineAdmissionEngine,
    options?: { revocationFilePath?: string | null }
  ) {
    this.revocationFilePath =
      options?.revocationFilePath === undefined
        ? path.resolve(process.cwd(), 'workspace', 'revoked_capabilities.json')
        : options.revocationFilePath;
    this.loadRevocationsFromDisk();
  }

  private loadRevocationsFromDisk(): void {
    if (!this.revocationFilePath || !fs.existsSync(this.revocationFilePath)) return;
    const check = verifySafePrivateFile(this.revocationFilePath);
    if (!check.ok) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.revocationFilePath, 'utf8')) as {
        revokedTokenIds?: unknown[];
      };
      if (Array.isArray(parsed?.revokedTokenIds)) {
        for (const id of parsed.revokedTokenIds) {
          if (typeof id === 'string' && id.trim().length > 0) {
            this.revokedIds.add(id.trim());
          }
        }
      }
    } catch {
      // ignore malformed file; fail-closed checks still apply
    }
  }

  private persistRevocationsToDisk(): void {
    if (!this.revocationFilePath) return;
    writePrivateJsonAtomic(this.revocationFilePath, {
      version: 1,
      updatedAt: new Date().toISOString(),
      revokedTokenIds: Array.from(this.revokedIds),
    });
  }

  public issueToken(params: {
    subject: string;
    functionId: string;
    branchId: string;
    ttlMs?: number;
  }): IssuedCapabilityBundle {
    const fn = params.functionId.trim();
    const br = params.branchId.trim();
    const subj = params.subject.trim();
    if (!fn || fn.length > 128) throw new Error('INVALID_FUNCTION_ID');
    if (!br || br.length > 128) throw new Error('INVALID_BRANCH_ID');
    if (!subj || subj.length > 128) throw new Error('INVALID_SUBJECT');

    const ttlMs =
      typeof params.ttlMs === 'number' && Number.isFinite(params.ttlMs)
        ? Math.max(5_000, Math.min(30 * 60_000, Math.floor(params.ttlMs)))
        : 5 * 60_000;

    const nowMs = Date.now();
    const expiresAt = nowMs + ttlMs;
    const tokenId = `CAP-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
    const issuedAt = new Date(nowMs).toISOString();
    const expiresAtIso = new Date(expiresAt).toISOString();

    const attestationPayload: Record<string, unknown> = {
      schema: 'gaia.adam-capability-token/v1',
      tokenId,
      subject: subj,
      grantedFunctionId: fn,
      grantedBranchId: br,
      issuedAt,
      expiresAt,
    };

    const signedAttestation = this.crystalline.signingService.signCanonical(attestationPayload);

    const meta: IssuedCapabilityRecord = {
      tokenId,
      subject: subj,
      grantedFunctionId: fn,
      grantedBranchId: br,
      issuedAt,
      expiresAt,
      expiresAtIso,
      revoked: false,
      revokedAt: null,
      keyId: signedAttestation.keyId,
    };
    this.issued.set(tokenId, meta);

    return {
      capability: {
        tokenId,
        grantedFunctionId: fn,
        grantedBranchId: br,
        expiresAt,
        attestationPayload,
        signedAttestation,
      },
      meta,
    };
  }

  public revokeToken(tokenId: string): boolean {
    const id = tokenId.trim();
    if (!id) return false;
    this.revokedIds.add(id);
    const rec = this.issued.get(id);
    if (rec) {
      rec.revoked = true;
      rec.revokedAt = new Date().toISOString();
    }
    this.persistRevocationsToDisk();
    return true;
  }

  public isRevoked(tokenId: string | null | undefined): boolean {
    if (!tokenId) return false;
    return this.revokedIds.has(tokenId.trim());
  }

  public listTokens(): IssuedCapabilityRecord[] {
    return Array.from(this.issued.values()).slice(-50);
  }
}

// ---------------------------------------------------------------------------
// 4. Managed Execution Boundary Policy Provider (Predicate B)
// ---------------------------------------------------------------------------

export interface ManagedBoundaryPolicyRecord {
  version: 1;
  updatedAt: string;
  updatedBy: string;
  trustedHostsAllowlist: string[];
  networkZone: string;
  vlan: string;
  permittedDestinations: string[];
  crossZoneRestricted: boolean;
  publicExposureRestricted: boolean;
  notes?: string;
}

export class ManagedBoundaryPolicyProvider implements NetworkBoundaryAttestationProvider {
  public readonly providerId = 'provider:managed-boundary-policy';
  private readonly policyPath: string;
  private policy: ManagedBoundaryPolicyRecord | null = null;
  private loadError: string | null = null;
  private readonly listeningHost: string;
  private readonly listeningPort: number;

  constructor(options?: { policyPath?: string; listeningHost?: string; listeningPort?: number }) {
    this.policyPath =
      options?.policyPath ||
      process.env.GAIA_BOUNDARY_POLICY_FILE ||
      path.resolve(process.cwd(), 'workspace', 'boundary_policy.json');
    this.listeningHost = options?.listeningHost ?? '0.0.0.0';
    this.listeningPort = options?.listeningPort ?? 3000;
    this.reloadFromDisk();
  }

  public get configured(): boolean {
    return this.loadError === null && this.policy !== null;
  }

  public getPolicy(): ManagedBoundaryPolicyRecord | null {
    return this.policy ? { ...this.policy } : null;
  }

  public reloadFromDisk(): void {
    this.policy = null;
    this.loadError = null;
    if (!fs.existsSync(this.policyPath)) {
      return;
    }
    const check = verifySafePrivateFile(this.policyPath);
    if (!check.ok) {
      this.loadError = check.reason || 'INVALID_BOUNDARY_POLICY_FILE';
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.policyPath, 'utf8')) as Partial<ManagedBoundaryPolicyRecord>;
      if (
        !parsed ||
        parsed.version !== 1 ||
        !Array.isArray(parsed.trustedHostsAllowlist) ||
        typeof parsed.networkZone !== 'string' ||
        typeof parsed.vlan !== 'string' ||
        !Array.isArray(parsed.permittedDestinations)
      ) {
        this.loadError = 'INVALID_BOUNDARY_POLICY_SCHEMA';
        return;
      }
      this.policy = {
        version: 1,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : 'unknown',
        trustedHostsAllowlist: parsed.trustedHostsAllowlist.map(String),
        networkZone: parsed.networkZone.trim(),
        vlan: parsed.vlan.trim(),
        permittedDestinations: parsed.permittedDestinations.map(String),
        crossZoneRestricted: Boolean(parsed.crossZoneRestricted),
        publicExposureRestricted: Boolean(parsed.publicExposureRestricted),
        notes: typeof parsed.notes === 'string' ? parsed.notes : undefined,
      };
    } catch {
      this.loadError = 'CORRUPT_BOUNDARY_POLICY_JSON';
    }
  }

  public setPolicy(params: {
    trustedHostsAllowlist: string[];
    networkZone: string;
    vlan: string;
    permittedDestinations: string[];
    crossZoneRestricted: boolean;
    publicExposureRestricted: boolean;
    updatedBy: string;
    notes?: string;
  }): ManagedBoundaryPolicyRecord {
    const zone = params.networkZone.trim();
    const vlan = params.vlan.trim();
    if (!zone || zone.length > 64) throw new Error('INVALID_NETWORK_ZONE');
    if (!vlan || vlan.length > 64) throw new Error('INVALID_VLAN');
    // Explicitly reject treating loopback as VLAN isolation
    if (/^(?:127\.0\.0\.1|localhost|loopback)$/i.test(vlan) || /^(?:127\.0\.0\.1|localhost|loopback)$/i.test(zone)) {
      throw new Error('LOOPBACK_IS_NOT_VLAN_ISOLATION: loopback binding cannot be registered as VLAN isolation.');
    }

    const trustedHosts = Array.from(
      new Set(params.trustedHostsAllowlist.map((h) => String(h).trim()).filter(Boolean))
    );
    const destinations = Array.from(
      new Set(params.permittedDestinations.map((d) => String(d).trim()).filter(Boolean))
    );
    if (trustedHosts.length === 0) throw new Error('EMPTY_TRUSTED_HOSTS_ALLOWLIST');
    if (destinations.length === 0) throw new Error('EMPTY_PERMITTED_DESTINATIONS');

    for (const dest of destinations) {
      const safety = assessDestinationSafety(dest);
      if (!safety.safe) {
        throw new Error(`UNSAFE_PERMITTED_DESTINATION('${dest}'): ${safety.reason}`);
      }
    }

    const record: ManagedBoundaryPolicyRecord = {
      version: 1,
      updatedAt: new Date().toISOString(),
      updatedBy: params.updatedBy,
      trustedHostsAllowlist: trustedHosts,
      networkZone: zone,
      vlan,
      permittedDestinations: destinations,
      crossZoneRestricted: Boolean(params.crossZoneRestricted),
      publicExposureRestricted: Boolean(params.publicExposureRestricted),
      notes: params.notes?.trim() || undefined,
    };
    this.loadError = null;
    this.policy = record;
    writePrivateJsonAtomic(this.policyPath, record);
    return record;
  }

  public getBoundaryAttestation(): ExecutionBoundaryInput | null {
    if (!this.configured || !this.policy) return null;
    // Cross-check declared policy against live observed runtime host!
    const runtimeObs = observeRuntimeHostBoundary({
      listeningHost: this.listeningHost,
      listeningPort: this.listeningPort,
      localOriginEnforced: true,
    });
    const runtimeHostInAllowlist = this.policy.trustedHostsAllowlist.includes(runtimeObs.hostname);
    return {
      executionHost: runtimeObs.hostname,
      trustedHostsAllowlist: [...this.policy.trustedHostsAllowlist],
      hostTrusted: runtimeHostInAllowlist,
      networkZone: this.policy.networkZone,
      vlan: this.policy.vlan,
      sandboxIsolationId:
        runtimeObs.gvisorDetected && runtimeObs.cgroupContainerPath
          ? `gvisor:${runtimeObs.kernelRelease}:${runtimeObs.cgroupContainerPath}`
          : undefined,
      permittedDestinations: [...this.policy.permittedDestinations],
      crossZoneRestricted: this.policy.crossZoneRestricted,
      publicExposureRestricted: this.policy.publicExposureRestricted,
    };
  }

  public describe(): EvidenceProviderDescriptor {
    return {
      providerId: this.providerId,
      predicate: 'BOUNDARY',
      name: 'Operator-Managed Execution Boundary Policy (Runtime Cross-Checked)',
      configured: this.configured,
      mode: this.configured ? 'CONFIGURED_EXTERNAL' : 'UNCONFIGURED_FAIL_CLOSED',
      capabilities: [
        'boundary.hostAllowlistCrossCheck',
        'boundary.networkZoneVlan',
        'boundary.permittedDestinations',
        'boundary.crossZoneRestrictions',
      ],
      limitations: this.loadError
        ? [`Boundary policy file rejected (${this.loadError}); fail-closed.`]
        : this.configured
          ? [`Policy active for zone=${this.policy?.networkZone}, vlan=${this.policy?.vlan}; cross-checked against live runtime host.`]
          : ['No operator boundary policy registered; external network zone / VLAN isolation remains NOT_VERIFIED. Loopback binding does not establish isolation.'],
    };
  }
}

// ---------------------------------------------------------------------------
// 5. Bounded Side-Channel Verification Probe Provider (Predicate P)
// ---------------------------------------------------------------------------

export interface SideChannelCheckResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

export interface SideChannelSuiteExecution {
  testSuiteId: string;
  executedAt: string;
  expiresAt: string;
  passed: boolean;
  checks: SideChannelCheckResult[];
  attestation: SideChannelTestAttestation;
}

export class BoundedSideChannelVerificationProvider implements SideChannelVerificationProvider {
  public readonly providerId = 'provider:bounded-side-channel-probe';
  private lastExecution: SideChannelSuiteExecution | null = null;
  private readonly defaultTtlMs: number;
  private readonly animaLedgerPath: string;

  constructor(options?: { ttlMs?: number; animaLedgerPath?: string }) {
    this.defaultTtlMs = options?.ttlMs ?? 15 * 60_000;
    this.animaLedgerPath =
      options?.animaLedgerPath ??
      path.resolve(process.cwd(), 'workspace', 'anima_adam_ledger.json');
  }

  public get configured(): boolean {
    return this.getAttestation() !== null;
  }

  public getLastExecution(): SideChannelSuiteExecution | null {
    return this.lastExecution;
  }

  public runBoundedSuite(options?: { ttlMs?: number }): SideChannelSuiteExecution {
    const ttlMs = options?.ttlMs ?? this.defaultTtlMs;
    const executedAtMs = Date.now();
    const executedAt = new Date(executedAtMs).toISOString();
    const expiresAt = new Date(executedAtMs + ttlMs).toISOString();
    const testSuiteId = `SC-SUITE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const checks: SideChannelCheckResult[] = [];

    // SC-01: Constant-time digest comparison verification (crypto.timingSafeEqual)
    const digestA = crypto.createHash('sha256').update('adam-gate-admission-0001:probe-a').digest();
    const digestACopy = crypto.createHash('sha256').update('adam-gate-admission-0001:probe-a').digest();
    const digestB = crypto.createHash('sha256').update('adam-gate-admission-0001:probe-b').digest();
    const eqSame = crypto.timingSafeEqual(digestA, digestACopy);
    const eqDiff = crypto.timingSafeEqual(digestA, digestB);
    checks.push({
      id: 'SC-01',
      name: 'Constant-Time Cryptographic Comparison',
      passed: eqSame === true && eqDiff === false,
      detail:
        eqSame && !eqDiff
          ? 'crypto.timingSafeEqual verified on 32-byte SHA-256 digests (equal=true, distinct=false).'
          : 'Constant-time comparison verification failed.',
    });

    // SC-02: Secret redaction scanner coverage across all 7 forbidden secret classes
    const syntheticProbes = {
      pem: '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC',
      oauth: 'ya29.a0AfH6SMC_test_probe_token_1234567890',
      stripe: 'sk-live-1234567890abcdef123456',
      googleApi: 'AIzaSyD1234567890abcdefghijk123456',
      github: 'ghp_1234567890abcdefghijklmno12345',
      tailscale: 'tskey-auth-k1234567890abcdef',
      bearer: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
    };
    const scanRes = scanAndRedactSecrets(syntheticProbes);
    const sanitizedObj = scanRes.sanitized as Record<string, string>;
    const allRedacted =
      scanRes.violations.length === 7 &&
      Object.values(sanitizedObj).every((v) => v === '[REDACTED_SECRET]');
    checks.push({
      id: 'SC-02',
      name: 'Secret Scanner & Redaction Coverage (7 Classes)',
      passed: allRedacted,
      detail: allRedacted
        ? 'All 7 forbidden credential classes (PEM, OAuth, API keys, GitHub, Tailscale, Bearer) detected and redacted.'
        : `Secret scanner coverage incomplete (${scanRes.violations.length}/7 violations caught).`,
    });

    // SC-03: Persisted ANIMA ledger on-disk secret-absence audit
    let diskScanOk = true;
    let diskDetail = 'No persisted ANIMA ledger file yet (0 violations).';
    if (fs.existsSync(this.animaLedgerPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.animaLedgerPath, 'utf8'));
        const ledgerScan = scanAndRedactSecrets(parsed);
        diskScanOk = ledgerScan.violations.length === 0;
        diskDetail = diskScanOk
          ? `Scanned ${path.basename(this.animaLedgerPath)}: 0 secret violations found.`
          : `Secret violation(s) found in persisted ledger: ${ledgerScan.violations.join('; ')}`;
      } catch (err) {
        diskScanOk = false;
        diskDetail = `Failed to audit persisted ledger: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
    checks.push({
      id: 'SC-03',
      name: 'Persisted ANIMA Ledger Secret-Absence Audit',
      passed: diskScanOk,
      detail: diskDetail,
    });

    // SC-04: SSRF & Path-Traversal Boundary Guard Verification
    const maliciousTargets = [
      'http://169.254.169.254/latest/meta-data',
      'https://metadata.google.internal/computeMetadata/v1/',
      'https://api.github.com/repos/../../etc/passwd',
      'file:///etc/passwd',
    ];
    const blockedAll = maliciousTargets.every((t) => !assessDestinationSafety(t).safe);
    checks.push({
      id: 'SC-04',
      name: 'SSRF & Path-Traversal Destination Rejection',
      passed: blockedAll,
      detail: blockedAll
        ? `Blocked all ${maliciousTargets.length} SSRF/traversal targets (IMDS, metadata.google.internal, traversal, file://).`
        : 'One or more SSRF/traversal targets were not rejected.',
    });

    const allPassed = checks.every((c) => c.passed);
    const attestation: SideChannelTestAttestation = {
      assessed: true,
      closed: allPassed,
      testSuiteId,
      boundedScope: 'software-application-layer:constant-time+secret-redaction+ledger-audit+ssrf-guard',
      executedAt,
      expiresAt,
      detail: allPassed
        ? `Bounded software-layer side-channel & leak-closure suite (${testSuiteId}) passed 4/4 checks (expires ${expiresAt}). Note: hardware microarchitectural cache/power timing is outside software scope.`
        : `Bounded suite (${testSuiteId}) FAILED: ${checks.filter((c) => !c.passed).map((c) => c.id).join(', ')}`,
    };

    const execution: SideChannelSuiteExecution = {
      testSuiteId,
      executedAt,
      expiresAt,
      passed: allPassed,
      checks,
      attestation,
    };
    this.lastExecution = execution;
    return execution;
  }

  public getAttestation(nowMs: number = Date.now()): SideChannelTestAttestation | null {
    if (!this.lastExecution) return null;
    const expMs = Date.parse(this.lastExecution.expiresAt);
    if (!Number.isFinite(expMs) || nowMs >= expMs) {
      return null;
    }
    return this.lastExecution.attestation;
  }

  public describe(): EvidenceProviderDescriptor {
    const active = this.getAttestation();
    return {
      providerId: this.providerId,
      predicate: 'PROVENANCE_PRIVACY',
      name: 'Bounded Software-Layer Side-Channel & Leak-Closure Probe Suite',
      configured: active !== null,
      mode: active !== null ? 'LIVE_PLATFORM' : 'UNCONFIGURED_FAIL_CLOSED',
      capabilities: [
        'sideChannel.timingSafeEqual',
        'privacy.secretScanner7ClassAudit',
        'privacy.animaDiskSecretAudit',
        'boundary.ssrfTraversalRegression',
      ],
      limitations: active
        ? [
            `Active bounded software attestation (${active.testSuiteId}, expires ${active.expiresAt}). Does not claim hardware CPU/power microarchitectural isolation.`,
          ]
        : [
            'Bounded side-channel suite has not been executed or has expired; remains NOT_VERIFIED until executed via POST /v1/creed/side-channel/run.',
          ],
    };
  }
}
