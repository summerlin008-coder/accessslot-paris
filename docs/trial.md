# Optional family usability trial

[English trial](https://summerlin008-coder.github.io/accessslot-paris/trial/?lang=en) · [Consignes en français](https://summerlin008-coder.github.io/accessslot-paris/trial/?lang=fr)

Open `/trial/?lang=en` or `/trial/?lang=fr` under the deployed project. For a local run, start `npm run dev` and visit [the trial on loopback](http://127.0.0.1:52186/trial/). The bilingual instructions refer to the original English controls. On narrow screens, switch between the question and the planner. Closing the planner’s details dialog with × makes the next control easier to reach.

## What a volunteer does

The trial is optional and has no account requirement. On explicit start it embeds the actual planner at `../?case=family&trial=1`. The normal rule engine evaluates the supplied fictional calendar for 23 January 2027. Personal file selection, model setup, remote checks, booking, save and calendar export are unavailable in this session. The trial's own JSON download is a separate, optional action.

| Task | Evidence counted locally | Understanding checked |
|---|---|---|
| Late reading | Open the 20:00 Georges Brassens session and see its age range. | The minimum is 11 even though the whole event is labelled for all ages. |
| Time change | Apply the suggested change and open an eligible 19:30 François Villon review with the earlier plan ending at 19:00. | Saving a plan in the full planner leaves the source calendar untouched and does not reserve a seat. |
| Sign language | Require sign language and open the 19:30 François Villon result showing unknown support. | The listing does not confirm this service. |

The observer checks the example's eight-year-old, mobility requirement, 30-minute gap and locked 21:05 block. It records only whether the action was seen for that task. Each person can answer, indicate uncertainty, skip, stop to review a partial result, or discard immediately. Task order is fixed. Partial attempts retain distinct skipped, stopped and unseen statuses. Use a new attempt if the example was reset. Never enter a real schedule.

## What leaves the tab

Ordinary same-origin requests load the app and sample data. There is no analytics service, background submission, cookie, local storage, name field, free text, calendar content or timestamp in the trial output. Each attempt has a fresh random code to detect repeated copies of that attempt. Each task records the chosen answer code or null, the observation flag, its status, and rounded active seconds while this tab is visible, capped at 3,600. Visible time can include pauses for thought or inactivity. Network logs on the hosting service are outside the scope of this local record.

The participant can inspect the complete JSON, then optionally download it. Downloads remain on the device after clearing the tab. Practice is the default. A genuine participant can explicitly mark a self-report. A second, separate choice discloses that opening a draft gives GitHub a copy of the result, and that posting displays the GitHub username publicly. Only the final click opens a prefilled draft on the existing project’s Issues page. The participant decides whether to post. Do not include names, personal calendars, access requirements or other identifying details in an issue. An unpublished draft can be closed. A published issue is public and is not anonymous.

## Local verification and aggregation

Use exported JSON files or copy just the JSON from voluntarily shared issue bodies. Do not feed issue metadata or participant names into the report. The command accepts individual local files, validates the protocol, excludes conflicting attempts and rejects malformed or unexpected fields. It never fetches or uploads anything.

```sh
node scripts/trial-report.mjs
node scripts/trial-report.mjs --fingerprints /path/to/response.json
node scripts/trial-report.mjs --witnessed /path/to/observed-hashes.json /path/to/response.json
```

The first command is a zero-input check. The second adds a SHA-256 fingerprint for each supplied response in input order. A witness list is a local JSON array of lowercase fingerprints. Start with `[]`. Add a fingerprint only for a consenting, independent participant whose session and corresponding result were directly observed. Keep this file and the original responses outside the public tree. A posted issue, a self-report checkbox, a matching digest or an automated test alone cannot establish human participation.

Only independently witnessed self-reports enter task counts. The program excludes practice and browser-identified automation even if someone places their digests in the list. An automation flag only identifies some automated runs. The script cannot authenticate a witness or establish unique people across runs. Report observed runs, never convert them into a user count or a third-party adoption claim. If there are no witnessed runs, task totals remain zero. A stopped trial can contribute earlier observed steps. “Finished” means the person reached the end, including skips. “Demonstrated” requires both the relevant interaction and the correct answer. Median seconds cover answered tasks only.

Run `node --test tests/trial.test.mjs` to check the schema, timing, partial attempts, issue draft boundaries, de-duplication and evidence rules. All test data is synthetic and remains separate from participant feedback.
