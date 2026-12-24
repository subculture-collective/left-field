# Data that somebody has to refresh by hand

The weekly workflow (`.github/workflows/refresh.yml`, Mondays 09:17 UTC) rereads the FEC candidate files, the rosters, union elections, the list of special elections and the news about members. Everything in the table below stays as it was until somebody runs its script or edits its file. None of it feeds the score, so a refresh needs no new model version and no review note. Each page prints the date its data was read.

Written 2026-12-23. Run the scripts with `python3 -I` from the repository root. `DIR` is any folder outside the repository; delete it to read the sources afresh. The FEC's files hold home addresses, so never copy anything from `DIR` into the repository.

| Pages | Data file in `src/rapid-acquisition/` | How to refresh it | When |
|---|---|---|---|
| `/member-money`, seat pages | `member-money.json` | `scripts/build-member-money.py fetch DIR`, then `build DIR` | After each FEC quarter: about Feb 5, Apr 20, Jul 20 and Oct 20. A PAC printed as unsorted goes into `scripts/pac-industries.json` |
| `/votes`, seat pages | `key-votes.json` | Add the vote and its words to the list in `scripts/build-key-votes.py`, then `fetch DIR` and `build DIR` | When a vote splits the Democrats, and once the 120th Congress has voted enough for party-line shares to mean something (about June 2027) |
| Seat pages | `general-results.json` | `scripts/build-general-results.py fetch DIR`, then `build DIR` | Once in February 2027 for late corrections. Drop the House and Senate rows when the House Clerk's 2026 volume is out |
| `/new-members`, `/find?general=new`, state pages | `new-members-2027.json` | Written by `npx tsx scripts/build-new-members.ts` on 2026-12-23. **Do not run it again after January 3, 2027**: it needs the holders of 2026. Correct the file by hand | When a count or a name is wrong |
| `/open-seats` | `open-seats.json` | The three commands at the top of `scripts/build-open-seats.py` | After the January rosters are in, and after each November |
| `/open-seats` | `announced-departures.json` | Edit by hand; every row links what it rests on | When a member says they are leaving |
| `/special-elections` | `special-elections-checked.json` | Edit by hand: the day to file, the primary, the state's own page, and who serves until the election (`successor`). The workflow keeps the list itself, except for the U.S. Senate, which is entered here (`listed`) | When the weekly pull request shows a new race |
| `/in-the-news`, seat pages and briefs | `member-news.json` | The weekly workflow adds each week. By hand: `npx tsx scripts/build-member-news.ts`. See [how it works](../data/member-news.md) | When the workflow has missed more than two weeks, or a reader reports a story about the wrong person: delete its line |
| `/challengers`, `/outside-money` | `house-primary-money.json`, `house-primary-outside.json`, `house-primary-donors.json` | The commands at the top of `scripts/build-house-primary-money.py` | After the 2028 primaries. Add 2028 to `YEARS` first |
| `/challengers` | `challenger-spending.json` | `scripts/build-challenger-spending.py fetch DIR`, then `build DIR` and `words DIR`. Read the list `words` prints, and the names `build` could not date. Its files name everyone a campaign paid, so keep DIR out of the repository | After every run of `build-house-primary-money.py`, which it reads |
| `/open-seat-primaries`, open House seat pages and briefs | `house-open-primaries.json` | `python3 -I scripts/build-open-primaries.py build PRIMARIES PAYMENTS`, with the folders the two rows above and `build-endorsements.py` fill. It prints candidates with votes and no payments; tie those by hand in `OTHER_COMMITTEES` | After the 2028 general election, once it is known who won in November |
| `/may-open`, House seat pages and briefs, the shortlist | `house-departures.json` | `python3 -I scripts/build-house-departures.py fetch DIR`, then `build DIR`. Delete `legislators-current.json` and the newest election page from DIR first to read them again. It prints anyone it cannot account for; nobody should be left | In January 2027 for the members sworn in, then every few months. After the 2028 election add 2028 to `YEARS` |
| `/primary-votes`, `/priorities/[id]/primary`, seat pages and briefs, the shortlist | `primary-precincts/*.json`, one file per state | `uv run --no-project --with python-calamine python scripts/build-primary-precincts.py fetch DIR`, then `build DIR`, with a state code after `DIR` for one state. Save Maine’s files by hand; the script names them. It stops where a contest does not add up to the published total. Whom Bernie Sanders endorsed is in `STATEWIDE` in `src/lib/primary-precincts.ts` | After each primary, once the state has published its precinct file |
| `/legislative-costs`, legislative seat pages in Massachusetts | `legislative-primary-costs.json` | `npx tsx scripts/build-legislative-primary-costs.ts fetch DIR`, then `build DIR`. It asks only for names, districts and totals. Before adding a state, check whether it forbids commercial use of its reports, as Hawaii, Washington, Michigan and Iowa do (#103) | Once after January 20, 2027, when year-end reports are in, then after the 2028 primaries (add 2028 to `YEARS`) |
| `/shortlist`, seat pages and briefs, `/find?party=S` | `dsa-officeholders.json` | `npx tsx scripts/build-dsa-officeholders.ts fetch DIR`, then `build DIR`. It prints the people it could not match to a seat; read that list before committing | In January 2027 once new members are sworn in, then after each primary season |
| `/issues`, seat pages in Massachusetts | `massachusetts-question-votes.json` | Add the question's number to `scripts/build-massachusetts-question-votes.ts` and its words to `ballot-questions.ts`, then `npx tsx scripts/build-massachusetts-question-votes.ts fetch DIR` and `build DIR` | After November 2028 |
| `/close-primaries`, seat pages | `close-primaries-checked.json` | Edit by hand, by the rules in `docs/data/close-primaries.md`. The seats come from the retained counts by themselves | When a holder changes, a runner-up says they will run again, or a seat appears without notes. A new list is needed after the 2028 primaries |
| `/endorsements`, seat pages | `house-endorsements.json`; `endorsers.json` is the list of whom we follow | `scripts/build-endorsements.py fetch DIR`, then `build DIR`, with the same `DIR` as the row above. `names DIR` prints frequent endorsers the list lacks | After the 2028 primaries. Rebuild after any edit to `endorsers.json` |
| New Hampshire's legislative seat pages and briefs, `/find`, the shortlist | `listed-primaries.json` | Put the newest revision numbers in `PAGES` in `scripts/build-listed-primaries.ts`, then `npx tsx scripts/build-listed-primaries.ts fetch DIR` and `build DIR`. It prints every contest it leaves out and why. The state's lists of winners hold home addresses, so keep DIR out of the repository | When Wikipedia's page has more than six counties' primaries, or the state's own files can be fetched: then write an adapter and delete this |
| `/ballot-access` | `ballot-access.json` | `scripts/check-ballot-access.py DIR` lists quoted rules that are no longer on their page; correct those by hand | September 2027, when states publish their 2028 guides, and again in December 2027 |
| `/cities` | `city-elections-2027.json` | Edit by hand | Through 2027 as clerks publish dates; a 2028 file is needed by October 2027 |
| `/calendar` | `filing-deadlines.ts`, `primary-calendar-2028.ts` | Edit by hand. Then `npm run rapid:filing-deadlines` and `npm run rapid:primary-calendar` keep the pages each date rests on and pin them; add `-- --check` to verify only | Each time a state publishes its 2028 calendar |

Three seat-fact packages live in `data/metadata/`, not in that folder. Each command pins its output in the source lock. Add `-- --check` to a `generate:` command to verify without writing.

| Pages | Package | How to rebuild it | When |
|---|---|---|---|
| Seat pages, `/find` | `district-profiles-v1.json` | `npm run acquire:district-profiles` downloads the Census tables into a cache outside the repository and keeps only the rows the profiles read. Then `npm run generate:district-profiles` | When the Census publishes a new 5-year release |
| Seat pages, `/find`, `/issues` | `state-district-presidential-2024-v1.json`, `house-district-presidential-2026-lines-v1.json`, `district-question-votes-v1.json` | `npm run generate:district-votes`. It takes about eleven minutes; `-- --state XX` tries one state and writes nothing. `npx tsx scripts/rapid/retain-precinct-extracts.ts` keeps the parts of other precinct files it reads (`src/rapid-acquisition/precinct-extracts.ts` lists them), and `scripts/build-district-line-changes.py` measures how many people a new map moved | When a state's precinct returns or district lines change |
| `/congress`, seat pages, briefs | `member-records-v1.json` | `npm run generate:member-records` reads the roster the weekly refresh points at. `npm run acquire:member-records` fetches the bill and vote files; run it first after adding a bill to the list in `src/rapid-acquisition/member-records.ts` | After the January rosters are in, and after any change to that list |

## January 2027

About 170 seats in Congress and governorships change hands. In this order:

1. Wait for the weekly refresh whose roster holds the new members (January 4 may still hold the old House; see the [post-election runbook](post-election-runbook.md)). Activate House v0.12.
2. Run `build-member-money.py`, `build-open-seats.py` and `npm run generate:member-records`. New members have no votes yet, so leave `key-votes.json` alone. Their pages say so.
3. Open one seat that changed hands, such as `/priorities/seat_house_pa_10_current`. It should name the new holder and no longer say "takes office". `/find?general=new` still lists the same seats, now with their new holders.
4. Run `npm run data:licenses` if a pin changed, then `npm run typecheck`, `npm run lint` and `npm run test:fast`. Some tests name members who have left; correct those by hand.

## If a source stops answering

- The FEC's API allows a few requests an hour without a key. A free key from api.data.gov raises that a great deal.
- Wikipedia answers "too many requests" to bursts. The scripts wait and try again.
- Some state sites refuse servers. `check-ballot-access.py` lists those pages; open them in a browser.
