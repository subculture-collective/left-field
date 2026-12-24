# Priority Index v1.36 — 2026-12-24

## Outcome

Automated release. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (roster snapshot 2026-12-22). House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48); this release retains `fec-candidate-summary-2026-20261222` but does not apply it to House or Senate cash. The scoring rules did not change. Louisiana's legislative districts now have a 2024 presidential vote.

Louisiana elects its legislature on October 9, 2027. It counts early votes, 48% of all in 2024, by parish and not by precinct, so none of its districts had a presidential figure, and 120 of its seats had no score because only one party ran for them in 2023.

The Secretary of State also publishes how many people of each precinct voted. A precinct's voters less its election-day votes are its early votes, and the parish's count says how many went to each candidate. The early votes of a parish are divided so that both come out right, and otherwise as each precinct voted on election day. A precinct shared by two districts is divided by registered voters. `src/rapid-acquisition/louisiana-early-votes.ts` does this from `la-2024-general-precinct-votes-and-turnout`, which `scripts/build-louisiana-precinct-votes.py` makes from five official files.

Every figure is marked an estimate. How good they are:

- In South Carolina, where 62% voted early and the state reports those votes by precinct, the same steps miss a House district by 1.6 points on average (4.1 at the 95th percentile, 6.9 at most) and a Senate district by 0.8 (2.2 and 3.5).
- Added up by Louisiana's 2024 U.S. House districts, they are 0.4 points from The Downballot's figures on average and 1.05 at most.
- In the 16 parishes that U.S. House districts divide, each district's share of the early votes is within 1.3 points of the count in the House race.

| | v1.35 | v1.36 |
|---|---:|---:|
| Districts with a presidential figure | 6,426 | 6,567 |
| Legislative seats with a score | 5,689 | 5,809 |

120 Louisiana seats are newly scored, 39 held by Democrats and 81 by Republicans. No other seat's score changed. LA House 92 is the one Democratic seat there without a score: a Republican won it in 2023.

The state's legislative districts are the ones drawn in 2022. A court found in 2024 that they violate the Voting Rights Act; the appeals court set that ruling aside in May 2026. New maps would make these figures wrong.

`state-district-presidential-2024-v1` is not in the list below because it feeds the score and is not part of the release: SHA-256 `ab9b35b57c4569c9ce82633162c8a06ca33a570e2c2a6cd990397930a1250c14` (v1.35: `3aa273e0bb7fa68a0768df991a21043f3eb3e67660a1da37750ae4a2255aa5ca`).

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
- `state-legislative-score-v01-projection-v1`: 14,922,862 bytes; SHA-256 `01ee59fdcef94b7199ffe846bfc13a8288de527167f10076b00f50ac96b51c4c`; package `8edb34edd57264d91aa1e48eafcace5434f5c4346f308b255a94413aa7191b97` (v1.35: SHA-256 `903dc06486b020d9c2153396f92ebeb9280c06012cb7b77a1cc6755bff8dd5e0`)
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
npm run rapid:publish -- --version v1.36 --date 2026-12-24
npm run data:verify
npm run test:fast
```
