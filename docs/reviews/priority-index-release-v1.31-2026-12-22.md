# Priority Index v1.31 — 2026-12-22

## Outcome

Corrects one House seat. No other score changes.

| Seat | Holder | v1.30 | v1.31 |
|---|---|---|---|
| SC-07 | Russell Fry (R) | open seat, score 0.0, rank 4,618 | held seat, score 19.8, rank 3,928 |

- **What went wrong.** The House score called a seat open when the FEC file listed its member as a 2026 Senate candidate. Fry has such a filing, but South Carolina's nominee list has him as the Republican nominee for his own House seat. The outcome ledger already read it that way, so his brief said "open seat" and "primary won" at once.
- **The rule now.** A Senate filing opens a seat unless the member's own 2026 House primary nominated them for it. No retained primary nominated any of the other 15 members who filed for the Senate, so their seats stay open.
- **Ranks.** Fry now ties one other seat at rank 3,928. The 689 seats that score between 0 and 19.8, and the 803 that score 0, each move down one place.

Cash, rosters and the outcome ledger are the ones in the [v1.29](priority-index-release-v1.29-2026-12-22.md) and [v1.30](priority-index-release-v1.30-2026-12-22.md) notes.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `house-district-presidential-2026-lines-v1`: 214,121 bytes; SHA-256 `7b7b6ea02caf6bd335e67fd41abbf798ef6d8ba055e61311d16d3becd5ace49b`; package `8e776347ec3f0c7194624979dc18f1c537f11b2838292b9b50b8b5cf29daa871` (unchanged)
- `senate-score-v01-projection-v1`: 208,949 bytes; SHA-256 `6f59b1aeaac1b56ea261201ad49bea6cd2260864b54f3804ee0a59b6a0436ae1`; package `c7a7dd8864bbb8848c767229f1ad7ef52c2a672a5f6cbcccf6cadf0971fbae49` (unchanged)
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,449 bytes; SHA-256 `6926f68f235f5c3f2063cc61332b8e119fbdafd14120a27e4c3572f784f650c2`; package `be273c338261cdf8ca6dd37ff80a2f4cb77c2059487d2d0a36d176b7833a06a1` (unchanged)
- `state-primary-results-2026-v1`: 9,123,068 bytes; SHA-256 `1dfbc979726c499c9955c9954fe4ee7751f8806a739057f86c78876b36b061e9`; package `ed2d9aa3442b70a320e7d5b2502882c627d8d8529928cf49d9033c22b0dd4633` (unchanged)
- `house-score-v11-active-projection-v1`: 260,412 bytes; SHA-256 `f36f7f905c005314dcdba21a3ddcf977e8a099ebc83992154642760b102a6252`; package `377bdf4ea471a40d4bc581a0e6a868bd757f2aed24f11d5dd5c5f2498bfe9b25`
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `f45125197c52846304df8c6406e15d9785b71f0bc575d000a40aaa5ee167053c`; package `9e409329cbfebb102380ea73d343d397e24dad95ce8db631fbb9bc657013889b` (unchanged)
- `state-legislative-roster-v1`: 6,099,168 bytes; SHA-256 `dff2fb5f8d0a41036a52e552b531aebbfb377183bf3265a7ba1bb6f3b792f81b`; package `6cc96da875fa623cb8df442544c7bb544dd058d8cb025b395ba437ccec32c2be` (unchanged)
- `state-legislative-general-results-v1`: 14,088,989 bytes; SHA-256 `f71f80bf943adfd348e260d80390bd0106999dac913f93ac4ba059e4a6ac1dce`; package `9d900fe7ee3cc04cdb2e52dc03176cd6b8160ed739ffb767255410b32dd3d252` (unchanged)
- `state-primary-results-2023-2025-v1`: 283,309 bytes; SHA-256 `309dcd5c30f0dd7b3d6f5b29052170835e84e46670a7b347ef59d9eaff900bdd`; package `d1300dff8b19ac5457c5dc9e66ab9b987e738a0003b6cf7cc02aabf7db85b59b` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,495,773 bytes; SHA-256 `7883be8044b18c894ce349e748679ce9b733adcbe5a45be063d6275f02390c2a`; package `1eda7929448f7821f2b6790b71ff7f01706ec1cc466346e187357368886b717e` (unchanged)
- `seat-outcome-ledger-v1`: 10,648,568 bytes; SHA-256 `a9dd5cf95a29b82c3c74b35d11d52e8b0f0013eb35dc5ab2e58fa22c5537fb5f`; package `3f8c0dbfd4d537b988b9389195d5d12f5cd13e7c1b14fa8d81b4ece8cce4dd24` (unchanged)

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,610 seats up in 2026 as of 2026-12-22: 761 without retained evidence, 182 lost a primary, 15 ran for another office, 473 lost the general, 4204 won, 970 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-22 --skip-download
npm run rapid:publish -- --version v1.31 --date 2026-12-22
npm run data:verify
npm run test:fast
```
