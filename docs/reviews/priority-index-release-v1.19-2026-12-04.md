# Priority Index v1.19 — 2026-12-04

## Outcome

Second release after the November 3, 2026 general election. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (FEC and roster snapshot 2026-12-02, `fec-candidate-summary-2026-20261202`).

What changed:

- **Certified 2026 state-legislative returns for nine more states**: AZ, FL, IL, KS, MD, MI, MT, WA and WI. 1,083 contests from 11 new sources; 35 jurisdictions are now in. As in v1.18, one agent added each state's file and a second checked it against the seats up, a second source for votes and parties, and the publisher's certification.
  - Arizona, Kansas and Michigan come from Internet Archive captures of the official URL, because those hosts refuse this project's network.
  - Michigan moved its results to `mvic.sos.state.mi.us`, and Illinois has published only its canvass book PDF for 2026, so both adapters gained a parser for the new format. Montana's legislative canvass prints surnames only; the results service's candidate list is retained beside it for full names.
- **Outcome ledger**: 3,738 state-legislative seats now have a settled general outcome (2,709 in v1.18), 3,725 of them on a certified count and 13 through roster changes. 2,838 holders won, 263 lost, and 637 open seats were held (547) or flipped (90). Of the holders who lost, 249 are Republican, 10 Democratic and 4 independent or other; four of the Democrats lost Washington top-two races to other Democrats.
  - The ledger no longer follows a holder into another district when their own district's contest names them. It had credited two holders with a namesake's loss: SC House 62's Robert Williams (who won his own race, 9,858 to 222) with House 42's Robert Larry Williams, and MD House 27C's Mark Fisher with a Mark Fisher in District 13. SC House 62 was wrong in v1.18 too. MA House 17th Essex's Frank Moran now cites his own contest; his outcome was already right.
- **Score layer**: the 120-day roster rule from v1.18 now decides whether a holder won with the outcome ledger's name matcher (`holder-name-match.ts`) instead of the scorer's own first-initial match.
  - The old match missed nicknames and "LAST, First" ballots, so 30 holders who won were carried as `roster_predates_contest` and left unscored, among them Bill Hauter (IL House 87, "William E Hauter") and Joe Bellino (MI Senate 16, "Bellino, Joseph"). They are scored again.
  - 11 holders whose ballot name matched only by first initial are now carried as `roster_predates_contest`; the ledger already left all 11 `unknown`. One of them was a different person: MT House 83, Jill Cohenour's seat, was won by Joe Cohenour.
  - 1,112 seats are carried as `roster_predates_contest` (787 in v1.18) and 5,938 are scored (6,137). Both counts move back as rosters seat the winners.
- **Evaluation**: `docs/reviews/pre-election-index-general-assessment-2026-12-04.md` compares the frozen v1.17 index with the 2026 generals. `scripts/assess-state-legislative-general-2026.py` reproduces its state-legislative numbers. The order held up: 54 of the 63 Republican-held legislative seats scored 70 or more flipped. But the score is set for a neutral year, and in this wave 134 of the 287 flips came from seats scored under 50.
- North Carolina's 2024 source note again reads "120 House and 50 Senate contests". v1.18 had copied the 2026 House District 62 caveat onto it.

Contests left out on purpose:

- **NC House 62**: the supplemental state canvass was set for 2026-12-04. At 17:04 UTC that day the published file was unchanged (Last-Modified 2026-11-30, the same 1,695,817 bytes). When it changes, retain it under a new id with `supersedes`, remove the filter in `north-carolina.ts` and set the count to 170.
- **TN House 93, AR House 8 special, HI House 43, GA House 151 runoff**: as in v1.18.
- **Florida's unopposed races**: Florida leaves them off the ballot, so 29 House seats and Senate 4 and 16 have no 2026 contest. The 2024 House and 2022 Senate contests still stand in for them, although the adapter's own rule says an older contest never stands in for a newer uncontested one. Narrowing those cycles would change their pinned contest counts; that is the owner's decision.
- **Montana write-ins**: the canvass omits them, as in 2022 and 2024, so Senate 22 reads as a one-candidate race.

Recounts and amendments to watch, new in this release: WA LD 25 Position 2 (Pierce County hand recount, results due 2026-12-07), WA LD 35 Senate (279 votes, inside the mandatory machine-recount range) and AZ House 27 (automatic recount, 313 votes). Still open from v1.18: AL Senate 10, AK House 29 and 30, MA 2nd Plymouth, MN Senate 4, VT Caledonia Senate and CT House 123.

Known oddities:

- Wisconsin coded its nine 2026 independents "NP", which maps to Other; in 2024 it used "IND", which maps to Independent. Margins use only the two major parties, so scores are unaffected.
- WA House 6: neither member ran in 2026, so neither position contest names them, and both seats read `no_contest_for_district` until the roster seats the winners.
- Illinois House 103: a write-in candidate drew 1,420 votes against Carol Ammons, the largest write-in in the file.
- Nebraska's nonpartisan seats, as in v1.18.

## States still to add

As of 2026-12-04:

| State | Status |
|---|---|
| NH | Certified; House recounts ended 2026-11-20. The official host refuses this network. Save Page Now captured all 25 legislative workbooks between 17:15 and 17:26 UTC on 2026-12-04, but an hour later the archive still served only the pre-recount captures of 2026-11-14. A parser for the 2026 workbooks is drafted and waits on those captures. |
| NV | The state canvass was due 2026-11-24, but on 2026-12-04 the results feed still reads "Unofficial" and no official abstract is posted. |
| OH | Not certified at 17:10 UTC on 2026-12-04, about the 31-day deadline. The House District 44 recount is under way. `ohiosos.gov` refuses this network. |
| TX | Governor's canvass by 2026-12-07. |
| MO | Certification due by 2026-12-08. |
| OR | 2026-12-10. |
| CA | Statement of Vote 2026-12-11. |
| NY | Not certified on 2026-12-03; the 2025 general was certified on 2025-12-09. The elections database (`ny.elstats3.civera.com`) needs a browser User-Agent, and the adapter's fixed election id must become per-source. |
| KY | The State Board's deadline was 2026-11-23, but the certification PDF was not posted on 2026-12-03. The 2024 one appeared on 2024-12-05. |
| PA | Still "Unofficial" on the returns site on 2026-12-03. The 2024 precinct file came in late January. |
| WV | Probably mid-December, by the 2022 and 2024 pattern. |
| IN | Only the live, uncertified file exists; Senate 45 is under recount. |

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
- `state-legislative-general-results-v1`: 12,431,701 bytes; SHA-256 `69e5d33f1eb908df8c897b4e7b800d0e49894cb780c1386dc79fbac29f3ba199`; package `d6078e530846fda21513916252b8be615d886ec463188691fce2158f4a3588fb`
- `state-legislative-score-v01-projection-v1`: 13,547,257 bytes; SHA-256 `55cc8b196045ebc50d039378a0d569c5ded3bffd46bbb4eb5e485a650da6ba5c`; package `7c5aa7437d1d26858a889148f0f4a860e57cb6d470dd0f3d4e9740a83c7c3041`
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `seat-outcome-ledger-v1`: 10,218,307 bytes; SHA-256 `6b941605b45584cc853af82edd2d6d3f90352fd45ba9833857a3301b0a1f47a5`; package `23c0351ba269bf55b90fc5ceac36328cd8cf8f76b7221bcea2fda38edbd8cafe`

## Result status

Every retained general-election source is a certified canvass; no source was replaced in this release.

## 2026 outcomes

6,271 seats up in 2026 as of 2026-12-02: 2,347 without retained evidence, 169 lost a primary, 16 ran for another office, 263 lost the general, 2838 won, 638 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-02 --skip-download
npm run rapid:publish -- --version v1.19 --date 2026-12-04
npm run data:verify
npm run test:fast
```
