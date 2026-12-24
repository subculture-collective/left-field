# Safe seats won with under 60% of the 2026 primary

Written 2026-12-23 for issues #108 and #126. Page: `/close-primaries`. This is research. It feeds no score, and it does not say that any holder is likely to lose.

## The rule

`src/lib/close-primaries.ts` picks the seats from the retained official counts each time the page is built, so nobody keeps a list by hand. A seat is on it when all of these hold:

- a Democrat holds it, in a state house or senate;
- the last primary was in 2026, filled one seat, was held by the Democratic Party alone and had more than one candidate;
- the holder won it with less than 60% of the votes for named candidates in the first round;
- the last general election was won by 20 points or more, or had no Republican.

On December 24, 2026 that gives 82 seats in 25 states. Two of them, ME Senate 30 and NM House 41, came with v1.33, which matched their holders to the ballot (#123). Issue #108 counted 49 on December 21. The difference is the holder-name fixes of #102 and new rosters, which added people first elected in November 2026.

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

Of the 80, 59 were members defending the seat and 21 were new to it.

## Backers of the runner-up

The rules and the six organizations are those of `docs/data/primary-loss-endorsements.md`: Democratic Socialists of America, Working Families Party, Justice Democrats, Our Revolution, Sunrise Movement and Leaders We Deserve. The evidence is the organization's own page or a news report, never an aggregator. An empty list means "not found on the pages searched", not "not endorsed".

Three differences from that record:

- No copy of each page is kept in the repository. On December 23 every quote was compared with the page, or with the Wayback Machine's copy where the site refuses scripts (`workingfamilies.org`, `leaderswedeserve.com`).
- Atlanta DSA's voter guide is not counted. It is a table of candidates' answers with no recommendation, and says it is "distinct from our endorsement process".
- DSA chapters were checked through chapter sites that opened and through news reports. Several chapter sites did not open, among them Providence, Dallas, Hawaii, Columbus and Delaware.

Twelve runners-up had such backing: six from a Working Families Party alone, one from Leaders We Deserve, one from Our Revolution, one from DSA alone, and three from two organizations. All twelve lost, by definition.

## Not found

- How nine members first came to the seat, or when: AL House 84, IN House 95, NY House 71, TX House 142, UT House 40, SC House 31, and SC House 25, 54 and 70, whose member pages give no date.
- What 40 of the races were about. Most are in places with little local news.

## What the project's own test found

From `docs/reviews/contested-primary-persistence-2026-12-07.md`: 36% of legislators who had been challenged faced a challenger the next time, against 15% of those who had not. They lost 3.0% of the time, against 1.8%. The share of the vote orders later losses only weakly (AUC 0.601).
