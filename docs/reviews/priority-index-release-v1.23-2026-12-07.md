# Priority Index v1.23 — 2026-12-07

## Outcome

Democratic-held state-legislative seats are now scored on the holder's 2026 primary (#66). No other score changes: House, Senate, governor and Republican-held legislative seats keep their v1.22 values. House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48).

- **Input.** Primary feasibility is 100 minus the holder's share of named-candidate votes in their 2026 Democratic primary (first round), read from `state-primary-results-2026-v1` for every state. The ten state catalogs are used only for a seat with no retained 2026 primary. 1,744 of 2,765 ranked Democratic-held seats now carry a value (1,720 from 2026 primaries), against 302 of 2,780 in v1.22.
- **Matching.** Holders are found on the ballot the way the outcome ledger finds them: nicknames, hyphenated names and "LAST, First" ballots match. The issue asked for the catalogs' exact-name rule, but that rule missed 258 holders who ran and won, such as AL House 70's Chris England, printed as "Christopher John England".
- **No value, named status.** All-party ballots in California, Washington and Alaska (151 seats), primaries that elect more than one member (128, mostly Maryland and Vermont), and holders not found in their primary (75) get a status and no value, never a zero.
- **Holders who lost.** 15 holders whose retained 2026 primary settles as lost, runoffs included, are no longer ranked (`holder_lost_primary`): KY House 30 (80 in v1.22), KY House 44 (86), NY House 129, 38, 54, 56 and 68 (86 each), NY Senate 13 (86), NY Senate 61 (64), OR Senate 15 (21), PA House 166 (54), PA House 195 (86), PA House 22 (86), TX House 101 (85.7) and TX House 149 (31, lost the runoff). They leave office at the end of the term.
- **Ties.** Seats with the same score are listed by Democratic margin, most Democratic first (own-race for legislatures, presidential elsewhere), then by seat id. They still share a rank.

## Seats at 86

Democratic-held legislative seats scored exactly 86: **1,656 of 2,780 in v1.22, 621 of 2,765 in v1.23.**

The 621 have no primary value. 364 are in states or seats with no retained primary (New Hampshire 69, Mississippi 51, Virginia 51, New Jersey 50, Michigan 24, Arizona 23 and others), 110 are in multi-member primaries, 94 are on all-party ballots, 43 holders were not found in their primary and 10 seats have no contest retained.

## Read before this leaves draft

1. **The tie moved.** 1,040 seats now tie at 60.2: holders at D+30 or more who were unopposed in their 2026 primary, so their feasibility is 0. The 621 seats still at 86 have no primary evidence at all, and they now rank above holders known to have been unopposed. That follows from the coverage rule, which drops a missing input's weight instead of scoring it, and it is the open decision named "Break the 86 ceiling" in the December 6 results update. The new tiebreak orders both groups by margin.
2. **Holders who did not run in 2026 rose.** 14 seats went from 60.2 back to 86 (MO House 23, 24, 35, 37, 71, 72, 73, 79, 81 and 135, MO Senate 4 and 14, IN House 34, IN Senate 46). Their holders are not on their 2026 ballot, mostly because of Missouri's term limits, so they lose the unopposed 2024 catalog value and get no value, as the issue requires. They leave the ranking as `roster_predates_contest` once the certified Missouri and Indiana general canvasses are retained.
3. **The matching rule differs from the issue text** (see "Matching" above).

## Score changes

- 1,513 Democratic-held legislative scores moved, 1,466 down and 47 up, and 15 left the ranking. No other row changed.
- 1,037 seats left 86, to scores between 60.2 and 76.4; the median is 60.2. Most are unopposed holders, for example AL House 103 (Barbara Drummond) and AL House 19 (Laura Hall), 86 to 60.2.
- Of the 47 that rose, 33 drew a contested 2026 primary whose feasibility is above their blue baseline (16 had no primary value before, 17 had an earlier, less contested one), and 14 are the holders above who did not run.
- The Democratic-held median falls from 86 to 60.2, and distinct scores rise from 311 to 412.

These scores cannot be tested against the 2026 primaries: those primaries are now the input. The test comes with the 2028 primaries, against the pre-primary snapshot planned in #68.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `senate-score-v01-projection-v1`: 209,011 bytes; SHA-256 `225f41f894e6e2a649b81af6fbaf1de3f766cd01cd5c088d507b4579fc663010`; package `220eaa2e1eaf7aaa007452ac749cc0a807a83bd2aaaf3552465fbfcaaf9e9503` (unchanged)
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `b82080522f1e5d4566a5283a74054f9ed5a62b81279a83f2cd6f72bb3ae2e1ed`; package `a75e514827711901958dd19b89e06baeb08d1bd8f54b4fb61986b97085b5a500` (unchanged)
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `47ab906303d24a029970858ba54a9fde856dd298cbc57099344dcb628e8bbd3d`; package `20b53d5bc0d15f595f0440e123f72bfe5865c35ef8727a03df5996e74eb6a5bc` (unchanged)
- `governor-score-v01-projection-v1`: 100,766 bytes; SHA-256 `c07ac28dbf10c2caabca82a7a1d87ebefb0f31468751f891a9dad5af7b4f1e0f`; package `f5232a93b8ee82401f3246d680566ff1b6db43b9347fe2c7ec8dfefde48e87ae` (unchanged)
- `state-legislative-roster-v1`: 6,086,492 bytes; SHA-256 `5a5dd47f8a4b75a6c5f7930c286a6939381135ef7dbafadba4d7cc56d620f8c2`; package `b946cb5a7ba27ec5d63274fb5625e1c215c7460975e4186f81ddba559eb9372e` (unchanged)
- `state-legislative-general-results-v1`: 12,431,701 bytes; SHA-256 `69e5d33f1eb908df8c897b4e7b800d0e49894cb780c1386dc79fbac29f3ba199`; package `d6078e530846fda21513916252b8be615d886ec463188691fce2158f4a3588fb` (unchanged)
- `state-primary-results-2026-v1`: 8,697,142 bytes; SHA-256 `24523faaf4f5821b2b8cd4c7500a72555e97f590a7fbdafaa515ad73d9c0939b`; package `927c83c9869836a6b2aa4754589b02a4daa10fefa9c6eef69748a99eb11d5392` (unchanged)
- `state-legislative-score-v01-projection-v1`: 13,412,242 bytes; SHA-256 `2acf9d46ba5f6956f860188148209ec3fe13b42214a9a4ba1e78108791fa3336`; package `2aa4c6638bcc991013374ece3209d9d2be661e219b73bbca439535ee72dcc9a7`
- `seat-outcome-ledger-v1`: 10,288,044 bytes; SHA-256 `f5bff9cef365185f26f955233751b785ff2d9d9e87182f37e30ada0a55a2cee3`; package `5a686a50dd858c675a866936e7047ef9ac5992558f93e3900762ebf332496f1b` (unchanged)

## Result status

Every retained general-election source is a certified canvass; no source was replaced in this release.

## 2026 outcomes

6,609 seats up in 2026 as of 2026-12-06: 2,449 without retained evidence, 178 lost a primary, 16 ran for another office, 278 lost the general, 2996 won, 692 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-06 --skip-download
npm run rapid:publish -- --version v1.23 --date 2026-12-07
npm run data:verify
npm run test:fast
```
