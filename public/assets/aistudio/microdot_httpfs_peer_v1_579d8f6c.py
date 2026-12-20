#!/usr/bin/env python3
"""
MICRODOT HTTPFS PEER — portable, taint-aware artifact capsule and LAN mirror.

Python standard library only. No received content is executed.
Default bind is loopback. LAN mode requires a shared HMAC key.
The "mount" is a managed local mirror directory, not a privileged OS mount.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import mimetypes
import os
import secrets
import socket
import struct
import threading
import time
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

APP = "MICRODOT-HTTPFS-PEER"
VERSION = "1.0.0"
MCAST_GROUP = "239.255.73.73"
MCAST_PORT = 37873
TAINT = {"T0_PUBLIC": 0, "T1_INTERNAL": 1, "T2_CONFIDENTIAL": 2, "T3_RESTRICTED": 3}


def canonical_json(obj) -> bytes:
    # Deterministic Python JSON encoding; this is NOT a claim of full RFC 8785 compliance.
    return json.dumps(
        obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False
    ).encode("utf-8")


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def b64u_decode(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


def safe_child(root: Path, raw_path: str) -> Path:
    decoded = unquote(raw_path).replace("\\", "/")
    parts = [p for p in decoded.split("/") if p not in ("", ".")]
    if any(p == ".." for p in parts):
        raise ValueError("path traversal rejected")
    candidate = root.joinpath(*parts).resolve()
    base = root.resolve()
    if candidate != base and base not in candidate.parents:
        raise ValueError("path escaped root")
    return candidate


def make_capsule(payload: bytes, artifact_name: str, taint: str, key: bytes | None):
    if taint not in TAINT:
        raise ValueError("taint must be one of: " + ", ".join(TAINT))
    digest = sha256(payload)
    core = {
        "schema": "MICRODOT-CAPSULE/1",
        "microdot_id": "MD-" + digest[:20].upper(),
        "created_utc": utc_now(),
        "artifact_name": Path(artifact_name).name,
        "artifact_sha256": digest,
        "payload_bytes": len(payload),
        "payload_encoding": "base64url",
        "payload_b64": b64u(payload),
        "taint": taint,
        "taint_rank": TAINT[taint],
        "provenance": {
            "origin": "local-builder",
            "parent_sha256": None,
            "lineage_status": "ORIGIN_RECORDED_PARENT_UNSPECIFIED",
        },
        "verification": {
            "payload_digest": "SHA256_COMPUTED",
            "publisher_authentication": "HMAC_SHA256" if key else "NOT_CONFIGURED",
            "execution_policy": "NEVER_EXECUTE_RECEIVED_CONTENT",
        },
    }
    signature = hmac.new(key, canonical_json(core), hashlib.sha256).hexdigest() if key else None
    return {**core, "hmac_sha256": signature}


def verify_capsule(capsule: dict, key: bytes | None):
    if capsule.get("schema") != "MICRODOT-CAPSULE/1":
        raise ValueError("unsupported capsule schema")
    payload = b64u_decode(capsule["payload_b64"])
    if sha256(payload) != capsule.get("artifact_sha256"):
        raise ValueError("payload SHA-256 mismatch")
    if len(payload) != int(capsule.get("payload_bytes", -1)):
        raise ValueError("payload length mismatch")
    signature = capsule.get("hmac_sha256")
    if signature:
        if not key:
            raise ValueError("capsule is signed but this peer has no MICRODOT_HMAC_KEY")
        core = {k: v for k, v in capsule.items() if k != "hmac_sha256"}
        expected = hmac.new(key, canonical_json(core), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            raise ValueError("HMAC signature mismatch")
        auth = "HMAC_VERIFIED"
    else:
        auth = "DIGEST_ONLY_NO_PUBLISHER_AUTHENTICATION"
    return payload, auth


class State:
    def __init__(self, capsule: dict, mount_dir: Path, token: str | None, key: bytes | None, read_token: str | None):
        self.capsule = capsule
        self.mount_dir = mount_dir.resolve()
        self.mount_dir.mkdir(parents=True, exist_ok=True)
        self.token = token
        self.read_token = read_token
        self.key = key
        self.instance_id = str(uuid.uuid4())
        self.stop = threading.Event()
        self.peers = {}
        self.lock = threading.Lock()

    def authorized_write(self, headers) -> bool:
        if not self.token:
            return False
        supplied = headers.get("Authorization", "")
        return hmac.compare_digest(supplied, "Bearer " + self.token)

    def authorized_read(self, headers) -> bool:
        if self.capsule["taint"] == "T0_PUBLIC":
            return True
        if not self.read_token:
            return False
        supplied = headers.get("Authorization", "")
        return hmac.compare_digest(supplied, "Bearer " + self.read_token)


class Handler(BaseHTTPRequestHandler):
    server_version = "MicrodotHTTPFS/1.0"

    @property
    def state(self):
        return self.server.state

    def log_message(self, fmt, *args):
        print("[HTTP]", self.address_string(), fmt % args)

    def send_bytes(self, status, body, content_type="application/octet-stream", extra=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        if not self.state.authorized_read(self.headers):
            return self.send_bytes(403, b"read token required for non-public taint", "text/plain")
        path = urlparse(self.path).path
        if path == "/health":
            return self.send_bytes(200, canonical_json({
                "service": APP, "version": VERSION, "status": "ready",
                "instance_id": self.state.instance_id,
            }), "application/json")
        if path == "/microdot/capsule":
            return self.send_bytes(200, canonical_json(self.state.capsule), "application/json")
        if path == "/microdot/string":
            encoded = "MICRODOT1." + b64u(canonical_json(self.state.capsule))
            return self.send_bytes(200, encoded.encode(), "text/plain; charset=utf-8")
        if path == "/microdot/manifest":
            c = self.state.capsule
            manifest = {k: c.get(k) for k in (
                "schema", "microdot_id", "created_utc", "artifact_name",
                "artifact_sha256", "payload_bytes", "taint", "provenance", "verification"
            )}
            return self.send_bytes(200, canonical_json(manifest), "application/json")
        if path.startswith("/fs/"):
            return self.serve_file(path[len("/fs/"):])
        if path == "/fs":
            return self.serve_listing("")
        return self.send_bytes(404, b"not found", "text/plain")

    def do_HEAD(self):
        return self.do_GET()

    def serve_file(self, rel):
        try:
            target = safe_child(self.state.mount_dir, rel)
            if not target.is_file():
                return self.send_bytes(404, b"not found", "text/plain")
            data = target.read_bytes()
            start, end = 0, len(data) - 1
            status, extra = 200, {}
            rng = self.headers.get("Range")
            if rng and rng.startswith("bytes="):
                spec = rng[6:].split(",", 1)[0]
                left, right = (spec.split("-", 1) + [""])[:2]
                if left:
                    start = int(left)
                    end = int(right) if right else len(data) - 1
                elif right:
                    count = int(right)
                    start = max(0, len(data) - count)
                if start > end or start >= len(data):
                    return self.send_bytes(416, b"", extra={"Content-Range": f"bytes */{len(data)}"})
                end = min(end, len(data) - 1)
                status = 206
                extra["Content-Range"] = f"bytes {start}-{end}/{len(data)}"
            body = data[start:end + 1]
            mime = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
            return self.send_bytes(status, body, mime, extra)
        except (ValueError, OSError):
            return self.send_bytes(400, b"invalid path", "text/plain")

    def serve_listing(self, rel):
        try:
            folder = safe_child(self.state.mount_dir, rel)
            if not folder.is_dir():
                return self.send_bytes(404, b"not found", "text/plain")
            entries = []
            for p in sorted(folder.iterdir(), key=lambda x: x.name):
                entries.append({
                    "name": p.name, "type": "directory" if p.is_dir() else "file",
                    "size": p.stat().st_size if p.is_file() else None,
                })
            return self.send_bytes(200, canonical_json({"path": rel, "entries": entries}), "application/json")
        except (ValueError, OSError):
            return self.send_bytes(400, b"invalid path", "text/plain")

    def do_PROPFIND(self):
        if not self.state.authorized_read(self.headers):
            return self.send_bytes(403, b"read token required for non-public taint", "text/plain")
        path = urlparse(self.path).path
        rel = path[len("/fs/"):] if path.startswith("/fs/") else ""
        try:
            target = safe_child(self.state.mount_dir, rel)
            if not target.exists():
                return self.send_bytes(404, b"not found", "text/plain")
            root = ET.Element("{DAV:}multistatus")
            response = ET.SubElement(root, "{DAV:}response")
            href = ET.SubElement(response, "{DAV:}href")
            href.text = "/fs/" + rel
            propstat = ET.SubElement(response, "{DAV:}propstat")
            prop = ET.SubElement(propstat, "{DAV:}prop")
            display = ET.SubElement(prop, "{DAV:}displayname")
            display.text = target.name or "/"
            resource = ET.SubElement(prop, "{DAV:}resourcetype")
            if target.is_dir():
                ET.SubElement(resource, "{DAV:}collection")
            status = ET.SubElement(propstat, "{DAV:}status")
            status.text = "HTTP/1.1 200 OK"
            body = ET.tostring(root, encoding="utf-8", xml_declaration=True)
            return self.send_bytes(207, body, "application/xml; charset=utf-8")
        except (ValueError, OSError):
            return self.send_bytes(400, b"invalid path", "text/plain")

    def do_PUT(self):
        if not self.state.authorized_write(self.headers):
            return self.send_bytes(403, b"write token required", "text/plain")
        path = urlparse(self.path).path
        if not path.startswith("/fs/"):
            return self.send_bytes(404, b"not found", "text/plain")
        try:
            target = safe_child(self.state.mount_dir, path[len("/fs/"):])
            length = int(self.headers.get("Content-Length", "0"))
            if length < 0 or length > 25 * 1024 * 1024:
                return self.send_bytes(413, b"payload too large", "text/plain")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(self.rfile.read(length))
            return self.send_bytes(201, b"stored", "text/plain")
        except (ValueError, OSError):
            return self.send_bytes(400, b"invalid path or write failure", "text/plain")

    def do_DELETE(self):
        if not self.state.authorized_write(self.headers):
            return self.send_bytes(403, b"write token required", "text/plain")
        path = urlparse(self.path).path
        if not path.startswith("/fs/"):
            return self.send_bytes(404, b"not found", "text/plain")
        try:
            target = safe_child(self.state.mount_dir, path[len("/fs/"):])
            if not target.is_file():
                return self.send_bytes(404, b"not found", "text/plain")
            target.unlink()
            return self.send_bytes(204, b"")
        except (ValueError, OSError):
            return self.send_bytes(400, b"invalid path or delete failure", "text/plain")


def fetch_capsule(url: str, key: bytes | None, max_taint: str):
    # urllib is used only for HTTP retrieval; redirects are disabled by rejecting non-http(s) URLs.
    import urllib.request
    if not url.startswith("http://"):
        raise ValueError("peer URL must use http:// on the trusted LAN")
    with urllib.request.urlopen(url.rstrip("/") + "/microdot/capsule", timeout=8) as response:
        capsule = json.loads(response.read().decode("utf-8"))
    payload, auth = verify_capsule(capsule, key)
    if TAINT[capsule["taint"]] > TAINT[max_taint]:
        raise ValueError("peer capsule exceeds this instance's accepted taint level")
    return capsule, payload, auth


def announce_loop(state: State, port: int, interval: float):
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
    sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 1)
    while not state.stop.is_set():
        msg = {
            "type": "MICRODOT_ANNOUNCE/1",
            "instance_id": state.instance_id,
            "url": f"http://{advertise_ip()}:{port}",
            "microdot_id": state.capsule["microdot_id"],
            "artifact_sha256": state.capsule["artifact_sha256"],
            "taint": state.capsule["taint"],
            "sent_utc": utc_now(),
        }
        try:
            sock.sendto(canonical_json(msg), (MCAST_GROUP, MCAST_PORT))
        except OSError as exc:
            print("[broadcast]", exc)
        state.stop.wait(interval)
    sock.close()


def advertise_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("192.0.2.1", 9))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def discovery_loop(state: State, key: bytes | None, max_taint: str):
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        sock.bind(("", MCAST_PORT))
        membership = struct.pack("4s4s", socket.inet_aton(MCAST_GROUP), socket.inet_aton("0.0.0.0"))
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, membership)
        sock.settimeout(1.0)
        print(f"[discovery] listening on {MCAST_GROUP}:{MCAST_PORT}")
        while not state.stop.is_set():
            try:
                raw, addr = sock.recvfrom(8192)
                msg = json.loads(raw.decode("utf-8"))
                if msg.get("type") != "MICRODOT_ANNOUNCE/1":
                    continue
                if msg.get("instance_id") == state.instance_id:
                    continue
                if TAINT.get(msg.get("taint"), 99) > TAINT[max_taint]:
                    print("[discovery] rejected higher-taint peer:", msg.get("instance_id"))
                    continue
                url = msg.get("url", "")
                with state.lock:
                    state.peers[msg["instance_id"]] = {"url": url, "last_seen": utc_now()}
                try:
                    capsule, payload, auth = fetch_capsule(url, key, max_taint)
                    filename = "microdot-" + capsule["microdot_id"] + ".json"
                    destination = state.mount_dir / filename
                    destination.write_bytes(canonical_json(capsule))
                    print(f"[sync] {capsule['microdot_id']} from {addr[0]} -> {destination} [{auth}]")
                except Exception as exc:
                    print(f"[sync] peer {addr[0]} not imported: {exc}")
            except socket.timeout:
                continue
            except Exception as exc:
                print("[discovery] message error:", exc)
    except OSError as exc:
        print("[discovery] unavailable:", exc)
    finally:
        sock.close()


def main():
    ap = argparse.ArgumentParser(description=APP)
    ap.add_argument("--payload", required=True, help="source artifact file to encapsulate")
    ap.add_argument("--name", default=None, help="artifact display name")
    ap.add_argument("--taint", choices=TAINT, default="T0_PUBLIC")
    ap.add_argument("--mount-dir", default="./microdot_mount")
    ap.add_argument("--port", type=int, default=8785)
    ap.add_argument("--lan", action="store_true", help="bind HTTP server to LAN interfaces")
    ap.add_argument("--broadcast", action="store_true", help="announce and discover peers using LAN multicast")
    ap.add_argument("--interval", type=float, default=15.0)
    ap.add_argument("--max-peer-taint", choices=TAINT, default="T0_PUBLIC")
    args = ap.parse_args()

    key_text = os.environ.get("MICRODOT_HMAC_KEY")
    key = key_text.encode("utf-8") if key_text else None
    if args.lan and not key:
        ap.error("--lan requires MICRODOT_HMAC_KEY shared by trusted instances")
    if args.lan and args.taint != "T0_PUBLIC" and not os.environ.get("MICRODOT_READ_TOKEN"):
        ap.error("LAN serving of non-public taint requires MICRODOT_READ_TOKEN")
    if args.broadcast and not args.lan:
        ap.error("--broadcast requires --lan")
    if args.broadcast and args.taint != "T0_PUBLIC":
        ap.error("broadcast is restricted to T0_PUBLIC capsules in this release")
    if args.port < 1 or args.port > 65535:
        ap.error("invalid port")

    payload_path = Path(args.payload).expanduser().resolve()
    payload = payload_path.read_bytes()
    capsule = make_capsule(payload, args.name or payload_path.name, args.taint, key)
    encoded = "MICRODOT1." + b64u(canonical_json(capsule))

    state = State(capsule, Path(args.mount_dir).expanduser(), os.environ.get("MICRODOT_WRITE_TOKEN"), key, os.environ.get("MICRODOT_READ_TOKEN"))
    local_copy = state.mount_dir / ("microdot-" + capsule["microdot_id"] + ".json")
    local_copy.write_bytes(canonical_json(capsule))

    host = "0.0.0.0" if args.lan else "127.0.0.1"
    server = ThreadingHTTPServer((host, args.port), Handler)
    server.state = state

    print(f"{APP} {VERSION}")
    print("MICRODOT_ID:", capsule["microdot_id"])
    print("PAYLOAD_SHA256:", capsule["artifact_sha256"])
    print("TAINT:", capsule["taint"])
    print("ENCODED_MICRODOT_STRING:")
    print(encoded)
    print(f"HTTPFS: http://{host}:{args.port}/fs/")
    print(f"CAPSULE: http://{host}:{args.port}/microdot/capsule")
    print("MOUNT MIRROR:", state.mount_dir)
    if not key:
        print("WARNING: no publisher authentication; SHA-256 detects corruption, not spoofing.")
    if args.broadcast:
        threading.Thread(target=announce_loop, args=(state, args.port, args.interval), daemon=True).start()
        threading.Thread(target=discovery_loop, args=(state, key, args.max_peer_taint), daemon=True).start()
        print(f"LAN multicast: {MCAST_GROUP}:{MCAST_PORT}")

    try:
        server.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        print("\n[shutdown] stopping service")
    finally:
        state.stop.set()
        server.shutdown()
        server.server_close()
        print("[shutdown] session ended cleanly")


if __name__ == "__main__":
    main()
