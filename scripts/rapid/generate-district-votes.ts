import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { PRECINCT_FILE_QUESTIONS } from "@/rapid-acquisition/ballot-questions";
import { COUNT_AT_LEAST, COUNT_TIMES_USUAL, countiesWithoutParties, DISTRICT_PRECINCTS, isCentralName, precinctsText, type PrecinctChamber, type PrecinctRecord, type PrecinctShare } from "@/rapid-acquisition/district-precincts";
import { DISTRICT_QUESTION_VOTES, QUESTION_PACKAGE_DOMAIN, questionSetDigest, type DistrictQuestionRow, type DistrictQuestionVotes, type QuestionResult } from "@/rapid-acquisition/district-question-votes";
import { parseDistrictSheet } from "@/rapid-acquisition/house-district-presidential-2026-lines";
import { derivedArtifactEntry, findSourceLockEntry, readRetainedSource, readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { parseOfficialDistrictPresidential } from "@/rapid-acquisition/official-district-presidential-2024";
import { precinctRows } from "@/rapid-acquisition/precinct-returns";
import { crossYearUnit, districtName, marginOf, placePrecincts, PrecinctCollector, sameFileUnit, sideTotal, tallyPresident, tallyQuestion, tallyTotal, type DistrictTally, type PlacedPrecincts, type PrecinctOffice, type PrecinctUnit, type SideVotes } from "@/rapid-acquisition/precinct-vote-allocation";
import { hash } from "@/rapid-acquisition/shared";
import { ESTIMATE_SPLIT, ESTIMATE_UNPLACED, LINES_CHANGED_AFTER_2024, MEASURED_SPLIT, MEASURED_UNPLACED, PACKAGE_DOMAIN, REDRAWN_BETWEEN_2022_AND_2024, rowSetDigest, SAME_LINES, STATE_DISTRICT_PRESIDENTIAL_2024, UPPER_FROM_LOWER, type DistrictPresidentialMethod, type MethodCheck, type StateDistrictPresidential2024, type StateDistrictPresidentialRow, type WithheldDistrict } from "@/rapid-acquisition/state-district-presidential-2024";
import { readStateLegislativeRoster, STATE_LEGISLATIVE_ROSTER, type StateChamber } from "@/rapid-acquisition/state-legislative-roster";
import { readStatewidePresidential2024Pinned, STATEWIDE_PRESIDENTIAL_2024 } from "@/rapid-acquisition/statewide-presidential-2024";

/**
 * Builds three packages from the retained precinct returns: the 2024
 * presidential vote by state legislative district, the vote on statewide
 * ballot questions by legislative and US House district, and each district's
 * list of precincts. Takes about eight
 * minutes; the files are read as streams because the largest state's is
 * several hundred megabytes unpacked.
 *
 *   npm run generate:district-votes -- [--check] [--state XX]
 */
const root = process.cwd(), lock = readSourceLock(root);
const only = process.argv.includes("--state") ? process.argv[process.argv.indexOf("--state") + 1] : undefined;
const CD_SOURCE = "downballot-presidential-cd-2024-csv", COUNTY_BALLOTS = "rapid-county-election-context-projection-v1";
const source2024 = (state: string): string => `medsl-2024-house-state-${state.toLowerCase()}`;
const source2022 = (state: string): string => `medsl-2022-house-state-${state.toLowerCase()}`;
const fail = (code: string): never => { throw new Error(`STATE_DISTRICT_PRESIDENTIAL_${code}`); };

const roster = readStateLegislativeRoster(root, lock);
const districts = new Map<string, { stateCode: string; chamber: StateChamber; districtKey: string; name: string }>();
for (const seat of roster.rows) districts.set(`${seat.stateCode}|${seat.chamber}|${seat.districtKey}`, { stateCode: seat.stateCode, chamber: seat.chamber, districtKey: seat.districtKey, name: districtName(seat.district) });
const clerk = new Map(readStatewidePresidential2024Pinned(root, lock).rows.map((row) => [row.stateCode, row]));
const published = parseDistrictSheet(readRetainedSource(lock, CD_SOURCE, root).bytes.toString("utf8"));
const ballotRows = (JSON.parse(readRetainedSource(lock, COUNTY_BALLOTS, root).bytes.toString("utf8")) as { rows: { countyFips: string; cycleYear: number; ballotsCast: number | null }[] }).rows;
const ballots = new Map(ballotRows.filter((row) => row.cycleYear === 2024 && row.ballotsCast).map((row) => [row.countyFips, row.ballotsCast!]));

type Answer<Choice extends string> = Readonly<{ tally: DistrictTally<Choice>; method: DistrictPresidentialMethod; borrowed: boolean }>;
type Chamber = "lower" | "upper";
/** One year's precincts placed by their own ballots (`now`), and by the other year's where the names still match (`other`). */
type PlacedYear = Readonly<{ now: Readonly<Record<Chamber | "us_house", PlacedPrecincts>>; other: Readonly<Record<Chamber, PlacedPrecincts | null>>; matchedShare: number }>;
const rows: StateDistrictPresidentialRow[] = [], withheld: WithheldDistrict[] = [], houseErrors: { share: number; error: number; label: string }[] = [], earlierErrors: typeof houseErrors = [], unreliable: StateDistrictPresidential2024["unreliableCounties"][number][] = [], questions: QuestionResult[] = [];
const round = (value: number, places: number): number => Math.round(value * 10 ** places) / 10 ** places;
const splitOf = (tally: DistrictTally<string>): number => tallyTotal(tally) > 0 ? tally.splitVotes / tallyTotal(tally) : 1;
const unplacedOf = (tally: DistrictTally<string>): number => tally.unplacedVotes / (tally.unplacedVotes + tallyTotal(tally));
const presidentMargin = (tally: DistrictTally<"democratic" | "republican" | "other">): number => marginOf(tally.votes);
const add = <Choice extends string>(district: string, parts: readonly DistrictTally<Choice>[]): DistrictTally<Choice> => {
  const counties = new Map<string, number>(), votes = Object.fromEntries(Object.keys(parts[0]!.votes).map((choice) => [choice, parts.reduce((sum, part) => sum + part.votes[choice as Choice], 0)])) as Record<Choice, number>;
  for (const part of parts) for (const [county, count] of part.counties) counties.set(county, (counties.get(county) ?? 0) + count);
  return { district, votes, splitVotes: parts.reduce((sum, part) => sum + part.splitVotes, 0), unplacedVotes: parts.reduce((sum, part) => sum + part.unplacedVotes, 0), counties, precincts: parts.flatMap((part) => part.precincts) };
};

/** Places one year's precincts. The other year's file can help only if it covers the county and names precincts the same way. */
function placeYear(stateCode: string, units: ReadonlyMap<string, PrecinctUnit>, other: ReadonlyMap<string, PrecinctUnit>, turnout: "president" | "us_house", otherTurnout: "president" | "us_house"): PlacedYear & { usable: boolean } {
  const votesOf = (unit: PrecinctUnit, of: PrecinctOffice): number => of === "president" ? sideTotal(unit.president) : [...(unit.offices.get(of)?.values() ?? [])].reduce((sum, side) => sum + sideTotal(side), 0);
  const direct = (office: PrecinctOffice): PlacedPrecincts => placePrecincts(units.values(), { office, turnout, districtsFor: (unit) => unit, overlapping: stateCode === "NH" && office === "lower" });
  const byCounty = new Map<string, PrecinctUnit[]>();
  for (const unit of other.values()) byCounty.set(unit.county, [...(byCounty.get(unit.county) ?? []), unit]);
  let matched = 0, dark = 0, all = 0;
  for (const unit of units.values()) {
    const votes = votesOf(unit, turnout); all += votes;
    if (other.has(crossYearUnit(unit))) matched += votes;
    if (!byCounty.has(unit.county)) dark += votes;
  }
  const usable = matched / all >= 0.75 && dark / all <= 0.01;
  /** Every voter in the county chose the same district that year, so a precinct renamed since then did too. */
  const wholeCounty = (office: PrecinctOffice): Map<string, PrecinctUnit> => {
    const out = new Map<string, PrecinctUnit>();
    for (const [county, list] of byCounty) {
      const names = new Set(list.flatMap((unit) => [...(unit.offices.get(office)?.keys() ?? [])]));
      const everyone = list.reduce((sum, unit) => sum + votesOf(unit, otherTurnout), 0), inRace = list.filter((unit) => unit.offices.has(office)).reduce((sum, unit) => sum + votesOf(unit, otherTurnout), 0);
      if (names.size === 1 && inRace >= 0.98 * everyone) out.set(county, list.find((unit) => unit.offices.has(office))!);
    }
    return out;
  };
  const borrowed = (office: Chamber): PlacedPrecincts | null => {
    if (!usable || (REDRAWN_BETWEEN_2022_AND_2024[office] ?? []).includes(stateCode) || (stateCode === "NH" && office === "lower")) return null;
    const counties = wholeCounty(office);
    return placePrecincts(units.values(), { office, turnout: otherTurnout, districtsFor: (unit) => other.get(crossYearUnit(unit)) ?? counties.get(unit.county) });
  };
  return { now: { lower: direct("lower"), upper: direct("upper"), us_house: direct("us_house") }, other: { lower: borrowed("lower"), upper: borrowed("upper") }, matchedShare: matched / all, usable };
}

/** The best figure for a district, from every way its precincts can be placed. */
function solver<Choice extends string>(stateCode: string, year: PlacedYear, tallies: (placed: PlacedPrecincts) => Map<string, DistrictTally<Choice>>, touchesBad: (tally: DistrictTally<string>) => boolean) {
  const none = new Map<string, DistrictTally<Choice>>(), of = (office: Chamber) => ({ now: tallies(year.now[office]), other: year.other[office] ? tallies(year.other[office]) : none });
  const chambers = { lower: of("lower"), upper: of("upper") };
  const candidates = (office: Chamber, name: string): Answer<Choice>[] => {
    const unitName = stateCode === "ID" && office === "lower" ? name.replace(/[ab]$/, "") : name, out: Answer<Choice>[] = [];
    const current = chambers[office].now.get(unitName), other = chambers[office].other.get(unitName);
    if (current) out.push({ tally: current, method: "precincts_2024", borrowed: false });
    if (other) out.push({ tally: other, method: "precincts_2022_districts", borrowed: true });
    if ((SAME_LINES as readonly string[]).includes(stateCode)) {
      const opposite = office === "lower" ? "upper" : "lower", same = chambers[opposite].now.get(unitName);
      const halves = [`${unitName}a`, `${unitName}b`].map((key) => chambers[opposite].now.get(key));
      if (same) out.push({ tally: same, method: "same_lines_other_chamber", borrowed: false });
      else if (office === "upper" && halves.every((half) => half)) out.push({ tally: add(name, halves as DistrictTally<Choice>[]), method: "whole_house_districts", borrowed: false });
    }
    return out;
  };
  /** Where many precincts were renamed between the two years, the ones that still match include some redrawn under an old name. */
  const measured = (answer: Answer<Choice>): boolean => (year.matchedShare >= 0.9 || !answer.borrowed) && splitOf(answer.tally) <= MEASURED_SPLIT && unplacedOf(answer.tally) <= MEASURED_UNPLACED;
  const best = (answers: readonly Answer<Choice>[]): Answer<Choice> | undefined => {
    const sound = answers.filter((answer) => !touchesBad(answer.tally));
    return sound.find(measured) ?? sound.filter((answer) => splitOf(answer.tally) <= ESTIMATE_SPLIT && unplacedOf(answer.tally) <= ESTIMATE_UNPLACED).sort((left, right) => splitOf(left.tally) + unplacedOf(left.tally) - splitOf(right.tally) - unplacedOf(right.tally))[0];
  };
  return {
    chambers, measured,
    solve(office: Chamber, name: string): { answer: Answer<Choice> | undefined; answers: readonly Answer<Choice>[] } {
      const answers = candidates(office, name), lower = UPPER_FROM_LOWER[stateCode]?.[name];
      if (office === "upper" && lower) {
        const parts = lower.map((key) => best(candidates("lower", key)));
        if (parts.every((part) => part)) answers.push({ tally: add(name, parts.map((part) => part!.tally)), method: "whole_house_districts", borrowed: parts.some((part) => part!.borrowed) });
      }
      return { answer: best(answers), answers };
    },
  };
}

const precinctFiles = new Map<string, string>();
/** Collects which precincts each district's figure was added up from, then writes the state's file. */
class DistrictPrecincts {
  private readonly shares = new Map<PrecinctUnit, Record<PrecinctChamber, PrecinctShare[]>>();
  constructor(private readonly stateCode: string, private readonly units: readonly PrecinctUnit[]) {}
  add(chamber: PrecinctChamber, district: string, tally: DistrictTally<keyof SideVotes>, raceOf: (unit: PrecinctUnit) => SideVotes | undefined): void {
    const parts = new Map<PrecinctUnit, SideVotes>();
    for (const { unit, votes } of tally.precincts) { const sum = parts.get(unit) ?? { democratic: 0, republican: 0, other: 0 }; for (const side of ["democratic", "republican", "other"] as const) sum[side] += votes[side]; parts.set(unit, sum); }
    const races = [...parts.keys()].map(raceOf), cast = races.reduce((sum, race) => sum + (race ? sideTotal(race) : 0), 0);
    // Voters choose two members in some districts, so the race then counts votes and not voters.
    const single = cast > 0 && cast <= 1.15 * tallyTotal(tally), counties = [...parts.keys()].map((unit) => unit.county), partyMissing = countiesWithoutParties(counties, races);
    [...parts].forEach(([unit, votes], index) => {
      const whole = (["democratic", "republican", "other"] as const).every((side) => Math.abs(votes[side] - unit.president[side]) < 0.5), race = races[index];
      if (sideTotal(votes) < 0.5) return;
      let mine = this.shares.get(unit);
      if (!mine) this.shares.set(unit, (mine = { lower: [], upper: [], house: [] }));
      mine[chamber].push({ district, president: whole ? null : votes, race: single && race && !partyMissing.has(unit.county) ? race : null });
    });
  }
  text(): string {
    const byCounty = new Map<string, number[]>();
    for (const unit of this.units) if (sideTotal(unit.president) > 0) byCounty.set(unit.county, [...(byCounty.get(unit.county) ?? []), sideTotal(unit.president)]);
    const usual = new Map([...byCounty].map(([county, list]) => [county, list.sort((left, right) => left - right)[Math.floor(list.length / 2)]!]));
    const records = [...this.shares].map(([unit, shares]): PrecinctRecord => {
      const cast = sideTotal(unit.president), central = isCentralName(unit.precinct, this.stateCode) || cast >= COUNT_AT_LEAST && cast >= COUNT_TIMES_USUAL * usual.get(unit.county)!;
      return { county: unit.county, place: unit.jurisdiction, precinct: unit.precinct, central, president: unit.president, shares };
    });
    const all = this.units.reduce((sum, unit) => sum + sideTotal(unit.president), 0), listed = records.reduce((sum, row) => sum + sideTotal(row.president), 0), central = records.filter((row) => row.central).reduce((sum, row) => sum + sideTotal(row.president), 0);
    console.log(`  precincts: ${records.length} listed with ${round((100 * listed) / all, 1)}% of the file's votes, ${round((100 * central) / Math.max(listed, 1), 1)}% of them counted centrally; largest others ${records.filter((row) => !row.central).sort((left, right) => sideTotal(right.president) - sideTotal(left.president)).slice(0, 3).map((row) => `${row.place}/${row.precinct}=${sideTotal(row.president)}`).join(", ")}`);
    return precinctsText(records);
  }
}

async function state(stateCode: string): Promise<void> {
  const asked = PRECINCT_FILE_QUESTIONS.filter((question) => question.stateCode === stateCode), asked2022 = asked.some((question) => question.year === 2022);
  const collect = async (id: string, year: 2022 | 2024, collectors: readonly PrecinctCollector[]): Promise<void> => { for await (const row of precinctRows(root, lock, id, stateCode, year)) for (const collector of collectors) collector.add(row); };
  const own2024 = new PrecinctCollector(sameFileUnit), named2024 = new PrecinctCollector(crossYearUnit), own2022 = new PrecinctCollector(sameFileUnit), named2022 = new PrecinctCollector(crossYearUnit);
  await collect(source2024(stateCode), 2024, asked2022 ? [own2024, named2024] : [own2024]);
  await collect(source2022(stateCode), 2022, asked2022 ? [own2022, named2022] : [named2022]);
  const units = own2024.units();

  // A county file that repeats or drops precincts would tilt every district it touches.
  const byCounty = new Map<string, number>(), total = { democratic: 0, republican: 0, other: 0 };
  for (const unit of units.values()) {
    byCounty.set(unit.county, (byCounty.get(unit.county) ?? 0) + sideTotal(unit.president));
    for (const side of ["democratic", "republican", "other"] as const) total[side] += unit.president[side];
  }
  // Election-office counts of ballots cast are missing city offices in a few states, so a county is
  // doubted only when the statewide vote is off too, by enough for that county to explain it.
  const official = clerk.get(stateCode)!, gap = total.democratic + total.republican - official.democraticVotes - official.republicanVotes;
  const reconciles = Math.abs(total.democratic / official.democraticVotes - 1) <= 0.003 && Math.abs(total.republican / official.republicanVotes - 1) <= 0.003;
  const bad = new Set<string>();
  for (const [county, votes] of byCounty) {
    const cast = ballots.get(county) ?? votes, ratio = votes / cast;
    if ((ratio > 1.3 || ratio < 0.9) && (!reconciles || (votes - cast) / gap > 0.6 && (votes - cast) / gap < 2)) { bad.add(county); unreliable.push({ countyFips: county, stateCode, presidentialVotesPerBallotCast: round(ratio, 2) }); }
  }
  const touches = (counties: ReadonlySet<string>) => (tally: DistrictTally<string>): boolean => [...tally.counties].reduce((sum, [county, votes]) => sum + (counties.has(county) ? votes : 0), 0) > 0.02 * tallyTotal(tally), touchesBad = touches(bad);

  const year2024 = placeYear(stateCode, units, named2022.units(), "president", "us_house");
  const houseLabel = (district: string): string => published.has(`${stateCode}-AL`) ? `${stateCode}-AL` : `${stateCode}-${district.padStart(2, "0")}`;
  for (const [district, tally] of tallyPresident(year2024.now.us_house)) {
    const label = houseLabel(district), answer = published.get(label);
    if (!answer || touchesBad(tally)) continue;
    // Only districts the file covers: a missing county is a gap in the file, not an error of the method.
    if (Math.abs(tallyTotal(tally) / answer.total - 1) > 0.05) { console.log(`  ${label} covers ${round(tallyTotal(tally) / answer.total * 100, 1)}% of the published vote; left out of the check`); continue; }
    houseErrors.push({ label, share: splitOf(tally), error: presidentMargin(tally) - ((answer.harris - answer.trump) / answer.total) * 100 });
  }

  const lists = new DistrictPrecincts(stateCode, [...units.values()]);
  for (const [district, tally] of tallyPresident(year2024.now.us_house)) {
    if (touchesBad(tally) || splitOf(tally) > ESTIMATE_SPLIT || unplacedOf(tally) > ESTIMATE_UNPLACED || !published.has(houseLabel(district))) continue;
    lists.add("house", houseLabel(district), tally, (unit) => unit.races.get("us_house")?.get(district));
  }
  const president = solver(stateCode, year2024, tallyPresident, touchesBad), matched = year2024.matchedShare;
  for (const office of ["lower", "upper"] as const) for (const [name, prior] of president.chambers[office].other) {
    const current = president.chambers[office].now.get(name);
    if (current && matched >= 0.9 && splitOf(current) <= 0.05 && splitOf(prior) <= MEASURED_SPLIT && !touchesBad(current)) earlierErrors.push({ label: `${stateCode} ${office} ${name}`, share: unplacedOf(prior), error: presidentMargin(prior) - presidentMargin(current) });
  }

  const lines: string[] = [], mine = [...districts].filter(([, item]) => item.stateCode === stateCode), sourcesOf = (year: 2022 | 2024, borrowed: boolean): string[] => borrowed ? [source2024(stateCode), source2022(stateCode)] : [year === 2024 ? source2024(stateCode) : source2022(stateCode)];
  for (const [id, district] of mine) {
    const key = { stateCode, chamber: district.chamber, districtKey: district.districtKey };
    if (LINES_CHANGED_AFTER_2024.has(id)) { withheld.push({ ...key, reason: "lines_changed_after_2024" }); continue; }
    if (stateCode === "DC") { withheld.push({ ...key, reason: /^\d$/.test(district.districtKey) || district.districtKey.startsWith("ward") ? "no_district_in_precinct_files" : "elected_at_large" }); continue; }
    const { answer, answers } = president.solve(district.chamber === "lower" ? "lower" : "upper", district.name);
    if (!answer) {
      withheld.push({ ...key, reason: answers.length === 0 ? "no_district_in_precinct_files" : answers.some((item) => touchesBad(item.tally)) ? "county_file_unreliable" : answers.every((item) => unplacedOf(item.tally) > ESTIMATE_UNPLACED) ? "too_many_unplaced_precincts" : "too_many_split_precincts" });
      lines.push(`${district.chamber[0]}${district.districtKey}:${withheld.at(-1)!.reason.slice(0, 22)}`);
      continue;
    }
    lists.add(district.chamber === "lower" ? "lower" : "upper", district.districtKey, answer.tally, (unit) => answer.method === "precincts_2024" ? unit.races.get(district.chamber === "lower" ? "lower" : "upper")?.get(answer.tally.district) : undefined);
    const tally = answer.tally, votes = { harrisVotes: Math.round(tally.votes.democratic), trumpVotes: Math.round(tally.votes.republican), otherVotes: Math.round(tally.votes.other) };
    rows.push({ ...key, ...votes, democraticMarginPercentagePoints: round(presidentMargin(tally), 1), splitShare: round(splitOf(tally), 3), unplacedShare: round(unplacedOf(tally), 3), method: answer.method, quality: president.measured(answer) ? "measured" : "estimate", sourceIds: sourcesOf(2024, answer.borrowed) });
  }
  const done = rows.filter((row) => row.stateCode === stateCode);
  console.log(`${stateCode} ${done.filter((row) => row.quality === "measured").length} measured, ${done.filter((row) => row.quality === "estimate").length} estimated, ${withheld.filter((row) => row.stateCode === stateCode).length} withheld; vote vs Clerk ${round((sideTotal(total) / official.totalVotes - 1) * 100, 2)}%; 2022 names match ${round(matched * 100, 1)}%${year2024.usable ? "" : " (not used)"}${bad.size ? `; unreliable counties ${[...bad].join(",")}` : ""}`);
  if (only) console.log(lines.join(" "));
  if (stateCode !== "DC") precinctFiles.set(stateCode, lists.text());
  if (asked.length === 0) return;

  const units2022 = asked2022 ? own2022.units() : new Map<string, PrecinctUnit>(), year2022 = asked2022 ? placeYear(stateCode, units2022, named2024.units(), "us_house", "president") : null;
  for (const question of asked) {
    const year = question.year === 2024 ? year2024 : year2022!, precincts = question.year === 2024 ? units : units2022;
    const statewide = { yes: 0, no: 0 }, counties = new Map<string, number>();
    for (const unit of precincts.values()) {
      const votes = unit.questions.get(question.id);
      if (!votes) continue;
      statewide.yes += votes.yes; statewide.no += votes.no;
      counties.set(unit.county, (counties.get(unit.county) ?? 0) + votes.yes + votes.no);
    }
    const share = (100 * statewide.yes) / (statewide.yes + statewide.no);
    if (!(Math.abs(share - question.statewideYes) <= 0.3)) fail(`QUESTION_TOTAL:${question.id}:${round(share, 2)}:${question.statewideYes}`);
    // A county whose question votes are far out of line with its ballots has missing or repeated precincts.
    const cast = new Map(ballotRows.filter((row) => row.cycleYear === question.year && row.ballotsCast).map((row) => [row.countyFips, row.ballotsCast!]));
    const usual = (statewide.yes + statewide.no) / [...counties.keys()].reduce((sum, county) => sum + (cast.get(county) ?? 0), 0);
    const doubted = new Set([...counties].filter(([county, votes]) => { const ratio = votes / (cast.get(county) ?? NaN) / usual; return question.year === 2024 && bad.has(county) || ratio < 0.7 || ratio > 1.4; }).map(([county]) => county));
    const tallies = (placed: PlacedPrecincts) => tallyQuestion(placed, question.id), answers = solver(stateCode, year, tallies, touches(doubted)), found: DistrictQuestionRow[] = [];
    let borrowed = false;
    const keep = (chamber: DistrictQuestionRow["chamber"], district: string, tally: DistrictTally<"yes" | "no">, method: DistrictPresidentialMethod, quality: DistrictQuestionRow["quality"]): void => { found.push({ chamber, district, yes: Math.round(tally.votes.yes), no: Math.round(tally.votes.no), method, quality }); };
    for (const [id, district] of mine) {
      const office = district.chamber === "lower" ? "lower" : "upper";
      if (LINES_CHANGED_AFTER_2024.has(id) || question.year === 2022 && (REDRAWN_BETWEEN_2022_AND_2024[office] ?? []).includes(stateCode)) continue;
      const { answer } = answers.solve(office, district.name);
      if (!answer) continue;
      borrowed ||= answer.borrowed;
      const method = question.year === 2024 ? answer.method : answer.method === "precincts_2024" ? "precincts_2022_districts" : answer.method === "precincts_2022_districts" ? "precincts_2024" : answer.method;
      keep(district.chamber, district.districtKey, answer.tally, method, answers.measured(answer) ? "measured" : "estimate");
    }
    for (const [district, tally] of tallies(year.now.us_house)) {
      if (touches(doubted)(tally) || splitOf(tally) > ESTIMATE_SPLIT || unplacedOf(tally) > ESTIMATE_UNPLACED || !published.has(houseLabel(district))) continue;
      keep("house", houseLabel(district), tally, question.year === 2024 ? "precincts_2024" : "precincts_2022_districts", splitOf(tally) <= MEASURED_SPLIT && unplacedOf(tally) <= MEASURED_UNPLACED ? "measured" : "estimate");
    }
    found.sort((left, right) => left.chamber.localeCompare(right.chamber) || left.district.localeCompare(right.district, "en", { numeric: true }));
    questions.push({ id: question.id, sourceIds: sourcesOf(question.year, borrowed), statewide: { yes: Math.round(statewide.yes), no: Math.round(statewide.no) }, rows: found });
    console.log(`  ${question.id}: ${round(share, 2)}% yes (published ${question.statewideYes}); ${found.filter((row) => row.chamber !== "house").length} of ${mine.length} legislative districts, ${found.filter((row) => row.chamber === "house").length} House districts${doubted.size ? `; doubted counties ${[...doubted].join(",")}` : ""}`);
  }
}

async function main(): Promise<void> {
  const states = [...new Set(roster.rows.map((row) => row.stateCode))].sort().filter((code) => !only || code === only);
  for (const code of states) await state(code);
  const band = (list: typeof houseErrors) => (limit: number): MethodCheck => {
    const errors = list.filter((row) => row.share <= limit).map((row) => Math.abs(row.error)).sort((left, right) => left - right);
    return { shareAtMost: limit, districts: errors.length, meanAbsoluteError: round(errors.reduce((sum, value) => sum + value, 0) / Math.max(errors.length, 1), 2), ninetyFifthPercentile: round(errors[Math.floor(errors.length * 0.95)] ?? 0, 2), largest: round(errors.at(-1) ?? 0, 2) };
  };
  const worst = (list: typeof houseErrors, limit: number): string => list.filter((row) => row.share <= limit).sort((left, right) => Math.abs(right.error) - Math.abs(left.error)).slice(0, 14).map((row) => `${row.label} ${round(row.error, 2)} (${round(row.share * 100, 1)}%)`).join("; ");
  const houseCheck = [MEASURED_SPLIT, ESTIMATE_SPLIT].map(band(houseErrors)), earlierDistrictCheck = [MEASURED_UNPLACED, ESTIMATE_UNPLACED].map(band(earlierErrors));
  console.log(JSON.stringify(houseCheck), worst(houseErrors, MEASURED_SPLIT));
  console.log(JSON.stringify(earlierDistrictCheck), worst(earlierErrors, MEASURED_UNPLACED));
  if (only) return;
  // A state's own count by district replaces the figure placed from precincts, and first tests it.
  const officialErrors: typeof houseErrors = [], officialParents = new Set<string>();
  for (const counted of parseOfficialDistrictPresidential(root, lock)) {
    const same = (row: { stateCode: string; chamber: string; districtKey: string }): boolean => row.stateCode === counted.stateCode && row.chamber === counted.chamber && row.districtKey === counted.districtKey;
    const placed = rows.findIndex(same), gap = withheld.findIndex(same);
    if (placed < 0 && gap < 0) continue;
    const { harrisVotes, trumpVotes, totalVotes } = counted, margin = round((100 * (harrisVotes - trumpVotes)) / totalVotes, 1);
    if (placed >= 0) officialErrors.push({ share: rows[placed]!.splitShare, error: rows[placed]!.democraticMarginPercentagePoints - (100 * (harrisVotes - trumpVotes)) / totalVotes, label: `${counted.stateCode} ${counted.chamber} ${counted.districtKey}` });
    const row: StateDistrictPresidentialRow = { stateCode: counted.stateCode, chamber: counted.chamber, districtKey: counted.districtKey, harrisVotes, trumpVotes, otherVotes: totalVotes - harrisVotes - trumpVotes, democraticMarginPercentagePoints: margin, splitShare: counted.splitShare, unplacedShare: 0, method: "official_count", quality: "official", sourceIds: counted.sourceIds };
    if (placed >= 0) rows[placed] = row; else { withheld.splice(gap, 1); rows.push(row); }
    for (const id of counted.sourceIds) officialParents.add(id);
  }
  const officialCheck = [MEASURED_SPLIT, ESTIMATE_SPLIT].map(band(officialErrors));
  console.log(JSON.stringify(officialCheck), worst(officialErrors, ESTIMATE_SPLIT));
  const order = (left: { stateCode: string; chamber: string; districtKey: string }, right: typeof left): number => left.stateCode.localeCompare(right.stateCode) || left.chamber.localeCompare(right.chamber) || left.districtKey.localeCompare(right.districtKey, "en", { numeric: true });
  rows.sort(order); withheld.sort(order);
  if (rows.length + withheld.length !== districts.size) fail(`DISTRICTS_UNACCOUNTED:${rows.length + withheld.length}:${districts.size}`);
  if (houseCheck[0]!.districts < 300 || houseCheck[0]!.meanAbsoluteError > 0.2 || earlierDistrictCheck[0]!.meanAbsoluteError > 0.5) fail("HOUSE_CHECK");
  if (officialCheck[0]!.districts < 250 || officialCheck[0]!.meanAbsoluteError > 0.2) fail("OFFICIAL_CHECK");
  const parentIds = [...new Set([...states.flatMap((code) => [source2024(code), source2022(code)]), ...officialParents])].concat(CD_SOURCE, COUNTY_BALLOTS, STATEWIDE_PRESIDENTIAL_2024.id, STATE_LEGISLATIVE_ROSTER.id);
  for (const id of parentIds) if (!findSourceLockEntry(lock, id)) fail(`PARENT_MISSING:${id}`);
  const unsigned = {
    schema: "state-district-presidential-2024-v1" as const, version: 1 as const, sourceIds: parentIds,
    methodology: { election: "2024-11-05" as const, marginDefinition: "harris_minus_trump_share_of_all_presidential_votes" as const, splitPrecincts: "each_candidates_votes_follow_that_partys_legislative_votes" as const, measuredSplitShareAtMost: MEASURED_SPLIT, estimateSplitShareAtMost: ESTIMATE_SPLIT, measuredUnplacedShareAtMost: MEASURED_UNPLACED, estimateUnplacedShareAtMost: ESTIMATE_UNPLACED },
    houseCheck, earlierDistrictCheck, officialCheck, unreliableCounties: unreliable, rows, withheld,
    summary: { districts: districts.size, official: rows.filter((row) => row.quality === "official").length, measured: rows.filter((row) => row.quality === "measured").length, estimates: rows.filter((row) => row.quality === "estimate").length, withheld: withheld.length, harrisDistricts: rows.filter((row) => row.harrisVotes > row.trumpVotes).length, trumpDistricts: rows.filter((row) => row.trumpVotes > row.harrisVotes).length },
    rowSetSha256: rowSetDigest(rows),
  };
  const value: StateDistrictPresidential2024 = { ...unsigned, packageSha256: hash(PACKAGE_DOMAIN, unsigned) };
  questions.sort((left, right) => left.id.localeCompare(right.id));
  const questionRows = questions.flatMap((question) => question.rows.map((row) => ({ ...row, stateCode: question.id.slice(0, 2) }))), distinct = (house: boolean): number => new Set(questionRows.filter((row) => (row.chamber === "house") === house).map((row) => `${row.stateCode}|${row.chamber}|${row.district}`)).size;
  const questionParents = [...new Set(questions.flatMap((question) => question.sourceIds)), CD_SOURCE, COUNTY_BALLOTS, STATE_LEGISLATIVE_ROSTER.id].sort();
  const unsignedQuestions = {
    schema: "district-question-votes-v1" as const, version: 1 as const, sourceIds: questionParents, questions,
    summary: { questions: questions.length, states: new Set(questionRows.map((row) => row.stateCode)).size, stateDistricts: distinct(false), houseDistricts: distinct(true), rows: questionRows.length },
    rowSetSha256: questionSetDigest(questions),
  };
  const questionValue: DistrictQuestionVotes = { ...unsignedQuestions, packageSha256: hash(QUESTION_PACKAGE_DOMAIN, unsignedQuestions) };
  console.log(value.summary, value.packageSha256, questionValue.summary, questionValue.packageSha256);
  const packed = [
    ...([[STATE_DISTRICT_PRESIDENTIAL_2024, value, parentIds], [DISTRICT_QUESTION_VOTES, questionValue, questionParents]] as const).map(([artifact, content, parents]) => ({ artifact, bytes: Buffer.from(`${JSON.stringify(content)}\n`), parents })),
    ...[...precinctFiles].map(([code, text]) => ({ artifact: { id: DISTRICT_PRECINCTS.id(code), path: DISTRICT_PRECINCTS.path(code), url: `urn:dsa-seats:district-precincts-2024:${code.toLowerCase()}` }, bytes: gzipSync(text, { level: 9 }), parents: [source2024(code), source2022(code), STATE_LEGISLATIVE_ROSTER.id] })),
  ];
  mkdirSync(join(root, DISTRICT_PRECINCTS.directory), { recursive: true });
  for (const { artifact, bytes, parents } of packed) {
    const path = join(root, artifact.path);
    if (process.argv.includes("--check")) { if (!bytes.equals(readFileSync(path))) fail(`CHECK_MISMATCH:${artifact.id}`); continue; }
    writeFileSync(path, bytes);
    // Read again: the run takes minutes, and another package may have been pinned meanwhile.
    writeSourceLock(upsertSourceLockEntry(readSourceLock(root), derivedArtifactEntry({ id: artifact.id, url: artifact.url, retainedPath: artifact.path, bytes, kind: "derived_artifact", parentIds: parents })), root);
  }
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
