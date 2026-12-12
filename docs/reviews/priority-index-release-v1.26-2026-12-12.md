# Priority Index v1.26 — 2026-12-12

## Outcome

Adds California's certified 2026 legislative returns, so 41 of the 47 jurisdictions that elected legislators in 2026 are in. Only California's state-legislative seats move; House, Senate, governor and other states' scores do not.

- **Results.** 97 more seats are settled. 1,582 of the 6,609 seats up in 2026 still have no retained result, down from 1,679.
- **Cash.** House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48). This release retains `fec-candidate-summary-2026-20261211` but does not apply it to House or Senate cash.

## Sources added

| State | What | Contests |
|---|---|---|
| CA | Statement of Vote candidate workbook, certified 2026-12-11 (`ca-2026-general-sov-candidates-workbook`) | 80 Assembly, 20 Senate |

The workbook moved to a new folder, `statewide-elections/2026-general/sov/csv-voter-nominated.xlsx`, which is why the check on December 11 found nothing at the old path; the file was posted at 18:55 UTC that day. Every contest's totals match the Secretary of State's Senate and Assembly tables (`55-state-senator.pdf`, `60-state-assembly.pdf`). 2026 supersedes 2024's Assembly contests and 2022's even-numbered Senate contests; 2024 still supplies the odd-numbered Senate seats.

## Score changes

95 California seats moved. 4,854 of 7,336 legislative seats are scored, against 4,880 in v1.25.

- 50 seats rose and 13 fell, 3 joined the ranking and 29 left it. 26 of those that left are holders who did not win in November, who wait as `roster_predates_contest` until Open States seats the winners. Three Republican seats (House 22, 59 and 63) left because their 2026 top-two general had no Democrat; three others (House 1, 9 and 75) joined because it had one and their 2024 race did not.
- **Democratic-held seats** mostly rose, because 2026 margins replace closer 2024 ones: 46 rose and 13 fell. Senate 16 rose from 0 to 70.5 and House 60 from 19.6 to 78.8. The 13 that fell were at 86 on a 2022 or 2024 race with no Republican on the ballot; in 2026 a Republican ran.
- **Republican-held seats.** At 70 or more: 124, from 127. At 50 or more: 438, from 441. Seven Republican seats at 50 or more leave the ranking: six flipped, and in Senate 4 another Republican won. Senate 6 (74.6, held by 1.1 points), Senate 32 (67.4), House 71 (57.1) and House 75 (50.5) rise past 50.

## States still to add

| State | Status | Next |
|---|---|---|
| NY | Checked 2026-12-12: the Board's election database still holds only the June primary (election id 164). | December 18 |
| OH | `publicfiles.ohiosos.gov` returns 403 to this host (checked 2026-12-11). | When an archive copy exists |
| NV | No certified file found (checked 2026-12-11). | When the Secretary of State posts one |
| NH | Certified. The official host refuses this network; the Internet Archive was rate-limiting it (checked 2026-12-11). | Retry the archive |
| IN | Senate 45 is under recount; hearing December 16. | December 17 and 22 |
| WV | The results page still read "Unofficial" (checked 2026-12-11). | December 18 and 21 |

House, Senate and most governor seats settle when the rosters change in January.

## Results that may still move

Listed in v1.24 and not rechecked here: TX House 61 (a 7-vote Republican lead; a hand recount may finish between December 15 and 18), TX House 93 (the Democrat who won was ruled ineligible; a special election fills the seat) and AZ House and Senate 27 (a recount moved one or two votes; no winner changes).

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `senate-score-v01-projection-v1`: 209,011 bytes; SHA-256 `6b6278b8336e27fb2429c33a04e94d744dadabb03245a46d2f5b4b2fcf27f7ca`; package `a57884bdd1ac798684ddf9ce288ee463398051601f6afdf44ea3eab24ea079fb` (unchanged)
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `f7ee3ccef4f26171fda63e15d569747f8b25be58d46f35c8746c2bfe405abc53`; package `52d55d0e3ff07566984ad24bd34ac4b2165e085ad1200f7e2b593de9e551d991` (unchanged)
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `2981cda79e3ed8b026caf942ae5275e4fe77c8f9748562f856fe92e0e1e8136d`; package `d4c2fdaa264b5a79d4bfc60c4d54cfa823a0c6a2683fc52a2e4f3fc59dc42884` (unchanged)
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `b9d52c119f61286c3e0dcec0716f9dc688276f1af53f64b7211d3b378d91f800`; package `ed7eb64358bec3aa28a1cd3bac3eee53fed64d989870a8d59edde7e9f0f321b6` (unchanged)
- `state-legislative-roster-v1`: 6,086,540 bytes; SHA-256 `20f2fc7d5901491f8c14626bc98b4a7f3df31657b81c941f1b40dd64900a86e5`; package `dba67e3d22fd320ae22524b76e09821ca3556fa413051a46824dbeb8d6c1db7b` (unchanged)
- `state-legislative-general-results-v1`: 13,285,824 bytes; SHA-256 `69edaf029ef68b5d8246646febe4ef39135d4ae5c03f609d2423e44641735166`; package `d59e1fb6ec395578471c20d0222eb6168d1ddadda8216d4729ad5ed68f1d55ac`
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,376,859 bytes; SHA-256 `058f2ae9cf95c60ca8a36e2aed67c9250002ece704bed065bb67fe6c5903f45f`; package `0562119e313c4986f263cbc5fddc8516ee3fc470563a7f6a5d321b69c4c99766`
- `seat-outcome-ledger-v1`: 10,447,575 bytes; SHA-256 `8353241dd238c5f7f3054966faa1219be60a4700659c903beaaea40682a6dadc`; package `06f89d60976cd64ed986cded1d74901555165f83518810c1871c5f87b958575a`

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,609 seats up in 2026 as of 2026-12-11: 1,582 without retained evidence, 178 lost a primary, 16 ran for another office, 343 lost the general, 3664 won, 826 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-11 --skip-download
npm run rapid:publish -- --version v1.26 --date 2026-12-12
npm run data:verify
npm run test:fast
```
