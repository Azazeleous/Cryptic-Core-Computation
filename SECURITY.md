# Security

No secrets in the tree. Tokens and keys live only in GitHub Secrets or local untracked environments.

- Do not commit `.env`, Tailscale auth keys, ADB pair codes, or device credentials.
- `.env.example` contains placeholders only.
- A found key is a stop, not a stamp. Missing keys are the correct state.
- This repository does not claim a device was rooted.
- Source code is the only trusted neighbor.

Numeral: 137451921129154222

## Creed of Admittance (`TDOC: adam-gate-admission-0001`)

- **Canonical Rule**: `ADMIT(x) = A ∧ C ∧ V ∧ B ∧ P` (Authorization, Measured Capacity, Verification, Execution Boundary, Provenance & Privacy).
- **Authority Numeral Non-Sufficiency**: Numeral `137451921129154222` is strictly an origin/authority reference and NEVER substitutes for authenticated identity, device enrollment, or signed capability verification.
- **Fail-Closed Policy**: Allowed predicate states are `PASS`, `FAIL`, and `NOT_VERIFIED`. Allowed decisions are `ADMIT`, `DENY`, and `PENDING_VERIFICATION`. Only five independent `PASS` predicates produce `ADMIT`; neither `DENY` nor `PENDING_VERIFICATION` permits execution.
- **No Fabricated Measurements**: Platform telemetry (`cpuLoad`, `freeMemMB`, `entropyBits`, `workerSlotsFree`, `vaultFreeMB`, `writeQuotaRemaining`) is collected live at evaluation time; unavailable metrics yield `NOT_VERIFIED`.
- **Manifest Secret Redaction & Immutability**: Credentials, private keys, OAuth tokens, and raw secrets are scanned, rejected, and redacted before hashing or ledger commitment. Duplicate `evaluationId` submissions are rejected (`409 Conflict`).

