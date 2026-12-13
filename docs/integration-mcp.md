# Use AccessSlot in another MCP client

Download the [read-only stdio adapter](https://summerlin008-coder.github.io/accessslot-paris/accessslot-mcp.zip), unzip it and run the following from the folder containing `accessslot-mcp`. The package includes the public databases. Node.js 22 or later is the only runtime requirement. No key, installation, live endpoint or model is required to inspect the data.

```sh
cd accessslot-mcp
node check.mjs
node config.mjs
```

The check starts a disposable server subprocess. The second command prints absolute paths for your client. Review them locally. It writes no configuration. If your host accepts a command directly, use Node with the absolute path to `server.mjs`. The server waits for newline-delimited JSON-RPC and exits when its input stream closes. It uses no network ports, writes no records and accepts no URLs, names, account details, ages or personal calendar files as tool arguments. A host may have its own model pricing and data policy.

## Reproduce the three reads

| Call | Evidence to look for |
|---|---|
| `inspect_listing` with `{"eventId":"127757"}` | Two starts under a general audience label, a time-offset discrepancy and hearing support without confirmed sign-language reception. Use the venue link for confirmation. |
| `read_sessions` with `{"eventId":"127757"}` | The two reviewed readings begin at 18:30 and 20:00. Their minimum ages are seven and eleven. Both require separate reservations. |
| `find_sessions` with `{"eventId":"127493"}` | The 10:30 session covers 6–35 months. The 11:00 session covers 36–83 months. Month bounds take precedence over rounded years. |

To find more options, try `{"startAtOrAfter":"17:00","mobility":true,"limit":3}`. Use the returned `nextOffset` as `offset` until it is null. Search filters the dated publication for `ready: true`. Reproduce the conditions and any `requiresConfirmation` flag when presenting results. The wider screening index treats absent affirmative labels as unknown. The five manually reviewed sessions include separately checked venue statements. The date, original city URL, publication timestamp, license and SHA-256 digest accompany results. A new venue check is needed before travel.

## Independent client checks

On 13 December 2026 the extracted ZIP was exercised locally with the following open-source clients. These are reproducible interoperability tests by the project author. They do not establish use or endorsement by an external organization.

| Client | Observed behaviour |
|---|---|
| [Official TypeScript client](https://github.com/modelcontextprotocol/typescript-sdk) 2.5.0 | Negotiated MCP 2026-07-28 with the version pinned, discovered three tools and called each. Unknown IDs and extra visitor fields were rejected. |
| [Official TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) 1.32.2 | Used the legacy initialization exchange and completed the same three operations and refusal checks. |
| [Official Python SDK](https://github.com/modelcontextprotocol/python-sdk) 2.3.0 | Discovered the server with MCP 2026-07-28 and read all three structured results. Run the included [client.py](../integration/client.py) in an environment with this optional SDK installed. |
| [MCPorter](https://github.com/openclaw/mcporter) 0.18.0 | An isolated ad hoc stdio command listed the schemas, returned event 127757's two readings and preserved the two distinct month bands for 127493. |

If MCPorter is already available, run the following inside the unpacked folder. No host registration or account setup is needed.

```sh
mcporter list --stdio node --stdio-arg ./server.mjs --name accessslot --schema --no-oauth
mcporter call --stdio node --stdio-arg ./server.mjs --name accessslot --tool find_sessions --args '{"eventId":"127493"}' --output json --no-oauth
```

The package uses the [MCP stdio transport](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio) and [tool result format](https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Tool inputs use closed schemas. Read calls are capped at 240 per minute per process. Results contain structured JSON plus a matching text representation. No SDK or third-party executable is bundled.

## Build and verify from a checkout

```sh
node integration/check.mjs
node --test tests/integration*.test.mjs
node integration/pack.mjs --out dist/accessslot-mcp.zip
```

The packer reads the public data at build time, includes eleven explicitly selected files and reports the ZIP size and SHA-256. The tests compare every returned city session against the ready set, check confirmation flags, exercise both protocol generations and reject a modified packaged database. The included checksum manifest detects changed data relative to the package, without authenticating its publisher. See [package instructions](../integration/README.md) and [rights and sources](../integration/NOTICE.md).
