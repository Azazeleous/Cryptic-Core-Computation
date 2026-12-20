/**
 * Strange Loop & Quantum Parity Engine (6-Spin Primrose + BERH Bridge)
 * Implements recursive tail-to-tail strange loop branches, Big-Endian/Little-Endian
 * quantum bit reflection, OpenQASM 3.0 Grover + Parity Lock verification, and
 * Rosen-Einstein-Hamiltonian Boson Bridge (BERH) inverse pairing.
 */

import {
  verifyQuantumGroverParity,
  GroverParityVerificationReport,
} from './quantumGroverParity.ts';

export interface StrangeLoopNode {
  id: string;
  depth: number;
  phase:
    | 'PUBLIC DEVELOPMENT'
    | 'ADAM REVIEW'
    | 'MOLTEN DIAMOND'
    | 'CRYSTALLINE'
    | 'CRYPT ACCEPTANCE'
    | 'PRIMROSE EIGEN-LOOP'
    | 'INFINITY RECURSION';
  quantumState: {
    bigEndianBits: [number, number, number, number];
    littleEndianBits: [number, number, number, number];
    bigEndianHex: string;
    littleEndianHex: string;
    xorSum: number;
    parity: number;
    groverFraction: string;
    groverProbPct: number;
  };
  containerSecurity: {
    sandboxId: string;
    isolated: boolean;
    capabilitiesVerified: string[];
    netSumGain: number;
  };
  children: StrangeLoopNode[];
  status: 'PENDING' | 'RUNNING' | 'VERIFIED' | 'RECURSED';
}

export class StrangeLoopEngine {
  private root: StrangeLoopNode;
  private maxDepth: number;
  private latestQuantumReport: GroverParityVerificationReport;

  constructor(maxDepth: number = 6) {
    this.maxDepth = maxDepth;
    this.latestQuantumReport = verifyQuantumGroverParity({
      iterations: 3,
      shots: 10000,
      seed: 42,
      targetBits: [0, 1, 0, 1],
    });
    this.root = this.buildNode(0, [0, 1, 0, 1]);
  }

  private buildNode(
    depth: number,
    bits: [number, number, number, number]
  ): StrangeLoopNode {
    const [q0, q1, q2, q3] = bits;
    const beVal = (q0 << 3) | (q1 << 2) | (q2 << 1) | q3;
    const leVal = (q3 << 3) | (q2 << 2) | (q1 << 1) | q0;
    const xorSum = beVal ^ leVal;
    const parity = q0 ^ q1 ^ q2 ^ q3;

    const phases: StrangeLoopNode['phase'][] = [
      'PUBLIC DEVELOPMENT',
      'ADAM REVIEW',
      'MOLTEN DIAMOND',
      'CRYSTALLINE',
      'CRYPT ACCEPTANCE',
      'PRIMROSE EIGEN-LOOP',
      'INFINITY RECURSION',
    ];
    const nextPhase = phases[Math.min(depth, phases.length - 1)];

    const sweepPt =
      this.latestQuantumReport.sweep0to6[
        Math.min(depth, this.latestQuantumReport.sweep0to6.length - 1)
      ];

    const node: StrangeLoopNode = {
      id: `loop-spin${depth}-${beVal.toString(16).toUpperCase()}`,
      depth,
      phase: nextPhase,
      quantumState: {
        bigEndianBits: [q0, q1, q2, q3],
        littleEndianBits: [q3, q2, q1, q0],
        bigEndianHex: `0x${beVal.toString(16).toUpperCase()} (${beVal})`,
        littleEndianHex: `0x${leVal.toString(16).toUpperCase()} (${leVal})`,
        xorSum,
        parity,
        groverFraction: sweepPt ? sweepPt.exactFraction : '63001/65536',
        groverProbPct: sweepPt ? Number(sweepPt.targetProbPct.toFixed(4)) : 96.1319,
      },
      containerSecurity: {
        sandboxId: `box-sec-spin${depth}-${beVal.toString(16)}`,
        isolated: true,
        capabilitiesVerified: [
          'net-sum-isolation',
          'symplectic-parity-lock',
          'berh-hermitian-bridge',
          'arx-reversible',
        ],
        netSumGain: Number((1.618 ** depth * 100).toFixed(2)),
      },
      children: [],
      status: depth === 0 ? 'RUNNING' : 'PENDING',
    };

    if (depth < this.maxDepth) {
      // Alternate Big-Endian / Little-Endian complement reflection across spins
      const nextBits: [number, number, number, number] =
        depth % 2 === 0 ? [q3, q2, q1, q0] : [q0 ^ 1, q1 ^ 1, q2 ^ 1, q3 ^ 1];
      node.children.push(this.buildNode(depth + 1, nextBits));
    }

    return node;
  }

  public getRoot(): StrangeLoopNode {
    return this.root;
  }

  public runQuantumVerification(opts?: {
    iterations?: number;
    shots?: number;
    seed?: number;
    targetBits?: [number, number, number, number];
  }): GroverParityVerificationReport {
    this.latestQuantumReport = verifyQuantumGroverParity(opts);
    this.root = this.buildNode(0, opts?.targetBits ?? [0, 1, 0, 1]);
    return this.latestQuantumReport;
  }

  public getLatestQuantumReport(): GroverParityVerificationReport {
    return this.latestQuantumReport;
  }

  public stepRecursion(): StrangeLoopNode {
    this.markRunning(this.root);
    return this.root;
  }

  private markRunning(node: StrangeLoopNode): boolean {
    if (node.status === 'PENDING') {
      node.status = 'RUNNING';
      return true;
    }
    if (node.status === 'RUNNING') {
      node.status = 'VERIFIED';
      if (node.children.length > 0) {
        return this.markRunning(node.children[0]);
      }
      node.status = 'RECURSED';
      return true;
    }
    for (const child of node.children) {
      if (this.markRunning(child)) return true;
    }
    return false;
  }

  public reset(): StrangeLoopNode {
    this.resetNode(this.root, 0);
    return this.root;
  }

  private resetNode(node: StrangeLoopNode, depth: number): void {
    node.status = depth === 0 ? 'RUNNING' : 'PENDING';
    for (const child of node.children) {
      this.resetNode(child, depth + 1);
    }
  }
}

export const globalStrangeLoopEngine = new StrangeLoopEngine(6);
