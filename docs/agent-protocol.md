# AccessSlot Paris · browser agents

## Reproduce the review

Use Node.js 22 or newer. The committed local configuration serves a main site and a separate public programme. Run `npm run dev`, open [the planner](http://127.0.0.1:52186/) and inspect [the public programme](http://127.0.0.1:52187/partner/).

1. Open **Run with agents**, choose the direct check and decline access. The page must not contact the partner or an inference provider.
2. Repeat and approve. The browser checks the manifest, network, links and public event data against SHA-256 records from the main site. It discovers the partner's action through the reference bridge, invokes `read_sessions` with the selected public event ID and checks the reply against the data. This direct action needs no inference service.
3. For a model-assisted review, choose **Run with agents**. Select a venue. Enter a trusted provider base URL, model and key. Use a provider supporting browser CORS, OpenAI-compatible streaming Chat Completions, explicit function selection and serial tool calls. The endpoint must allow the Authorization and Content-Type headers. Review the destinations and choose **Allow once**. A run can make seven model requests and the provider may charge for them. A blank key stops this path.
4. Open the receipt. Event 127757 has performances at 18:30 and 20:00 Paris time, with different ages. The visitor reviews the local result before changing the plan. An entry in the plan confers no reservation or seat.

The visitor can edit the model and provider. The suggested [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) configuration is documented by its provider. We tested a local Qwen3 model. We made no paid API requests.

## How the sites work together

The main site's [manifest](../public/agent-manifest.json) points to [accessslot_paris.network.json](../public/accessslot_paris.network.json). The visitor's browser loads the Neuro SAN graph. The `visit_planner` agent delegates to `programme_check`, which requests the exact named [accessslot_public](../public/partner/accessslot_public.network.json) graph. The caller loads and runs that graph locally under the visitor's model policy. Its `programme_desk` agent calls the partner's [read-only action](../public/partner/bridge/bridge-actions.js) in a frame belonging to the partner's origin. An approved public event ID is the only accepted action argument.

The local [prepare_review](../public/agent/site-actions.js) action returns an event reference. Only a successful, matching remote read and local receipt can trigger the page's review callback. Model calls use constrained tool names and arguments. The planner chooses which topic to highlight. The application renders every verified session and its restrictions directly from the checked data, even if the model misses a time or returns an unknown focus. Private scheduling, age comparisons and additions to the plan remain browser actions outside the model. The loaded sources form a dated programme snapshot. The separate city refresh is the freshness check.

The public catalogue is reusable by another conforming caller. Point a network tool at the catalogue base URL followed by `accessslot_public`. Allow the catalogue's exact origin. Use the [manifest](../public/partner/agent-manifest.json), [links](../public/partner/links.json) and [ODbL data](../public/partner/events.json). The catalogue's bridge permits any caller to perform the single read. The main site exposes a different read-only operation. Neither bridge has access to a calendar or private review action.

## One public batch, four receipts

[The audit module](../public/agent/audit.mjs) obtains one affirmative grant for four specific IDs on one named network. It checks the planner's allowed origin, the published link, four SHA-256 digests, the Neuro SAN front agent, the action schema and the five local session records. Only the local venue reference and editorial note are absent from the published programme. Every one of the 24 shared fields is compared, including explicit unknown values.

The batch opens one official ActionBridgeClient channel. An ActionRegistry validates and dispatches read_sessions sequentially. No model is involved. The response contains a reviewer-scoped run ID, consent timestamp, network URL, version hashes, checked session IDs, per-action request IDs, expected and observed response hashes, and ordered public steps. The digests check consistency with this edition. They are computed by the caller and provide no independent signature of venue availability.

Each event must return exactly its expected rows. A changed edition blocks bridge access. A failed or mismatched action preserves the other results but cannot produce an overall success. Cancelling or timing out closes the channel, stops further dispatches and marks remaining actions as skipped. No attempt is retried until a fresh grant. The separate Paris Data check is needed for current city records.

## Inspect a citywide listing from a different site

The [main bridge](../public/bridge/bridge-actions.js) exports only `inspect_listing` from `accessslot_paris`. Its [public index](../public/listing/index.json) covers 121 free listings. Unlike the four library events, these listings carry screening flags only. One through ten ASCII digits are accepted as a string. An unknown ID cannot produce a successful receipt. The [listing desk](../public/listing/index.html) displays the source, sample selection and limitations.

The [standalone browser caller](../scripts/agent-caller.mjs) shows the reference registry and bridge invocation. Serve this file under `/scripts/` on a separate origin and the reference runtime under `/public/runtime/`. Use an explicit click and show the exact origin, event number and operation before contacting the planner.

```js
import {inspectFromAnotherSite} from "/scripts/agent-caller.mjs";
const receipt = await inspectFromAnotherSite({
  base: "https://summerlin008-coder.github.io/accessslot-paris/",
  eventId: "127757",
  consent: ({origin,eventId}) => confirm("Read public listing " + eventId + " from " + origin + "?")
});
console.log(receipt.action, receipt.requestId, receipt.result);
```

Event 127757 returns two slots, a general-audience warning and a time-offset flag. Event 11050 exercises a record outside the five-session planner. Always check the returned source before drawing conclusions about access or admission.

## Consent, credentials and failures

- The adapter accepts a fixed public ID, never a free-text visitor prompt. It excludes schedule preferences and restricts the partner action to that ID. The model receives public facts plus tools and agent instructions. The provider receives the visitor's key in the Authorization header. Sites still receive ordinary web connection metadata.
- The browser runtime's settings UI, OAuth connectors, persisted BYOK profiles and local cookie mirroring are not included. No localStorage or sessionStorage key writes occur on this route. Model requests omit cookies and referrers and refuse redirects. Only sanitized status messages and checked facts reach the page. A provider URL sharing the planner's or catalogue's origin is refused.
- A declined request, changed publication, returned data mismatch, unsupported tool call, provider failure, cancellation or time budget expiry stops the review. A retry requires a new user decision. The graph has no booking, email or calendar-writing tool.
- The direct check verifies immutability relative to a release. It cannot prove current seats, lift conditions or travel time. See the [data notes](data.md) for source and licensing details.

## Static hosting

The two sites can live in different subdirectories on separate HTTPS origins. Copy all of `public/partner/` to the chosen partner base, preserving relative paths. Supply the partner directory with a trailing slash. The main site's root and peer origin can differ.

```sh
AGENT_PEER_BASE="$PARTNER_HTTPS_BASE" npm run build
```

For a staged copy of the application, `node scripts/agent-build.mjs --out dist --peer-base "$PARTNER_HTTPS_BASE"` copies the agent runtime, bridge, programme, local engine and listing desk, then updates the agent artifacts. This script generates both resolved networks and discovery files with the official helper, then runs its `--check` mode. It calculates the remote tool name from the entire URL path using the reference runtime, including subpaths and long release identifiers. Deploy the two outputs from the same build. If a host rewrites published JSON, the integrity check will stop the review. A peer base change needs a new main-site build.

Serve JSON and JavaScript with their correct MIME types and CORS on public JSON. The partner's `bridge/action-bridge.html` must be served as HTML and allow embedding by the main site. Do not redirect that path to a single-page application or set X-Frame-Options to SAMEORIGIN there. The main site must allow the chosen provider and partner in connect-src and the partner in frame-src. Restrict scripts to the serving origin. Keep all keys and the private test directory off both sites.

## Implementation and notices

The [official repository](https://github.com/cognizant-ai-labs/agentic-web/tree/c664b0f2a7b8bb9a7d2a82468dfe474c4725001a) provided the browser runtime and build helper under Apache 2.0. The [opening specification](https://github.com/cognizant-ai-labs/agentic-web/blob/e4a8727d5c6807233b8976f28494bbdac7bc1c6e/docs/worldwide_agentic_web_mvp_spec.md) was MVP 0.2. The 0.3 update fixed references and text. Both sites carry the [upstream runtime license](../public/runtime/LICENSE.txt) and [credit](../public/runtime/NOTICE.txt). The build helper, network template and bridge template retain their [license](../scripts/agent-tools/LICENSE) and [source note](../scripts/agent-tools/NOTICE.txt).

The runtime subset omits the optional LangChain bundle and coded-tool worker. Changes to engine.js, remote.js, llm.js and action-transport.js are marked in the files. They allow verified in-memory asset reuse, disable automatic model-router switching, deny unhandled consent, constrain tool calls, prevent provider redirects and suppress raw provider error bodies. The reference builder reports the optional CRUSE interface as disabled. The application uses its own accessible controls. The official builder and connectivity checks are preparation for the [separate Stage One validator](https://cognizant-agenticweb.devpost.com/forum_topics/46157-which-validation-script-is-the-official-stage-one-check-and-what-format-must-actions-json-use).
