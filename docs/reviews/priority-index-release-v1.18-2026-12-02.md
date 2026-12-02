# Priority Index v1.18 — 2026-12-02

## Outcome

First release after the November 3, 2026 general election. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (FEC and roster snapshot 2026-12-02, `fec-candidate-summary-2026-20261202`).

What changed:

- **Certified 2026 state-legislative returns for 26 jurisdictions**: AK, AL, AR, CO, CT, DC, DE, GA, HI, IA, ID, MA, ME, MN, NC, ND, NE, NM, OK, RI, SC, SD, TN, UT, VT and WY. 2,833 contests from 42 new sources. Each state's file was added by one agent and checked by a second against seats up, a second source for votes and parties, and the publisher's certification.
- **Outcome ledger**: 2,709 state-legislative seats now settle on a certified general count: 2,087 holders won, 188 lost, and 447 open seats were held (377) or flipped (70). Of the holders who lost, 178 are Republican and 6 Democratic. Before this release every general outcome was unknown.
- **Score layer**: 787 seats are carried as `roster_predates_contest`, unscored. Open States still lists the pre-election holders, and the roster snapshot (2026-12-02) is now later than the election, so the old rule (contest later than the snapshot) no longer caught them and outgoing holders were scored on their successor's race. The rule now also applies for 120 days after a contest (`ROSTER_SEATING_WINDOW_DAYS` in `state-legislative-score-v01.ts`). The count falls as rosters seat the winners. 6,137 seats are scored (6,823 in v1.17).
- **Rosters**: the Congress roster seats the Florida Senate special-election winner (term to 2029), so 34 Senate seats read as up in 2026, not 35. Nevada's legislature, seated the day after the election, is the first state roster to change.
- **Tooling**: `npm run rapid:check-state-general -- --state XX [--download] [--list]` parses a state's declared general sources from disk without touching the lock, and reports counts and duplicate contests.

Contests left out on purpose:

- **NC House 62**: under recount and excluded from the 2026-11-24 state canvass; the file's figures are the county canvass. Supplemental state canvass is set for 2026-12-04. Remove the filter in `north-carolina.ts` and set the count to 170 once it is canvassed.
- **TN House 93**: write-in candidates only, so there is no ballot-named candidate to read.
- **AR House 8 special**: the same-day election for the weeks left of the unexpired term; the full-term contest is read.
- **HI House 43**: a court-ordered Republican primary completed on the general ballot, not a general contest.
- **GA House 151** went to a 2026-12-01 runoff, which is not retained; the ledger leaves it pending under the Georgia runoff rule.

Recounts and amendments to watch (retain under a new id with `supersedes` if the publisher re-issues): AL Senate 10 (county recounts after certification; leader unchanged), AK House 29 and 30 (recount PDFs published 2026-12-01), MA 2nd Plymouth (recount 2026-12-03), MN Senate 4 (canvassing board reconvenes 2026-12-08), VT Caledonia Senate (recount differs by 3 votes; outcome unchanged), CT House 123 (32-vote margin after recanvass). Connecticut's file comes from the Secretary of the State's reporting site, flagged official after the 2026-11-25 canvass; its URLs are versioned and short-lived, so `--probe` will report them unreachable. Utah's file equals the signed state canvass although the publisher's official flag still reads false.

Known oddity: Nebraska's legislature is nonpartisan, so the ledger counts 12 of its open seats as flipped from "Other". Read Nebraska outcomes by holder, not by party.

## States still to add

Not certified or not yet published on 2026-12-02 (expected date where the publisher gives one):

| State | Status |
|---|---|
| WA | Certifies 2026-12-03. Results moved to results.votewa.gov (the "All Results Excel" report); a parser for it was written and checked (122 contests), then reverted to wait for certification. |
| IL | State Board canvass 2026-12-04. |
| TX | Governor's canvass by 2026-12-07. |
| MO | Certification due by 2026-12-08. |
| OR | 2026-12-10. |
| CA | Statement of Vote 2026-12-11. |
| WV | Probably mid-December, by the 2022 and 2024 pattern. |
| OH | Statewide certification pending as of 2026-11-27. |
| IN | Only the live, uncertified file exists; Senate 45 is under recount. |
| NY | Not certified. The database host now redirects to `ny.elstats3.civera.com`. |
| FL, KY, MD, PA | Certified general file not yet published at the adapter's publisher. |

Refused from this host's network (the official site blocks the VPN egress, and web.archive.org dropped every TLS handshake on 2026-12-02): AZ, KS, MI, MT, NH, NV and WI. Wisconsin reportedly certified on 2026-11-30. These need the residential route or a working archive path. Michigan also needs a new parser for `mvic.sos.state.mi.us`.

Not on the 2026 ballot: LA, MS, NJ and VA.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `senate-score-v01-projection-v1`: 209,013 bytes; SHA-256 `cf77e74b4b652c3ad4c5998e0ddfcee4409e4a95f73f3623a514220d4d25e32e`; package `1b7c5758ac766a8c37970f545f73d395d96b504745a7efce0f436857c27c3465` (unchanged)
- `house-score-v10-active-projection-v1`: 374,213 bytes; SHA-256 `26f3019943653e3142895e4f8c00d09ef78cd9a3b092ff99ece26527a6460b9d`; package `ed757ca891b0e60081c259efb34d0da4557f14a76a2f9b889626c0d86718f0f4` (unchanged)
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `b7fa4927bf966d5953e9935d67e344c9ccb27cc043b45ca5a1f592705954bce5`; package `3b70ba0783286393a38de44adade94fae20e4b4ef35826bd38852705b9ff8816` (unchanged)
- `house-score-v11-active-projection-v1`: 246,461 bytes; SHA-256 `aa1523acf8b08fc49a2b8d8d90fd37ace2bc310d300c890a20bff7c11650ef27`; package `9169c6a28f8599ba5874e2a3da2da6454c29c76da2021f4df8b7348bca556f0e` (unchanged)
- `governor-score-v01-projection-v1`: 100,766 bytes; SHA-256 `8e11fa42a6a0b14e2a7baf11b96807ee040fe97e4b83c9f3bec4534306a1b8fc`; package `e9749e8a00c2f33dd123e54ddf68f942497a37fe5774fa53c8a6a12ef3732a47` (unchanged)
- `state-legislative-roster-v1`: 6,086,495 bytes; SHA-256 `87dbd69cbf82eba725b7398873963f7fc1b2c65d3b8460c974fc3d450340cf8a`; package `b5f0c3a57518e257d7cad449bcf7f314d9a3aa6516b717151625b10927c4fb03` (unchanged)
- `state-legislative-general-results-v1`: 11,287,961 bytes; SHA-256 `a16fbce12c137590564325011d54c4a46e1f3e39ab6037368c2f11766599b2d4`; package `20b9d1b0f9e13f586688aed742820d46aaf469012f4f3758c718a28d288b950f` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,694,888 bytes; SHA-256 `f1dc5724f8eaff7b45acf12372ef9b68bbf1734ca2db5241a9c35446154b997c`; package `e4d0c843a3691d162cf4de01252214c83baea6be3c0263577e36d3dc0f5b3cbf`
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `seat-outcome-ledger-v1`: 10,025,924 bytes; SHA-256 `fe6d40be7aca07f4c830c3b5518a38a47240a4a293a7fbfd36620da8b0d66625`; package `0f4a63e30bd04c22ee85ad0691f6b6d660db153d1796f7b1795832d09316b7ce` (unchanged)

## Result status

Every retained general-election source is a certified canvass; no source was replaced in this release.

## 2026 outcomes

6,271 seats up in 2026 as of 2026-12-02: 3,363 without retained evidence, 169 lost a primary, 16 ran for another office, 188 lost the general, 2087 won, 448 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-02 --skip-download
npm run rapid:publish -- --version v1.18 --date 2026-12-02
npm run data:verify
npm run test:fast
```
