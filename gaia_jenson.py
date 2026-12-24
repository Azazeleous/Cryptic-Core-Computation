#!/usr/bin/env python3
"""GAIA Jenson v0.1: local multimodal, evidence-gated agent console.

Copyright The Architect / Nexus / Cryptic News LLC / Project: The Nexus Generation: GaiaSSoul
Run: python3 gaia_jenson.py   (Python 3.9+, no dependencies)
Configure: GAIA_MODELS='[{"name":"vision","url":"http://127.0.0.1:8080/v1/chat/completions","model":"my-vision-model","modalities":["text","image"]}]'
"""
import base64
import hashlib
import html
import json
import os
import pathlib
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = pathlib.Path(os.environ.get("GAIA_DATA", str(pathlib.Path.home() / "gaia-jenson"))).expanduser()
ROOT.mkdir(parents=True, exist_ok=True)
LEDGER = ROOT / "ledger.jsonl"
LOCK = threading.Lock()
MAX_REQUEST = 12 * 1024 * 1024
CONFIG = json.loads(os.environ.get("GAIA_MODELS", "[]"))
if not isinstance(CONFIG, list):
    raise SystemExit("GAIA_MODELS must be a JSON array")
for entry in CONFIG:
    p = urllib.parse.urlparse(entry.get("url", ""))
    if p.scheme != "http" or p.hostname not in ("localhost", "127.0.0.1", "::1") or p.path != "/v1/chat/completions":
        raise SystemExit("Only local HTTP /v1/chat/completions endpoints are accepted")
    if not entry.get("name") or not entry.get("model") or not set(entry.get("modalities", [])) <= {"text", "image", "audio"}:
        raise SystemExit("Each model needs name, model and valid modalities")
FAIL = {}

def record(event):
    with LOCK:
        previous = "0" * 64
        if LEDGER.exists():
            with LEDGER.open("rb") as f:
                for line in f:
                    if line.strip():
                        previous = json.loads(line)["hash"]
        event = {"id": str(uuid.uuid4()), "time": time.time(), "previous": previous, **event}
        canonical = json.dumps(event, sort_keys=True, separators=(",", ":"))
        event["hash"] = hashlib.sha256(canonical.encode()).hexdigest()
        with LEDGER.open("a", encoding="utf-8") as f:
            f.write(json.dumps(event, sort_keys=True) + "\n")
        return event["hash"]

def verify_ledger():
    previous = "0" * 64
    for n, line in enumerate(LEDGER.read_text().splitlines() if LEDGER.exists() else [], 1):
        event = json.loads(line)
        digest = event.pop("hash")
        if event["previous"] != previous or hashlib.sha256(json.dumps(event, sort_keys=True, separators=(",", ":")).encode()).hexdigest() != digest:
            return {"ok": False, "line": n}
        previous = digest
    return {"ok": True, "records": n if LEDGER.exists() else 0, "head": previous}

def multimodal_content(req):
    text = str(req.get("text", "")).strip()
    asset = req.get("asset")
    if not text and not asset:
        raise ValueError("Provide text or an image/audio attachment")
    parts = [{"type": "text", "text": text or "Describe the attachment."}]
    kind = "text"
    if asset:
        mime = asset.get("mime", "")
        kind = "image" if mime in ("image/png", "image/jpeg", "image/webp") else "audio" if mime in ("audio/wav", "audio/mpeg", "audio/mp3") else ""
        if not kind:
            raise ValueError("Unsupported attachment MIME type")
        raw = base64.b64decode(asset.get("base64", ""), validate=True)
        if not raw or len(raw) > 8 * 1024 * 1024:
            raise ValueError("Attachment must be 1 byte to 8 MiB")
        data_url = "data:" + mime + ";base64," + base64.b64encode(raw).decode()
        parts.append({"type": "image_url", "image_url": {"url": data_url}} if kind == "image" else {"type": "input_audio", "input_audio": {"data": base64.b64encode(raw).decode(), "format": "wav" if mime == "audio/wav" else "mp3"}})
    return parts, kind

def ask(req):
    parts, kind = multimodal_content(req)
    lane = req.get("lane", "general")
    if lane not in ("general", "financial-acquisition"):
        raise ValueError("Unknown lane")
    instruction = ("You are AI Jenson, a virtual compute-node assistant governed by ADAM. "
        "Distinguish observed facts from inference; cite source material supplied by the user. "
        "No claims of external action without execution evidence. "
        "For acquisition work, extract diligence questions, evidence gaps, arithmetic to verify, and a review-ready next action. "
        "Never initiate purchases, transfers, binding offers, account changes, or outreach.")
    candidates = [c for c in CONFIG if kind in c.get("modalities", [])]
    if not candidates:
        return {"status": "blocked", "reason": "No configured local model supports " + kind, "required": kind, "ledger": record({"type": "blocked", "lane": lane, "modality": kind})}
    errors = []
    for c in candidates:
        if FAIL.get(c["name"], 0) > time.time():
            continue
        payload = {"model": c["model"], "messages": [{"role": "system", "content": instruction}, {"role": "user", "content": parts}], "stream": False, "temperature": 0}
        try:
            request = urllib.request.Request(c["url"], data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(request, timeout=40) as response:
                result = json.load(response)
            answer = result["choices"][0]["message"]["content"]
            if isinstance(answer, list):
                answer = "\n".join(str(p.get("text", "")) for p in answer if isinstance(p, dict))
            if not isinstance(answer, str) or not answer.strip():
                raise ValueError("Empty model answer")
            digest = hashlib.sha256(json.dumps(req, sort_keys=True).encode()).hexdigest()
            head = record({"type": "completion", "lane": lane, "modality": kind, "model": c["name"], "input_sha256": digest, "output_sha256": hashlib.sha256(answer.encode()).hexdigest(), "evidence": "live-model-response"})
            return {"status": "complete", "answer": answer, "model": c["name"], "ledger": head}
        except (urllib.error.URLError, ValueError, KeyError, IndexError, TimeoutError) as exc:
            FAIL[c["name"]] = time.time() + 30
            errors.append({"model": c["name"], "error": str(exc)[:180]})
    head = record({"type": "failed", "lane": lane, "modality": kind, "errors": errors})
    return {"status": "failed", "errors": errors, "ledger": head}

PAGE = '''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>GAIA · AI Jenson</title>
<style>body{background:#080e19;color:#eaf4fa;font:16px system-ui;margin:0;padding:2rem;max-width:900px}h1{color:#83e4dc}textarea,select,button,input{font:inherit;background:#17283a;color:white;border:1px solid #468d91;border-radius:7px;padding:.7rem}textarea{width:95%;height:120px}button{cursor:pointer}section{margin:1rem 0}pre{white-space:pre-wrap;background:#101c2a;padding:1rem;border-radius:8px}.muted{color:#a9baca}</style>
<h1>GAIA / AI Jenson</h1><p class="muted">Virtual Jetson identity · local model routing · ADAM evidence ledger</p>
<section><select id="lane"><option value="general">General research</option><option value="financial-acquisition">Financial acquisition review</option></select></section>
<section><textarea id="text" placeholder="Task, document excerpt, or question"></textarea></section>
<section><input id="asset" type="file" accept="image/png,image/jpeg,image/webp,audio/wav,audio/mpeg,.mp3"> <button id="go">Run</button> <button id="check">Verify ledger</button></section>
<pre id="out" role="status">Ready. Configure a local model endpoint to run inference.</pre>
<script>const out=document.querySelector('#out');document.querySelector('#go').onclick=async()=>{out.textContent='Running…';let asset=null,f=document.querySelector('#asset').files[0];if(f){let data=await new Promise((resolve,reject)=>{let r=new FileReader;r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f)});asset={mime:f.type||'audio/mpeg',base64:data.split(',')[1]}};try{let r=await fetch('/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:document.querySelector('#text').value,lane:document.querySelector('#lane').value,asset})});out.textContent=JSON.stringify(await r.json(),null,2)}catch(e){out.textContent=String(e)}};document.querySelector('#check').onclick=async()=>out.textContent=JSON.stringify(await (await fetch('/ledger/verify')).json(),null,2)</script></html>'''

class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, value):
        body = json.dumps(value).encode()
        self.send_response(status); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if self.path == "/ledger/verify":
            return self.send_json(200, verify_ledger())
        if self.path == "/health":
            return self.send_json(200, {"status": "ready" if CONFIG else "unconfigured", "models": [{"name": c["name"], "modalities": c["modalities"]} for c in CONFIG], "ledger": verify_ledger()})
        if self.path != "/":
            return self.send_json(404, {"error": "not found"})
        body = PAGE.encode(); self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_POST(self):
        if self.path != "/ask":
            return self.send_json(404, {"error": "not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_REQUEST:
                raise ValueError("Request size out of range")
            req = json.loads(self.rfile.read(length))
            if not isinstance(req, dict):
                raise ValueError("Expected JSON object")
            self.send_json(200, ask(req))
        except (ValueError, json.JSONDecodeError) as exc:
            self.send_json(400, {"error": str(exc)})

if __name__ == "__main__":
    port = int(os.environ.get("GAIA_PORT", "8765"))
    print("GAIA Jenson listening on http://127.0.0.1:" + str(port), flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
