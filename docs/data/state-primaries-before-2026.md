# Primaries held before 2026

Many state senators serve four-year terms and were not on the 2026 ballot. Their last primary was in 2024, or in 2023 and 2025 where a state votes in odd years. `state-primary-results-2023-2025-v1` holds those primaries: 1,203 contests in 29 states, from each state's own returns. It also records 379 times a party nominated somebody without a primary, and 357 times it had no candidate.

The seat pages and the state-legislative score read it. The outcome ledger does not, so nothing here can count as a 2026 result. Only the chamber whose members still serve that term is read. `src/rapid-acquisition/state-primary-results-earlier.ts` lists the adapters.

| Year | States, with contests on file |
|---|---|
| 2023, 2025 | LA 144, MS 204, NJ 158, VA 39 |
| 2024 | AK 10, AR 2, CA 20, CO 31, DC 7, DE 1, FL 10, HI 21, IA 41, IL 34, KS 71, KY 7, MT 46, ND 39, NE 25, NM 58, NV 12, OK 40, OR 30, PA 37, SC 31, TX 28, UT 5, WA 25, WI 27 |

A contest is one party's ballot in one district, or everybody's where the state puts all parties on one ballot (Alaska, California, Louisiana, Nebraska and Washington). A runoff is a contest of its own.

## Seats left off the November ballot

Hawaii, Louisiana, Oklahoma and Florida do not put a seat on the November ballot when only one candidate remains. The general-election package has these seats with the person elected and no votes. The source is the state's own list: Hawaii's certified primary summary, Louisiana's candidate list with outcomes, Oklahoma's candidate books and withdrawal lists, and Florida's candidate list, which marks who was elected.

Two gaps in the general returns are left: the four Maine seats held by tribal representatives, whom their nations choose, and Tennessee House 93.

## What to know about single states

- **Louisiana (2023).** The October primary puts everybody on one ballot. Of 144 seats, 68 had one candidate, 56 were won with a majority in October and 20 went to a November runoff.
- **Mississippi (2023).** The state redrew some districts in 2025 and held special elections in them that November. Those are not on file, so for such a district the 2023 result is from the old lines. For Hinds County the state's "Certified Results" file prints zeros; the later "Official Results" file is used.
- **Texas.** The figures come from the state's results site, not from the canvass papers. The site last changed on November 26, 2024, eight months after the primary, with all 254 counties in.
- **Oregon.** In the 29th District's Democratic primary the printed totals (144 and 507) disagree with the county rows (147 and 505). The county rows are used.
- **South Carolina.** The recount of the Senate 35 Democratic runoff is used: Graham 1,791, Floyd 1,766.
- **Montana.** The state's workbook lists precincts and no contest totals, so the totals are sums.
- **Colorado.** The state's election abstract also prints officials' addresses and phone numbers. Only the text of its primary pages is kept; the original is pinned by hash. Democrats' nominee in Senate 10, Ryan Lucas, is in no primary there, and the abstract does not say why.
- **Oklahoma.** Nominees who withdrew after the primary come from the State Election Board's lists. The regular and the special primary for one seat can fall on the same day; the regular one is read.
- **Several states print addresses, phone numbers or emails** in their candidate lists. The rule is the one in [2026 primary coverage](state-primaries-2026.md): the tree keeps those files only with the values removed.

## Fetching the files again

`npm run rapid:state-primaries -- --state XX` downloads what an adapter declares, and `npx tsx scripts/rapid/check-earlier-primary.ts --state XX` checks the contests. Some sites need help:

- Illinois and Texas refuse the development host's default route and answer through its other exit.
- Kansas's file was placed by hand for the same reason.
- Montana's and Nevada's files are Internet Archive captures (September 24, 2025 and March 14, 2025).
- Oregon's record download breaks off; `curl -C -` resumes it.

## Still missing

New Hampshire's 2026 primaries, for the reasons in [2026 primary coverage](state-primaries-2026.md#new-hampshire). Alabama lacks one Democratic seat's.
