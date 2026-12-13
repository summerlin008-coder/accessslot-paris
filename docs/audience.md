# How audience and entry rules were reviewed

**23 January 2027 in Paris.** On 13 December 2026 we compared 121 free event records from [Que Faire à Paris ?](https://opendata.paris.fr/explore/assets/que-faire-a-paris-/) with the corresponding Ville de Paris event pages. All 121 showed free admission. The numeric ages and booking labels in the page headers matched their structured fields. Their detailed programmes sometimes gave different instructions.

The [source index](../public/listing/index.json) has 124 starts. Reading the programmes gave 128 separately tracked time windows. Of those, **117 passed the audience and entry review**. Two further windows had inconsistent overnight dates. The [compiled timetable](../public/city/data.json) therefore lists 115 candidate windows across 110 event IDs. Twenty-one of the 115 need explicit confirmation of a condition. Neither the count nor a successful data check promises that a particular visitor can enter or get a seat.

## How to audit a decision

- Look up the event ID and Paris start in the [admission rules](../scripts/eligibility.mjs). Each result identifies the relevant source fields in `basis`. Details and outstanding questions have parallel English and French text. A rule with a gap is excluded. A rule needing confirmation can be reviewed by the visitor, and is excluded from automatic itinerary selection.
- The [review ledger](../scripts/eligibility-proof.mjs) preserves the original start clocks and one SHA-256 digest per event. Each digest hashes the UTF-8 JSON array of source values in the listed field order. The compiler checks supplied raw records against these digests. A changed value requires a new editorial review. The compiled catalogue also links to each source page and stores the page checksum. No original article, poster or personal contact detail is included in this ledger.
- Age ranges use inclusive whole years. An age cap of five covers a child through 71 completed months. A stated minimum of six months is stored as six months. Child-focused ranges apply to the child, with an adult in the planning group. When the programme does not say whether the accompanying adult also needs a place, the planner asks the visitor to check. The adult category has no invented numeric age. A broad youth-and-adult category with no numeric threshold prompts a check for minors.
- `none` means the listing states no booking requirement, `recommended` means the source advises booking, and `required` means it asks visitors to register. Conflicting instructions can leave the booking state unknown. Across all 128 windows, these counts are 88, 9, 29 and 2 respectively. A free admission label alone says nothing about registration, optional purchases, donations or capacity.

## Where the programme changes the answer

| Source | Applied rule |
|---|---|
| [Saturday crèche programme](https://www.paris.fr/evenements/les-samedis-en-famille-16238) | All 33 individual descriptions specify a family with a child under six. Use ages 0–5. The supervision note for a different schoolyard activity does not set the crèche age limit. |
| [CENTQUATRE](https://www.104.fr/la-maison-des-petits) and [Maison des Petits](https://www.paris.fr/evenements/la-maison-des-petits-au-centquatre-124890) | The page header implies a minimum of five. Both the venue and the programme confirm birth through five, with a parent. Last admission is 17:00. |
| [Les Margotines](https://www.paris.fr/evenements/les-margotines-127493) | Split 10:30–11:00 for children aged six months through two years and 11:00–11:30 for ages 3–6. |
| [Story mat](https://www.paris.fr/evenements/sous-tes-petits-pieds-atelier-lecture-autour-du-tapis-cree-par-sarah-bazire-128205) | Split 10:30–11:15 for ages 2–4 and 11:30–12:15 for ages 5–7. The younger children mentioned in the artist’s previous residency do not set this session’s age band. |
| [Hélène Berr](https://www.paris.fr/evenements/nuits-de-la-lecture-2025-musiques-et-plaisirs-de-la-table-76279) | The two explicit segments are 17:30–18:00 for ages 4–7 and 18:30–19:30 for children older than seven. Keep 20:00 as a separate unresolved reading. The 21:00 value is only the whole event’s closing bound. |
| [Georges Brassens](https://www.paris.fr/evenements/nuits-de-la-lecture-rendez-vous-avec-notre-enfance-127757) | Both slots already exist in the feed. Apply 7–107 and 11–111 separately. The original [five-session review](data.md) retains each age and reservation rule. |
| [Baby story hour](https://www.paris.fr/evenements/l-heure-du-conte-pour-les-0-3-ans-128874) | Use the stated title range of 0–3. A negative minimum in the age field is invalid. The group notice applies to group visits. |
| [Illustrated reading](https://www.paris.fr/evenements/lecture-dessinee-et-rencontre-la-petite-fille-qui-ne-savait-pas-dessiner-127955) | The booking field recommends registration and the prose asks visitors to sign up. Confirm walk-in admission before selecting it. |

## Why 11 windows remain on hold

| Event(s) | Reason |
|---|---|
| [Digital workshops](https://www.paris.fr/evenements/ateliers-numeriques-34183) and [residency calendar](https://www.paris.fr/evenements/lieux-dits-ateliers-de-creation-de-la-plasticienne-claire-glorieux-126896) | Both describe the same day’s podcast activity at François Villon. Hours and audience guidance differ. Keep only the [dedicated podcast listing](https://www.paris.fr/evenements/atelier-podcast-litteraire-culture-club-sur-les-ondes-49961) as a conditional candidate. It involves recording and distribution. |
| [Climopoly](https://www.academieduclimat.paris/agenda/climopoly/) | Both 10:30 and 15:00 belong to a five-Saturday series. The [organiser’s course rules](https://www.academieduclimat.paris/ateliers/les-cycles-de-formation-ados/) require all five dates. A single-date plan cannot establish participation. |
| Hélène Berr, 20:00 | The final reading has no separate age range or confirmed end. |
| [François Villon youth room](https://www.paris.fr/evenements/nuits-de-la-lecture-des-cabanes-a-histoires-a-l-espace-jeunesse-127665) | The broad children’s programme does not state a specific age band. |
| [Virginia Woolf writing workshop](https://www.paris.fr/evenements/atelier-d-ecriture-avec-la-compagnie-la-tendresse-en-amont-du-bal-litteraire-127835) | Participants need to remain available after 18:00. The [separate ball](https://www.paris.fr/evenements/bal-litteraire-avec-la-compagnie-la-tendresse-mene-par-emmanuelle-jeser-127772) remains open to adults. A workshop-only time block would omit a commitment. |
| [Andrée Chedid](https://www.paris.fr/evenements/lectures-d-enfance-127969) | The 14+ header and 9+ programme disagree. Registration instructions also differ. |
| [Violette Leduc](https://www.paris.fr/evenements/la-nuit-de-la-lecture-pour-les-enfants-a-violette-leduc-128229) | The 17:00 activities for ages 1–4 and 19:30 dance for ages 4+ lack separate end times. |
| [L’Heure joyeuse](https://www.paris.fr/evenements/nuits-de-la-lecture-a-la-bibliotheque-l-heure-joyeuse-128405) | The header says 1–3 and the detailed activity says 4+. |
| [Marguerite Duras](https://www.paris.fr/evenements/ateliers-numeriques-jeunesse-128801) | The programme assigns ages to 16 January and 13 February. It does not identify the 23 January workshop. |

The two separate overnight holds are IDs 128750 and 128889. In both cases the end precedes the start on the same source date. This review makes no inference about the closing day.

The independent checks run with `node --test tests/eligibility.test.mjs`. On an editorial refresh, compare the language of each changed event, confirm split windows against the full event and confirm that all keys remain mapped before replacing the review digest. The derived records are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Source data by the Direction de la Communication, Ville de Paris.
