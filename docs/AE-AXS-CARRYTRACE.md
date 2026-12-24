# AE.AXS.CARRYTRACE — Cryptic Core Computation

## Purpose

This module provides a strictly auxiliary 32-bit reversible affine-XOR transform and an explicit admission receipt. It is suitable for deterministic metadata transforms, reversible identifiers, and provenance experiments where the transform's parameters and operation order must remain inspectable.

The forward function is:

`F(x) = ((a*x + b) mod 2^32) XOR k`

The inverse exists exactly when `a` is odd:

1. XOR the output with `k`.
2. Subtract `b` modulo `2^32`.
3. Multiply by the modular inverse of `a` modulo `2^32`.

## Admission contract

`ADMIT(F^-1) = B AND P AND D AND V`

- **B — Bijectivity:** `a` is an unsigned 32-bit odd integer, so it is invertible modulo `2^32`.
- **P — Parameter preservation:** inverse parameters exactly equal the forward parameters.
- **D — Dependency/order preservation:** inverse operations match the required sequence.
- **V — Independent round-trip verification:** every supplied sample recovers its original uint32 value.

Any failed or unverified gate denies admission. An empty sample set cannot pass V.

## API

Import `applyAffineXor32`, `invertAffineXor32`, `modularInverse32`, and `admitAffineXorInverse` from `src/carrytraceInverse.ts`.

The admission result is a structured receipt with schema, decision, individual gate results, parameter snapshot, operation order, sample counts, and denial reasons.

## Critical mining boundary

CARRYTRACE is not a SHA-256 or SHA-256d inverse. It does not alter Bitcoin block-header serialization, nonce search, SHA-256d input bytes, digest calculation, target comparison, Stratum share validation, or consensus rules. Do not use this transform to rewrite or replace mining inputs or proof hashes. Its integration is auxiliary and opt-in.

## Test

Run `npm run test:carrytrace`.
