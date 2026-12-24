import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { cityHref, cityLabel, nextToClose } from "./city-elections";
import { billCounts, SAFE_MARGIN } from "./congress-record";
import { backingRecords } from "./endorsements";
import { daysUntil, filingCalendar } from "./filing-calendar";
import { issueResults } from "./issue-results";
import { moneyPeers } from "./member-money";
import { safeNewcomers } from "./new-members";
import { findOpenSeats, openQuerySearch, parseOpenQuery } from "./open-seats";
import { outsideYears } from "./outside-money";
import { CHALLENGE_YEARS, primaryChallenges } from "./primary-challenges";
import { seatFacts } from "./seat-facts";
import { findSeats, parseSeatQuery, seatQuerySearch } from "./seat-finder";
import { specialElections, type SpecialElection } from "./special-elections";

/** One day on which filing closes somewhere, with a state's special elections or cities that share it kept together. */
export interface ClosingDay { readonly date: string; readonly days: number; readonly name: string; readonly what: string; readonly href: string }

function closingSpecials(now: Date): ClosingDay[] {
  const groups = new Map<string, SpecialElection[]>();
  for (const race of specialElections(now)) {
    if (!race.filingDeadline || daysUntil(race.filingDeadline, now) < 0) continue;
    const key = `${race.filingDeadline} ${race.stateCode}`;
    groups.set(key, [...(groups.get(key) ?? []), race]);
  }
  return [...groups.values()].map((races) => {
    const first = races[0]!, date = first.filingDeadline!, alone = races.length === 1;
    return { date, days: daysUntil(date, now), name: alone ? first.office : `${first.stateName}, ${races.length} seats`, what: alone ? "Special election" : "Special elections", href: `/special-elections#${first.id}` };
  });
}

/** The next days to file for anything Left Field follows, the soonest first. */
export function closingNext(now: Date, limit = 6): readonly ClosingDay[] {
  const regular = filingCalendar().flatMap(({ id, stateName, offices, year, deadline }): ClosingDay[] => {
    const days = deadline.date ? daysUntil(deadline.date, now) : -1;
    return deadline.date && days >= 0 ? [{ date: deadline.date, days, name: stateName, what: `${offices}, ${year}`, href: `/calendar#${id}` }] : [];
  });
  const cities = nextToClose(now, limit).map(({ date, stateCode, cities: together }): ClosingDay => {
    const first = together[0]!, alone = together.length === 1;
    return {
      date, days: daysUntil(date, now), name: alone ? cityLabel(first) : `${US_STATE_NAMES[stateCode]}, ${together.length} cities`,
      what: alone ? first.offices.map(({ name }) => name).join(", ") : "Mayors and councils", href: alone ? cityHref(first, now) : `/cities?state=${stateCode}`,
    };
  });
  return [...closingSpecials(now), ...regular, ...cities].sort((left, right) => left.date.localeCompare(right.date) || left.name.localeCompare(right.name)).slice(0, limit);
}

export interface Finding { readonly figure: string; readonly says: string; readonly href: string; readonly more: string }
const count = (value: number): string => value.toLocaleString("en-US");
const percent = (value: number): string => `${value.toFixed(1).replace(/\.0$/, "")}%`;
const millions = (dollars: number): string => `$${(dollars / 1_000_000).toFixed(0)} million`;
const LOW_BUDGET = 250_000;

/** One number from each body of records, worked out from the same rows its page shows. */
export function homeFindings(): readonly Finding[] {
  const findings: Finding[] = [];
  const poor = primaryChallenges().filter(({ raised }) => raised === null || raised.dollars < LOW_BUDGET), poorWon = poor.filter(({ won }) => won).length;
  findings.push({ figure: `${poorWon} of ${count(poor.length)}`, says: `primary challenges to a sitting House Democrat that raised under $250,000 have won since ${CHALLENGE_YEARS.at(-1)}.`, href: "/challengers", more: "What it takes to win" });
  const { both, left } = backingRecords("open");
  findings.push({ figure: `${both.won} of ${both.backed}`, says: `candidates with a group on the left and a union behind them won an open House Democratic primary. With the left alone it was ${left.won} of ${left.backed}.`, href: "/endorsements", more: "Whom to ask first" });
  const years = outsideYears(), latest = years.at(-1), before = years.at(-2);
  if (latest && before) findings.push({ figure: millions(latest.dollars), says: `from outside groups went into House Democratic primaries in ${latest.year}, against ${millions(before.dollars)} in ${before.year}.`, href: "/outside-money", more: "Who spent it" });
  const house = moneyPeers().find(({ chamber, party }) => chamber === "house" && party === "Democratic");
  if (house) findings.push({ figure: percent(house.small), says: `of the middle House Democrat’s money comes from people who gave $200 or less. PACs give ${percent(house.pacs)}.`, href: "/member-money", more: "Who pays each member" });
  const against = parseSeatQuery({ votes: "third", party: "D", president: "harris30", sort: "against_left" }), often = findSeats(seatFacts(), against).length;
  if (often > 0) findings.push({ figure: count(often), says: "Democrats in seats Harris carried by 30 points or more voted against the left at least a third of the time.", href: `/find${seatQuerySearch(against)}`, more: "Who they are" });
  const medicare = billCounts().find(({ issue }) => issue.id === "medicare-for-all");
  if (medicare) findings.push({ figure: count(medicare.safeUnsigned), says: `Democrats in seats Harris carried by ${SAFE_MARGIN} points or more have not signed Medicare for All.`, href: "/congress", more: "Who signed what" });
  const open = parseOpenQuery({ party: "D" }), soon = findOpenSeats(open).filter(({ year }) => year <= 2028);
  if (soon.length > 0) findings.push({ figure: count(soon.length), says: "seats held by Democrats will have nobody defending them in 2027 or 2028.", href: `/open-seats${openQuerySearch(open)}`, more: "Which seats are open" });
  const raced = safeNewcomers().filter(({ primary }) => primary?.share !== undefined && !primary.oneBallot), under = raced.filter(({ primary }) => primary!.share! < 50);
  findings.push({ figure: `${under.length} of ${raced.length}`, says: "new Democrats in safe House seats won their 2026 primary with less than half the vote.", href: "/new-members", more: "Who is new" });
  const furthest = issueResults().filter(({ placed, statewideShare }) => placed !== null && statewideShare > 50).sort((left, right) => right.placed!.crossover - left.placed!.crossover)[0];
  if (furthest) findings.push({ figure: count(furthest.placed!.crossover), says: `${US_STATE_NAMES[furthest.question.stateCode]} legislative seats that Trump carried voted ${furthest.question.stand}.`, href: `/issues#${furthest.question.id}`, more: "How districts voted on issues" });
  return findings;
}
