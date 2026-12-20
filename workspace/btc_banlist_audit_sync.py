#!/usr/bin/env python3
"""
Bitcoin Core RPC Banlist Sync, Prefix Unban/Clear, Diff Tracker, and Sequential Chained
SHA-256 / SHA-256d Receipt Generator with Nonce Correlation, Parity/Resubmit Flagging,
Bit-Flip Analysis, Inverse Digests, and ANSI Hue Gradients.
"""

import base64
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple


def canonical_serialize(data: Any, ensure_ascii: bool = False) -> str:
    return json.dumps(
        data,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=ensure_ascii,
        allow_nan=False,
    )


def double_sha256_hex(raw_bytes: bytes) -> str:
    first_pass = hashlib.sha256(raw_bytes).digest()
    return hashlib.sha256(first_pass).hexdigest()


def bitwise_inverse_hex(hex_digest: str) -> str:
    width = len(hex_digest) * 4
    mask = (1 << width) - 1
    inv_val = (~int(hex_digest, 16)) & mask
    return f"{inv_val:0{len(hex_digest)}x}"


def compute_parity_bit(hex_digest: str) -> int:
    return bin(int(hex_digest, 16)).count("1") & 1


def calculate_bit_flip_metrics(digest_a: str, digest_b: str) -> Dict[str, Any]:
    val_a = int(digest_a, 16)
    val_b = int(digest_b, 16)
    xor_diff = val_a ^ val_b
    bit_width = len(digest_a) * 4
    flipped_positions = [bit for bit in range(bit_width) if (xor_diff >> bit) & 1]
    return {
        "flipped_bit_count": len(flipped_positions),
        "total_bits": bit_width,
        "flip_ratio": round(len(flipped_positions) / bit_width, 6) if bit_width else 0.0,
        "xor_mask_hex": f"{xor_diff:0{len(digest_a)}x}",
        "sample_flipped_indices": flipped_positions[:16],
    }


def green_red_hue_gradient(text: str, score: float, use_ansi: bool = True) -> str:
    clamped = max(0.0, min(1.0, score))
    if clamped <= 0.5:
        t = clamped * 2.0
        r = int(0 + (235 - 0) * t)
        g = int(220 + (190 - 220) * t)
        b = int(90 + (30 - 90) * t)
    else:
        t = (clamped - 0.5) * 2.0
        r = 235
        g = int(190 + (50 - 190) * t)
        b = int(30 + (50 - 30) * t)

    if not use_ansi:
        return f"[RGB({r},{g},{b})] {text}"
    return f"\033[38;2;{r};{g};{b}m{text}\033[0m"


def derive_database_nonce(
    genesis_seed: str,
    chain_index: int,
    payload: Dict[str, Any],
    db_record: Optional[Dict[str, Any]] = None,
) -> Tuple[int, str]:
    if db_record and isinstance(db_record.get("nonce"), int):
        return db_record["nonce"], "db_explicit_nonce"
    if db_record and isinstance(db_record.get("ban_created"), int):
        seed_material = f"{genesis_seed}:{chain_index}:{db_record['ban_created']}".encode("utf-8")
        correlated_nonce = int.from_bytes(hashlib.sha256(seed_material).digest()[:4], "big")
        return correlated_nonce, "db_timestamp_correlated"
    payload_hash = hashlib.sha256(canonical_serialize(payload).encode("utf-8")).hexdigest()
    seed_material = f"{genesis_seed}:{chain_index}:{payload_hash}".encode("utf-8")
    derived_nonce = int.from_bytes(hashlib.sha256(seed_material).digest()[:4], "big")
    return derived_nonce, "genesis_seed_derived"


def generate_sha256_receipt(
    payload: Dict[str, Any],
    metadata: Optional[Dict[str, Any]] = None,
    extra_fields: Optional[Dict[str, Any]] = None,
    previous_receipt: Optional[str] = None,
    genesis_seed: str = "0" * 64,
    chain_index: int = 0,
    db_entry: Optional[Dict[str, Any]] = None,
    seen_digests: Optional[set] = None,
) -> Dict[str, Any]:
    if metadata is None:
        metadata = {
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "version": 1,
        }
    prev_hash = previous_receipt or genesis_seed
    exact_nonce, nonce_source = derive_database_nonce(
        genesis_seed=genesis_seed,
        chain_index=chain_index,
        payload=payload,
        db_record=db_entry,
    )
    record: Dict[str, Any] = {
        "chain_index": chain_index,
        "genesis_root_seed": genesis_seed,
        "exact_nonce": exact_nonce,
        "nonce_source": nonce_source,
        "metadata": metadata,
        "previous_receipt": prev_hash,
        "payload": payload,
    }
    if extra_fields:
        record["extra_fields"] = extra_fields

    canonical_json = canonical_serialize(record, ensure_ascii=False)
    sha256_receipt = hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()
    inverse_receipt = bitwise_inverse_hex(sha256_receipt)

    expected_parity = compute_parity_bit(prev_hash) ^ (exact_nonce & 1)
    actual_parity = compute_parity_bit(sha256_receipt)
    declared_parity = (
        db_entry.get("parity_bit")
        if db_entry and isinstance(db_entry.get("parity_bit"), int)
        else actual_parity
    )

    flags: List[str] = []
    if declared_parity != actual_parity:
        flags.append(f"PARITY_OUT_OF_SYNC(declared={declared_parity},computed={actual_parity})")
    if db_entry and db_entry.get("resubmit"):
        flags.append("DB_RESUBMIT_DETECTED")
    if db_entry and db_entry.get("needs_review"):
        flags.append("ADDITIONAL_REVIEW_REQUIRED")
    if seen_digests is not None:
        if sha256_receipt in seen_digests:
            flags.append("DUPLICATE_RECEIPT_RESUBMIT")
        seen_digests.add(sha256_receipt)

    chain_bit_flips = calculate_bit_flip_metrics(prev_hash, sha256_receipt)
    inverse_bit_flips = calculate_bit_flip_metrics(sha256_receipt, inverse_receipt)

    if any("PARITY_OUT_OF_SYNC" in f or "RESUBMIT" in f for f in flags):
        hue_score = 1.0
    elif flags:
        hue_score = 0.55
    else:
        hue_score = 0.0

    return {
        **record,
        "sha256_receipt": sha256_receipt,
        "inverse_sha256_receipt": inverse_receipt,
        "parity_status": {
            "expected_chain_parity": expected_parity,
            "computed_parity": actual_parity,
            "declared_parity": declared_parity,
            "in_sync": declared_parity == actual_parity,
        },
        "bit_flip_analysis": {
            "from_previous_hash": chain_bit_flips,
            "to_inverse_digest": inverse_bit_flips,
        },
        "audit_flags": flags,
        "hue_score": hue_score,
    }


def secondary_pass_sha256d_verification(
    receipt_chain: List[Dict[str, Any]],
    genesis_seed: str,
) -> Dict[str, Any]:
    verified_entries: List[Dict[str, Any]] = []
    running_256d = double_sha256_hex(genesis_seed.encode("utf-8"))

    for idx, receipt in enumerate(receipt_chain):
        proof_material = canonical_serialize(
            {
                "chain_index": receipt["chain_index"],
                "exact_nonce": receipt["exact_nonce"],
                "sha256_receipt": receipt["sha256_receipt"],
                "previous_256d": running_256d,
            }
        ).encode("utf-8")
        entry_256d = double_sha256_hex(proof_material)
        entry_256d_inverse = bitwise_inverse_hex(entry_256d)
        flip_delta = calculate_bit_flip_metrics(running_256d, entry_256d)

        coin_proofs: List[Dict[str, Any]] = []
        raw_list = receipt.get("payload", {}).get("raw_banlist", [])
        for coin_idx, item in enumerate(raw_list):
            coin_nonce, _ = derive_database_nonce(
                genesis_seed=genesis_seed,
                chain_index=(idx * 1000) + coin_idx,
                payload=item,
                db_record=item,
            )
            coin_canonical = canonical_serialize(
                {
                    "coin_index": coin_idx,
                    "nonce": coin_nonce,
                    "entry": item,
                    "anchor_256d": entry_256d,
                }
            ).encode("utf-8")
            coin_digest_256d = double_sha256_hex(coin_canonical)
            coin_proofs.append(
                {
                    "entry_id": item.get("address", f"coin_{coin_idx}"),
                    "exact_nonce": coin_nonce,
                    "sha256d_digest": coin_digest_256d,
                    "inverse_sha256d": bitwise_inverse_hex(coin_digest_256d),
                }
            )

        verified_entries.append(
            {
                "chain_index": receipt["chain_index"],
                "exact_nonce": receipt["exact_nonce"],
                "primary_sha256_receipt": receipt["sha256_receipt"],
                "primary_inverse_receipt": receipt["inverse_sha256_receipt"],
                "secondary_sha256d_digest": entry_256d,
                "secondary_inverse_sha256d": entry_256d_inverse,
                "bit_flips_256d": flip_delta,
                "coin_level_proofs": coin_proofs,
                "audit_flags": receipt["audit_flags"],
                "hue_score": receipt["hue_score"],
            }
        )
        running_256d = entry_256d

    next_index = len(receipt_chain)
    next_nonce, _ = derive_database_nonce(
        genesis_seed=genesis_seed,
        chain_index=next_index,
        payload={"next_forward_tip": running_256d},
    )
    next_forward_material = canonical_serialize(
        {
            "chain_index": next_index,
            "genesis_root_seed": genesis_seed,
            "previous_256d": running_256d,
            "next_nonce": next_nonce,
        }
    ).encode("utf-8")
    next_forward_256d = double_sha256_hex(next_forward_material)
    return {
        "genesis_root_seed": genesis_seed,
        "genesis_256d_anchor": double_sha256_hex(genesis_seed.encode("utf-8")),
        "verified_chain": verified_entries,
        "next_forward_projection": {
            "next_chain_index": next_index,
            "projected_nonce": next_nonce,
            "next_sha256d_digest": next_forward_256d,
            "next_inverse_sha256d": bitwise_inverse_hex(next_forward_256d),
            "bit_flips_from_tip": calculate_bit_flip_metrics(running_256d, next_forward_256d),
        },
    }


def compare_banlist_diff(previous_nets: List[str], current_nets: List[str]) -> Dict[str, List[str]]:
    prev_set = set(previous_nets)
    curr_set = set(current_nets)
    return {
        "added_nets": sorted(curr_set - prev_set),
        "removed_nets": sorted(prev_set - curr_set),
        "retained_nets": sorted(prev_set & curr_set),
    }


class BitcoinRPCClient:
    def __init__(self, url: str, user: str, password: str, timeout: int = 10):
        self.url = url
        self.timeout = timeout
        token = base64.b64encode(f"{user}:{password}".encode("utf-8")).decode("ascii")
        self.headers = {"Content-Type": "text/plain;", "Authorization": f"Basic {token}"}

    def call(
        self, method: str, params: Optional[List[Any]] = None, req_id: str = "banlist_sync"
    ) -> Any:
        body = canonical_serialize(
            {"jsonrpc": "1.0", "id": req_id, "method": method, "params": params or []}
        ).encode("utf-8")
        req = urllib.request.Request(self.url, data=body, headers=self.headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                parsed = json.loads(resp.read().decode("utf-8"))
                if parsed.get("error"):
                    raise RuntimeError(f"RPC Error: {parsed['error']}")
                return parsed.get("result")
        except urllib.error.URLError as exc:
            raise ConnectionError(f"Failed to connect to Bitcoin RPC at {self.url}: {exc}") from exc


def process_banlist_with_prefix_clear(
    banned_entries: List[Dict[str, Any]],
    clear_prefix: Optional[str] = None,
    rpc_client: Optional[BitcoinRPCClient] = None,
    dry_run: bool = True,
) -> Dict[str, Any]:
    all_subnets = [
        entry["address"]
        for entry in banned_entries
        if isinstance(entry.get("address"), str) and "/" in entry["address"]
    ]
    unbanned_nets: List[str] = []
    remaining_nets: List[str] = []
    for subnet in all_subnets:
        if clear_prefix and subnet.startswith(clear_prefix):
            unbanned_nets.append(subnet)
            if rpc_client and not dry_run:
                rpc_client.call("setban", [subnet, "remove"], req_id="banlist_clear_prefix")
        else:
            remaining_nets.append(subnet)
    return {
        "banned_nets": sorted(remaining_nets),
        "unbanned_nets": sorted(unbanned_nets),
        "clear_prefix": clear_prefix,
        "dry_run": dry_run,
        "raw_banlist": banned_entries,
    }


def main() -> None:
    genesis_input = os.environ.get("GENESIS_ROOT_SEED", "montblancEplac:genesis:2026-12-17T20:20:00Z")
    genesis_root_seed = hashlib.sha256(genesis_input.encode("utf-8")).hexdigest()
    sample_entries = [
        {
            "address": "192.0.2.0/24",
            "ban_created": 1765900000,
            "banned_until": 1766086400,
            "ban_reason": "node misbehaving",
            "nonce": 1048576,
        },
        {
            "address": "198.51.100.0/24",
            "ban_created": 1765901000,
            "banned_until": 1766087400,
            "ban_reason": "manually added",
            "nonce": 2097152,
            "resubmit": True,
            "parity_bit": 1,
        },
    ]
    seen: set = set()
    p1 = process_banlist_with_prefix_clear(sample_entries)
    r1 = generate_sha256_receipt(
        payload=p1,
        previous_receipt=genesis_root_seed,
        genesis_seed=genesis_root_seed,
        chain_index=0,
        db_entry=sample_entries[0],
        seen_digests=seen,
    )
    p2 = process_banlist_with_prefix_clear(sample_entries, clear_prefix="192.0.2.", dry_run=True)
    r2 = generate_sha256_receipt(
        payload=p2,
        previous_receipt=r1["sha256_receipt"],
        genesis_seed=genesis_root_seed,
        chain_index=1,
        db_entry=sample_entries[1],
        seen_digests=seen,
    )
    audit = secondary_pass_sha256d_verification([r1, r2], genesis_root_seed)
    print(json.dumps({"chain": [r1, r2], "audit": audit}, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
