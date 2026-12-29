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


## The Oasis 30-provider architecture

The Oasis registry contains 30 provider adapters grouped by their intended proof-of-work algorithm families. Each provider has a source folder and a common typed pipeline boundary. A folder or adapter is not, by itself, evidence of an independently running process, an authenticated Stratum session, accepted shares, network-accepted blocks, or payouts.

### Safety and evidence gates

- Server startup does not automatically start the Oasis provider ring.
- Mutating or execution routes under `/api/oasis/*` require `OASIS_LIVE_EXECUTION_ENABLED=true`, an `OASIS_OPERATOR_TOKEN`, and the matching `x-oasis-operator-token` request header.
- A TCP/TLS connection is transport evidence only. A parsed protocol response is not automatically an accepted share.
- Synthetic headers and local nonce searches are disabled in the Oasis template. Provider work requires a canonical job from that provider and a consensus-compatible algorithm verifier.
- The current independent proof gate recomputes SHA-256d from an exact 80-byte Bitcoin header and validates its compact `nBits` target. Other algorithm families remain blocked until their own consensus verifiers and test vectors are implemented.
- Receipts are not issued merely because a socket connected, a worker ran, or a local signature verified. Pool acceptance and independent proof verification are separate gates.
- Runtime mining state, wallet registries, and pool connection state are local-only and must not be committed.

### Current implementation status

The provider registry and route skeleton are present. The complete production path is not yet certified: persistent authenticated Stratum sessions, canonical job adapters for every provider, algorithm-native consensus verification for Scrypt/RandomX/kHeavyHash, accepted-share evidence, network block acceptance, and payout reconciliation still require implementation and independent tests.

Run the proof-gate unit test with:

```bash
npm run test:oasis-proof
```

The test command is a repository check; a passing unit test does not establish live pool connectivity or production mining readiness.
