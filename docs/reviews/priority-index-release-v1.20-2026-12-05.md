# Priority Index v1.20 — 2026-12-05

## Outcome

Third release after the November 3, 2026 general election. It adds no returns; it acts on the recommendations of `pre-election-index-general-assessment-2026-12-04.md`. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (FEC and roster snapshot 2026-12-02, `fec-candidate-summary-2026-20261202`).

What changed in the state-legislative score:

- **No Democrat on the baseline ballot.** A Republican-held seat whose baseline race had no Democratic candidate (write-ins aside) is no longer ranked near 0. It gets the status `no_democrat_in_baseline` (966 seats). Its R+100-like margin says nothing about how the district leans, and in the 2026 generals 25 of 691 such seats flipped, more often than seats ranked on R+25 to R+50 margins. An older contest for the same district does not replace the baseline: only 40 of those 691 seats had one with a Democrat, and only 1 of the 25 flips did.
- **No older race stands in for a newer one.** A contest from cycle Y is skipped when the state's newest retained general for that chamber is a later cycle C and Y plus the chamber's term is C or less: the seat was on cycle C's ballot, and a district missing from that file was uncontested and left off the ballot, as Florida does, or left out on purpose. A special general counts as filling a term that ends two years after it, since every retained special is a November race for a four-year Senate seat; that also moves the next-election year of the 2026 specials from 2030 to 2028, and OH Senate 33's to 2026. This settles v1.19's Florida item without changing any pinned contest count. 52 seats lost a stand-in: FL 20, OK 19 (among them Senate 46, whose 2024 special had stood in), HI 11, NC 1 and TN 1 now read `no_contest_for_district`. On the DC Council, Anita Bonds' 2022 race no longer stands in for her seat, which was on the 2026 ballot, and Elissa Silverman now matches the 2026 at-large contest; she is an independent, so she is not scored either.
- **No Democrat filed.** A ranked Republican-held seat up in 2026 with no Democratic filer in the retained 2026 primaries carries `noDemocratFiled`; its brief and the Priority Index say so (35 seats: KY 13, PA 8, IN 4, MO 2, NY 2, OR 2, WV 2, NV 1, OH 1). One scores 50 or more: KY House 88 (76.4). `democratic-filing.ts` reads only partisan primaries. It drops a Democratic line only when the same person drew more votes on the Republican ballot (a Vermont-style cross-party write-in; a tie, such as a fusion nominee unopposed on both ballots, keeps it), and it answers unknown for New Hampshire's partial file, all-party ballots, offices without retained Democratic primaries, and districts missing from a state that retains both parties. The flag applies to seats whose 2026 general is not retained yet; the others carry the 2026 race as their baseline. A Democrat could still have reached the general ballot by winning the primary as a write-in or through a later nomination, and the brief says so.
- **Wave-adjusted view.** The summary gives the number of ranked Republican-held seats at 50 and 70 when every baseline margin moves by 4, 8 or 12.8 points either way, and the Method page shows it as a table. With no swing, 416 seats score 50 or more; with 12.8 points toward Democrats (the 2026 median), 991 do. 1,028 of the 2,139 baselines are 2026 races, which already carry that swing, so the summary also counts baselines by cycle.
- Counts: 4,919 seats scored (5,938 in v1.19), 2,139 of them Republican-held (3,130) and 2,780 Democratic-held (2,808). 1,016 ranked seats have an uncontested baseline (1,863); 288 read `no_contest_for_district` (236); 11 are `holder_party_not_scored` (10).

Elsewhere:

- **Method page**: it now says the Republican state-legislative score is in effect a margin ranking until state finance or alignment evidence is retained, and that the House cash term has not yet shown it adds information (the 2024 presidential margin ordered the House flips slightly better than the score: AUC 0.920 against 0.903).
- **Outcome ledger**: the v1.17 snapshot's next-election year is missing, past or later than 2026 for some state seats that were on the 2026 ballot. Retained 2026 evidence now puts a state seat on the ballot when a 2026 contest in its district names the holder, or when the district's 2026 contests cover every frozen seat in it, so a district that elects one member at a time is never read as fully up. 338 seats are recovered:
  - 207 with a missing or past year and a November 2026 general (MI House 110, OK 38, AR Senate 17, UT Senate 14, FL 11, HI 10, MT Senate 7);
  - 98 with a missing or past year and a regular 2026 primary but no retained general, because the state leaves unopposed seats off the November ballot or has not certified (OK 44, KY Senate 19, HI 19, FL House 11, TX Senate 5);
  - 13 filled by November 3 specials, which the general evidence now includes (CO 4, HI 2, KS 2, FL, NM, OK, SC and WY 1 each);
  - 14 with a later year whose district's 2026 general elected every seat (ND 7, IL Senate 4, MN, UT and NE 1 each);
  - 2 with a later year and a regular 2026 primary for the whole district (OH Senate 33, OK Senate 46);
  - 4 named by a 2026 contest that fills one seat of a two-member district (ND House 20 and 42, WV Senate 3 and 17). The district's other member stays not up.

  6,609 seats are now up (6,271 in v1.19). 2,996 holders won (2,838), 278 lost the general (263), 179 lost a primary (169), among them HI Senate 10's Les Ihara on a certified count and ND House 42's Dustin McNally, and 691 open seats were settled (638): 609 held and 82 flipped. Nebraska's general file labels its nonpartisan candidates Independent while the roster labels its nonpartisan holders Other, so all 13 settled open Nebraska seats had read as flipped; the general evidence now uses the roster's label for a nonpartisan line, and they read as held. The ledger reads the frozen snapshot unchanged.
- **Outcomes page**: a seat links to its brief only when the current release has one; rows for unscored seats used to link to a missing page. The section heading says so.
- **National map**: an unscored district's text now names the reasons (vacant, winner not on the roster yet, no usable baseline) instead of implying only one.
- **Assessment**: the House formula in `pre-election-index-general-assessment-2026-12-04.md` is corrected, and Missouri, which also redrew for 2026, is moved out of the unchanged-lines House figures (AUC 0.963 for the score and 0.974 for the presidential margin on 119 seats, from 0.966 and 0.976 on 125). Recommendation 5, scoring the 120th Congress on the 2026 lines, waits for January 3, 2027 and is tracked in issue #48 and the post-election runbook.

Known oddities:

- On the DC Council, Anita Bonds' seat reads `no_contest_for_district`, because the seat matcher assigns the two-seat 2026 at-large contest to one roster seat only. Her seat is unscored either way.
- In ND House 26, a one-seat 2026 race (Brent Schwan, unopposed) fills one of the district's two seats, but neither holder ran in it, so the ledger cannot tell which seat it fills and reads both as not up.

The returns, recounts, contests left out and states still to add are as in v1.19; they were not re-checked for this release.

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
- `state-legislative-general-results-v1`: 12,431,701 bytes; SHA-256 `69e5d33f1eb908df8c897b4e7b800d0e49894cb780c1386dc79fbac29f3ba199`; package `d6078e530846fda21513916252b8be615d886ec463188691fce2158f4a3588fb` (unchanged)
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 12,743,734 bytes; SHA-256 `eb3ceb253bc961959eef24eb263f992b6de317b596107bccd676915802926c68`; package `cc4662d3777c2aeacfb67da921c77d0b71808a91efbeddd0d082369c21140dae`
- `seat-outcome-ledger-v1`: 10,287,914 bytes; SHA-256 `54db367d0b3ac6af364e5563f63270523722341fdf63a0caa690e8998907b401`; package `1b8c90baed5e3cc75ce87470c155369da128c27279f2fa1e2f734a16d6e93ca2`

## Result status

Every retained general-election source is a certified canvass; no source was replaced in this release.

## 2026 outcomes

6,609 seats up in 2026 as of 2026-12-02: 2,449 without retained evidence, 179 lost a primary, 16 ran for another office, 278 lost the general, 2996 won, 691 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-02 --skip-download
npm run rapid:publish -- --version v1.20 --date 2026-12-05
npm run data:verify
npm run test:fast
```
