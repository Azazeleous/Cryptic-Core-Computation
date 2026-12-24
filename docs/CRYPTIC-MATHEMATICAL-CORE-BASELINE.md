# CRYPTIC Mathematical Core — Integration Baseline v1

Repository: `Azazeleous/Cryptic-Core-Computation`
Target baseline branch: `main`
Integration review branch: `integration/cryptic-math-baseline-v1`

## Admission invariant

The inverse admission gate is:

`ADMIT(F^-1) = B AND P AND D AND V`

- **B — Bijectivity:** the transformation is one-to-one over its declared domain.
- **P — Parameter preservation:** all forward operands, constants, seeds and configuration are retained.
- **D — Dependency preservation:** inverse operations execute in reverse dependency order.
- **V — Verification:** independent round-trip evidence passes.

A failed gate is DENY. Missing evidence is HOLD/YELLOW, never a pass. The central Creed service separately enforces authorization, capacity, verification, execution boundary and provenance/privacy; the four inverse predicates must not be silently conflated with those five governance predicates.

## Existing implementation inventory

| Capability | Existing source | Integration boundary |
|---|---|---|
| 32-bit affine-XOR inverse | `src/carrytraceInverse.ts` | Auxiliary metadata/provenance transforms; not a replacement for Bitcoin hashing |
| Four-gate admission | `admitAffineXorInverse` | Produces explicit B/P/D/V receipt |
| SHA-256 round-state inverse | `src/sha256RoundReversal.ts` | One round only, when W[t] and K[t] are known |
| Hamiltonian registry/core | `src/hamiltonianCore.ts` | Registry and discrete lattice state |
| Symplectic prototype | `src/services/symplecticEngine.ts` | Research prototype; not yet a proven symplectic integrator for source-code strings |
| Bitcoin nonce resolver | `src/btcNonceResolver.ts` | Header/nonce receipt normalization, SHA-256d recomputation, lane and provenance analysis |
| PoW workers | `src/powWorkerManager.ts` | Canonical 80-byte header hashing and target/share verification |
| Merkle PoW view | `src/merklePowD3Chart.ts` | Visualization; not itself consensus proof |

## Required mathematical boundaries

1. CARRYTRACE's inverse of `((a*x+b) mod 2^32) XOR k` exists iff `a` is odd. It must not alter Bitcoin header bytes, nonce bytes, SHA-256d, target comparison or chain validation.
2. SHA-256 round-state inversion is valid only for a single compression round with the exact message word, constant and next working state. It is not a digest-to-header inverse.
3. Coprime stride modulo `m` traverses all residues iff `gcd(stride,m)=1`; it schedules candidates but does not remove the need to hash each Bitcoin candidate.
4. The existing residue anchor `97152` is composite. It is valid as a modulus for a residue ring, not as a prime-field modulus. Any `F_p` service must validate primality of `p`.
5. Fibonacci values at n=5520 are roughly 1,154 decimal digits. The ratio error is roughly (1.33640053984947\times10^{-2307} (2500-digit Decimal evaluation; the supplied 4.41\times10^{-2309} estimate is inconsistent with F_5521/F_5520)); computing that error without underflow requires arbitrary precision. Cassini's identity is exact in integer arithmetic. Do not use binary floating point for the claimed error.
6. The exact reciprocal form is
   `epsilon_n = 1 / (F_n * (F_n*phi + F_(n-1)))`.
   Since phi is irrational, a decimal approximation still requires a declared precision and rounding mode. The asymptotic bound is approximately `1/(sqrt(5)*F_n^2)`.
7. A reported picosecond value is not a picosecond-accurate clock measurement. Wall-clock sources, monotonic timer resolution, synchronization error, timestamp precision and measured uncertainty must be reported separately. Python datetime is not a picosecond clock. Bitcoin header nTime is seconds-resolution metadata.

## Live coin-chain sidecar

`scripts/verify_coin_chain.mjs` is a read-only Bitcoin Core JSON-RPC probe. It checks:
- mainnet identity;
- initial-block-download and headers/blocks synchronization state;
- active-chain tip hash and indexed height;
- tip header identity;
- previous-header linkage;
- increasing cumulative chainwork.

It requires a live node endpoint and credentials supplied through environment variables. Credentials are never written to the repository or printed. A local fixture, a mining receipt, or a successful SHA-256d check is not a live chain probe. Without RPC access, status is `NOT_VERIFIED`, not PASS.

## Baseline lock policy

Do not mark the release GREEN or promote this baseline until all of the following are evidenced:

- `npm run test:carrytrace` passes;
- `npm run test:sha256-round-reversal` passes;
- repository typecheck and production build pass;
- Bitcoin genesis header fixture independently matches its known block hash and target rules;
- nonce receipt sidecar rejects malformed headers, mismatched hashes, duplicate/non-contiguous lane evidence and missing required attestations;
- live `verify_coin_chain` returns PASS against the intended Bitcoin Core mainnet node;
- Creed admission records the complete evidence and returns GREEN for the baseline operation.

The baseline is intentionally **YELLOW / NOT LOCKED** until live chain evidence and all CI checks are present. No claim of accelerated consensus work, hash avoidance, or full-chain mining is admitted by these tests.
