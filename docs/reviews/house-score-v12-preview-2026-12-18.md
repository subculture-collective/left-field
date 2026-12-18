# House v0.12 preview: the 120th Congress on the 2026 lines — 2026-12-18

## Outcome

The House model for the 120th Congress is built and tested. **It is not published.** The House that won in November is seated on January 3, 2027, and the builder refuses a roster that is not that House. The live index still shows v0.11, which scores the 119th Congress.

The numbers below come from a stand-in roster: the member The Downballot's sheet names in each district, with the retained record of anyone already serving. They show how the model behaves. They are not results, and no published file reads them.

## What the model uses

| Input | Source | Seats with a value (preview) |
|---|---|---|
| 2024 presidential margin on the 2026 lines | `house-district-presidential-2026-lines-v1` | 435 of 435 |
| The member's own 2026 Democratic primary | `state-primary-results-2026-v1`, and the party labels in California's and Washington's certified files | 258 of 260 Democrats |
| Cash on hand | FEC candidate summary in the refresh pointer | 434 of 435 |
| Voting alignment | 119th House trackers, carried by person | 179 of 260 Democrats |
| AIPAC support | 119th House evidence, carried by person | 171 of 260 Democrats |
| State contestation and at-large local context | as in v0.11, Republican route only | 35 and 3 of 175 Republicans |

The weights are those of the Senate model, plus v0.11's AIPAC-supported route. Seats are next contested in 2028.

## Two rules that differ from the other layers

**California and Washington holders get a primary value.** Their top-two primary puts every party on one ballot, and the retained results carry no party. The certified files behind them print it. v0.12 takes the member's share among the Democrats on that ballot. For example, Adam Smith (WA-09) took 79.0% of the votes cast for Democrats, so primary feasibility is 21.0. Kshama Sawant ran there as an Independent and is not counted.

**A missing primary value costs coverage.** In the first draft it did not: the blue baseline stood in for it at full weight, and 11 of the 15 highest scores were seats with no primary value. The model now drops that part of the weight, so the score pays the same coverage penalty as for any other missing input. With Arizona's and Michigan's primaries retained (v1.28), only two Democrats are affected: LA-02 and NH-01.

The state-legislative model keeps the blue baseline at full weight and marks such seats "no primary evidence", as the owner decided on 2026-12-11. The House seats get that mark too, once v0.12 is live.

## What the preview shows

- **435 seats: 260 Democrats and 175 Republicans.** 145 districts have new lines.
- **New members rank high.** 80 Democrats are new. Eight of the ten highest scores are theirs, because they have no voting record and no AIPAC evidence yet, and several won close primaries. Some won with left endorsements: Melat Kiros (CO-01, 79.9) was endorsed by DSA. The score cannot tell them from any other newcomer. Each brief says that the member has no graded voting record and that the score is not a judgment of them.
- **Republican-held seats score lower than before.** The highest is ME-02 at 60.4; v0.11's highest was 78.6. Democrats won 47 of the 218 Republican-held seats v0.11 ranks, most of them the competitive ones.
- **TX-28 stays on the AIPAC-supported route** (Henry Cuellar, 76.7) although Trump carried the new district by 10.4 points. v0.11 treats it the same way.

## For the owner to decide before January

**1. How should the index show new members with no voting record?** The model ranks them, with the note above. The alternative is to list them without a rank until the trackers grade them. **Recommendation: rank them.** The Senate and state legislatures also rank seats with missing inputs.

**2. Should a missing primary value cost coverage in the House?** v0.12 says yes, unlike the state-legislative model. **Recommendation: keep it.** It affects few seats, and without it they lead the list.

## Limits

- Alignment and AIPAC evidence date from the 119th House, and will age until the trackers cover the 120th.
- Cash stays on the 2026 FEC cycle until first-quarter 2027 reports are in.
- First-round primary shares describe 2026 electorates. In the redrawn states that is the electorate of the new district.
- Missouri's August primary used the map drawn in 2025, but its members were elected on the 2022 map. The primary shares of MO-01 and MO-05 therefore describe a somewhat different district.
- Louisiana held no House primary in 2026; its House race moved to the November ballot.
