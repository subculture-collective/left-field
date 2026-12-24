# Priority Index v1.33 — 2026-12-24

## Outcome

Automated release. House layer v0.11 (source cutoff 2026-08-04); Senate layer v0.1 (roster snapshot 2026-12-22). House and Senate cash stay on `fec-candidate-summary-2026-20261103`, the last FEC snapshot before the 2026 general, until the 120th Congress is scored (#48); this release retains `fec-candidate-summary-2026-20261222` but does not apply it to House or Senate cash. The scoring rules did not change; the way a holder is matched to a ballot did (#123).

A legislator is scored from their own last race only if that ballot names them. Until now a holder whom the ballot printed under another name ("Sophia Bailey Warren" for Sophie Warren, "Yolanda R Jaramillo" for Pancha Jaramillo) read as somebody who had left.

- **One matcher.** The legislative score used an older, stricter name check than the outcome ledger. Both now use `holder-name-match.ts`, which also learned more short names, joined initials ("R.J." for "RJ") and a suffix between commas ("HAFEN, II, GREGORY").
- **Names read by hand.** 34 near matches were looked up one by one: 10 are the same person, 24 are somebody else. Each answer and its source is in `src/rapid-acquisition/holder-names-reviewed.json`.
- **A list of the rest.** Every publish now writes each holder a ballot does not name, with the two closest names, and prints how many need looking up. Today that is none.

| | v1.32 | v1.33 |
|---|---:|---:|
| Legislative seats with a score | 5,327 | 5,332 |
| Seats whose holder is on no ballot | 1,358 | 1,353 |
| 2026 seats without a retained outcome | 761 | 759 |

Newly scored: ME Senate 30 (Sophie Warren) 67.1, NM House 41 (Pancha Jaramillo) 47.6, AL House 25 (Ally Montgomery) 12.2, ME House 55 (Mo AuCoin) 9.0 and ME House 80 (Ernie Fitts) 0. No other score changed. 97 more seats show the party their holder ran under. In the outcome ledger 18 rows changed: 15 now say how the holder's primary went, or that they were not in it, and 3 in New Hampshire settle the general.

Two candidates' names no longer show web escapes ("O&#39;Brien" in RI House 54, "Paul &quot;Rocky&quot; Dean" in Washington).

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
- `house-score-v11-active-projection-v1`: 260,412 bytes; SHA-256 `f36f7f905c005314dcdba21a3ddcf977e8a099ebc83992154642760b102a6252`; package `377bdf4ea471a40d4bc581a0e6a868bd757f2aed24f11d5dd5c5f2498bfe9b25` (unchanged)
- `governor-score-v01-projection-v1`: 100,818 bytes; SHA-256 `f45125197c52846304df8c6406e15d9785b71f0bc575d000a40aaa5ee167053c`; package `9e409329cbfebb102380ea73d343d397e24dad95ce8db631fbb9bc657013889b` (unchanged)
- `state-legislative-roster-v1`: 6,099,168 bytes; SHA-256 `dff2fb5f8d0a41036a52e552b531aebbfb377183bf3265a7ba1bb6f3b792f81b`; package `6cc96da875fa623cb8df442544c7bb544dd058d8cb025b395ba437ccec32c2be` (unchanged)
- `state-legislative-general-results-v1`: 14,088,977 bytes; SHA-256 `db21ab31e15970f01f7407edb0aeaecd96e1e21025ac84e67fdf2a719051a2ff`; package `5713c1b382dda33cc1050c5fdefbd12e8f4a200e966cfeb30271aa2271c5d04e` (v1.32: SHA-256 `f71f80bf943adfd348e260d80390bd0106999dac913f93ac4ba059e4a6ac1dce`)
- `state-primary-results-2023-2025-v1`: 283,309 bytes; SHA-256 `f5e49ba855dd1c9df7532165517feeae7ad3fbeac7e20ed05bb88ce90f409ec0`; package `46de29cc0d250a81fd7829b7e6a2af7814b94811a1a4f410cd86bd7d46574d69` (v1.32: SHA-256 `309dcd5c30f0dd7b3d6f5b29052170835e84e46670a7b347ef59d9eaff900bdd`)
- `state-legislative-score-v01-projection-v1`: 14,507,356 bytes; SHA-256 `169fb63d3b6f6d52a6b177f9b87dcbd4918535d889adcb78c0ca685a5e0eb3f6`; package `0f0a7eea97cfccb8bda6ab3de05db997927cf5328a72a40db8f149bffe665f96` (v1.32: SHA-256 `9deebb455f1544a590769753b96fc43ea5977cfdb4b35246b305959cdd3c724d`)
- `seat-outcome-ledger-v1`: 10,648,917 bytes; SHA-256 `d9c889553dbc5c8fbc93775698a20a410ae307b4f197b6494f20968aa1aa8436`; package `216d4fa435108e630cc28f5be94f4fa8ce5edca1882fb833685134cc763f9103` (v1.32: SHA-256 `a9dd5cf95a29b82c3c74b35d11d52e8b0f0013eb35dc5ab2e58fa22c5537fb5f`)

## Result status

Every retained general-election source is a certified canvass.

Replaced sources (the earlier file stays pinned in the lock):

- MA: `ma-2026-general-house-search-recount-html` supersedes `ma-2026-general-house-search-html`
- MD: `md-2026-general-legislative-breakdown-csv` supersedes `md-2026-general-house-of-delegates-results-html`
- MN: `mn-2026-general-state-senate-recount-txt` supersedes `mn-2026-general-state-senate-txt`

## 2026 outcomes

6,610 seats up in 2026 as of 2026-12-22: 759 without retained evidence, 182 lost a primary, 15 ran for another office, 473 lost the general, 4205 won, 972 open seats settled.

## Holders on no ballot

2,286 times a ballot does not name the seat's holder once, listed in `docs/reviews/holders-on-no-ballot-v1.json`. None is close enough to another name to look up.

## Reproduction

```sh
npm run rapid:refresh -- --date 2026-12-22 --skip-download
npm run rapid:publish -- --version v1.33 --date 2026-12-24
npm run data:verify
npm run test:fast
```
