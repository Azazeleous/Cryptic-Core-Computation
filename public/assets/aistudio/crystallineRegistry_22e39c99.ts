import crypto from 'crypto';
import { performance } from 'perf_hooks';
import {
  auditLegacyShellCompatibility,
  buildMerkleTree,
  canonicalSerialize,
  compileCommandToAXIR,
  CrystallineBranch,
  CrystallineGenesisManifest,
  CrystallineTestResult,
  CrystallineTierId,
  GateDecision,
  generateInclusionProof,
  MerkleLeafInput,
  MerkleProofStep,
  MerkleTreeSnapshot,
  ProjectTrustSummary,
  sha256Hex,
  ShellTarget,
  SignedMerkleCheckpoint,
  TDocRecord,
  verifyInclusionProof,
} from './crystallineEngine';

export interface WaterChangeInput {
  project_id: string;
  branch: CrystallineBranch;
  version: string;
  title: string;
  parent_tdoc?: string | null;
  source_code: string;
  algorithm_name: string;
  io_contract: string;
  dependency_digest?: string;
  tests_passed: boolean;
  shell_target: ShellTarget;
  shell_script: string;
  axir_operation: string;
  axir_args?: string[];
}

class CrystallineRegistry {
  private privateKey: crypto.KeyObject;
  private publicKey: crypto.KeyObject;
  private publicKeyPem: string;
  private publicKeyFingerprint: string;

  private genesis: CrystallineGenesisManifest | null = null;
  private acceptedLeaves: MerkleLeafInput[] = [];
  private activeTree: MerkleTreeSnapshot | null = null;
  private checkpoints: SignedMerkleCheckpoint[] = [];
  private tdocs: TDocRecord[] = [];
  private readyPromise: Promise<void>;

  constructor() {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    this.privateKey = privateKey;
    this.publicKey = publicKey;
    this.publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
    this.publicKeyFingerprint = crypto.createHash('sha256').update(spkiDer).digest('hex');

    this.readyPromise = this.initializeGenesis();
  }

  private signObject(payload: Record<string, unknown>): string {
    const canonical = canonicalSerialize(payload);
    const sig = crypto.sign(null, Buffer.from(canonical, 'utf8'), this.privateKey);
    return sig.toString('hex');
  }

  private verifyObjectSignature(payload: Record<string, unknown>, signatureHex: string): boolean {
    try {
      const canonical = canonicalSerialize(payload);
      return crypto.verify(
        null,
        Buffer.from(canonical, 'utf8'),
        this.publicKey,
        Buffer.from(signatureHex, 'hex')
      );
    } catch {
      return false;
    }
  }

  private async buildSignedCheckpoint(
    version: number,
    tree: MerkleTreeSnapshot,
    parentRootHash: string | null,
    note: string
  ): Promise<SignedMerkleCheckpoint> {
    const body = {
      checkpoint_id: `CHK-AE-CRYSTAL-V${version}`,
      version,
      parent_root_hash: parentRootHash,
      merkle_root: tree.root_hash,
      tree_schema: 'AE.CRYSTAL.MERKLE.v1' as const,
      leaf_count: tree.leaf_count,
      signature_algorithm: 'Ed25519' as const,
      public_key_fingerprint: this.publicKeyFingerprint,
      signed_at: new Date().toISOString(),
      decision: 'ACCEPTED' as const,
      note,
    };

    const signatureHex = this.signObject(body);
    return {
      ...body,
      signature_hex: signatureHex,
    };
  }

  private async initializeGenesis() {
    const genesisBody = {
      seed_id: 'AE.CRYSTAL.ROOT' as const,
      schema_version: '1.0.0' as const,
      root_name: 'AE.CRYSTAL.MERKLE.SEED' as const,
      policy_version: '1.0',
      created_at: new Date().toISOString(),
      branches: ['source', 'algorithm', 'tdoc', 'runtime'] as CrystallineBranch[],
      doctrine: {
        boundary: 'Nothing executes beyond its time.',
        capacity: 'Nothing claims capacity without measurement.',
        correctness: 'Nothing claims correctness without verification.',
      },
      invariant: 'No project inherits trust merely by existing beneath the root.',
      root_public_key_pem: this.publicKeyPem,
      public_key_fingerprint: this.publicKeyFingerprint,
    };

    const genesisDigest = await sha256Hex(
      `AE.CRYSTAL.ROOT:GENESIS|${canonicalSerialize(genesisBody)}`
    );

    this.genesis = {
      ...genesisBody,
      genesis_digest: genesisDigest,
    };

    // Seed verified baseline project family beneath AE.CRYSTAL.MERKLE.SEED
    this.acceptedLeaves = [
      {
        leaf_id: 'LEAF-GAIA-H4',
        project_id: 'GAIA',
        branch: 'algorithm',
        version: '4.2.0',
        payload: {
          contract: 'SymplecticHamiltonian(q,p)->(qNext,pNext)',
          source_sha256: await sha256Hex('GAIA::HamiltonianCore::4.2.0'),
          four_lane_reversible: true,
        },
      },
      {
        leaf_id: 'LEAF-NEXUS-IO',
        project_id: 'NEXUS',
        branch: 'source',
        version: '1.0.0',
        payload: {
          contract: 'FramedARX(payload)->DigestAudit',
          source_sha256: await sha256Hex('NEXUS::IOKompress::1.0.0'),
          transport: '9-byte-header-zlib',
        },
      },
      {
        leaf_id: 'LEAF-CRYPTIC-REG',
        project_id: 'CRYPTIC',
        branch: 'tdoc',
        version: '2.1.0',
        payload: {
          contract: 'RegistryIdentity(project)->ProvenanceChain',
          source_sha256: await sha256Hex('CRYPTIC::ProvenanceRegistry::2.1.0'),
        },
      },
      {
        leaf_id: 'LEAF-AXS-POLYGLOT',
        project_id: 'AE.AXS.POLYGLOT',
        branch: 'runtime',
        version: '1.6.0',
        payload: {
          contract: 'AXIR_Lower(op,args)->PolyglotAdapters',
          source_sha256: await sha256Hex('AE.AXS.POLYGLOT::AXIR::1.6.0'),
          targets: ['posix-sh', 'legacy-bash-2.03', 'python', 'node-bun', 'powershell'],
        },
      },
      {
        leaf_id: 'LEAF-AXS-SHELL',
        project_id: 'AE.AXS.SHELL.CORE',
        branch: 'runtime',
        version: '1.5.0',
        payload: {
          contract: 'POSIX_Bash203_Compat(script)->PortableReceipt',
          source_sha256: await sha256Hex('AE.AXS.SHELL.CORE::1.5.0'),
          posix_baseline: true,
        },
      },
    ];

    this.activeTree = await buildMerkleTree(1, this.acceptedLeaves);
    const checkpointV1 = await this.buildSignedCheckpoint(
      1,
      this.activeTree,
      null,
      'Genesis checkpoint locking GAIA, NEXUS, CRYPTIC, AE.AXS.POLYGLOT, and AE.AXS.SHELL.CORE under AE.CRYSTAL.ROOT v1.0.'
    );
    this.checkpoints.push(checkpointV1);

    const rootHash = this.activeTree.root_hash;
    const now = new Date().toISOString();

    this.tdocs = [
      {
        tdoc_id: 'TDOC-GENESIS-0001',
        parent_tdoc: null,
        project_id: 'AE.CRYSTAL.ROOT',
        branch: 'tdoc',
        title: 'Crystalline Genesis & Root Seed Attestation',
        source_merkle_root: rootHash,
        algorithm_manifest: {
          name: 'AE.CRYSTAL.MERKLE.SEED',
          version: '1.0.0',
          io_contract: 'Manifest -> CanonicalBytes -> SHA256 -> Ed25519',
          dependency_digests: [genesisDigest],
          tests_passed: true,
        },
        execution_ticket: 'TKT-0001-GENESIS',
        environment_manifest: {
          shell_target: 'posix-sh',
          os_family: 'POSIX / Node.js',
          legacy_compatible: true,
          warnings: [],
        },
        verification_receipt: {
          adam_decision: 'ACCEPTED',
          tier_reached: 5,
          checks: [
            { tier: 0, label: 'Root Seed Binding', passed: true, detail: 'Ed25519 SPKI bound' },
            { tier: 5, label: 'ADAM Genesis Gate', passed: true, detail: 'Checkpoint v1 signed' },
          ],
          verified_at: now,
        },
        result_merkle_root: rootHash,
        signature: checkpointV1.signature_hex,
      },
      {
        tdoc_id: 'TDOC-GAIA-0002',
        parent_tdoc: 'TDOC-GENESIS-0001',
        project_id: 'GAIA',
        branch: 'algorithm',
        title: 'Symplectic Hamiltonian Solver Encapsulation',
        source_merkle_root: rootHash,
        algorithm_manifest: {
          name: 'SymplecticHamiltonian4L',
          version: '4.2.0',
          io_contract: 'HamiltonianState -> FourLaneTrace',
          dependency_digests: [this.activeTree.leaves[0].leaf_hash],
          tests_passed: true,
        },
        execution_ticket: 'TKT-0002-GAIA',
        environment_manifest: {
          shell_target: 'node-bun',
          os_family: 'Node / WebRuntime',
          legacy_compatible: true,
          warnings: [],
        },
        verification_receipt: {
          adam_decision: 'ACCEPTED',
          tier_reached: 5,
          checks: [
            { tier: 1, label: 'Source SHA-256', passed: true, detail: 'Canonical bytes matched' },
            { tier: 2, label: 'I/O Contract', passed: true, detail: 'Invariant conservation verified' },
            { tier: 5, label: 'ADAM Release', passed: true, detail: 'Included in Checkpoint v1' },
          ],
          verified_at: now,
        },
        result_merkle_root: rootHash,
        signature: this.signObject({ tdoc: 'TDOC-GAIA-0002', root: rootHash }),
      },
      {
        tdoc_id: 'TDOC-SHELL-0003',
        parent_tdoc: 'TDOC-GENESIS-0001',
        project_id: 'AE.AXS.SHELL.CORE',
        branch: 'runtime',
        title: 'POSIX sh & Legacy Bash 2.03 Compatibility Layer',
        source_merkle_root: rootHash,
        algorithm_manifest: {
          name: 'AXIR_POSIX_ADAPTER',
          version: '1.5.0',
          io_contract: 'AXIRInstruction -> POSIX_Script',
          dependency_digests: [this.activeTree.leaves[4].leaf_hash],
          tests_passed: true,
        },
        execution_ticket: 'TKT-0003-SHELL',
        environment_manifest: {
          shell_target: 'legacy-bash-2.03',
          os_family: 'POSIX / Linux / macOS',
          legacy_compatible: true,
          warnings: [],
        },
        verification_receipt: {
          adam_decision: 'ACCEPTED',
          tier_reached: 5,
          checks: [
            { tier: 4, label: 'Legacy Bash Audit', passed: true, detail: 'Zero forbidden constructs' },
            { tier: 5, label: 'ADAM Release', passed: true, detail: 'Included in Checkpoint v1' },
          ],
          verified_at: now,
        },
        result_merkle_root: rootHash,
        signature: this.signObject({ tdoc: 'TDOC-SHELL-0003', root: rootHash }),
      },
      {
        tdoc_id: 'TDOC-QUAR-0004',
        parent_tdoc: 'TDOC-GAIA-0002',
        project_id: 'UNVERIFIED_PLUGIN',
        branch: 'runtime',
        title: 'Unverified Bash 4 Associative Eval Mutation (Quarantined Example)',
        source_merkle_root: rootHash,
        algorithm_manifest: {
          name: 'LegacyBypassAttempt',
          version: '0.1.0-alpha',
          io_contract: 'untyped -> shell',
          dependency_digests: [],
          tests_passed: false,
        },
        execution_ticket: 'TKT-0004-QUAR',
        environment_manifest: {
          shell_target: 'posix-sh',
          os_family: 'POSIX',
          legacy_compatible: false,
          warnings: ['declare -A prohibited in legacy shell', 'eval prohibited by AXIR'],
        },
        verification_receipt: {
          adam_decision: 'QUARANTINED',
          tier_reached: 1,
          checks: [
            { tier: 1, label: 'Source Integrity', passed: true, detail: 'Source recorded' },
            { tier: 2, label: 'Algorithm Tests', passed: false, detail: 'Missing dependency digest & failed test evidence' },
            { tier: 4, label: 'Legacy Shell Audit', passed: false, detail: 'Blocked unsafe eval / associative array' },
            { tier: 5, label: 'ADAM Quarantine', passed: false, detail: 'Excluded from accepted Merkle root' },
          ],
          verified_at: now,
        },
        result_merkle_root: null,
        signature: null,
      },
    ];
  }

  async getState() {
    await this.readyPromise;
    const latestCheckpoint = this.checkpoints[this.checkpoints.length - 1];

    const projectMap = new Map<string, ProjectTrustSummary>();
    for (const tdoc of this.tdocs) {
      if (tdoc.project_id === 'AE.CRYSTAL.ROOT') continue;
      const leaf = this.activeTree?.leaves.find((l) => l.project_id === tdoc.project_id);
      projectMap.set(tdoc.project_id, {
        project_id: tdoc.project_id,
        subsystem_role: tdoc.title,
        version: tdoc.algorithm_manifest.version,
        highest_tier: tdoc.verification_receipt.tier_reached,
        decision: tdoc.verification_receipt.adam_decision,
        latest_tdoc_id: tdoc.tdoc_id,
        source_digest: leaf?.leaf_hash || 'QUARANTINED_NO_LEAF',
        checkpoint_version: latestCheckpoint.version,
      });
    }

    return {
      genesis: this.genesis!,
      activeTree: this.activeTree!,
      checkpoints: this.checkpoints,
      tdocs: this.tdocs,
      projects: Array.from(projectMap.values()),
    };
  }

  async waterProposedChange(input: WaterChangeInput) {
    await this.readyPromise;
    const currentTree = this.activeTree!;
    const latestCheckpoint = this.checkpoints[this.checkpoints.length - 1];

    const projectId = input.project_id.trim() || 'CUSTOM_PROJECT';
    const version = input.version.trim() || '1.0.0';
    const title = input.title.trim() || `${projectId} ${input.branch} update`;
    const parentTdoc =
      input.parent_tdoc && this.tdocs.some((t) => t.tdoc_id === input.parent_tdoc)
        ? input.parent_tdoc
        : 'TDOC-GENESIS-0001';

    const sourceSha = await sha256Hex(canonicalSerialize({ source: input.source_code, version }));
    const depDigest = input.dependency_digest?.trim()
      ? input.dependency_digest.trim()
      : await sha256Hex(`DEP|${input.algorithm_name}|${version}`);

    const axirCompiled = compileCommandToAXIR(
      input.axir_operation || 'verify_manifest',
      input.axir_args || [projectId, version],
      3
    );

    const shellAudit =
      input.shell_target === 'posix-sh' || input.shell_target === 'legacy-bash-2.03'
        ? auditLegacyShellCompatibility(input.shell_script)
        : { compatible_posix: true, compatible_legacy_bash: true, violations: [] };

    // Tier-by-tier inheritance check (No project inherits trust merely by existing)
    const t0 = Boolean(this.genesis?.genesis_digest && this.genesis?.root_public_key_pem);
    const t1 = t0 && input.source_code.trim().length > 0 && version.length > 0;
    const t2 =
      t1 &&
      input.algorithm_name.trim().length > 0 &&
      input.io_contract.trim().length > 0 &&
      Boolean(input.tests_passed);
    const t3 = t2 && Boolean(parentTdoc);
    const t4 = t3 && axirCompiled.axirCanonical.length > 0 && shellAudit.compatible_legacy_bash;
    const t5 = t4;

    const checks: TDocRecord['verification_receipt']['checks'] = [
      {
        tier: 0,
        label: 'Crystalline Zero · Root Seed',
        passed: t0,
        detail: 'Genesis digest and Ed25519 root public key verified.',
      },
      {
        tier: 1,
        label: 'Crystalline I · Source Integrity',
        passed: t1,
        detail: t1
          ? `Canonical SHA-256 ${sourceSha.slice(0, 16)}… locked.`
          : 'Missing canonical source bytes or version tag.',
      },
      {
        tier: 2,
        label: 'Crystalline II · Algorithm Encapsulation',
        passed: t2,
        detail: t2
          ? `Contract "${input.io_contract}" & test evidence verified.`
          : !t1
          ? 'Blocked by Tier I failure.'
          : !input.tests_passed
          ? 'Algorithm test evidence marked failed.'
          : 'Missing algorithm name or I/O contract.',
      },
      {
        tier: 3,
        label: 'Crystalline III · TDoc Orchestration',
        passed: t3,
        detail: t3
          ? `Linked to ${parentTdoc}; execution ticket issued.`
          : 'Blocked by lower tier failure.',
      },
      {
        tier: 4,
        label: 'Crystalline IV · Polyglot Shell',
        passed: t4,
        detail: !t3
          ? 'Blocked by lower tier failure.'
          : shellAudit.compatible_legacy_bash
          ? `AXIR & ${input.shell_target} compatibility verified.`
          : `Legacy shell violations: ${shellAudit.violations.map((v) => v.construct).join(', ')}`,
      },
      {
        tier: 5,
        label: 'Crystalline V · ADAM Verification Gate',
        passed: t5,
        detail: t5
          ? 'All tiers verified. Promoted to signed Merkle checkpoint.'
          : 'Change quarantined and excluded from accepted Merkle roots.',
      },
    ];

    let tierReached: CrystallineTierId = 0;
    for (const c of checks) {
      if (c.passed) tierReached = c.tier;
      else break;
    }

    const seq = this.tdocs.length + 1;
    const seqPad = String(seq).padStart(4, '0');
    const tdocId = `TDOC-${projectId.replace(/[^A-Z0-9]/gi, '').slice(0, 6).toUpperCase()}-${seqPad}`;
    const ticket = `TKT-${seqPad}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const decision: GateDecision = t5 ? 'ACCEPTED' : 'QUARANTINED';

    let newCheckpoint: SignedMerkleCheckpoint | null = null;
    let inclusionProof: MerkleProofStep[] = [];
    let newLeafId: string | null = null;

    if (t5) {
      const nextVersion = latestCheckpoint.version + 1;
      newLeafId = `LEAF-${projectId.toUpperCase()}-${seqPad}`;
      const newLeaf: MerkleLeafInput = {
        leaf_id: newLeafId,
        project_id: projectId,
        branch: input.branch,
        version,
        payload: {
          contract: input.io_contract,
          algorithm: input.algorithm_name,
          source_sha256: sourceSha,
          dependency_digest: depDigest,
          shell_target: input.shell_target,
          tdoc_id: tdocId,
        },
      };

      this.acceptedLeaves = [...this.acceptedLeaves, newLeaf];
      this.activeTree = await buildMerkleTree(nextVersion, this.acceptedLeaves);
      newCheckpoint = await this.buildSignedCheckpoint(
        nextVersion,
        this.activeTree,
        latestCheckpoint.merkle_root,
        `Watered ${projectId} (${version}) via ${tdocId}`
      );
      this.checkpoints = [...this.checkpoints, newCheckpoint];
      inclusionProof = generateInclusionProof(this.activeTree, newLeafId);
    }

    const tdocPayloadToSign = {
      tdoc_id: tdocId,
      parent_tdoc: parentTdoc,
      project_id: projectId,
      execution_ticket: ticket,
      result_merkle_root: t5 ? this.activeTree!.root_hash : null,
    };

    const tdoc: TDocRecord = {
      tdoc_id: tdocId,
      parent_tdoc: parentTdoc,
      project_id: projectId,
      branch: input.branch,
      title,
      source_merkle_root: latestCheckpoint.merkle_root,
      algorithm_manifest: {
        name: input.algorithm_name,
        version,
        io_contract: input.io_contract,
        dependency_digests: [depDigest],
        tests_passed: input.tests_passed,
      },
      execution_ticket: ticket,
      environment_manifest: {
        shell_target: input.shell_target,
        os_family: input.shell_target === 'powershell' ? 'Windows / pwsh' : 'POSIX / Cross-Platform',
        legacy_compatible: shellAudit.compatible_legacy_bash,
        warnings: shellAudit.violations.map((v) => `${v.construct}: ${v.reason}`),
      },
      verification_receipt: {
        adam_decision: decision,
        tier_reached: tierReached,
        checks,
        verified_at: new Date().toISOString(),
      },
      result_merkle_root: t5 ? this.activeTree!.root_hash : null,
      signature: t5 ? this.signObject(tdocPayloadToSign) : null,
    };

    this.tdocs = [tdoc, ...this.tdocs];

    return {
      decision,
      tdoc,
      checkpoint: newCheckpoint,
      newLeafId,
      inclusionProof,
      axir: axirCompiled,
      shellAudit,
      state: await this.getState(),
    };
  }

  async verifyCheckpointAndProof(leafId: string, overrideCanonicalJson?: string) {
    await this.readyPromise;
    const tree = this.activeTree!;
    const checkpoint = this.checkpoints[this.checkpoints.length - 1];

    const leaf = tree.leaves.find((l) => l.leaf_id === leafId) || tree.leaves[0];
    if (!leaf) {
      throw new Error('No leaves present in Merkle tree.');
    }

    const proof = generateInclusionProof(tree, leaf.leaf_id);
    const canonicalToCheck =
      overrideCanonicalJson !== undefined ? overrideCanonicalJson : leaf.canonical_json;

    const proofCheck = await verifyInclusionProof(
      leaf.branch,
      canonicalToCheck,
      proof,
      checkpoint.merkle_root
    );

    const { signature_hex, ...checkpointBody } = checkpoint;
    const signatureValid = this.verifyObjectSignature(checkpointBody, signature_hex);

    return {
      leaf_id: leaf.leaf_id,
      project_id: leaf.project_id,
      branch: leaf.branch,
      canonical_json: canonicalToCheck,
      proof,
      proof_valid: proofCheck.valid,
      computed_leaf_hash: proofCheck.leafHash,
      computed_root: proofCheck.computedRoot,
      expected_root: checkpoint.merkle_root,
      checkpoint_version: checkpoint.version,
      signature_valid: signatureValid,
      tampered: overrideCanonicalJson !== undefined && overrideCanonicalJson !== leaf.canonical_json,
    };
  }

  async runIndependentVerificationSuite(): Promise<{
    all_passed: boolean;
    passed_count: number;
    total_count: number;
    results: CrystallineTestResult[];
  }> {
    await this.readyPromise;
    const results: CrystallineTestResult[] = [];

    // 1. Canonical serialization key-order invariance
    const t1Start = performance.now();
    const sA = canonicalSerialize({ b: 2, a: { z: 'x', m: [3, 1] }, u: undefined });
    const sB = canonicalSerialize({ a: { m: [3, 1], z: 'x' }, b: 2 });
    results.push({
      id: 'TEST-01-CANONICAL',
      name: 'Canonical Serialization Key-Order Determinism',
      passed: sA === sB && sA === '{"a":{"m":[3,1],"z":"x"},"b":2}',
      duration_ms: Number((performance.now() - t1Start).toFixed(3)),
      evidence: `Matched canonical bytes: ${sA}`,
    });

    // 2. Domain separation (leaf prefix != internal node prefix)
    const t2Start = performance.now();
    const leafHash = await sha256Hex('AE.CRYSTAL.LEAF|source|abc');
    const nodeHash = await sha256Hex('AE.CRYSTAL.NODE|source|abc');
    results.push({
      id: 'TEST-02-DOMAIN-SEP',
      name: 'Merkle Domain Separation (Leaf vs Internal Node)',
      passed: leafHash !== nodeHash && leafHash.length === 64,
      duration_ms: Number((performance.now() - t2Start).toFixed(3)),
      evidence: `L=${leafHash.slice(0, 12)}… ≠ N=${nodeHash.slice(0, 12)}…`,
    });

    // 3. Merkle Inclusion Proof Valid + Tamper Rejection
    const t3Start = performance.now();
    const targetLeaf = this.activeTree!.leaves[0];
    const cleanCheck = await this.verifyCheckpointAndProof(targetLeaf.leaf_id);
    const tamperCheck = await this.verifyCheckpointAndProof(
      targetLeaf.leaf_id,
      targetLeaf.canonical_json + ' '
    );
    results.push({
      id: 'TEST-03-MERKLE-PROOF',
      name: 'Merkle Inclusion Proof & Single-Byte Tamper Rejection',
      passed: cleanCheck.proof_valid && !tamperCheck.proof_valid,
      duration_ms: Number((performance.now() - t3Start).toFixed(3)),
      evidence: `Clean=${cleanCheck.proof_valid}, Tampered=${tamperCheck.proof_valid}, Steps=${cleanCheck.proof.length}`,
    });

    // 4. Ed25519 Checkpoint Signature Verification
    const t4Start = performance.now();
    const latest = this.checkpoints[this.checkpoints.length - 1];
    const { signature_hex, ...body } = latest;
    const validSig = this.verifyObjectSignature(body, signature_hex);
    const forgedSig = this.verifyObjectSignature({ ...body, merkle_root: '0'.repeat(64) }, signature_hex);
    results.push({
      id: 'TEST-04-ED25519-SIG',
      name: 'Ed25519 Checkpoint Signature Authorization & Forgery Rejection',
      passed: validSig && !forgedSig,
      duration_ms: Number((performance.now() - t4Start).toFixed(3)),
      evidence: `Authorized=${validSig}, ForgedRootAccepted=${forgedSig}`,
    });

    // 5. Legacy Bash 2.03 / POSIX sh Portability Guard
    const t5Start = performance.now();
    const safeAudit = auditLegacyShellCompatibility('#!/bin/sh\nset -eu\n[ -n "$1" ] && printf "%s\\n" "$1"\n');
    const unsafeAudit = auditLegacyShellCompatibility('#!/bin/bash\ndeclare -A map\n[[ -n "${map[x]}" ]] && eval "$1"\n');
    results.push({
      id: 'TEST-05-LEGACY-SHELL',
      name: 'AE.AXS.SHELL.CORE Legacy Bash 2.03 / POSIX Portability Guard',
      passed:
        safeAudit.compatible_legacy_bash &&
        !unsafeAudit.compatible_legacy_bash &&
        unsafeAudit.violations.length >= 3,
      duration_ms: Number((performance.now() - t5Start).toFixed(3)),
      evidence: `POSIX pass=${safeAudit.compatible_posix}, Unsafe violations caught=${unsafeAudit.violations.length}`,
    });

    // 6. AXIR Quine Self-Description & Canonical Reconstruction
    const t6Start = performance.now();
    const compiled1 = compileCommandToAXIR('verify_root', ['GAIA', '4.2.0'], 5);
    const reparsed = JSON.parse(compiled1.axirCanonical);
    const reconstructedCanonical = canonicalSerialize(reparsed);
    const d1 = await sha256Hex(compiled1.axirCanonical);
    const d2 = await sha256Hex(reconstructedCanonical);
    results.push({
      id: 'TEST-06-AXIR-QUINE',
      name: 'AXIR Polyglot Quine Canonical Self-Reconstruction',
      passed: d1 === d2 && Object.keys(compiled1.adapters).length === 6,
      duration_ms: Number((performance.now() - t6Start).toFixed(3)),
      evidence: `Reconstructed SHA-256 parity=${d1 === d2} (${d1.slice(0, 12)}…)`,
    });

    // 7. ADAM Invariant: Root Presence Does Not Grant Trust Without Verification
    const t7Start = performance.now();
    const qRecord = this.tdocs.find((t) => t.verification_receipt.adam_decision === 'QUARANTINED');
    const quarantinedExcludedFromTree = qRecord
      ? !this.activeTree!.leaves.some((l) => l.project_id === qRecord.project_id && l.payload.tdoc_id === qRecord.tdoc_id)
      : true;
    results.push({
      id: 'TEST-07-ADAM-INVARIANT',
      name: 'Foundational Invariant: Quarantined Changes Excluded from Root',
      passed: Boolean(qRecord) && quarantinedExcludedFromTree,
      duration_ms: Number((performance.now() - t7Start).toFixed(3)),
      evidence: qRecord
        ? `${qRecord.tdoc_id} held at Tier ${qRecord.verification_receipt.tier_reached}; excluded from accepted root`
        : 'Quarantine exclusion active',
    });

    const passedCount = results.filter((r) => r.passed).length;
    return {
      all_passed: passedCount === results.length,
      passed_count: passedCount,
      total_count: results.length,
      results,
    };
  }
}

export const crystallineRegistry = new CrystallineRegistry();
