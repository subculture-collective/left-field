import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { PRECINCT_FILE_QUESTIONS } from "@/rapid-acquisition/ballot-questions";
import { byCountingArea, countingArea, coverageOf, crowdedCounties, districtCounties, type Coverage, type DistrictCounties } from "@/rapid-acquisition/district-counties";
import { dividedPrecinctsText, sumByDistrict, type DividedPrecinct } from "@/rapid-acquisition/divided-precincts";
import { linesChangedAfter2024, LINES_MOVED, movedShare } from "@/rapid-acquisition/district-line-changes";
import { COUNT_AT_LEAST, COUNT_TIMES_USUAL, countiesWithoutParties, DISTRICT_PRECINCTS, isCentralName, precinctsText, type PrecinctChamber, type PrecinctRecord, type PrecinctShare } from "@/rapid-acquisition/district-precincts";
import { DISTRICT_QUESTION_VOTES, QUESTION_PACKAGE_DOMAIN, questionSetDigest, type DistrictQuestionRow, type DistrictQuestionVotes, type QuestionResult } from "@/rapid-acquisition/district-question-votes";
import { DISTRICT_AREAS, readDistrictAreas } from "@/rapid-acquisition/district-areas";
import { DISTRICT_PROFILES, readDistrictProfiles } from "@/rapid-acquisition/district-profiles";
import { parseDistrictSheet } from "@/rapid-acquisition/house-district-presidential-2026-lines";
import { derivedArtifactEntry, findSourceLockEntry, readRetainedSource, readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { LOUISIANA_PRECINCT_VOTES, readLouisianaParishes, withEarlyVotes } from "@/rapid-acquisition/louisiana-early-votes";
import { MISSISSIPPI_2027_PRECINCTS, readMississippiPrecincts } from "@/rapid-acquisition/mississippi-2027-districts";
import { parseOfficialDistrictPresidential } from "@/rapid-acquisition/official-district-presidential-2024";
import { countyLetters, extractRows, PRECINCT_EXTRACTS, readExtract, type PrecinctExtract } from "@/rapid-acquisition/precinct-extracts";
import { precinctMatcher, unitName } from "@/rapid-acquisition/precinct-matching";
import { precinctRows } from "@/rapid-acquisition/precinct-returns";
import { countOnce, dropWrongRaces, placeByHouseDistrictName, placeJointTowns, placeTownRaces } from "@/rapid-acquisition/precinct-town-races";
import { crossYearUnit, districtName, marginOf, placePrecincts, PrecinctCollector, sameFileUnit, sideTotal, tallyPresident, tallyQuestion, tallyTotal, type DistrictTally, type PlacedPrecincts, type PrecinctOffice, type PrecinctUnit, type SideVotes, type Turnout } from "@/rapid-acquisition/precinct-vote-allocation";
import { hash } from "@/rapid-acquisition/shared";
import { COVERAGE, ESTIMATE_MIXED, ESTIMATE_UNPLACED, MEASURED_MIXED, MEASURED_UNPLACED, MOVED_TOO_FAR, PACKAGE_DOMAIN, rowSetDigest, SAME_LINES, STATE_DISTRICT_PRESIDENTIAL_2024, UPPER_FROM_LOWER, type DistrictPresidentialMethod, type MethodCheck, type StateDistrictPresidential2024, type StateDistrictPresidentialRow, type WithheldDistrict } from "@/rapid-acquisition/state-district-presidential-2024";
import { readStateLegislativeRoster, STATE_LEGISLATIVE_ROSTER, type StateChamber } from "@/rapid-acquisition/state-legislative-roster";
import { readStatewidePresidential2024Pinned, STATEWIDE_PRESIDENTIAL_2024 } from "@/rapid-acquisition/statewide-presidential-2024";

/**
 * Builds three packages from the retained precinct returns: the 2024
 * presidential vote by state legislative district, the vote on statewide
 * ballot questions by legislative and US House district, and each district's
 * list of precincts. Takes about eleven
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
const seatCounties = districtCounties(readDistrictAreas(root, lock), readDistrictProfiles(root, lock), roster.rows);
const clerk = new Map(readStatewidePresidential2024Pinned(root, lock).rows.map((row) => [row.stateCode, row]));
const published = parseDistrictSheet(readRetainedSource(lock, CD_SOURCE, root).bytes.toString("utf8"));
const ballotRows = (JSON.parse(readRetainedSource(lock, COUNTY_BALLOTS, root).bytes.toString("utf8")) as { rows: { countyFips: string; stateCode: string; countyName: string; cycleYear: number; ballotsCast: number | null }[] }).rows;
const ballots = new Map(ballotRows.filter((row) => row.cycleYear === 2024 && row.ballotsCast).map((row) => [row.countyFips, row.ballotsCast!]));

type Chamber = "lower" | "upper";
const officeOf = (chamber: StateChamber): Chamber => chamber === "lower" ? "lower" : "upper";
/** Another election's ballots, for precincts the file at hand has no race for. */
type OtherElection = Readonly<{ units: ReadonlyMap<string, PrecinctUnit>; turnout: Turnout; method: DistrictPresidentialMethod; year: number; sourceId: string; /** How many of a district's people have moved out of it, or into it, since. */ moved: (office: Chamber, district: string) => number; /** The only districts to read from it, on that election's lines, where some counties are missing. */ only?: ReadonlySet<string> }>;
type PlacedChambers = Readonly<Record<Chamber, PlacedPrecincts | null>>;
/** `placed` puts every precinct where it voted in the other election; `filled` only those with no race of their own. */
type PlacedOther = Readonly<{ election: OtherElection; placed: PlacedChambers; filled: PlacedChambers; matchedShare: number; /** The same, by county. */ matchedIn: ReadonlyMap<string, number>; /** Where a precinct voted in the other election. */ theirs: (office: Chamber, unit: PrecinctUnit) => PrecinctUnit | undefined }>;
/** Precincts with no race of their own, each placed by the first of several elections that has it. */
type Layered = Readonly<{ filled: PlacedChambers; from: Readonly<Record<Chamber, ReadonlyMap<PrecinctUnit, PlacedOther>>> }>;
type Answer<Choice extends string> = Readonly<{ tally: DistrictTally<Choice>; method: DistrictPresidentialMethod; other: readonly PlacedOther[]; /** The share of its votes placed by another election. */ borrowed: number; /** In the counties of those votes, the share of voters whose precinct was found in the other election. */ matched: number; /** The share that could be a neighboring district's. */ mixed: number }>;
/** One election's precincts placed by their own ballots (`now`), and by other elections' where the names still match (`others`). */
type PlacedYear = Readonly<{ now: Readonly<Record<Chamber | "us_house", PlacedPrecincts>>; others: readonly PlacedOther[]; layered: Layered | null }>;
const rows: StateDistrictPresidentialRow[] = [], withheld: WithheldDistrict[] = [], houseErrors: { share: number; error: number; label: string }[] = [], earlierErrors: typeof houseErrors = [], unreliable: StateDistrictPresidential2024["unreliableCounties"][number][] = [], officialErrors: typeof houseErrors = [], questions: QuestionResult[] = [];
const round = (value: number, places: number): number => Math.round(value * 10 ** places) / 10 ** places;
const mixedOf = (tally: DistrictTally<string>): number => tallyTotal(tally) > 0 ? tally.mixedVotes / tallyTotal(tally) : 1;
const unplacedOf = (tally: DistrictTally<string>): number => tally.unplacedVotes / (tally.unplacedVotes + tallyTotal(tally));
const presidentMargin = (tally: DistrictTally<"democratic" | "republican" | "other">): number => marginOf(tally.votes);
const add = <Choice extends string>(district: string, parts: readonly DistrictTally<Choice>[]): DistrictTally<Choice> => {
  const counties = new Map<string, number>(), votes = Object.fromEntries(Object.keys(parts[0]!.votes).map((choice) => [choice, parts.reduce((sum, part) => sum + part.votes[choice as Choice], 0)])) as Record<Choice, number>;
  for (const part of parts) for (const [county, count] of part.counties) counties.set(county, (counties.get(county) ?? 0) + count);
  return { district, votes, mixedVotes: parts.reduce((sum, part) => sum + part.mixedVotes, 0), unplacedVotes: parts.reduce((sum, part) => sum + part.unplacedVotes, 0), counties, precincts: parts.flatMap((part) => part.precincts) };
};

const votesOf = (unit: PrecinctUnit, of: PrecinctOffice): number => of === "president" ? sideTotal(unit.president) : [...(unit.offices.get(of)?.values() ?? [])].reduce((sum, side) => sum + sideTotal(side), 0);
const votesByCounty = (units: Iterable<PrecinctUnit>, turnout: Turnout): Map<string, number> => { const out = new Map<string, number>(); for (const unit of units) out.set(unit.county, (out.get(unit.county) ?? 0) + votesOf(unit, turnout)); return out; };

/** Places one election's precincts. Another election's file can help only if it covers the county and its precincts can be told apart by name. */
function placeYear(stateCode: string, units: ReadonlyMap<string, PrecinctUnit>, others: readonly OtherElection[], turnout: Turnout): PlacedYear {
  const direct = (office: PrecinctOffice): PlacedPrecincts => placePrecincts(units.values(), { office, turnout, districtsFor: (unit) => unit, overlapping: stateCode === "NH" && office === "lower" });
  const placed = others.map((election) => placeByOther(stateCode, units, election, turnout));
  return { now: { lower: direct("lower"), upper: direct("upper"), us_house: direct("us_house") }, others: placed, layered: layer(stateCode, units, placed, turnout) };
}

function layer(stateCode: string, units: ReadonlyMap<string, PrecinctUnit>, others: readonly PlacedOther[], turnout: Turnout): Layered | null {
  // The same election's returns from another publisher come before other years'.
  const usable = others.filter((other) => !other.election.only).sort((left, right) => Number(right.election.year === 2024) - Number(left.election.year === 2024));
  if (usable.length < 2) return null;
  const turnouts = new Map<PrecinctUnit, Turnout>(), from = { lower: new Map<PrecinctUnit, PlacedOther>(), upper: new Map<PrecinctUnit, PlacedOther>() };
  const fill = (office: Chamber): PlacedPrecincts | null => stateCode === "NH" && office === "lower" ? null : placePrecincts(units.values(), {
    office, turnout: (source) => turnouts.get(source) ?? turnout,
    districtsFor: (unit) => {
      if (unit.offices.has(office)) return unit;
      const found = usable.flatMap((other) => { const source = other.theirs(office, unit); return source ? [{ other, source }] : []; }), first = found.find(({ source }) => source.offices.has(office)) ?? found[0];
      if (first) { turnouts.set(first.source, first.other.election.turnout); from[office].set(unit, first.other); }
      return first?.source;
    },
  });
  return { filled: { lower: fill("lower"), upper: fill("upper") }, from };
}

function placeByOther(stateCode: string, units: ReadonlyMap<string, PrecinctUnit>, election: OtherElection, turnout: Turnout): PlacedOther {
  const ours = new Set(units.values()), byCounty = new Map<string, PrecinctUnit[]>(), byName = precinctMatcher(stateCode, units.values(), election.units, election.year === 2026), byPlace = stateCode === "MI" ? precinctMatcher(stateCode, units.values(), election.units, true) : () => undefined;
  // A precinct that chose another district's legislator that year has the same name and other voters. In a county with many of those, names prove nothing.
  const agreement = new Map<string, { same: number; other: number }>(), moved = new Set<PrecinctUnit>(), main = (districts: ReadonlyMap<string, SideVotes>): string => [...districts].reduce((most, item) => sideTotal(item[1]) > sideTotal(most[1]) ? item : most)[0];
  for (const unit of units.values()) for (const office of ["lower", "upper"] as const) {
    const then = byName(unit)?.offices.get(office), now = unit.offices.get(office);
    // A count kept for a whole county says nothing about its name.
    if (!then || !now || then.size > 3 || now.size > 3 || election.only || election.moved(office, main(then)) > 0 || election.moved(office, main(now)) > 0) continue;
    const county = agreement.get(unit.county) ?? { same: 0, other: 0 }; agreement.set(unit.county, county);
    if (now.has(main(then)) || then.has(main(now))) county.same += votesOf(unit, turnout); else { county.other += votesOf(unit, turnout); moved.add(unit); }
  }
  const renamed = new Set([...agreement].filter(([, { same, other }]) => other > 0.05 * (same + other)).map(([county]) => county));
  const find = (unit: PrecinctUnit): PrecinctUnit | undefined => renamed.has(unit.county) ? byPlace(unit) : moved.has(unit) ? undefined : byName(unit);
  if (renamed.size || moved.size) console.log(`  ${election.sourceId}: ${moved.size} precincts under an old name; names not used in ${[...renamed].join(",") || "no county"}`);
  for (const unit of election.units.values()) byCounty.set(unit.county, [...(byCounty.get(unit.county) ?? []), unit]);
  let matched = 0, all = 0;
  const matches = new Map<string, { found: number; all: number }>();
  for (const unit of units.values()) {
    const votes = votesOf(unit, turnout), found = find(unit) ? votes : 0, county = matches.get(unit.county) ?? { found: 0, all: 0 };
    all += votes; matched += found; county.all += votes; county.found += found; matches.set(unit.county, county);
  }
  const matchedIn = new Map([...matches].map(([county, sum]) => [county, sum.all > 0 ? sum.found / sum.all : 0]));
  /** Every voter in the county chose the same district that year, so a precinct renamed since then did too. */
  const wholeCounty = (office: PrecinctOffice): Map<string, PrecinctUnit> => {
    const out = new Map<string, PrecinctUnit>();
    for (const [county, list] of byCounty) {
      const names = new Set(list.flatMap((unit) => [...(unit.offices.get(office)?.keys() ?? [])]));
      const everyone = list.reduce((sum, unit) => sum + votesOf(unit, election.turnout), 0), inRace = list.filter((unit) => unit.offices.has(office)).reduce((sum, unit) => sum + votesOf(unit, election.turnout), 0);
      if (names.size === 1 && everyone > 0 && inRace >= 0.98 * everyone) out.set(county, list.find((unit) => unit.offices.has(office))!);
    }
    return out;
  };
  const inWhole = { lower: wholeCounty("lower"), upper: wholeCounty("upper") }, kept = stateCode === "AL" ? PLACES_KEPT : NAMES_KEPT;
  const theirs = (office: Chamber, unit: PrecinctUnit): PrecinctUnit | undefined => {
    const found = (election.only || matchedIn.get(unit.county)! >= kept ? find(unit) : undefined) ?? inWhole[office].get(unit.county);
    return !election.only && [...(found?.offices.get(office)?.keys() ?? [])].some((district) => election.moved(office, district) > MOVED_TOO_FAR) ? undefined : found;
  };
  const borrowed = (office: Chamber, fill: boolean): PlacedPrecincts | null => {
    if (stateCode === "NH" && office === "lower") return null;
    const own = (unit: PrecinctUnit): boolean => fill && unit.offices.has(office);
    return placePrecincts(units.values(), { office, turnout: (source) => ours.has(source) ? turnout : election.turnout, districtsFor: (unit) => own(unit) ? unit : theirs(office, unit) });
  };
  return { election, placed: { lower: borrowed("lower", false), upper: borrowed("upper", false) }, filled: { lower: borrowed("lower", true), upper: borrowed("upper", true) }, matchedShare: matched / all, matchedIn, theirs };
}

/** In a county where fewer voters than this have a precinct of the same name in the other election, names prove nothing. */
const NAMES_KEPT = 0.75;
/** Alabama names its precincts for polling places, which move more often than they are renamed. */
const PLACES_KEPT = 0.4;
type Covered = Coverage & Readonly<{ /** Every precinct in the district's counties has a race of its own for the chamber. */ everyPrecinct: boolean }>;
type Covers = (office: Chamber, name: string, tally: DistrictTally<string>) => Covered | null;
const complete = (coverage: Covered | null): boolean => !coverage || coverage.share >= (coverage.everyPrecinct ? COVERAGE.leastWhereNobodyIsMissing : COVERAGE.least) && coverage.share <= COVERAGE.most && coverage.absent <= ESTIMATE_UNPLACED && coverage.outside <= COVERAGE.outside;

/** The best figure for a district, from every way its precincts can be placed. */
function solver<Choice extends string>(stateCode: string, year: PlacedYear, tallies: (placed: PlacedPrecincts) => Map<string, DistrictTally<Choice>>, touchesBad: (tally: DistrictTally<string>) => boolean, covers: Covers) {
  const of = (office: Chamber) => ({ now: tallies(year.now[office]), others: year.others.flatMap((other) => other.placed[office] ? [{ other, placed: tallies(other.placed[office]), filled: tallies(other.filled[office]!) }] : []) });
  const chambers = { lower: of("lower"), upper: of("upper") }, layers = { lower: year.layered?.filled.lower ? tallies(year.layered.filled.lower) : null, upper: year.layered?.filled.upper ? tallies(year.layered.filled.upper) : null };
  const own = (tally: DistrictTally<Choice>, method: DistrictPresidentialMethod): Answer<Choice> => ({ tally, method, other: [], borrowed: 0, matched: 1, mixed: mixedOf(tally) });
  const withOther = (office: Chamber, tally: DistrictTally<Choice>, other: PlacedOther, all: boolean): Answer<Choice> => {
    const parts = tally.precincts.filter((part) => all || !part.unit.offices.has(office)), votes = parts.reduce((sum, part) => sum + tallyTotal(part), 0), borrowed = votes / tallyTotal(tally);
    const matched = parts.reduce((sum, part) => sum + tallyTotal(part) * other.matchedIn.get(part.unit.county)!, 0) / Math.max(votes, 1);
    return { tally, method: other.election.method, other: [other], borrowed, matched, mixed: mixedOf(tally) + (other.election.only ? 0 : borrowed * other.election.moved(office, tally.district)) };
  };
  const withLayers = (office: Chamber, tally: DistrictTally<Choice>): Answer<Choice> | null => {
    const from = year.layered!.from[office], used = new Map<PlacedOther, number>(), all = tallyTotal(tally); let matched = 0, moved = 0, votes = 0;
    for (const part of tally.precincts) {
      const other = part.unit.offices.has(office) ? undefined : from.get(part.unit), count = tallyTotal(part);
      if (!other) continue;
      votes += count; matched += count * other.matchedIn.get(part.unit.county)!; moved += count * other.election.moved(office, tally.district); used.set(other, (used.get(other) ?? 0) + count);
    }
    const order = [...used].sort((left, right) => right[1] - left[1]).map(([other]) => other);
    return order.length < 2 ? null : { tally, method: order[0]!.election.method, other: order, borrowed: votes / all, matched: matched / votes, mixed: mixedOf(tally) + moved / all };
  };
  const candidates = (office: Chamber, name: string, redrawn: boolean): Answer<Choice>[] => {
    const inFile = stateCode === "ID" && office === "lower" ? name.replace(/[ab]$/, "") : name, out: Answer<Choice>[] = [];
    // For a district redrawn after 2024, only the 2026 election shows who votes in it.
    if (redrawn) { for (const { other, placed } of chambers[office].others) if (placed.has(inFile) && other.election.only?.has(`${office}|${inFile}`)) out.push(withOther(office, placed.get(inFile)!, other, true)); return out; }
    const current = chambers[office].now.get(inFile);
    if (current) out.push(own(current, "precincts_2024"));
    for (const { other, filled } of chambers[office].others) if (!other.election.only && filled.has(inFile)) { const answer = withOther(office, filled.get(inFile)!, other, false); if (answer.borrowed > 0) out.push(answer); }
    const together = layers[office]?.get(inFile), answer = together && withLayers(office, together);
    if (answer) out.push(answer);
    if ((SAME_LINES as readonly string[]).includes(stateCode)) {
      const opposite = office === "lower" ? "upper" : "lower", same = chambers[opposite].now.get(inFile);
      const halves = [`${inFile}a`, `${inFile}b`].map((key) => chambers[opposite].now.get(key));
      if (same) out.push(own(same, "same_lines_other_chamber"));
      else if (office === "upper" && halves.every((half) => half)) out.push(own(add(name, halves as DistrictTally<Choice>[]), "whole_house_districts"));
    }
    return out;
  };
  /** Where many precincts were renamed between the two years, the ones that still match include some redrawn under an old name. */
  const near = (coverage: Covered | null): boolean => !coverage || coverage.missing.length === 0 && coverage.share >= COVERAGE.measured.least && coverage.share <= COVERAGE.measured.most;
  const measured = (office: Chamber, name: string, answer: Answer<Choice>): boolean => near(covers(office, name, answer.tally)) && (answer.borrowed <= 0.2 || answer.matched >= 0.9) && answer.mixed <= MEASURED_MIXED && unplacedOf(answer.tally) <= MEASURED_UNPLACED;
  const best = (office: Chamber, name: string, answers: readonly Answer<Choice>[]): Answer<Choice> | undefined => {
    const sound = answers.filter((answer) => !touchesBad(answer.tally) && complete(covers(office, name, answer.tally)) && answer.mixed <= ESTIMATE_MIXED && unplacedOf(answer.tally) <= ESTIMATE_UNPLACED);
    // A sum with fewer votes than another has precincts missing.
    const most = Math.max(0, ...sound.map((answer) => tallyTotal(answer.tally))), whole = sound.filter((answer) => tallyTotal(answer.tally) >= 0.97 * most);
    return whole.find((answer) => measured(office, name, answer)) ?? [...whole].sort((left, right) => left.mixed + unplacedOf(left.tally) - right.mixed - unplacedOf(right.tally))[0];
  };
  return {
    chambers, measured,
    solve(office: Chamber, name: string, redrawn = false): { answer: Answer<Choice> | undefined; answers: readonly Answer<Choice>[] } {
      const answers = candidates(office, name, redrawn), lower = UPPER_FROM_LOWER[stateCode]?.[name];
      if (office === "upper" && lower && !redrawn) {
        const parts = lower.map((key) => best("lower", key, candidates("lower", key, false)));
        if (parts.every((part) => part)) {
          const tally = add(name, parts.map((part) => part!.tally)), weight = (of: (part: Answer<Choice>) => number): number => parts.reduce((sum, part) => sum + of(part!) * tallyTotal(part!.tally), 0) / tallyTotal(tally);
          answers.push({ tally, method: "whole_house_districts", other: [...new Set(parts.flatMap((part) => part!.other))], borrowed: weight((part) => part.borrowed), matched: Math.min(...parts.map((part) => part!.matched)), mixed: weight((part) => part.mixed) });
        }
      }
      return { answer: best(office, name, answers), answers };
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

/** Michigan's 2026 files miss some counties. These redrawn Senate districts lie wholly in the others: their votes add up to the state's own count. */
const MICHIGAN_2026 = new Set(["4", "5", "7", "13"].map((district) => `upper|${district}`));
const extractUnits = (extract: PrecinctExtract): Map<string, PrecinctUnit> => {
  const collector = new PrecinctCollector(extract.use === "ballots_2024" ? sameFileUnit : unitName(extract.stateCode));
  for (const row of extractRows(readExtract(root, lock, extract), new Map(ballotRows.filter((item) => item.stateCode === extract.stateCode).map((item) => [countyLetters(item.countyName), item.countyFips])))) collector.add(row);
  return collector.units();
};
/** Districts as they were in that election against those of 2024. */
const movedFor = (stateCode: string, year: number) => (office: Chamber, district: string): number => year === 2022 ? movedShare("2022-2024", stateCode, office, district) : year === 2026 ? movedShare("2024-2026", stateCode, office, district) : 0;
const otherElection = (extract: PrecinctExtract): OtherElection => {
  const year = Number(extract.election.slice(0, 4)) as 2022 | 2023 | 2024 | 2026;
  return {
    units: extractUnits(extract), year, sourceId: extract.id, method: year === 2024 ? "precincts_2024" : `precincts_${year}_districts`,
    turnout: year === 2024 ? "president" : "us_house",
    moved: movedFor(extract.stateCode, year),
    ...(extract.stateCode === "MI" && year === 2026 ? { only: MICHIGAN_2026 } : {}),
  };
};

/** Two states' figures are estimates from a table of their own: in Louisiana because its precinct files lack the early votes, in Mississippi because it drew new districts in December 2026. */
const DIVIDED: Readonly<Record<string, Readonly<{ id: string; method: DistrictPresidentialMethod; read: () => DividedPrecinct[] }>>> = {
  LA: { id: LOUISIANA_PRECINCT_VOTES.id, method: "early_votes_spread", read: () => withEarlyVotes(readLouisianaParishes(lock, root)) },
  MS: { id: MISSISSIPPI_2027_PRECINCTS.id, method: "census_blocks_2027_districts", read: () => readMississippiPrecincts(lock, root) },
};
function divided(stateCode: string): void {
  const { id, method, read } = DIVIDED[stateCode]!, precincts = read(), found = { lower: sumByDistrict(precincts, "lower"), upper: sumByDistrict(precincts, "upper") }, official = clerk.get(stateCode)!;
  for (const { stateCode: code, chamber, districtKey } of districts.values()) if (code === stateCode && !found[officeOf(chamber)].has(districtKey)) fail(`DIVIDED_DISTRICT:${stateCode}:${chamber}:${districtKey}`);
  // Every district gets a row, also one whose seat is empty and so not in the roster: its special election has a page.
  for (const chamber of ["lower", "upper"] as const) for (const [districtKey, { votes, mixedVotes }] of found[chamber]) {
    const key = `${stateCode}|${chamber}|${districtKey}`;
    if (!districts.has(key)) districts.set(key, { stateCode, chamber, districtKey, name: districtName(districtKey) });
    rows.push({ stateCode, chamber, districtKey, harrisVotes: Math.round(votes.democratic), trumpVotes: Math.round(votes.republican), otherVotes: Math.round(votes.other), democraticMarginPercentagePoints: round(marginOf(votes), 1), mixedShare: round(mixedVotes / sideTotal(votes), 3), unplacedShare: 0, method, quality: "estimate", sourceIds: [id] });
  }
  for (const chamber of [found.lower, found.upper]) {
    const sum = (side: keyof SideVotes): number => [...chamber.values()].reduce((total, { votes }) => total + votes[side], 0);
    if (Math.abs(sum("democratic") - official.democraticVotes) > 5 || Math.abs(sum("republican") - official.republicanVotes) > 5) fail(`DIVIDED_TOTAL:${stateCode}:${sum("democratic")}:${sum("republican")}`);
  }
  precinctFiles.set(stateCode, dividedPrecinctsText(precincts));
  console.log(`${stateCode} ${rows.filter((row) => row.stateCode === stateCode).length} estimated (${method})`);
}

async function state(stateCode: string): Promise<void> {
  if (stateCode in DIVIDED) return divided(stateCode);
  const asked = PRECINCT_FILE_QUESTIONS.filter((question) => question.stateCode === stateCode), asked2022 = asked.some((question) => question.year === 2022);
  const collect = async (id: string, year: 2022 | 2024, collectors: readonly PrecinctCollector[]): Promise<void> => { for await (const row of precinctRows(root, lock, id, stateCode, year)) for (const collector of collectors) collector.add(row); };
  const own2024 = new PrecinctCollector(sameFileUnit), named2024 = new PrecinctCollector(crossYearUnit), own2022 = new PrecinctCollector(sameFileUnit), named2022 = new PrecinctCollector(crossYearUnit);
  const extracts = PRECINCT_EXTRACTS.filter((extract) => extract.stateCode === stateCode), whole = extracts.find((extract) => extract.use === "ballots_2024"), main2024 = whole?.id ?? source2024(stateCode);
  if (!whole) await collect(main2024, 2024, asked2022 ? [own2024, named2024] : [own2024]);
  await collect(source2022(stateCode), 2022, asked2022 ? [own2022, named2022] : [named2022]);
  const units = whole ? extractUnits(whole) : own2024.units();
  if (stateCode === "IN") countOnce(units);
  if (stateCode === "VT") placeTownRaces(units);
  if (stateCode === "HI") placeByHouseDistrictName(units);
  if (stateCode === "ME") placeJointTowns(units);
  const mine = [...districts].filter(([, item]) => item.stateCode === stateCode), reach = new Map<string, DistrictCounties>();
  for (const [id, { chamber, name }] of mine) { const counties = seatCounties.get(id) ?? (stateCode === "ID" && chamber === "lower" ? seatCounties.get(`ID|upper|${name.replace(/[ab]$/, "")}`) : undefined); if (counties) reach.set(`${officeOf(chamber)}|${name}`, counties).set(`${officeOf(chamber)}|${stateCode === "ID" ? name.replace(/[ab]$/, "") : name}`, counties); }
  const knownCounties = new Set([...reach.values()].flatMap((item) => [...item.counties.keys()]));
  const movedSince = (office: Chamber, district: string, year: number): number => (year === 2026 ? 0 : movedShare("2024-2026", stateCode, office, district)) + (year === 2022 ? movedShare("2022-2024", stateCode, office, district) : 0);
  /** Takes away the races an election's file prints for the wrong voters. */
  const checked = (of: ReadonlyMap<string, PrecinctUnit>, year: number, turnout: Turnout): ReadonlyMap<string, PrecinctUnit> => {
    const dropped = dropWrongRaces(of, (office, district, county) => { const found = reach.get(`${office}|${district}`); return !found || !knownCounties.has(countingArea(county)) || found.counties.has(countingArea(county)) || movedSince(office, district, year) > 0; });
    if (dropped) console.log(`  ${year}: ${dropped} votes in precincts with a race that cannot be theirs`);
    const cast = byCountingArea(votesByCounty(of.values(), turnout));
    for (const office of ["lower", "upper"] as const) {
      if (stateCode === "NH" && office === "lower") continue;
      const found = new Map<string, Map<string, number>>(), redrawn = new Set<string>();
      for (const { unit, district, everyone } of placePrecincts(of.values(), { office, turnout, districtsFor: (unit) => unit }).placements) {
        const counties = found.get(district) ?? new Map<string, number>(), county = countingArea(unit.county);
        found.set(district, counties.set(county, (counties.get(county) ?? 0) + everyone * votesOf(unit, turnout)));
        if (movedSince(office, district, year) > LINES_MOVED || !reach.has(`${office}|${district}`)) redrawn.add(county);
      }
      const crowded = new Map([...crowdedCounties([...found].flatMap(([name, counties]) => { const district = reach.get(`${office}|${name}`); return district ? [{ district, found: counties }] : []; }), cast)].filter(([county]) => !redrawn.has(county) && knownCounties.has(county)));
      for (const unit of of.values()) if (crowded.has(countingArea(unit.county))) for (const races of [unit.offices, unit.races]) races.delete(office);
      if (crowded.size) console.log(`  ${year} ${office}: races not used in ${[...crowded].map(([county, share]) => `${county} (${Math.round(100 * share)}% of its ${Math.round(cast.get(county)!)} votes in districts too small for them)`).join(", ")}`);
    }
    return of;
  };
  checked(units, 2024, "president");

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

  const year2024 = placeYear(stateCode, units, [
    { units: checked(named2022.units(), 2022, "us_house"), turnout: "us_house", method: "precincts_2022_districts", year: 2022, sourceId: source2022(stateCode), moved: movedFor(stateCode, 2022) },
    ...extracts.filter((extract) => extract.use === "other_year").map((extract) => { const election = otherElection(extract); checked(election.units, election.year, election.year === 2024 ? "president" : "us_house"); return election; }),
  ], "president");
  const houseLabel = (district: string): string => published.has(`${stateCode}-AL`) ? `${stateCode}-AL` : `${stateCode}-${district.padStart(2, "0")}`;
  for (const [district, tally] of tallyPresident(year2024.now.us_house)) {
    const label = houseLabel(district), answer = published.get(label);
    if (!answer || touchesBad(tally)) continue;
    // Only districts the file covers: a missing county is a gap in the file, not an error of the method.
    if (Math.abs(tallyTotal(tally) / answer.total - 1) > 0.05) { console.log(`  ${label} covers ${round(tallyTotal(tally) / answer.total * 100, 1)}% of the published vote; left out of the check`); continue; }
    houseErrors.push({ label, share: mixedOf(tally), error: presidentMargin(tally) - ((answer.harris - answer.trump) / answer.total) * 100 });
  }

  // North Carolina's own file puts early votes in the voter's precinct. MIT's pools them by county, which tests the method on votes that are mixed together.
  if (whole) {
    await collect(source2024(stateCode), 2024, [own2024]);
    const pooled = placeYear(stateCode, own2024.units(), [], "president");
    for (const office of ["lower", "upper"] as const) for (const [name, tally] of tallyPresident(pooled.now[office])) {
      const answer = tallyPresident(year2024.now[office]).get(name);
      if (answer && mixedOf(answer) <= MEASURED_MIXED) officialErrors.push({ label: `${stateCode} ${office} ${name}`, share: mixedOf(tally), error: presidentMargin(tally) - presidentMargin(answer) });
    }
  }

  const lists = new DistrictPrecincts(stateCode, [...units.values()]);
  for (const [district, tally] of tallyPresident(year2024.now.us_house)) {
    if (touchesBad(tally) || mixedOf(tally) > ESTIMATE_MIXED || unplacedOf(tally) > ESTIMATE_UNPLACED || !published.has(houseLabel(district))) continue;
    lists.add("house", houseLabel(district), tally, (unit) => unit.races.get("us_house")?.get(district));
  }
  const coversWith = (counted: ReadonlyMap<string, number>, precincts: Iterable<PrecinctUnit>, votesIn: (unit: PrecinctUnit) => number): Covers => {
    // Rhode Island lists the ballots of people who may vote for president only, or for federal offices only, by themselves; no district is missing there.
    const noRace = new Map<string, number>();
    for (const unit of precincts) for (const office of ["lower", "upper"] as const) if (!unit.offices.has(office) && !/ PRESIDENTIAL$|^FEDERAL PRECINCT/i.test(unit.precinct)) { const key = `${office}|${countingArea(unit.county)}`; noRace.set(key, (noRace.get(key) ?? 0) + votesIn(unit)); }
    const cast = byCountingArea(counted), all = [...cast.values()].reduce((sum, votes) => sum + votes, 0);
    // Alaska's file counts by election region, not by borough.
    if ((cast.get("00000") ?? 0) > 0.02 * all) return () => null;
    return (office, name, tally) => {
      const district = reach.get(`${office}|${name}`);
      if (!district) return null;
      const everyPrecinct = tally.precincts.every((part) => part.unit.offices.has(office)) && [...district.counties.keys()].every((county) => (noRace.get(`${office}|${county}`) ?? 0) <= 0.01 * (cast.get(county) ?? 0));
      return { ...coverageOf(district, byCountingArea(tally.counties), cast), everyPrecinct };
    };
  };
  const covers = coversWith(byCounty, units.values(), (unit) => sideTotal(unit.president)), president = solver(stateCode, year2024, tallyPresident, touchesBad, covers);
  for (const office of ["lower", "upper"] as const) for (const { other, placed } of president.chambers[office].others) for (const [name, prior] of placed) {
    const current = president.chambers[office].now.get(name);
    if (other.election.year === 2024 || other.election.moved(office, name) > 0) continue;
    if (current && complete(covers(office, name, current)) && complete(covers(office, name, prior)) && other.matchedShare >= 0.9 && mixedOf(current) <= 0.05 && mixedOf(prior) <= MEASURED_MIXED && !touchesBad(current)) earlierErrors.push({ label: `${stateCode} ${office} ${name}`, share: unplacedOf(prior), error: presidentMargin(prior) - presidentMargin(current) });
  }

  const lines: string[] = [], doubts: string[] = [], sourcesOf = (year: 2022 | 2024, others: readonly PlacedOther[]): string[] => [...new Set([year === 2024 ? main2024 : source2022(stateCode), ...others.map((other) => other.election.sourceId)])];
  for (const [, district] of mine) {
    const key = { stateCode, chamber: district.chamber, districtKey: district.districtKey };
    const office = officeOf(district.chamber), redrawn = linesChangedAfter2024(stateCode, district.chamber, district.name);
    if (redrawn && !year2024.others.some((other) => other.election.only?.has(`${office}|${district.name}`))) { withheld.push({ ...key, reason: "lines_changed_after_2024" }); continue; }
    if (stateCode === "DC") { withheld.push({ ...key, reason: "no_district_in_precinct_files" }); continue; }
    const { answer, answers } = president.solve(office, district.name, redrawn);
    // Two elections that place one district far apart mean its lines moved, or its precincts were renamed.
    const shown = (item: Answer<keyof SideVotes>): string => `${item.method} ${round(presidentMargin(item.tally), 1)} (${Math.round(tallyTotal(item.tally))} votes, mixed ${round(item.mixed, 2)}, unplaced ${round(unplacedOf(item.tally), 2)}, borrowed ${round(item.borrowed, 2)}, ${JSON.stringify(covers(office, district.name, item.tally))})`;
    for (const other of answers) if (answer && complete(covers(office, district.name, other.tally)) && Math.abs(presidentMargin(other.tally) - presidentMargin(answer.tally)) > 1.5 && other.mixed <= MEASURED_MIXED && unplacedOf(other.tally) <= ESTIMATE_UNPLACED) doubts.push(`${stateCode} ${office[0]}${district.districtKey}: ${shown(answer)} against ${shown(other)}`);
    if (!answer && answers.length && !redrawn) doubts.push(`${stateCode} ${office[0]}${district.districtKey} withheld: ${answers.map(shown).join(" ")}`);
    if (!answer) {
      withheld.push({ ...key, reason: redrawn ? "lines_changed_after_2024" : answers.length === 0 ? "no_district_in_precinct_files" : answers.some((item) => touchesBad(item.tally)) ? "county_file_unreliable" : !answers.some((item) => complete(covers(office, district.name, item.tally))) ? "votes_missing_from_precinct_files" : answers.every((item) => unplacedOf(item.tally) > ESTIMATE_UNPLACED) ? "too_many_unplaced_precincts" : "too_many_split_precincts" });
      lines.push(`${district.chamber[0]}${district.districtKey}:${withheld.at(-1)!.reason.slice(0, 22)}`);
      continue;
    }
    lists.add(office, district.districtKey, answer.tally, (unit) => redrawn ? undefined : unit.races.get(office)?.get(answer.tally.district));
    const tally = answer.tally, votes = { harrisVotes: Math.round(tally.votes.democratic), trumpVotes: Math.round(tally.votes.republican), otherVotes: Math.round(tally.votes.other) };
    rows.push({ ...key, ...votes, democraticMarginPercentagePoints: round(presidentMargin(tally), 1), mixedShare: round(answer.mixed, 3), unplacedShare: round(unplacedOf(tally), 3), method: answer.method, quality: president.measured(office, district.name, answer) ? "measured" : "estimate", sourceIds: sourcesOf(2024, answer.other) });
  }
  const done = rows.filter((row) => row.stateCode === stateCode);
  console.log(`${stateCode} ${done.filter((row) => row.quality === "measured").length} measured, ${done.filter((row) => row.quality === "estimate").length} estimated, ${withheld.filter((row) => row.stateCode === stateCode).length} withheld; vote vs Clerk ${round((sideTotal(total) / official.totalVotes - 1) * 100, 2)}%; names match ${year2024.others.map((other) => `${other.election.sourceId.replace(/^openelections-..-|-precinct-extract$/g, "")} ${round(other.matchedShare * 100, 1)}%`).join(", ")}${bad.size ? `; unreliable counties ${[...bad].join(",")}` : ""}`);
  if (only) console.log(lines.join(" "));
  for (const doubt of doubts) console.log(`  ? ${doubt}`);
  if (stateCode !== "DC") precinctFiles.set(stateCode, lists.text());
  if (asked.length === 0) return;

  const units2022 = asked2022 ? checked(own2022.units(), 2022, "us_house") : new Map<string, PrecinctUnit>(), year2022 = asked2022 ? placeYear(stateCode, units2022, [{ units: checked(named2024.units(), 2024, "president"), turnout: "president", method: "precincts_2024", year: 2024, sourceId: source2024(stateCode), moved: movedFor(stateCode, 2022) }], "us_house") : null;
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
    const tallies = (placed: PlacedPrecincts) => tallyQuestion(placed, question.id), answers = solver(stateCode, year, tallies, touches(doubted), coversWith(counties, precincts.values(), (unit) => { const votes = unit.questions.get(question.id); return votes ? votes.yes + votes.no : 0; })), found: DistrictQuestionRow[] = [];
    const used = new Set<PlacedOther>();
    const keep = (chamber: DistrictQuestionRow["chamber"], district: string, tally: DistrictTally<"yes" | "no">, method: DistrictPresidentialMethod, quality: DistrictQuestionRow["quality"]): void => { found.push({ chamber, district, yes: Math.round(tally.votes.yes), no: Math.round(tally.votes.no), method, quality }); };
    for (const [, district] of mine) {
      const office = officeOf(district.chamber);
      if (linesChangedAfter2024(stateCode, district.chamber, district.name) || question.year === 2022 && movedShare("2022-2024", stateCode, district.chamber, district.name) > LINES_MOVED) continue;
      const { answer } = answers.solve(office, district.name);
      if (!answer) continue;
      for (const other of answer.other) used.add(other);
      const method = question.year === 2024 ? answer.method : answer.method === "precincts_2024" ? "precincts_2022_districts" : answer.method === "precincts_2022_districts" ? "precincts_2024" : answer.method;
      keep(district.chamber, district.districtKey, answer.tally, method, answers.measured(office, district.name, answer) ? "measured" : "estimate");
    }
    for (const [district, tally] of tallies(year.now.us_house)) {
      if (touches(doubted)(tally) || mixedOf(tally) > ESTIMATE_MIXED || unplacedOf(tally) > ESTIMATE_UNPLACED || !published.has(houseLabel(district))) continue;
      keep("house", houseLabel(district), tally, question.year === 2024 ? "precincts_2024" : "precincts_2022_districts", mixedOf(tally) <= MEASURED_MIXED && unplacedOf(tally) <= MEASURED_UNPLACED ? "measured" : "estimate");
    }
    found.sort((left, right) => left.chamber.localeCompare(right.chamber) || left.district.localeCompare(right.district, "en", { numeric: true }));
    questions.push({ id: question.id, sourceIds: sourcesOf(question.year, [...used]), statewide: { yes: Math.round(statewide.yes), no: Math.round(statewide.no) }, rows: found });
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
  const houseCheck = [MEASURED_MIXED, ESTIMATE_MIXED].map(band(houseErrors)), earlierDistrictCheck = [MEASURED_UNPLACED, ESTIMATE_UNPLACED].map(band(earlierErrors));
  console.log(JSON.stringify(houseCheck), worst(houseErrors, MEASURED_MIXED));
  console.log(JSON.stringify(earlierDistrictCheck), worst(earlierErrors, MEASURED_UNPLACED));
  if (only) return;
  // A state's own count by district replaces the figure placed from precincts, and first tests it.
  const officialParents = new Set<string>();
  for (const counted of parseOfficialDistrictPresidential(root, lock)) {
    const same = (row: { stateCode: string; chamber: string; districtKey: string }): boolean => row.stateCode === counted.stateCode && row.chamber === counted.chamber && row.districtKey === counted.districtKey;
    const placed = rows.findIndex(same), gap = withheld.findIndex(same);
    if (placed < 0 && gap < 0) continue;
    const { harrisVotes, trumpVotes, totalVotes } = counted, margin = round((100 * (harrisVotes - trumpVotes)) / totalVotes, 1);
    if (placed >= 0) officialErrors.push({ share: rows[placed]!.mixedShare, error: rows[placed]!.democraticMarginPercentagePoints - (100 * (harrisVotes - trumpVotes)) / totalVotes, label: `${counted.stateCode} ${counted.chamber} ${counted.districtKey}` });
    const row: StateDistrictPresidentialRow = { stateCode: counted.stateCode, chamber: counted.chamber, districtKey: counted.districtKey, harrisVotes, trumpVotes, otherVotes: totalVotes - harrisVotes - trumpVotes, democraticMarginPercentagePoints: margin, mixedShare: counted.splitShare, unplacedShare: 0, method: "official_count", quality: "official", sourceIds: counted.sourceIds };
    if (placed >= 0) rows[placed] = row; else { withheld.splice(gap, 1); rows.push(row); }
    for (const id of counted.sourceIds) officialParents.add(id);
  }
  const officialCheck = [MEASURED_MIXED, ESTIMATE_MIXED].map(band(officialErrors));
  console.log(JSON.stringify(officialCheck), worst(officialErrors, ESTIMATE_MIXED));
  const order = (left: { stateCode: string; chamber: string; districtKey: string }, right: typeof left): number => left.stateCode.localeCompare(right.stateCode) || left.chamber.localeCompare(right.chamber) || left.districtKey.localeCompare(right.districtKey, "en", { numeric: true });
  rows.sort(order); withheld.sort(order);
  if (rows.length + withheld.length !== districts.size) fail(`DISTRICTS_UNACCOUNTED:${rows.length + withheld.length}:${districts.size}`);
  if (houseCheck[0]!.districts < 300 || houseCheck[0]!.meanAbsoluteError > 0.2 || earlierDistrictCheck[0]!.meanAbsoluteError > 0.5) fail("HOUSE_CHECK");
  if (officialCheck[0]!.districts < 250 || officialCheck[0]!.meanAbsoluteError > 0.2) fail("OFFICIAL_CHECK");
  const parentIds = [...new Set([...states.flatMap((code) => code in DIVIDED ? [DIVIDED[code]!.id] : [source2024(code), source2022(code)]), ...PRECINCT_EXTRACTS.map((extract) => extract.id), ...officialParents])].concat(DISTRICT_AREAS.partsId, DISTRICT_PROFILES.id, CD_SOURCE, COUNTY_BALLOTS, STATEWIDE_PRESIDENTIAL_2024.id, STATE_LEGISLATIVE_ROSTER.id);
  for (const id of parentIds) if (!findSourceLockEntry(lock, id)) fail(`PARENT_MISSING:${id}`);
  const unsigned = {
    schema: "state-district-presidential-2024-v1" as const, version: 1 as const, sourceIds: parentIds,
    methodology: { election: "2024-11-05" as const, marginDefinition: "harris_minus_trump_share_of_all_presidential_votes" as const, splitPrecincts: "each_candidates_votes_follow_that_partys_legislative_votes" as const, measuredMixedShareAtMost: MEASURED_MIXED, estimateMixedShareAtMost: ESTIMATE_MIXED, measuredUnplacedShareAtMost: MEASURED_UNPLACED, estimateUnplacedShareAtMost: ESTIMATE_UNPLACED },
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
    ...[...precinctFiles].map(([code, text]) => ({ artifact: { id: DISTRICT_PRECINCTS.id(code), path: DISTRICT_PRECINCTS.path(code), url: `urn:dsa-seats:district-precincts-2024:${code.toLowerCase()}` }, bytes: gzipSync(text, { level: 9 }), parents: code in DIVIDED ? [DIVIDED[code]!.id, STATE_LEGISLATIVE_ROSTER.id] : [source2024(code), source2022(code), ...PRECINCT_EXTRACTS.filter((extract) => extract.stateCode === code).map((extract) => extract.id), DISTRICT_AREAS.partsId, DISTRICT_PROFILES.id, COUNTY_BALLOTS, STATE_LEGISLATIVE_ROSTER.id] })),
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
