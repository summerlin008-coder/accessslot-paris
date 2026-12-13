# AccessSlot Paris

[City planner](https://summerlin008-coder.github.io/accessslot-paris/city/) · [The birthday example](https://summerlin008-coder.github.io/accessslot-paris/city/?example=months) · [Use in another app](https://summerlin008-coder.github.io/accessslot-paris/connect/) · [Optional trial](https://summerlin008-coder.github.io/accessslot-paris/trial/)

A third birthday changes which performance a family can attend. The Paris programme for Les Margotines spans 10:30–11:30. The first half is for ages 6–35 months. The second is for ages 3–6. Change the child from 2 years 11 months to 3 years 0 months.

## Plan across Paris

121 free listings yield 128 programme windows. **115 windows across 110 listings** can enter the planner, including 21 that require confirmation of extra conditions. The 13 holds show their reasons and source links. The city interface is available in English and French. It does not call a model.

Choose ages, mobility and language requirements, a travel buffer and busy times or a local calendar. Build a day or preview suggestions. Additions and exports each require a fresh city check. For selected exhibitions you can choose a shorter visit inside the opening window. Download the plan as a tentative calendar. No reservations are made.

[Coverage](docs/city.md) · [Admission rules](docs/audience.md) · [Published dataset](public/city/data.json) · [Sample calendar](public/engine/example.ics)

## Evening agent example

Can an eight-year-old attend the late reading at a library event marked for all ages? The programme says the 20:00 reading starts at age eleven. The 18:30 reading allows seven-year-olds but overlaps the example calendar by 45 minutes.

[Family example](https://summerlin008-coder.github.io/accessslot-paris/?case=family) · [Listing desk](https://summerlin008-coder.github.io/accessslot-paris/listing/) · [Open the planner](https://summerlin008-coder.github.io/accessslot-paris/) · [Read the programme](https://summerlin008-coder.github.io/accessslot-paris/partner/) · [Data and sources](docs/data.md) · [Network](docs/agent-protocol.md) · [Checks](docs/agent-checks.md) · [Notices](NOTICE.md)

## Try the family example

1. Start as a solo adult. The sample evening is busy until 19:15, with 30 minutes required between activities and reduced-mobility access required.
2. Choose **Check all four**. A single approval covers four read-only cross-origin actions and four Paris Data checks. Declining leaves the dated local schedule available. Open **View evidence** and download a receipt.
3. Review the 20:00 session and verify the city record before saving. Export a tentative calendar event or undo the change. No ticket is booked.
4. Choose **With a child**. At age eight the later reading fails. Use **Import calendar**, **Try sample calendar** and **Add locked time**. The synthetic example adds one locked commitment from 21:05 until 22:00 Paris time. The family example link starts here.
5. Select **Preview change**. Changing the end of the earlier commitment from 19:15 to 19:00 opens Musical stories at 19:30 with 30 minutes before and 35 after. This only modifies a local scenario. If the proposed change is feasible, try it, verify the city listing, save and export. The library recommends reserving a place.
6. Require sign language reception. The city listing lacks an affirmative label, so the planner suspends export. Neither access needs nor locked events are relaxed to obtain a match.

See [busy-time parsing and limits](docs/planning.md). Time between visits is your estimate. No booking or calendar mutation occurs.

## A tool for other agent sites

The [desk](https://summerlin008-coder.github.io/accessslot-paris/listing/) screens **121 free Paris event listings** with source starts dated 23 January 2027. All 121 carried an offset worth checking. Twelve listed hearing support without a positive sign language field. Two had multiple start times and one general all-ages label. These are signals for human review. The evening demonstration uses five sessions. The separate day planner covers the whole index.

The planner's public bridge accepts the read-only `inspect_listing` action with one numeric event ID string. Try `127757` or `11050` in the [external caller example](scripts/agent-caller.mjs). A different origin can read flags without gaining access to local schedules or the ability to prepare a private review. [Sampling method](docs/listings.md) · [Machine-readable index](public/listing/index.json) · [Receipt verification](docs/receipt.md)

## Run the open agentic network

**Run with agents** accepts an OpenAI-compatible endpoint, a model with streaming tool calls and a visitor key. Only use a trusted provider. It must allow requests from your browser. Hosted inference may incur provider charges. The server supplies no shared key. A local tool-capable model can run on loopback for development.

With permission the visit planner delegates to the programme checker, which invokes the public programme desk on a separate origin. The read action returns public sessions. The planner prepares a local review after matching the receipt. The model can select a focus. The app renders the times and restrictions from verified records. Calendar edits always require separate confirmation.

## For volunteers and developers

[Download the read-only MCP package](https://summerlin008-coder.github.io/accessslot-paris/accessslot-mcp.zip) and follow the [integration guide](docs/integration-mcp.md). The [sample](public/connect/record.json) captures local test results. Client checks demonstrate interoperability. External adoption has yet to be confirmed.

[Study instructions and evidence rules](docs/trial.md) cover the three-task trial and the separation of practice runs, automation and human feedback. Responses are never sent in the background.

## Local setup

Use Node 22 or newer. No dependency downloads or application secrets are required.

```sh
npm ci
npm test
npm run build
npm run preview -- --port 52186 --strictPort
```

Open http://127.0.0.1:52186/ and http://127.0.0.1:52187/partner/ . The second port serves the partner. For another port or production deploy, set `AGENT_PEER_BASE` to the complete public URL of the independent programme directory when building. Publish the contents of `dist` on a static host supporting HTTPS, CORS and browser modules. Preserve dot directories and the partner bridge's ability to run in a frame. The default build keeps both origins on loopback. Use `npm run dev` to serve source files.

## Limits

Both planners focus on 23 January 2027. The evening agent demo covers five sessions at four libraries. A published accessibility label does not guarantee an accessible route or an interpreter. A positive cross-site check compares two copies of one reviewed snapshot. The separate Paris Data request compares city records before save and export. Changes, missing evidence and request failures block those operations. Closing the tab clears the plan. Downloaded files stay on the device.

## Release evidence

[Desktop](docs/screenshots/evening.png) · [Change preview](docs/screenshots/family.png) · [Listing desk](docs/screenshots/desk.png) · [Mobile](docs/screenshots/mobile.png) · [Release review](docs/CROSS_MODEL_REVIEW.md)

The production configuration uses a second HTTPS origin with the [programme pinned to a reviewed Git commit](https://rawcdn.githack.com/summerlin008-coder/accessslot-paris/0a97921607be8919e13cd7c970b05369e066025d/public/partner/index.html). The content delivery service is third-party infrastructure. The main site checks the data digests and matches the public receipt. If that origin is unavailable, its lookup fails visibly and the locally reviewed catalogue remains clearly labelled. A recorded model turn under **See a recorded run** is available without inference.

## Reproduce the end-to-end checks

Use `node scripts/agent-audit-browser.mjs --check-partner` for an isolated cross-site test with the [upstream harness](docs/agent-checks.md). Add `--pinned-peer` to verify the actual remote programme. Use `node scripts/browser-planner.cjs` for an optional UI test with the local site running on port 52186, Playwright Core on the module path and `AGENT_HEADLESS` set to a Chrome Headless Shell executable. The latter reads the public municipal records. Add `--live` for the deployed site. Neither test needs a hosted inference provider.

Run `node scripts/verify-receipt.mjs path/to/AccessSlot-public-check.json` to check a downloaded receipt without contacting any site. It checks internal consistency against this release. The receipt is unsigned and cannot prove an earlier network interaction.

For the city UI, run `npm run preview -- --port 52286 --strictPort` after building, then `node scripts/browser-city.cjs`. The same optional browser dependencies apply. It reads Paris Data. Add `--live` to check the production site. The developer ZIP is generated at build time.
