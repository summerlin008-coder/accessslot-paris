# Check a downloaded receipt offline

Run the verifier from a copy of this release with Node.js 22 or newer. It reads the downloaded JSON and the public files already in this project. There are no package installs, network requests or model calls.

1. In the planner, approve the four-library check. Open **View evidence**, then **Download receipt**.
2. Keep the matching release of the application. From its project folder, run the command below, replacing the file path if needed.

```sh
node scripts/verify-receipt.mjs "$HOME/Downloads/AccessSlot-public-check.json"
```

To read from standard input instead, run `node scripts/verify-receipt.mjs - < AccessSlot-public-check.json`. Run `node --test tests/receipt.test.mjs` for the automated checks.

## Read the result

| Exit code | Meaning |
|---|---|
| 0 | The document is internally consistent with this release. The JSON summary reports four events, five sessions, four partner matches, four reported city successes and the local file digest. |
| 1 | The receipt is unreadable, malformed, incomplete, contains unexpected fields or does not match this release. Check your application version and repeat the comparison if necessary. |
| 2 | Supply exactly one JSON file path or a dash for standard input. |

Only the published public programme at the [pinned revision](https://rawcdn.githack.com/summerlin008-coder/accessslot-paris/0a97921607be8919e13cd7c970b05369e066025d/public/partner/index.html) and the default local programme at `http://127.0.0.1:52187/partner/` are accepted. The expected network name is `accessslot_public`. The summary identifies the stated source as `published` or `local`. Recheck a receipt from another publication with that release's verifier.

## What is checked

- The verifier recalculates SHA-256 over the raw bytes of the partner manifest, network, links and public event files. It checks those digests against the trusted local configuration and recomputes the complete local session digest.
- The five sessions must have the same public fields on both sites. The planner alone retains its venue reference and editorial note. Each of the four expected action results is reconstructed from the published event number, catalogue timestamp and corresponding sessions. Object keys are sorted recursively. Array order and null values are preserved. Both recorded result digests must equal the derived value.
- The run ID must be a version 4 UUID. The four request IDs must each bind the run ID, one distinct public event and its single action index. The verifier rebuilds the fourteen progress steps, checks consent and read order, and requires four successful partner matches plus four city records marked verified. City comparisons run concurrently, so their completion timestamps may be out of order.
- Unexpected properties, duplicate JSON names, invalid UTF-8, malformed times, unsupported sources and receipts larger than 64 KiB are rejected. The CLI prints fixed status messages and locally derived facts. It does not echo the input path, run identifiers, untrusted field names or submitted values.

**This is an unsigned consistency check.** Someone with the public files can construct a consistent document. The result cannot establish who produced it, whether a historical request occurred or whether a venue will admit anyone. The city entries contain statuses and timestamps, without the original API responses. For current city evidence, run a fresh online comparison and consult the venue.
