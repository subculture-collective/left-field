# Priority Index v1.35 — 2026-12-24

## Outcome

Automated release. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (roster snapshot 2026-12-22). House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48); this release retains `fec-candidate-summary-2026-20261222` but does not apply it to House or Senate cash. The scoring rules did not change; the 2024 presidential vote by legislative district did.

The score of a legislative seat uses that vote where one of the two parties had no candidate in the last general election. Figures published on December 23, 2026 (#151) were wrong in some districts and were still marked `measured`. MIT's 2024 precinct files, which they are added up from, leave out some legislative races and print others under the wrong district. The generator dropped every precinct without a race and did not check what was left.

Examples: New York's file has no Assembly race for Suffolk, Broome, Rensselaer, Oswego and Sullivan counties, and prints Monroe County's Senate races under the wrong districts. Oregon's leaves out most of Senate 8. Indiana's cuts district numbers short.

The figures are now made this way:

- A district's votes are checked against what its counties cast and how many adult citizens live there. A figure that falls well short, or reaches counties the district does not touch, is withheld.
- A precinct without a race takes its district from the state's own results or another OpenElections file (Alabama, Indiana, Michigan, Mississippi, New Mexico, New York, North Carolina, Oklahoma), or from another election in which the same precinct had one.
- Where a district's lines moved between two elections is measured by people, from Census blocks (`src/rapid-acquisition/district-line-changes.json`), not by name.
- D.C.'s eight wards come from its Board of Elections.

| | v1.34 | v1.35 |
|---|---:|---:|
| Districts with a presidential figure | 5,808 | 6,426 |
| of those official / measured / estimated | 707 / 4,713 / 388 | 717 / 5,019 / 690 |
| Districts without one | 1,014 | 396 |
| Legislative seats with a score | 5,411 | 5,689 |

Of the districts with a figure in both, 136 moved by a point or more, 93 by two or more, and 7 changed winner. The largest corrections are Oregon Senate 8 (Trump by 4.9 to Harris by 23.2), Indiana House 2 (Harris by 30.1 to 57.8) and New York Assembly 107 (Harris by 24.7 to 3.6). 629 districts gained a figure and 11 lost one. `/corrections` lists the 93.

281 seats are newly scored, 124 held by Democrats and 157 by Republicans, most of them in Mississippi (126), Alabama (45), North Carolina (17), Vermont (15) and Tennessee (14). 41 seats have a new score, 12 of them by five points or more: Indiana House 3 went from 0 to 40.9 and New York Assembly 100 from 34.9 to 0. Three seats lost theirs because too few votes could be found: Kentucky Senate 16 and 32 and Rhode Island House 1.

Checks on the new figures: added up by U.S. House district they are 0.08 points from the published results on average, and in the 438 legislative districts whose state publishes its own count they are 0.09 points off.

`state-district-presidential-2024-v1` is not in the list below because it feeds the score and is not part of the release: SHA-256 `3aa273e0bb7fa68a0768df991a21043f3eb3e67660a1da37750ae4a2255aa5ca` (v1.34: `b0967ac85c03009f01820a1676d053be5a0e4fffe364cc3db4a7229c568ff377`).

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `house-district-presidential-2026-lines-v1`: 214,121 bytes; SHA-256 `7b7b6ea02caf6bd335e67fd41abbf798ef6d8ba055e61311d16d3becd5ace49b`; package `8e776347ec3f0c7194624979dc18f1c537f11b2838292b9b50b8b5cf29daa871` (unchanged)
- `senate-score-v01-projection-v1`: 208,949 bytes; SHA-256 `6f59b1aeaac1b56ea261201ad49bea6cd2260864b54f3804ee0a59b6a0436ae1`; package `c7a7dd8864bbb8848c767229f1ad7ef52c2a672a5f6cbcccf6cadf0971fbae49` (unchanged)
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,449 bytes; SHA-256 `6926f68f235f5c3f2063cc61332b8e119fbdafd14120a27e4c3572f784f650c2`; package `be273c338261cdf8ca6dd37ff80a2f4cb77c2059487d2d0a36d176b7833a06a1` (unchanged)
- `state-primary-results-2026-v1`: 9,162,531 bytes; SHA-256 `bc9fdc876e358137690763c139ec6bf5733d32329c330f1c2084b68cb1874052`; package `00369861b67ecfc72243b300683dc930771aa26a5e908b950f237c6209eab23b` (unchanged)
- `house-score-v11-active-projection-v1`: 260,412 bytes; SHA-256 `e936e766fd0065727653823855e594e251664c1f765d06d75c1db57c111b5f23`; package `62a64c89a18e9abc48caf5658f9129ad65231e54e83dadc60d5a8f9c982b5573` (unchanged)
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `f45125197c52846304df8c6406e15d9785b71f0bc575d000a40aaa5ee167053c`; package `9e409329cbfebb102380ea73d343d397e24dad95ce8db631fbb9bc657013889b` (unchanged)
- `state-legislative-roster-v1`: 6,099,168 bytes; SHA-256 `dff2fb5f8d0a41036a52e552b531aebbfb377183bf3265a7ba1bb6f3b792f81b`; package `6cc96da875fa623cb8df442544c7bb544dd058d8cb025b395ba437ccec32c2be` (unchanged)
- `state-legislative-general-results-v1`: 14,332,430 bytes; SHA-256 `54a378c6553a0f2142b2d366806c0924f4dc2cee2fe407bd211954713fbc3b28`; package `11613a76d32d1122afe57920347308f0bd4af5f025a34699575a4ca75afbda65` (unchanged)
- `state-primary-results-2023-2025-v1`: 1,383,587 bytes; SHA-256 `290907a01d91863ea6dcd0c61a5165695ef348a6293b5560b0c9b63f26ac5c59`; package `3f35596d4f34f213cb7565aec57d6334a5cd8f6f88f7b3260746534a37177e10` (unchanged)
- `state-legislative-score-v01-projection-v1`: 14,822,289 bytes; SHA-256 `903dc06486b020d9c2153396f92ebeb9280c06012cb7b77a1cc6755bff8dd5e0`; package `cef2b39e11b374a372b10177040df1741094ae40a01f3b5d478dd4e0d5805885` (v1.34: SHA-256 `f8c8bd377484e862d938478ee5b981646721b782d371459ff52d23f58ff826e9`)
- `seat-outcome-ledger-v1`: 10,664,776 bytes; SHA-256 `19db6b4d8445ffd95613271add0c2093e7786832f6b859224042f8d66254f369`; package `3308d169be30d0209ab503bad104b6765af76069ebb5ccba3044557ec2123185` (unchanged)

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,610 seats up in 2026 as of 2026-12-22: 652 without retained evidence, 182 lost a primary, 15 ran for another office, 473 lost the general, 4304 won, 981 open seats settled.

## Holders on no ballot

2,315 times a ballot does not name the seat's holder once, listed in `docs/reviews/holders-on-no-ballot-v1.json`. None is close enough to another name to look up.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-22 --skip-download
npm run rapid:publish -- --version v1.35 --date 2026-12-24
npm run data:verify
npm run test:fast
```
