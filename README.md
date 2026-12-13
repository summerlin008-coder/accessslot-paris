# AccessSlot Paris

Can an eight-year-old attend the late reading at a library event marked for all ages? The programme says the 20:00 reading starts at age eleven. The 18:30 reading allows seven-year-olds but overlaps the example calendar by 45 minutes.

[Open the planner](https://summerlin008-coder.github.io/accessslot-paris/) · [Read the programme](https://summerlin008-coder.github.io/accessslot-paris/partner/) · [Data and sources](docs/data.md) · [Network](docs/agent-protocol.md) · [Checks](docs/agent-checks.md) · [Notices](NOTICE.md)

## Try both decisions

1. Start as a solo adult. The sample evening is busy until 19:15, with 30 minutes required between activities and reduced-mobility access required.
2. Choose **Check partner site**. Approve one public lookup to run the read-only cross-origin action without an inference key. Declining leaves the dated local schedule available.
3. Review the 20:00 session and verify the city record before saving. Export a tentative calendar event or undo the change. No ticket is booked.
4. Choose **With a child**. At age eight the later reading fails. Try a 15-minute buffer to see the option at François Villon. Travel time is a personal estimate.

## Run the open agentic network

**Run with agents** accepts an OpenAI-compatible endpoint, a model with streaming tool calls and a visitor key. Only use a trusted provider. It must allow requests from your browser. Hosted inference may incur provider charges. The server supplies no shared key. A local tool-capable model can run on loopback for development.

With permission the visit planner delegates to the programme checker, which invokes the public programme desk on a separate origin. The read action returns public sessions. The planner prepares a local review after matching the receipt. The model can select a focus. The app renders the times and restrictions from verified records. Calendar edits always require separate confirmation.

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

Five sessions from four libraries on 23 January 2027. A published accessibility label does not guarantee an accessible route or an interpreter. A positive cross-site check compares two copies of one reviewed snapshot. The separate Paris Data request compares city records before save and export. Changes, missing evidence and request failures block those operations. Closing the tab clears the plan. Downloaded files stay on the device.

## Release evidence

[Desktop](docs/screenshots/evening.png) · [Family decision](docs/screenshots/family.png) · [Mobile](docs/screenshots/mobile.png) · [Release review](docs/CROSS_MODEL_REVIEW.md)

The production configuration uses a second HTTPS origin with the [programme pinned to a reviewed Git commit](https://rawcdn.githack.com/summerlin008-coder/accessslot-paris/0a97921607be8919e13cd7c970b05369e066025d/public/partner/index.html). The content delivery service is third-party infrastructure. The main site checks the data digests and matches the public receipt. If that origin is unavailable, its lookup fails visibly and the locally reviewed catalogue remains clearly labelled. A recorded model turn under **See a recorded run** is available without inference.
