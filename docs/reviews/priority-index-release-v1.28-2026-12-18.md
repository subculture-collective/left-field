# Priority Index v1.28 — 2026-12-18

## Outcome

Adds the certified 2026 primaries of Arizona and Michigan. All 50 states and D.C. now have retained 2026 primary results, though only one New Hampshire contest and only the Democratic side in Ohio. 54 Democratic-held legislative seats in the two states get a primary value for the first time, and all 54 scores fall. No other score moves.

- **Why they fall.** A legislative seat with no primary value keeps its blue baseline at full weight and carries a "no primary evidence" mark. A holder's real primary replaces that. 41 of the 54 holders had no opponent, so their primary feasibility is 0.
- **Cash.** House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48). This release retains `fec-candidate-summary-2026-20261211` but does not apply it to House or Senate cash.

## Sources added

| State | What | Contests read |
|---|---|---|
| AZ | Secretary of State canvass of the July 21 primary, certified August 6 (`az-2026-primary-canvass-pdf`), from the Internet Archive's August 28 capture | 25 U.S. House, 4 governor, 58 state Senate, 62 state House |
| MI | Secretary of State statewide results page for the August 4 primary, marked "Official" and updated August 24, the day of certification (`mi-2026-primary-mvic-html`), from the Internet Archive's December 1 capture | 26 U.S. House, 2 U.S. Senate, 2 governor, 76 state Senate, 220 state House |

A contest is one party's primary for one office.

- **Arizona** published a scan with no text layer. The build reads a transcription typed from the page images. It was compared row by row with a separate OCR reading, and each of the 246 totals equals the sum of its county figures. `state-primary/arizona.ts` records the seven totals the OCR garbled.
- **Michigan** prints votes by party and in total for each office, and the parser checks both. Eight lines are unnamed write-ins and do not count as opponents.

## Score changes

The number of scored legislative seats stays at 4,619.

| | Seats moved | No opponent | Contested |
|---|---|---|---|
| MI House | 37 | 27 | 10 |
| MI Senate | 8 | 6 | 2 |
| AZ Senate | 9 | 8 | 1 |

- **Size.** The falls run from 1.9 to 25.8 points, with a median of 20.7. AZ Senate 22 (Eva Diaz) falls furthest, from 86.0 to 60.2.
- **Democratic-held seats at 70 or more.** 676, from 711. The highest of the 54 is now MI House 7 (Tonya Phillips) at 68.9, from 84.9.
- **Arizona House.** Its 19 scored Democratic seats do not move. Each district nominates two candidates together, so the model takes no primary value from it.
- **Seats still without a primary value.** 849 scored Democratic-held legislative seats, from 903.

## Primary losses now recorded

| Seat | Holder | Result |
|---|---|---|
| MI-13 | Shri Thanedar | Lost to Donavan McKinney, 53,522 to 57,746 |
| MI House 8 | Helena Scott | Lost to Chris Gilmer-Hill, 8,556 to 9,713 |
| AZ House 21 | Stephanie Stahl Hamilton | Third for two nominations |
| AZ House 24 | Lydia Hernandez | Third for two nominations |

The three legislative seats were counted as open before. House v0.11 is frozen to the 119th Congress, so MI-13's score does not change.

Three of the four are on a Democratic-held route, so `primary-loss-endorsements-2026-v1` now covers them (`docs/data/primary-loss-endorsements.md`). Helena Scott's seat is not scored.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `house-district-presidential-2026-lines-v1`: 214,121 bytes; SHA-256 `7b7b6ea02caf6bd335e67fd41abbf798ef6d8ba055e61311d16d3becd5ace49b`; package `8e776347ec3f0c7194624979dc18f1c537f11b2838292b9b50b8b5cf29daa871` (unchanged)
- `senate-score-v01-projection-v1`: 209,011 bytes; SHA-256 `6b6278b8336e27fb2429c33a04e94d744dadabb03245a46d2f5b4b2fcf27f7ca`; package `a57884bdd1ac798684ddf9ce288ee463398051601f6afdf44ea3eab24ea079fb` (unchanged)
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,474 bytes; SHA-256 `f7ee3ccef4f26171fda63e15d569747f8b25be58d46f35c8746c2bfe405abc53`; package `52d55d0e3ff07566984ad24bd34ac4b2165e085ad1200f7e2b593de9e551d991` (unchanged)
- `house-score-v11-active-projection-v1`: 246,457 bytes; SHA-256 `2981cda79e3ed8b026caf942ae5275e4fe77c8f9748562f856fe92e0e1e8136d`; package `d4c2fdaa264b5a79d4bfc60c4d54cfa823a0c6a2683fc52a2e4f3fc59dc42884` (unchanged)
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `b9d52c119f61286c3e0dcec0716f9dc688276f1af53f64b7211d3b378d91f800`; package `ed7eb64358bec3aa28a1cd3bac3eee53fed64d989870a8d59edde7e9f0f321b6` (unchanged)
- `state-legislative-roster-v1`: 6,086,540 bytes; SHA-256 `20f2fc7d5901491f8c14626bc98b4a7f3df31657b81c941f1b40dd64900a86e5`; package `dba67e3d22fd320ae22524b76e09821ca3556fa413051a46824dbeb8d6c1db7b` (unchanged)
- `state-legislative-general-results-v1`: 14,087,879 bytes; SHA-256 `21021506f4feedd11e3bb42741323ab9d66c863aeb6b7a8af50757127aede629`; package `886b5735611982716bdca55916782b08c73d7d5d771c8f3d213819413532dd5e` (unchanged)
- `state-primary-results-2026-v1`: 9,121,866 bytes; SHA-256 `64cd01124346580f854db525b1ffb10634a960a267ed991c18345f00a6a8eb6c`; package `990d169958366bd2d3d35272da6bc6b854495fb56a177880273f8c22d0f6ef65`
- `state-legislative-score-v01-projection-v1`: 13,198,561 bytes; SHA-256 `5ad3d244d07889f2dbdfcfab5d7169e8d9f52b864fcb55a7c59bce388940e779`; package `f20c1ad97634cecea6c0bd1a23b0cc8c2171a388f12abf2dc172ecc44e753c3c`
- `seat-outcome-ledger-v1`: 10,647,212 bytes; SHA-256 `96765487982d4e76b2f59c387b2b62528e9e512d4b481f5baf9ae671358ed1c3`; package `b279e6077e2f4b0c33a5583d80c66774a1698d8eb53d050d13ffcb49c378ffb4`

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,610 seats up in 2026 as of 2026-12-11: 774 without retained evidence, 182 lost a primary, 16 ran for another office, 471 lost the general, 4201 won, 966 open seats settled.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-11 --skip-download
npm run rapid:publish -- --version v1.28 --date 2026-12-18
npm run data:verify
npm run test:fast
```
