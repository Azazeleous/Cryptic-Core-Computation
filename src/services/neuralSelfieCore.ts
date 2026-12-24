/**
 * NeuralSelfie Core — Zero-Dependency TypeScript Tensor & Sparse MoE Engine
 *
 * Faithful implementation of:
 * 0. Core Tensor & Neural Primitives (NeuralModule, Linear, RMSNorm, SiLU, Softmax, Cosine Similarity)
 * 1. Pre-RMSNorm Causal Multi-Head Self-Attention with Rotary Position Embeddings (RoPE)
 * 2. The Shapeshifter: Load-Balanced Top-K Sparse Mixture of Experts (DynamicBrainRouter + SwiGLUExpert)
 *    with Noisy Gating and Switch Auxiliary Loss
 * 3. Personal LoRA Adapter ("Glasses"): W + (A @ B) * (alpha / rank) with live online weight updates
 * 4. NeuralSelfie Block: Pre-RMSNorm Attention + Sparse MoE + LoRA hook + Subconscious Activation Steering
 *    + deepIntegrate() Era Wisdom Anchors
 */

export type Tensor3D = number[][][]; // [batch, seqLen, dModel]
export type Matrix2D = number[][];
export type Vector1D = number[];

// Deterministic seeded Gaussian PRNG (Box-Muller) so weights initialize cleanly & reproducibly
let _rngState = 0x5f3759df;
function seededRandom(): number {
  _rngState = (1664525 * _rngState + 1013904223) >>> 0;
  return (_rngState + 0.5) / 4294967296;
}

export function gaussRandom(mean = 0.0, std = 0.04): number {
  const u1 = Math.max(1e-10, seededRandom());
  const u2 = seededRandom();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z0 * std;
}

export function initMatrix(rows: number, cols: number, std = 0.04): Matrix2D {
  const mat: Matrix2D = new Array(rows);
  for (let r = 0; r < rows; r++) {
    const row = new Array(cols);
    for (let c = 0; c < cols; c++) {
      row[c] = gaussRandom(0.0, std);
    }
    mat[r] = row;
  }
  return mat;
}

export function initVector(size: number, fill = 0.0): Vector1D {
  return new Array(size).fill(fill);
}

export function addTensors(a: Tensor3D, b: Tensor3D): Tensor3D {
  const B = a.length;
  const T = a[0].length;
  const D = a[0][0].length;
  const out: Tensor3D = new Array(B);
  for (let i = 0; i < B; i++) {
    out[i] = new Array(T);
    for (let t = 0; t < T; t++) {
      const row = new Array(D);
      for (let d = 0; d < D; d++) {
        row[d] = a[i][t][d] + b[i][t][d];
      }
      out[i][t] = row;
    }
  }
  return out;
}

export function silu(x: number): number {
  if (x < -60.0) return 0.0;
  return x / (1.0 + Math.exp(-x));
}

export function softmax(logits: Vector1D): Vector1D {
  let maxVal = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }
  const exps = new Array(logits.length);
  let sumExps = 0.0;
  for (let i = 0; i < logits.length; i++) {
    const v = logits[i] === -Infinity ? 0.0 : Math.exp(logits[i] - maxVal);
    exps[i] = v;
    sumExps += v;
  }
  const denom = sumExps > 0 ? sumExps : 1.0;
  for (let i = 0; i < exps.length; i++) {
    exps[i] /= denom;
  }
  return exps;
}

export function cosineSimilarity(v1: Vector1D, v2: Vector1D): number {
  let dot = 0.0;
  let n1 = 0.0;
  let n2 = 0.0;
  const len = Math.min(v1.length, v2.length);
  for (let i = 0; i < len; i++) {
    dot += v1[i] * v2[i];
    n1 += v1[i] * v1[i];
    n2 += v2[i] * v2[i];
  }
  return dot / ((Math.sqrt(n1) + 1e-8) * (Math.sqrt(n2) + 1e-8));
}

export function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

export type ParameterTensor = Matrix2D | Vector1D;

export function countParameters(params: ParameterTensor[]): number {
  let total = 0;
  for (const p of params) {
    if (Array.isArray(p) && p.length > 0) {
      if (Array.isArray(p[0])) {
        for (const row of p as Matrix2D) total += row.length;
      } else {
        total += p.length;
      }
    }
  }
  return total;
}

/**
 * Base class mirroring PyTorch's nn.Module with recursive freeze/train state.
 */
export abstract class NeuralModule {
  public requiresGrad = true;

  protected childModules(): NeuralModule[] {
    return [];
  }

  public requiresGrad_(mode = true): this {
    this.requiresGrad = mode;
    for (const child of this.childModules()) {
      child.requiresGrad_(mode);
    }
    return this;
  }

  public parameters(): ParameterTensor[] {
    const params: ParameterTensor[] = [];
    for (const child of this.childModules()) {
      params.push(...child.parameters());
    }
    return params;
  }
}

/**
 * Fully connected linear projection: y = xW + b
 */
export class Linear extends NeuralModule {
  public readonly inFeatures: number;
  public readonly outFeatures: number;
  public weight: Matrix2D;
  public bias: Vector1D | null;

  constructor(inFeatures: number, outFeatures: number, bias = true) {
    super();
    this.inFeatures = inFeatures;
    this.outFeatures = outFeatures;
    this.weight = initMatrix(inFeatures, outFeatures, 0.06);
    this.bias = bias ? initVector(outFeatures, 0.0) : null;
  }

  public forward(x: Tensor3D): Tensor3D {
    const out: Tensor3D = new Array(x.length);
    for (let b = 0; b < x.length; b++) {
      const seq = x[b];
      const seqOut: Matrix2D = new Array(seq.length);
      for (let t = 0; t < seq.length; t++) {
        const token = seq[t];
        const row = new Array(this.outFeatures);
        for (let o = 0; o < this.outFeatures; o++) {
          let acc = this.bias ? this.bias[o] : 0.0;
          for (let i = 0; i < this.inFeatures; i++) {
            acc += token[i] * this.weight[i][o];
          }
          row[o] = acc;
        }
        seqOut[t] = row;
      }
      out[b] = seqOut;
    }
    return out;
  }

  public override parameters(): ParameterTensor[] {
    return this.bias ? [this.weight, this.bias] : [this.weight];
  }
}

/**
 * Root Mean Square Layer Normalization (Pre-RMSNorm architecture)
 */
export class RMSNorm extends NeuralModule {
  public readonly dModel: number;
  public readonly eps: number;
  public gamma: Vector1D;

  constructor(dModel: number, eps = 1e-5) {
    super();
    this.dModel = dModel;
    this.eps = eps;
    this.gamma = initVector(dModel, 1.0);
  }

  public forward(x: Tensor3D): Tensor3D {
    const out: Tensor3D = new Array(x.length);
    for (let b = 0; b < x.length; b++) {
      const seq = x[b];
      const seqOut: Matrix2D = new Array(seq.length);
      for (let t = 0; t < seq.length; t++) {
        const token = seq[t];
        let sqSum = 0.0;
        for (let d = 0; d < this.dModel; d++) {
          sqSum += token[d] * token[d];
        }
        const rms = Math.sqrt(sqSum / this.dModel + this.eps);
        const normed = new Array(this.dModel);
        for (let d = 0; d < this.dModel; d++) {
          normed[d] = this.gamma[d] * (token[d] / rms);
        }
        seqOut[t] = normed;
      }
      out[b] = seqOut;
    }
    return out;
  }

  public override parameters(): ParameterTensor[] {
    return [this.gamma];
  }
}

/**
 * Rotary Position Embedding (RoPE) encoding relative token distance via 2D rotations
 */
export function applyRoPE(vec: Vector1D, pos: number, base = 10000.0): Vector1D {
  const d = vec.length;
  const rotated = vec.slice();
  for (let i = 0; i < d - 1; i += 2) {
    const theta = pos / Math.pow(base, i / d);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const x0 = vec[i];
    const x1 = vec[i + 1];
    rotated[i] = x0 * cosT - x1 * sinT;
    rotated[i + 1] = x0 * sinT + x1 * cosT;
  }
  return rotated;
}

/**
 * Causal Multi-Head Self-Attention with Rotary Position Embeddings (RoPE)
 */
export class MultiHeadAttention extends NeuralModule {
  public readonly dModel: number;
  public readonly nHeads: number;
  public readonly dK: number;
  public readonly wQ: Linear;
  public readonly wK: Linear;
  public readonly wV: Linear;
  public readonly wO: Linear;

  constructor(dModel: number, nHeads: number) {
    super();
    if (dModel % nHeads !== 0) {
      throw new Error('dModel must be divisible by nHeads');
    }
    this.dModel = dModel;
    this.nHeads = nHeads;
    this.dK = dModel / nHeads;

    this.wQ = new Linear(dModel, dModel, false);
    this.wK = new Linear(dModel, dModel, false);
    this.wV = new Linear(dModel, dModel, false);
    this.wO = new Linear(dModel, dModel, false);
  }

  protected override childModules(): NeuralModule[] {
    return [this.wQ, this.wK, this.wV, this.wO];
  }

  public forward(x: Tensor3D, causal = true): Tensor3D {
    const batchSize = x.length;
    const seqLen = x[0].length;
    const q = this.wQ.forward(x);
    const k = this.wK.forward(x);
    const v = this.wV.forward(x);

    const scale = 1.0 / Math.sqrt(this.dK);
    const concatHeads: Tensor3D = Array.from({ length: batchSize }, () =>
      Array.from({ length: seqLen }, () => new Array(this.dModel).fill(0.0))
    );

    for (let b = 0; b < batchSize; b++) {
      for (let h = 0; h < this.nHeads; h++) {
        const start = h * this.dK;
        const end = start + this.dK;
        const qH = Array.from({ length: seqLen }, (_, t) => applyRoPE(q[b][t].slice(start, end), t));
        const kH = Array.from({ length: seqLen }, (_, t) => applyRoPE(k[b][t].slice(start, end), t));
        const vH = Array.from({ length: seqLen }, (_, t) => v[b][t].slice(start, end));

        for (let i = 0; i < seqLen; i++) {
          const scores = new Array<number>(seqLen);
          for (let j = 0; j < seqLen; j++) {
            if (causal && j > i) {
              scores[j] = -Infinity;
            } else {
              let dot = 0.0;
              for (let d = 0; d < this.dK; d++) {
                dot += qH[i][d] * kH[j][d];
              }
              scores[j] = dot * scale;
            }
          }
          const weights = softmax(scores);
          for (let d = 0; d < this.dK; d++) {
            let acc = 0.0;
            for (let j = 0; j < seqLen; j++) {
              acc += weights[j] * vH[j][d];
            }
            concatHeads[b][i][start + d] = acc;
          }
        }
      }
    }

    return this.wO.forward(concatHeads);
  }
}

/**
 * Specialized Expert sub-network using SwiGLU gated activation
 */
export class SwiGLUExpert extends NeuralModule {
  public readonly wGate: Linear;
  public readonly wUp: Linear;
  public readonly wDown: Linear;

  constructor(dModel: number, dFf: number) {
    super();
    this.wGate = new Linear(dModel, dFf, false);
    this.wUp = new Linear(dModel, dFf, false);
    this.wDown = new Linear(dFf, dModel, false);
  }

  protected override childModules(): NeuralModule[] {
    return [this.wGate, this.wUp, this.wDown];
  }

  public forward(x: Tensor3D): Tensor3D {
    const gate = this.wGate.forward(x);
    const up = this.wUp.forward(x);
    const B = gate.length;
    const T = gate[0].length;
    const D = gate[0][0].length;
    const hidden: Tensor3D = new Array(B);
    for (let b = 0; b < B; b++) {
      hidden[b] = new Array(T);
      for (let t = 0; t < T; t++) {
        const row = new Array(D);
        for (let d = 0; d < D; d++) {
          row[d] = silu(gate[b][t][d]) * up[b][t][d];
        }
        hidden[b][t] = row;
      }
    }
    return this.wDown.forward(hidden);
  }
}

export interface MoERoutingResult {
  output: Tensor3D;
  auxLoss: number;
  activeExperts: number[];
  expertProbs: number[];
}

/**
 * Token-level Top-K Mixture of Experts with Noisy Gating and Switch Auxiliary Loss
 */
export class DynamicBrainRouter extends NeuralModule {
  public readonly dModel: number;
  public readonly numExperts: number;
  public readonly k: number;
  public readonly gatekeeper: Linear;
  public readonly experts: SwiGLUExpert[];
  public expertUsageCounts: number[];

  constructor(dModel: number, numExperts = 8, expertsPerToken = 2, dFf?: number) {
    super();
    this.dModel = dModel;
    this.numExperts = numExperts;
    this.k = Math.min(expertsPerToken, numExperts);
    const ffDim = dFf ?? 2 * dModel;
    this.gatekeeper = new Linear(dModel, numExperts, false);
    this.experts = Array.from({ length: numExperts }, () => new SwiGLUExpert(dModel, ffDim));
    this.expertUsageCounts = new Array(numExperts).fill(0);
  }

  protected override childModules(): NeuralModule[] {
    return [this.gatekeeper, ...this.experts];
  }

  public forward(x: Tensor3D, training = false): MoERoutingResult {
    const batchSize = x.length;
    const seqLen = x[0].length;
    const totalTokens = Math.max(1, batchSize * seqLen);

    const logits = this.gatekeeper.forward(x);
    const out: Tensor3D = Array.from({ length: batchSize }, () =>
      Array.from({ length: seqLen }, () => new Array(this.dModel).fill(0.0))
    );
    const expertProbSums = new Array(this.numExperts).fill(0.0);
    const expertTokenCounts = new Array(this.numExperts).fill(0);
    const activeSet = new Set<number>();

    for (let b = 0; b < batchSize; b++) {
      for (let t = 0; t < seqLen; t++) {
        const tokenLogits = logits[b][t].slice();
        if (training) {
          for (let e = 0; e < tokenLogits.length; e++) {
            tokenLogits[e] += gaussRandom(0.0, 0.05);
          }
        }

        const fullProbs = softmax(tokenLogits);
        for (let eIdx = 0; eIdx < this.numExperts; eIdx++) {
          expertProbSums[eIdx] += fullProbs[eIdx];
        }

        const indexed = tokenLogits
          .map((score, idx) => ({ idx, score }))
          .sort((a, bPair) => bPair.score - a.score);
        const topK = indexed.slice(0, this.k);
        const topWeights = softmax(topK.map((item) => item.score));

        const tokenSlice: Tensor3D = [[x[b][t]]];
        for (let rankI = 0; rankI < topK.length; rankI++) {
          const expertIdx = topK[rankI].idx;
          const weight = topWeights[rankI];
          expertTokenCounts[expertIdx] += 1;
          this.expertUsageCounts[expertIdx] += 1;
          activeSet.add(expertIdx);

          const expertOut = this.experts[expertIdx].forward(tokenSlice)[0][0];
          for (let d = 0; d < this.dModel; d++) {
            out[b][t][d] += expertOut[d] * weight;
          }
        }
      }
    }

    let auxLoss = 0.0;
    const avgExpertProbs = new Array<number>(this.numExperts);
    for (let i = 0; i < this.numExperts; i++) {
      const fI = expertTokenCounts[i] / Math.max(1, totalTokens * this.k);
      const pI = expertProbSums[i] / totalTokens;
      avgExpertProbs[i] = parseFloat(pI.toFixed(4));
      auxLoss += fI * pI;
    }
    auxLoss *= this.numExperts;

    const topActive = Array.from(activeSet).sort((a, b) => avgExpertProbs[b] - avgExpertProbs[a]);

    return {
      output: out,
      auxLoss: parseFloat(auxLoss.toFixed(5)),
      activeExperts: topActive,
      expertProbs: avgExpertProbs,
    };
  }
}

/**
 * Low-Rank Adaptation (LoRA) "Glasses": W + (A @ B) * (alpha / rank)
 */
export class LoRAAdapter extends NeuralModule {
  public readonly dModel: number;
  public readonly rank: number;
  public readonly scaling: number;
  public loraA: Matrix2D;
  public loraB: Matrix2D;
  public adaptationSteps = 0;

  constructor(dModel: number, rank = 4, alpha = 8.0) {
    super();
    this.dModel = dModel;
    this.rank = rank;
    this.scaling = alpha / rank;
    this.loraA = initMatrix(dModel, rank, 0.05);
    this.loraB = Array.from({ length: rank }, () => new Array(dModel).fill(0.0));
  }

  public forward(x: Tensor3D): Tensor3D {
    const out: Tensor3D = new Array(x.length);
    for (let b = 0; b < x.length; b++) {
      const seq = x[b];
      const seqOut: Matrix2D = new Array(seq.length);
      for (let t = 0; t < seq.length; t++) {
        const token = seq[t];
        const bottleneck = new Array<number>(this.rank);
        for (let r = 0; r < this.rank; r++) {
          let acc = 0.0;
          for (let d = 0; d < this.dModel; d++) {
            acc += token[d] * this.loraA[d][r];
          }
          bottleneck[r] = acc;
        }
        const delta = new Array<number>(this.dModel);
        for (let d = 0; d < this.dModel; d++) {
          let acc = 0.0;
          for (let r = 0; r < this.rank; r++) {
            acc += bottleneck[r] * this.loraB[r][d];
          }
          delta[d] = acc * this.scaling;
        }
        seqOut[t] = delta;
      }
      out[b] = seqOut;
    }
    return out;
  }

  public updateWeights(targetDelta: Vector1D, inputVec: Vector1D, lr = 0.05): void {
    if (!this.requiresGrad) {
      throw new Error('Cannot update frozen LoRA adapter!');
    }
    const bottleneck = new Array<number>(this.rank);
    for (let r = 0; r < this.rank; r++) {
      let acc = 0.0;
      for (let d = 0; d < this.dModel; d++) {
        acc += inputVec[d] * this.loraA[d][r];
      }
      bottleneck[r] = acc;
    }
    for (let r = 0; r < this.rank; r++) {
      for (let d = 0; d < this.dModel; d++) {
        this.loraB[r][d] = clamp(this.loraB[r][d] + lr * bottleneck[r] * targetDelta[d], -2.0, 2.0);
        this.loraA[d][r] = clamp(this.loraA[d][r] + lr * inputVec[d] * targetDelta[d] * 0.1, -2.0, 2.0);
      }
    }
    this.adaptationSteps += 1;
  }

  public override parameters(): ParameterTensor[] {
    return [this.loraA, this.loraB];
  }
}

export interface NeuralSelfieForwardResult {
  output: Tensor3D;
  auxLoss: number;
  activeExperts: number[];
  expertProbs: number[];
  expertUsageCounts: number[];
  attentionEnergy: number;
  loraDeltaNorm: number;
  subconsciousMagnitude: number;
  pooledEmbedding: Vector1D;
  forwardLatencyMs: number;
}

/**
 * Core Pre-RMSNorm MoE Transformer Block with:
 * - Causal RoPE Multi-Head Attention
 * - Sparse DynamicBrainRouter (Top-K MoE)
 * - Personal LoRA Glasses hook
 * - Subconscious Activation Steering vector injection & deepIntegrate() wisdom anchors
 */
export class NeuralSelfie extends NeuralModule {
  public readonly dModel: number;
  public readonly norm1: RMSNorm;
  public readonly attention: MultiHeadAttention;
  public readonly norm2: RMSNorm;
  public readonly moeRouter: DynamicBrainRouter;
  public subconsciousBias: Vector1D;
  public wisdomAnchors: Vector1D[] = [];
  public forwardPasses = 0;

  constructor(dModel = 16, nHeads = 4, numExperts = 8, expertsPerToken = 2) {
    super();
    this.dModel = dModel;
    this.norm1 = new RMSNorm(dModel);
    this.attention = new MultiHeadAttention(dModel, nHeads);
    this.norm2 = new RMSNorm(dModel);
    this.moeRouter = new DynamicBrainRouter(dModel, numExperts, expertsPerToken);
    this.subconsciousBias = initVector(dModel, 0.0);
  }

  protected override childModules(): NeuralModule[] {
    return [this.norm1, this.attention, this.norm2, this.moeRouter];
  }

  public injectSubconsciousBias(biasVec: Vector1D, strength = 0.15): void {
    for (let d = 0; d < this.dModel; d++) {
      this.subconsciousBias[d] = (biasVec[d] ?? 0.0) * strength;
    }
  }

  /**
   * Folds distilled Era wisdom into persistent foundation anchors.
   */
  public deepIntegrate(pureWisdom: Vector1D): void {
    this.wisdomAnchors.push(pureWisdom.slice(0, this.dModel));
    for (let d = 0; d < this.dModel; d++) {
      this.subconsciousBias[d] = 0.8 * this.subconsciousBias[d] + 0.2 * (pureWisdom[d] ?? 0.0);
    }
  }

  public forward(
    x: Tensor3D,
    loraAdapter?: LoRAAdapter,
    training = false
  ): NeuralSelfieForwardResult {
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    // 1. Pre-RMSNorm + Causal RoPE Multi-Head Self-Attention + Residual
    const normed1 = this.norm1.forward(x);
    const attnOut = this.attention.forward(normed1, true);
    const postAttn = addTensors(x, attnOut);

    // Measure attention activation energy
    let attnEnergySum = 0.0;
    let attnCount = 0;
    for (let b = 0; b < attnOut.length; b++) {
      for (let t = 0; t < attnOut[b].length; t++) {
        for (let d = 0; d < this.dModel; d++) {
          attnEnergySum += Math.abs(attnOut[b][t][d]);
          attnCount++;
        }
      }
    }
    const attentionEnergy = attnCount > 0 ? attnEnergySum / attnCount : 0.0;

    // 2. Pre-RMSNorm + Sparse DynamicBrainRouter (Top-K MoE)
    const normed2 = this.norm2.forward(postAttn);
    const moeResult = this.moeRouter.forward(normed2, training);
    let combined = addTensors(postAttn, moeResult.output);

    // 3. Optional Personal LoRA Glasses residual adaptation
    let loraDeltaNorm = 0.0;
    if (loraAdapter) {
      const loraDelta = loraAdapter.forward(normed2);
      let sq = 0.0;
      for (let b = 0; b < loraDelta.length; b++) {
        for (let t = 0; t < loraDelta[b].length; t++) {
          for (let d = 0; d < this.dModel; d++) {
            sq += loraDelta[b][t][d] * loraDelta[b][t][d];
          }
        }
      }
      loraDeltaNorm = Math.sqrt(sq);
      combined = addTensors(combined, loraDelta);
    }

    // 4. Subconscious Activation Steering injection across all sequence tokens
    let subSq = 0.0;
    for (let d = 0; d < this.dModel; d++) {
      subSq += this.subconsciousBias[d] * this.subconsciousBias[d];
    }
    const subconsciousMagnitude = Math.sqrt(subSq);

    for (let b = 0; b < combined.length; b++) {
      for (let t = 0; t < combined[b].length; t++) {
        for (let d = 0; d < this.dModel; d++) {
          combined[b][t][d] += this.subconsciousBias[d];
        }
      }
    }

    // Mean-pool sequence representation for semantic/affective readout
    const pooled = new Array<number>(this.dModel).fill(0.0);
    const seqLen = combined[0].length;
    for (let t = 0; t < seqLen; t++) {
      for (let d = 0; d < this.dModel; d++) {
        pooled[d] += combined[0][t][d] / seqLen;
      }
    }

    this.forwardPasses += 1;
    const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startMs;

    return {
      output: combined,
      auxLoss: moeResult.auxLoss,
      activeExperts: moeResult.activeExperts,
      expertProbs: moeResult.expertProbs,
      expertUsageCounts: this.moeRouter.expertUsageCounts.slice(),
      attentionEnergy: parseFloat(attentionEnergy.toFixed(4)),
      loraDeltaNorm: parseFloat(loraDeltaNorm.toFixed(4)),
      subconsciousMagnitude: parseFloat(subconsciousMagnitude.toFixed(4)),
      pooledEmbedding: pooled,
      forwardLatencyMs: parseFloat(elapsedMs.toFixed(3)),
    };
  }
}

/**
 * Deterministic subword-hash tokenizer & positional semantic projection into [1, seqLen, dModel].
 * Captures both lexical identity and character-level sentiment energy without external tokenizers.
 */
export function encodeTextToTensor(text: string, dModel = 16, maxTokens = 10): Tensor3D {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s!?._/-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, maxTokens);

  const tokens = words.length > 0 ? words : ['idle'];
  const seq: Matrix2D = tokens.map((tok, pos) => {
    const vec = new Array<number>(dModel).fill(0.0);
    // FNV-1a 32-bit hash spread into orthogonal sinusoidal basis
    let hash = 2166136261;
    for (let i = 0; i < tok.length; i++) {
      hash ^= tok.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    const exclamBoost = tok.includes('!') ? 0.35 : 0.0;
    const questBoost = tok.includes('?') ? 0.25 : 0.0;
    for (let d = 0; d < dModel; d++) {
      const phase = ((hash >>> (d % 16)) & 0xff) / 255.0;
      vec[d] = Math.sin(phase * Math.PI * 2 + (d + 1) * 0.618 + pos * 0.13) * 0.75 + exclamBoost - questBoost * (d % 2 === 0 ? 1 : -1);
    }
    return vec;
  });

  return [seq];
}
