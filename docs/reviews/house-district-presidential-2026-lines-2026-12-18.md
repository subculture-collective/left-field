# 2024 presidential vote by House district on the 2026 lines — 2026-12-18

## Outcome

`house-district-presidential-2026-lines-v1` gives the 2024 presidential margin for all 435 House districts on the lines used in the November 2026 general election. No published score uses it yet. House v0.11 still scores the 119th Congress on its own lines, and the House model for the 120th Congress (#48) will read this artifact.

- **145 districts in nine states changed:** Alabama, California, Florida, Louisiana, North Carolina, Ohio, Tennessee, Texas and Utah. The other 290 have the same votes as in the sheet retained for the 119th Congress.
- **Harris carried 201 of the new districts and Trump 234.** The median district is R+4.5.
- **Nine states, not ten.** Issue #48, the runbook and the 2026 general assessment listed Missouri as redrawn. Its August primary used a map drawn in 2025, but its general election used the 2022 map. Those statements are corrected in this change.

## Sources

The Downballot calculates the presidential vote for every House district. Two kinds of file are retained, both downloaded on 2026-12-18:

- **The national sheet** ([`downballot-presidential-2024-by-cd-2026-lines-csv`](https://docs.google.com/spreadsheets/d/1eZfaFI-c-PFOoKx1-zZA2MP0_dxRq_LVK0re3BOQqy0)): one row per district. It was [announced on July 9, 2026](https://www.the-downballot.com/p/the-downballot-releases-presidential). The sheet is edited in place, and its member names already show November's winners, so the retained bytes are the reference.
- **One county table per redrawn state**, from that state's workbook: the vote for each county, or part of a county, in each district.

| State | Districts changed | Harris districts, old → new | Counties | Harris / Trump votes against the Clerk | County table |
|---|---|---|---|---|---|
| Alabama | 4 of 7 | 2 → 1 | 67 | -1 / 0 | [`downballot-al-presidential-2024-by-2026-cd-by-county-csv`](https://docs.google.com/spreadsheets/d/1web6i3aNqL4iOflVm-Vw7o9gQ1W3uXqjyENkBnDsqFw) |
| California | 49 of 52 | 41 → 47 | 58 | +2 / 0 | [`downballot-ca-presidential-2024-by-2026-cd-by-county-csv`](https://docs.google.com/spreadsheets/d/1HFC7LLKVhDKwPPQFjMCyRlt9ZAaii7xrQ-Bn4Hl6cZw) |
| Florida | 21 of 28 | 8 → 4 | 67 | +1 / -1 | [`downballot-fl-presidential-2024-by-2026-cd-by-county-csv`](https://docs.google.com/spreadsheets/d/1tA5_UgYorDvTEfJd5Q5nIx6Sxx8c1r_rV5gNRqFWpW8) |
| Louisiana | 6 of 6 | 2 → 1 | 64 | -1 / 0 | [`downballot-la-presidential-2024-by-2026-cd-by-county-csv`](https://docs.google.com/spreadsheets/d/1sYWgdTFU3uqd3lSDGp_pCdukidiKGWEUeGIhX2pWlWQ) |
| North Carolina | 2 of 14 | 3 → 3 | 100 | -4 / -13 | [`downballot-nc-presidential-2024-by-2026-cd-by-county-csv`](https://docs.google.com/spreadsheets/d/1BSzUxbe7vegymDEatJKFyGvJKO748RPujcJYvnFp3Y0) |
| Ohio | 14 of 15 | 4 → 3 | 88 | +2 / +1 | [`downballot-oh-presidential-2024-by-2026-cd-by-county-csv`](https://docs.google.com/spreadsheets/d/13Eo-aFP037lDWPJ9gWgB3ak_P3ROB4R9i_mnnDOXWM4) |
| Tennessee | 8 of 9 | 1 → 0 | 95 | -1 / -1 | [`downballot-tn-presidential-2024-by-2026-cd-by-county-csv`](https://docs.google.com/spreadsheets/d/1OJZAmCbALwQN9x39GQz-7rIdFcA0lFqMt0NGU4a0LlA) |
| Texas | 37 of 38 | 11 → 8 | 254 | -100 / -103 | [`downballot-tx-presidential-2024-by-2026-cd-by-county-csv`](https://docs.google.com/spreadsheets/d/10OEwH1xjBSlzdjH2v8EoGxtZxAwg50G2CPQvi4P8ovQ) |
| Utah | 4 of 4 | 0 → 1 | 29 | -1 / 0 | [`downballot-ut-presidential-2024-by-2026-cd-by-county-csv`](https://docs.google.com/spreadsheets/d/1fOPK-c6Sn-xwXRKS-0X_GE9vRoqrp-VDfnCV3LEZY14) |

License: The Downballot's posts give no reuse terms, so the files are recorded as `unknown`, like the sheet already retained for the 119th Congress.

## Checks on every build

1. Each printed margin must follow from the district's votes.
2. In each redrawn state, the county parts must add up to the district, within 2 votes for rounding.
3. In each redrawn state, the districts must add up to the House Clerk's official statewide vote for Harris and for Trump, within 0.01% of the state's vote. The largest gap is 103 votes out of 11.4 million, in Texas.
4. Only the nine states may differ from the sheet for the 119th Congress.

## Which lines were used in November

- The [Census Bureau](https://www.census.gov/geographies/mapping-files/2027/dec/rdo/120-congressional-district-bef.html) publishes 120th Congress block files for the states that changed their plans: the same nine. It regenerated its national file on October 7, 2026 to carry the Missouri plan used in the 2026 congressional elections, which is unchanged from 2022 and 2024.
- [Ballotpedia](https://news.ballotpedia.org/2026/11/24/democrats-on-track-to-net-16-to-18-u-s-house-seats-in-nine-states-that-used-new-congressional-maps-this-year/) (November 24, 2026) counts nine states that used new maps in the general election, the same nine. It says Missouri used its 2022 map.
- The Downballot titles the workbooks of those nine states "2024 pres-by-2026-CD" and the other 41, Missouri included, "2024 pres-by-CD".
- Missouri's certified returns put MO-05 in Clay and Jackson counties and Kansas City only, as on the 2022 map (`data/source/rapid/state-general/mo/2026-general-results-by-county-layout.txt`).

## Does it describe the new seats better?

The national sheet names each district's November winner. Among the 218 Republican-held seats House v0.11 ranks, 47 elected a Democrat. The 2024 margin on the new lines orders those flips better than the margin on the old lines (AUC 0.953 against 0.920). This is a check, not a model input.

## Limits

- The assignment of precincts to districts is The Downballot's. The checks above test its sums, not each precinct. Its published methodology document was last updated in April 2025 and does not yet describe the 2026 lines.
- The sheet has no 2020 result for any district in the nine redrawn states, so their baseline rests on 2024 alone.
