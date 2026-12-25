export type CrystallineTierId = 0 | 1 | 2 | 3 | 4 | 5;

export type CrystallineBranch = 'source' | 'algorithm' | 'tdoc' | 'runtime';

export type GateDecision = 'ACCEPTED' | 'QUARANTINED' | 'PENDING';

export type ShellTarget =
  | 'posix-sh'
  | 'legacy-bash-2.03'
  | 'modern-bash'
  | 'powershell'
  | 'python'
  | 'node-bun';

export interface CrystallineTierSpec {
  tier: CrystallineTierId;
  code: string;
  title: string;
  role: string;
  requirements: string[];
}

export const CRYSTALLINE_TIERS: CrystallineTierSpec[] = [
  {
    tier: 0,
    code: 'CRYSTALLINE ZERO',
    title: 'Root Seed',
    role: 'Root manifest · trusted public key · genesis digest · policy version',
    requirements: ['genesis_digest_valid', 'root_public_key_bound'],
  },
  {
    tier: 1,
    code: 'CRYSTALLINE I',
    title: 'Source Integrity',
    role: 'Canonical source bytes · SHA-256 · version identity · provenance',
    requirements: ['canonical_serialized', 'source_sha256_verified', 'version_tagged'],
  },
  {
    tier: 2,
    code: 'CRYSTALLINE II',
    title: 'Algorithm Encapsulation',
    role: 'Algorithm manifests · I/O contracts · dependency digests · test evidence',
    requirements: ['io_contract_declared', 'dependency_digests_verified', 'test_evidence_passed'],
  },
  {
    tier: 3,
    code: 'CRYSTALLINE III',
    title: 'TDoc Orchestration',
    role: 'Execution tickets · dependency ordering · inverse traces · signed receipts',
    requirements: ['parent_tdoc_linked', 'execution_ticket_issued', 'receipt_signed'],
  },
  {
    tier: 4,
    code: 'CRYSTALLINE IV',
    title: 'Polyglot Shell',
    role: 'AXIR lowering · POSIX sh · Legacy Bash · Python · Node · PowerShell',
    requirements: ['axir_contract_valid', 'legacy_shell_portable', 'quine_reconstructed'],
  },
  {
    tier: 5,
    code: 'CRYSTALLINE V',
    title: 'ADAM Verification',
    role: 'Independent validation · authorization · quarantine · release',
    requirements: ['all_lower_tiers_passed', 'checkpoint_signature_valid', 'adam_released'],
  },
];

export interface CrystallineGenesisManifest {
  seed_id: 'AE.CRYSTAL.ROOT';
  schema_version: '1.0.0';
  root_name: 'AE.CRYSTAL.MERKLE.SEED';
  policy_version: string;
  created_at: string;
  branches: CrystallineBranch[];
  doctrine: {
    boundary: string;
    capacity: string;
    correctness: string;
  };
  invariant: string;
  root_public_key_pem: string;
  public_key_fingerprint: string;
  genesis_digest: string;
}

export interface MerkleLeafInput {
  leaf_id: string;
  project_id: string;
  branch: CrystallineBranch;
  version: string;
  payload: Record<string, unknown>;
}

export interface MerkleLeafNode extends MerkleLeafInput {
  canonical_json: string;
  leaf_hash: string;
}

export interface MerkleProofStep {
  position: 'left' | 'right';
  sibling_hash: string;
}

export interface MerkleTreeSnapshot {
  version: number;
  root_hash: string;
  leaf_count: number;
  leaves: MerkleLeafNode[];
  levels: string[][];
}

export interface SignedMerkleCheckpoint {
  checkpoint_id: string;
  version: number;
  parent_root_hash: string | null;
  merkle_root: string;
  tree_schema: 'AE.CRYSTAL.MERKLE.v1';
  leaf_count: number;
  signature_algorithm: 'Ed25519';
  signature_hex: string;
  public_key_fingerprint: string;
  signed_at: string;
  decision: GateDecision;
  note: string;
}

export interface TDocRecord {
  tdoc_id: string;
  parent_tdoc: string | null;
  project_id: string;
  branch: CrystallineBranch;
  title: string;
  source_merkle_root: string;
  algorithm_manifest: {
    name: string;
    version: string;
    io_contract: string;
    dependency_digests: string[];
    tests_passed: boolean;
  };
  execution_ticket: string;
  environment_manifest: {
    shell_target: ShellTarget;
    os_family: string;
    legacy_compatible: boolean;
    warnings: string[];
  };
  verification_receipt: {
    adam_decision: GateDecision;
    tier_reached: CrystallineTierId;
    checks: Array<{
      tier: CrystallineTierId;
      label: string;
      passed: boolean;
      detail: string;
    }>;
    verified_at: string;
  };
  result_merkle_root: string | null;
  signature: string | null;
}

export interface ProjectTrustSummary {
  project_id: string;
  subsystem_role: string;
  version: string;
  highest_tier: CrystallineTierId;
  decision: GateDecision;
  latest_tdoc_id: string;
  source_digest: string;
  checkpoint_version: number;
}

export interface AXIRInstruction {
  schema: 'AE.AXIR.v1';
  operation: string;
  args: string[];
  types: string[];
  capabilities: string[];
  runtime_constraints: {
    max_duration_ms: number;
    legacy_posix_safe: boolean;
    allow_network: boolean;
  };
  authorization: {
    required_tier: CrystallineTierId;
    ticket_required: boolean;
  };
  expected_outputs: string[];
  verification_policy: string;
}

export interface LegacyShellAudit {
  compatible_posix: boolean;
  compatible_legacy_bash: boolean;
  violations: Array<{
    construct: string;
    reason: string;
    remedy: string;
  }>;
}

export interface CrystallineTestResult {
  id: string;
  name: string;
  passed: boolean;
  duration_ms: number;
  evidence: string;
}

/**
 * Deterministic canonical serializer:
 * - Normalizes strings with Unicode NFC
 * - Sorts object keys lexicographically at every depth
 * - Omits undefined object properties cleanly
 */
export function canonicalSerialize(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Non-finite numbers are prohibited in canonical Crystalline manifests.');
    }
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (typeof value === 'string') {
    return JSON.stringify(value.normalize('NFC'));
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalSerialize(item === undefined ? null : item)).join(',') + ']';
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((k) => record[k] !== undefined)
      .sort();
    return (
      '{' +
      keys
        .map((k) => `${JSON.stringify(k.normalize('NFC'))}:${canonicalSerialize(record[k])}`)
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(String(value));
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashMerkleLeaf(
  domain: CrystallineBranch,
  canonicalPayloadJson: string
): Promise<string> {
  return sha256Hex(`AE.CRYSTAL.LEAF|${domain}|${canonicalPayloadJson}`);
}

export async function hashMerkleNode(leftHex: string, rightHex: string): Promise<string> {
  return sha256Hex(`AE.CRYSTAL.NODE|${leftHex}|${rightHex}`);
}

export async function buildMerkleTree(
  version: number,
  inputs: MerkleLeafInput[]
): Promise<MerkleTreeSnapshot> {
  if (inputs.length === 0) {
    const emptyRoot = await sha256Hex('AE.CRYSTAL.EMPTY');
    return {
      version,
      root_hash: emptyRoot,
      leaf_count: 0,
      leaves: [],
      levels: [[emptyRoot]],
    };
  }

  const leaves: MerkleLeafNode[] = await Promise.all(
    inputs.map(async (item) => {
      const canonical = canonicalSerialize({
        leaf_id: item.leaf_id,
        project_id: item.project_id,
        branch: item.branch,
        version: item.version,
        payload: item.payload,
      });
      const leafHash = await hashMerkleLeaf(item.branch, canonical);
      return {
        ...item,
        canonical_json: canonical,
        leaf_hash: leafHash,
      };
    })
  );

  const levels: string[][] = [leaves.map((l) => l.leaf_hash)];
  let currentLevel = levels[0];

  while (currentLevel.length > 1) {
    const nextLevel: string[] = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      const left = currentLevel[i];
      const right = i + 1 < currentLevel.length ? currentLevel[i + 1] : currentLevel[i];
      nextLevel.push(await hashMerkleNode(left, right));
    }
    levels.push(nextLevel);
    currentLevel = nextLevel;
  }

  return {
    version,
    root_hash: currentLevel[0],
    leaf_count: leaves.length,
    leaves,
    levels,
  };
}

export function generateInclusionProof(
  tree: MerkleTreeSnapshot,
  leafId: string
): MerkleProofStep[] {
  const index = tree.leaves.findIndex((l) => l.leaf_id === leafId);
  if (index === -1) return [];

  const proof: MerkleProofStep[] = [];
  let cursor = index;

  for (let levelIdx = 0; levelIdx < tree.levels.length - 1; levelIdx++) {
    const level = tree.levels[levelIdx];
    const isRight = cursor % 2 === 1;
    const siblingIndex = isRight
      ? cursor - 1
      : cursor + 1 < level.length
      ? cursor + 1
      : cursor;

    proof.push({
      position: isRight ? 'left' : 'right',
      sibling_hash: level[siblingIndex],
    });
    cursor = Math.floor(cursor / 2);
  }

  return proof;
}

export async function verifyInclusionProof(
  domain: CrystallineBranch,
  canonicalJson: string,
  proof: MerkleProofStep[],
  expectedRoot: string
): Promise<{ valid: boolean; leafHash: string; computedRoot: string }> {
  const leafHash = await hashMerkleLeaf(domain, canonicalJson);
  let computedRoot = leafHash;

  for (const step of proof) {
    computedRoot =
      step.position === 'left'
        ? await hashMerkleNode(step.sibling_hash, computedRoot)
        : await hashMerkleNode(computedRoot, step.sibling_hash);
  }

  return {
    valid: computedRoot === expectedRoot,
    leafHash,
    computedRoot,
  };
}

/**
 * Legacy POSIX sh / Bash 2.03 portability auditor (AE.AXS.SHELL.CORE).
 * Prohibits associative arrays, [[ ... ]], mapfile/readarray, process substitution,
 * coproc, modern parameter transformations, and unsafe eval.
 */
export function auditLegacyShellCompatibility(script: string): LegacyShellAudit {
  const rules: Array<{ pattern: RegExp; construct: string; reason: string; remedy: string }> = [
    {
      pattern: /\bdeclare\s+-[a-zA-Z]*A/,
      construct: 'declare -A',
      reason: 'Associative arrays require Bash 4.0+ and fail under POSIX sh and Bash 2.03.',
      remedy: 'Use indexed flat key/value records or printf field separation.',
    },
    {
      pattern: /\[\[[\s\S]*?\]\]/,
      construct: '[[ ... ]]',
      reason: 'Extended test brackets are non-POSIX and unavailable in strict /bin/sh.',
      remedy: 'Replace with POSIX single brackets [ ... ] and quoted variables.',
    },
    {
      pattern: /\b(mapfile|readarray)\b/,
      construct: 'mapfile / readarray',
      reason: 'Introduced in Bash 4.0; unavailable in Bash 2.x and POSIX sh.',
      remedy: 'Use while IFS= read -r line loops.',
    },
    {
      pattern: /[<>]\([^)]+\)/,
      construct: 'Process substitution <( ) / >( )',
      reason: 'Requires /dev/fd FIFO support and fails in POSIX sh mode.',
      remedy: 'Use pipes or temporary FIFO handles safely cleaned up via trap.',
    },
    {
      pattern: /\bcoproc\b/,
      construct: 'coproc',
      reason: 'Modern Bash 4.0+ keyword unsupported by legacy Bash and POSIX sh.',
      remedy: 'Use named FIFOs or background workers tracked by PID.',
    },
    {
      pattern: /\$\{[A-Za-z_][A-Za-z0-9_]*@[QEPaAuULK]\}/,
      construct: '${var@OP} parameter transform',
      reason: 'Added in Bash 4.4+; triggers bad substitution in Bash 2.03 and sh.',
      remedy: 'Use POSIX printf "%s" quoting or sed sanitization.',
    },
    {
      pattern: /(^|[;&|\s])eval\s+/m,
      construct: 'eval',
      reason: 'Dynamic eval bypasses static AXIR parsing and breaks trust isolation.',
      remedy: 'Dispatch explicitly typed AXIR subcommands via case statements.',
    },
  ];

  const violations: LegacyShellAudit['violations'] = [];
  for (const rule of rules) {
    if (rule.pattern.test(script)) {
      violations.push({
        construct: rule.construct,
        reason: rule.reason,
        remedy: rule.remedy,
      });
    }
  }

  return {
    compatible_posix: violations.length === 0,
    compatible_legacy_bash: violations.length === 0,
    violations,
  };
}

/**
 * Lowers a structured or natural command into canonical AXIR (AE.CRYSTAL.AXIR v1.6)
 * and renders native adapters across POSIX sh, Legacy Bash 2.03, Modern Bash,
 * Python 3, Node/Bun, and PowerShell.
 */
export function compileCommandToAXIR(
  operation: string,
  args: string[],
  requiredTier: CrystallineTierId = 3
): {
  axir: AXIRInstruction;
  axirCanonical: string;
  adapters: Record<ShellTarget, string>;
} {
  const safeOp = operation.replace(/[^a-zA-Z0-9._:-]/g, '_') || 'verify_manifest';
  const safeArgs = args.map((a) => a.trim()).filter(Boolean);

  const axir: AXIRInstruction = {
    schema: 'AE.AXIR.v1',
    operation: safeOp,
    args: safeArgs,
    types: safeArgs.map((a) => (/^-?\d+(\.\d+)?$/.test(a) ? 'number' : 'string')),
    capabilities: ['crystalline.read', 'checkpoint.verify'],
    runtime_constraints: {
      max_duration_ms: 5000,
      legacy_posix_safe: true,
      allow_network: false,
    },
    authorization: {
      required_tier: requiredTier,
      ticket_required: true,
    },
    expected_outputs: ['verification_receipt', 'sha256_digest'],
    verification_policy: 'STRICT_ADAM_TIER_V',
  };

  const axirCanonical = canonicalSerialize(axir);
  const shQuotedArgs = safeArgs
    .map((a) => `'${a.replace(/'/g, `'\\''`)}'`)
    .join(' ');
  const psQuotedArgs = safeArgs
    .map((a) => `'${a.replace(/'/g, `''`)}'`)
    .join(', ');

  const adapters: Record<ShellTarget, string> = {
    'posix-sh': [
      '#!/bin/sh',
      'set -eu',
      `AXIR_OP='${safeOp}'`,
      `crystal_dispatch "${'$'}AXIR_OP" ${shQuotedArgs}`.trim(),
    ].join('\n'),
    'legacy-bash-2.03': [
      '#!/usr/bin/env bash',
      '# Target compatibility: GNU Bash 2.03 / POSIX baseline',
      'set -e',
      `AXIR_OP='${safeOp}'`,
      `case "${'$'}AXIR_OP" in`,
      `  ${safeOp}) printf '%s\\n' "AXIR:${safeOp}" ${shQuotedArgs} ;;`,
      '  *) exit 2 ;;',
      'esac',
    ].join('\n'),
    'modern-bash': [
      '#!/usr/bin/env bash',
      'set -Eeuo pipefail',
      `declare -ra AXIR_ARGS=(${shQuotedArgs})`,
      `printf 'AXIR_OP=%s ARGS=%s\\n' '${safeOp}' "${'$'}{AXIR_ARGS[*]:-}"`,
    ].join('\n'),
    python: [
      '#!/usr/bin/env python3',
      'import hashlib, json',
      `axir = json.loads(${JSON.stringify(axirCanonical)})`,
      `digest = hashlib.sha256(json.dumps(axir, sort_keys=True, separators=(",", ":")).encode()).hexdigest()`,
      `print(json.dumps({"op": axir["operation"], "sha256": digest}))`,
    ].join('\n'),
    'node-bun': [
      `import { createHash } from 'crypto';`,
      `const axir = ${axirCanonical};`,
      `const digest = createHash('sha256').update(JSON.stringify(axir)).digest('hex');`,
      `console.log({ op: axir.operation, digest });`,
    ].join('\n'),
    powershell: [
      `$ErrorActionPreference = 'Stop'`,
      `$AxirOp = '${safeOp}'`,
      `$AxirArgs = @(${psQuotedArgs})`,
      `Write-Output ("AXIR:{0} ARGS:{1}" -f $AxirOp, ($AxirArgs -join ' '))`,
    ].join('\n'),
  };

  return { axir, axirCanonical, adapters };
}
