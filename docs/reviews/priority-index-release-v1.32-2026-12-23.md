# Priority Index v1.32 — 2026-12-23

## Outcome

A state-legislative seat whose last general had only one major party on the ballot is now scored on the 2024 presidential vote in its district, not on that race. House, Senate and governor scores do not change, and neither does any legislative seat where a Democrat and a Republican both ran.

| | v1.31 | v1.32 |
|---|---|---|
| Ranked seats, whole index | 5,421 | 5,907 |
| Democratic-held legislative seats ranked | 2,832 | 2,668 |
| Republican-held legislative seats ranked | 2,009 | 2,659 |
| Seats tied at rank 1 | 130 | 3 |
| Congressional and governor seats in the top 250 | 0 | 8 |

## What was wrong

An own-race margin says how a district leans only when both parties ran. When one sits out, the margin lands near D+100 or R+100 and says who ran.

- **Democratic-held.** 130 legislators shared rank 1 at 86.0 because no Republican ran against them. One of them, AK House 40 (Robyn Frier), is a district Trump carried by 9.4 points. NY House 48 (Simcha Eichenstein) scored 60.1 on an unopposed race in a district Trump carried by 76.7.
- **Republican-held.** 829 seats with no Democrat on the last ballot were left out, because R+100 was known to mean nothing. 22 of the 650 now ranked are in districts Harris carried.

## The rule

1. Where a Democrat and a Republican were both on the seat's last general ballot (named candidates, not write-ins), the baseline is that race's margin, as before.
2. Where one was not, the baseline is the 2024 presidential margin in the district, from `state-district-presidential-2024-v1`. 980 Democratic-held and 650 Republican-held seats use it, and each brief says so.
3. Where there is neither, the seat is not ranked and says why. That holds back 179 Republican-held seats and 164 Democratic-held ones, 46 of them in Mississippi, 25 in Maine and 17 in North Carolina, where the vote could not be placed by district.

The curves that turn a margin into a score are the same.

## Evidence

`python3 -I scripts/assess-district-presidential-baseline-2026.py` replays the rule on what was known before the 2026 elections. AUC is the chance that a seat where the event happened ranks above one where it did not; 0.5 is chance.

| Republican-held single seats with a certified 2026 result | Seats | Flipped | Own race | Presidential | This rule |
|---|---|---|---|---|---|
| All | 2,351 | 381 | 0.903 | 0.931 | **0.937** |
| Both parties on the earlier ballot | 1,489 | 348 | 0.943 | 0.922 | **0.943** |
| No Democrat on the earlier ballot | 862 | 33 | 0.532 | 0.921 | **0.921** |

- **The own race stays where it means something.** With both parties on the ballot it orders flips slightly better than the presidential vote. Blending the two gained 0.002, too little to add a weight for.
- **The presidential vote fills the blind spot.** Among seats with no Democrat before, none of the 579 that Trump carried by 30 or more flipped. Of the 26 that Harris carried, 15 drew a Democrat in 2026 and 9 of those won.
- **Primaries.** Among 1,806 Democratic-held seats with a settled 2026 primary, the rule's AUC is 0.626 for the 45 losses (own race 0.611) and 0.610 for a contested primary (0.571). Both are weak. The baseline says where a primary decides the seat, not who loses it.

## Score changes

- **980 Democratic-held seats** moved, all down, by a median of 5.5 points. 29 of them are in districts Trump carried and now score 0. One is 86.0 lower.
- **650 Republican-held seats** joined the ranking: 27 score 70 or more, 22 score 50 to 69.9 and 601 score under 50.
- **164 Democratic-held seats** left it, for want of a district figure.
- **Congress moves up** as the tie above it breaks: NY-16 from rank 274 to 6, NY-13 from 289 to 22, GA-05 from 366 to 123.

## Read before relying on it

1. **The two baselines are from different years.** Most own-race margins are from 2026, a strong Democratic year. Seats contested in 2026 were 9.3 to 13.6 points more Democratic than their 2024 presidential margin at the median. A seat on the presidential baseline therefore reads more Republican than a similar one scored on its 2026 race. No correction is applied, because the next elections are in 2027 and 2028 and nobody knows how far the wave recedes.
2. **A Democratic-held seat at 0 is not a bad seat.** It is one where a left challenger who wins the primary faces a district that voted for Trump.
3. **A seat can be missing for a clerical reason.** Newark's NJ Senate 28 and its two House members are unranked because New Jersey's precinct file has no district for them.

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
- `state-legislative-general-results-v1`: 14,088,989 bytes; SHA-256 `f71f80bf943adfd348e260d80390bd0106999dac913f93ac4ba059e4a6ac1dce`; package `9d900fe7ee3cc04cdb2e52dc03176cd6b8160ed739ffb767255410b32dd3d252` (unchanged)
- `state-primary-results-2023-2025-v1`: 283,309 bytes; SHA-256 `309dcd5c30f0dd7b3d6f5b29052170835e84e46670a7b347ef59d9eaff900bdd`; package `d1300dff8b19ac5457c5dc9e66ab9b987e738a0003b6cf7cc02aabf7db85b59b` (unchanged)
- `state-legislative-score-v01-projection-v1`: 14,503,068 bytes; SHA-256 `9deebb455f1544a590769753b96fc43ea5977cfdb4b35246b305959cdd3c724d`; package `52f2814aa507b644a92222c7afee546e3fcb90a76dff18206c2790640dd2048e`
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
npm run rapid:publish -- --version v1.32 --date 2026-12-23
npm run data:verify
npm run test:fast
```
