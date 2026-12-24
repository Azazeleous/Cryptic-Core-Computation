# AE.AXS.CARRYTRACE — SHA-256 round-state reversal

## Scope
CARRYTRACE now includes an exact inverse for an individual SHA-256 compression
round. Given the next eight working registers plus the exact round message word
W[t] and constant K[t], the previous eight registers are uniquely reconstructed.

For one SHA-256 round:
- a' = T1 + T2
- b' = a; c' = b; d' = c
- e' = d + T1; f' = e; g' = f; h' = g

The inverse recovers a,b,c,e,f,g from the shifted registers, computes
T2, derives T1 = a' - T2 (mod 2^32), then derives
h = T1 - Sigma1(e) - Ch(e,f,g) - K[t] - W[t] and d = e' - T1.

All arithmetic is modulo 2^32. This is a reversible *round transition*,
not an inverse of SHA-256 or SHA-256d as a digest function.

## Mining integration boundary
- The module is suitable for round-state diagnostics, differential testing,
  trace validation, and reconstructing intermediate states when W[t]/K[t]
  and the next state are known.
- It does not recover unknown Bitcoin headers from SHA-256d digests.
- It does not reduce nonce search complexity or improve hashrate merely by
  reversing rounds.
- The canonical SHA-256d forward implementation, header byte order, nonce
  serialization, target comparison, and block validation remain unchanged.
- Never place this inverse in the production nonce hot path unless a measured,
  correctness-preserving optimization is separately demonstrated.

## Admission
ADMIT(F^-1) = B AND P AND D AND V:
- B: the round equations are bijective for fixed W[t], K[t].
- P: exact W[t], K[t], and uint32 state parameters are retained.
- D: inverse dependencies are executed in reverse order.
- V: independent round-trip tests pass.

## Test
Run: npm run test:sha256-round-reversal
