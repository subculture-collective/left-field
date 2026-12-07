# Priority Index v1.21 — 2026-12-06

## Outcome

Weekly automated refresh. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (FEC and roster snapshot 2026-12-06, `fec-candidate-summary-2026-20261206`). It adds no returns and changes no outcome. (This section was filled in on 2026-12-06, after the release merged with its placeholder.)

What changed:

- **Cash**: the FEC snapshot now carries the post-general reports (coverage through 2026-11-23; through 2026-12-03 for the Florida Senate special) instead of the pre-general reports (through 2026-10-14). 309 House scores moved (240 up, 69 down; median 0.7 points; largest IA-02, +18.4), and 20 Senate scores (largest NE-S2, +13.0). Holders who spent heavily in the general now read as short of cash: 6 of the 8 largest House increases are seats that flipped to Democrats on November 3, such as VA-02 (66.7 to 83.6), whose holders leave on January 3. The highest Republican Senate score rose from 66.4 to 69 (ME-S2, which also flipped). See recommendation 4 in `pre-election-index-2026-results-update-2026-12-06.md`.
- **Governors**: the Open States executive files were retained again; no score changed.
- **Idaho roster**: Open States' 2026-12-06 roster lists John Vander Woude at 9A beside John Shirts and nobody at 22A. The Idaho Legislature's House roster lists Kimberly Royer at 9A and Kelly Walton at 22A, so the move is an upstream error. His seat id moves from `seat_state_id_lower_22a_1` to `seat_state_id_lower_9a_2`; it reads `roster_predates_contest` before and after, so no score changed. The Idaho crosswalk test allows this conflict for this roster snapshot only.
- **Outcome ledger**: no outcome changed; one row's evidence source list changed.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `senate-score-v01-projection-v1`: 209,015 bytes; SHA-256 `32e9039beca3a1be92232bd6c75a0b9b975b2afa0b3f8d3a2d654a4bd9fce39e`; package `d970b0fd10cd10e6100ee0b4598fdd12fc029923ee534809f73492780c8b00df`
- `house-score-v10-active-projection-v1`: 374,209 bytes; SHA-256 `8a6b8f224f84de868231566963ccc372ee39f467651824128b0b40d654858e50`; package `1902755f599b15aaf665415fce31c68419e9aab4818d4925fcd620cd65fe95ef`
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `b82080522f1e5d4566a5283a74054f9ed5a62b81279a83f2cd6f72bb3ae2e1ed`; package `a75e514827711901958dd19b89e06baeb08d1bd8f54b4fb61986b97085b5a500`
- `house-score-v11-active-projection-v1`: 246,485 bytes; SHA-256 `60e755e33d36b1fc4bf231526f08b81334e7a63f35338186ed8f516746bc7d29`; package `ea57d3255b551d08f87971228c69169af484066b7da247b4cf8996453163eafa`
- `governor-score-v01-projection-v1`: 100,766 bytes; SHA-256 `c07ac28dbf10c2caabca82a7a1d87ebefb0f31468751f891a9dad5af7b4f1e0f`; package `f5232a93b8ee82401f3246d680566ff1b6db43b9347fe2c7ec8dfefde48e87ae`
- `state-legislative-roster-v1`: 6,086,492 bytes; SHA-256 `5a5dd47f8a4b75a6c5f7930c286a6939381135ef7dbafadba4d7cc56d620f8c2`; package `b946cb5a7ba27ec5d63274fb5625e1c215c7460975e4186f81ddba559eb9372e`
- `state-legislative-general-results-v1`: 12,431,701 bytes; SHA-256 `69e5d33f1eb908df8c897b4e7b800d0e49894cb780c1386dc79fbac29f3ba199`; package `d6078e530846fda21513916252b8be615d886ec463188691fce2158f4a3588fb` (unchanged)
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 12,743,730 bytes; SHA-256 `7add3e44de3f23da33d3ecee241058550990b9369de2b5e93fdae46dd23bb869`; package `161007da1a2c5904449dc9e929437ad97c0778e35a0eb7145f635336f387adaa`
- `seat-outcome-ledger-v1`: 10,287,914 bytes; SHA-256 `0d4574c6577bea6dbc3c397fc8182d6accee78f37d3d9afdbe9d1915b48b86d7`; package `90df3ccc26e2fc9a02973281ca866cde6ade72f3aa9c6d7059e7319ea4e61f44`

## Result status

Every retained general-election source is a certified canvass; no source was replaced in this release.

## 2026 outcomes

6,609 seats up in 2026 as of 2026-12-06: 2,449 without retained evidence, 179 lost a primary, 16 ran for another office, 278 lost the general, 2996 won, 691 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-06 --skip-download
npm run rapid:publish -- --version v1.21 --date 2026-12-06
npm run data:verify
npm run test:fast
```
