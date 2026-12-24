import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { chromium } from 'playwright';
import Database from 'better-sqlite3';
import { z } from 'zod';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const HOME = os.homedir();
const STATE = process.env.NEXUS_BROWSER_HOME || path.join(HOME, '.nexus-browser');
const PROFILE = process.env.NEXUS_BROWSER_PROFILE || path.join(STATE, 'profile');
const DB_PATH = process.env.NEXUS_BROWSER_LEDGER || path.join(STATE, 'api-ledger.sqlite');
fs.mkdirSync(STATE, { recursive: true, mode: 0o700 });
fs.mkdirSync(PROFILE, { recursive: true, mode: 0o700 });
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = FULL');
db.exec(`CREATE TABLE IF NOT EXISTS api_events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  tool TEXT NOT NULL,
  request_json TEXT NOT NULL,
  outcome TEXT NOT NULL,
  previous_hash TEXT NOT NULL,
  event_hash TEXT NOT NULL
)`);
const last = db.prepare('SELECT event_hash FROM api_events ORDER BY seq DESC LIMIT 1').get();
let previousHash = last?.event_hash || 'GENESIS';
const insertEvent = db.prepare('INSERT INTO api_events (ts,tool,request_json,outcome,previous_hash,event_hash) VALUES (?,?,?,?,?,?)');
function logEvent(tool, request, outcome) {
  const ts = new Date().toISOString();
  const safeRequest = JSON.stringify(request ?? {});
  const safeOutcome = String(outcome).slice(0, 1200);
  const body = JSON.stringify({ ts, tool, request: safeRequest, outcome: safeOutcome, previousHash });
  const hash = crypto.createHash('sha256').update(body).digest('hex');
  insertEvent.run(ts, tool, safeRequest, safeOutcome, previousHash, hash);
  previousHash = hash;
}

let context;
let launchPromise;
async function browserContext() {
  if (context) return context;
  if (!launchPromise) launchPromise = chromium.launchPersistentContext(PROFILE, {
    headless: process.env.NEXUS_BROWSER_HEADLESS !== '0',
    viewport: { width: 1440, height: 900 },
    acceptDownloads: false,
    serviceWorkers: 'allow'
  }).then(c => { context = c; return c; }).finally(() => { launchPromise = undefined; });
  return launchPromise;
}
async function pageCurrent() {
  const c = await browserContext();
  return c.pages()[0] || await c.newPage();
}
function textResult(value) { return { content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] }; }
function safeUrl(input) {
  const u = new URL(input);
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Only http:// and https:// navigation is allowed.');
  return u.toString();
}

const tools = [
  { name: 'browser_open', description: 'Navigate the retained Chromium session to an HTTP(S) URL.', inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] } },
  { name: 'browser_snapshot', description: 'Return current page URL, title, and bounded visible text.', inputSchema: { type: 'object', properties: { maxChars: { type: 'integer', minimum: 500, maximum: 12000 } } } },
  { name: 'browser_click', description: 'Click a CSS selector in the active page.', inputSchema: { type: 'object', properties: { selector: { type: 'string' } }, required: ['selector'] } },
  { name: 'browser_type', description: 'Type text into a CSS-selected field. The text itself is never written to the audit ledger.', inputSchema: { type: 'object', properties: { selector: { type: 'string' }, text: { type: 'string' } }, required: ['selector', 'text'] } },
  { name: 'browser_back', description: 'Navigate the retained active tab backward.', inputSchema: { type: 'object', properties: {} } },
  { name: 'browser_tabs', description: 'List tabs in the retained browser profile.', inputSchema: { type: 'object', properties: {} } },
  { name: 'api_log_query', description: 'Query recent persistent browser/API audit events.', inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 200 } } } },
  { name: 'api_log_verify', description: 'Verify the append-only SHA-256 hash chain in the local API ledger.', inputSchema: { type: 'object', properties: {} } }
];

const server = new Server({ name: 'nexus-persistent-browser', version: '1.0.0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
server.setRequestHandler(CallToolRequestSchema, async request => {
  const { name, arguments: args = {} } = request.params;
  const redacted = { ...args };
  if ('text' in redacted) redacted.text = '[REDACTED: user-entered text]';
  let result;
  try {
    switch (name) {
      case 'browser_open': {
        const url = safeUrl(z.string().url().parse(args.url));
        const page = await pageCurrent();
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        result = { url: page.url(), title: await page.title() };
        break;
      }
      case 'browser_snapshot': {
        const page = await pageCurrent();
        const maxChars = Math.min(12000, Math.max(500, Number(args.maxChars || 6000)));
        result = { url: page.url(), title: await page.title(), text: (await page.locator('body').innerText({ timeout: 10000 }).catch(() => '')).slice(0, maxChars) };
        break;
      }
      case 'browser_click': {
        const page = await pageCurrent();
        await page.locator(z.string().min(1).parse(args.selector)).first().click({ timeout: 15000 });
        result = { clicked: true, url: page.url() };
        break;
      }
      case 'browser_type': {
        const page = await pageCurrent();
        await page.locator(z.string().min(1).parse(args.selector)).first().fill(z.string().parse(args.text), { timeout: 15000 });
        result = { filled: true, selector: args.selector, textLogged: false };
        break;
      }
      case 'browser_back': {
        const page = await pageCurrent();
        await page.goBack({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => null);
        result = { url: page.url(), title: await page.title() };
        break;
      }
      case 'browser_tabs': {
        const c = await browserContext();
        result = await Promise.all(c.pages().map(async (p, i) => ({ index: i, url: p.url(), title: await p.title().catch(() => '') })));
        break;
      }
      case 'api_log_query': {
        const limit = Math.min(200, Math.max(1, Number(args.limit || 50)));
        result = db.prepare('SELECT seq,ts,tool,request_json,outcome,previous_hash,event_hash FROM api_events ORDER BY seq DESC LIMIT ?').all(limit);
        break;
      }
      case 'api_log_verify': {
        const rows = db.prepare('SELECT seq,ts,tool,request_json,outcome,previous_hash,event_hash FROM api_events ORDER BY seq ASC').all();
        let prev = 'GENESIS'; let valid = true; let failedAt = null;
        for (const row of rows) {
          const body = JSON.stringify({ ts: row.ts, tool: row.tool, request: row.request_json, outcome: row.outcome, previousHash: prev });
          const expected = crypto.createHash('sha256').update(body).digest('hex');
          if (row.previous_hash !== prev || row.event_hash !== expected) { valid = false; failedAt = row.seq; break; }
          prev = row.event_hash;
        }
        result = { valid, eventsChecked: rows.length, failedAt, head: prev };
        break;
      }
      default: throw new Error(`Unknown tool: ${name}`);
    }
    logEvent(name, redacted, 'success');
    return textResult(result);
  } catch (error) {
    logEvent(name, redacted, `error: ${error?.message || String(error)}`);
    return { ...textResult({ error: error?.message || String(error) }), isError: true };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`[NEXUS] Persistent browser MCP ready. Profile=${PROFILE}; Ledger=${DB_PATH}`);
