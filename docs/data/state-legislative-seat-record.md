# State-legislative seat record

`src/lib/state-legislative-seat-record.ts` is the one place to ask what Left Field holds about a state-legislative seat.

- `stateLegislativeSeatRecord(seatId)` returns the holder and party, next election, last general, last primary, score with reasons, and a list of what is missing. It returns `null` for an unknown id.
- `stateLegislativeSeatSummaries()` returns every seat, scored or not, without the two elections. The priority list uses it, because it reads one file instead of all the returns.

Every value is a `Fact`: either `{ value, sourceIds }`, with ids from `data/source-lock.json`, or `{ value: null, reason }`. A missing count is never 0.

## How the elections are read

- **Last general:** the latest retained general from the seat's current term. A special election counts when it was on a November ballot. Specials on other dates are not retained. A holder who won one has the last regular general instead, and `holder` gives the reason they are not in it. A seat left off the ballot because one candidate remained has its election here with no votes, and the reason in their place.
- **Last primary:** the first round of the latest retained primary of the holder's own party, or the all-party primary. A later round is in `runoff`. A primary older than the last general's year is reported as missing. [Primaries held before 2026](state-primaries-before-2026.md) lists what is on file for seats not up in 2026.
- **Share:** percent of all votes in a general, and of the named candidates' votes in a primary.
- **Lead:** the holder's votes minus those of the first named candidate who did not win a place. It is 0 in a tie, negative for a holder who lost, and missing when nobody could lose.
- **Districts that elect two or more members together:** each voter can mark several names, so share and lead are not two-way margins.
- **Won:** settled by the same rules as the [outcome ledger](outcome-ledger.md). An uncertified count or an unsettled tie gives a reason, not a guess.

A seat id names a seat by its sitting holder, so a vacant seat has no record.
