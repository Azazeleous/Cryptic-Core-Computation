# NEXUS Persistent Browser 1.0.0

Local stdio MCP server providing a retained Playwright Chromium profile and a durable API/action ledger.

## Install runtime

Requirements: Node.js 20+, npm, and a machine where the ChatGPT/Codex host can launch local stdio MCP processes.

```bash
cd /path/to/nexus-persistent-browser
npm install
npx playwright install chromium
node server/index.js
```

Configure the host to load this plugin's `mcp.json`. The process stores profile state in `~/.nexus-browser/profile` and audit records in `~/.nexus-browser/api-ledger.sqlite`. Override paths with `NEXUS_BROWSER_HOME`, `NEXUS_BROWSER_PROFILE`, and `NEXUS_BROWSER_LEDGER`. Set `NEXUS_BROWSER_HEADLESS=0` to request a visible Chromium window where the host environment supports it.

## MCP tools

- `browser_open`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_back`, `browser_tabs`
- `api_log_query`, `api_log_verify`

The ledger records tool name, timestamp, redacted request metadata, outcome, previous hash, and event hash. It does not record passwords or typed field contents. This is a local audit log, not a remote API gateway and not proof of server-side completion.

## Boundaries

The plugin package does not itself deploy a cloud browser or start a local runtime. A compatible desktop/Codex host must launch the stdio server. ChatGPT mobile/web cannot directly control a browser on another device through this local package without a separately hosted, authenticated MCP endpoint. Keep the profile and ledger private; they may contain sensitive session state.
