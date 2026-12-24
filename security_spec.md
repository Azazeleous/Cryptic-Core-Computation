# Firestore Security Audit & Hardening Spec

## 1. Data Invariants
- A personality profile can only be read/written by verified administrators (or as defined by the application architecture).
- User states must belong to the authenticated user's UID.

## 2. The "Dirty Dozen" Payloads (Examples)
1. Unauthorized read of `personalityProfiles`.
2. Write to `userStates` with spoofed `userId`.
3. ID injection (1.5KB string in `userId` path).
4. ... (Additional tests cover field type mismatch, immutable field modification, etc.)

## 3. Test Runner
- `firestore.rules.test.ts` (Firestore security rules suite).
- `tests/creed-adam-manifest.test.ts` (12-gate Creed of Admittance, Express 5 route safety, capacity measurement, cryptographic verification, boundary enforcement, and append-only ledger integrity suite via `node:test`).

## 4. Creed of Admittance Invariants (`TDOC: adam-gate-admission-0001`)
- **Rule**: `ADMIT(x) = A ∧ C ∧ V ∧ B ∧ P`. Only five independent `PASS` states produce `ADMIT`.
- **Failure / Missing Semantics**: Any `FAIL` produces `DENY`; any `NOT_VERIFIED` (with no `FAIL`) produces `PENDING_VERIFICATION`. Neither allows execution.
- **Negative Admission Cases**:
  1. Unauthenticated `POST /v1/creed/adam-manifest` → `401 Unauthorized`.
  2. Numeral-only authorization claim (`137451921129154222`) without authenticated identity/capability → `AUTHORIZATION: FAIL` → `DENY`.
  3. Mismatched `functionId` / `branchId` capability scope, expired token, key reuse, or quarantined caller → `AUTHORIZATION: FAIL` → `DENY`.
  4. Unavailable host telemetry (`entropyBits`, `workerSlotsFree`, etc.) → `CAPACITY: NOT_VERIFIED` → `PENDING_VERIFICATION`.
  5. Tampered input SHA-256, invalid Ed25519 signature, or ruleset hash mismatch → `VERIFICATION: FAIL` → `DENY`.
  6. Unverified network zone/VLAN or public exposure violation → `BOUNDARY: NOT_VERIFIED` or `FAIL`.
  7. Embedded credentials/tokens/private keys in payload → `PROVENANCE_PRIVACY: FAIL` (redacted prior to hashing/commitment) → `DENY`.
  8. Duplicate `evaluationId` submission → `DuplicateEvaluationIdError` (`409 Conflict`).

