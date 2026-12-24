# 2026 primary coverage

Status: 2026-11-04. `state-primary-results-2026-v1` holds 9,550 contests from 49 jurisdictions' official 2026 primary returns (135 sources). Of the 6,271 seats on the 2026 ballot, the ledger settles the holder's primary for 5,551 (won, lost, pending, or not on the ballot) and records 169 incumbent primary losses. The rest are unsettled: 669 seats have no contest and 51 have a contest whose candidates the holder cannot be matched to.

Update 2026-12-18: Arizona and Michigan are retained, both from Internet Archive captures read through the development host's ISP exit. The layer now holds 10,025 contests from all 50 states and D.C. (137 sources). The ledger records 182 incumbent primary losses. The other rows below still carry their November 4 counts.

Primaries held before 2026 are in a package of their own, `state-primary-results-2023-2025-v1` (see [primaries held before 2026](state-primaries-before-2026.md)). New Jersey's lists print candidates' addresses, so their PDFs are pinned but not kept and the extracts have the addresses removed. That holds for every New Jersey list kept here, the 2022 to 2026 House and 2026 Senate primaries and the 2023 and 2025 general elections too (`scripts/redact-candidate-addresses.ts --check`).

How the layer works, and how to add a state, is in `docs/data/outcome-ledger.md`.

## Gaps

| State | Seats unsettled | Why |
|---|---|---|
| NH | 408 of 409 | sos.nh.gov refuses this project's network (HTTP 403), and the Internet Archive holds no legislative primary count. See [New Hampshire](#new-hampshire). |
| OH | 85 of 130 | Only the Democratic canvass workbook is retained. The Republican and Libertarian workbooks are refused by the official host and the archive holds only 404 captures. |
| ME | 11 of 190 | Four seats with no contest, seven name mismatches. |
| LA | 6 of 7 | The May 16 House party primaries were suspended for a redraw; those races moved to the November open primary, so no primary exists. |
| others | 57 in total | Name matches the matcher leaves open on purpose (a different candidate with the holder's family name, as in TX-22 and AK-S2), nicknames outside the table (Bud, Arnie, Misha, Gus), roster names that differ from the ballot (TX House 87 "Caroline Fairly", NY Assembly 3 "De Stefano"), primaries in which the only line was a write-in, and independents who have no primary. |

The runbook's residential network route for refusing publishers (a network namespace on the development host) no longer exists. Arizona and Michigan came through the archive instead. Retaining the rest of NH and OH needs that route restored or another network path; the adapters and contract are ready for the files.

## New Hampshire

Checked again on December 24, 2026. The Internet Archive now holds more of the state's September primary (both 2nd District workbooks, the governor and Senate summaries, some counties' Senate files), but no file with votes for the legislature. It does hold the state's two lists of primary winners (`2026-sp-winners-democratic.pdf` and `-republican.pdf` on mm.nh.gov, captured November 14).

So 208 primaries come from Wikipedia: `src/rapid-acquisition/listed-primaries.json`, built by `scripts/build-listed-primaries.ts` from fixed revisions of the pages on the 2026 House and Senate elections (CC BY-SA 4.0). A contest is kept only if its lines add up to its total, the winners it marks are exactly the winners on the state's list, and it fills as many seats as the district's general election. 763 of the 767 general-election lines on the same pages agree with the official returns. Four contests fail a check and are left out: Hillsborough 1, 16, 28 and 33, all Democratic.

- **Covered:** six of the ten counties (Belknap, Carroll, Cheshire, Coos, Grafton, Hillsborough) and the four contested Senate primaries (16 for both parties, 17 Republican, 20 Democratic). The editors have not entered the other counties yet.
- **Used by:** the seat record, so seat pages, briefs, `/find` and the shortlist. Each says the votes are from Wikipedia and links the revision. The score and the outcome ledger do not read it.
- **Not shown:** a seat without a contest here still says there is no primary. It is never called unopposed.
- **Addresses:** the state's lists print every winner's home address. They stay outside the repository, and the script reads only the column of names.

## Source caveats

- **TX**: the Civix API serves each canvass PDF base64-encoded in a JSON body; the retained bytes are the decoded PDFs, so `--probe` reports these sources as changed. Re-retaining means decoding again.
- **AK**: the results host omits its intermediate certificate; fetching needs `NODE_EXTRA_CA_CERTS` pointing at the GlobalSign intermediate.
- **TN**: the host's bot filter answers Node's fetch with an empty 202; the file was fetched with curl. Retention now refuses an empty or 202 response rather than saving it.
- **OK**: the race-level CSV export sits behind the results site's public app; the files were fetched once and placed at their paths.
- **CT, AR**: unopposed nominations come from the state's election-night reporting site's ballot listing (candidate names and parties only; its vote counts are not read). **NY** uses the State Board's certification of the general-election ballot, through an archive capture.
- **FL**: the candidate list was retained on November 4; the Division may later change statuses to Elected or Defeated, so the probe will report it changed.
- **HI**: the certified summary was re-issued at the URL the earlier House artifact pinned; the statewide adapter retains the current bytes under its own id. The notice of the drawing of lots in Senate 20 is retained beside it, and House 43's completed Republican primary is read from the certified general file.
- **AL**: Districts 1, 2, 6 and 7 re-ran their nominations on August 11 under the new map. Those contests carry `special` so their ids do not collide with May's.
- **Candidate contact details (2026-12-23)**: the NC, SD, FL, OK, DE, KY, CT and VA lists print candidates' addresses, phone numbers and emails (OK only each filer's city; VA's is a workbook, FL's also holds each candidate's voter registration number). The tree keeps each of them only with those values blanked, in a file of the same format that the adapters read; the original is pinned in the source lock by URL, size and SHA-256. `npx tsx scripts/redact-candidate-addresses.ts --check` fails if a value comes back, and `docs/reviews/candidate-contact-redaction-v1.json` records the sizes, hashes and counts. New intakes filter before writing to disk.
