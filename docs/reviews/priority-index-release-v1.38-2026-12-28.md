# Priority Index v1.38 — 2026-12-28

## Outcome

Automated release. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (roster snapshot 2026-12-28). House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48); this release retains `fec-candidate-summary-2026-20261228` but does not apply it to House or Senate cash. Fill in what changed and why before merging.

## Immutable outputs

- `rapid-state-legislative-primary-context-v1`: 19,004 bytes; SHA-256 `e93024ea3dabbf5f07762dd85a0ae4688822882e39b8fade133c97870acf7e89`; package `0da8bd2a52533aa29995b477b4df70f485b810f6021c2ef796a7e4f6745d7658` (unchanged)
- `rapid-house-primary-2024-incumbent-evidence-v2`: 26,734 bytes; SHA-256 `4cd439117287831277f9aff40842c598c04ddd33c9cd1348dafe739e38aa76d2`; package `4b6407987d7cfbe1ec2d16c3a79edb96f1237bd75d1a02903532e923d99226b7` (unchanged)
- `house-score-v09-active-projection-v1`: 507,956 bytes; SHA-256 `cdbefeef90ef0d606ac6f892e4f14bb92e03975cd209d97745fa44eca6d73bd1`; package `b10ae4d65e815c1d207f9f87660082770db4783ea9a0e4515a8ee32df5e1a4b4` (unchanged)
- `statewide-presidential-2024-v1`: 17,342 bytes; SHA-256 `a5d4b06343a7f542d11e6529729945e8554e51e41228295cc7e94fb096674959`; package `e41c1361f9a93e481e14bba9b017cac282360c3b27aa8cd34a8d1746338bd24f` (unchanged)
- `house-district-presidential-2026-lines-v1`: 214,121 bytes; SHA-256 `7b7b6ea02caf6bd335e67fd41abbf798ef6d8ba055e61311d16d3becd5ace49b`; package `8e776347ec3f0c7194624979dc18f1c537f11b2838292b9b50b8b5cf29daa871` (unchanged)
- `senate-score-v01-projection-v1`: 208,949 bytes; SHA-256 `f64347a74daa3e9f1ac9ec067f0569366192bd71711b36723a6f00e891584936`; package `6ca5d425a6cc91b25fac90487de825a0c1fb812a0f35a0a38e87f80707aacb09`
- `house-score-v10-active-projection-v1`: 374,208 bytes; SHA-256 `73fb7ee8792fc113cf80487e44247211a8bf13020bf447cecbf632148fc7a342`; package `cb90bfce215172f652d773f5888503575c092e99e6a98b3735f6c872328a1e0e` (unchanged)
- `house-incumbent-candidacy-v1`: 181,449 bytes; SHA-256 `6926f68f235f5c3f2063cc61332b8e119fbdafd14120a27e4c3572f784f650c2`; package `be273c338261cdf8ca6dd37ff80a2f4cb77c2059487d2d0a36d176b7833a06a1` (unchanged)
- `state-primary-results-2026-v1`: 9,162,531 bytes; SHA-256 `bc9fdc876e358137690763c139ec6bf5733d32329c330f1c2084b68cb1874052`; package `00369861b67ecfc72243b300683dc930771aa26a5e908b950f237c6209eab23b` (unchanged)
- `house-score-v11-active-projection-v1`: 260,412 bytes; SHA-256 `e936e766fd0065727653823855e594e251664c1f765d06d75c1db57c111b5f23`; package `62a64c89a18e9abc48caf5658f9129ad65231e54e83dadc60d5a8f9c982b5573` (unchanged)
- `governor-score-v01-projection-v1`: 100,713 bytes; SHA-256 `39a10e1da8c27c39d9982f246cab8679e181390353cd713d04d54dfa7a38e069`; package `eb0ea7c29cd572e032971eb681d8ec61a6401fb1c58b0412cec5c8babfd52fe2`
- `state-legislative-roster-v1`: 6,114,899 bytes; SHA-256 `9d361b5b04451b055059a28b6e7d4b76bd50140362f6c9f01eb48bffcfd29061`; package `08553d11ae4bc3b04f52aeb97754ba0f54bacfedd891bb4d37f694dfe57de482`
- `state-legislative-general-results-v1`: 14,332,430 bytes; SHA-256 `54a378c6553a0f2142b2d366806c0924f4dc2cee2fe407bd211954713fbc3b28`; package `11613a76d32d1122afe57920347308f0bd4af5f025a34699575a4ca75afbda65` (unchanged)
- `state-primary-results-2023-2025-v1`: 1,383,587 bytes; SHA-256 `290907a01d91863ea6dcd0c61a5165695ef348a6293b5560b0c9b63f26ac5c59`; package `3f35596d4f34f213cb7565aec57d6334a5cd8f6f88f7b3260746534a37177e10` (unchanged)
- `state-legislative-score-v01-projection-v1`: 15,229,928 bytes; SHA-256 `f52b9a8c6a12fa7c5b53f09fda546342f469f1497c4608573e3cfc685494370d`; package `35b80e0cb0f576880772701bb300677ba13c92264bfc42b40ff48265fb8cf717`
- `seat-outcome-ledger-v1`: 10,666,347 bytes; SHA-256 `c824ceaa28943dd6ee2fd036224e9311fb1da58e8c262ffff6b3bc1174889016`; package `49853d68cef22e802a59122447b5877b787b6cceb097160fae2aa3e698f971de`

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,610 seats up in 2026 as of 2026-12-28: 628 without retained evidence, 182 lost a primary, 15 ran for another office, 473 lost the general, 4304 won, 1004 open seats settled.

## Holders on no ballot

2,314 times a ballot does not name the seat's holder once, listed in `docs/reviews/holders-on-no-ballot-v1.json`. 3 are so close to a name on the ballot that somebody has to look them up. Add each to `src/rapid-acquisition/holder-names-reviewed.json` with a source and publish again; the unit suite fails until then:

- ND House 11: Stass Andrianova, or "Anastassiya Andrianova" on the ballot of 2026-06-09? (same family name; `ocd-person/abb3e097-fa15-43e9-9a16-23f1cb5c1c29`)
- ND House 11: Stass Andrianova, or "Anastassiya Andrianova" on the ballot of 2026-11-03? (same family name; `ocd-person/abb3e097-fa15-43e9-9a16-23f1cb5c1c29`)
- NH House Rockingham 13: Krissi Trow, or "Kristine Trow" on the ballot of 2026-11-03? (same family name; `ocd-person/683963d2-a461-4119-a442-8b669c00e3bb`)

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-28 --skip-download
npm run rapid:publish -- --version v1.38 --date 2026-12-28
npm run data:verify
npm run test:fast
```
