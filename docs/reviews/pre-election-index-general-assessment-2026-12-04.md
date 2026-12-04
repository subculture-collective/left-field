# Pre-election index against the 2026 generals

Written 2026-12-04. It compares the frozen pre-election index, `priority-index-pre-election-2026-v1` (v1.17, package sha256 `a69ce67ac3bd6ab91d3d3b9b4abdd1638032a3ab721caf485a0c84c4f88f93ef`), with the November 3, 2026 general results. It follows `pre-election-index-primary-assessment-2026-11-06.md`, which covered the primaries.

State-legislative results are the certified canvasses in `state-legislative-general-results-v1` as of release v1.19 (package `d6078e530846fda21513916252b8be615d886ec463188691fce2158f4a3588fb`), 35 jurisdictions. `python3 -I scripts/assess-state-legislative-general-2026.py` reproduces every state-legislative number below. House, Senate and governor results come from a source this repository does not retain; see that section.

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

## House, Senate and governor

These results are not retained here. Winners and votes come from Wikipedia's national and per-state 2026 election articles, read through its API on 2026-12-04 between 17:05 and 17:12 UTC (revision ids recorded). Every winner was then checked against NBC News's AP-based results pages: no party mismatches across all 435 House, 35 Senate and 36 governor races, and 11 vote totals were corrected. 121 House races were also checked against official state files. Many states have not certified their federal results, so treat this section as a one-off check, not part of the index.

Democrats won 260 House seats and Republicans 173; LA-5 and LA-6 go to runoffs. 47 seats went from Republican to Democratic and 2 the other way (ME-2, TN-9). The national House vote was about D+14.

### House, Republican-held seats

The House route scores 0.7 × (0.75 × competitiveness + 0.25 × cash vulnerability), with competitiveness from the 2024 presidential margin on the 119th Congress lines. Nine states redrew for 2026 (AL, CA, FL, LA, NC, OH, TN, TX, UT), so their scored district is not the one that voted. The table shows all seats and, separately, the seats on unchanged lines. The 430 rows in the snapshot omit CA-03, CA-14, FL-20, GA-13 and TX-23.

| Score | All seats | Flipped | Unchanged lines | Flipped |
|---|---|---|---|---|
| 70+ | 4 | 4 | 4 | 4 |
| 50–69.9 | 25 | 22 | 17 | 16 |
| under 50 | 188 | 21 | 104 | 10 |
| Total | 217 | 47 | 125 | 30 |

- AUC: 0.903 for the score and 0.920 for the 2024 presidential margin across all seats; 0.966 and 0.976 on unchanged lines. As in the legislatures, the score orders seats well and the cash term adds nothing measurable.
- The top 10, 25, 50 and 100 seats held 9, 22, 34 and 42 flips.
- The median swing against the 2024 presidential margin was 14.2 points (13.4 on unchanged lines). On unchanged lines, seats from R+0 to R+10 flipped 19 of 20 times, R+10 to R+15 5 of 15, R+15 to R+20 3 of 13, and nothing beyond R+20 (0 of 74).
- The five lowest-scored flips were all in redrawn states: NC-03 (12.0), CA-01 (15.8), UT-01 (18.3), NC-05 (19.3) and TN-04 (19.7). On unchanged lines the lowest were KY-06 (31.1, R+15.0), IN-05 (32.7, R+16.8) and CO-04 (32.8, R+18.3).
- The highest-scored holds were CA-40 (63.8) and FL-07 (55.0), both redrawn, and CO-03 (53.8, unchanged).

Democratic-held House seats lost in the general: ME-02 (AIPAC-supported blue, 73.7), TN-09 (deep blue, 64.1, redrawn) and TX-32 (deep blue, 64.6, redrawn; its holder had already lost the primary). LA-06 goes to a runoff. Again, these routes score the primary.

### Senate

22 Republican-held seats were up, including the Florida and Ohio specials; 9 flipped (AUC 0.915). Both seats scored 50 to 69.9 flipped (Maine 63.1, North Carolina 53.8). The other 7 flips scored under 50: Alaska, Iowa, Kansas, Mississippi (12.3), Ohio, South Carolina (22.2) and Texas. The highest-scored hold was Florida (38.8). None of the 13 Democratic-held seats changed party.

### Governors

18 Republican-held governorships were up; 6 flipped (AUC 0.792). Of the three scored 70 or more, Georgia (75.3) flipped and New Hampshire (78) and Vermont (78) held; both are Republican-held in states that lean Democratic. Nevada (68.3) flipped, and 4 of 14 under 50 flipped (Alaska, Iowa, Ohio, Texas). None of the 18 Democratic-held governorships changed party. With 18 and 22 seats, the Senate and governor figures can move a lot on one race.

## Recommendations

Not implemented; each needs a decision.

1. **Show a wave-adjusted view beside the score.** The order is sound, but the bands assume a neutral year. Report how many seats are in play at an assumed national swing (for example, the generic-ballot lead) by shifting the baseline margins before computing competitiveness. At this year's 12.8 points, an R+12 seat would score as a toss-up, as an R+0 seat does now, and seats out to about R+38 would score above 0.
2. **Stop reading an uncontested baseline as safe.** A seat whose baseline had no Democrat scores near 0, which reads as "safe" whether the district is R+5 or R+60. Carry such seats with their own status, or use another retained contest for the district, so a reader does not take 0 for "safe". 25 flips came from these seats.
3. **Flag high-scored seats with no Democratic candidate** once filing closes, using the primary results already retained. Eight seats scored 50 or more had none in 2026.
4. **Say plainly that the state-legislative Republican route is a margin ranking** until state finance or alignment evidence is retained; the House cash term also added nothing this cycle.
5. **Score the new House lines.** The planned 120th Congress model (post-election runbook) should use the 2026 district lines; the five lowest-scored House flips were all in redrawn states.

## What this does not show

- **One cycle, one wave.** A ranking that worked at about D+14 nationally may sort a neutral year differently, and the even-odds line will sit somewhere else next time.
- **Who won.** A flip means a Democrat won the seat, not that the left candidate did. The index's purpose is broader than party control; this test only checks the general-election route.
- **Cause.** Since the score is the margin, the result says the margin worked. It says nothing about the weights the score cannot use yet.
- **Missing states.** NH, NV, OH, TX, MO, OR, CA, NY, KY, PA, WV and IN have not certified or are not yet retained (see `priority-index-release-v1.19-2026-12-04.md`). New Hampshire alone has 400 House seats. Multi-member districts are left out of the rates.
- **Federal figures.** They rest on an unretained secondary source checked against news results, before most states certified.
