# Pre-election index against the 2026 generals

Written 2026-12-04. It compares the frozen pre-election index, `priority-index-pre-election-2026-v1` (v1.17, package sha256 `a69ce67ac3bd6ab91d3d3b9b4abdd1638032a3ab721caf485a0c84c4f88f93ef`), with the November 3, 2026 general results. It follows `pre-election-index-primary-assessment-2026-11-06.md`, which covered the primaries.

State-legislative results are the certified canvasses in `state-legislative-general-results-v1` as of release v1.19 (package `d6078e530846fda21513916252b8be615d886ec463188691fce2158f4a3588fb`), 35 jurisdictions. `python3 -I scripts/assess-state-legislative-general-2026.py`, run at the commit that published v1.19 (`94ed72e`), reproduces the state-legislative numbers below. House, Senate and governor results come from a source this repository does not retain; see that section.

**Updated 2026-12-11, 2026-12-12 and 2026-12-18** with ten more states, in "Update, December 11", "Update, December 12" and "Update, December 18" below. Every other section is as of December 4.

## Short answer

- **The order held up.** Of the 63 Republican-held state-legislative seats scored 70 or more, 54 flipped to a Democrat. The top 200 seats held 156 of the 287 flips. House seats on unchanged lines did as well: all 4 seats scored 70 or more and 16 of the 17 scored 50 to 69.9 flipped.
- **The level did not.** The score is set for a neutral year: in most states it reaches 50 at about R+9 and 0 at R+25. In 2026 the median seat swung 12.8 points toward Democrats, so seats out to about R+12 flipped as often as not, and 134 of the 287 flips (47%) came from seats scored under 50. The wave moved the line; it did not scramble the order.
- **The score is the baseline margin.** No state campaign-finance or alignment evidence is retained, so for nearly every Republican-held state-legislative seat the score is 0.78 × competitiveness. The plain baseline margin ranks the flips just as well.
- **Two blind spots cost flips.** 691 Republican-held seats had no Democrat on the baseline ballot and scored near 0; 25 of them flipped. And 8 of the 192 seats scored 50 or more had no Democrat on the 2026 ballot, so they could not flip.

## State legislatures

### What counts

A seat counts when v1.17 scored it, its state has certified 2026 returns, and exactly one 2026 general contest exists for its district and position. Each seat's baseline is the contest v1.17 scored it on, read from the v1.17 projection at commit `ca42977`. Winners are the top places of the certified count. A seat "flipped" when a Republican held it before the election and a Democrat won it.

3,842 seats count: 3,455 single-seat and 387 in multi-member districts (MD, VT, SD House, AZ House, ND House), which are left out of the rates below. Of the single-seat contests, 1,868 were Republican-held and 1,587 Democratic-held. Left out entirely: 501 seats with no 2026 contest (mostly Senate seats not up this year, plus uncontested races that have no general-election line in the state's file, such as Florida's) and one Georgia seat headed to a runoff.

### Republican-held seats

287 of 1,868 flipped to a Democrat; 10 more went to an independent or other candidate.

| Score | Seats | Flipped | Share | No Democrat on the 2026 ballot |
|---|---|---|---|---|
| 70+ | 63 | 54 | 86% | 3 |
| 50–69.9 | 129 | 99 | 77% | 5 |
| under 50 | 1,676 | 134 | 8% | 494 |

A two-sided Fisher exact test of the 70+ band against the rest gives p ≈ 9 × 10⁻³⁷. The top 50, 100, 200 and 400 seats by score held 41, 85, 156 and 242 flips (14%, 30%, 54% and 84% of all flips).

How well each measure orders the seats, as the chance that a randomly chosen flipped seat ranks above a randomly chosen held one (AUC; 0.5 is chance). "Within state" compares seats only with others in the same state.

| Measure | AUC, pooled | AUC, within state |
|---|---|---|
| Score | 0.910 | 0.917 |
| Baseline margin | 0.903 | 0.919 |
| Competitiveness | 0.912 | 0.917 |
| Cross-chamber rank | 0.907 | 0.911 |

Against the 2026 margin itself (the 1,366 Republican-held seats with both parties on the 2026 ballot), the Spearman correlation is 0.676 for the score and 0.711 for the baseline margin. The score adds nothing measurable over the margin it is built from.

### Where the wave reached

| Baseline margin | Seats | Flipped | Mean score | Median swing to D |
|---|---|---|---|---|
| Democrat led the baseline | 5 | 3 | 79.6 | 10.6 |
| R+0 to R+5 | 108 | 94 | 70.8 | 11.9 |
| R+5 to R+10 | 99 | 66 | 54.6 | 12.5 |
| R+10 to R+15 | 114 | 57 | 38.9 | 12.5 |
| R+15 to R+25 | 216 | 37 | 16.8 | 14.5 |
| R+25 to R+50 | 469 | 5 | 2.0 | 13.2 |
| R+50 or more | 166 | 0 | 2.6 | 12.4 |
| No Democrat on the baseline ballot | 691 | 25 | 2.4 | — |

Across the 1,663 single-seat contests, held by either party, with both parties on both the baseline and the 2026 ballot, the median swing toward Democrats was 12.8 points (mean 12.8, standard deviation 7.3). It varied by state, from 24.9 in Utah and 24.0 in Alabama to 6.5 in Michigan and 4.3 in Wyoming. Seats in the R+10 to R+15 band flipped half the time: that is where the even-odds line sat this year. The index's 50-point line sits at about R+9.

A uniform-swing rule shows the same thing. Shift every baseline margin 12.8 points toward Democrats and call a flip wherever the shifted margin favors them: that calls 263 flips, 193 correctly, against 262 actual flips among seats with a Democrat on the baseline ballot. The top 263 seats by score held 197 flips. So a wave adjustment does not improve the order; it tells you how far down the list to go. With no shift the rule calls 3 flips.

### Blind spots

- **No Democrat on the baseline ballot.** 691 Republican-held seats had an uncontested baseline, so their margin reads R+100 and they score near 0 whatever the district's lean. A Democrat ran in 345 of them in 2026, and 25 won. Of the 26 flips in seats scored 0, 21 had such a baseline, among them AZ Senate 27, CT Senate 21, IL Senate 33 and KS House 43.
- **No Democrat on the 2026 ballot.** Three seats scored 70 or more had no Democratic candidate: MA House 1st Bristol (76.8), RI House 21 (74.3) and MA Senate Third Bristol and Plymouth (72.7). Five more scored 50 to 69.9. The 2026 primary results the project already retains name the candidates, so this was knowable before the general.
- **Highest-scored seats that held.** HI House 14 (86), a Republican-held seat a Democrat led in the baseline, went to a candidate outside both parties; the Democrat finished 119 votes behind. ME House 141 (78), HI House 45 (77.7), CT House 65 (76.1) and HI House 40 (72.9) stayed Republican; RI House 15 (77.1) went to an independent.

### Seats added since v1.18

Nine states joined in v1.19 (AZ, FL, IL, KS, MD, MI, MT, WA, WI). This analysis was first run before they were in, so their seats work as a check on fresh data: 21 of 21 Republican-held seats scored 70 or more flipped, 29 of 34 scored 50 to 69.9, and 33 of 410 under 50. The pattern matches the first 26 jurisdictions.

### Democratic-held seats

The Democratic route scores primary vulnerability, not general-election risk, so these seats are context, not a test of it. In a Democratic wave, 11 of 1,587 Democratic-held single-seat contests went to someone else:

| Score | Seats | Lost |
|---|---|---|
| 70+ | 926 | 1 (AK Senate S, to a candidate outside both parties) |
| 50–69.9 | 199 | 0 |
| under 50 | 462 | 10 |

The ten under 50 are swing seats the primary route does not rate: FL House 87, GA House 121 and 128, IA Senate 35, MA House 8th Bristol, ME House 96, MN Senate 4 (by 4 votes; on the recount watch list), NM House 4, SD Senate 27 and VT House Lamoille-3 (to an independent).

By holder rather than seat, the outcome ledger records 10 Democratic holders who lost the general. Four of them lost Washington top-two races to other Democrats: House 29 (Melanie Morgan), House 37 (Sharon Tomiko Santos), House 48 (Amy Walen) and Senate 32 (Jesse Salomon). All four scored 86, the route's top score; 58 Washington Democratic seats scored 70 or more. In a top-two state the general is where an intra-party challenge is decided, so these losses are the kind the route exists to find. CT House 31's Jill Barry, listed as a Democrat on the roster, ran as a Republican and lost to a Democrat.

## Update, December 11: five more states

Release v1.24 added the certified returns of Texas, Missouri, Oregon, Kentucky and Pennsylvania, so 40 of the 47 jurisdictions that elected legislators in 2026 are in (`state-legislative-general-results-v1` package `7cd024f10bb8995ebda9f582b298ad8ac127c1c669b37aa5d0e8ae3b892cc8e1`). The conclusions stand: the score ordered the flips well, no better than the baseline margin, and the swing carried flips far below the 50-point line. The median swing rises from 12.8 to 13.4 points.

`python3 -I scripts/assess-state-legislative-general-2026.py` reproduces the 40-jurisdiction numbers, and adding `--states TX,MO,OR,KY,PA` those for the new states. The script now reads the winners that a runoff or a ranked-choice tabulation names.

### All 40 jurisdictions

4,576 seats count: 4,189 single-seat (2,299 Republican-held, 1,890 Democratic-held) and the same 387 in multi-member districts. 352 of the 2,299 flipped to a Democrat; 10 more went to an independent or other candidate.

| Score | Seats | Flipped | Share | No Democrat on the 2026 ballot |
|---|---|---|---|---|
| 70+ | 65 | 55 | 85% | 4 |
| 50–69.9 | 147 | 117 | 80% | 5 |
| under 50 | 2,087 | 180 | 9% | 563 |

The top 50, 100, 200 and 400 seats by score held 40, 86, 164 and 275 flips (11%, 24%, 47% and 78% of all flips).

| Measure | AUC, pooled | AUC, within state |
|---|---|---|
| Score | 0.918 | 0.930 |
| Baseline margin | 0.915 | 0.933 |
| Competitiveness | 0.921 | 0.930 |
| Cross-chamber rank | 0.916 | 0.925 |

- **Swing.** Across the 2,049 contests with both parties on both ballots, the median swing toward Democrats was 13.4 points (mean 13.3, standard deviation 7.2). Seats at R+12 to R+14 flipped 28 times in 54, so the even-odds line sits near R+13. Shifting every baseline by 13.4 points calls 321 flips, 244 correctly; the top 321 seats by score held 243.
- **Uncontested baselines.** 844 Republican-held seats had no Democrat on the baseline ballot. A Democrat ran in 450 of them in 2026, and 26 won.
- **Democratic-held seats.** 14 of 1,890 went to someone else, up from 11. The three new ones all scored under 50: KY House 95 (26.1), PA House 12 (0) and PA Senate 36 (0).

Two seats in the earlier states joined the count: NC House 62 (scored 56.5), which flipped, and GA House 151 (21), which the runoff settled for the Republican. Recounts and Alaska's ranked-choice tabulations changed no flip.

### The five new states on their own

The first 35 jurisdictions were in hand when this assessment was written, so these five check its conclusions on fresh data. 64 of their 429 Republican-held single seats flipped.

| Score | Seats | Flipped | Share | No Democrat on the 2026 ballot |
|---|---|---|---|---|
| 70+ | 2 | 1 | 50% | 1 |
| 50–69.9 | 17 | 17 | 100% | 0 |
| under 50 | 410 | 46 | 11% | 69 |

| State | Republican-held seats | Flipped | Scored 50 or more | Flipped, scored 50 or more | Median swing to D, all seats |
|---|---|---|---|---|---|
| TX | 92 | 20 | 3 | 3 | 17.9 |
| MO | 118 | 18 | 4 | 4 | 17.8 |
| PA | 112 | 16 | 6 | 6 | 15.1 |
| KY | 80 | 7 | 3 | 2 | 16.5 |
| OR | 27 | 3 | 3 | 3 | 8.1 |

- **The order held.** The score's AUC is 0.971 pooled and 0.969 within state; the baseline margin's is 0.974 and 0.975. 62 of the 64 flips were among the top 100 seats by score.
- **The level missed by more.** The median swing was 15.8 points. 46 of the 64 flips (72%) scored under 50, against 47% in the first 35. Texas is the plainest case: only 3 of its seats scored 50 or more, and 20 flipped.
- **The one miss at 70 or more had no Democrat to vote for.** KY House 88 (76.4) had no Democratic candidate in 2026, the second blind spot above. The other, KY House 31 (73.6), flipped.

Texas's count is the certified canvass, taken before the House 61 recount. The Republican leads there by 7 votes, so that seat (scored 18.1) counts as held and may change.

## Update, December 12: California

Release v1.26 adds California's certified returns (Statement of Vote, certified December 11), so 41 of the 47 jurisdictions are in (`state-legislative-general-results-v1` package `d59e1fb6ec395578471c20d0222eb6168d1ddadda8216d4729ad5ed68f1d55ac`). The conclusions stand and the pooled figures barely move: the median swing is 13.5 points, from 13.4.

`python3 -I scripts/assess-state-legislative-general-2026.py` reproduces the 41-jurisdiction numbers, and adding `--states CA` California's.

### All 41 jurisdictions

4,674 seats count: 4,287 single-seat (2,324 Republican-held, 1,963 Democratic-held) and the same 387 in multi-member districts. 362 of the 2,324 flipped to a Democrat; 10 more went to an independent or other candidate.

| Score | Seats | Flipped | Share | No Democrat on the 2026 ballot |
|---|---|---|---|---|
| 70+ | 69 | 58 | 84% | 4 |
| 50–69.9 | 150 | 120 | 80% | 5 |
| under 50 | 2,105 | 184 | 9% | 569 |

The top 50, 100, 200 and 400 seats by score held 40, 86, 165 and 279 flips (11%, 24%, 46% and 77% of all flips).

| Measure | AUC, pooled | AUC, within state |
|---|---|---|
| Score | 0.917 | 0.929 |
| Baseline margin | 0.914 | 0.932 |
| Competitiveness | 0.920 | 0.929 |
| Cross-chamber rank | 0.916 | 0.925 |

- **Swing.** Across the 2,109 contests with both parties on both ballots, the median swing toward Democrats was 13.5 points (mean 13.4, standard deviation 7.2). Seats at R+12 to R+14 flipped 29 times in 56, so the even-odds line still sits near R+13. Shifting every baseline by 13.5 points calls 334 flips, 254 correctly; the top 334 seats by score held 252.
- **Uncontested baselines.** 850 Republican-held seats had no Democrat on the baseline ballot. A Democrat ran in 454 of them in 2026, and 27 won.
- **Democratic-held seats.** Still 14 lost, now of 1,963: all 73 Democratic-held California seats stayed Democratic.

### California on its own

California elected all 80 Assembly seats and the 20 even-numbered Senate seats. 98 of the 100 count; House 3 and Senate 10 have no holder on the roster. Its top-two general can send two candidates of one party to November. 10 of its 25 Republican-held seats flipped.

| Score | Seats | Flipped | Share | No Democrat on the 2026 ballot |
|---|---|---|---|---|
| 70+ | 4 | 3 | 75% | 0 |
| 50–69.9 | 3 | 3 | 100% | 0 |
| under 50 | 18 | 4 | 22% | 6 |

- **The order held, on few seats.** The score's AUC is 0.827 and the baseline margin's 0.820. 6 of the 7 seats scored 50 or more flipped.
- **The miss at 70 or more was a party switch.** Senate 4 (78) was scored on its 2022 race, in which two Democrats faced each other and Marie Alvarado-Gil won; she now sits as a Republican. A baseline with no Republican on the ballot reads D+100 whoever holds the seat. In 2026 a Republican held it by 3.6 points.
- **The level missed by more.** The median swing was 16.3 points, across 60 contests. 4 of the 10 flips scored under 50: House 70 (48.7), Senate 36 (35.3), House 72 (19.0, by 0.4 points) and House 33 (0; its 2024 race had no Democrat).
- **Top-two ballots.** 6 Republican-held seats had no Democrat in the 2026 general: House 8, 22, 32, 59 and 63 and Senate 12. In each, the June primary sent two Republicans, or a Republican and a candidate of another party, to November. None scored 50 or more.

## Update, December 18: New York, Indiana, West Virginia and New Hampshire

Release v1.27 adds the certified returns of four states, so 45 of the 47 jurisdictions are in (`state-legislative-general-results-v1` package `886b5735611982716bdca55916782b08c73d7d5d771c8f3d213819413532dd5e`). The conclusions stand. The median swing is 13.6 points, from 13.5, and more than half the flips (230 of 438) now come from seats scored under 50.

`python3 -I scripts/assess-state-legislative-general-2026.py` reproduces the 45-jurisdiction numbers, and adding `--states NY,IN,WV,NH` those for the new states.

### All 45 jurisdictions

5,530 seats count: 4,857 single-seat (2,648 Republican-held, 2,209 Democratic-held) and 673 in multi-member districts, 286 of them in New Hampshire. 438 of the 2,648 flipped to a Democrat; 10 more went to an independent or other candidate.

| Score | Seats | Flipped | Share | No Democrat on the 2026 ballot |
|---|---|---|---|---|
| 70+ | 77 | 66 | 86% | 4 |
| 50–69.9 | 172 | 142 | 83% | 5 |
| under 50 | 2,399 | 230 | 10% | 599 |

The top 50, 100, 200 and 400 seats by score held 41, 87, 172 and 311 flips (9%, 20%, 39% and 71% of all flips).

| Measure | AUC, pooled | AUC, within state |
|---|---|---|
| Score | 0.914 | 0.920 |
| Baseline margin | 0.907 | 0.922 |
| Competitiveness | 0.915 | 0.920 |
| Cross-chamber rank | 0.912 | 0.917 |

- **Swing.** Across the 2,413 contests with both parties on both ballots, the median swing toward Democrats was 13.6 points (mean 13.6, standard deviation 7.3). Seats at R+12 to R+14 flipped 34 times in 65, so the even-odds line still sits near R+13. Shifting every baseline by 13.6 points calls 391 flips, 304 correctly; the top 391 seats by score held 303.
- **Uncontested baselines.** 962 Republican-held seats had no Democrat on the baseline ballot. A Democrat ran in 543 of them in 2026, and 35 won.
- **Democratic-held seats.** 16 of 2,209 went to someone else, up from 14. The two new ones both scored 0: NH House Carroll 7 and NY House 119.

### The four new states on their own

76 of their 324 Republican-held single seats flipped.

| Score | Seats | Flipped | Share | No Democrat on the 2026 ballot |
|---|---|---|---|---|
| 70+ | 8 | 8 | 100% | 0 |
| 50–69.9 | 22 | 22 | 100% | 0 |
| under 50 | 294 | 46 | 16% | 30 |

| State | Republican-held seats | Flipped | Scored 50 or more | Flipped, scored 50 or more | Median swing to D, all seats | Score AUC |
|---|---|---|---|---|---|---|
| IN | 91 | 20 | 3 | 3 | 21.8 | 0.844 |
| NH | 57 | 27 | 15 | 15 | 14.5 | 0.978 |
| NY | 69 | 16 | 8 | 8 | 10.8 | 0.915 |
| WV | 107 | 13 | 4 | 4 | 16.2 | 0.815 |

- **Every seat scored 50 or more flipped,** 30 of 30. The highest-scored holds were WV House 67 (49.6) and NY Senate 7 (45.9).
- **Below 50 the order was looser.** The score's AUC is 0.904 pooled and 0.875 within state, against 0.917 and 0.929 in the first 41 jurisdictions. Indiana and West Virginia pull it down. The baseline margin does no better (0.881 and 0.866). Six flips scored 0: NY House 49, NY Senate 9 and WV House 12, 27, 50 and 58. West Virginia's House 50 had no Republican on the 2026 ballot.
- **The level missed by more.** The median swing was 14.8 points, and 46 of the 76 flips (61%) scored under 50. Indiana swung furthest, 21.8 points: 20 of its Republican-held seats flipped and only 3 had scored 50 or more.
- **Uncontested baselines.** 112 of the 324 had no Democrat on the baseline ballot. A Democrat ran in 89 of them in 2026, and 8 won.

**New Hampshire's multi-member districts** are left out of the rates above, because the returns do not say which holder a winner replaced. They hold 286 of the seats counted here, in 103 districts; 170 were Republican-held. All 15 Republican-held seats scored 70 or more were in districts where Democrats won every seat. Of the 34 scored 50 to 69.9, 30 were in districts where Democrats won most of the seats.

## House, Senate and governor

These results are not retained here. Winners and votes come from Wikipedia's national and per-state 2026 election articles, read through its API on 2026-12-04 between 17:05 and 17:12 UTC (revision ids recorded). Every winner was then checked against NBC News's AP-based results pages: no party mismatches across all 435 House, 35 Senate and 36 governor races, and 11 vote totals were corrected. 121 House races were also checked against official state files. Many states have not certified their federal results, so treat this section as a one-off check, not part of the index.

Democrats won 260 House seats and Republicans 173; LA-5 and LA-6 go to runoffs. 47 seats went from Republican to Democratic and 2 the other way (ME-2, TN-9). The national House vote was about D+14.

### House, Republican-held seats

The House route uses the same weights as the legislatures: the components present among competitiveness (0.45), cash vulnerability (0.20), local context (0.15) and state contestation (0.20) are renormalized and scaled by 0.6 + 0.4 × their weight. Most seats have only the first two, which gives 0.86 × (0.69 × competitiveness + 0.31 × cash vulnerability). Competitiveness comes from the 2024 presidential margin on the 119th Congress lines. Nine states elected their 2026 delegations on new lines (AL, CA, FL, LA, NC, OH, TN, TX, UT), so most of their scored districts are not the ones that voted. The table shows all seats and, separately, the seats in the 41 states that kept their lines. The 430 rows in the snapshot omit CA-03, CA-14, FL-20, GA-13 and TX-23.

| Score | All seats | Flipped | States that kept their lines | Flipped |
|---|---|---|---|---|
| 70+ | 4 | 4 | 4 | 4 |
| 50–69.9 | 25 | 22 | 17 | 16 |
| under 50 | 188 | 21 | 104 | 10 |
| Total | 217 | 47 | 125 | 30 |

- AUC: 0.903 for the score and 0.920 for the 2024 presidential margin across all seats; 0.966 and 0.976 in the states that kept their lines. As in the legislatures, the score orders seats well and the cash term adds nothing measurable.
- The top 10, 25, 50 and 100 seats held 9, 22, 34 and 42 flips.
- The median swing against the 2024 presidential margin was 14.2 points (13.4 in the states that kept their lines). In those states, seats from R+0 to R+10 flipped 19 of 20 times, R+10 to R+15 5 of 15, R+15 to R+20 3 of 13, and nothing beyond R+20 (0 of 74).
- The five lowest-scored flips were all in redrawn states: NC-03 (12.0), CA-01 (15.8), UT-01 (18.3), NC-05 (19.3, though its own lines did not change) and TN-04 (19.7). In the states that kept their lines the lowest were KY-06 (31.1, R+15.0), IN-05 (32.7, R+16.8) and CO-04 (32.8, R+18.3).
- The highest-scored holds were CA-40 (63.8, redrawn), FL-07 (55.0) and CO-03 (53.8), the last two on unchanged lines.

Democratic-held House seats lost in the general: ME-02 (AIPAC-supported blue, 73.7), TN-09 (deep blue, 64.1, redrawn) and TX-32 (deep blue, 64.6, redrawn; its holder had already lost the primary). LA-06 goes to a runoff. Again, these routes score the primary.

### Senate

22 Republican-held seats were up, including the Florida and Ohio specials; 9 flipped (AUC 0.915). Both seats scored 50 to 69.9 flipped (Maine 63.1, North Carolina 53.8). The other 7 flips scored under 50: Alaska, Iowa, Kansas, Mississippi (12.3), Ohio, South Carolina (22.2) and Texas. The highest-scored hold was Florida (38.8). None of the 13 Democratic-held seats changed party.

### Governors

18 Republican-held governorships were up; 6 flipped (AUC 0.792). Of the three scored 70 or more, Georgia (75.3) flipped and New Hampshire (78) and Vermont (78) held; both are Republican-held in states that lean Democratic. Nevada (68.3) flipped, and 4 of 14 under 50 flipped (Alaska, Iowa, Ohio, Texas). None of the 18 Democratic-held governorships changed party. With 18 and 22 seats, the Senate and governor figures can move a lot on one race.

## Recommendations

Recommendations 1 to 4 are implemented in v1.20 (`priority-index-release-v1.20-2026-12-05.md`). The fifth waits for the 120th Congress roster.

1. **Show a wave-adjusted view beside the score.** The order is sound, but the bands assume a neutral year. Report how many seats are in play at an assumed national swing (for example, the generic-ballot lead) by shifting the baseline margins before computing competitiveness. At this year's 12.8 points, an R+12 seat would score as a toss-up, as an R+0 seat does now, and seats out to about R+38 would score above 0.
2. **Stop reading an uncontested baseline as safe.** A seat whose baseline had no Democrat scores near 0, which reads as "safe" whether the district is R+5 or R+60. Carry such seats with their own status, or use another retained contest for the district, so a reader does not take 0 for "safe". 25 flips came from these seats.
3. **Flag high-scored seats with no Democratic candidate** once filing closes, using the primary results already retained. Eight seats scored 50 or more had none in 2026.
4. **Say plainly that the state-legislative Republican route is a margin ranking** until state finance or alignment evidence is retained; the House cash term also added nothing this cycle.
5. **Score the new House lines.** The planned 120th Congress model (post-election runbook) should use the 2026 district lines; the five lowest-scored House flips were all in redrawn states.

What v1.20 did:

1. The state-legislative summary and the Method page give the number of ranked Republican-held seats at 50 and at 70 when every baseline margin moves by 4, 8 or 12.8 points either way. At +12.8, 991 seats reach 50, against 416 at no swing. 1,028 of the 2,139 baselines are 2026 races, which already carry this year's swing.
2. A Republican-held seat whose baseline race had no Democratic candidate gets the status `no_democrat_in_baseline` and is not ranked (966 seats). An older contest does not replace it: only 40 of the 691 such seats in this assessment had an older contest with a Democrat, and only 1 of the 25 flips did. The score also no longer lets an older race stand in for a seat whose term the newest cycle covers, which removed Florida's stand-ins (and those in OK, HI, DC, NC and TN).
3. A ranked Republican-held seat up in 2026 with no Democratic filer in the retained 2026 primaries carries `noDemocratFiled`, and its brief says so (35 seats; one, KY House 88 at 76.4, scores 50 or more). Seats whose 2026 general is retained carry that race as their baseline instead: all eight seats counted above are now `no_democrat_in_baseline`. Two two-member districts, which the rates leave out, also scored 50 or more with no Democrat in 2026: SD House 27 (78) and VT House Washington-1 (76.4). In each, the holder who won again (Liz May, Kenneth Goslant) is now `no_democrat_in_baseline`, and the other holder (Peri Pourier, Anne Donahue) waits as `roster_predates_contest` because that seat changed hands.
4. The Method page says the Republican state-legislative score is a margin ranking until state finance or alignment evidence is retained, and that the House cash term has not yet shown it adds information.
5. Not done: the House model is frozen to the 119th Congress until January 3, 2027. Tracked in issue #48 and the post-election runbook.

Corrected 2026-12-05: the first version gave the House formula as 0.7 × (0.75 × competitiveness + 0.25 × cash vulnerability), which predates v0.9.

Corrected 2026-12-18: the 2026-12-05 edit also moved Missouri into the redrawn states, which was wrong. Missouri's August primary used a map drawn in 2025. Its general election used the 2022 map, the one v0.11 scores, after the state's Supreme Court blocked the new one ([Ballotpedia, November 24](https://news.ballotpedia.org/2026/11/24/democrats-on-track-to-net-16-to-18-u-s-house-seats-in-nine-states-that-used-new-congressional-maps-this-year/)). The certified returns agree: MO-05 voted only in Clay and Jackson counties and Kansas City (`data/source/rapid/state-general/mo/2026-general-results-by-county-layout.txt`). The figures for the states that kept their lines are the first version's again. The seat counts, flips and AUCs were recomputed from retained files on this date and match; the swing and margin-band figures were not, because the House votes are not retained. No conclusion changed. See `house-district-presidential-2026-lines-2026-12-18.md`.

## What this does not show

- **One cycle, one wave.** A ranking that worked at about D+14 nationally may sort a neutral year differently, and the even-odds line will sit somewhere else next time.
- **Who won.** A flip means a Democrat won the seat, not that the left candidate did. The index's purpose is broader than party control; this test only checks the general-election route.
- **Cause.** Since the score is the margin, the result says the margin worked. It says nothing about the weights the score cannot use yet.
- **Missing states.** Ohio and Nevada are not yet retained (see `priority-index-release-v1.27-2026-12-18.md`). Multi-member districts are left out of the rates.
- **Federal figures.** They rest on an unretained secondary source checked against news results, before most states certified.
