#!/usr/bin/env bash
# ==============================================================================
# [SS][Æ][TDOC-SYNAPSE-TERMINAL-0002]
# SYNAPSE Terminal v0.2.0 — ROSE Repository / Evidence-First
# ==============================================================================
set -euo pipefail
DEST="${1:-$HOME/SYNAPSE}"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js >=20 is required. No packages will be downloaded by this bootstrap." >&2
  exit 2
fi
MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$MAJOR" -lt 20 ]; then
  echo "Node.js >=20 required; found $(node --version)." >&2
  exit 2
fi
mkdir -p "$DEST"
cd "$DEST"
cat > "package.json" <<'SYNAPSE_7AE45AD102EAB3'
{
  "name": "synapse-terminal",
  "version": "0.2.0",
  "private": true,
  "type": "module",
  "description": "SYNAPSE terminal with ROSE content-addressed code repository, evidence ledger, remedy resolver and ANATOMIA graph.",
  "scripts": {
    "start": "node src/server.mjs",
    "repo": "node bin/synapse.mjs"
  },
  "engines": {
    "node": ">=20"
  }
}
SYNAPSE_7AE45AD102EAB3
mkdir -p "config"
cat > "config/default.json" <<'SYNAPSE_F07C42814E0913'
{
  "host": "127.0.0.1",
  "port": 8787,
  "workspace": ".",
  "jobConcurrency": 1,
  "maxOutputBytes": 1048576,
  "maxApiArtifactBytes": 10485760
}
SYNAPSE_F07C42814E0913
cat > ".gitignore" <<'SYNAPSE_BC37D034BAD564'
node_modules/
.synapse/
*.log
.DS_Store
SYNAPSE_BC37D034BAD564
mkdir -p "src/lib"
cat > "src/lib/auth.mjs" <<'SYNAPSE_E19AF916753DC9'
import { mkdir, readFile, writeFile, chmod } from "node:fs/promises";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { dirname } from "node:path";

export async function ensureToken(tokenPath) {
  if (process.env.SYNAPSE_TOKEN) return process.env.SYNAPSE_TOKEN.trim();
  try { return (await readFile(tokenPath, "utf8")).trim(); } catch {}
  await mkdir(dirname(tokenPath), { recursive: true });
  const token = randomBytes(32).toString("base64url");
  await writeFile(tokenPath, token + "\n", { mode: 0o600 });
  try { await chmod(tokenPath, 0o600); } catch {}
  return token;
}

export function tokenMatches(expected, candidate) {
  if (!expected || !candidate) return false;
  const a = Buffer.from(expected), b = Buffer.from(candidate);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function bearer(req) {
  const h = req.headers.authorization || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}
SYNAPSE_E19AF916753DC9
mkdir -p "src/lib"
cat > "src/lib/ledger.mjs" <<'SYNAPSE_8FE48524778DB3'
import { mkdir, appendFile, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname } from "node:path";

function canonical(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  return "{" + Object.keys(v).sort().map(k => JSON.stringify(k)+":"+canonical(v[k])).join(",") + "}";
}

export class EvidenceLedger {
  constructor(path) { this.path = path; this.head = "GENESIS"; }
  async init() {
    await mkdir(dirname(this.path), { recursive: true });
    try {
      const rows = (await readFile(this.path,"utf8")).trim().split("\n").filter(Boolean);
      if (rows.length) this.head = JSON.parse(rows.at(-1)).hash || "GENESIS";
    } catch {}
  }
  async append(type, payload) {
    const entry = { ts:new Date().toISOString(), type, prevHash:this.head, payload };
    const hash = createHash("sha256").update(canonical(entry)).digest("hex");
    const row = { ...entry, hash };
    await appendFile(this.path, JSON.stringify(row)+"\n");
    this.head = hash;
    return row;
  }
  async tail(limit=100) {
    try {
      return (await readFile(this.path,"utf8")).trim().split("\n").filter(Boolean)
        .slice(-limit).map(x=>JSON.parse(x));
    } catch { return []; }
  }
}
SYNAPSE_8FE48524778DB3
mkdir -p "src/lib"
cat > "src/lib/graph.mjs" <<'SYNAPSE_CF8722C49CBFE7'
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

export class AnatomiaGraph {
  constructor(path) { this.path=path; this.data={nodes:[],edges:[]}; }
  async init() {
    await mkdir(dirname(this.path), {recursive:true});
    try { this.data=JSON.parse(await readFile(this.path,"utf8")); } catch {}
  }
  async save() {
    const tmp=this.path+".tmp";
    await writeFile(tmp,JSON.stringify(this.data,null,2));
    await rename(tmp,this.path);
  }
  async addNode(node) {
    const out={id:node.id||randomUUID(),type:node.type||"artifact",label:node.label||"unnamed",meta:node.meta||{},createdAt:new Date().toISOString()};
    this.data.nodes.push(out); await this.save(); return out;
  }
  async addEdge(edge) {
    const out={id:edge.id||randomUUID(),from:edge.from,to:edge.to,relation:edge.relation||"related_to",meta:edge.meta||{},createdAt:new Date().toISOString()};
    this.data.edges.push(out); await this.save(); return out;
  }
}
SYNAPSE_CF8722C49CBFE7
mkdir -p "src/lib"
cat > "src/lib/rose.mjs" <<'SYNAPSE_3857EFC0F51E37'
// ROSE = Repository Object Storage Engine.
// It is a local content-addressed store. "rose://" is a project URI scheme, not quantum hardware.

import { mkdir, readFile, writeFile, readdir, stat, copyFile, chmod } from "node:fs/promises";
import { createHash, randomUUID, pbkdf2Sync, randomBytes, createCipheriv } from "node:crypto";
import { dirname, basename, join, resolve, extname } from "node:path";

const sha256 = b => createHash("sha256").update(b).digest("hex");

function mimeFromName(name="artifact.bin") {
  const x=extname(name).toLowerCase();
  return ({
    ".js":"text/javascript;charset=utf-8",".mjs":"text/javascript;charset=utf-8",
    ".ts":"text/plain;charset=utf-8",".json":"application/json;charset=utf-8",
    ".md":"text/markdown;charset=utf-8",".txt":"text/plain;charset=utf-8",
    ".html":"text/html;charset=utf-8",".css":"text/css;charset=utf-8",
    ".sh":"text/x-shellscript;charset=utf-8",".py":"text/x-python;charset=utf-8",
    ".wasm":"application/wasm",".zip":"application/zip",".png":"image/png",
    ".jpg":"image/jpeg",".jpeg":"image/jpeg"
  })[x] || "application/octet-stream";
}

export class RoseStore {
  constructor(root, ledger=null) {
    this.root=root; this.ledger=ledger;
    this.objects=join(root,"objects","sha256");
    this.manifests=join(root,"manifests");
    this.aliasPath=join(root,"aliases.json");
    this.attest=join(root,"attestations");
    this.aliases={};
  }

  async init() {
    await Promise.all([this.objects,this.manifests,this.attest].map(p=>mkdir(p,{recursive:true})));
    try { this.aliases=JSON.parse(await readFile(this.aliasPath,"utf8")); } catch { this.aliases={}; await this.saveAliases(); }
  }

  async saveAliases() {
    await writeFile(this.aliasPath, JSON.stringify(this.aliases,null,2));
  }

  objectPath(hash) {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error("invalid sha256");
    return join(this.objects,hash.slice(0,2),hash.slice(2));
  }

  async putBuffer({name,data,mediaType,mode=0o644,dependencies=[],parents=[],source={type:"local"},entrypoint=null,tags=[]}) {
    if (!Buffer.isBuffer(data)) data=Buffer.from(data);
    const hash=sha256(data);
    const obj=this.objectPath(hash);
    await mkdir(dirname(obj),{recursive:true});
    try { await stat(obj); } catch { await writeFile(obj,data,{mode:0o444}); try{await chmod(obj,0o444)}catch{} }

    const previous=this.aliases[name] || null;
    const manifest={
      schema:"rose.manifest.v1",
      id:randomUUID(),
      name,
      object:`rose://sha256/${hash}`,
      sha256:hash,
      size:data.length,
      mediaType:mediaType||mimeFromName(name),
      mode,
      entrypoint,
      dependencies,
      parents:[...new Set([...(parents||[]), ...(previous?[previous]:[])])],
      source,
      tags,
      state:"CANDIDATE",
      createdAt:new Date().toISOString()
    };
    const mp=join(this.manifests,`${manifest.id}.json`);
    await writeFile(mp,JSON.stringify(manifest,null,2));
    this.aliases[name]=`rose://manifest/${manifest.id}`;
    await this.saveAliases();
    if(this.ledger) await this.ledger.append("rose.object.put",{name,sha256:hash,size:data.length,manifestId:manifest.id,previous});
    return manifest;
  }

  async putFile(path, opts={}) {
    const data=await readFile(path);
    return this.putBuffer({name:opts.name||basename(path),data,mediaType:opts.mediaType||mimeFromName(path),mode:opts.mode||0o644,dependencies:opts.dependencies||[],parents:opts.parents||[],source:opts.source||{type:"file",path:resolve(path)},entrypoint:opts.entrypoint||null,tags:opts.tags||[]});
  }

  async getManifestById(id) {
    if(!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("invalid manifest id");
    return JSON.parse(await readFile(join(this.manifests,`${id}.json`),"utf8"));
  }

  async resolve(ref) {
    if(!ref) throw new Error("empty ROSE ref");
    if(ref.startsWith("rose://name/")) {
      const name=decodeURIComponent(ref.slice("rose://name/".length));
      const mref=this.aliases[name];
      if(!mref) throw new Error(`unknown alias: ${name}`);
      return this.resolve(mref);
    }
    if(ref.startsWith("rose://manifest/")) {
      return this.getManifestById(ref.slice("rose://manifest/".length));
    }
    if(ref.startsWith("rose://sha256/")) {
      const hash=ref.slice("rose://sha256/".length);
      const p=this.objectPath(hash);
      const b=await readFile(p);
      if(sha256(b)!==hash) throw new Error("ROSE object hash mismatch");
      return {schema:"rose.object.v1",name:hash,object:ref,sha256:hash,size:b.length,mediaType:"application/octet-stream",mode:0o444,dependencies:[]};
    }
    throw new Error("unsupported ROSE ref");
  }

  async bytes(ref) {
    const m=await this.resolve(ref);
    const b=await readFile(this.objectPath(m.sha256));
    if(sha256(b)!==m.sha256) throw new Error("ROSE integrity failure");
    return {manifest:m,bytes:b};
  }

  async materialize(ref,dest) {
    const {manifest,bytes}=await this.bytes(ref);
    await mkdir(dirname(dest),{recursive:true});
    await writeFile(dest,bytes,{mode:manifest.mode||0o644});
    try{await chmod(dest,manifest.mode||0o644)}catch{}
    return manifest;
  }

  async list() {
    const names=Object.keys(this.aliases).sort();
    const out=[];
    for(const name of names) {
      try { out.push(await this.resolve(`rose://name/${encodeURIComponent(name)}`)); } catch {}
    }
    return out;
  }

  async tree(ref, seen=new Set()) {
    const m=await this.resolve(ref);
    if(seen.has(m.sha256)) return {...m,cycle:true,children:[]};
    seen.add(m.sha256);
    const children=[];
    for(const d of (m.dependencies||[])) {
      try { children.push(await this.tree(d,seen)); }
      catch(e){ children.push({ref:d,error:e.message,children:[]}); }
    }
    return {...m,children};
  }

  async attestState(ref,state,evidence={}) {
    const m=await this.resolve(ref);
    const row={ts:new Date().toISOString(),ref:`rose://sha256/${m.sha256}`,manifestId:m.id||null,state,evidence};
    await writeFile(join(this.attest,`${m.sha256}-${Date.now()}.json`),JSON.stringify(row,null,2));
    if(this.ledger) await this.ledger.append("rose.attestation",row);
    return row;
  }

  async dataUrl(ref) {
    const {manifest,bytes}=await this.bytes(ref);
    return `data:${manifest.mediaType||"application/octet-stream"};base64,${bytes.toString("base64")}`;
  }

  async lockedHtml(ref,passphrase) {
    if(!passphrase) throw new Error("passphrase required");
    const {manifest,bytes}=await this.bytes(ref);
    const salt=randomBytes(16), iv=randomBytes(12);
    const key=pbkdf2Sync(Buffer.from(passphrase),salt,250000,32,"sha256");
    const cipher=createCipheriv("aes-256-gcm",key,iv);
    const ct=Buffer.concat([cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);
    const payload={
      name:manifest.name,mediaType:manifest.mediaType,sha256:manifest.sha256,
      salt:salt.toString("base64"),iv:iv.toString("base64"),ciphertext:ct.toString("base64"),iterations:250000
    };
    return `<!doctype html><meta charset="utf-8"><title>ROSE Lock — ${escapeHtml(manifest.name)}</title>
<style>body{background:#02050a;color:#dbe7f0;font:14px ui-monospace,monospace;max-width:760px;margin:8vh auto;padding:24px}button,input{background:#050b13;color:#fff;border:1px solid #1d4750;padding:10px;border-radius:8px}input{width:70%}pre{white-space:pre-wrap;color:#7fead6}</style>
<h2>Ⓖ ROSE LOCK</h2><p>${escapeHtml(manifest.name)}<br><small>sha256 ${manifest.sha256}</small></p><input id=p type=password placeholder="Passphrase"><button id=u>UNLOCK</button><pre id=s>Encrypted payload embedded. Nothing executes automatically.</pre>
<script>
const P=${JSON.stringify(payload)};
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
document.querySelector("#u").onclick=async()=>{
 try{
  const raw=new TextEncoder().encode(document.querySelector("#p").value);
  const km=await crypto.subtle.importKey("raw",raw,"PBKDF2",false,["deriveKey"]);
  const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:b64(P.salt),iterations:P.iterations,hash:"SHA-256"},km,{name:"AES-GCM",length:256},false,["decrypt"]);
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64(P.iv)},key,b64(P.ciphertext));
  const blob=new Blob([plain],{type:P.mediaType});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=P.name;a.click();
  document.querySelector("#s").textContent="UNLOCKED: downloaded locally.";
 }catch(e){document.querySelector("#s").textContent="Unlock failed: "+e.message}
};
</script>`;
  }
}

function escapeHtml(s=""){return s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
SYNAPSE_3857EFC0F51E37
mkdir -p "src/lib"
cat > "src/lib/queue.mjs" <<'SYNAPSE_0BAD61522F0439'
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";

export class HamiltonianQueue {
  constructor({concurrency=1,maxOutputBytes=1048576,ledger}) {
    this.concurrency=concurrency; this.maxOutputBytes=maxOutputBytes; this.ledger=ledger;
    this.pending=[]; this.running=new Map(); this.completed=new Map();
  }
  submit(spec) {
    const job={
      id:randomUUID(),label:spec.label||spec.command||spec.exec||"job",
      command:spec.command||null,exec:spec.exec||null,args:spec.args||[],
      cwd:spec.cwd,priority:Number(spec.priority||0),sourceRefs:spec.sourceRefs||[],
      createdAt:new Date().toISOString(),state:"QUEUED"
    };
    this.pending.push(job);
    this.pending.sort((a,b)=>b.priority-a.priority||a.createdAt.localeCompare(b.createdAt));
    queueMicrotask(()=>this.pump());
    return job;
  }
  stats(){return{queued:this.pending.length,running:this.running.size,completed:this.completed.size}}
  get(id){return this.running.get(id)||this.completed.get(id)||this.pending.find(j=>j.id===id)||null}
  async pump(){while(this.running.size<this.concurrency&&this.pending.length){const j=this.pending.shift();this.running.set(j.id,j);this.execute(j)}}
  async execute(job){
    job.state="RUNNING";job.startedAt=new Date().toISOString();
    let stdout="",stderr="",truncated=false;
    let cmd,args;
    if(job.exec){cmd=job.exec;args=job.args||[]}
    else if(process.platform==="win32"){cmd="powershell.exe";args=["-NoLogo","-NoProfile","-Command",job.command]}
    else{cmd=process.env.SHELL||"/bin/bash";args=["-lc",job.command]}
    const child=spawn(cmd,args,{cwd:job.cwd,env:process.env,stdio:["ignore","pipe","pipe"]});
    const add=(k,c)=>{const s=c.toString(),cur=stdout.length+stderr.length;if(cur>=this.maxOutputBytes){truncated=true;return}const room=this.maxOutputBytes-cur;k==="stdout"?stdout+=s.slice(0,room):stderr+=s.slice(0,room);if(s.length>room)truncated=true};
    child.stdout.on("data",c=>add("stdout",c)); child.stderr.on("data",c=>add("stderr",c));
    child.on("error",async e=>{job.state="FAILED";job.error=e.message;job.finishedAt=new Date().toISOString();this.running.delete(job.id);this.completed.set(job.id,job);job.receipt=await this.ledger.append("job.failed",{jobId:job.id,label:job.label,error:e.message,sourceRefs:job.sourceRefs});this.pump()});
    child.on("close",async(code,signal)=>{job.exitCode=code;job.signal=signal;job.stdout=stdout;job.stderr=stderr;job.truncated=truncated;job.state=code===0?"VERIFIED":"FAILED";job.finishedAt=new Date().toISOString();this.running.delete(job.id);this.completed.set(job.id,job);job.receipt=await this.ledger.append(code===0?"job.verified":"job.failed",{jobId:job.id,label:job.label,command:job.command,exec:job.exec,args:job.args,cwd:job.cwd,exitCode:code,signal,stdout,stderr,truncated,sourceRefs:job.sourceRefs});this.pump()});
  }
}
SYNAPSE_0BAD61522F0439
mkdir -p "src/lib"
cat > "src/lib/ws-lite.mjs" <<'SYNAPSE_527F1133CC3033'
// Minimal RFC6455 text/binary server for local SYNAPSE terminal transport.
// No external WebSocket dependency.

import { createHash, randomBytes } from "node:crypto";

export function acceptWebSocket(req,socket,head,onConnection){
  const key=req.headers["sec-websocket-key"];
  if(!key){socket.destroy();return}
  const accept=createHash("sha1").update(key+"258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "+accept+"\r\n\r\n");
  const ws=new LiteWS(socket);
  if(head?.length) ws.feed(head);
  onConnection(ws);
}

class LiteWS{
  constructor(socket){
    this.socket=socket;this.buffer=Buffer.alloc(0);this.onmessage=null;this.onclose=null;
    socket.on("data",d=>this.feed(d));socket.on("close",()=>this.onclose?.());socket.on("error",()=>this.onclose?.());
  }
  feed(data){
    this.buffer=Buffer.concat([this.buffer,data]);
    while(true){
      if(this.buffer.length<2)return;
      const b0=this.buffer[0],b1=this.buffer[1],opcode=b0&0x0f,masked=!!(b1&0x80);
      let len=b1&0x7f,off=2;
      if(len===126){if(this.buffer.length<4)return;len=this.buffer.readUInt16BE(2);off=4}
      else if(len===127){if(this.buffer.length<10)return;const n=this.buffer.readBigUInt64BE(2);if(n>BigInt(Number.MAX_SAFE_INTEGER)){this.close();return}len=Number(n);off=10}
      const maskLen=masked?4:0;if(this.buffer.length<off+maskLen+len)return;
      let payload=this.buffer.subarray(off+maskLen,off+maskLen+len);
      if(masked){const mask=this.buffer.subarray(off,off+4);const out=Buffer.alloc(len);for(let i=0;i<len;i++)out[i]=payload[i]^mask[i%4];payload=out}
      this.buffer=this.buffer.subarray(off+maskLen+len);
      if(opcode===0x8){this.close();return}
      if(opcode===0x9){this.sendFrame(payload,0xA);continue}
      if(opcode===0x1||opcode===0x2)this.onmessage?.(payload,opcode);
    }
  }
  send(data){const b=Buffer.isBuffer(data)?data:Buffer.from(String(data));this.sendFrame(b,Buffer.isBuffer(data)?0x2:0x1)}
  sendFrame(payload,opcode){
    if(this.socket.destroyed)return;
    let hdr;if(payload.length<126){hdr=Buffer.from([0x80|opcode,payload.length])}
    else if(payload.length<65536){hdr=Buffer.alloc(4);hdr[0]=0x80|opcode;hdr[1]=126;hdr.writeUInt16BE(payload.length,2)}
    else{hdr=Buffer.alloc(10);hdr[0]=0x80|opcode;hdr[1]=127;hdr.writeBigUInt64BE(BigInt(payload.length),2)}
    this.socket.write(Buffer.concat([hdr,payload]));
  }
  close(){try{this.sendFrame(Buffer.alloc(0),0x8)}catch{};try{this.socket.end()}catch{}}
}
SYNAPSE_527F1133CC3033
mkdir -p "code-seed"
cat > "code-seed/runtime-probe.mjs" <<'SYNAPSE_B5AF72EBAEA32E'
#!/usr/bin/env node
import os from "node:os";
const snapshot = {
  timestamp: new Date().toISOString(),
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  hostname: os.hostname(),
  cpus: os.cpus().length,
  memory: { total: os.totalmem(), free: os.freemem() },
  cwd: process.cwd()
};
process.stdout.write(JSON.stringify(snapshot, null, 2) + "\n");
SYNAPSE_B5AF72EBAEA32E
mkdir -p "src"
cat > "src/server.mjs" <<'SYNAPSE_2215B5BF8EA9FF'
// [TDOC-SYNAPSE-TERMINAL-0002]
// SYNAPSE v0.2.0 — ROSE Repository + Evidence-First Remedy Resolver

import { createServer } from "node:http";
import { readFile, readdir, mkdir, stat } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import { resolve, dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { URL } from "node:url";

import { ensureToken, bearer, tokenMatches } from "./lib/auth.mjs";
import { EvidenceLedger } from "./lib/ledger.mjs";
import { AnatomiaGraph } from "./lib/graph.mjs";
import { RoseStore } from "./lib/rose.mjs";
import { HamiltonianQueue } from "./lib/queue.mjs";
import { acceptWebSocket } from "./lib/ws-lite.mjs";

const here=dirname(fileURLToPath(import.meta.url)), root=resolve(here,"..");
const config=JSON.parse(await readFile(join(root,"config/default.json"),"utf8"));
const workspace=resolve(process.env.SYNAPSE_WORKSPACE||config.workspace||root);
const synapseDir=join(root,".synapse");
await mkdir(synapseDir,{recursive:true});
const tokenPath=join(synapseDir,"token"), token=await ensureToken(tokenPath);

const ledger=new EvidenceLedger(join(synapseDir,"ledger.jsonl")); await ledger.init();
const graph=new AnatomiaGraph(join(synapseDir,"anatomia.json")); await graph.init();
const rose=new RoseStore(join(synapseDir,"rose"),ledger); await rose.init();
const queue=new HamiltonianQueue({concurrency:Number(process.env.SYNAPSE_CONCURRENCY||config.jobConcurrency||1),maxOutputBytes:Number(config.maxOutputBytes||1048576),ledger});

function cmdExists(name){
  const out=process.platform==="win32"
    ? spawnSync("where",[name],{stdio:"ignore"})
    : spawnSync("/bin/sh",["-lc",`command -v ${JSON.stringify(name)}`],{stdio:"ignore"});
  return out.status===0;
}

async function seedRose(){
  const dir=join(root,"code-seed");
  for(const name of await readdir(dir)){
    if(rose.aliases[name]) continue;
    const path=join(dir,name); const st=await stat(path); if(!st.isFile()) continue;
    const manifest=await rose.putFile(path,{name,entrypoint:name.endsWith(".mjs")?{runtime:"node"}:null,tags:["seed","synapse-core"],source:{type:"bundled-seed",path:`code-seed/${name}`}});
    await graph.addNode({id:`rose:${manifest.sha256}`,type:"code",label:name,meta:{ref:manifest.object,manifestId:manifest.id}});
  }
}
await seedRose();

const staticTypes={".html":"text/html;charset=utf-8",".js":"text/javascript;charset=utf-8",".css":"text/css;charset=utf-8",".json":"application/json;charset=utf-8"};
function ext(p){const i=p.lastIndexOf(".");return i>=0?p.slice(i):""}
function send(res,status,body,type="application/json;charset=utf-8"){
  res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  res.end(Buffer.isBuffer(body)?body:(typeof body==="string"?body:JSON.stringify(body,null,2)));
}
async function bodyJson(req,max=Number(config.maxApiArtifactBytes||10485760)){
  const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>max)throw new Error("request too large");chunks.push(c)}
  if(!chunks.length)return{};return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function authorized(req){return tokenMatches(token,bearer(req))}
function safePublic(pathname){
  const rel=pathname==="/"?"index.html":pathname.replace(/^\/+/,"");
  const p=resolve(join(root,"public",rel)); const pub=resolve(join(root,"public"));
  return p.startsWith(pub)?p:null;
}

async function loadRemedies(){
  const dir=join(root,"remedies"),out=[];
  for(const n of (await readdir(dir)).filter(x=>x.endsWith(".json"))){try{out.push(JSON.parse(await readFile(join(dir,n),"utf8")))}catch{}}
  return out;
}

async function prepareStage(stage,remedyId){
  if(stage.ref){
    const manifest=await rose.resolve(stage.ref);
    const runtimeDir=join(synapseDir,"runtime",`${Date.now()}-${manifest.sha256.slice(0,12)}`);
    await mkdir(runtimeDir,{recursive:true});
    const dest=join(runtimeDir,manifest.name||"artifact");
    await rose.materialize(stage.ref,dest);
    const sourceRef=`rose://sha256/${manifest.sha256}`;
    if(stage.interpreter==="node" || manifest.entrypoint?.runtime==="node"){
      return {exec:process.execPath,args:[dest,...(stage.args||[])],cwd:workspace,sourceRefs:[sourceRef],label:`${remedyId}:${stage.name}`};
    }
    if(stage.interpreter==="python"){
      return {exec:"python3",args:[dest,...(stage.args||[])],cwd:workspace,sourceRefs:[sourceRef],label:`${remedyId}:${stage.name}`};
    }
    return {command:process.platform==="win32"?`& ${JSON.stringify(dest)}`:`${JSON.stringify(dest)}`,cwd:workspace,sourceRefs:[sourceRef],label:`${remedyId}:${stage.name}`};
  }
  return {command:stage.command,cwd:workspace,sourceRefs:[],label:`${remedyId}:${stage.name}`};
}

const server=createServer(async(req,res)=>{
  try{
    const u=new URL(req.url,"http://localhost");
    if(u.pathname.startsWith("/api/")){
      if(!authorized(req))return send(res,401,{error:"unauthorized"});

      if(req.method==="GET"&&u.pathname==="/api/status"){
        let tailscale=null;
        if(cmdExists("tailscale")){const r=spawnSync("tailscale",["status","--json"],{encoding:"utf8",timeout:4000});if(r.status===0){try{tailscale=JSON.parse(r.stdout)}catch{}}}
        return send(res,200,{name:"SYNAPSE",version:"0.2.0",mode:"EVIDENCE_FIRST",platform:process.platform,arch:process.arch,node:process.version,pid:process.pid,workspace,queue:queue.stats(),ledgerHead:ledger.head,graph:{nodes:graph.data.nodes.length,edges:graph.data.edges.length},rose:{aliases:Object.keys(rose.aliases).length},capabilities:{terminal:"LIVE",roseRepository:"LIVE",dataUrl:"LIVE",lockedArtifactPage:"LIVE",ledger:"LIVE",anatomiaGraph:"LIVE",hamiltonianQueue:"LIVE",remedyResolver:"LIVE",tailscaleProbe:cmdExists("tailscale")?"LIVE":"UNAVAILABLE",geminiCli:cmdExists("gemini")?"LIVE":"UNAVAILABLE",omniAudioBridge:"UNAVAILABLE",secureFsMount:"UNAVAILABLE",oauthGateway:"UNAVAILABLE"},tailscale});
      }

      if(req.method==="GET"&&u.pathname==="/api/ledger/tail")return send(res,200,await ledger.tail(Math.min(Number(u.searchParams.get("limit")||100),500)));
      if(req.method==="GET"&&u.pathname==="/api/graph")return send(res,200,graph.data);
      if(req.method==="POST"&&u.pathname==="/api/graph/node"){const b=await bodyJson(req);const n=await graph.addNode(b);await ledger.append("graph.node.created",n);return send(res,201,n)}
      if(req.method==="POST"&&u.pathname==="/api/graph/edge"){const b=await bodyJson(req);const e=await graph.addEdge(b);await ledger.append("graph.edge.created",e);return send(res,201,e)}

      if(req.method==="GET"&&u.pathname==="/api/rose")return send(res,200,await rose.list());
      if(req.method==="POST"&&u.pathname==="/api/rose/put-text"){
        const b=await bodyJson(req);
        if(!b.name||typeof b.text!=="string")return send(res,400,{error:"name and text required"});
        const m=await rose.putBuffer({name:b.name,data:Buffer.from(b.text,"utf8"),mediaType:b.mediaType||undefined,dependencies:b.dependencies||[],parents:b.parents||[],entrypoint:b.entrypoint||null,tags:b.tags||[],source:{type:"terminal-ui"}});
        await graph.addNode({id:`rose:${m.sha256}`,type:"code",label:m.name,meta:{ref:m.object,manifestId:m.id}});
        return send(res,201,m);
      }
      if(req.method==="GET"&&u.pathname.startsWith("/api/rose/tree/")){
        const name=decodeURIComponent(u.pathname.slice("/api/rose/tree/".length));
        return send(res,200,await rose.tree(`rose://name/${encodeURIComponent(name)}`));
      }
      if(req.method==="GET"&&u.pathname.startsWith("/api/rose/data-url/")){
        const name=decodeURIComponent(u.pathname.slice("/api/rose/data-url/".length));
        return send(res,200,{name,url:await rose.dataUrl(`rose://name/${encodeURIComponent(name)}`)});
      }
      if(req.method==="GET"&&u.pathname.startsWith("/api/rose/object/")){
        const hash=u.pathname.slice("/api/rose/object/".length);const {manifest,bytes}=await rose.bytes(`rose://sha256/${hash}`);
        res.writeHead(200,{"Content-Type":manifest.mediaType||"application/octet-stream","Content-Length":bytes.length,"X-ROSE-SHA256":hash,"Cache-Control":"immutable"});
        return res.end(bytes);
      }

      if(req.method==="GET"&&u.pathname==="/api/remedies")return send(res,200,await loadRemedies());
      if(req.method==="POST"&&u.pathname.startsWith("/api/remedies/")&&u.pathname.endsWith("/run")){
        const id=u.pathname.split("/")[3],all=await loadRemedies(),rem=all.find(x=>x.id===id);if(!rem)return send(res,404,{error:"remedy not found"});
        const b=await bodyJson(req);const jobs=[];
        for(let i=0;i<(rem.stages||[]).length;i++){const spec=await prepareStage(rem.stages[i],rem.id);jobs.push(queue.submit({...spec,priority:Number(b.priority||0)+((rem.stages.length-i)/1000)}))}
        await ledger.append("remedy.queued",{remedy:rem.id,jobs:jobs.map(j=>j.id),declaredSources:rem.sources||[]});
        return send(res,202,{remedy:rem.id,jobs});
      }

      if(req.method==="POST"&&u.pathname==="/api/jobs"){
        const b=await bodyJson(req);const command=String(b.command||"").trim();if(!command)return send(res,400,{error:"command required"});
        const job=queue.submit({command,cwd:resolve(b.cwd||workspace),priority:b.priority||0,label:b.label||command});
        await ledger.append("job.queued",{jobId:job.id,command:job.command,cwd:job.cwd,priority:job.priority});return send(res,202,job);
      }
      if(req.method==="GET"&&u.pathname.startsWith("/api/jobs/")){
        const j=queue.get(u.pathname.slice("/api/jobs/".length));return j?send(res,200,j):send(res,404,{error:"not found"});
      }

      if(req.method==="POST"&&u.pathname==="/api/ai/gemini"){
        if(!cmdExists("gemini"))return send(res,503,{error:"Gemini CLI unavailable"});
        const b=await bodyJson(req);const prompt=String(b.prompt||"").trim();if(!prompt)return send(res,400,{error:"prompt required"});
        const job=queue.submit({exec:"gemini",args:["-p",prompt],cwd:workspace,priority:Number(b.priority||0),label:"gemini-cli"});
        await ledger.append("gemini.queued",{jobId:job.id});return send(res,202,job);
      }

      return send(res,404,{error:"api route not found"});
    }

    const p=safePublic(u.pathname);if(!p)return send(res,403,"forbidden","text/plain");
    try{const b=await readFile(p);return send(res,200,b,staticTypes[ext(p)]||"application/octet-stream")}catch{return send(res,404,"not found","text/plain")}
  }catch(e){return send(res,500,{error:e.message})}
});

server.on("upgrade",(req,socket,head)=>{
  const u=new URL(req.url,"http://localhost");
  if(u.pathname!=="/ws/terminal"||!tokenMatches(token,u.searchParams.get("token")||"")){socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");socket.destroy();return}
  acceptWebSocket(req,socket,head,async ws=>{
    const shell=process.platform==="win32"?"powershell.exe":(process.env.SHELL||"/bin/bash");
    let cmd=shell,args=process.platform==="win32"?["-NoLogo"]:[ "-i" ];
    if(process.platform!=="win32"&&cmdExists("script")){cmd="script";args=["-qfec",`${shell} -i`,"/dev/null"]}
    const child=spawn(cmd,args,{cwd:workspace,env:process.env,stdio:["pipe","pipe","pipe"]});
    const session=await ledger.append("terminal.open",{pid:child.pid,shell:cmd,workspace});
    child.stdout.on("data",d=>ws.send(d));child.stderr.on("data",d=>ws.send(d));ws.onmessage=d=>child.stdin.writable&&child.stdin.write(d);ws.onclose=()=>{try{child.kill()}catch{}};
    child.on("close",async(code,signal)=>{await ledger.append("terminal.close",{sessionHash:session.hash,pid:child.pid,code,signal});ws.close()});
  });
});

const host=process.env.SYNAPSE_HOST||config.host||"127.0.0.1",port=Number(process.env.SYNAPSE_PORT||config.port||8787);
server.listen(port,host,async()=>{
  await ledger.append("synapse.start",{host,port,pid:process.pid,workspace,version:"0.2.0"});
  console.log(`\nSYNAPSE v0.2.0 — ROSE Repository online`);
  console.log(`URL: http://${host}:${port}`);
  console.log(`Workspace: ${workspace}`);
  console.log(`Capability token: ${token}`);
  console.log(`Token file: ${tokenPath}\n`);
});
SYNAPSE_2215B5BF8EA9FF
mkdir -p "remedies"
cat > "remedies/repository-runtime-probe.json" <<'SYNAPSE_A94E0D77E15EDE'
{
  "id": "repository-runtime-probe",
  "title": "ROSE Runtime Probe",
  "description": "Materialize a content-addressed repository artifact, execute it with Node, and ledger the pinned source hash.",
  "sources": ["rose://name/runtime-probe.mjs"],
  "stages": [
    {
      "name": "observe",
      "ref": "rose://name/runtime-probe.mjs",
      "interpreter": "node"
    }
  ]
}
SYNAPSE_A94E0D77E15EDE
mkdir -p "remedies"
cat > "remedies/mesh-observe.json" <<'SYNAPSE_8DD15E83023A76'
{
  "id": "mesh-observe",
  "title": "Mesh Observation",
  "description": "Inspect Tailscale state when available. Does not mutate configuration.",
  "stages": [
    {
      "name": "observe",
      "command": "tailscale status --json || tailscale status || echo TAILSCALE_UNAVAILABLE"
    }
  ]
}
SYNAPSE_8DD15E83023A76
mkdir -p "bin"
cat > "bin/synapse.mjs" <<'SYNAPSE_9A944A67AE7265'
#!/usr/bin/env node
// SYNAPSE local CLI for ROSE. No network is required.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { RoseStore } from "../src/lib/rose.mjs";
import { EvidenceLedger } from "../src/lib/ledger.mjs";

const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,".."),syn=join(root,".synapse");
await mkdir(syn,{recursive:true});
const ledger=new EvidenceLedger(join(syn,"ledger.jsonl"));await ledger.init();
const rose=new RoseStore(join(syn,"rose"),ledger);await rose.init();

const [cmd,...args]=process.argv.slice(2);
const usage=()=>console.log(`SYNAPSE ROSE CLI

repo add <path> [name]              ingest code/binary as immutable object
repo list                           list current aliases
repo show <name>                    print manifest
repo tree <name>                    dependency tree
repo data-url <name>                print self-contained data URL
repo lock-page <name> <out.html>    encrypted self-contained unlock page
                                    passphrase comes from SYNAPSE_LOCK_PASSPHRASE

ROSE references:
  rose://name/<alias>
  rose://manifest/<uuid>
  rose://sha256/<digest>
`);

if(cmd!=="repo"){usage();process.exit(cmd?2:0)}
const sub=args.shift();

if(sub==="add"){
  const path=args.shift();if(!path)throw new Error("path required");
  const name=args.shift();const m=await rose.putFile(resolve(path),{name:name||undefined,tags:["cli-ingest"]});console.log(JSON.stringify(m,null,2));
}else if(sub==="list"){
  for(const m of await rose.list())console.log(`${m.name}\t${m.sha256}\t${m.size}\t${m.state}`);
}else if(sub==="show"){
  const name=args.shift();console.log(JSON.stringify(await rose.resolve(`rose://name/${encodeURIComponent(name)}`),null,2));
}else if(sub==="tree"){
  const name=args.shift();console.log(JSON.stringify(await rose.tree(`rose://name/${encodeURIComponent(name)}`),null,2));
}else if(sub==="data-url"){
  const name=args.shift();console.log(await rose.dataUrl(`rose://name/${encodeURIComponent(name)}`));
}else if(sub==="lock-page"){
  const name=args.shift(),out=args.shift(),pass=process.env.SYNAPSE_LOCK_PASSPHRASE;
  if(!name||!out)throw new Error("name and output path required");
  if(!pass)throw new Error("set SYNAPSE_LOCK_PASSPHRASE");
  const html=await rose.lockedHtml(`rose://name/${encodeURIComponent(name)}`,pass);
  await writeFile(resolve(out),html,{mode:0o600});console.log(resolve(out));
}else{usage();process.exit(2)}
SYNAPSE_9A944A67AE7265
mkdir -p "public"
cat > "public/index.html" <<'SYNAPSE_C2CC24BC9001B1'
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SYNAPSE v0.2.0 // ROSE</title><link rel="stylesheet" href="/style.css"></head>
<body><canvas id="graph-bg"></canvas><header><div><b>Ⓖ SYNAPSE</b><span class="tag">v0.2.0</span><span class="tag rose">ROSE</span><span id="live" class="tag muted">LOCKED</span></div><div id="stats">offline</div></header>
<main>
<section class="panel unlock"><div class="title">CAPABILITY LOCK</div><div class="row"><input id="token" type="password" placeholder="Local token printed by server"><button id="connect">CONNECT</button></div></section>
<section class="panel terminal-panel"><div class="title">LIVE TERMINAL</div><div id="terminal" tabindex="0"></div><div class="term-input"><span>ARCHITECT@SYNAPSE $</span><input id="term-input" autocomplete="off" placeholder="type a command and press Enter"></div></section>
<section class="grid">
<div class="panel"><div class="title">ROSE // CODE REPOSITORY</div><div class="row"><input id="artifact-name" placeholder="artifact name e.g. tool.mjs"><button id="put-artifact">STORE</button></div><textarea id="artifact-text" placeholder="Paste source/configuration text. Stored by SHA-256; aliases point to immutable manifests."></textarea><div id="rose-list"></div></div>
<div class="panel"><div class="title">REMEDY CARDS // PINNED SOURCES</div><div id="remedies"></div><pre id="job-out">No remedy executed.</pre></div>
<div class="panel"><div class="title">ANATOMIA // FLOW TREE</div><pre id="graph-info">nodes 0 / edges 0</pre><div class="row"><input id="node-label" placeholder="graph node"><button id="add-node">ADD</button></div><canvas id="mini-graph"></canvas></div>
<div class="panel"><div class="title">EVIDENCE LEDGER</div><pre id="ledger"></pre></div>
</section></main><script src="/app.js"></script></body></html>
SYNAPSE_C2CC24BC9001B1
mkdir -p "public"
cat > "public/style.css" <<'SYNAPSE_46467272678C3D'
:root{--bg:#02050a;--panel:rgba(6,12,22,.9);--line:rgba(0,255,209,.22);--cyan:#00ffd1;--gold:#ffd700;--rose:#ff4fa3;--muted:#728096}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:#dbe7f0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;min-height:100%}#graph-bg{position:fixed;inset:0;width:100%;height:100%;z-index:0;opacity:.28}header,main{position:relative;z-index:1}header{height:54px;padding:0 18px;display:flex;align-items:center;justify-content:space-between;background:rgba(1,4,9,.9);border-bottom:1px solid var(--line);backdrop-filter:blur(12px)}.tag{font-size:10px;border:1px solid var(--line);padding:3px 7px;border-radius:999px;color:var(--cyan);margin-left:8px}.tag.rose{color:var(--rose);border-color:rgba(255,79,163,.4)}.tag.muted{color:var(--muted)}
main{max-width:1500px;margin:auto;padding:16px}.panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px;box-shadow:0 12px 45px rgba(0,0,0,.28);backdrop-filter:blur(9px)}.unlock{margin-bottom:14px}.terminal-panel{height:50vh}.title{font-size:11px;letter-spacing:.14em;color:var(--cyan);font-weight:800;margin-bottom:10px}.row{display:flex;gap:8px}input,textarea,button{background:#03070d;color:#dbe7f0;border:1px solid #1f3040;border-radius:8px;padding:9px;font:inherit}input,textarea{width:100%}textarea{min-height:95px;resize:vertical}button{color:var(--cyan);border-color:var(--line);cursor:pointer;font-weight:800}button:hover{background:rgba(0,255,209,.08)}
#terminal{height:calc(100% - 72px);overflow:auto;background:rgba(0,0,0,.46);padding:10px;border:1px solid #142331;border-radius:8px;white-space:pre-wrap;word-break:break-word;font-size:13px}.term-input{display:flex;gap:9px;align-items:center;margin-top:8px}.term-input span{color:var(--cyan);font-size:11px;white-space:nowrap}.term-input input{padding:7px}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:14px}pre{white-space:pre-wrap;word-break:break-word;max-height:220px;overflow:auto;background:rgba(0,0,0,.35);padding:10px;border-radius:8px;font-size:11px}.remedy,.artifact{padding:10px;border:1px solid #192736;border-radius:9px;margin-top:8px}.artifact b{color:var(--rose)}.artifact code{font-size:9px;color:#8eb9c0}.remedy small,.artifact small{display:block;color:var(--muted);margin:4px 0 8px}#rose-list{max-height:320px;overflow:auto}#mini-graph{width:100%;height:190px;background:rgba(0,0,0,.28);border-radius:8px}
@media(max-width:800px){.grid{grid-template-columns:1fr}.terminal-panel{height:58vh}header{font-size:11px}}
SYNAPSE_46467272678C3D
mkdir -p "public"
cat > "public/app.js" <<'SYNAPSE_2E26CFED750976'
let token=localStorage.getItem("synapse_token")||"",ws=null;const $=s=>document.querySelector(s);$("#token").value=token;
function out(s){const el=$("#terminal");el.textContent+=s;el.scrollTop=el.scrollHeight}
async function api(path,opts={}){const h={...(opts.headers||{}),Authorization:`Bearer ${token}`};if(opts.body&&!h["Content-Type"])h["Content-Type"]="application/json";const r=await fetch(path,{...opts,headers:h});const b=await r.json().catch(()=>({}));if(!r.ok)throw new Error(b.error||String(r.status));return b}
function connectTerminal(){if(ws)try{ws.close()}catch{};const proto=location.protocol==="https:"?"wss":"ws";ws=new WebSocket(`${proto}://${location.host}/ws/terminal?token=${encodeURIComponent(token)}`);ws.binaryType="arraybuffer";ws.onopen=()=>{$("#live").textContent="LIVE";$("#live").classList.remove("muted");out("\n[SYNAPSE] shell attached.\n")};ws.onmessage=e=>out(typeof e.data==="string"?e.data:new TextDecoder().decode(e.data));ws.onclose=()=>{$("#live").textContent="LOCKED";$("#live").classList.add("muted")}}
$("#term-input").addEventListener("keydown",e=>{if(e.key==="Enter"&&ws?.readyState===1){ws.send($("#term-input").value+"\n");$("#term-input").value=""}});

async function refresh(){
 try{
  const s=await api("/api/status");$("#stats").textContent=`${s.platform}/${s.arch} • ROSE ${s.rose.aliases} • queue ${s.queue.queued}/${s.queue.running} • graph ${s.graph.nodes}/${s.graph.edges}`;
  $("#graph-info").textContent=`ROSE aliases: ${s.rose.aliases}\nnodes: ${s.graph.nodes}\nedges: ${s.graph.edges}\nledger: ${s.ledgerHead.slice(0,16)}…\ngemini: ${s.capabilities.geminiCli}\ntailscale: ${s.capabilities.tailscaleProbe}`;
  const l=await api("/api/ledger/tail?limit=18");$("#ledger").textContent=l.reverse().map(x=>`${x.ts} ${x.type} ${x.hash.slice(0,12)}`).join("\n");
  renderGraph(await api("/api/graph")); await loadRose();
 }catch{}
}
async function loadRose(){const a=await api("/api/rose");$("#rose-list").innerHTML=a.map(m=>`<div class="artifact"><b>${m.name}</b><small>${m.mediaType} • ${m.size} bytes • ${m.state}</small><code>rose://sha256/${m.sha256}</code><div><button data-tree="${encodeURIComponent(m.name)}">TREE</button> <button data-url="${encodeURIComponent(m.name)}">DATA URL</button></div></div>`).join("");document.querySelectorAll("[data-tree]").forEach(b=>b.onclick=async()=>{$("#job-out").textContent=JSON.stringify(await api(`/api/rose/tree/${b.dataset.tree}`),null,2)});document.querySelectorAll("[data-url]").forEach(b=>b.onclick=async()=>{const x=await api(`/api/rose/data-url/${b.dataset.url}`);navigator.clipboard?.writeText(x.url);$("#job-out").textContent=`Data URL copied when clipboard permission allows.\nLength: ${x.url.length}`})}
async function loadRemedies(){const r=await api("/api/remedies");$("#remedies").innerHTML=r.map(x=>`<div class="remedy"><b>${x.title}</b><small>${x.description}</small><code>${(x.sources||[]).join("\n")}</code><br><button data-remedy="${x.id}">RUN VERIFIED SOURCE</button></div>`).join("");document.querySelectorAll("[data-remedy]").forEach(b=>b.onclick=async()=>{const x=await api(`/api/remedies/${b.dataset.remedy}/run`,{method:"POST",body:"{}"});$("#job-out").textContent=JSON.stringify(x,null,2);pollJobs(x.jobs||[])})}
async function pollJobs(js){const ids=js.map(x=>x.id);const t=setInterval(async()=>{const rows=await Promise.all(ids.map(id=>api(`/api/jobs/${id}`)));$("#job-out").textContent=JSON.stringify(rows,null,2);if(rows.every(x=>["VERIFIED","FAILED"].includes(x.state))){clearInterval(t);refresh()}},500)}
$("#connect").onclick=async()=>{token=$("#token").value.trim();localStorage.setItem("synapse_token",token);try{await api("/api/status");connectTerminal();await loadRemedies();await refresh()}catch(e){out(`\n[AUTH] ${e.message}\n`)}};
$("#put-artifact").onclick=async()=>{try{const m=await api("/api/rose/put-text",{method:"POST",body:JSON.stringify({name:$("#artifact-name").value.trim(),text:$("#artifact-text").value,tags:["ui-ingest"]})});$("#job-out").textContent=JSON.stringify(m,null,2);$("#artifact-text").value="";refresh()}catch(e){$("#job-out").textContent=e.message}};
$("#add-node").onclick=async()=>{const label=$("#node-label").value.trim();if(!label)return;await api("/api/graph/node",{method:"POST",body:JSON.stringify({type:"artifact",label})});$("#node-label").value="";refresh()};

function renderGraph(g){const c=$("#mini-graph"),dpr=devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;c.width=w*dpr;c.height=h*dpr;const x=c.getContext("2d");x.scale(dpr,dpr);x.clearRect(0,0,w,h);const n=(g.nodes||[]).slice(-60),p=new Map();n.forEach((v,i)=>{const a=i*2.399963,r=18+7*Math.sqrt(i);p.set(v.id,[w/2+Math.cos(a)*r,h/2+Math.sin(a)*r])});x.strokeStyle="rgba(0,255,209,.17)";for(const e of(g.edges||[])){const a=p.get(e.from),b=p.get(e.to);if(a&&b){x.beginPath();x.moveTo(...a);x.lineTo(...b);x.stroke()}}for(const [id,q]of p){x.beginPath();x.arc(q[0],q[1],3,0,Math.PI*2);x.fillStyle=id.startsWith("rose:")?"#ff4fa3":"#00ffd1";x.fill()}}
function bg(){const c=$("#graph-bg"),x=c.getContext("2d");function f(){const d=devicePixelRatio||1,w=innerWidth,h=innerHeight;c.width=w*d;c.height=h*d;x.scale(d,d);x.clearRect(0,0,w,h);x.strokeStyle="rgba(0,255,209,.05)";for(let i=0;i<w;i+=60){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke()}for(let j=0;j<h;j+=60){x.beginPath();x.moveTo(0,j);x.lineTo(w,j);x.stroke()}}f();addEventListener("resize",f)}bg();
if(token)api("/api/status").then(async()=>{connectTerminal();await loadRemedies();await refresh()}).catch(()=>{});setInterval(refresh,3500);
SYNAPSE_2E26CFED750976
cat > "README.md" <<'SYNAPSE_B335630551682C'
# SYNAPSE Terminal v0.2.0 — ROSE Repository

TDOC: `TDOC-SYNAPSE-TERMINAL-0002`

## What changed

The Remedy Card Engine now has a native code repository behind it.

**ROSE = Repository Object Storage Engine.**

ROSE is a content-addressed store using SHA-256. The project URI `rose://...` is a local addressing convention; it does not claim quantum hardware.

Every artifact is split into:

1. immutable object bytes
2. immutable manifest
3. mutable human-friendly alias
4. optional dependency references
5. separate evidence attestations

This gives remedy cards stable, verifiable source identities.

## No package download at startup

v0.2.0 uses only Node.js built-in modules. There is no `npm install`, CDN, Express, xterm, or WebSocket package requirement.

Node.js >=20 remains the runtime prerequisite.

## ROSE references

```text
rose://name/runtime-probe.mjs
rose://manifest/<uuid>
rose://sha256/<64-hex-digest>
```

A card may use a convenient `rose://name/...` source in its definition. At execution time SYNAPSE resolves it to an immutable SHA-256 object and records that pinned hash in the evidence receipt.

## Local repository CLI

```bash
node bin/synapse.mjs repo add ./my-tool.mjs my-tool.mjs
node bin/synapse.mjs repo list
node bin/synapse.mjs repo show my-tool.mjs
node bin/synapse.mjs repo tree my-tool.mjs
node bin/synapse.mjs repo data-url my-tool.mjs
```

### Encrypted lock page

```bash
SYNAPSE_LOCK_PASSPHRASE='choose-a-strong-passphrase' \
  node bin/synapse.mjs repo lock-page my-tool.mjs my-tool.locked.html
```

The generated HTML embeds **AES-256-GCM ciphertext**, not plaintext. Unlocking occurs locally in the browser using WebCrypto/PBKDF2.

A plain `data:` URL is portability, **not access control**. For confidential artifacts, use a locked page or serve through SYNAPSE authorization.

## Repository layout

```text
.synapse/
├── rose/
│   ├── objects/sha256/      immutable object bytes
│   ├── manifests/           immutable manifests
│   ├── aliases.json         current names → manifests
│   └── attestations/        verification evidence
├── runtime/                 temporary materializations
├── anatomia.json
├── ledger.jsonl
└── token
```

## GitHub role

GitHub should be an optional **mirror / collaboration remote**, not a runtime requirement.

Recommended source identity:

```text
ROSE object hash
   ├── local canonical bytes
   ├── manifest + dependency graph
   └── optional GitHub mirror
         repo
         commit SHA
         path
         expected SHA-256
```

Never execute `main`/`latest` directly as trusted code. Resolve remote content to a commit, verify its digest, then ingest it into ROSE.

## Remedy source flow

```text
REMEDY CARD
    ↓
rose://name/tool
    ↓ resolve
MANIFEST
    ↓
rose://sha256/<digest>
    ↓ verify
MATERIALIZE
    ↓
EXECUTE
    ↓
REVERIFY / EXIT STATUS
    ↓
EVIDENCE RECEIPT
    ↓
LEDGER
```

## Start

```bash
node src/server.mjs
```

Then open `http://127.0.0.1:8787` and paste the capability token printed by the server.
SYNAPSE_B335630551682C

chmod +x bin/synapse.mjs code-seed/runtime-probe.mjs 2>/dev/null || true
mkdir -p .synapse
printf '%s\n' "TDOC-SYNAPSE-TERMINAL-0002 $(date -u +%FT%TZ) bootstrap_complete" >> .synapse/bootstrap-ledger.log
echo
echo "SYNAPSE v0.2.0 installed at: $DEST"
echo "No npm/CDN dependencies were downloaded."
echo "Run:"
echo "  cd \"$DEST\" && node src/server.mjs"
echo
