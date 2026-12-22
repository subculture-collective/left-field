# Priority Index v1.29 — 2026-12-22

## Outcome

Automated release. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (roster snapshot 2026-12-22). House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48); this release retains `fec-candidate-summary-2026-20261222` but does not apply it to House or Senate cash. Fill in what changed and why before merging.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `house-district-presidential-2026-lines-v1`: 214,121 bytes; SHA-256 `7b7b6ea02caf6bd335e67fd41abbf798ef6d8ba055e61311d16d3becd5ace49b`; package `8e776347ec3f0c7194624979dc18f1c537f11b2838292b9b50b8b5cf29daa871` (unchanged)
- `senate-score-v01-projection-v1`: 208,949 bytes; SHA-256 `6f59b1aeaac1b56ea261201ad49bea6cd2260864b54f3804ee0a59b6a0436ae1`; package `c7a7dd8864bbb8848c767229f1ad7ef52c2a672a5f6cbcccf6cadf0971fbae49`
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `482ca3c05377aeb554d98e58263074bd3ad5a68e6f69184ffe3745a44b8c32fd`; package `e03edf07bf6e496000584300bbb3b4c710aced423cbc89f0a46dc504716577d9`
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `9202b899e0522c4ceb7f589eb0f14cb1f55f340c66321317f552407a21158b5d`; package `45fa37c34cb629a568d410b8dcac1b74d401ec2da1a1420a9e06aee4f6c62665`
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `f45125197c52846304df8c6406e15d9785b71f0bc575d000a40aaa5ee167053c`; package `9e409329cbfebb102380ea73d343d397e24dad95ce8db631fbb9bc657013889b`
- `state-legislative-roster-v1`: 6,099,168 bytes; SHA-256 `dff2fb5f8d0a41036a52e552b531aebbfb377183bf3265a7ba1bb6f3b792f81b`; package `6cc96da875fa623cb8df442544c7bb544dd058d8cb025b395ba437ccec32c2be`
- `state-legislative-general-results-v1`: 14,087,879 bytes; SHA-256 `21021506f4feedd11e3bb42741323ab9d66c863aeb6b7a8af50757127aede629`; package `886b5735611982716bdca55916782b08c73d7d5d771c8f3d213819413532dd5e` (unchanged)
- `state-primary-results-2026-v1`: 9,121,866 bytes; SHA-256 `64cd01124346580f854db525b1ffb10634a960a267ed991c18345f00a6a8eb6c`; package `990d169958366bd2d3d35272da6bc6b854495fb56a177880273f8c22d0f6ef65` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,391,455 bytes; SHA-256 `8a1b2b3b33b8a90ff7b247ce8c5eae200538caf6f965da3ba99181d3a556a598`; package `58de7407d671f2f03d38cc28ed80de0bcb1eaaf14b123f2daac8bde4236d61bb`
- `seat-outcome-ledger-v1`: 10,648,096 bytes; SHA-256 `7c7e87bb4054afcd075e2067c082bbac1904a5d9dcd96e7e9645b785b01305ec`; package `01b05163519dd8ada249736c34da70187179a8968da551843cee98acab73996d`

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,610 seats up in 2026 as of 2026-12-22: 761 without retained evidence, 182 lost a primary, 16 ran for another office, 473 lost the general, 4201 won, 974 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-22 --skip-download
npm run rapid:publish -- --version v1.29 --date 2026-12-22
npm run data:verify
npm run test:fast
```
