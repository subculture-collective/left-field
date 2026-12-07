# Priority Index v1.24 — 2026-12-07

## Outcome

Automated release. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (roster snapshot 2026-12-07). House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48); this release retains `fec-candidate-summary-2026-20261207` but does not apply it to House or Senate cash. Fill in what changed and why before merging.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `senate-score-v01-projection-v1`: 209,011 bytes; SHA-256 `44de928c25789e6d24f129e727496504863e80c18a6e19b6ded1c19d82c37102`; package `c12be3291f0964ec010fa8e9fd4557a87f1505588aa8a2100733839094783829`
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `0da81885748477fab8aa9a26f21791a1e03028d991fe1c9ddff3ca006c08ca5e`; package `2728b24667ca8f8add1ad11296e6916191d7b8efb39a41c10fc4e9fdc295bed9`
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `3b94f3168798f72c0c811f94014bffb7f3cdbfe45cfd0c02c32fdad9f5a50e9e`; package `b7b15aea9c7bb3d168b73ea1b9ec0e893818446c972ec319e7295b659f364b6b`
- `governor-score-v01-projection-v1`: 100,766 bytes; SHA-256 `2ccd6ff2bfa7d127716049fdc025b42db84618a520bb53d2873c0c983c52faa0`; package `1a5113d1f029ffdbd602c33e66cfbc4a56c08597561555b66d72378a0a3b2aa5`
- `state-legislative-roster-v1`: 6,086,492 bytes; SHA-256 `0dc383de26702d817c2c98639944159d47c33ea796a445e3b0473fdbd931aee1`; package `1ecb8a7f170f21edc42562d8655ac8d4bbdebae87b827ba7c17e28e21dc15791`
- `state-legislative-general-results-v1`: 12,431,701 bytes; SHA-256 `69e5d33f1eb908df8c897b4e7b800d0e49894cb780c1386dc79fbac29f3ba199`; package `d6078e530846fda21513916252b8be615d886ec463188691fce2158f4a3588fb` (unchanged)
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,412,242 bytes; SHA-256 `d42fe711f86ccb77e29ebec88ab1a9eaaed646cddf59e99016f70eb3ce7a87d9`; package `54dbd19a2d7ee5de0d7cc7fbf93c8fd669cfb445dd4b2fdd5dd8f5bd1ccc6017`
- `seat-outcome-ledger-v1`: 10,288,044 bytes; SHA-256 `02058f0c0026a8ebe60fad119f10be7064f31bb105f3f9a26c15f6fb0978521c`; package `eedae74b57a57d3945c0f0399ca8724760fd96b50a1ef2562c6bc46a44d5a9ad`

## Result status

Every retained general-election source is a certified canvass; no source was replaced in this release.

## 2026 outcomes

6,609 seats up in 2026 as of 2026-12-07: 2,449 without retained evidence, 178 lost a primary, 16 ran for another office, 278 lost the general, 2996 won, 692 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-07 --skip-download
npm run rapid:publish -- --version v1.24 --date 2026-12-07
npm run data:verify
npm run test:fast
```
