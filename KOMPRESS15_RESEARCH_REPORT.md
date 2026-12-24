# KOMPRESS-15 — mathematical certificate and reproducible storage experiment

Version: **15.0.0** · Research prototype · Experiment run **2026-10-13 01:00–01:03 UTC** (host time) · System: **Linux 6.18.44 x86_64; Python 3.13.5**.

## Executive result

1. **Proved (exact mathematics).** For every real \(a,b,c\):
   \[
   F(a,b,c)=|1+a-2b+3c|+|-a+b+c|+|a|+|b|+|c|\ge2/5.
   \]
   Equality at \((a,b,c)=(0,1/5,-1/5)\), hence \(\min F=2/5\).
2. **Implemented (real data).** Fixed 8 MiB blocks, SHA-256 content addressing, zlib compression, zero-block representation, deduplication, Merkle-directory tree, verified reconstruction, local hash-chained log, preflight receipt, atomic pointer publication and rollback. Manifest schema is compatible with KOMPRESS-12.
3. **Measured (local host only).** Across three mixed datasets (~3.2 MB, 25.2 MB, 100.7 MB), 35 actual replacement operations each had median rename durations of **9.374, 9.043, 9.764 microseconds**, respectively. The complete `commit` command (receipt parsing, checks, rename, directory sync and append log) had medians of **0.3213, 0.2805, 0.3062 milliseconds**, respectively. Prepared data existed on the same local filesystem before measurement.
4. **Cross-checked.** A separately implemented verifier (no imports from the KOMPRESS engine) independently re-parses the manifest, hashes staged files, validates stored chunk checksums and recomputes the Merkle root; it passed. **19 local integration/negative-path cases passed.** These are not independent external peer-review or broad multi-device tests.
5. **Not established.** Compression originality, faster-than-light transmission, network throughput, verified crash recovery under power failure, security against hostile concurrent writers, authentic Apple sparsebundle support or full metadata fidelity.

## A. Formal mathematical certificate

Let
\[
 v(a,b,c)=(1+a-2b+3c,\;-a+b+c,\;a,\;b,\;c)^T.
\]
For \(u=(2,-1,-3,5,-5)^T/5\), direct expansion gives \(u^Tv=2/5\) for **all** real \(a,b,c\), while \(\|u\|_\infty=1\). The dual norm inequality gives
\[
 \|v\|_1 \ge u^Tv=\tfrac25.
\]
Setting \((a,b,c)=(0,1/5,-1/5)\) gives \(v=(0,0,0,1/5,-1/5)\), so \(\|v\|_1=2/5\). **QED.** This is a special case of standard \(\ell^1\)-\(\ell^\infty\) linear-programming duality, *not* evidence that a new mathematical law has been discovered.

More generally, for \(b\in\mathbb R^m\), \(A\in\mathbb R^{m\times n}\),
\[
\min_{x\in\mathbb R^n}\|b+Ax\|_1
=\max_{u\in\mathbb R^m}\{u^Tb: A^Tu=0,\ \|u\|_\infty\le1\}.
\]
The inequality (weak duality) follows from Holder's inequality; equality follows from finite-dimensional linear-programming strong duality. The concrete \(u\) and \((a,b,c)\) above are checkable primal/dual certificates.

## B. Formal storage claim (distinct from the mathematics above)

**Atomic publication proposition.** Assume a POSIX-like local filesystem supporting atomic same-filesystem rename and a previously constructed snapshot directory `snapshots/ID`. Let `live` be a symbolic link. Construct `tmp -> snapshots/ID` and atomically replace `live` with `tmp` using `os.replace`. An observer resolving the `live` directory entry before/after the rename observes the old or new symlink, not a partially overwritten symlink. Only one namespace replacement is required to publish that already-staged dataset. This **does not** imply that opening all files through `live` yields a transactionally consistent cross-file view during a concurrent cutover, that open file descriptors change target, or that missing remote bytes arrive instantaneously. Verification, staging, copy, compression and network transfer remain non-zero-duration operations.

### Trust model

`preflight ID` fully verifies both content-addressed storage and the reconstructed snapshot, then writes a SHA-256-protected receipt. `commit ID` validates that receipt, the target directory identity and the existence of its manifest, then atomically changes `live` without rescanning all staged bytes. The receipt is **not a signature, lock or immutable filesystem guarantee**. A process capable of modifying the staged files after preflight can fool the fast path. **Test 11 demonstrates this limitation.** Use `activate ID` (the slower full-rescan path), or restrict writers/snapshot immutability, if you cannot trust the gap between verify and publish. There is no power-cut durability or adversarial safety proof.

## C. Real benchmark

Every input was written to a temporary local filesystem, using deterministic pseudo-random bytes, repeated pattern bytes, a zero-filled sparse file, 32 small text files and a symlink. Dataset sizes represent total file data, not allocated disk bytes. Results include page-cache effects and are **not** reliable cross-host estimates.

| Measured operation | 3.18 MB | 25.20 MB | 100.70 MB |
|---|---:|---:|---:|
| Plain directory copy | 2.185 ms | 5.841 ms | 17.601 ms |
| Capture/compress/dedup | 36.887 ms | 241.281 ms | 937.664 ms |
| Reconstruct prepared snapshot | 16.517 ms | 110.549 ms | 389.882 ms |
| Full preflight (before cutover) | 8.808 ms | 71.663 ms | 236.108 ms |
| v12-style activation/full rehash | 4.401 ms | 23.415 ms | 89.549 ms |
| **Atomic rename only: median of 35** | **9.374 μs** | **9.043 μs** | **9.764 μs** |
| Rename p95 of 35 | 16.364 μs | 12.990 μs | 13.630 μs |
| **Complete `commit` median of 35** | **0.3213 ms** | **0.2805 ms** | **0.3062 ms** |
| Complete `commit` p95 of 35 | 0.3788 ms | 0.4175 ms | 0.5652 ms |

The local **25.2 MB case** stored 8,408,393 bytes of unique compressed chunk objects (33.36% of logical source bytes), *excluding* manifests, logs, preflight receipts and full reconstructed snapshot(s). Changed one small file, then only **23 additional bytes** of compressed content-addressed objects were added. Note that a full prepared snapshot still occupies additional storage space. Filesystem metadata and disk allocation were not included in the object-only ratio.

**Interpretation:** consistent with a constant number of namespace replacements, but not a formal platform-wide O(1) wall-clock runtime guarantee. Times are single-host microbenchmarks, and only 35 samples per size. Object readback and copy behavior are dramatically slower than the pointer update; describing this as instantaneous data transmission would be misleading.

## D. Validations

The 19 passing cases include real snapshot capture/preparation; independently recomputed manifest/Merkle/file hashes; zero block representation; preflight; activation and rollback; internal symlink and mode preservation; staged corruption rejection by independent verifier and strict preflight; demonstrated **post-preflight mutation exposure** on fast commit; corrupt chunk and manifest rejection; escaping symlink rejection; blocked publication without a receipt; concurrent `readlink` observations during 35 real switches.

Not preserved by this prototype: owner/group, timestamps, ACLs, extended attributes, alternate streams, complete hardlink topology, special files, and guaranteed sparse-file allocation on all filesystems. There is no real macOS UDSB sparsebundle writer/reader, network peer replication, secure ledger signing, mesh consensus or live open-descriptor migration.

## E. Reproduce and falsify

Install via the standalone `KOMPRESS15_TDOC_v15.0.0.sh` (standard-library-only, no root privileges and no network download) or run the four Python modules from one folder:

```bash
python3 k15_tests.py
python3 k15_benchmark.py --random-mib 8 --small-files 32 --iterations 35 --out reproduced.json
python3 kompress15.py math
```

Try to falsify results by running the tests on Termux/Crostini/macOS, on ext4/btrfs/APFS, over real network transports, under concurrent modification, with hardlinks and ACLs, and during forced crashes before/after `os.replace`. Report raw timing distributions, confidence intervals, environment information, real total storage usage and verified end-to-end recovery time.

## F. Relationship to known prior art

- **restic** already describes SHA-256-addressed chunks, deduplication, tree snapshots and consistency ordering. https://github.com/restic/restic/blob/master/doc/design.rst
- **Nix** already documents atomic symlink switching for filesystem generations and rollback. https://nix.dev/manual/nix/2.31/package-management/profiles.html
- **Apple Disk Utility** documents real UDSB sparse bundles as growing multiple-file disk images; our 8 MiB objects do *not* automatically conform to that format. https://support.apple.com/en-ie/guide/disk-utility/dskutl11888/mac

### Verdict

The exact inequality is proved; the local content-addressed backup prototype works on the tested system; a prepared snapshot's pathname can be published very quickly; tests are reproducible. **Novelty and a prize-level contribution are not yet substantiated.** The next potential research contribution is a precisely specified, independently audited **verified failover protocol** with an end-to-end latency and durability advantage over comparable existing tools under real workloads and threat models.

## G. Real TCP loopback transport (additional experiment)

`k15_loopback.py` opens an actual `127.0.0.1` TCP listening socket and an actual sending socket. It serializes an existing snapshot manifest and only its referenced compressed chunks, sends those bytes to a separate, initially empty content store, rebuilds files, preflights and atomically publishes them, then checks the target with the separately implemented verifier. Nothing is mocked and no external device is contacted.

On this host, the isolated loopback experiment measured **7,340,046 logical source bytes**, **2,103,944 bytes sent over the TCP connection**, and **103.78 ms** end-to-end from TCP connect through receipt, reconstruction, full preflight, and atomic publication (**capture occurred beforehand**). The receiver independently verified four file hashes and the expression-tree Merkle root. This is **only** a same-host TCP loopback experiment, not multi-device or internet transmission; the receiver is unauthenticated and the protocol must **not** be exposed as a public service. Reproduce with `python3 k15_loopback.py` and preserve actual output as your own measurement. All timing values are environment-dependent.
