# Seat outcome ledger

Status: active, 2026-11-04. Two artifacts answer what the Priority Index covered before the 2026 general election and what happened to each seat afterwards. Design: `docs/superpowers/specs/2026-11-04-seat-outcome-ledger-design.md`.

## The two artifacts

| Artifact | Built by | Rebuilt | Parents |
|---|---|---|---|
| `priority-index-pre-election-2026-v1` | `npm run rapid:freeze-pre-election`, once | never; the script refuses to run again | the four v1.17 projections and the release descriptor |
| `priority-index-pre-primary-2028-v1` (planned, not frozen) | `npm run rapid:freeze-pre-election -- --id priority-index-pre-primary-2028-v1 --date YYYY-MM-DD`, once, by 2028-02-18 | never | the same four projections and the release descriptor, as live on the freeze date |
| `state-primary-results-2026-v1` | `npm run rapid:state-primaries`, then `rapid:intake derive state-primary-results-2026-v1`; every `rapid:publish` | when an adapter changes | the official 2026 primary files each state adapter declares (`src/rapid-acquisition/state-primary/`) |
| `seat-outcome-ledger-v1` | `rapid:intake derive seat-outcome-ledger-v1`; every `rapid:publish` | weekly | the snapshot, `state-primary-results-2026-v1`, `house-incumbent-candidacy-v1`, the earlier 2026 House primary artifacts and reviewed House files, the 2026 state-legislative primary catalogs, the state-legislative roster, the governor projection, and the Congress rosters |

The snapshot holds every seat of the v1.17 release (7,916: 430 House, 100 Senate, 50 governors, 7,336 state legislative) with holder, party, score status, route, score, cross-chamber and chamber rank, and the unscored reason where there is one. Its test reproduces it from its parents; its digest never changes, so `/outcomes` always compares the same pre-election scores with the latest evidence.

The ledger joins each frozen row to the evidence retained at the refresh snapshot (`observedAt`) and writes a `comparison` block: outcome counts by chamber, route and score band (70+, 50–69.9, under 50) and by cross-chamber rank quartile. A second block, `primaryComparison`, counts the holder's 2026 primary for the same scored seats on the ballot (`won`, `lost`, `pending`, `not_on_ballot`, `other_office`, `unknown`). A won primary settles no outcome, so `comparison` counts it as unknown; the primary record keeps it, so a band's losses can be read against its settled primaries. The site reads both through `src/lib/outcome-ledger-view.ts`. The first reading is `docs/reviews/pre-election-index-primary-assessment-2026-11-06.md`; `docs/reviews/pre-election-index-2026-results-update-2026-12-06.md` tests the primary record seat by seat (`scripts/assess-democratic-primaries-2026.py`). Public endorsements of each loss's winner and losing holder are in `primary-loss-endorsements-2026-v1` (`docs/data/primary-loss-endorsements.md`).

## Which snapshot tests which route

The 2026 snapshot was frozen on 2026-11-03, after every primary, so a score read from a state's retained primaries already held its 2026 result (Georgia, Kentucky, North Carolina and Ohio: 120 seats). A route is tested against the snapshot that was frozen before the contest it is judged on.

| Route | Held by | Tested against | Contest |
|---|---|---|---|
| `deep_blue` | Democrat | the pre-primary snapshot | the holder's primary |
| `aipac_supported_blue` | Democrat | the pre-primary snapshot | the holder's primary |
| `democratic_incumbent_primary` | Democrat | the pre-primary snapshot | the holder's primary |
| `republican_fringe_general` | Republican | the pre-general snapshot | the general election |

For 2026 there is only the pre-general snapshot, so the Democratic-held routes were tested against it with the 120 seats left out. For 2028 the Democratic-held routes use `priority-index-pre-primary-2028-v1`, frozen before the first primary on 2028-03-07, and `republican_fringe_general` is tested against a pre-general snapshot frozen before the 2028 general (no id for it exists in the freeze command yet). Freeze dates and steps: `docs/operations/post-election-runbook.md`. The 2028 ledger is not built yet.

## Outcomes and evidence

| Outcome | Set when |
|---|---|
| `not_up_in_2026` | the seat's frozen `nextElectionYear` is not 2026 and no retained 2026 evidence puts a state seat on the ballot. Retained evidence counts when a 2026 primary or November 3 general in the seat's district names the holder, or when the district's November 3 generals and specials, or its regular primary, cover every frozen seat in it, so a two-member district that elects one member at a time is not read as fully up (`upIn2026` in `seat-outcome-ledger.ts`; 338 seats in v1.20) |
| `incumbent_ran_for_other_office` | the FEC candidate master (a 2026 file pinned in `house-incumbent-candidacy.ts`, whatever cycle the refresh is on) shows the House holder filed for the Senate, and the holder's own House primary did not nominate them |
| `incumbent_lost_primary` | the holder's own-party primary names the holder and the state marks another winner, or a certified count puts the holder outside the winning places |
| `incumbent_lost_general`, `incumbent_won` | the same rule on a retained general, or the roster of the term 2026 filled (`roster_change`): a holder it names won, a holder it does not name lost if they were on the general ballot and someone from another party now holds the seat |
| `open_seat_held`, `open_seat_flipped` | the holder was not on the ballot and the winner's party, from a retained general or the roster, matches or differs from the holder's |
| `seat_changed_hands` | the roster names a new holder but nothing shows whether the old holder was on the general ballot: a filing alone does not, so a retirement after filing and an unretained primary loss both read this way, never as a defeat. So does a nominee whose seat went to someone of their own party, who left another way, such as an appointment |
| `unknown` | nothing settling is retained |

`incumbent_lost_general` by roster change needs the holder known on the general ballot (a won primary) and a new holder from another party; the site labels `incumbent_ran_for_other_office` "Filed for another office (FEC)" because it rests on a Senate statement of candidacy matched by name, not on a campaign.

Every settled row carries `evidence` (one of `fec_filing`, `primary_source_marked_winner`, `primary_vote_order_certified`, `general_source_marked_winner`, `general_vote_order_certified`, `roster_change`), `evidenceSourceIds` (lock ids) and `observedAt`. `candidacy` says what the filings and the primary ballot showed (`filed_for_seat`, `filed_for_other_office`, `not_on_primary_ballot`, `not_observed`); `primary` and `general` carry their own status, contest id, count status and grade.

The rules run in this order and a later rule never overrides an earlier one: stage, candidacy, primary, general, roster change. Three kinds of later evidence do override, because they show the earlier fact did not decide the seat:

- A holder the new term's roster names was re-elected, whatever a filing or a primary count said before.
- A certified (or source-marked) general that names the holder on their own party's line, in the district whose primary they lost, settles the seat; `primary` still says `lost`. North Carolina House 119: Anna Ferguson lost the March primary, became the nominee after its winner died, and lost in November.
- A holder whose own primary nominated them ran for the seat, whatever else they filed for. SC-07: Russell Fry has an FEC Senate filing, and South Carolina's nominee list marks him for the House.

## What never settles an outcome

- An unofficial count. `countStatusOf` accepts only the certification statuses listed in `CERTIFIED_COUNT_STATUSES` (`src/rapid-acquisition/seat-outcome-evidence.ts`); anything else, including an absent status, is unofficial and leaves the contest `pending`.
- A first round in a state with primary runoffs (`PRIMARY_RUNOFF_THRESHOLDS` in `seat-outcome-resolver.ts`: AL, AR, GA, MS, OK, SC, TX at 50%; NC 30%; SD 35%) while the leader is at or under the threshold and the holder is in the top two. A holder outside the top two is out whatever the runoff decides.
- A tie for the last winning place. The tied candidates stay `pending` until the source marks a winner, a retained record says how the tie was settled, or a later round is retained. Two Republican primaries in Hawaii tied in 2026. Senate 20 was settled by lot, and the adapter marks the name in the election office's notice. In House 43 the state supreme court set the drawing aside and the primary was completed on the November ballot, which the adapter reads as a second round.
- A holder matched to no candidate, or to more than one. The match (`src/rapid-acquisition/holder-name-match.ts`) needs every family-name token, or the same letters across whole words ("DeStefano" and "De Stefano"), and a given name that is absent, equal, an initial, a prefix either way ("Ed", "Edward"), a common nickname ("Bill", "William") or the Congress roster's recorded nickname. Where that roster keeps only an initial for the first name ("J. Luis Correa"), the middle name counts too. One word of a compound family name matches only on a full first-name match. A `LAST, First` ballot name is reordered (not at a comma before "Jr."); `(I)` and `*` markers are stripped. A candidate who shares only the family name leaves the holder unknown, never absent. Names no rule connects are recorded one holder at a time with a source, in `src/rapid-acquisition/holder-names-reviewed.json` ([below](#holders-on-no-ballot)).
- Vote totals alone. Winners come from a source mark, a certified count, or the roster; the artifact's methodology records `winnerInference: false`.

## Holders on no ballot

When a ballot does not name a seat's holder, the index reads the seat as open or leaves it unscored. That is right for somebody who left, and wrong for a holder the ballot prints under another name. Every publish writes all such holders to `docs/reviews/holders-on-no-ballot-v1.json`, with the two closest names on that ballot: the frozen holders on 2026 ballots, and today's legislators on the ballot their seat is scored from (`src/rapid-acquisition/holder-name-review.ts`).

A row carries `review` when a name on the ballot may be the holder:

- it has the same family name;
- its family name is a letter or two apart, and the first name fits;
- it is the winner's, in the holder's party, with the holder's first name. A married name looks like this.

The review note lists these, and the unit suite fails while one is open. To settle one:

1. Find a page that says who the ballot name is.
2. Add it to `src/rapid-acquisition/holder-names-reviewed.json` under the holder's person id, with the page and one sentence. `givenNames` is for another first name of the same person ("Bud" Cook is Donald). `ballotNames` is for a whole name with another family name (the roster's Caroline Dunmoyer, Texas House 87, is on the 2024 and 2026 ballots as Caroline Fairly). `namesakes` is for somebody else, such as a relative who ran for the seat.
3. Run `npm run rapid:publish -- --version` with the release's own version again, because a settled name can change an outcome or a score.

A nickname many people share belongs in `NICKNAMES` in `holder-name-match.ts` instead.

## Primary evidence

`state-primary-results-2026-v1` is the primary evidence for every state with an adapter: every office the ledger follows (House, Senate, governor, both chambers, the Nebraska legislature and DC Council), every party, runoffs and special primaries. Each contest records its office, district, party (none on an all-party ballot), round, candidates with votes, and the names the source itself marks as nominees. CA and WA are top-two ballots and AK top-four: there the holder of any party has lost the primary when outside the advancing places, and no runoff rule applies. Where a state prints no contest for an unopposed nomination (NC, VA, DE, FL, CT, NY, AR, UT, NV, MN, KY, SC, AL, OK, SD), the adapter reads an official candidate or nominee list and reports those nominations as uncounted contests with the nominee marked.

For each seat the ledger takes the holder's own-party (or all-party) contest in the seat's district, and any contest for the same office elsewhere in the state that names the holder, so a holder moved by a redrawn map (TX-09 into TX-18) is followed. When either names the holder's family name, only those count; otherwise the district's contests stand as evidence the holder was not on that ballot. A holder the roster lists outside the major parties counts a party primary that names them.

The state's adapter replaces, for each office it covers, the earlier per-office files: the five rapid House artifacts (HI, IN, MS, SC, TN), the four state-legislative catalogs (GA, KY, NC, OH), and the eleven House primary files retained for review (`REVIEWED_HOUSE_PRIMARY_2026_IDS`), which the owner approved on 2026-11-04 for ledger use only, not for scoring. Coverage and the remaining gaps are in `docs/data/state-primaries-2026.md`.

## Adding evidence

- **A state primary adapter.** Write `src/rapid-acquisition/state-primary/<state>.ts` against the contract in `state-primary-results-2026.ts`, fetch with `npm run rapid:state-primaries -- --state XX --download-only`, and check with `npm run rapid:check-state-primary -- --state XX`, which prints the contest counts for `expectedContests`, every holder who lost, and the seats still unsettled. Then pin with `npm run rapid:state-primaries -- --state XX` and derive the artifact and the ledger.

- **A certified state-legislative general file.** Add it to the state's adapter (see `docs/operations/post-election-runbook.md`); the next `rapid:publish` derives `state-legislative-general-results-v1` and then the ledger, which reads that file's November 3, 2026 contests as general evidence (`stateLegislativeGeneralEntries` in `seat-outcome-evidence.ts`). A contest settles the holder only on a certified count, and the layer treats a contest as certified unless its source carries `resultStatus: "unofficial"`; unofficial returns leave the general `pending`. Earlier 2026 specials are not read. A contest whose write-in line reaches the winning places is left out, since the line may stand for several people. Georgia generals follow the runoff rule at 50% (`GENERAL_RUNOFF_THRESHOLDS`). For a holder who was not on the ballot, the open-seat rule names a party only when every winner of the contests in the holder's district (all seats of a multi-member contest, every position contest that day) shares it; otherwise the seat waits for the roster. Until a state's certified file is retained, its generals resolve through the roster.
- **A House, Senate or governor canvass.** Needs a per-state adapter like the state-legislative ones; none exists.
- **A new primary catalog.** Register it in the primary context; `stateLegislativePrimaryCatalogIds2026` picks up any 2026 catalog whose id contains `-state-legislative-`. A catalog that marks winners needs its winner field read in `readStateLegislativePrimaryEvidence2026`, which currently refuses such a catalog rather than guessing.
- **Rosters.** `readSuccessors` compares each frozen holder with the current Congress roster, the governor projection (by state) and the state-legislative roster (by district, pairing departed and arriving holders of the same party first, then in id order). After the 120th Congress is seated on 2027-01-03 and states seat their legislatures, the weekly publish turns most House, Senate and state rows from `unknown` into `roster_change` outcomes.
  - Only a term the 2026 election filled counts: a House term that starts on 2027-01-03, a Senate term that starts after 2026-11-03 and by 2027-01-03 and is not an appointment, and a governor whose term runs past 2026. An old roster, a later special election and an appointment settle nothing.
  - A House holder is looked for in every district, because a redrawn map can move a member. One found under another number is `incumbent_won`, and the row's `newSeatLabel` names the new district (CA-06's Ami Bera now holds CA-03). The field is absent when the district is the same.
  - State-legislative rosters carry no term dates, so a holder still listed settles nothing there; their results come from the certified generals.

## Reading the comparison honestly

A band whose rows are mostly `unknown` says nothing yet. The page prints the unknown column first for that reason. Compare routes within a chamber, not across chambers: the routes measure different things.
