# Priority Index v1.24 — 2026-12-11

## Outcome

Adds the certified 2026 legislative returns of Texas, Missouri, Oregon, Kentucky and Pennsylvania, so 40 of the 47 jurisdictions that elected legislators in 2026 are in. It also applies recounts and Alaska's ranked-choice tabulations, matches more holders to their ballot names, and takes the December 11 rosters.

- **Results.** 770 more seats are settled, nearly all in the five new states. 1,679 of the 6,609 seats up in 2026 still have no retained result, down from 2,449. 404 of those are House seats and 1,082 are in the seven states still to add.
- **Two wrong results fixed.** v1.23 read Alaska's first-choice counts as final and recorded Kevin McCabe (AK House 30) and Cathy Tilton (AK Senate M) as re-elected. The certified ranked-choice tabulations elected Massie and Berry. Georgia House 151 is now settled by its runoff.
- **Governors.** Alaska and Hawaii swore in their governors on December 7, and the v1.23 code refused a state whose roster holder had changed, so `rapid:publish` failed, and so did the refresh workflow on December 11. A certified winner whose term has begun now takes over the seat: Jonathan Kreiss-Tomkins in Alaska, and Josh Green for a second term in Hawaii.
- **Cash.** House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48). This release retains `fec-candidate-summary-2026-20261211` but does not apply it. House and Senate scores do not change.

## Sources added or replaced

| State | What | Contests |
|---|---|---|
| TX | Certified canvass, added | 150 House, 16 Senate |
| MO | Certified results by county, added | 163 House, 17 Senate |
| OR | Official abstract, added | 60 House, 15 Senate |
| KY | Certification of the general, added | 100 House, 19 Senate |
| PA | Certified official returns, added | 203 House, 25 Senate |
| NC | House 62 no longer left out | 1 House |
| AL | Senate 10 recount certification, read in place of the canvass for that seat | none new |
| AK | Ranked-choice reports for House 30 and Senate M, which name the winners | none new |
| GA | December runoff workbook, which names the House 151 winner | none new |
| MA, MN | Files re-issued after recounts (2nd Plymouth House; Senate 4) | none new |
| MD | The Board's legislative breakdown file replaces its two results pages | none new |

Pennsylvania's 228 winners were compared with the members Open States lists as seated since December 1: all 228 agree.

## Score changes

Only state-legislative scores and Alaska's governor move. 4,880 of 7,336 legislative seats are scored, against 4,904 in v1.23.

- 206 seats rose and 23 fell, 110 joined the ranking and 134 left it. Nearly all are in the five new states.
- The seats that left are mostly holders who did not win in November. They wait as `roster_predates_contest` until Open States seats the winners (1,244 now, from 1,112). Missouri's term-limited holders, which v1.23 named as a problem, leave this way.
- 81 Republican seats that had no Democrat in the older contest drew one in 2026 and are now scored. 22 went the other way.
- Republican-held seats at 70 or more: 127, from 120. At 50 or more: 441, from 416. The biggest rises are in Texas, where the 2026 margins replace 2024's: House 25, 29, 61, 67 and 99 and Senate 2 each rise by more than 59 points.

## Holder names

Reviewing the unsettled seats turned up 15 holders whose ballot name the matcher could not settle. Five are the holder under another given name (`KNOWN_GIVEN_NAMES`): MN House 26A, WI Assembly 55, RI House 55 and 70, ME Senate 2. Ten are someone else with the same family name, usually a relative running for the open seat (`KNOWN_NAMESAKES`): AK House 34, AZ House 13, GA House 100, KS House 47, MO House 94 and 127, MT House 16 and 83, VT Grand Isle-Chittenden and VT Rutland-9. Each entry cites its source. KS House 47, MT House 83, VT Rutland-9 and GA House 100 rest on pages that name the candidate and the holder separately, not on one page that says they differ.

## States still to add

Checked 2026-12-11.

| State | Status | Next |
|---|---|---|
| CA | Not certified when checked; the state certifies on December 11. | December 12 |
| NY | No certified file reachable. `elections.ny.gov` returns 403, and no archive copy was found. | December 18 |
| OH | `publicfiles.ohiosos.gov` returns 403 to this host. | When an archive copy exists |
| NV | No certified file found. | When the Secretary of State posts one |
| NH | Certified. The official host refuses this network, and the Internet Archive, which holds copies from December 4, was rate-limiting it (429). | Retry the archive |
| IN | Senate 45 is under recount; hearing December 16. | December 17 and 22 |
| WV | The results page still reads "Unofficial". | December 18 and 21 |

House, Senate and most governor seats settle when the rosters change in January.

## Results that may still move

- **TX House 61.** The Republican leads by 7 votes; a hand recount may finish between December 15 and 18.
- **TX House 93.** The Democrat who won was ruled ineligible. A special election fills the seat, so the ledger does not count a new holder.
- **AZ House and Senate 27.** A recount moved one or two votes. The official file could not be reached from here, so the earlier canvass stays; no winner changes.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `senate-score-v01-projection-v1`: 209,011 bytes; SHA-256 `6b6278b8336e27fb2429c33a04e94d744dadabb03245a46d2f5b4b2fcf27f7ca`; package `a57884bdd1ac798684ddf9ce288ee463398051601f6afdf44ea3eab24ea079fb`
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `f7ee3ccef4f26171fda63e15d569747f8b25be58d46f35c8746c2bfe405abc53`; package `52d55d0e3ff07566984ad24bd34ac4b2165e085ad1200f7e2b593de9e551d991`
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `2981cda79e3ed8b026caf942ae5275e4fe77c8f9748562f856fe92e0e1e8136d`; package `d4c2fdaa264b5a79d4bfc60c4d54cfa823a0c6a2683fc52a2e4f3fc59dc42884`
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `b9d52c119f61286c3e0dcec0716f9dc688276f1af53f64b7211d3b378d91f800`; package `ed7eb64358bec3aa28a1cd3bac3eee53fed64d989870a8d59edde7e9f0f321b6`
- `state-legislative-roster-v1`: 6,086,540 bytes; SHA-256 `20f2fc7d5901491f8c14626bc98b4a7f3df31657b81c941f1b40dd64900a86e5`; package `dba67e3d22fd320ae22524b76e09821ca3556fa413051a46824dbeb8d6c1db7b`
- `state-legislative-general-results-v1`: 13,185,124 bytes; SHA-256 `a8b1e33193b7cd515759382c3665cb811f3c16699678caf2d04d96c59e0cde53`; package `7cd024f10bb8995ebda9f582b298ad8ac127c1c669b37aa5d0e8ae3b892cc8e1`
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,391,803 bytes; SHA-256 `dc6c24e4deeb91fdbe8f7d54d353edf4bd5079a6f196882adbea796c9cbf0b41`; package `d3a064f68555cb25e2976d3d1946aed8e92904f70dc4328755f9ea8eef06afbb`
- `seat-outcome-ledger-v1`: 10,429,341 bytes; SHA-256 `00c4c187cdd10c9893e37fef844492fb5902cc8e12897d5fe6dff6145c593455`; package `a523a2807d6decb57c642bdf2faf63edd89713abc4eb5adad0a613b3bbc34d29`

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,609 seats up in 2026 as of 2026-12-11: 1,679 without retained evidence, 178 lost a primary, 16 ran for another office, 335 lost the general, 3,594 won, 807 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-11 --skip-download
npm run rapid:publish -- --version v1.24 --date 2026-12-11
npm run data:verify
npm run test:fast
```
