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
| 32-bit affine-XOR inverse | `src/carrytraceInverse.ts` | Auxiliary metadata/provenance transform; never replaces Bitcoin hashing |
| Four-gate admission | `admitAffineXorInverse` | Produces explicit B/P/D/V receipt |
| Bitcoin header CARRYTRACE | `admitBitcoinHeaderCarrytrace` | Runs five canonical known-answer samples plus all 20 sequential 32-bit header words; word 19 is the original nonce field |
| Share admission hook | `src/powWorkerManager.ts::submitVerifiedShare` | SHA-256d and target verification → 20-word CARRYTRACE → POST; failed CARRYTRACE never submits |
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
5. Fibonacci values at n=5520 contain 1,154 decimal digits. A 2,600-digit Decimal evaluation of the exact reciprocal expression gives an error beginning approximately 1.33640053984947×10^-2307 for F_5521/F_5520. The previously quoted 4.41×10^-2309 estimate does not match this ratio and must not be used as its verified value. Cassini's identity is exact in integer arithmetic. Do not use binary floating point for the claimed error.
6. The exact reciprocal form is
   `epsilon_n = 1 / (F_n * (F_n*phi + F_(n-1)))`.
   Since phi is irrational, a decimal approximation still requires a declared precision and rounding mode. The asymptotic bound is approximately `1/(sqrt(5)*F_n^2)`.
7. A reported picosecond value is not a picosecond-accurate clock measurement. Wall-clock sources, monotonic timer resolution, synchronization error, timestamp precision and measured uncertainty must be reported separately. Python datetime is not a picosecond clock. Bitcoin header nTime is seconds-resolution metadata.

## CARRYTRACE share-admission procedure

For a winning Bitcoin share, the required order is:

1. Reconstruct the exact 80-byte header from the retained 76-byte prefix and the returned uint32 nonce.
2. Independently recompute SHA-256d and enforce the supplied target.
3. Split the winning 80-byte header into 20 sequential 32-bit words. Read/write each four-byte word in a fixed byte-preserving framing order; index 19 is the nonce field's original four bytes.
4. Apply the fixed CARRYTRACE forward transform and its inverse to each word in order, retaining the original word bytes.
5. Run the five canonical known-answer samples: `0`, `1`, `104729`, `0x7FFFFFFF`, and `0xFFFFFFFF`.
6. Evaluate B/P/D/V. B requires odd `a=104729`; P requires exact `a=104729`, `b=0xA5A5A5A5`, `k=0x6A09E667`; D requires the canonical inverse operation order; V requires all five known-answer samples and all 20 header words to round-trip, with byte-exact reconstruction of the complete 80-byte header.
7. Only after all four predicates pass may `submitVerifiedShare()` submit the share. A failed or missing predicate rejects the submission.

This is a reversible audit transform over header words. It is not an inverse of SHA-256d, does not improve hash probability, and does not alter Bitcoin consensus bytes or target semantics.

## Live coin-chain sidecar

`scripts/verify_coin_chain.mjs` is a read-only Bitcoin Core JSON-RPC probe. It checks:
- mainnet identity;
- initial-block-download and headers/blocks synchronization state;
- active-chain tip hash and indexed height;
- tip header identity;
- previous-header linkage;
- increasing cumulative chainwork.

It checks mainnet genesis identity, initial-block-download and headers/blocks synchronization, indexed active tip, tip and parent linkage, well-formed and increasing chainwork, a unique active chain tip, Bitcoin Core `verifychain(4, 0)` local block-index/undo-data consistency, and a live `getblocktemplate` response whose parent, height, compact-bits target, coinbase value, transaction entries, SegWit rule and time window are internally consistent. It requires a live node endpoint and credentials supplied through GitHub Actions secrets (`BITCOIN_RPC_URL`, `BITCOIN_RPC_USER`, `BITCOIN_RPC_PASSWORD`) plus `BITCOIN_CHAIN_PROBE_ENABLED=true`. Credentials are never written to the repository or printed. A local fixture, a mining receipt, or a successful SHA-256d check is not a live chain probe. Without RPC access, status is `NOT_VERIFIED`, not PASS.

The server's share receipt field is a SHA-256 digest over the observed share and CARRYTRACE decision (`shareReceiptDigest`, `proofType=SHA256_RECEIPT_DIGEST_NOT_ZK_VRF`). It is not a VRF proof, zero-knowledge proof, digital signature, or encryption artifact.

## Encryption and key-vault gate

The current `src/services/encryptedKeyVaultService.ts` uses AES-256-GCM, but its default key is derived from public browser metadata (`navigator.userAgent`, `window.location.host`) plus a hard-coded salt. The vault automatically unlocks with that default, persists the encrypted records in `localStorage`, and `addKey()` forwards the plaintext key to `keyVaultService.addKey()`. The current server `/api/keys/add` handler is a success-shaped stub and does not establish a durable, authenticated server vault. `cryptoStorageService.ts` computes SHA-256 integrity receipts; that is not encryption. The gauge-lattice tests exercise polynomial and round-state operations, not a production ML-KEM/ML-DSA KEM/signature exchange.

**Result: encryption is NOT ADMITTED for production credentials.** Do not place live API, wallet, or mining credentials in this vault. Before promotion, replace automatic public-metadata derivation with explicit operator-controlled secret input, per-vault cryptographically random salt, an appropriately costed KDF, authenticated encryption with unique nonces, no plaintext sync, secure transport/authentication for any server operation, and tests for wrong-passphrase rejection, tamper rejection, key rotation, migration and lock-state behavior. This is a separate security gate from CARRYTRACE B/P/D/V.

## Full mining-instance boundary

The integration now places the B/P/D/V CARRYTRACE check after independent SHA-256d/target verification and before client submission, and repeats both checks server-side before a share is counted as accepted. The server's `/mining/pow` endpoint remains a **share-verification endpoint**, not a complete Bitcoin block-production endpoint. This branch does not yet implement Bitcoin Core `getblocktemplate`, coinbase construction/payout-script configuration, transaction Merkle-root assembly, full block serialization, or `submitblock`. Therefore a passing share-admission test is not evidence that a complete block was mined or accepted by the Bitcoin network. The baseline must remain YELLOW until the block-template → coinbase/Merkle → header search → full-block submission path is implemented and exercised against the configured live node.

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
