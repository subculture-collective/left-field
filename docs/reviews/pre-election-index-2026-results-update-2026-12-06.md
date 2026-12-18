# 2026 results and the pre-election scores, December 6

Written 2026-12-06. It reports where the 2026 results stand and how the frozen pre-election index, `priority-index-pre-election-2026-v1` (v1.17, package sha256 `a69ce67ac3bd6ab91d3d3b9b4abdd1638032a3ab721caf485a0c84c4f88f93ef`), did against them. It builds on `pre-election-index-primary-assessment-2026-11-06.md` and `pre-election-index-general-assessment-2026-12-04.md` and adds a fuller test of the Democratic-held routes, which score primary vulnerability.

Inputs: `seat-outcome-ledger-v1` as corrected on 2026-12-07 (package `5a686a50dd858c675a866936e7047ef9ac5992558f93e3900762ebf332496f1b`, observed 2026-12-06), `state-primary-results-2026-v1` (package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392`) and `state-legislative-general-results-v1` (package `d6078e530846fda21513916252b8be615d886ec463188691fce2158f4a3588fb`). The endorsement counts under "Who won" (added 2026-12-11) read `primary-loss-endorsements-2026-v1` (package `e060bf51dc551716c1a9fc9adeef9159fb9d7f06e2ddcd916ed7fdc4e580b686`). `python3 -I scripts/assess-democratic-primaries-2026.py` reproduces every primary-route number below, and `python3 -I scripts/assess-state-legislative-general-2026.py` the state-legislative general numbers.

**Correction, 2026-12-07.** The first version counted GA Senate 15 as a primary loss for Ed Harbison. He did not run in 2026; the "Edward D Harbison" on Georgia's ballot is his son ([NowGeorgia, May 2026](https://nowgeorgia.com/?p=395170)). The ledger now records the seat as an open seat Democrats held, and every primary-route figure below was rerun. Figures that changed: settled seats 2,239 to 2,238 and losses 56 to 55; after the leak, 2,118 seats and 51 losses, 1,921 of them state-legislative with 44 losses; at the 86 ceiling, 1,062 settled and 29 lost; the state-legislative score's AUC for losses 0.579 to 0.575, and the own-race margin's 0.618 to 0.611. No conclusion changed.

## Short answer

- **No new results since December 4.** 35 jurisdictions' certified state-legislative canvasses are in. None of the 12 states still out is both certified and reachable from this host today; Texas, Missouri, New York, Oregon and California are due between December 7 and 11.
- **Republican-held seats (the general route): the order held, the level did not.** 54 of the 63 Republican-held legislative seats scored 70 or more flipped, but the score is set for a neutral year and 134 of the 287 flips came from seats scored under 50. The score is in effect the baseline margin. Rerun today, every state-legislative figure in the December 4 assessment comes out the same.
- **Democratic-held seats (the primary route): it worked for Congress and barely for legislatures.** For House, Senate and governor seats, 4 of the 7 holders who lost a primary were among the 31 scored 70 or more (p ≈ 0.013), and the score ranked losers above winners 77% of the time. For state legislators it did so 57.5% of the time, where 50% is chance, and the plain general-election margin did slightly better (61%).
- **The main cause is a ceiling.** Any Democratic-held legislative seat with an own-race margin of D+30 or more and no retained primary history scores exactly 86. That is 1,606 of the 3,077 scored in v1.17, and 29 of the 44 legislative holders who lost. Primary history, the input meant to separate those seats, is retained for too few of them to judge.
- **The test has a leak, now removed.** The snapshot was frozen on November 3, after every primary. In Georgia, Kentucky, North Carolina and Ohio the v1.17 legislative score already read the 2026 primary itself, so those 120 seats are left out of the tests.

## Where the 2026 results stand

The outcome ledger, as of the 2026-12-06 refresh (v1.21): 6,609 seats were up in 2026. 2,996 holders won, 278 lost the general, 179 lost a primary and 16 ran for another office; 691 open seats were settled (609 held, 82 flipped). 2,449 have no retained evidence yet. The refresh changed no outcome.

House, Senate and governor generals are not retained. They settle through roster changes after the new holders are sworn in (January 3 for Congress, January for most governors). The December 4 check of those races against a secondary source found 260 Democratic and 173 Republican House winners, with LA-5 and LA-6 in runoffs. News reports put those runoffs on December 12; this was not checked against the state.

### States still to add

Checked 2026-12-06. "Reported" means a news or search result, not a fetched document.

| State | Status | Next |
|---|---|---|
| TX | No canvass found. The data host in the adapter, `results.texas-election.com`, returns 403 to this host. | Governor's canvass by December 7 |
| MO | Not certified: the Secretary of State's site still links unofficial results, and the 2026 results PDF returns 404. | By December 8 |
| NY | No certification found. `elections.ny.gov` returns 403. | About December 9, by the 2025 pattern |
| OR | Not certified; the state's site gives December 10. | December 10 |
| CA | Not certified; the Statement of Vote file returns 403 (the CDN's answer for a missing file). | December 11 |
| KY | The 2026 page lists county general recap sheets but no general certification PDF. | Not known |
| WV | No certification announced. | Mid-December, by the 2022 and 2024 pattern |
| IN | Not certified: Senate 45 is under recount, and the archive URL returns 404. | Recount deadline December 21 |
| PA | The returns site still reads "Unofficial". | The 2024 file came in late January |
| NH | Certified; House recounts ended November 20. The official host refuses this network, and web.archive.org drops the TLS handshake from it. | When an archive path works |
| NV | Not confirmed; the results page returns a bot challenge. | Not known |
| OH | Not certified (reported). `ohiosos.gov` returns 403. | Not known |

Recounts and runoffs:

- **NC House 62**: the state file is unchanged (Last-Modified 2026-11-30, 1,695,817 bytes), so the December 4 supplemental canvass is not in it yet.
- **GA House 151** (December 1 runoff): reported won by the Republican, Cheokas, 5,034 to 3,916. The runoff is not retained; the ledger leaves the seat pending.
- **OH House 44**: reported to have changed leader after Lucas County added 2,567 early ballots it had left out; Ohio's certified file will differ from any earlier capture.
- **MN Senate 4**: the recount ended with the Republican ahead by 5 votes (reported); the canvassing board certifies December 8. **WA LD 25 Position 2**: Pierce County's board meets December 7. **AZ House 27**: the recount reportedly kept the leader.

## Republican-held seats: the general route

`pre-election-index-general-assessment-2026-12-04.md` has the full test. In brief, across 1,868 single-seat Republican-held legislative contests in 35 jurisdictions:

| Score | Seats | Flipped | Share |
|---|---|---|---|
| 70+ | 63 | 54 | 86% |
| 50–69.9 | 129 | 99 | 77% |
| under 50 | 1,676 | 134 | 8% |

The score ordered the flips well (AUC 0.910), but no better than the baseline margin it is built from (0.903). The median seat swung 12.8 points toward Democrats, so seats out to about R+12 flipped as often as not. House seats on unchanged lines did as well: all 4 scored 70 or more flipped, and 16 of 17 scored 50 to 69.9. Release v1.20 acted on four of the five recommendations; the fifth, scoring the 120th Congress on the 2026 lines, waits for January 3 (issue #48).

## Democratic-held seats: the primary route

### What counts

A seat counts when v1.17 scored it on a Democratic-held route (`deep_blue`, `aipac_supported_blue` or `democratic_incumbent_primary`) and the ledger settles its holder's 2026 primary as won or lost: 2,238 seats, 55 of them lost. 120 seats are then left out (see "The leak" below), which leaves 2,118 seats and 51 losses: 197 House, Senate and governor seats (7 lost) and 1,921 state-legislative seats (44 lost).

Three outcomes are tested. "Lost" is the ledger's result. "Contested" means two or more ballot-named candidates in the holder's Democratic primary. "Holder share" is the holder's share of the vote in a contested primary. The last two use single-seat partisan primaries only; top-two, top-four and all-party primaries (California, Washington, Alaska, Maryland's multi-member districts and Vermont) are left out because their fields mix parties or seats. Holders are found in the count by family name; in all 380 contested primaries with a match, the holder who won had the top share and the holder who lost did not.

### By score band

| Group | Score | Settled | Lost | Lost, % | Contested, of partisan | Median holder share, contested |
|---|---|---|---|---|---|---|
| House, Senate, governor | 70+ | 31 | 4 | 12.9% | 19 of 25 | 69.3% |
| | 50–69.9 | 104 | 2 | 1.9% | 42 of 72 | 75.3% |
| | under 50 | 62 | 1 | 1.6% | 18 of 53 | 77.4% |
| State legislative | 70+ | 1,172 | 31 | 2.6% | 183 of 978 | 65.1% |
| | 50–69.9 | 209 | 6 | 2.9% | 27 of 191 | 67.8% |
| | under 50 | 540 | 7 | 1.3% | 50 of 479 | 64.6% |

For Congress and governors, higher scores went with more losses, more contested primaries and lower holder shares. For legislators, the top two bands lost at about the same rate, and the holder's share did not fall as the score rose. A two-sided Fisher exact test of the 70+ band against the rest gives p ≈ 0.013 for the federal seats and p ≈ 0.21 for the legislative seats.

### How well each measure orders the seats

AUC is the chance that a randomly chosen positive case (a loss, or a contested primary) ranks above a randomly chosen negative one; 0.5 is chance. The rank correlation with holder share should be negative if the score works.

| Group | Measure | AUC, lost | AUC, contested | Spearman with holder share |
|---|---|---|---|---|
| House, Senate, governor | Score | 0.774 | 0.664 | −0.18 |
| State legislative | Score | 0.575 | 0.573 | 0.035 |
| State legislative | Own-race general margin | 0.611 | 0.577 | −0.067 |

The federal score uses the 2024 presidential margin, AIPAC support where retained, partial primary feasibility from 2024 primaries and cash on hand. The legislative score has only the own-race margin for most seats.

### The ceiling at 86

The legislative Democratic route turns the own-race margin into a blue baseline, `clamp((margin − 5) × 4, 0, 100)`, which reaches 100 at D+30. With no other input, the coverage rule scales that to 86. So every seat at D+30 or more without retained primary history scores exactly 86: 1,606 of the 3,077 scored in v1.17, more than half.

| Score | Settled | Lost | Lost, % | Contested, of partisan | Median holder share |
|---|---|---|---|---|---|
| 86 (the ceiling) | 1,062 | 29 | 2.7% | 162 of 883 | 66.2% |
| 70–85.9 | 110 | 2 | 1.8% | 21 of 95 | 56.9% |
| 50–69.9 | 209 | 6 | 2.9% | 27 of 191 | 67.8% |
| under 50 | 540 | 7 | 1.3% | 50 of 479 | 64.6% |

Safe seats did lose primaries somewhat more often than competitive ones (2.7% against 1.3%), which is the premise of the route. But the ceiling puts more than half the seats in one tie, and inside it the index cannot say which of 1,062 holders is more exposed. Holders who lost from the ceiling include AL House 52 (Kelvin Datcher, 24.7% of the vote), DE House 3 (Josue Ortega, 16.3%), PA House 195 (Keith Harris, 26.8%), CT Senate 2 (Doug McCrory, 28.3%), NY Senate 13 (Jessica Ramos, 37.1%) and five NY Assembly members. The raw margin keeps ordering above D+30, which is why it beat the score: holders with an uncontested general baseline lost 3.2% of their primaries (10 of 317), against 2.6% from D+30 to D+99.9 and 1.6% below D+30.

### Primary history

Where a legislator's earlier primary is retained, feasibility is 100 minus the holder's share in it. With a 2022 or 2024 primary, that covers 153 settled seats in eight states (AL, DE, HI, IN, KY, MO, NC, TN). Three of them lost. The score ranked those three above the winners 82% of the time, but the margin alone did nearly as well (81%) and feasibility alone less well (76%). Three losses cannot show which input helps.

### The leak

The pre-election snapshot was frozen on November 3, after every 2026 primary. The legislative score reads the latest retained Democratic primary for each seat, and the Georgia, Kentucky, North Carolina and Ohio catalogs hold 2026 primaries. For those 120 settled seats, v1.17 already contained the holder's 2026 result, and it ranks their 4 losses almost perfectly (feasibility AUC 0.998). They are left out of every table above. The House primary inputs come from 2024 primaries, so the federal seats are not affected, with one smaller exception: House cash on hand came from the FEC snapshot of November 3, after every primary, so a holder who spent heavily in a contested primary went into the snapshot with less cash.

### Who lost

The 7 federal and governor losses are listed in the November 6 assessment: NY-13 (83.8), NY-10 (79.5), CO-01 (74.6), TX-09 (72.4), CT-01 (68.1), TX-32 (64.6) and RI-Gov (30.2). That list is unchanged. One state-legislative loss on these routes was added after November 6: ND Senate 9 (Richard Marcellais, 61.2).

### Who won: public endorsements

Added 2026-12-11 (issue #82). For each loss, the project now records whether six organizations publicly endorsed the winner or the losing holder: Democratic Socialists of America (national and chapters), Working Families Party (national and state parties), Justice Democrats, Our Revolution, Sunrise Movement and Leaders We Deserve. The rules are in `docs/data/primary-loss-endorsements.md`.

- **Endorsed:** the organization's page, or a news report attributing it, endorses, supports or recommends a vote for the person, before or in the primary.
- **Listed only:** a roster or slate entry without that wording, or a voter-guide recommendation that the organization says is not an endorsement.
- **Not found:** nothing on the pages searched for that person (listed in the package) or in a web search by name. That is not the same as "not endorsed", and it says nothing about the person's views.

The table covers all 55 losses, including the four in the leaked states, because it describes who won, not how the score ranked them. Scores and ranks do not read this data.

| Group | Score | Losses | Winner endorsed | Winner listed only | Holder endorsed or listed |
|---|---|---|---|---|---|
| House, Senate, governor | 70+ | 4 | 3 | 1 | 0 |
| | 50–69.9 | 2 | 0 | 0 | 1 |
| | under 50 | 1 | 0 | 0 | 0 |
| State legislative | 70+ | 33 | 15 | 0 | 2 |
| | 50–69.9 | 7 | 1 | 1 | 0 |
| | under 50 | 8 | 2 | 1 | 0 |
| All | | 55 | 21 | 3 | 3 |

24 of the 55 losses went to a winner that a listed organization endorsed or listed. In the other 31, none of the six is on record backing the winner. A loss and a win by a candidate these organizations backed are therefore not the same thing. Scored 70 or more, 18 of 37 winners were endorsed and one more was listed. Below 70, 3 of 18 were endorsed and 2 listed.

Three losing holders had such support:

- John Larson (CT-01) was endorsed by Connecticut WFP.
- Mandy Lindsay (CO House 42) was recommended by Denver DSA.
- Gabby Salinas (TN House 96) was recommended by Memphis-Midsouth DSA.

### Update, 2026-12-18: Arizona and Michigan

Release v1.28 retains the certified primaries of Arizona and Michigan, which were missing above. Rerunning `scripts/assess-democratic-primaries-2026.py` adds 61 settled seats and three losses: MI-13 (Shri Thanedar, 66.6), AZ House 21 (Stephanie Stahl Hamilton, 86) and AZ House 24 (Lydia Hernandez, 86). The tables above keep their December 11 figures. The conclusions do not change.

| Group | Score | Settled | Lost | Lost, % |
|---|---|---|---|---|
| House, Senate, governor | 70+ | 31 | 4 | 12.9% |
| | 50–69.9 | 110 | 3 | 2.7% |
| | under 50 | 65 | 1 | 1.5% |
| State legislative | 70+ | 1,205 | 33 | 2.7% |
| | 50–69.9 | 213 | 6 | 2.8% |
| | under 50 | 555 | 7 | 1.3% |

- **Ordering.** The score ranks losers above winners 77.7% of the time for House, Senate and governor seats (was 77.4%) and 58.2% for legislators (was 57.5%). The general-election margin alone gives 61.8% for legislators.
- **The ceiling.** 31 of the 46 legislative losses in the test scored exactly 86.
- **Endorsements.** 27 of 58 losses went to a winner that a listed organization endorsed (23) or only listed (4). Four losing holders had such support; the fourth is Stephanie Stahl Hamilton, listed by Arizona WFP.

## What to change

1. **Freeze a pre-primary snapshot for 2028.** Keep the pre-general freeze, and add one before the first 2028 primaries (Texas and North Carolina vote in March). Without it, the primary route cannot be tested cleanly in states whose catalogs hold the new primary.
2. **Break the 86 ceiling.** Either let the blue baseline keep rising past D+30 or rank seats at the ceiling by another input. This decision has been open since v1.4; the 2026 primaries say the tie hides most of the losses.
3. **Retain more primary history.** Without seat-level evidence beyond the margin, the score cannot separate safe seats. Primary history is the input built for that, and only 153 of 1,921 settled legislative seats had a 2022 or 2024 primary to read. The 2026 primaries retained in `state-primary-results-2026-v1` become that history for 2028.
4. **Hold House cash at the pre-election snapshot until the 120th Congress model.** The December 6 refresh read post-general FEC filings, and seats whose Republican holder spent heavily in the general rose: 6 of the 8 largest increases (IA-02, IA-03, MI-07, NJ-07, PA-01, VA-02) are seats that flipped to Democrats on November 3, such as VA-02 from 66.7 to 83.6. The House model is frozen to the 119th Congress until January 3 (issue #48).
5. **Score the new House lines** (unchanged from December 4).

## What this does not show

- **Who won, beyond endorsements.** The endorsement records above say whether six organizations backed the winner. They do not say what the winner or the holder believes, and a missing record is not evidence of anything.
- **One cycle.** 51 losses in all, 7 of them federal. One federal seat moves the top band by about three points.
- **Missing primaries.** 143 seats in the 70+ band have no retained primary; most are in New Hampshire, Arizona and Michigan, whose official hosts refuse this project's network.
- **Contested primaries.** Some states leave unopposed primaries off the ballot, so which seats count as settled varies by state.

## Reproduction

```sh
python3 -I scripts/assess-democratic-primaries-2026.py --out primary-metrics.json
python3 -I scripts/assess-state-legislative-general-2026.py --out general-metrics.json
```

Both read this checkout and the v1.17 projection and roster at commit `ca42977`.
