# Priority Index v1.25 — 2026-12-11

## Outcome

The safest Democratic-held state-legislative seats no longer tie at 86. On the owner's decision of 2026-12-11, the Democratic route's blue baseline for state legislatures keeps rising past D+30. Seats with no primary evidence are now marked as such on the Priority Index. Only Democratic-held state-legislative scores change; House, Senate, governor and Republican-held scores do not.

House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48). This release retains `fec-candidate-summary-2026-20261211` but does not apply it to House or Senate cash.

## The change

The blue baseline turns a seat's own-race margin into 0 to 100. Until now it rose 4 points per point of margin from D+5 and reached 100 at D+30. A seat at D+30 and a seat no Republican contested scored the same, so every Democratic-held seat at D+30 or more with no primary value scored 86, the route's ceiling.

For state legislatures the baseline now rises 4 points per point of margin from D+5 to 90 at D+27.5, as before, then evenly to 100 at D+100, an uncontested race. A seat at D+27.5 or below keeps its score. The shared curve that House, Senate and governor seats use does not change (`ownRaceBlueBaselineScore` in `src/rapid-acquisition/state-legislative-score-v01.ts`).

## Why

In the 2026 primaries the plain margin ordered which Democratic legislators lost slightly better than the score did, because the score stopped moving at D+30 and the margin did not (`pre-election-index-2026-results-update-2026-12-06.md`). Replaying the frozen v1.17 scores with the new curve, on the 1,934 settled state-legislative seats outside the four states whose snapshot already held the 2026 primary (44 losses):

| Baseline curve | AUC for primary losses | Largest tie |
|---|---|---|
| 100 at D+30 (until now) | 0.576 | 1,069 seats |
| 90 at D+27.5, then to 100 at D+100 (this release) | 0.601 | 291 seats |
| Margin alone | 0.611 | — |

Other shapes above D+30 gave AUCs from 0.598 to 0.608. The shape matters less than letting the margin count at all, so this release keeps the scores below D+27.5 as they were. 44 losses is a small sample; read the gain as "closer to the margin", not as a measured improvement.

## Score changes

1,487 of the 2,771 scored Democratic-held legislative seats moved, all down, by 0.1 to 8.3 points. No seat changed status, and no Republican-held seat moved.

| | v1.24 | v1.25 |
|---|---|---|
| Seats at 86 | 603 | 143 |
| Seats at 70 to 85.9 | 138 | 560 |
| Seats at 50 to 69.9 | 1,422 | 1,460 |
| Seats under 50 | 608 | 608 |
| Largest tie | 1,104 at 60.2 | 330 at 60.2 |
| Distinct scores | 409 | 503 |

- **Seats with no primary value** (493 moved) fall the most. A seat at D+63 now scores 81.6, not 86.
- **Seats with a primary value** (994 moved) fall by at most 5.8. An unopposed holder at D+63 scores 57.1, not 60.2.
- **Across chambers.** Before, the top 500 of the whole index were all state legislators tied at 86. Now 8 House seats and one governorship are in it. 176 of the 580 House, Senate and governor seats rose in rank, all through state-legislative seats falling past them; NY-16 rose from 605 to 295 and NY-13 from 606 to 309.

## No primary evidence

991 Democratic-held legislative seats have no primary value: 657 with no retained primary for the seat (Virginia, New Jersey and Mississippi elect in odd years; New Hampshire, Michigan and Arizona's 2026 primary files are not retained; and four-year seats not up in 2026), 151 on top-two or top-four ballots, 128 in multi-member primaries, 44 whose holder was not found in their primary and 11 with no contest retained. The Priority Index list and each seat brief now mark them "no primary evidence", next to the existing "no Democrat filed" mark.

## Read before this leaves draft

1. **The remaining ties are real.** The 143 seats at 86 and 330 at 60.2 all had an uncontested general (D+99.7 or more), and the 60.2 group was also unopposed in the primary. The evidence does not separate them.
2. **Democratic legislative seats move down the whole index.** No score rises, so House, Senate and governor seats gain rank. That is the intended effect of breaking the tie, but it changes the top of the list.
3. **The shape is a choice.** 90 at D+27.5 was picked to leave lower scores untouched. A straight line from D+5 to D+100 scored 0.608 in the replay but would move every seat above D+5.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `senate-score-v01-projection-v1`: 209,011 bytes; SHA-256 `6b6278b8336e27fb2429c33a04e94d744dadabb03245a46d2f5b4b2fcf27f7ca`; package `a57884bdd1ac798684ddf9ce288ee463398051601f6afdf44ea3eab24ea079fb` (unchanged)
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `f7ee3ccef4f26171fda63e15d569747f8b25be58d46f35c8746c2bfe405abc53`; package `52d55d0e3ff07566984ad24bd34ac4b2165e085ad1200f7e2b593de9e551d991` (unchanged)
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `2981cda79e3ed8b026caf942ae5275e4fe77c8f9748562f856fe92e0e1e8136d`; package `d4c2fdaa264b5a79d4bfc60c4d54cfa823a0c6a2683fc52a2e4f3fc59dc42884` (unchanged)
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `b9d52c119f61286c3e0dcec0716f9dc688276f1af53f64b7211d3b378d91f800`; package `ed7eb64358bec3aa28a1cd3bac3eee53fed64d989870a8d59edde7e9f0f321b6` (unchanged)
- `state-legislative-roster-v1`: 6,086,540 bytes; SHA-256 `20f2fc7d5901491f8c14626bc98b4a7f3df31657b81c941f1b40dd64900a86e5`; package `dba67e3d22fd320ae22524b76e09821ca3556fa413051a46824dbeb8d6c1db7b` (unchanged)
- `state-legislative-general-results-v1`: 13,185,124 bytes; SHA-256 `a8b1e33193b7cd515759382c3665cb811f3c16699678caf2d04d96c59e0cde53`; package `7cd024f10bb8995ebda9f582b298ad8ac127c1c669b37aa5d0e8ae3b892cc8e1` (unchanged)
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,396,856 bytes; SHA-256 `031f5dfef2007fee32e01ebeebf3e8df7164a8f6268516f54acb45540494330e`; package `9eeea4f49abb4a1f2b160331018528c31b31d5109ff7f98e8f3416a011f10dd2`
- `seat-outcome-ledger-v1`: 10,429,341 bytes; SHA-256 `00c4c187cdd10c9893e37fef844492fb5902cc8e12897d5fe6dff6145c593455`; package `a523a2807d6decb57c642bdf2faf63edd89713abc4eb5adad0a613b3bbc34d29` (unchanged)

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,609 seats up in 2026 as of 2026-12-11: 1,679 without retained evidence, 178 lost a primary, 16 ran for another office, 335 lost the general, 3594 won, 807 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-11 --skip-download
npm run rapid:publish -- --version v1.25 --date 2026-12-11
npm run data:verify
npm run test:fast
```
