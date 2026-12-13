# AccessSlot Paris data and verification

**Five sessions at four Paris libraries on Saturday, 23 January 2027.** The [reviewed data download](../public/engine/catalog.json) contains the complete derived database. The site serves it at `engine/catalog.json`. The event names in English and Chinese are short editorial labels. The French titles and links identify the source events.

Contains information from [Que Faire à Paris ? – Evènements et activités](https://opendata.paris.fr/explore/assets/que-faire-a-paris-/), Direction de la Communication, Ville de Paris. The source and the derived database are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The license applies to the data. Visit the source pages for their own terms on photos and editorial content. The download excludes photos, contact details, article bodies and private schedules.

## What the libraries published

The source records were retrieved on **13 December 2026 at 15:01:24 UTC**. The event and venue pages were reviewed on the same day. All five listings indicated free admission. Times are local to Paris.

| Library and evidence | Hours | Who can attend | Access and reservation |
|---|---|---|---|
| [Georges Brassens](https://www.paris.fr/lieux/bibliotheque-georges-brassens-1733) · [Reading night](https://www.paris.fr/evenements/nuits-de-la-lecture-rendez-vous-avec-notre-enfance-127757) | 18:30–19:15 | Family programme, ages 7–107 | Reduced-mobility and hearing access listed. No sign-language reception. Reservation required. |
| [Georges Brassens](https://www.paris.fr/lieux/bibliotheque-georges-brassens-1733) · [Same event](https://www.paris.fr/evenements/nuits-de-la-lecture-rendez-vous-avec-notre-enfance-127757) | 20:00–20:45 | Teen and adult programme, ages 11–111 | Same access conditions. Reservation required. |
| [Virginia Woolf](https://www.paris.fr/lieux/mediatheque-virginia-woolf-20602) · [Story cabin](https://www.paris.fr/evenements/une-nuit-dans-la-cabane-aux-histoires-de-la-mediatheque-virginia-woolf-127775) | 18:30–20:30 | An adult accompanying a child aged 5–11 | Reduced-mobility access and sign-language reception listed. Reservation required. |
| [François Villon](https://www.paris.fr/lieux/bibliotheque-francois-villon-1722) · [Musical stories](https://www.paris.fr/evenements/nuit-de-la-lecture-veillee-contes-avec-violaine-joffart-au-son-du-santour-et-du-qanoun-127396) | 19:30–20:30 | Ages 6+ | Reduced-mobility access listed. Sign language, hearing and vision access unspecified. Reservation recommended. The listing says registration starts 26 December. |
| [Jacqueline Dreyfus-Weill](https://www.paris.fr/lieux/bibliotheque-jacqueline-dreyfus-weill-1748) · [Read-aloud workshop](https://www.paris.fr/evenements/atelier-de-lecture-a-voix-haute-avec-isabelle-mestre-128506) | 18:30–21:00 | Ages 12+ | Both pages explicitly rule out reduced-mobility and hearing access. No sign-language reception. [Reservation required](https://www.billetweb.fr/nuits-de-la-lecture-2027-atelier-de-lecture-a-voix-haute). |

A listed service is a claim by a source. Confirm the entrance, route, specific support and any interpretation needed directly with the library. The sign-language field describes reception. It makes no promise of interpretation throughout a performance. None of these sources reports a guaranteed seat.

### How discrepancies were resolved

- **Ages.** Event 127757 has a broad `Tout public` tag. Its detailed programme and [open-data description](https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records?where=id%3D%27127757%27&select=id%2Caudience%2Cdescription%2Coccurrences%2Cupdated_at) assign different inclusive age ranges to the two performances. The session-specific wording takes precedence. At the Story cabin, the child age band applies to the accompanying adult’s child.
- **Clocks.** The records use `+02:00` for occurrences and `+00:00` in the general start fields. Those offsets disagree with winter time in Paris. The 127757 general start also omits the early performance. We took the wall times from the event pages and `date_description`, then checked them in `Europe/Paris`. The structured timestamp on the Reading night page confirms the later performance at 20:00 UTC+01:00. The workshop ticket page also names the Paris time zone. The two Reading night sessions export as 17:30–18:15 and 19:00–19:45 UTC. This correction applies only to these reviewed sessions.
- **Access.** In the [data dictionary](https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-), zero may indicate missing information for movement, hearing and vision. We record a negative only after explicit confirmation on the event page. Unknown remains `null`. The sign-language field uses strings, so `"0"` must never be interpreted as a truthy yes. The event pages confirm negative, positive and unspecified cases here.
- **Reservation.** Each event’s admission instructions were checked independently of its price. The workshop has an older edition label in its page body, while the dated January schedule, booking page and source record agree on 2027. The [Andrée Chedid listing](https://www.paris.fr/evenements/lectures-d-enfance-127969) was excluded because its age and registration information conflict. The [Virginia Woolf writing workshop](https://www.paris.fr/evenements/atelier-d-ecriture-avec-la-compagnie-la-tendresse-en-amont-du-bal-litteraire-127835) was excluded because the text asks visitors to be available after the advertised ending.

## What a check establishes

The [scheduler](../public/engine/schedule.js) compares one same-day commitment with each session. It accepts one adult aged 18–125 and an optional child aged 0–17. These are input limits for the demo. The gap must meet the requested whole-minute buffer on either side. Touching intervals pass only with zero buffer. A missing required access flag prevents a match. Sessions close at their start instant. The planner does not estimate travel time or reserve a seat.

The [city check](../public/engine/verify.js) only runs when called. It sends one public event ID and a fixed field selection to the Paris Data API. Cookies, referring page, private fields and model keys are excluded. The service can still see ordinary connection metadata such as the IP address. The 10-second deadline, cancellation, malformed data, unexpected IDs and network or HTTP errors all prevent a positive result. City data may lag a venue change.

For each ID, `evidence.fields` stores 21 original values including `updated_at`. Four additional fields containing prose or HTML are represented by SHA-256 hashes of their individual JSON-encoded values, in UTF-8. Even an editorial change requires review. Raw HTML is never executed. The live check covers that record in the city database. It does not scrape venue pages, check transport or query ticket inventory. A successful partner read authenticates a separate snapshot.

The application must recheck eligibility and the city record before enabling a confirmed local change or export. The [iCalendar serializer](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.1) emits one tentative private event, with a stable identifier, UTC instants, source attribution and reservation guidance. It contains no personal constraints. Importing the file into a calendar is a separate user action.

## Reproduction and maintenance

Node 24 runs the offline checks with no installation or external requests.

```sh
node --test 'tests/schedule*.test.mjs'
```

For an explicit four-request comparison with the city, run the following from the project root. A later source revision can legitimately change the result.

```sh
node --input-type=module - <<'NODE'
import { CATALOG, verifyEvent } from './public/engine/schedule.js';
for (const id of Object.keys(CATALOG.evidence)) {
  const result = await verifyEvent(id);
  console.log(id, result);
  if (!result.ok) process.exitCode = 1;
}
NODE
```

To update the snapshot, review each source page again, compare local wall times and audience notes, and review all changed fields before touching the data. Hash each original prose value with `createHash('sha256').update(JSON.stringify(value)).digest('hex')` from Node’s crypto module. Record the new retrieval instant and the reason for any correction. After updating the JSON download, regenerate the static module for browsers without JSON imports.

```sh
node --input-type=module - <<'NODE'
import {readFileSync, writeFileSync} from 'node:fs';
const data = JSON.parse(readFileSync('public/engine/catalog.json', 'utf8'));
const notice = '// Generated from catalog.json. Ville de Paris, Que Faire à Paris ? • ODbL 1.0\n';
writeFileSync('public/engine/catalog.js', notice + 'export default ' + JSON.stringify(data, null, 2) + ';\n');
NODE
```

Regenerate the public partner data and integrity metadata before releasing any change. Run the offline tests, the city comparison and a browser check again. On 13 December 2026, Node 24.18.1 and an isolated Headless Chrome 159 each matched all four records. Python `icalendar` 6.3.2 independently decoded all five session exports plus one browser-produced file and recovered the listed Paris times, locations, URLs and tentative status. No user calendar was opened or modified.
