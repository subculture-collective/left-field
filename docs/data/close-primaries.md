# Safe seats won with under 60% of the 2026 primary

Written 2026-12-23 for issues #108 and #126. Page: `/close-primaries`. This is research. It feeds no score, and it does not say that any holder is likely to lose.

## The rule

`src/lib/close-primaries.ts` picks the seats from the retained official counts each time the page is built, so nobody keeps a list by hand. A seat is on it when all of these hold:

- a Democrat holds it, in a state house or senate;
- the last primary was in 2026, filled one seat, was held by the Democratic Party alone and had more than one candidate;
- the holder won it with less than 60% of the votes for named candidates in the first round;
- the last general election was won by 20 points or more, or had no Republican. Without a Republican that election says little about the district, so one that Harris lost in 2024, or won by less than 10 points, is left out. Where no presidential figure exists for the district, the seat stays.

On December 24, 2026 that gives 89 seats in 26 states. Two of them, ME Senate 30 and NM House 41, came with v1.33, which matched their holders to the ballot (#123). Eleven in Florida, Hawaii and Oklahoma came with v1.34, which records seats filled without a November race (`docs/data/state-legislative-seat-record.md`). Six seats have notes but are left off the list as swing districts: FL House 47, HI House 36, ME Senate 21, RI House 14, RI Senate 19 and SC House 54. Their seat pages show the notes. Issue #108 counted 49 on December 21. The difference is the holder-name fixes of #102 and new rosters, which added people first elected in November 2026.

## What was read by hand

`src/rapid-acquisition/close-primaries-checked.json` holds one entry for each seat, read on December 23 and 24, 2026 from news reports, legislatures' member pages, Wikipedia and Ballotpedia (for dates in office only) and the endorsing groups' own pages.

| Field | What it says |
|---|---|
| `member` | Whether the holder was already the member on primary day |
| `since`, `how`, `note`, `sinceUrl` | When and how a member came to the seat. `how` is left out where no page said |
| `before` | For someone new, who held the seat and what became of them |
| `called` | The runner-up as reports name them, where the ballot differs |
| `backers` | Which of the six organizations backed the runner-up, with a quote |
| `others` | Unions, officials and others a report names |
| `about` | One or two sentences on what the race was about, in our words |
| `later` | What happened after the primary |

Of the 95 seats with notes, 64 were members defending the seat and 31 were new to it.

## Backers of the runner-up

The rules and the six organizations are those of `docs/data/primary-loss-endorsements.md`: Democratic Socialists of America, Working Families Party, Justice Democrats, Our Revolution, Sunrise Movement and Leaders We Deserve. The evidence is the organization's own page or a news report, never an aggregator. An empty list means "not found on the pages searched", not "not endorsed".

Three differences from that record:

- No copy of each page is kept in the repository. On December 23 every quote was compared with the page, or with the Wayback Machine's copy where the site refuses scripts (`workingfamilies.org`, `leaderswedeserve.com`).
- Atlanta DSA's voter guide is not counted. It is a table of candidates' answers with no recommendation, and says it is "distinct from our endorsement process".
- DSA chapters were checked through chapter sites that opened and through news reports. Several chapter sites did not open, among them Providence, Dallas, Hawaii, Columbus and Delaware.

Thirteen runners-up had such backing: six from a Working Families Party alone, one from Leaders We Deserve, one from Our Revolution, two from DSA alone, and three from two organizations. All thirteen lost, by definition.

Two claims were left out because no page by the group could be opened: Our Revolution and Sunrise Movement for Antione Fields (FL House 21), whose own site names them, and Our Revolution for Nadia Alves (HI House 28), which one blog reports.

## Not found

- How nine members first came to the seat, or when: AL House 84, IN House 95, NY House 71, TX House 142, UT House 40, SC House 31, and SC House 25, 54 and 70, whose member pages give no date.
- What 40 of the races were about. Most are in places with little local news.

## What the project's own test found

From `docs/reviews/contested-primary-persistence-2026-12-07.md`: 36% of legislators who had been challenged faced a challenger the next time, against 15% of those who had not. They lost 3.0% of the time, against 1.8%. The share of the vote orders later losses only weakly (AUC 0.601).
