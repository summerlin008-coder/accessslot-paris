# AccessSlot Paris · offline MCP tools

Check the evening programme for 23 January 2027. The download contains the server, public data snapshots and a test. You need Node.js 22 or newer. You do not need a model, key, account, package installation or internet connection to run these tools. No local service is registered.

## First run

Unzip the download. From the folder containing `accessslot-mcp`, run these commands.

```sh
cd accessslot-mcp
node check.mjs
node config.mjs
```

The first command in Node starts a short-lived child process and checks all three tools. Event 127757 should show a family performance at 18:30 for ages 7–107 and a later one at 20:00 for ages 11–111. Both require a separate reservation.

The second command prints a host configuration with the correct absolute paths for this machine, including spaces. It changes no settings. In a trusted MCP client, choose a local stdio server and use the printed command and arguments. For hosts using `mcpServers`, merge the printed entry into the existing list. Keep the generated paths private. Running `node server.mjs` by itself waits for JSON-RPC on standard input. Close the input stream to stop it.

The adapter uses no inference service. If you choose a host that sends tool results to a paid model, its own policies and charges apply. Only submit public query fields. Keep visitor details, calendar content and booking information out of tool requests.

## Three useful calls

| Tool | Example argument object | What it checks |
|---|---|---|
| `inspect_listing` | `{"eventId":"127757"}` | Flags inconsistent UTC offsets, broad audience labels with multiple sessions and missing sign-language evidence in the public listing index. |
| `read_sessions` | `{"eventId":"127757"}` | Returns checked Paris wall times, age bands and booking terms. The four library event IDs are 127757, 127775, 127396 and 128506. |
| `find_sessions` | `{"startAtOrAfter":"17:00","mobility":true,"limit":3}` | Searches public sessions marked ready for time comparison. The server omits entries that lack the required evidence. |

Event IDs are strings. For the split age bands in event 127493, use `find_sessions` with `{"eventId":"127493"}`. The 10:30 start covers ages 6–35 months and the 11:00 start covers 36–83 months. Month limits take precedence over rounded ages. Always pass on the listed conditions. A true `requiresConfirmation` flag signals an additional condition to check with the venue.

Optional search arguments are `eventId`, `postcode` (five digits starting with 75), `startAtOrAfter` and `mustEndBy` (Paris-local HH:MM), `mobility` and `signLanguage` (true requires an affirmative label), `limit` (1–10, default 5) and `offset` (zero-based, default 0). Pass the returned `nextOffset` to retrieve another page. Stop when it is null. Unknown access information never satisfies a positive filter. End-time filters exclude unknown ends. The result gives the total number of matches and a bounded chronological selection. Explicitly unknown IDs and unsupported fields are rejected.

The screening index and the five manually reviewed library sessions serve different purposes. Screening preserves uncertainty. A reviewed session can have additional evidence from the venue, including an explicit negative statement. Hearing support does not imply sign-language reception. A city label does not guarantee a suitable route or working lift.

## Try an independent host

If MCPorter is already on your path, you can run the following from inside the unpacked directory. It starts an ad hoc stdio subprocess and does not persist the server definition.

```sh
mcporter list --stdio node --stdio-arg ./server.mjs --name accessslot --no-oauth --schema
mcporter call --stdio node --stdio-arg ./server.mjs --name accessslot --tool read_sessions --args '{"eventId":"127757"}' --output json --no-oauth
```

An optional example using the official Python client is in `client.py`. Run `python3 client.py` in an environment with `mcp==2.3.0` already available. The Python client is optional. The server itself has no external library dependencies.

## Check the evidence

Each success has structured data and a text JSON representation. Inspect `retrievedAt`, `source`, `license` and `sha256`. The archive contains the corresponding data files and checksums. Checksums detect accidental differences and are not a signature. If a data file is missing or altered, replace the package with a complete release.

The snapshot does not show current cancellations, admission or seat availability. Open the city listing to confirm times and conditions. Reserve separately with the venue. See [rights and sources](NOTICE.md).

For a machine-readable demonstration, run `node check.mjs --json`. This launches the adapter, discovers the tools and returns a dated example with the actual public arguments and results. It does not contact the city, a model or an external user.
