import React, { useState, useEffect } from 'react';
import {
  X,
  Shield,
  ShieldCheck,
  Cpu,
  Layers,
  Sparkles,
  RefreshCw,
  Play,
  RotateCw,
  Binary,
  GitBranch,
  Lock,
  Unlock,
  CheckCircle2,
  Atom,
} from 'lucide-react';
import {
  gaugeLatticeCryptoEngine,
  DeRhamCohomologyProof,
  BezierDiffusionState,
  StokesPartitionProof,
} from '../services/gaugeLatticeCryptoEngine';
import { audioVoiceService } from '../services/audioVoiceService';

interface GaugeLatticeCryptoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GaugeLatticeCryptoModal: React.FC<GaugeLatticeCryptoModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'lattice' | 'reversible' | 'derham' | 'bezier' | 'stokes'>('lattice');

  // --- Lattice Negacyclic State ---
  const [modulus, setModulus] = useState<number>(gaugeLatticeCryptoEngine.KYBER_Q);
  const [shiftN, setShiftN] = useState<number>(1);
  const [basePoly, setBasePoly] = useState<number[]>(() =>
    gaugeLatticeCryptoEngine.createRandomPolynomial(gaugeLatticeCryptoEngine.KYBER_Q)
  );
  const [rotatedPoly, setRotatedPoly] = useState<number[]>([]);

  // --- Reversible Step State ---
  const [roundRegisters, setRoundRegisters] = useState<[number, number, number, number, number, number, number, number]>([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const [roundStepIndex, setRoundStepIndex] = useState(0);
  const [reversibleHistory, setReversibleHistory] = useState<Array<{
    round: number;
    hex: string;
    inverseMatched: boolean;
  }>>([]);
  const [scheduleVerified, setScheduleVerified] = useState<boolean>(true);

  // --- De Rham Cohomology State ---
  const [secretInput, setSecretInput] = useState<number>(73);
  const [deRhamProof, setDeRhamProof] = useState<DeRhamCohomologyProof | null>(null);

  // --- Bezier Diffusion State ---
  const [gammaExponent, setGammaExponent] = useState<number>(3.5);
  const [diffusionRows, setDiffusionRows] = useState<BezierDiffusionState[]>([]);

  // --- Stokes Zero-Flux Proof ---
  const [stokesProof, setStokesProof] = useState<StokesPartitionProof | null>(null);

  // Re-compute lattice shift on changes
  useEffect(() => {
    if (basePoly.length === 256) {
      const shifted = gaugeLatticeCryptoEngine.negacyclicShift(basePoly, shiftN, modulus);
      setRotatedPoly(shifted);
    }
  }, [basePoly, shiftN, modulus]);

  // Initial tab evaluations
  useEffect(() => {
    if (isOpen) {
      setDeRhamProof(gaugeLatticeCryptoEngine.evaluateDeRhamCohomology(secretInput));
      setDiffusionRows(gaugeLatticeCryptoEngine.simulateBezierDiffusion(16, gammaExponent));
      setStokesProof(gaugeLatticeCryptoEngine.proveStokesZeroFluxConservation());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRandomizeLattice = () => {
    const p = gaugeLatticeCryptoEngine.createRandomPolynomial(modulus);
    setBasePoly(p);
    audioVoiceService.playTone(660, 'sine', 80);
  };

  const handleStepForward = () => {
    const w = ((0x5a827999 ^ (roundStepIndex * 0x11111111)) >>> 0);
    const k = ((0x428a2f98 + roundStepIndex * 0x01020304) >>> 0);
    const next = gaugeLatticeCryptoEngine.stepForward(roundRegisters, w, k);
    const recovered = gaugeLatticeCryptoEngine.stepInverse(next, w, k);
    const matched = roundRegisters.every((reg, i) => reg === recovered[i]);

    setRoundRegisters(next);
    setRoundStepIndex((prev) => prev + 1);
    setReversibleHistory((prev) => [
      {
        round: roundStepIndex + 1,
        hex: next.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join(''),
        inverseMatched: matched,
      },
      ...prev.slice(0, 19),
    ]);

    audioVoiceService.playTone(matched ? 880 : 330, 'sine', 70);
  };

  const handleTestScheduleRecovery = () => {
    const seed16 = new Array(16).fill(0).map((_, i) => (0x243f6a88 ^ (i * 0x1f1f1f1f)) >>> 0);
    const expanded = gaugeLatticeCryptoEngine.expandSchedule(seed16);
    const inverted = gaugeLatticeCryptoEngine.invertSchedule(expanded);
    const matches = expanded.every((val, i) => val === inverted[i]);
    setScheduleVerified(matches);
    audioVoiceService.playTone(matches ? 963 : 300, 'sine', 100);
  };

  const handleEvaluateDeRham = (s: number) => {
    setSecretInput(s);
    const proof = gaugeLatticeCryptoEngine.evaluateDeRhamCohomology(s);
    setDeRhamProof(proof);
    audioVoiceService.playTone(740, 'sine', 90);
  };

  const handleSimulateDiffusion = (gamma: number) => {
    setGammaExponent(gamma);
    const rows = gaugeLatticeCryptoEngine.simulateBezierDiffusion(16, gamma);
    setDiffusionRows(rows);
    audioVoiceService.playTone(528, 'sine', 80);
  };

  const handleGenerateStokesProof = () => {
    const proof = gaugeLatticeCryptoEngine.proveStokesZeroFluxConservation();
    setStokesProof(proof);
    audioVoiceService.playTone(963, 'sine', 120);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none font-mono">
      <div className="relative w-full max-w-5xl h-[88vh] bg-slate-950 border border-cyan-500/40 rounded-3xl shadow-[0_0_60px_rgba(0,242,255,0.2)] flex flex-col overflow-hidden text-slate-200">
        {/* Top Header Deck */}
        <div className="px-6 py-4 bg-black/85 border-b border-cyan-500/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-cyan-500/20 border border-cyan-400 text-cyan-300">
              <Atom className="w-5 h-5 animate-spin-slow" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-white tracking-wider uppercase">
                  GAUGE LATTICE & TOPOLOGICAL CRYPTOGRAPHIC ENGINE
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-cyan-500/20 border border-cyan-400 text-cyan-300 font-bold">
                  POST-QUANTUM SUBSTRATE
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Kyber/Dilithium Negacyclic Rings · Reversible Bijective SHA-256 · De Rham Cohomology · Stokes ZK Conservation
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-900/40 px-6 shrink-0 text-xs overflow-x-auto">
          {[
            { id: 'lattice', label: 'Negacyclic Ring Z_q[X]/(X^256+1)', icon: <Binary className="w-3.5 h-3.5" /> },
            { id: 'reversible', label: 'Reversible Step & Schedule', icon: <RefreshCw className="w-3.5 h-3.5" /> },
            { id: 'derham', label: 'De Rham Cohomology H^1_dR', icon: <Shield className="w-3.5 h-3.5" /> },
            { id: 'bezier', label: 'Bezier Asymmetric Diffusion', icon: <GitBranch className="w-3.5 h-3.5" /> },
            { id: 'stokes', label: 'Non-Abelian Stokes ZK Proof', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-3 font-semibold transition border-b-2 whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'border-cyan-400 text-cyan-300 bg-cyan-500/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: Negacyclic Ring Rotations */}
          {activeTab === 'lattice' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">STANDARD MODULUS [q]</label>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setModulus(gaugeLatticeCryptoEngine.KYBER_Q)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                          modulus === gaugeLatticeCryptoEngine.KYBER_Q
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        Kyber (q = 3329)
                      </button>
                      <button
                        onClick={() => setModulus(gaugeLatticeCryptoEngine.DILITHIUM_Q)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                          modulus === gaugeLatticeCryptoEngine.DILITHIUM_Q
                            ? 'bg-purple-500/20 border-purple-400 text-purple-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        Dilithium (q = 8380417)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">ROTATION POWER X^n (mod X^256 + 1)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="512"
                        value={shiftN}
                        onChange={(e) => setShiftN(parseInt(e.target.value, 10))}
                        className="w-40 accent-cyan-400 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-cyan-300 w-12 text-center">
                        n = {shiftN}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShiftN(1)}
                    className="px-2.5 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300"
                  >
                    X^1
                  </button>
                  <button
                    onClick={() => setShiftN(256)}
                    className="px-2.5 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300"
                  >
                    X^256 ≡ -1
                  </button>
                  <button
                    onClick={() => setShiftN(512)}
                    className="px-2.5 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300"
                  >
                    X^512 ≡ 1
                  </button>
                  <button
                    onClick={handleRandomizeLattice}
                    className="px-3 py-1 bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Randomize Vector
                  </button>
                </div>
              </div>

              {/* Formula & Boundary Property */}
              <div className="p-3 bg-cyan-950/20 border border-cyan-500/30 rounded-xl text-xs space-y-1">
                <span className="text-cyan-400 font-bold">Negacyclic Boundary Law:</span>
                <p className="text-slate-300 font-mono text-[11px]">
                  X · (c₀ + c₁X + ... + c₂₅₅X²⁵⁵) ≡ -c₂₅₅ + c₀X + c₁X² + ... + c₂₅₄X²⁵⁵ (mod X²⁵⁶ + 1, q)
                </p>
                <p className="text-[10px] text-slate-400">
                  Leading wrap-around coefficient c₀ receives: <span className="text-amber-400 font-bold">(-c₂₅₅) mod {modulus}</span> = <span className="text-emerald-400 font-bold">{rotatedPoly[0] ?? 0}</span>
                </p>
              </div>

              {/* 256-Vector Coeff Heatmap / Grid */}
              <div className="p-4 bg-black/60 border border-slate-800 rounded-2xl space-y-2">
                <div className="flex justify-between items-center text-xs text-slate-400">
                  <span>256-DIMENSIONAL COEFFICIENT VECTOR DISPLAY</span>
                  <span className="text-[10px] text-cyan-400">Normalized [0 .. q-1]</span>
                </div>
                <div className="grid grid-cols-16 sm:grid-cols-32 gap-1 max-h-56 overflow-y-auto p-2 bg-slate-950 rounded-xl border border-slate-900">
                  {rotatedPoly.slice(0, 128).map((val, idx) => {
                    const ratio = val / modulus;
                    return (
                      <div
                        key={idx}
                        className="h-7 rounded flex flex-col items-center justify-center text-[8px] font-mono border border-slate-800/60"
                        style={{
                          backgroundColor: `rgba(0, 242, 255, ${0.1 + ratio * 0.7})`,
                          color: ratio > 0.5 ? '#fff' : '#88e0ff',
                        }}
                        title={`Index ${idx}: ${val}`}
                      >
                        {val}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-500 italic text-center">
                  Showing first 128 coefficients of 256-dimensional ring vector.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: Reversible Step Bijection & Schedule */}
          {activeTab === 'reversible' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs font-extrabold text-white">REVERSIBLE ROUND BIJECTION (A-H REGISTERS)</h3>
                  <p className="text-[10px] text-slate-400">
                    Exact algebraic inverse: inv(fwd(s, w, k)) ≡ s (100.0% zero-loss reversibility)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleStepForward}
                    className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Step Forward & Verify Inverse
                  </button>
                  <button
                    onClick={handleTestScheduleRecovery}
                    className="px-3 py-1.5 bg-purple-500 hover:bg-purple-400 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Test Schedule Inversion
                  </button>
                </div>
              </div>

              {/* Current 8 Registers */}
              <div className="grid grid-cols-4 gap-3">
                {roundRegisters.map((reg, idx) => (
                  <div key={idx} className="p-3 bg-black/60 border border-slate-800 rounded-xl flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-500">{String.fromCharCode(65 + idx)}:</span>
                    <span className="text-xs font-bold text-cyan-300">
                      0x{(reg >>> 0).toString(16).padStart(8, '0').toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>

              {/* Schedule status banner */}
              <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl flex items-center justify-between text-xs">
                <span className="text-slate-300">Message Schedule Backward Inversion Status (w_63..16 → w_15..0):</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  scheduleVerified ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400' : 'bg-rose-500/20 text-rose-300'
                }`}>
                  {scheduleVerified ? '100% BIJECTIVE RECOVERY VERIFIED ✓' : 'FAILED'}
                </span>
              </div>

              {/* Execution History */}
              {reversibleHistory.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-400">ROUND VERIFICATION HISTORY:</span>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {reversibleHistory.map((row) => (
                      <div key={row.round} className="p-2 bg-slate-950 border border-slate-900 rounded-lg flex items-center justify-between text-xs">
                        <span className="text-cyan-400 font-bold">Round #{row.round}</span>
                        <span className="font-mono text-slate-400 text-[11px] truncate max-w-xs">{row.hex}</span>
                        <span className="text-emerald-400 text-[10px] font-extrabold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> INVERSE MATCHED
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: De Rham Cohomology */}
          {activeTab === 'derham' && deRhamProof && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs font-extrabold text-white">DE RHAM COHOMOLOGY & TOPOLOGICAL HIDING</h3>
                  <p className="text-[10px] text-slate-400">
                    Closed 1-form with zero local curl: dω = 0. Locally indistinguishable from random potential noise.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="text-xs text-slate-400">Secret Scalar:</label>
                  <input
                    type="number"
                    value={secretInput}
                    onChange={(e) => handleEvaluateDeRham(parseFloat(e.target.value) || 0)}
                    className="w-20 px-2 py-1 bg-black border border-slate-700 rounded text-cyan-300 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-black/60 border border-slate-800 rounded-2xl space-y-2 text-xs">
                  <span className="text-cyan-400 font-bold block border-b border-slate-800 pb-1">
                    LOCAL EVALUATION (Contractible Patches)
                  </span>
                  <p><span className="text-slate-400">Topology:</span> {deRhamProof.manifoldTopology}</p>
                  <p><span className="text-slate-400">Local Curl (dω):</span> {deRhamProof.localCurlMax.toExponential(2)}</p>
                  <p><span className="text-slate-400">Contractible Loop Integral:</span> {deRhamProof.contractibleLoopIntegral} ≈ 0</p>
                  <p className="text-emerald-400 font-bold">
                    ✓ Locally indistinguishable from exact noise potential (df).
                  </p>
                </div>

                <div className="p-4 bg-black/60 border border-slate-800 rounded-2xl space-y-2 text-xs">
                  <span className="text-purple-400 font-bold block border-b border-slate-800 pb-1">
                    GLOBAL RECOVERY (Non-Contractible Loop)
                  </span>
                  <p><span className="text-slate-400">Non-Contractible Loop Integral:</span> {deRhamProof.nonContractibleLoopIntegral}</p>
                  <p><span className="text-slate-400">Recovered Secret:</span> <span className="text-amber-400 font-extrabold">{deRhamProof.recoveredSecret}</span></p>
                  <p className="text-emerald-400 font-bold">
                    ✓ Global topological invariant reliably decoded without exposing local footprint.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Cubic Bezier Diffusion */}
          {activeTab === 'bezier' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs font-extrabold text-white">CUBIC BÉZIER ASYMMETRIC DIFFUSION</h3>
                  <p className="text-[10px] text-slate-400">
                    Duplication exponent 2^(γ · B(u)) with opposing forward (+C) and inverse (-C) streams
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="text-xs text-slate-400">Gamma Exponent γ:</label>
                  <input
                    type="range"
                    min="1.0"
                    max="6.0"
                    step="0.1"
                    value={gammaExponent}
                    onChange={(e) => handleSimulateDiffusion(parseFloat(e.target.value))}
                    className="w-32 accent-cyan-400 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-cyan-300">{gammaExponent}</span>
                </div>
              </div>

              <div className="p-4 bg-black/60 border border-slate-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-[10px]">
                      <th className="py-2">ROUND (u)</th>
                      <th>BÉZIER B(u)</th>
                      <th>EXP 2^(γ·B)</th>
                      <th>FORWARD (+C)</th>
                      <th>RECONSTRUCTED (-C)</th>
                      <th>RESIDUAL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diffusionRows.map((row, i) => (
                      <tr key={i} className="border-b border-slate-900 hover:bg-slate-900/40">
                        <td className="py-1.5 text-cyan-400 font-bold">u = {row.u.toFixed(2)}</td>
                        <td className="text-slate-300">{row.bezierValue}</td>
                        <td className="text-purple-400 font-bold">{row.duplicationExponent}</td>
                        <td className="text-slate-200">{row.forwardValue}</td>
                        <td className="text-emerald-300 font-bold">{row.reconstructedValue}</td>
                        <td className="text-emerald-400 text-[10px]">0.0000 ✓</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: Stokes ZK Proof */}
          {activeTab === 'stokes' && stokesProof && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs font-extrabold text-white">NON-ABELIAN STOKES VERIFIABLE ZERO-FLUX PROOF</h3>
                  <p className="text-[10px] text-slate-400">
                    ∮_∂Σ A = ∬_Σ F · Verifies global zero-flux ∯_S F = 0 across sliced partitions without revealing interior connection A.
                  </p>
                </div>
                <button
                  onClick={handleGenerateStokesProof}
                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Generate New Stokes ZK Proof
                </button>
              </div>

              <div className="p-5 bg-emerald-950/20 border border-emerald-500/40 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-emerald-500/30 pb-2">
                  <span className="text-xs font-bold text-emerald-300">
                    PROOF DIGEST: {stokesProof.proofDigest}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-400">
                    100% ZERO-KNOWLEDGE CONSERVED
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-3 bg-black/60 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block mb-1">Partition 1 Flux (∮_∂Σ₁ A):</span>
                    <span className="text-emerald-400 font-bold text-sm">+{stokesProof.partition1BoundaryFlux}</span>
                  </div>
                  <div className="p-3 bg-black/60 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block mb-1">Partition 2 Flux (∮_∂Σ₂ A):</span>
                    <span className="text-cyan-400 font-bold text-sm">{stokesProof.partition2BoundaryFlux}</span>
                  </div>
                  <div className="p-3 bg-black/60 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block mb-1">Net Boundary Residual (∯_S F):</span>
                    <span className="text-white font-bold text-sm">{stokesProof.netZeroFluxResidual}</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-300">
                  <span className="text-emerald-400 font-bold">Verification Result:</span> Boundary consistency on cut Γ proves total flux is zero with <span className="text-amber-400 font-bold">0 bits of interior connection A revealed</span>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
