# Priority Index v1.27 — 2026-12-15

## Outcome

Automated release. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (roster snapshot 2026-12-15). House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48); this release retains `fec-candidate-summary-2026-20261215` but does not apply it to House or Senate cash. Fill in what changed and why before merging.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `senate-score-v01-projection-v1`: 209,011 bytes; SHA-256 `06aca88307b784710cc8b2c41d43c1cc114c85cbcb7184cb4de2657b48062950`; package `f215a4b0239741c7c1bf3d7b3bd078a3bd418ec81c869e4c67b11b39067b869c`
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `d7e784e88150cc657b7a2e5a97f203fd45262818677615501e56d6acb5178ae2`; package `6dcdae1db5213820e3fa5b66c47c1e1f3de5d899bd1847e358938bd72c406dd9`
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `f80acc8b4e0905876de73bc7c8fe1ab1663ca4f3893d72185ec59115260fcde0`; package `b7f3ca75c9bb3fcc0a738dc2cc31c0a0f663faa1d24e2bc71f69411305d0eacc`
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `8f3db385334b19eea209ed10975f6b1e99bdf0003f25f313d16d3f385e359a14`; package `b82c3e054479d705b402b93b7186ee5b4cdd086d2a588a4f5cd594d89a0bdfd9`
- `state-legislative-roster-v1`: 6,086,540 bytes; SHA-256 `998e8f9d9d848a93d9d46626f189a46ce69b202185a3dcda56762df4346efbe6`; package `79ad8ab60ee7f6a4a6b2d690febcf97f8ff8328a3f26e5948881e5a999c516ac`
- `state-legislative-general-results-v1`: 13,285,824 bytes; SHA-256 `69edaf029ef68b5d8246646febe4ef39135d4ae5c03f609d2423e44641735166`; package `d59e1fb6ec395578471c20d0222eb6168d1ddadda8216d4729ad5ed68f1d55ac` (unchanged)
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,376,859 bytes; SHA-256 `4cf06240550a2a6eaeb328988224410c9129ca75fbd1834bafccd47bb5ccfba8`; package `8ca8ae5e6b3e3291ce84872ec460f3f9d16b49f85f2d38128ef730c447a6ff74`
- `seat-outcome-ledger-v1`: 10,447,575 bytes; SHA-256 `0962c45f0d2a81ba8641d0649cc79f848624a8147373c402e89194dc104299d0`; package `0bef7419743988fd10dc8797fe5cf616c43da3972fced156f118b51e89de2264`

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,609 seats up in 2026 as of 2026-12-15: 1,582 without retained evidence, 178 lost a primary, 16 ran for another office, 343 lost the general, 3664 won, 826 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-15 --skip-download
npm run rapid:publish -- --version v1.27 --date 2026-12-15
npm run data:verify
npm run test:fast
```
