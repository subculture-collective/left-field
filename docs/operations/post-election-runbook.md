# Post-election update runbook (2026 general)

The 2026 general election is on November 3, 2026. This runbook covers bringing the Priority Index from pre-election baselines to the post-election map. Most of the work happens after certification and swearing-in, in December and January, not on November 4.

Written 2026-10-20. Commands and file paths refer to this repository.

Data the pages show but the score does not use is listed in [hand-run data](hand-run-data.md), with when to refresh each file.

## What updates on its own

The weekly GitHub Actions workflow (`.github/workflows/refresh.yml`, Mondays 09:17 UTC) retains the FEC candidate summary and master, the Congress roster (`legislators-current.json`), Open States legislator CSVs and executive files. It also rereads union elections and the list of special elections, and adds a week of [news about members](../data/member-news.md). It re-derives the derived artifacts, bumps the release and opens a draft pull request. Review the generated note under `docs/reviews/` and the news list in the pull request, then mark the pull request ready; it merges once Mirror CI passes.

The draft opens before the tests run, so a refresh that breaks a test still shows its diff. Opening it closes any older open `refresh/*` pull request with a link to the new one. The workflow then waits for Mirror CI. If any step fails, one message on the ntfy topic `homelab` names it and links to the run. The message uses the repository secret `NTFY_TOKEN`, a token that can only write to that topic. npm packages run only in the first job, whose token cannot push.

Picked up without code changes:

- **Senate**: new senators appear once `legislators-current.json` lists them. The builder requires exactly 100 senators. If a seat is vacant on refresh day, publish fails with `SENATE_V01_CLOSURE_INVALID`; rerun the next week or dispatch the workflow by hand.
- **Governors**: new governors appear once Open States lists the new role. On inauguration day, the role that ends on the snapshot date gives way to the one that starts.
- **State legislators**: Open States rosters replace holders as states seat their members.

## What does not update on its own

| Layer | Why | Action |
|---|---|---|
| State-legislative returns | Each source is a hand-written entry with its contest count | Add 2026 sources state by state (below) |
| House | v0.11 is frozen to the 119th Congress: it requires 218 Republicans and 430 seats, and sets `nextElectionYear` 2026 as a literal (`src/lib/house-priority-index.ts`) | Activate House v0.12, which scores the 120th Congress on the 2026 district lines, once the new House is seated. It is built and tested (`src/rapid-acquisition/house-score-v12.ts`, `src/lib/house-120-priority-index.ts`) but not registered, and its builder refuses any roster with a member whose term does not end on 2029-01-03. Steps: [Activating House v0.12](#activating-house-v012) |
| FEC cycle | Stays on 2026 until moved | Run the refresh with `--cycle 2028` (or the workflow `cycle` input) once first-quarter 2027 reports are in, about April 20, 2027. The 2028 file is nearly empty before then and would drop cash from most seats, so v0.12 starts on the 2026 cycle. The 2028 candidate master needs no switch: from the first week the FEC publishes `cn28.zip`, the refresh retains it beside the 2026 one, and `/registered` and `/new` read both. The 2026 candidacy evidence (`house-incumbent-candidacy.ts`) does not move with it. v0.11 reads it for open seats and the outcome ledger for members who ran for another office, so it stays pinned to `fec-candidate-master-2026-20261211`; a 2028 file would turn those 2026 outcomes into `unknown`. |
| Senate and governor summaries | `upIn2026` counts seats by `nextElectionYear` | Re-label for 2028 when the cycle moves |

## Timeline

1. **November 3–4: election night.** No action is required. The project waits for each state's certified canvass (decided 2026-11-03). If unofficial returns are retained for a state as an exception, mark the source `resultStatus: "unofficial"` (see `docs/data/rapid-intake.md`): every affected seat brief then says the baseline is unofficial, the methodology and sources pages name the state, the release descriptor lists it under `unofficialStates`, and the review note records it.
2. **November–December: certification.** States certify on their own schedules, from a few days to several weeks after the election. For each covered state, add the certified file as a new source with its contest count, then run `npm run rapid:state-returns -- --state XX` and `npm run rapid:publish -- --bump`. If the state had an unofficial source, remove that entry from the adapter and set `supersedes` on the certified one to its id (the build refuses both at once). The same publish settles that state's seats in `seat-outcome-ledger-v1`: holders who won or lost the general, and open seats held or flipped, by certified count. Before Open States seats the winners, a seat whose holder did not win is carried as `roster_predates_contest`, not scored; the rule applies to any contest held after the roster snapshot or up to 120 days before it. That is expected until the roster catches up.
3. **December–January: swearing-in.** The weekly refresh picks up roster changes. Watch the `roster_predates_contest` count in the state-legislative summary fall toward zero. New members bring new names: look up each one the review note lists under "Holders on no ballot" (`docs/data/outcome-ledger.md`), or the unit suite stays red. Every `rapid:publish` also rebuilds `seat-outcome-ledger-v1` (see `docs/data/outcome-ledger.md`): as rosters change, seats move from `unknown` to `roster_change` outcomes, and the review note's "2026 outcomes" line counts them. Check that a seat whose holder lost a certified primary is never later marked `incumbent_won`; the resolver's order forbids it, and the ledger test pins the four May losses.
4. **January 3, 2027: 120th Congress.** The Senate layer follows the next refresh. The House changes when v0.12 is activated (below).
5. **January 2027: governors take office** (most states). The governor layer follows the next refresh.

## Activating House v0.12

v0.12 reads the Congress roster and FEC summary named in the refresh pointer, so it can be built only after a refresh has retained the seated 120th House. January 3, 2027 is a Sunday: the refresh of Monday, January 4 may still hold the 119th. If `buildHouseScoreV12Projection` throws `HOUSE_V12_ROSTER_NOT_SEATED`, run the refresh again a day or two later.

The owner settled two questions about the model on 2026-12-18: new members with no voting record are ranked, and a missing primary value costs coverage in the House ([preview note](../reviews/house-score-v12-preview-2026-12-18.md#decided-by-the-owner-on-2026-12-18)). Neither needs asking again.

Do all of this in one pull request, kept as a draft or labelled `hold` until the owner has read the release note:

1. Retain the seated roster: `npm run rapid:refresh`, then build v0.12 and read its summary. Check the party split and the vacancies against the House Clerk.
2. Register `HOUSE_SCORE_V12` in `scripts/rapid/derived-artifacts.ts`, name it in the release descriptor (`scripts/rapid/publish.ts`) and load `house120PriorityBriefs()` instead of `housePriorityBriefsV11()` in `src/lib/priority-index-store.ts`, which every page reads. The 2026 snapshot and the ledger's 2026 outcomes keep v0.11: they describe the 119th House. `git grep -n "v0\.11\|V11"` finds the text and tests that still name it.
3. Change `PRE_PRIMARY_SNAPSHOT_2028.parentIds` from `HOUSE_SCORE_V11.id` to `HOUSE_SCORE_V12.id`.
4. End the cash hold: the Senate model reads the refresh pointer's FEC summary instead of `FEDERAL_CASH_HOLD`, and the hold message in `scripts/rapid/refresh.ts` goes. v0.10 is a frozen input and keeps its own.
5. Update the Method and Sources pages. Name the source of every redrawn state's margins (The Downballot's national sheet and nine county tables) on the Method page and in the release note. The table is in `docs/reviews/house-district-presidential-2026-lines-2026-12-18.md`.
6. Draw the House map on the same lines: read `/map-data/national-v2.json` instead of `national-v1.json` in `src/components/national-map.tsx`, point `src/lib/national-map.test.ts` at it, and change the boundary line under the map (`src/app/map/page.tsx`) and `docs/data/seat-map.md`.
7. Delete `house-120-provisional-roster.ts` and run the v0.12 tests on the real roster.
8. Publish with `npm run rapid:publish -- --bump`, run the checks, and close #48 from the merged pull request.

## Freezing the Priority Index for outcome tests

A frozen snapshot is the fixed point the outcome ledger compares against. The command is `npm run rapid:freeze-pre-election`. It writes one snapshot once, refuses an id that is already pinned or already on disk, and never moves a pinned file. `--id` picks the snapshot and `--date` is the day it is frozen for (YYYY-MM-DD). The date is required for every id except the 2026 one. It may not be in the future, may not precede the live release, and for the 2028 pre-primary snapshot may not be later than 2028-03-06.

| Snapshot | Tests | Frozen |
|---|---|---|
| `priority-index-pre-election-2026-v1` | the 2026 pre-general index, including `republican_fringe_general` | 2026-11-03, done |
| `priority-index-pre-primary-2028-v1` | the Democratic-held routes (`deep_blue`, `aipac_supported_blue`, `democratic_incumbent_primary`) against the 2028 primaries | by **Friday, 2028-02-18** |

The 2026 snapshot was frozen after every primary, so in Georgia, Kentucky, North Carolina and Ohio the score already held the 2026 primary and 120 seats left the primary test (`docs/reviews/pre-election-index-2026-results-update-2026-12-06.md`). The 2028 snapshot is taken before the first primary instead.

**Step, dated 2028-02-18 at the latest: freeze `priority-index-pre-primary-2028-v1`.**

1. Wait for the Monday 2028-02-14 refresh pull request to merge, so the live release is the newest one. Do not freeze on a branch with unmerged refresh work.
2. Check that the House, Senate, governor and state-legislative projections the builder reads are still the models in `PRE_PRIMARY_SNAPSHOT_2028.parentIds` (`src/rapid-acquisition/pre-election-snapshot-2026.ts`). A new House model for the 120th Congress, or a changed projection, means updating the builder and that list first, in a pull request of its own.
3. Run `npm run rapid:freeze-pre-election -- --id priority-index-pre-primary-2028-v1 --date 2028-02-18` (use the day you run it). It prints the seat count, model version, release date and digests.
4. Run `npm run data:verify`, then commit the new file and the `data/source-lock.json` entry. Do not run `rapid:publish` over them: the snapshot is pinned and never re-derived.
5. Record the model version, the freeze date and the digest in the review note for that week.

Why that date. Texas and North Carolina hold their primaries on **Tuesday, 2028-03-07**. Texas lists it on the Secretary of State's Important Election Dates page, which also gives early voting from 2028-02-24 and a candidate filing deadline of 2027-12-13, and says the dates are subject to the 2027 legislative session (https://www.sos.texas.gov/elections/important-election-dates, read 2026-12-07). North Carolina sets its primary in G.S. 163-1(b) as the Tuesday after the first Monday in March before each November general election, which is 2028-03-07 (https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_163/GS_163-1.html, read 2026-12-07). The freeze falls on the last Friday before Texas early voting opens and leaves two weeks before election day.

Earlier contests. Reported calendars put the Democratic early window (South Carolina 2028-01-22 through Virginia 2028-02-29) and the Republican caucuses and primaries before March, but those are presidential preference contests and name none of the seats in the index. That comes from news and tracker pages, not from the states, and no state calendar was found that puts a primary for a House, Senate, governor or legislative seat before 2028-03-07. Only Texas and North Carolina were read from their own sources. Re-read the Texas page and check the other March states (California, Arkansas, Alabama and the rest of the March 7 group) in January 2028; if one moves a covered primary earlier, move the freeze date and `latestDate` in `PRE_ELECTION_SNAPSHOT_SPECS` before February 18.

The 2028 outcome ledger is not built yet. The snapshot has no reader in the ledger until it is.

## Adding a 2026 state-legislative source

For each covered state:

1. Find the certified general-election file at the same publisher used for 2024.
2. Add a source entry with a new id, the HTTPS URL, path, `cycleYear: 2026` and `electionDate: "2026-11-03"`. Set `resultStatus: "unofficial"` if the state has not certified. If the entry replaces one already retained for the same returns, remove the old entry and set `supersedes` to its id.
3. Add its contest count to `expectedContests`. Check the count against the publisher's own summary page.
4. Run `npm run rapid:check-state-general -- --state XX --download --list` to fetch the file without touching the lock, read the counts for `expectedContests`, and compare the contests with the publisher's summary. It also reports duplicate contests.
5. Run `npm run rapid:state-returns -- --state XX`, then `npm run rapid:publish -- --bump`.

Status on 2026-12-18: 45 of 47 jurisdictions are in (release v1.27). Ohio and Nevada are still to add; what blocks each is in `docs/reviews/priority-index-release-v1.27-2026-12-18.md`.

When the vote order does not settle who won (a runoff, or Alaska's ranked-choice tabulation), retain the report that does as a companion source with an expected count of 0, and set `winners` on the contest. The margin stays the November one; the outcome ledger follows `winners`. `state-general/alaska.ts` and `state-general/georgia.ts` are the examples.

When a November contest elects for less than the chamber's regular term, set `termYears` on it, or the seat shows its next election too late. In 2026 that was 19 Illinois Senate districts, North Dakota House 20, 26 and 42 and Nebraska 41. North Dakota and Nebraska say so in the contest's own title; for Illinois the State Board of Elections' candidate guide lists the districts and is retained beside the canvass. A contest marked `special_general` needs nothing: its term already ends two years later. Look for a four-year district that was also on the ballot two years before.

Adapter notes:

- **West Virginia**: Senate seats are filed by their first retained cycle. A 2026 contest supersedes the 2022 contest for the same seat. An unexpired term (2026: Districts 3 and 17) is a second Senate contest in its district and belongs to the 2024 seat. The 2026 general is Clarity election 127496; its page read "Unofficial" until mid-December, so read the label before retaining.
- **Alaska**: the adapter dispatches on format. A `.csv` in the 2024 `ENRbyPrecinct.csv` layout parses as 2024 did. The 2026 URL is not yet published; confirm it on the Division of Elections site.
- **Vermont**: add a `YEARS` entry in `state-general/vermont.ts` with the year, election date and page count, then the per-page contest counts.
- **Clarity states (CO, IA, SC, WV)**: each election has a new Clarity election id in the URL.
- **PDF states (KS, KY, MO, OR)**: set `pdfLayoutExtract`. The layout of a new year's PDF may differ, so check the parse against the publisher's totals.
- **Arizona**: the Secretary of State publishes the canvass as a signed scan, and its sites block the VPN egress. Retain the scan (from the Internet Archive if the site still refuses), set `transcription`, and write `<pdf>-transcription.tsv` beside it in the 2024 layout. Check every total against the scan's county figures and against an independent county or precinct compilation; settle each disagreement from the scan and record it in `state-general/arizona.ts`.
- **Michigan, Nevada, Ohio**: the official hosts block the VPN egress, and the 2022 and 2024 files came from Internet Archive captures. For 2026, retain the certified file the same way once a capture taken after certification exists (or through the residential route), with the archive URL as the source URL. Ohio certified on 2026-12-04; its file is `https://publicfiles.ohiosos.gov/election-results/past-elections/2026/General%20Election:%20November%203,%202026/group1/statewide-races-summary.xlsx`, which returned 403 here and to the archive's December 7 capture. Nevada's archived `2026StateWideGeneral` pages read "Unofficial results" up to December 13, its new results site (`silverstateelection.nv.gov`) sits behind a bot filter, and its canvass page held only the June primary. Michigan's 2026 file is a Save Page Now capture of its certified `mvic.sos.state.mi.us` page, read by a parser for that format. Nevada's results pages give no party, so add that cycle's Legislative Counsel Bureau candidate list as a companion source; its 2022 list sits at a generic address that the Research Division reuses.
- **2026 primaries in Arizona and Michigan**: retained on 2026-12-18 the same way, as `state-primary/arizona.ts` (a transcribed scan) and `state-primary/michigan.ts` (the certified page). An earlier attempt failed because the archive throttled this network or held only a challenge page; both files downloaded in full through the residential route.
- **Florida**: the POST body carries `ElectionDate`.
- **California**: the workbook's name and folder change from one election to the next (`sov/2022-general/sov/csv-candidates.xlsx`, `sov/2024-general/sov/csv-all-candidates.xlsx`, and `statewide-elections/2026-general/sov/csv-voter-nominated.xlsx` for the 2026 general), and so can its sheet name. Read the link from the Statement of Vote page. The file host answers 403, not 404, for a file that does not exist.
- **New York**: for 2024 the source is the Board's election database at `ny.elstats.civera.com`, which this host can reach. On 2026-12-18 its 2026 rows still held only the June primary (election id 164), so the 2026 source is the Board's certified workbook. `elections.ny.gov` answers this host with a browser challenge; the workbook is an Internet Archive capture. It has one sheet per contest and a row per candidate and party line.
- **New Hampshire**: `sos.nh.gov` refuses this host. The 2026 sources are 25 Excel workbooks from Internet Archive captures, read through the residential proxy: one per county for the House and fifteen for the Senate. Recount and Ballot Law Commission columns sit beside the first count; the parser takes the last one. Capture after the recounts finish, usually by early December.
- **Texas, Pennsylvania**: the adapters carry year-specific rules (a 2022 skip in Texas, a candidate override in Pennsylvania). Check that they still hold for 2026.
- Publishers that block the VPN egress need the residential route described in `docs/data/rapid-intake.md`. On 2026-11-04 that network namespace no longer existed on the development host, and the development host's own egress was refused too; the NH, AZ, MI and Ohio Republican primary files wait on it (see `docs/data/state-primaries-2026.md`).
- 2026 primaries for every office come from `state-primary-results-2026-v1`, one adapter per state under `src/rapid-acquisition/state-primary/`; the outcome ledger reads it on every publish.

## When a retained file changes

Results change after retention in three ways: a certified canvass replaces unofficial returns, an amended canvass or recount replaces a certified file, or a publisher silently re-issues a file at the same URL. The handling is the same for all three.

- A retained file is never overwritten. `rapid:state-returns` verifies a file on disk against the lock, and restores a missing file only from identical bytes; anything else fails `STATE_RETURNS_EXISTING_MISMATCH`.
- Retain the new file under a new source id, remove the old entry from the adapter, set `supersedes` on the new entry to the old id, and say why in `note`. The build refuses a replacement whose predecessor is still declared or was never pinned. The old bytes stay pinned in the lock, the state summary records the pair, and `rapid:publish` lists it in the review note under "Result status".
- The weekly refresh runs `npm run rapid:state-returns -- --probe`, which re-fetches every declared URL and reports `changed`, `unreachable`, `unpinned` or `unchanged` per source, writing nothing. The report is in the refresh pull request body. A `changed` row is the signal to go through the steps above; `unreachable` is expected for the publishers that refuse the runner's egress (AZ, MI, NV, OH). Run the probe by hand with `--state XX` to check one state.

## Coverage gaps that remain

These are not part of this update and stay uncovered after it: statewide executives other than governor, and local offices beyond the IN, NC and NM primary catalogs. Every state legislature has retained returns, but 262 seats have no retained contest (as of v1.27), most of them in Louisiana, Oklahoma, Hawaii and Florida.
