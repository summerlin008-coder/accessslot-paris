# What qualifies a time slot for the city planner?

[Day planner](https://summerlin008-coder.github.io/accessslot-paris/city/) · [Source](https://opendata.paris.fr/explore/assets/que-faire-a-paris-/)

A listing is one city event number. A start is a timestamp in its record. A window is a performance or opening interval. A match fits the current group, calendar and existing visits.

| Stage | Observed on 13 December 2026 |
|---|---|
| Source | 121 free listings, 124 distinct listing/start pairs on 23 January |
| Programme review | Three combined listings split at published breaks, giving 128 windows |
| Admission checks | 117 passed. Eleven have missing, conflicting or linked conditions |
| Same-day checks | Two more had an end earlier than their start on the same recorded date |
| Planner | 115 windows across 110 listings and 19 postcodes. 94 can be considered directly. 21 require extra confirmation |
| On hold | 13 windows. One listing has both plannable and unresolved parts |

## Timing and verification

The raw occurrences used +02:00. We compared Saturday wall times from both the API description and each city page’s calendar. Programme-specific hours take precedence when one block contains several sessions. Paris winter time on that date is UTC+01:00. We did not infer which day an ambiguous overnight event ends. See [admission evidence](audience.md).

**Check city data** reads 121 public numbers in three requests. Each addition and export checks the selected public IDs against the city feed. The SHA-256 digest covers all fields in the order in [proof.mjs](../public/city/proof.mjs). Missing and changed records block the operation. The check cannot establish seat inventory or verify a route.

Suggestions prefer earlier finishes, skip visits requiring special confirmation and avoid duplicate event numbers. Check travel times and last admission. A shorter personal visit at a selected exhibition must stay within the opening window. Changing a visitor's age or group resets confirmation. Up to eight visits can be exported as private tentative events.

## Reproduce the publication

The [publication](../public/city/data.json) includes source-field digests and public page hashes. The build does not fetch newer records. Editors can run `node scripts/city-refresh.mjs` and `node scripts/city-pages.mjs` from a separate checkout. The latter reads public pages sequentially and reuses files in that checkout. Review them before running `node scripts/city-compile.mjs candidate.json`. Changed admission evidence, missing records, different start times or contradictory calendar sections may stop compilation. Check the original programme before updating an annotation.

Data by Ville de Paris, Que Faire à Paris ? under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
