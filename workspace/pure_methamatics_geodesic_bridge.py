#!/usr/bin/env python3
"""
PURE M.E.T.H.A.M.A.T.I.C.S. — WGS-84 Picosecond Geodesic & CRT Multi-Ring Engine
Zero external dependencies, zero float drift in state transitions, 0.0.0.0:8785 HTTPFS & 0.0.0.0:8786 Socket Bridge.
"""

import hashlib
import json
import math
import os
import socketserver
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import parse_qs, urlparse

SCALE_12 = 10**12
C_MPS = 299_792_458

# WGS-84 Ellipsoid Constants
WGS84_A_M = 6_378_137.0
WGS84_F = 1.0 / 298.257223563
WGS84_B_M = WGS84_A_M * (1.0 - WGS84_F)
WGS84_E2 = 2.0 * WGS84_F - WGS84_F**2
OMEGA_EARTH_RAD_S = 7.2921150e-5

# Exact Picosecond Circuit Constants (Integer Ticks)
T_EQ_PS = 133_675_866_808
T_MERID_PS = 133_451_865_951
SAGNAC_EQ_PS = 207_400_000

# Golden Ratio fixed-point (phi * 10^18)
SCALE_18 = 10**18
PHI_FIXED_18 = 1_618_033_988_749_894_848


def canonical_serialize(data: Any, ensure_ascii: bool = False) -> str:
    return json.dumps(
        data,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=ensure_ascii,
        allow_nan=False,
    )


def generate_sha256_receipt(
    payload: Dict[str, Any],
    metadata: Optional[Dict[str, Any]] = None,
    extra_fields: Optional[Dict[str, Any]] = None,
    previous_receipt: Optional[str] = None,
) -> Dict[str, Any]:
    if metadata is None:
        metadata = {
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "version": 1,
        }
    record: Dict[str, Any] = {
        "metadata": metadata,
        "previous_receipt": previous_receipt or ("0" * 64),
        "payload": payload,
    }
    if extra_fields:
        record["extra_fields"] = extra_fields
    canonical_json = canonical_serialize(record, ensure_ascii=False)
    digest = hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()
    return {
        **record,
        "sha256_receipt": digest,
    }


def euler_totient(n: int) -> int:
    if n <= 0:
        return 0
    result = n
    p = 2
    temp = n
    while p * p <= temp:
        if temp % p == 0:
            while temp % p == 0:
                temp //= p
            result -= result // p
        p += 1
    if temp > 1:
        result -= result // temp
    return result


def crt_combine(residues: List[int], moduli: List[int]) -> Tuple[int, int]:
    """Chinese Remainder Theorem solver for pairwise coprime moduli."""
    M = 1
    for m in moduli:
        M *= m
    total = 0
    for r_i, m_i in zip(residues, moduli):
        M_i = M // m_i
        inv_i = pow(M_i, -1, m_i)
        total = (total + r_i * M_i * inv_i) % M
    return total, M


class WGS84PicosecondEngine:
    """Fixed-point integer picosecond mapper over WGS-84 curvature with Sagnac split."""

    def __init__(self, moduli: Optional[List[int]] = None, active_m: int = 6):
        self.moduli = moduli or [6, 7, 11]
        self.active_m = active_m
        self.crt_modulus = math.prod(self.moduli)

    def set_moduli(self, moduli: List[int], active_m: Optional[int] = None) -> None:
        clean = sorted(set(int(m) for m in moduli if int(m) >= 2))
        if not clean:
            raise ValueError("At least one modulus >= 2 is required")
        self.moduli = clean
        self.crt_modulus = math.prod(self.moduli)
        if active_m is not None and active_m >= 2:
            self.active_m = int(active_m)
        elif self.active_m not in self.moduli:
            self.active_m = self.moduli[0]

    def euler_curvature_radius_m(self, lat_deg: float, azimuth_deg: float) -> float:
        phi = math.radians(lat_deg)
        alpha = math.radians(azimuth_deg)
        sin_p = math.sin(phi)
        denom = 1.0 - WGS84_E2 * (sin_p * sin_p)
        M_phi = WGS84_A_M * (1.0 - WGS84_E2) / (denom**1.5)
        N_phi = WGS84_A_M / math.sqrt(denom)
        inv_R = (math.cos(alpha) ** 2) / M_phi + (math.sin(alpha) ** 2) / N_phi
        return 1.0 / inv_R

    def vincenty_geodesic_m(
        self, lat1: float, lon1: float, lat2: float, lon2: float
    ) -> float:
        if abs(lat1 - lat2) < 1e-13 and abs(lon1 - lon2) < 1e-13:
            return 0.0
        phi1, phi2 = math.radians(lat1), math.radians(lat2)
        L = math.radians(lon2 - lon1)
        U1 = math.atan((1.0 - WGS84_F) * math.tan(phi1))
        U2 = math.atan((1.0 - WGS84_F) * math.tan(phi2))
        sinU1, cosU1 = math.sin(U1), math.cos(U1)
        sinU2, cosU2 = math.sin(U2), math.cos(U2)

        lam = L
        for _ in range(100):
            sinLam, cosLam = math.sin(lam), math.cos(lam)
            sinSigma = math.sqrt(
                (cosU2 * sinLam) ** 2 + (cosU1 * sinU2 - sinU1 * cosU2 * cosLam) ** 2
            )
            if sinSigma == 0.0:
                return 0.0
            cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLam
            sigma = math.atan2(sinSigma, cosSigma)
            sinAlpha = (cosU1 * cosU2 * sinLam) / sinSigma
            cosSqAlpha = 1.0 - sinAlpha * sinAlpha
            cos2SigmaM = (
                cosSigma - 2.0 * sinU1 * sinU2 / cosSqAlpha if cosSqAlpha != 0.0 else 0.0
            )
            C = (WGS84_F / 16.0) * cosSqAlpha * (4.0 + WGS84_F * (4.0 - 3.0 * cosSqAlpha))
            lam_prev = lam
            lam = L + (1.0 - C) * WGS84_F * sinAlpha * (
                sigma
                + C
                * sinSigma
                * (cos2SigmaM + C * cosSigma * (-1.0 + 2.0 * cos2SigmaM * cos2SigmaM))
            )
            if abs(lam - lam_prev) < 1e-12:
                break

        uSq = cosSqAlpha * (WGS84_A_M**2 - WGS84_B_M**2) / (WGS84_B_M**2)
        A = 1.0 + (uSq / 16384.0) * (
            4096.0 + uSq * (-768.0 + uSq * (320.0 - 175.0 * uSq))
        )
        B = (uSq / 1024.0) * (256.0 + uSq * (-128.0 + uSq * (74.0 - 47.0 * uSq)))
        deltaSigma = (
            B
            * sinSigma
            * (
                cos2SigmaM
                + (B / 4.0)
                * (
                    cosSigma * (-1.0 + 2.0 * cos2SigmaM * cos2SigmaM)
                    - (B / 6.0)
                    * cos2SigmaM
                    * (-3.0 + 4.0 * sinSigma * sinSigma)
                    * (-3.0 + 4.0 * cos2SigmaM * cos2SigmaM)
                )
            )
        )
        return WGS84_B_M * A * (sigma - deltaSigma)

    def sagnac_shift_ps(self, lat_deg: float, lon_span_deg: float) -> int:
        phi = math.radians(lat_deg)
        denom = 1.0 - WGS84_E2 * (math.sin(phi) ** 2)
        N_phi = WGS84_A_M / math.sqrt(denom)
        r_parallel = N_phi * math.cos(phi)
        sector_frac = (lon_span_deg % 360.0) / 360.0
        area_proj = math.pi * (r_parallel**2) * sector_frac
        dt_sec = (4.0 * area_proj * OMEGA_EARTH_RAD_S) / (C_MPS**2)
        return int(round(dt_sec * SCALE_12))

    def golden_delimiter_tick(self, k: int, circuit_ps: int = T_EQ_PS, tail_ps: int = 0) -> int:
        phi_pow = SCALE_18
        for _ in range(k + 1):
            phi_pow = (phi_pow * PHI_FIXED_18) // SCALE_18
        base_tick = (circuit_ps * SCALE_18) // (2 * phi_pow)
        return (base_tick + tail_ps) % circuit_ps

    def project_tick(self, tick_ps: int, direction: str = "eastbound") -> Dict[str, Any]:
        sagnac_offset = SAGNAC_EQ_PS if direction == "eastbound" else -SAGNAC_EQ_PS
        effective_tick = (tick_ps + sagnac_offset) % T_EQ_PS

        ring_projections: Dict[str, Any] = {}
        for m in self.moduli:
            r = effective_tick % m
            is_coprime = math.gcd(r, m) == 1
            octave_aligned = (effective_tick % 6) in (0, 2, 3, 4)
            ring_projections[str(m)] = {
                "modulus": m,
                "totient": euler_totient(m),
                "residue": r,
                "classification": "PRIVATE_COPRIME" if is_coprime else "STANDARD_HARMONIC",
                "coprime": is_coprime,
                "octave_bridge_aligned": octave_aligned,
                "virtual_port_offset": 9000 + (m * 100) + r,
            }

        crt_canonical_addr = effective_tick % self.crt_modulus
        active_proj = ring_projections.get(str(self.active_m)) or {
            "modulus": self.active_m,
            "totient": euler_totient(self.active_m),
            "residue": effective_tick % self.active_m,
            "classification": "PRIVATE_COPRIME"
            if math.gcd(effective_tick % self.active_m, self.active_m) == 1
            else "STANDARD_HARMONIC",
            "coprime": math.gcd(effective_tick % self.active_m, self.active_m) == 1,
            "octave_bridge_aligned": (effective_tick % 6) in (0, 2, 3, 4),
            "virtual_port_offset": 9000 + (self.active_m * 100) + (effective_tick % self.active_m),
        }

        return {
            "raw_tick_ps": tick_ps,
            "direction": direction,
            "sagnac_offset_ps": sagnac_offset,
            "effective_tick_ps": effective_tick,
            "equatorial_phase_num": effective_tick,
            "equatorial_phase_den": T_EQ_PS,
            "active_modulus": self.active_m,
            "active_ring": active_proj,
            "crt_modulus": self.crt_modulus,
            "crt_canonical_slot": crt_canonical_addr,
            "parallel_rings": ring_projections,
        }

    def map_geodesic_arc(
        self, lat1: float, lon1: float, lat2: float, lon2: float
    ) -> Dict[str, Any]:
        dist_m = self.vincenty_geodesic_m(lat1, lon1, lat2, lon2)
        tau_ps = int(math.floor((dist_m * SCALE_12) / C_MPS))
        mid_lat = (lat1 + lat2) / 2.0
        lon_span = (lon2 - lon1) % 360.0
        sagnac_ps = self.sagnac_shift_ps(mid_lat, lon_span)
        east_proj = self.project_tick(tau_ps, direction="eastbound")
        west_proj = self.project_tick(tau_ps, direction="westbound")
        delimiters = [
            {
                "k": k,
                "tick_ps": self.golden_delimiter_tick(k, T_EQ_PS),
                "crt_slot": self.golden_delimiter_tick(k, T_EQ_PS) % self.crt_modulus,
            }
            for k in range(8)
        ]
        return {
            "origin": {"lat": lat1, "lon": lon1},
            "destination": {"lat": lat2, "lon": lon2},
            "geodesic_distance_m": round(dist_m, 6),
            "base_propagation_ps": tau_ps,
            "local_sagnac_shift_ps": sagnac_ps,
            "eastbound": east_proj,
            "westbound": west_proj,
            "golden_angle_delimiters": delimiters,
        }


class BridgeState:
    def __init__(self, vhd_root: str = "./vhd_mount"):
        self.lock = threading.Lock()
        self.engine = WGS84PicosecondEngine(moduli=[6, 7, 11], active_m=6)
        self.vhd_root = os.path.abspath(vhd_root)
        self.last_receipt: Optional[str] = None
        self.receipt_ledger: List[Dict[str, Any]] = []
        self.httpfs_tree: Dict[str, bytes] = {}
        self._init_vhd_and_httpfs()

    def _record_receipt(self, stage: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        meta = {
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "version": 1,
            "stage": stage,
        }
        receipt = generate_sha256_receipt(
            payload=payload,
            metadata=meta,
            previous_receipt=self.last_receipt,
        )
        self.last_receipt = receipt["sha256_receipt"]
        self.receipt_ledger.append(receipt)
        return receipt

    def _init_vhd_and_httpfs(self) -> None:
        os.makedirs(os.path.join(self.vhd_root, "httpfs", "geodesic"), exist_ok=True)
        os.makedirs(os.path.join(self.vhd_root, "httpfs", "rings"), exist_ok=True)
        os.makedirs(os.path.join(self.vhd_root, "httpfs", "receipts"), exist_ok=True)
        self.refresh_httpfs_table()

    def refresh_httpfs_table(self) -> Dict[str, Any]:
        sample_delimiters = [
            {
                "k": k,
                "tick_ps": self.engine.golden_delimiter_tick(k, T_EQ_PS),
                "crt_slot": self.engine.golden_delimiter_tick(k, T_EQ_PS) % self.engine.crt_modulus,
            }
            for k in range(12)
        ]
        table_doc = {
            "title": "Pure M.E.T.H.A.M.A.T.I.C.S. — WGS-84 Picosecond Geodesic & CRT Table",
            "constants": {
                "c_mps": C_MPS,
                "T_eq_ps": T_EQ_PS,
                "T_merid_ps": T_MERID_PS,
                "sagnac_eq_ps": SAGNAC_EQ_PS,
                "phi_fixed_18": PHI_FIXED_18,
            },
            "ring_config": {
                "active_m": self.engine.active_m,
                "parallel_moduli": self.engine.moduli,
                "crt_modulus": self.engine.crt_modulus,
            },
            "golden_angle_delimiters": sample_delimiters,
        }
        raw_table = canonical_serialize(table_doc).encode("utf-8")
        self.httpfs_tree["/httpfs/geodesic/wgs84_pico_table.json"] = raw_table
        for m in self.engine.moduli:
            ring_map = {
                "modulus": m,
                "totient": euler_totient(m),
                "slots": [
                    {
                        "residue": r,
                        "coprime": math.gcd(r, m) == 1,
                        "classification": "PRIVATE_COPRIME" if math.gcd(r, m) == 1 else "STANDARD_HARMONIC",
                        "virtual_port": 9000 + (m * 100) + r,
                    }
                    for r in range(m)
                ],
            }
            self.httpfs_tree[f"/httpfs/rings/ring_M{m}.json"] = canonical_serialize(
                ring_map
            ).encode("utf-8")
        receipt = self._record_receipt("httpfs_table_sync", table_doc)
        self.httpfs_tree["/httpfs/receipts/latest_receipt.json"] = canonical_serialize(
            receipt
        ).encode("utf-8")
        for rel_path, content in self.httpfs_tree.items():
            disk_path = os.path.join(self.vhd_root, rel_path.lstrip("/"))
            os.makedirs(os.path.dirname(disk_path), exist_ok=True)
            with open(disk_path, "wb") as f:
                f.write(content)
        return receipt


class GeodesicBridgeHTTPHandler(BaseHTTPRequestHandler):
    state: BridgeState = None  # type: ignore

    def log_message(self, format: str, *args: Any) -> None:
        return

    def _send_json(self, status: int, data: Any) -> None:
        body = json.dumps(data, indent=2, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-SHA256-Receipt", self.state.last_receipt or "")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)
        with self.state.lock:
            if path in ("/health", "/"):
                self._send_json(
                    200,
                    {
                        "status": "ONLINE",
                        "bind": "0.0.0.0:8785",
                        "active_m": self.state.engine.active_m,
                        "parallel_moduli": self.state.engine.moduli,
                        "crt_modulus": self.state.engine.crt_modulus,
                        "latest_sha256_receipt": self.state.last_receipt,
                        "httpfs_files": sorted(self.state.httpfs_tree.keys()),
                    },
                )
            elif path == "/pico/tick":
                tick_ps = int(qs.get("t", [str(time.time_ns() * 1000)])[0])
                direction = qs.get("dir", ["eastbound"])[0]
                proj = self.state.engine.project_tick(tick_ps, direction=direction)
                receipt = self.state._record_receipt("pico_tick_projection", proj)
                self._send_json(200, receipt)
            elif path == "/pico/geodesic":
                lat1 = float(qs.get("lat1", ["34.7465"])[0])
                lon1 = float(qs.get("lon1", ["-92.2896"])[0])
                lat2 = float(qs.get("lat2", ["35.6762"])[0])
                lon2 = float(qs.get("lon2", ["139.6503"])[0])
                arc = self.state.engine.map_geodesic_arc(lat1, lon1, lat2, lon2)
                receipt = self.state._record_receipt("geodesic_arc_mapping", arc)
                self._send_json(200, receipt)
            elif path in ("/httpfs", "/httpfs/"):
                self._send_json(
                    200,
                    {
                        "mount": "/httpfs/",
                        "vhd_root": self.state.vhd_root,
                        "entries": sorted(self.state.httpfs_tree.keys()),
                    },
                )
            elif path in self.state.httpfs_tree:
                raw = self.state.httpfs_tree[path]
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("X-SHA256-Receipt", self.state.last_receipt or "")
                self.end_headers()
                self.wfile.write(raw)
            else:
                self._send_json(404, {"error": "Not Found", "path": path})

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        content_len = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(content_len).decode("utf-8") if content_len > 0 else "{}"
        payload = json.loads(raw_body) if raw_body.strip() else {}
        with self.state.lock:
            if parsed.path == "/ring/select":
                moduli = payload.get("moduli", self.state.engine.moduli)
                active_m = payload.get("active_m", self.state.engine.active_m)
                self.state.engine.set_moduli(moduli=moduli, active_m=active_m)
                receipt = self.state.refresh_httpfs_table()
                self._send_json(200, receipt)
            else:
                self._send_json(404, {"error": "Unsupported POST endpoint", "path": parsed.path})


class OctaveSocketBridgeHandler(socketserver.BaseRequestHandler):
    state: BridgeState = None  # type: ignore

    def handle(self) -> None:
        now_ps = time.time_ns() * 1000
        with self.state.lock:
            proj = self.state.engine.project_tick(now_ps, direction="eastbound")
            receipt = self.state._record_receipt("socket_bridge_handshake", proj)
            banner = (
                canonical_serialize(
                    {
                        "bridge": "WGS84_PICO_CRT_SOCKET",
                        "active_m": proj["active_modulus"],
                        "classification": proj["active_ring"]["classification"],
                        "crt_slot": proj["crt_canonical_slot"],
                        "sha256_receipt": receipt["sha256_receipt"],
                    }
                ).encode("utf-8")
                + b"\n"
            )
            self.request.sendall(banner)


class ThreadedTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True


def run_bridge(
    host: str = "0.0.0.0",
    http_port: int = 8785,
    socket_port: int = 8786,
    vhd_root: str = "./vhd_mount",
) -> None:
    state = BridgeState(vhd_root=vhd_root)
    GeodesicBridgeHTTPHandler.state = state
    OctaveSocketBridgeHandler.state = state
    http_server = ThreadingHTTPServer((host, http_port), GeodesicBridgeHTTPHandler)
    tcp_server = ThreadedTCPServer((host, socket_port), OctaveSocketBridgeHandler)
    tcp_thread = threading.Thread(target=tcp_server.serve_forever, daemon=True)
    tcp_thread.start()
    print(
        json.dumps(
            {
                "status": "ACTIVE",
                "http_control_and_httpfs": f"http://{host}:{http_port}/httpfs/",
                "octave_socket_bridge": f"tcp://{host}:{socket_port}",
                "initial_sha256_receipt": state.last_receipt,
            },
            indent=2,
        )
    )
    http_server.serve_forever()


if __name__ == "__main__":
    run_bridge(
        host=os.environ.get("BRIDGE_HOST", "0.0.0.0"),
        http_port=int(os.environ.get("HTTP_PORT", "8785")),
        socket_port=int(os.environ.get("SOCKET_PORT", "8786")),
        vhd_root=os.environ.get("VHD_ROOT", "./vhd_mount"),
    )
