# Priority Index v1.29 — 2026-12-22

## Outcome

Two sets of changes in one release:

1. **The December 22 refresh** brings in current officeholder rosters and FEC files. Several legislatures seated their new members in December, so 224 legislative seats change score. In all but one the holder changed.
2. **Fixes to how 2026 results are read**, two states' off-year primaries, and 2027 filing rules on seat briefs. These change 58 more legislative scores and move the next election of 23 seats from 2030 to 2028.

No House or governor score moves. One Senate seat changes holder. The frozen pre-election index does not change.

| Scored legislative seats | v1.28 | Refresh alone | This release |
|---|---|---|---|
| All | 4,619 | 4,847 | 4,841 |
| Democratic-held | 2,683 | 2,839 | 2,832 |
| Republican-held | 1,936 | 2,008 | 2,009 |
| Democratic-held without a primary value | 849 | 883 | 834 |
| Democratic-held at 70 or more | 676 | 700 | 669 |

Below, "before" means the refresh alone and "after" means this release, unless a section says otherwise.

## What the refresh changed

- **State legislators.** The roster goes from 7,336 to 7,350 people: 243 names left and 257 arrived. Most are in Maine (66), Florida (44), Indiana (36), California (25), Alabama (22), Idaho (19) and Delaware (14). Seats that waited for a roster newer than their 2026 contest fall from 1,601 to 1,355, which is why more seats have a score.
- **Ohio's special Senate seat** (OH-S3) has a Democratic holder, Sherrod Brown. It was Jon Husted's, with a score of 39.6 and a 2026 election. It now scores 0.5 as a Democratic-held seat and is next up in 2028.
- **Hawaii Senate 23.** Brenton Awa is now listed as an independent, so the seat loses its score of 72.9.
- **Nevada Senate 6.** Shea Backus moved from the Assembly to this seat, which Nicole Cannizzaro held. Its score stays 4.1.
- **Outcomes.** 13 seats that read unknown now have an outcome: 7 open seats held, 1 open seat flipped, 3 that changed hands and 2 holders who lost the general.
- **Cash.** House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48). The newer `fec-candidate-summary-2026-20261222` is retained and not used for them.

## What the fixes changed

- **Results.** 17 rows of the 2026 outcome ledger change status, 7 of them in their outcome. Seven legislative seats get a different score or their first one. Eight lose a score that rested on a race the other party won.
- **Primaries.** New Jersey's 2023 Senate and 2025 Assembly primaries and Virginia's 2023 Senate and 2025 House of Delegates primaries are retained from the states' certified results. 42 Democratic-held seats get a primary value for the first time: 24 New Jersey Senate, 12 Virginia Senate and 6 Virginia House. 35 of those scores fall and 7 rise.
- **Older primaries.** A primary from before a seat's last general no longer counts. One score changes.
- **Filing rules.** Briefs for legislative seats up in 2027 in New Jersey, Virginia, Mississippi and Louisiana show the filing deadline, the primary date, what a candidate must hand in, and the official source. Briefs for Texas seats up in 2028 show the December 13, 2027 deadline. No score reads these facts.
- **Seat record.** Everything held about a state-legislative seat now comes from one module, `src/lib/state-legislative-seat-record.ts`. The pages read it, and nothing on them changes.

## 2026 outcome ledger

| Ledger outcome | v1.28 | Refresh alone | This release |
|---|---|---|---|
| Re-elected | 4,201 | 4,201 | 4,204 |
| Lost the general | 471 | 473 | 475 |
| Lost the primary | 182 | 182 | 182 |
| Ran for another office | 16 | 16 | 15 |
| Open seat held | 838 | 845 | 842 |
| Open seat flipped | 128 | 129 | 128 |
| Seat changed hands | 0 | 3 | 3 |
| Unknown | 774 | 761 | 761 |
| Not up in 2026 | 1,306 | 1,306 | 1,306 |

## Members a new map returned in another district (#106)

A House holder is now looked for in every district of the new roster, and only a term that the 2026 election filled counts. An old roster, an appointment or a later special election settles nothing.

- **Now.** One row changes: Ashley Moody (FL-S3) goes from unknown to re-elected. The Congress roster already shows the term won in 2026.
- **From January 2027.** Run against the provisional 120th House roster, these ten read as re-elected, with the new district named. Without the fix they would have read as defeated.

| Holder | Seat before | Seat from 2027 |
|---|---|---|
| Ami Bera | CA-06 | CA-03 |
| Linda Sánchez | CA-38 | CA-41 |
| Ken Calvert | CA-41 | CA-40 |
| Lois Frankel | FL-22 | FL-23 |
| Jared Moskowitz | FL-23 | FL-25 |
| Debbie Wasserman Schultz | FL-25 | FL-20 |
| Greg Casar | TX-35 | TX-37 |
| Blake Moore | UT-01 | UT-02 |
| Celeste Maloy | UT-02 | UT-03 |
| Mike Kennedy | UT-03 | UT-04 |

A House member who is re-elected in 2026 and leaves later keeps the win.

State-legislative rosters carry no term dates, so a holder still listed there settles nothing. Those results come from the certified generals.

## Names spelled or spaced differently on the ballot (#102)

Family names now match across spaces ("DeStefano" and "De Stefano"). A Congress member whose roster entry keeps only an initial also matches on the middle name. The Illinois adapter keeps a mixed-case surname that wraps to a second line; only House 5's name changed ("KIMBERLY NEELY" to "KIMBERLY NEELY DuBUCLET").

### Ledger

| Seat | Holder | Before | After |
|---|---|---|---|
| IL House 5 | Kimberly Du Buclet | open seat held | re-elected |
| TX House 87 | Caroline Dunmoyer | open seat held | re-elected |
| NY House 3 | Joe DeStefano | open seat flipped | lost the general |
| PA House 50 | Bud Cook | open seat held | lost the primary |
| AR-02 | French Hill | unknown, primary unknown | unknown, primary won |
| CA-46 | Lou Correa | unknown, primary unknown | unknown, primary won |
| FL-17 | Greg Steube | unknown, primary unknown | unknown, primary won |
| FL-18 | Scott Franklin | unknown, primary unknown | unknown, primary won |
| NY-01 | Nick LaLota | unknown, primary unknown | unknown, primary won |
| PA House 49 | Izzy Smith-Wade-El | re-elected, primary unknown | re-elected, primary won |
| PA House 96 | Nikki Rivera | re-elected, primary unknown | re-elected, primary won |
| PA House 127 | Manny Guzman | re-elected, primary unknown | re-elected, primary won |
| PA House 190 | Roni Green | re-elected, primary unknown | re-elected, primary won |
| MA House 10th Suffolk | Billy MacGregor | re-elected, not on the primary ballot | re-elected, primary won |

The five U.S. House seats stay unknown because no certified 2026 House general is retained. The 120th House roster settles them.

### Scores

| Seat | Holder | Before | After |
|---|---|---|---|
| MA House 10th Suffolk | Billy MacGregor | 84.8 | 59.3 |
| PA House 127 | Manny Guzman | 86.0 | 60.2 |
| PA House 190 | Roni Green | 86.0 | 60.2 |
| PA House 49 | Izzy Smith-Wade-El | 79.9 | 55.9 |
| PA House 96 | Nikki Rivera | 78.4 | 54.9 |
| IL House 5 | Kimberly Du Buclet | not scored | 60.2 |
| TX House 87 | Caroline Dunmoyer | not scored | 0 |

The first five fall because the holder's own primary replaces a missing value. In all five the holder had no opponent, so primary feasibility is 0. In the unpublished House v0.12, CA-46 rises from 31.2 to 57.2.

### Every match that changed

Every match of a holder to a candidate was compared before and after, over all states and offices: 64 added, 0 removed, and no holder matched a different person. The same person counts more than once when the frozen index, today's roster and House v0.12 each use the match.

| Holder (seat) | Ballot name now matched | Contests |
|---|---|---|
| J. French Hill (AR-02) | French Hill | 2026 primary |
| J. Luis Correa (CA-46) | Lou Correa | 2026 primary |
| W. Gregory Steube (FL-17) | Greg Steube | 2026 primary |
| C. Scott Franklin (FL-18) | Scott Franklin | 2026 primary |
| Nick LaLota (NY-01) | Nicholas J. Lalota | 2026 primary |
| H. Morgan Griffith (VA-09, v0.12 only) | H. Morgan Griffith | 2026 primary |
| Kimberly Du Buclet (IL House 5) | Kimberly Neely DuBuclet | 2026 primary; 2024 and 2026 generals |
| Billy MacGregor (MA House 10th Suffolk) | William MaGgregor (as printed) | 2026 primary |
| Tyson Running Wolf (MT House 16) | TYSON RUNNINGWOLF | 2022 general |
| Jonathan Windy Boy (MT Senate 16) | JONATHAN WINDYBOY | 2022 general, House 32 |
| Emma Kerr-Carpenter (MT Senate 23) | EMMA KERRCARPENTER | 2022 general, House 49 |
| Selena La Rue Hatch (NV House 25) | LARUEHATCH, SELENA | 2024 general |
| Joe DeStefano (NY House 3) | Joseph P. De Stefano | 2026 primary; 2024 and 2026 generals |
| Manny Guzman (PA House 127) | Manuel M. Guzman Jr | 2026 primary; 2022 and 2024 generals |
| Roni Green (PA House 190) | Gwendolyn Veronica Green | 2026 primary; 2022 and 2024 generals |
| Izzy Smith-Wade-El (PA House 49) | Ismail Muhammed Smith-Wade-El | 2026 primary; 2022 and 2024 generals |
| Bud Cook (PA House 50) | Donald Cook | 2026 primary; 2022 and 2024 generals |
| Nikki Rivera (PA House 96) | Stephanie Nichole Rivera | 2026 primary; 2024 general |
| Caroline Dunmoyer (TX House 87) | CAROLINE FAIRLY | 2026 primary; 2024 and 2026 generals |

**Not confirmed officially.** No official source was found that explains the TX House 87 name change. The Texas House member page still says Caroline Fairly. The match is one recorded exception for that seat (`KNOWN_BALLOT_NAMES`), not a looser rule.

## Evidence that overturns an earlier fact (#118)

| Seat | Holder | Before | After | Why |
|---|---|---|---|---|
| SC-07 | Russell Fry | ran for another office | unknown, primary won | The FEC file has a Senate filing, but South Carolina's nominee list marks Fry for the House. The 2027 roster settles the seat. |
| NC House 119 | Anna Ferguson | lost the primary | lost the general, primary lost | Ferguson lost the March primary 2,988 to 4,508, became the nominee after the winner died, and lost in November 17,806 to 19,617. |
| HI House 43 | Kanani Souza | unknown, primary won | the same | The August count was a tie, 842 to 842. The win is now read from the primary's completion on the November ballot, 2,591 to 2,488. No general is retained, so the outcome stays unknown. |
| HI Senate 20 | Kurt Fevella | lost the primary | the same | The count was a tie, 1,212 to 1,212. The loss now cites the election office's notice of the drawing. |

A tie for the last winning place stays pending until the source marks a winner, a retained record says how it was settled, or a later round is retained. The only other such tie is North Carolina House 73's Democratic primary (0 to 0, a candidate who died), and it changes nothing. SC-07 is the only one of the 16 rows for another office that moves.

## A contest's own term length (#133)

23 seats elected in 2026 for two years showed 2030 as their next election and now show 2028. No score changes.

- **Illinois Senate (19):** 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 57.
- **North Dakota House (3):** 20, 26, 42.
- **Nebraska (1):** 41.

Twelve of the 23 are scored: Illinois Senate 3, 6, 12, 15, 21, 30, 36, 39, 45, 48 and 57, and North Dakota House 20.

Two more rows move, both in North Dakota House 23, from no year to 2030. The retained 2024 contest there was for two years, so the seats were up again in 2026. The other 7,325 of 7,350 rows keep their year.

North Dakota and Nebraska give the shorter term in the contest's title. Illinois lists its districts in the State Board of Elections' 2026 candidate guide (`il-2026-candidates-guide-pdf`). The retained copy is the one the DeKalb County clerk publishes, because the board's site refuses automated requests.

## Seats scored on a race the other party won (#134)

Eight Democratic-held seats lose their score and now say the other party won the last retained race (`other_party_won_baseline`).

| Seat | Holder | Score before | Retained race |
|---|---|---|---|
| MS House 22 | Justin Crosby | 0 | 2023 |
| MS Senate 2 | Theresa Gillespie Isom | 0 | 2023 |
| MS Senate 45 | Johnny DuPree | 0 | 2023 |
| NV House 2 | Kamilah Bywaters | 10.7 | 2024 |
| NV House 4 | Eileen Eady | 0 | 2024 |
| NV House 13 | Dan Andrews | 0 | 2024 |
| NV House 22 | Shenea Booth | 12.6 | 2024 |
| NV House 35 | Joe Spica | 0 | 2024 |

The rule applies to both parties, but no Republican holder meets it today. A holder who won the race and then changed party stays scored.

Five seats that said "no contest for district" while a 2026 contest was retained now give the real reason. None of them had a score.

| Seat | Holder | After |
|---|---|---|
| ND House 23 | Dennis Nehring | no Democrat in the last race |
| ND House 23 | Nico Rios | roster older than the contest |
| WA House 6 | Jenny Graham | roster older than the contest |
| WA House 6 | Mike Volz | roster older than the contest |
| DC Council At-Large | Anita Bonds | roster older than the contest |

## 2026 candidacies stay on a 2026 file (#135)

The ledger and House v0.11 now read `fec-candidate-master-2026-20261211` whatever cycle the refresh is on. Nothing moves today. Before the fix, a test that moved the refresh to a 2028 file turned 15 "ran for another office" outcomes into unknown: AL-01, GA-01, IL-02, IL-08, KY-06, LA-05, MA-06, MI-11, MN-02, NH-01, OK-01, SC-05, TX-30, TX-38 and WY-AL. After the fix it changes none.

The FEC has not published its 2028 candidate file yet, so the test uses the 2028 rows of the retained 2026 file.

## New Jersey and Virginia primaries (#127, #128)

All files were retrieved on 2026-12-22.

| State | Contest | Source |
|---|---|---|
| NJ | State Senate, June 6, 2023 | Division of Elections, [Official List, dated July 31, 2023](https://www.nj.gov/state/elections/assets/pdf/election-results/2023/2023-official-primary-results-state-senate.pdf) (`nj-2023-primary-state-senate-pdf`) |
| NJ | General Assembly, June 10, 2025 | Division of Elections, [Official List, dated July 17, 2025](https://www.nj.gov/state/elections/assets/pdf/election-results/2025/2025-official-primary-results-general-assembly.pdf) (`nj-2025-primary-general-assembly-pdf`) |
| NJ | State Senate District 35 special, June 10, 2025 | Division of Elections, [Official List, dated July 17, 2025](https://www.nj.gov/state/elections/assets/pdf/election-results/2025/2025-official-primary-results-state-senate.pdf) (`nj-2025-primary-state-senate-pdf`) |
| VA | Senate, June 20, 2023 | Department of Elections results service, marked official: [Democratic](https://enr.elections.virginia.gov/results/public/api/elections/Virginia/2023DEMPRI/ballot-items) and [Republican](https://enr.elections.virginia.gov/results/public/api/elections/Virginia/2023REPPRI/ballot-items) (`va-2023-primary-democratic-ballot-items-json`, `va-2023-primary-republican-ballot-items-json`) |
| VA | House of Delegates, June 17, 2025 | Department of Elections results service, marked official: [Democratic](https://enr.elections.virginia.gov/results/public/api/elections/Virginia/2025-June-Democratic-Primary/ballot-items) and [Republican](https://enr.elections.virginia.gov/results/public/api/elections/Virginia/2025-June-Republican-Primary/ballot-items) (`va-2025-primary-democratic-ballot-items-json`, `va-2025-primary-republican-ballot-items-json`) |

The New Jersey lists print each candidate's filing address. The three PDFs are therefore locked by URL, size and SHA-256 but not kept here, as Connecticut's address-bearing lists are; the repository keeps only the text extract with the address column removed. The parser reads the same contests from it as from the full extract. `npm run rapid:state-primaries -- --state NJ` downloads a PDF again, checks it against its pin and rebuilds the extract.

## Contest counts

A contest is one party's primary for one office in one district.

| Primary | Democratic | Republican | Checked against |
|---|---|---|---|
| NJ Senate 2023 | 40 contests, 47 candidates | 38 contests, 41 candidates | 40 districts; no Republican filed in 28 or 33 |
| NJ Assembly 2025 | 40 contests, 120 candidates | 38 contests, 82 candidates | 40 districts, two nominees each; no Republican filed in 15 or 28 |
| NJ Senate 35 special 2025 | 1 contest, 1 candidate | 1 contest, 1 candidate | the state's own list |
| VA Senate 2023 | 15 contests | 7 contests | the Department's candidate lists for the primary |
| VA House 2025 | 9 contests | 8 contests | the Department's candidate lists for the primary |

- **New Jersey.** Every candidate's total equals the sum of the county figures printed beside it, and the candidates the state marks as winners are the top vote-getters in every contest.
- **Virginia.** Every district and every candidate name matches the Department's candidate lists for the two primaries ([2023 Democratic](https://www.elections.virginia.gov/media/castyourballot/candidatelist/2023-june-primary/Dem-List-of-Candidates.pdf), [2023 Republican](https://www.elections.virginia.gov/media/castyourballot/candidatelist/2023-june-primary/Rep-List-of-Candidates.pdf), [2025 Democratic](https://www.elections.virginia.gov/casting-a-ballot/previous-candidate-lists/june-17-2025-statewide-and-house-of-del---dem/), [2025 Republican](https://www.elections.virginia.gov/casting-a-ballot/previous-candidate-lists/june-17-2025-statewide-and-house-of-del---rep/)). These lists were read for the check and are not retained.
- **Against the general election.** In 189 of the 197 contests the primary's winners are the names on the party's certified general-election line. Six of the other eight are New Jersey nominations where a different name appears in November (Democrats in Senate 2 and 27, Republicans in Senate 6 and 8 and Assembly 10 and 30). Two are spelling differences.

## Nominated without a primary

Virginia prints no primary where only one candidate filed, or where the party chose its nominee by convention, committee or a party-run "firehouse" primary. The returns do not say which. For each district and major party with no primary contest, the package records what that year's certified general election shows. None of these is recorded as an unopposed primary.

| | Democratic: nominated without a primary | Democratic: no candidate | Republican: nominated without a primary | Republican: no candidate |
|---|---|---|---|---|
| VA House 2025 | 91 | 0 | 76 | 16 |
| VA Senate 2023 | 22 | 3 | 30 | 3 |
| NJ Senate 2023 | 0 | 0 | 0 | 2 |
| NJ Assembly 2025 | 0 | 0 | 0 | 2 |

## What the 166 scored Democratic holders get

| | Primary share | Two nominees chosen together | Nominated without a primary | Not in that primary |
|---|---|---|---|---|
| NJ Senate (25) | 24 | 0 | 0 | 1 |
| NJ Assembly (57) | 0 | 57 | 0 | 0 |
| VA Senate (21) | 12 | 0 | 8 | 1 |
| VA House (63) | 6 | 0 | 57 | 0 |

- **New Jersey Assembly.** Each district nominates two candidates together, so the brief shows the contest and every candidate's votes, and gives no holder a share. The same wording now appears on the Arizona, Maryland, Vermont, North Dakota and South Dakota briefs that share a primary. Their scores do not change.
- **Not in that primary.** Richard Codey won the 2023 primary for NJ Senate 27, and John McKeon was the party's candidate in November. Suhas Subramanyam won VA Senate 32 in 2023, and Kannan Srinivasan took the seat later. Neither holder's name was on the primary ballot, so neither is a matching failure.

## Score changes from the primaries

- **Why scores move.** A seat with no primary value keeps its blue baseline at full weight. A holder's real primary takes 30% of the weight. A holder with no opponent has a feasibility of 0, so the score falls. A contested primary in a district with a weak baseline can raise it.
- **Size.** Changes run from -25.8 (NJ Senate 28 and 33) to +13.1 (VA House 75), with a median of -17.3. 19 of the 24 New Jersey senators had no opponent.

| Seat | Holder | Primary | Holder's share | Score before | Score after | Change |
|---|---|---|---|---|---|---|
| NJ Senate 3 | John Burzichelli | 2023 | 73.8% | 7.6 | 12.0 | +4.4 |
| NJ Senate 4 | Paul Moriarty | 2023 | 100.0% | 17.2 | 12.0 | -5.2 |
| NJ Senate 5 | Nilsa Cruz-Perez | 2023 | 100.0% | 78.7 | 55.1 | -23.6 |
| NJ Senate 6 | Jim Beach | 2023 | 100.0% | 78.9 | 55.2 | -23.7 |
| NJ Senate 7 | Troy Singleton | 2023 | 100.0% | 78.3 | 54.9 | -23.4 |
| NJ Senate 11 | Vin Gopal | 2023 | 100.0% | 56.4 | 39.5 | -16.9 |
| NJ Senate 14 | Linda Greenstein | 2023 | 100.0% | 49.9 | 34.9 | -15.0 |
| NJ Senate 15 | Shirley Turner | 2023 | 100.0% | 79.6 | 55.7 | -23.9 |
| NJ Senate 16 | Andrew Zwicker | 2023 | 100.0% | 32.3 | 22.6 | -9.7 |
| NJ Senate 17 | Bob Smith | 2023 | 100.0% | 79.6 | 55.7 | -23.9 |
| NJ Senate 18 | Patrick Diegnan | 2023 | 89.0% | 77.5 | 57.1 | -20.4 |
| NJ Senate 19 | Joe Vitale | 2023 | 85.9% | 73.6 | 55.1 | -18.5 |
| NJ Senate 20 | Joe Cryan | 2023 | 73.9% | 80.0 | 62.7 | -17.3 |
| NJ Senate 22 | Nick Scutari | 2023 | 100.0% | 78.0 | 54.6 | -23.4 |
| NJ Senate 28 | Renee Burgess | 2023 | 100.0% | 86.0 | 60.2 | -25.8 |
| NJ Senate 29 | Teresa Ruiz | 2023 | 100.0% | 82.3 | 57.6 | -24.7 |
| NJ Senate 31 | Angela McKnight | 2023 | 75.1% | 80.2 | 62.6 | -17.6 |
| NJ Senate 32 | Raj Mukherji | 2023 | 100.0% | 82.0 | 57.4 | -24.6 |
| NJ Senate 33 | Brian Stack | 2023 | 100.0% | 85.7 | 59.9 | -25.8 |
| NJ Senate 34 | Britnee Timberlake | 2023 | 100.0% | 80.3 | 56.2 | -24.1 |
| NJ Senate 35 | Benjie Wimberly | 2025 | 100.0% | 78.6 | 55.0 | -23.6 |
| NJ Senate 36 | Paul Sarlo | 2023 | 100.0% | 63.0 | 44.0 | -19.0 |
| NJ Senate 37 | Gordon Johnson | 2023 | 100.0% | 79.4 | 55.6 | -23.8 |
| NJ Senate 38 | Joe Lagana | 2023 | 100.0% | 31.6 | 22.2 | -9.4 |
| VA House 1 | Patrick Hope | 2025 | 72.3% | 81.6 | 64.2 | -17.4 |
| VA House 57 | May Nivar | 2025 | 63.0% | 21.3 | 24.5 | +3.2 |
| VA House 73 | Leslie Mehta | 2025 | 76.4% | 0.0 | 6.1 | +6.1 |
| VA House 75 | Lindsey Dougherty | 2025 | 45.0% | 3.8 | 16.9 | +13.1 |
| VA House 81 | Delores McQuinn | 2025 | 75.9% | 85.1 | 65.8 | -19.3 |
| VA House 89 | Kacey Carnegie | 2025 | 77.8% | 15.1 | 16.3 | +1.2 |
| VA Senate 11 | Creigh Deeds | 2023 | 50.9% | 77.8 | 67.2 | -10.6 |
| VA Senate 13 | Lashrecse Aird | 2023 | 70.0% | 50.9 | 43.3 | -7.6 |
| VA Senate 14 | Lamont Bagby | 2023 | 71.8% | 85.5 | 67.1 | -18.4 |
| VA Senate 18 | Louise Lucas | 2023 | 53.1% | 45.4 | 43.9 | -1.5 |
| VA Senate 21 | Angelia Graves | 2023 | 62.2% | 83.2 | 68.0 | -15.2 |
| VA Senate 29 | Jeremy McPike | 2023 | 50.2% | 26.8 | 31.6 | +4.8 |
| VA Senate 31 | Russet Perry | 2023 | 65.1% | 2.4 | 10.7 | +8.3 |
| VA Senate 33 | Jennifer Carroll Foy | 2023 | 62.8% | 72.2 | 60.2 | -12.0 |
| VA Senate 35 | Dave Marsden | 2023 | 62.7% | 78.3 | 64.5 | -13.8 |
| VA Senate 36 | Stella Pekarsky | 2023 | 52.5% | 58.8 | 53.4 | -5.4 |
| VA Senate 37 | Saddam Salim | 2023 | 54.1% | 78.6 | 66.9 | -11.7 |
| VA Senate 40 | Barbara Favola | 2023 | 83.7% | 81.5 | 61.3 | -20.2 |

## Primaries from the right term and position

Found while building the seat record (#109).

- **Term.** The score read a primary from before the seat's last general in three seats. A general from an earlier term was already never used that way. DE Senate 6 (Russ Huxtable) falls from 17.2 to 12.7, because the 2022 primary was for the term that ended in 2024. HI Senate 18 and 19 now say no primary is retained instead of naming a 2024 one. Their scores do not change.
- **Position.** 31 Washington House seats cited the primary for their district's first position when the holder ran for the second, or when the returns do not show which was theirs. They now cite the holder's own contest, or none. No score reads it.

## 2027 filing rules (#129)

All sources were read on 2026-12-22. `src/rapid-acquisition/filing-deadlines.ts` holds each fact with the words it was read from, and its test looks for those words in the retained file.

| State | Filing period | Primary | What a legislative candidate hands in |
|---|---|---|---|
| MS | January 4 to February 1, 2027, 5 p.m. | August 3, 2027; runoff August 31 | **Not published** for 2027. The 2026 guide: $250 for a party candidate and no petition; $250 and 50 signatures for an independent. |
| NJ | by March 29, 2027, before 4 p.m. | June 8, 2027 | 250 signatures from voters of the candidate's party in the district |
| VA | March 15, noon, to April 1, 2027, 5 p.m. | June 15, 2027 | Senate: 250 signatures and $360. House: 125 signatures and $352. |
| LA | August 3 to August 5, 2027, 4:30 p.m. | October 9, 2027; general November 20 | Senate: $325 in state fees and up to $300 in party fees, or 500 signatures. House: $250 and up to $225, or 400 signatures. Petitions go to the registrar by July 6, 2027. |
| TX | November 13 to December 13, 2027, 6 p.m. | March 7, 2028 | **Not published** for 2028. The 2026 guide: $3,125 for U.S. House, $1,250 for state Senate, $750 for state House, or a petition signed by 500 voters or 2% of the district's last vote for governor, whichever is less. |

- **Mississippi** closes first. A state party may set a different fee within the range the law allows, so the 2027 guide can differ from the 2026 one.
- **Virginia.** If the incumbent does not qualify by the deadline, everyone else running for that seat gets five more days. A party's candidate chosen without a primary, or an independent, files by June 15, 2027, 7 p.m. The brief shows the first rule and not the second.
- **Louisiana.** The closed party primaries that began in 2026 cover U.S. Senate, U.S. House, the state Supreme Court, the Public Service Commission and the state education board. Legislators still run in one primary with every party on the ballot.
- **Subject to change.** Mississippi, Louisiana and Texas each say their dates can change. The briefs repeat that.

Sources:

| Id | Publisher and title |
|---|---|
| `ms-2027-elections-calendar-pdf` | Mississippi Secretary of State, [2027 Elections Calendar](https://www.sos.ms.gov/content/documents/elections/2027%20Elections%20Calendar%20final.12.9.2026.pdf) |
| `ms-2026-candidate-qualifying-guide-pdf` | Mississippi Secretary of State, [2026 Candidate Qualifying Guide](https://www.sos.ms.gov/content/documents/Elections/candidate%20qualifying/2026%20Candidate%20Qualifying%20Guide%20revised%2012.23.2025%20(with%20cover)%20(1).pdf) |
| `ms-candidate-information-page-2026-12-22-html` | Mississippi Secretary of State, [Candidate & Referenda Information](https://www.sos.ms.gov/elections-voting/candidate-referenda-information), which still linked the 2025/2026 guide |
| `nj-2027-primary-election-timeline-pdf` | New Jersey Division of Elections, [2027 Primary Election Timeline](https://www.nj.gov/state/elections/assets/pdf/chrons/2027-chron-primary-election.pdf), issued December 4, 2026 |
| `nj-pl-2025-c20-petition-signatures-pdf` | New Jersey Legislature, [P.L. 2025, c. 20](https://pub.njleg.gov/Bills/2024/PL25/20_.PDF) |
| `va-2027-general-assembly-candidate-bulletin-pdf` | Virginia Department of Elections, [2027 General Assembly Candidate Bulletin](https://www.elections.virginia.gov/media/candidatesandpacs/2027-candidate-bulletins/2027-11-02-GA-Bulletin.pdf) |
| `la-2027-elections-calendar-pdf` | Louisiana Secretary of State, [2027 Elections](https://www.sos.la.gov/media/byfpyc5f/elections-calendar-2027.pdf), revised December 2026 |
| `la-rs-18-468-close-of-qualifying-html` | Louisiana State Legislature, [R.S. 18:468](https://legis.la.gov/legis/Law.aspx?d=81600) |
| `la-candidate-qualifying-fees-pdf` | Louisiana Secretary of State, [Fees/Nominating Petitions to Qualify for Office](https://www.sos.la.gov/media/0d3adgtr/candidate-qualifying-fees.pdf), revised June 2026 |
| `la-how-candidates-are-elected-html` | Louisiana Secretary of State, [How Candidates Are Elected](https://www.sos.la.gov/elections-voting/how-candidates-are-elected) |
| `tx-important-election-dates-html` | Texas Secretary of State, [Important Election Dates](https://www.sos.texas.gov/elections/important-election-dates) |
| `tx-2026-candidates-guide-html` | Texas Secretary of State, [Candidate's Guide for 2026](https://www.sos.texas.gov/elections/candidates-guide-2026) |

New Jersey's petition instructions for 2027 were not posted, and the links to earlier ones returned 404, so the signature rule comes from the law itself.

## Other sources added

| Source | What |
|---|---|
| `il-2026-candidates-guide-pdf` | Illinois State Board of Elections 2026 candidate guide: which Senate districts elect for two years |
| Hawaii Senate 20 drawing notice | Hawaii Office of Elections notice of the drawing of lots, kept beside the primary summary |

## Known limits

- 294 legislative seats that were up in 2026 still read unknown, the same number as with the refresh alone. In 166 of them the holder won the primary and no general is retained:
  - Florida (24), Hawaii (28) and Oklahoma (47) leave unopposed races off the general ballot or out of the file.
  - Nevada (37) and Ohio (30) have no 2026 general retained yet. Another 74 Ohio seats read unknown because only the Democratic side of the state's primary is retained.
- The 2025 Mississippi specials and the 2026 Nevada general are not retained. Retaining them would give the eight seats in #134 a score.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `house-district-presidential-2026-lines-v1`: 214,121 bytes; SHA-256 `7b7b6ea02caf6bd335e67fd41abbf798ef6d8ba055e61311d16d3becd5ace49b`; package `8e776347ec3f0c7194624979dc18f1c537f11b2838292b9b50b8b5cf29daa871` (unchanged)
- `senate-score-v01-projection-v1`: 208,949 bytes; SHA-256 `6f59b1aeaac1b56ea261201ad49bea6cd2260864b54f3804ee0a59b6a0436ae1`; package `c7a7dd8864bbb8848c767229f1ad7ef52c2a672a5f6cbcccf6cadf0971fbae49` (unchanged)
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,449 bytes; SHA-256 `6926f68f235f5c3f2063cc61332b8e119fbdafd14120a27e4c3572f784f650c2`; package `be273c338261cdf8ca6dd37ff80a2f4cb77c2059487d2d0a36d176b7833a06a1`
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `5e4937d5a6854d4d3aa2abc53b187664ba09e9da45c931578a1983ae2b28d29b`; package `ede4ca9b9a46c3d861459d5756f16d2c97e693da766e17788a9c6db13c9517d6`
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `f45125197c52846304df8c6406e15d9785b71f0bc575d000a40aaa5ee167053c`; package `9e409329cbfebb102380ea73d343d397e24dad95ce8db631fbb9bc657013889b` (unchanged)
- `state-legislative-roster-v1`: 6,099,168 bytes; SHA-256 `dff2fb5f8d0a41036a52e552b531aebbfb377183bf3265a7ba1bb6f3b792f81b`; package `6cc96da875fa623cb8df442544c7bb544dd058d8cb025b395ba437ccec32c2be` (unchanged)
- `state-legislative-general-results-v1`: 14,088,989 bytes; SHA-256 `f71f80bf943adfd348e260d80390bd0106999dac913f93ac4ba059e4a6ac1dce`; package `9d900fe7ee3cc04cdb2e52dc03176cd6b8160ed739ffb767255410b32dd3d252` (unchanged)
- `state-primary-results-2026-v1`: 9,123,068 bytes; SHA-256 `1dfbc979726c499c9955c9954fe4ee7751f8806a739057f86c78876b36b061e9`; package `ed2d9aa3442b70a320e7d5b2502882c627d8d8529928cf49d9033c22b0dd4633` (unchanged)
- `state-primary-results-2023-2025-v1`: 283,309 bytes; SHA-256 `309dcd5c30f0dd7b3d6f5b29052170835e84e46670a7b347ef59d9eaff900bdd`; package `d1300dff8b19ac5457c5dc9e66ab9b987e738a0003b6cf7cc02aabf7db85b59b` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,495,773 bytes; SHA-256 `7883be8044b18c894ce349e748679ce9b733adcbe5a45be063d6275f02390c2a`; package `1eda7929448f7821f2b6790b71ff7f01706ec1cc466346e187357368886b717e`
- `seat-outcome-ledger-v1`: 10,648,566 bytes; SHA-256 `33b90e098d0cdeb79c7f73c7fc6a8263c0d80fd237d048247ed1c80ef9c40611`; package `f2d7a3c8ca3b2abaa5d147d32bc4f465229928b340cedbdc01d162469eb27d2a`

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,610 seats up in 2026 as of 2026-12-22: 761 without retained evidence, 182 lost a primary, 15 ran for another office, 475 lost the general, 4204 won, 970 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-22 --skip-download
npm run rapid:publish -- --version v1.29 --date 2026-12-22
npm run data:verify
npm run test:fast
```
