# Priority Index v1.22 — 2026-12-07

## Outcome

House and Senate cash are held at the last FEC snapshot before the 2026 general. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (roster snapshot 2026-12-06). Both now read cash from `fec-candidate-summary-2026-20261103` instead of the newest snapshot, and the release descriptor's `financeAsOf` for both reads 2026-11-03. The hold ends when the House model scores the 120th Congress (#48). The weekly refresh still retains each new FEC snapshot (here `fec-candidate-summary-2026-20261206`), and the national map's candidate list still reads the newest one.

Why: v1.21 read the post-general reports (coverage through 2026-11-23). Holders who spent heavily in the general then read as short of cash and rose, so 6 of the 8 largest House increases were seats that flipped to Democrats on November 3, whose holders leave on January 3, 2027. See `priority-index-release-v1.21-2026-12-06.md` and recommendation 4 of `pre-election-index-2026-results-update-2026-12-06.md`.

What moved against v1.21:

- **House**: 320 scores moved (249 down, 71 up). Every House score now equals v1.17, the release frozen on election day. The largest drops are the seats v1.21 had raised: IA-02 58.9 to 40.5, NJ-07 81.4 to 64.2, VA-02 83.6 to 66.7, NE-01 55.0 to 38.5, MI-07 81.6 to 65.5, IA-03 75.5 to 61.1 and PA-01 83.6 to 70.8. The largest rise is MA-07, 68.1 to 71.5.
- **Senate**: 21 scores moved, all down. The largest are NE-S2 31.9 to 18.9, AK-S2 42.8 to 31.5 and ME-S2 69.0 to 63.1. The highest Republican Senate score is 66.4 again. Every Senate score equals v1.17 except OK-S2, where Kevin Hern, appointed on 2026-11-30, replaced Alan Armstrong; he reads 3.3.
- **Against v1.20**: 13 House scores and one Senate score (OH-S3) differ from v1.20, which read the 2026-12-02 snapshot. That snapshot was mostly pre-general, but for 11 of those House seats it already held post-general reports (coverage through 2026-11-23), and for CO-03 and GA-10 it held revised pre-general figures. v1.22 gives all of them their v1.17 values.
- **State legislatures, governors and the outcome ledger**: unchanged.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `senate-score-v01-projection-v1`: 209,011 bytes; SHA-256 `225f41f894e6e2a649b81af6fbaf1de3f766cd01cd5c088d507b4579fc663010`; package `220eaa2e1eaf7aaa007452ac749cc0a807a83bd2aaaf3552465fbfcaaf9e9503`
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e`
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `b82080522f1e5d4566a5283a74054f9ed5a62b81279a83f2cd6f72bb3ae2e1ed`; package `a75e514827711901958dd19b89e06baeb08d1bd8f54b4fb61986b97085b5a500` (unchanged)
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `47ab906303d24a029970858ba54a9fde856dd298cbc57099344dcb628e8bbd3d`; package `20b53d5bc0d15f595f0440e123f72bfe5865c35ef8727a03df5996e74eb6a5bc`
- `governor-score-v01-projection-v1`: 100,766 bytes; SHA-256 `c07ac28dbf10c2caabca82a7a1d87ebefb0f31468751f891a9dad5af7b4f1e0f`; package `f5232a93b8ee82401f3246d680566ff1b6db43b9347fe2c7ec8dfefde48e87ae` (unchanged)
- `state-legislative-roster-v1`: 6,086,492 bytes; SHA-256 `5a5dd47f8a4b75a6c5f7930c286a6939381135ef7dbafadba4d7cc56d620f8c2`; package `b946cb5a7ba27ec5d63274fb5625e1c215c7460975e4186f81ddba559eb9372e` (unchanged)
- `state-legislative-general-results-v1`: 12,431,701 bytes; SHA-256 `69e5d33f1eb908df8c897b4e7b800d0e49894cb780c1386dc79fbac29f3ba199`; package `d6078e530846fda21513916252b8be615d886ec463188691fce2158f4a3588fb` (unchanged)
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 12,743,730 bytes; SHA-256 `7add3e44de3f23da33d3ecee241058550990b9369de2b5e93fdae46dd23bb869`; package `161007da1a2c5904449dc9e929437ad97c0778e35a0eb7145f635336f387adaa` (unchanged)
- `seat-outcome-ledger-v1`: 10,287,914 bytes; SHA-256 `0d4574c6577bea6dbc3c397fc8182d6accee78f37d3d9afdbe9d1915b48b86d7`; package `90df3ccc26e2fc9a02973281ca866cde6ade72f3aa9c6d7059e7319ea4e61f44` (unchanged)

## Result status

Every retained general-election source is a certified canvass; no source was replaced in this release.

## 2026 outcomes

6,609 seats up in 2026 as of 2026-12-06: 2,449 without retained evidence, 179 lost a primary, 16 ran for another office, 278 lost the general, 2996 won, 691 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-06 --skip-download
npm run rapid:publish -- --version v1.22 --date 2026-12-07
npm run data:verify
npm run test:fast
```
