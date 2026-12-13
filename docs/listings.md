# Listing desk · Public evidence screen

The [listing desk](https://summerlin008-coder.github.io/accessslot-paris/listing/) is a screening tool for teams that publish or consume event schedules. It exposes the same review flags to people and agents. The original reading-night flow uses five reviewed sessions. The [city planner](city.md) reconciles the wider index and explains all withheld entries.

## Reproduce the sample

Run `node scripts/listing-index.mjs candidate.json` with Node 22 or newer. This reads anonymous pages of [Que Faire à Paris ?](https://opendata.paris.fr/explore/assets/que-faire-a-paris-/) and writes a candidate snapshot. The build never refreshes it. Compare candidates before adopting them, since public records change. The [publication](../public/listing/index.json) includes the exact requests, retrieval time, page checksums and per-event URLs.

On 13 December 2026 we screened 251 records tagged Paris and free, with occurrences, starting before 25 January and ending on or after 22 January. Of these, 121 had one or more raw starts dated 23 January 2027. Across those listings there were 124 distinct listing/start pairs. Missing dates or missing occurrence strings can exclude events. This sample is neither an attendance count nor a complete census.

- All 121 listings in the sample used a +02:00 offset for at least one raw start on that date. Paris winter time is +01:00. This flags the representation of the time. It does not establish which wall clock time a venue intends.
- 12 listed hearing support without an affirmative sign language field. That does not establish whether the venue actually offers sign language reception.
- 2 had multiple starts under a general all-ages label. Only a human read of the programme can confirm whether each performance has the same restriction.

The signals overlap. The action returns public flags and source identifiers, with no recommendation or reservation. Only an affirmative source field is mapped to true. All other values become null. For the five reviewed sessions the planner can also use explicit venue evidence.

Data by Ville de Paris, Direction de la Communication. This [derived database](../public/listing/index.json) is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). It contains selected fields, source start strings, access labels and calculated signals. No full descriptions, photographs or addresses from private calendars are included.
