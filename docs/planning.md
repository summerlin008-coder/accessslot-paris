# Multi-commitment checks for Reading Night

The planner checks all five [reviewed sessions](data.md) against the **same Paris evening, 23 January 2027**. A proposed change is a what-if result. It has no calendar or booking capability. It never changes the event times, your access requirements, anyone’s age, the reservation rules or the requested buffer.

## A three-step review

1. Start with the example adult, reduced-mobility access required, busy from 18:15 to 19:15 and a 30-minute buffer. The early reading overlaps by 45 minutes. The late reading starts 45 minutes after the commitment.
2. Add a second manual commitment from 21:05 to 22:00. No session fits as entered. The 20:00 reading ends at 20:45, leaving only 20 minutes. Starting the second commitment 10 minutes later, at 21:15, would restore the full 30-minute gap. The 19:30 musical programme at François Villon would instead require finishing the first commitment at 19:00, a change of 15 minutes.
3. Remove the second manual commitment and add the [synthetic example calendar](../public/engine/example.ics) to the original 18:15–19:15 interval. The evening call in New York converts to 21:05–22:00 in Paris. This time it is locked. The 20:00 reading has no one-boundary solution. Only the 15-minute adjustment for the musical programme remains. Requiring sign-language reception also rules out that programme because the listing gives no confirmation.

The example has four synthetic events. A previous-day event, a transparent event and a cancelled event contribute no busy time. No names, addresses or calendar subscriptions are needed for the example.

## How the minimum is established

All times are whole minutes. Each interval includes its start and excludes its end. A gap exactly equal to the buffer is acceptable. Overlapping commitments are counted once when the app reports the length of an overlap. The conflict list keeps each original index so two separate commitments cannot be fixed by changing just one of them.

For a session starting at **S** and ending at **E**, and a required buffer **B**, an earlier commitment must end by **S − B**. A later commitment must begin at or after **E + B**. These are the closest possible boundaries on their respective sides. The engine examines both. A proposal must leave the edited commitment with positive duration, keep the other boundary intact and change only an editable future boundary. It never moves a locked calendar item. Another conflicting interval or any unmet eligibility rule disqualifies the proposal. Every proposed copy goes through the entire check again.

The default limit is 30 minutes. Suggestions are ordered by minutes changed, with catalogue order breaking ties. Actual fits are returned separately in catalogue order. The minimum is for a single start or end change under these constraints. A larger change, multiple changes or moving an entire appointment is outside that search.

## Calendar support and limits

The [local parser](../public/engine/busy-calendar.js) accepts a deliberately bounded subset of [iCalendar 2.0 events](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.6.1).

- It reads one UTF-8 `VCALENDAR` containing individual `VEVENT` entries. It supports explicit UTC, named IANA time zones available to the browser, floating times interpreted in Paris, all-day dates, explicit end times and positive durations. An all-day entry with no end occupies one day. An end date is exclusive. Zone transitions that create missing or ambiguous wall times require an explicit UTC export.
- It ignores cancelled, transparent and out-of-day events. A tentative event occupies time. An event crossing midnight is clipped to the Paris programme day. Boundaries with seconds round outward so a partial minute cannot appear free. Overlapping or touching imported intervals are merged and locked. All-day occupancy is displayed as 00:00–24:00. No preceding or following day is searched for commitments.
- The entire import is rejected for recurrence rules or exceptions, embedded `VTIMEZONE` definitions, unresolved zones, conflicting calendar-zone hints on floating times, unsupported event components, broken event structure or invalid intervals. A timed event needs a positive duration or an end time. For a calendar with these features, export individual events in UTC or enter the relevant hours manually. The parser does not expand series or guess custom time-zone rules.
- Limits are 1 MiB, 2,048 events, 32 distinct non-UTC zone formatters, 40,000 unfolded line breaks and 4,096 characters before a property’s value delimiter. The planner accepts at most 256 combined intervals. A larger import requires a narrower export. The caller should reject a file exceeding `MAX_ICS_BYTES` before reading it and check the combined count before adding imported blocks.
- Only local clock boundaries, lock flags and counts leave the parser. Titles, descriptions, locations, URLs, contact details, alarms and attachments are discarded. The engine performs no network calls, storage writes or uploads. Do not pass the input file, parsed intervals or what-if reports to remote agents. Clear the file input after processing and discard the original text. A matching slot still needs the normal city check and user confirmation before a local save or export.

## Integration

[planning.js](../public/engine/planning.js) adds the following exports without changing the [single-commitment API](../public/engine/schedule.js).

| Call | Result |
|---|---|
| `evaluatePlan(session, prefs, now)` | Eligibility, reasons, union overlap, nearest gap and indexed conflicts. A missing `prefs.busy` uses `busyStart` and `busyEnd`. An empty array means no commitments and a null nearest gap. |
| `analyzePlan(prefs, { now, blockedEventIds, maxMinutes })` | Lists of `fits` and `changes`. Each change contains the session, zero-based interval index, edge, old and proposed clocks, cost in minutes, reason, before and after checks and the proposed busy array. Exclude every event whose city check failed. |
| `parseBusyICS(text)` | Returns `total`, `ignored` and a `busy` array of locked intervals. Error codes are `invalid`, `unsupported`, `timezone`, `recurrence`, `too_many` and `too_large`. No error includes file content. |

The `busy` array replaces the old single interval when supplied. Its items have a `start`, an `end` and optional boolean `locked`. To exclude sessions with compulsory reservations, pass `allowReservation: false`. This preference has no effect on the listing’s admission requirements.

Run the offline tests with Node 24 from the project root.

```sh
node --test 'tests/plan*.test.mjs'
```

The tests include a minute-by-minute comparison against the original single-interval engine, a two-sided buffer check, the synthetic calendar and rejection of ambiguous or incomplete input. Browser tests with Los Angeles, Paris and Shanghai as the host time zone returned the same Paris times.
