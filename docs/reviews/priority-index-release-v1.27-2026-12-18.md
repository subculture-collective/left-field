# Priority Index v1.27 — 2026-12-18

## Outcome

Adds the certified 2026 legislative returns of New York, Indiana, West Virginia and New Hampshire, so 45 of the 47 jurisdictions that elected legislators in 2026 are in. Ohio and Nevada are still missing. Only the four new states' legislative seats move; House, Senate, governor and other states' scores do not.

- **Results.** 808 more seats are settled. 775 of the 6,610 seats up in 2026 still have no retained result, down from 1,582. One seat joins the 2026 count: NH House Strafford 16, which had no retained contest before.
- **Cash.** House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48). This release retains `fec-candidate-summary-2026-20261211` but does not apply it to House or Senate cash.

## Sources added

| State | What | Contests |
|---|---|---|
| NY | Board of Elections results workbook, certified 2026-12-09 (`ny-2026-general-certified-results-workbook`), from the Internet Archive's December 11 capture | 150 Assembly, 63 Senate |
| IN | Election Division all-office results file (`in-2026-general-all-office-results-csv`), last changed December 11 | 100 House, 25 Senate |
| WV | Secretary of State Clarity summary (`wv-2026-general-clarity-summary-zip`), marked "Official Results" and updated December 14 | 100 House, 19 Senate |
| NH | 25 Secretary of State workbooks (`nh-2026-…-workbook`), one per county for the House and fifteen for the Senate, from Internet Archive captures of December 4 to 18 | 203 House (400 seats), 24 Senate |

- **New York.** The Board's election database still holds only the June primary, so the source is the certified workbook on `elections.ny.gov`, which lists votes by party line for each contest.
- **Indiana.** The file holds the count before the Senate 45 recount: Chris Garten (R) 21,817, Marshall (D) 21,526. The Recount Commission has since certified the recount; news reports put it at about 21,806 to 21,516, and Garten keeps the seat. The margin moves by about one vote, so the retained file stands.
- **West Virginia.** The 19 Senate contests include unexpired terms in Districts 3 and 17. No certification notice was found; the source's own "Official Results" label is the evidence that the count is final.
- **New Hampshire.** The workbooks carry the November recounts and one Ballot Law Commission decision (House Rockingham 14, decided by one vote). Where a contest was recounted, the last count is used.

## Score changes

4,619 of 7,336 legislative seats are scored, against 4,854 in v1.26. In the four states 313 seats rose, 53 fell, 57 joined the ranking and 292 left it.

- **Seats that left.** 283 wait as `roster_predates_contest` until Open States seats the winners: 120 holders lost the general, 11 had lost a primary, 123 seats were open, 25 cannot be settled (see Names) and 4 New Hampshire holders won in a different district. The other 9 are Republican-held seats whose 2026 ballot had no Democrat. 1,601 seats now wait for their roster, from 1,272.
- **Seats that joined.** 56 had no Democrat in their older race and did in 2026. The other is NH House Strafford 16.
- **Democratic-held seats.** 206 rose and 41 fell. 31 of the 41 had no Republican opponent in their older race and had one in 2026. NH House Rockingham 38 fell furthest, from 86 to 42.
- **Republican-held seats.** 107 rose and 12 fell. At 70 or more: 116, from 124. At 50 or more: 418, from 438. 77 of the four states' Republican seats left the 50-or-more group and 57 joined it. Of the 77, 60 holders lost the general and 11 open seats flipped.
- **New at 70 or more.** NH House Belknap 2 and 5, Carroll 3, Hillsborough 44, Merrimack 10 and 25, Rockingham 13 and 16 and Strafford 18; NH Senate 14; WV House 18, 31, 32, 52 and 55. The Republican holder of each won again in 2026.

| Republican seats | At 70+ in v1.26 | Now | At 50+ in v1.26 | Now |
|---|---|---|---|---|
| NY | 3 | 0 | 8 | 4 |
| IN | 0 | 0 | 3 | 11 |
| WV | 2 | 6 | 5 | 12 |
| NH | 19 | 10 | 64 | 33 |

**Names.** Six holders whose ballot name differs from their roster name are now matched to their 2026 contest: Terry Spilsbury (Walter), Misha Novakhov (Michael), and four whose first name is a common nickname or variant spelling. Three of the six won and are scored; three lost.

25 New Hampshire House seats have no settled outcome. In 22, the holder was not on the ballot in a multi-member district that elected both parties, so the returns do not say who took that seat. In three, the holder's name could not be matched to a candidate.

## States still to add

| State | Status | Next |
|---|---|---|
| OH | Certified December 4. The results file on `publicfiles.ohiosos.gov` returns 403 to this host by both routes; the Internet Archive's December 7 capture is also a 403, and two new capture requests failed (checked 2026-12-18). | When an archive copy exists |
| NV | No certified file found. Archived result pages up to December 13 read "Unofficial results", the canvass page covers only the June primary, and the results site shows this host only a bot filter (checked 2026-12-18). | When the Secretary of State posts one that can be read |

House, Senate and most governor seats settle when the rosters change in January.

## Results that may still move

- **IN Senate 45.** A suit, Hampton v. Clark County Election Board, has a status conference on January 15, 2027.
- **TX House 61.** A 7-vote Republican lead; no result of the hand recount was found on 2026-12-18.
- **TX House 93.** The Democrat who won was ruled ineligible; a special election fills the seat. Not rechecked.
- **AZ House and Senate 27.** A recount moved one or two votes; no winner changes. Not rechecked.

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
- `state-legislative-general-results-v1`: 14,087,879 bytes; SHA-256 `21021506f4feedd11e3bb42741323ab9d66c863aeb6b7a8af50757127aede629`; package `886b5735611982716bdca55916782b08c73d7d5d771c8f3d213819413532dd5e`
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,194,090 bytes; SHA-256 `3cb1ba6690a234bf93b2644389294ac8ae9bc8f385878dd7d9864570392f43d2`; package `3cc7943e5a99382c5088796595808f17acb5d483258d5c01b9036d1ae19cf248`
- `seat-outcome-ledger-v1`: 10,607,903 bytes; SHA-256 `b34c240145f09f5ca587980e02884790ca955d80cf24744c07f8c0cd1f575633`; package `165e9d18d7fc162d74e01e949450a404488ca845d8fbd55c49e0547306b6b3dc`

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,610 seats up in 2026 as of 2026-12-11: 775 without retained evidence, 178 lost a primary, 16 ran for another office, 471 lost the general, 4201 won, 969 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-11 --skip-download
npm run rapid:publish -- --version v1.27 --date 2026-12-18
npm run data:verify
npm run test:fast
```
