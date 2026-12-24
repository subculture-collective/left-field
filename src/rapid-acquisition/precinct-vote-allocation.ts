import { districtKey } from "./state-legislative-roster";

/**
 * Assigns the 2024 presidential vote to legislative districts from precinct
 * returns, using the legislative races on the same precinct's ballots.
 *
 * A precinct that voted in one district gives that district its whole
 * presidential vote. A precinct split between districts gives each a share:
 * Harris's votes follow the Democratic legislative votes, Trump's the
 * Republican ones, and the rest (or either, when that party did not run in
 * every part) follow all legislative votes. How far a district's voters are
 * mixed with others' in its precincts is kept, because that is what decides
 * how far the answer can be trusted.
 */
export type PrecinctOffice = "president" | "us_house" | "lower" | "upper";
export interface QuestionVotes { yes: number; no: number }
export type VoteSide = "democratic" | "republican" | "other";
export interface SideVotes { democratic: number; republican: number; other: number }

export interface PrecinctRow {
  readonly county: string;
  readonly jurisdiction: string;
  readonly precinct: string;
  readonly office: PrecinctOffice | "question";
  /** The district for a legislative race, the question's id for a ballot question. */
  readonly district: string;
  readonly side: VoteSide;
  /** A candidate's name, or "YES" or "NO" on a ballot question. */
  readonly candidate: string;
  /** True for a row that already adds the voting modes together. */
  readonly total: boolean;
  readonly votes: number;
}

export const sideTotal = (votes: Readonly<SideVotes>): number => votes.democratic + votes.republican + votes.other;
export const marginOf = (votes: Readonly<SideVotes>): number => ((votes.democratic - votes.republican) / sideTotal(votes)) * 100;
const empty = (): SideVotes => ({ democratic: 0, republican: 0, other: 0 });
const SIDES = ["democratic", "republican", "other"] as const;
const add = (into: SideVotes, votes: Readonly<SideVotes>): void => { for (const side of SIDES) into[side] += votes[side]; };

/** Rows that count ballots rather than votes for a person or a write-in line. */
const NOT_A_CANDIDATE = /^(TOTAL|UNDER ?VOTE|OVER ?VOTE|BLANK|VOID|SPOILED|CAST VOTES|CONTEST TOTAL|REGISTERED|BALLOTS|UNDERVOTES)/;
export const isCandidateRow = (candidate: string): boolean => !NOT_A_CANDIDATE.test(candidate.toUpperCase());

const ORDINALS: Readonly<Record<string, string>> = { first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th" };
/**
 * One spelling for a district across the precinct files and the roster:
 * "017" and "17", "FIRST SUFFOLK DISTRICT" and "1st Suffolk", "BELKNAP 001"
 * and "Belknap 1", "Cape & Islands" and "Cape and Islands". Idaho's House
 * seats share one district's voters, so "DISTRICT 10 SEAT A" reads as "10".
 */
export function districtName(value: string): string {
  const seat = value.trim().match(/^district (\d+) seat [ab]$/i);
  if (seat) return String(Number(seat[1]));
  return districtKey(value.replace(/&/g, " and ").replace(/\bdistrict\b/gi, " "))
    .split(" ")
    .filter((word) => word !== "and" && word !== "")
    .map((word) => ORDINALS[word] ?? word.replace(/^0+(?=\d)/, ""))
    .join(" ");
}

const FILLER = new Set(["PRECINCT", "PCT", "PREC", "VTD", "WARD"]);
/** A precinct name reduced to what stays the same between two elections' files. */
export function precinctName(value: string): string {
  const words = value.toUpperCase().replace(/(\d)\.0\b/g, "$1").replace(/[^A-Z0-9]+/g, " ").trim().split(" ").filter((word) => !FILLER.has(word)).map((word) => word === "ABS" ? "ABSENTEE" : word.replace(/^0+(?=\d)/, ""));
  // "14 Absentee" one year is "ABS. 14" the next.
  return (words.includes("ABSENTEE") ? words.sort() : words).join(" ");
}

export interface PrecinctUnit {
  readonly county: string;
  readonly jurisdiction: string;
  readonly precinct: string;
  readonly president: SideVotes;
  /** Legislative votes by office, then district. */
  readonly offices: Map<PrecinctOffice, Map<string, SideVotes>>;
  /** The same votes with all of a candidate's lines counted for the candidate's main party, as where the Working Families Party names the Democrat too. */
  readonly races: Map<PrecinctOffice, Map<string, SideVotes>>;
  readonly questions: Map<string, QuestionVotes>;
}

const candidateKey = (row: Pick<PrecinctRow, "office" | "district" | "candidate">): string => `${row.office}\u0001${row.district}\u0001${row.candidate.trim().toUpperCase()}`;
/**
 * Collects one state's rows. Some files list each voting mode, some list a
 * total, and a few list both; the larger of the two is the candidate's count.
 */
export class PrecinctCollector {
  private readonly counts = new Map<string, { row: PrecinctRow; total: number; modes: number }>();

  constructor(private readonly unitKey: (row: PrecinctRow) => string) {}

  add(row: PrecinctRow): void {
    if (!(row.votes > 0)) return;
    const key = [this.unitKey(row), row.office, row.district, row.side, row.candidate].join("\u0001");
    let entry = this.counts.get(key);
    if (!entry) this.counts.set(key, (entry = { row, total: 0, modes: 0 }));
    if (row.total) entry.total += row.votes; else entry.modes += row.votes;
  }

  /** The party line that brought each candidate the most votes. */
  private mainSides(): ReadonlyMap<string, VoteSide> {
    const sums = new Map<string, SideVotes>();
    for (const { row, total, modes } of this.counts.values()) {
      if (row.office === "president" || row.office === "question") continue;
      const key = candidateKey(row); let sum = sums.get(key);
      if (!sum) sums.set(key, (sum = empty()));
      sum[row.side] += Math.max(total, modes);
    }
    return new Map([...sums].map(([key, sum]) => [key, SIDES.reduce((most, side) => sum[side] > sum[most] ? side : most)]));
  }

  units(): Map<string, PrecinctUnit> {
    const units = new Map<string, PrecinctUnit>(), mainSides = this.mainSides();
    for (const [, { row, total, modes }] of this.counts) {
      const key = this.unitKey(row), votes = Math.max(total, modes);
      let unit = units.get(key);
      if (!unit) units.set(key, (unit = { county: row.county, jurisdiction: row.jurisdiction, precinct: row.precinct, president: empty(), offices: new Map(), races: new Map(), questions: new Map() }));
      if (row.office === "president") { unit.president[row.side] += votes; continue; }
      if (row.office === "question") {
        let answers = unit.questions.get(row.district);
        if (!answers) unit.questions.set(row.district, (answers = { yes: 0, no: 0 }));
        answers[row.candidate === "YES" ? "yes" : "no"] += votes;
        continue;
      }
      for (const [offices, side] of [[unit.offices, row.side], [unit.races, mainSides.get(candidateKey(row))!]] as const) {
        let districts = offices.get(row.office);
        if (!districts) offices.set(row.office, (districts = new Map()));
        let sum = districts.get(row.district);
        if (!sum) districts.set(row.district, (sum = empty()));
        sum[side] += votes;
      }
    }
    return units;
  }
}

/** Same precinct, whatever the file's letter case. */
export const sameFileUnit = (row: Pick<PrecinctRow, "county" | "jurisdiction" | "precinct">): string => `${row.county}|${row.jurisdiction.trim().toUpperCase()}|${row.precinct.trim().toUpperCase()}`;
/** Same precinct in another year's file, where jurisdictions and padding are written differently. */
export const crossYearUnit = (row: Pick<PrecinctRow, "county" | "precinct">): string => `${row.county}|${precinctName(row.precinct)}`;

const median = (values: number[]): number => values.sort((left, right) => left - right)[Math.floor(values.length / 2)] ?? 0;
/**
 * A legislative race with far fewer votes than usual for its district means
 * part of the precinct lies in a district whose race is not in the file:
 * unopposed, or not up that year. Below this share of the usual rate, only the
 * matching part of the presidential vote is assigned.
 */
const PARTIAL_BALLOT = 0.65;

export type Turnout = "president" | "us_house";
export interface AllocationOptions {
  readonly office: PrecinctOffice;
  /** Where a precinct's legislative votes are read: the same unit, or another year's. */
  readonly districtsFor: (unit: PrecinctUnit) => PrecinctUnit | undefined;
  /** The race that shows how many people voted in that unit, or how to tell when units come from two elections. */
  readonly turnout: Turnout | ((source: PrecinctUnit) => Turnout);
  /** New Hampshire: every voter votes in the town's own district and in its floterial one. */
  readonly overlapping?: boolean;
}

/** One precinct's part in one district: the fraction of each party's votes it gets, and of everyone's. */
export interface Placement { readonly unit: PrecinctUnit; readonly district: string; readonly parties: SideVotes; readonly everyone: number; readonly split: boolean }
export interface PlacedPrecincts { readonly placements: readonly Placement[]; readonly unplaced: readonly PrecinctUnit[] }

export function placePrecincts(units: Iterable<PrecinctUnit>, options: AllocationOptions): PlacedPrecincts {
  const list = [...units].map((unit) => {
    const source = options.districtsFor(unit), turnout = empty(), shownBy = typeof options.turnout === "string" ? options.turnout : source ? options.turnout(source) : "president";
    if (shownBy === "president") { if (source) add(turnout, source.president); } else for (const votes of source?.offices.get("us_house")?.values() ?? []) add(turnout, votes);
    return { unit, found: source !== undefined, districts: source?.offices.get(options.office), turnout };
  });
  // Democrats skip a race with no Democrat in it, so a district's usual rate counts only the parties that ran there.
  const ran = new Map<string, SideVotes>();
  for (const { districts } of list) for (const [district, votes] of districts ?? []) { const sum = ran.get(district) ?? empty(); add(sum, votes); ran.set(district, sum); }
  const rateOf = (districts: ReadonlyMap<string, SideVotes>, turnout: SideVotes): number => {
    const totals = empty(), field = empty();
    for (const [district, votes] of districts) { add(totals, votes); add(field, ran.get(district)!); }
    const sides = SIDES.filter((side) => side !== "other" && field[side] > 0.01 * sideTotal(field)), of = (votes: SideVotes): number => sides.length ? sides.reduce((sum, side) => sum + votes[side], 0) : sideTotal(votes);
    return of(turnout) > 0 ? of(totals) / of(turnout) : 0;
  };
  // Two-member districts have about two legislative votes per voter, so the usual rate is each district's own.
  const rates = new Map<string, number[]>();
  for (const { districts, turnout } of list) {
    if (districts?.size !== 1) continue;
    const [district] = [...districts.keys()], value = rateOf(districts, turnout);
    if (value > 0) rates.set(district!, [...(rates.get(district!) ?? []), value]);
  }
  const usualRate = new Map([...rates].map(([district, values]) => [district, median(values)]));

  const placements: Placement[] = [], unplaced: PrecinctUnit[] = [];
  for (const { unit, found, districts, turnout } of list) {
    if (!districts) { if (!found) unplaced.push(unit); continue; }
    const parts = [...districts], totals = empty();
    for (const [, votes] of parts) add(totals, votes);
    const all = sideTotal(totals), runs = { democratic: parts.every(([, votes]) => votes.democratic > 0), republican: parts.every(([, votes]) => votes.republican > 0) };
    const usual = median(parts.flatMap(([district]) => usualRate.get(district) ?? [])), observed = rateOf(districts, turnout);
    const partial = !options.overlapping && usual > 0 && observed > 0 && observed < PARTIAL_BALLOT * usual ? observed / usual : 1;
    for (const [district, votes] of parts) {
      const share = sideTotal(votes) / all;
      placements.push(options.overlapping ? { unit, district, parties: { democratic: 1, republican: 1, other: 1 }, everyone: 1, split: false } : {
        unit, district, everyone: partial * share, split: parts.length > 1 || partial < 1,
        parties: { democratic: partial * (runs.democratic ? votes.democratic / totals.democratic : share), republican: partial * (runs.republican ? votes.republican / totals.republican : share), other: partial * share },
      });
    }
  }
  return { placements, unplaced };
}

export interface PrecinctPart<Choice extends string> { readonly unit: PrecinctUnit; readonly votes: Readonly<Record<Choice, number>> }
export interface DistrictTally<Choice extends string> {
  readonly district: string;
  readonly votes: Record<Choice, number>;
  /**
   * How much of the district's vote could be its neighbors'. From a precinct
   * it shares, each of its votes counts by the share of that precinct's votes
   * that are not the district's: 4% where it has 96 of every 100 voters, half
   * where it has half.
   */
  mixedVotes: number;
  /** Votes that probably belong here but whose precinct could not be placed. */
  unplacedVotes: number;
  /** Assigned votes by county, for the county quality gate. */
  readonly counties: Map<string, number>;
  /** The precincts the votes came from, each with its own part. */
  readonly precincts: readonly PrecinctPart<Choice>[];
}
const sumOf = (votes: Readonly<Record<string, number>>): number => Object.values(votes).reduce((sum, value) => sum + value, 0);
export const tallyTotal = (tally: Pick<DistrictTally<string>, "votes">): number => sumOf(tally.votes);

function tallyVotes<Choice extends string>(placed: PlacedPrecincts, votesOf: (unit: PrecinctUnit) => Readonly<Record<Choice, number>> | undefined, shareOf: (placement: Placement, choice: Choice) => number): Map<string, DistrictTally<Choice>> {
  const tallies = new Map<string, DistrictTally<Choice> & { precincts: PrecinctPart<Choice>[] }>(), unplaced = new Map<string, number>(), placedByCounty = new Map<string, number>();
  for (const placement of placed.placements) {
    const votes = votesOf(placement.unit), county = placement.unit.county;
    if (!votes || sumOf(votes) === 0) continue;
    const choices = Object.keys(votes) as Choice[];
    let entry = tallies.get(placement.district), given = 0;
    if (!entry) tallies.set(placement.district, (entry = { district: placement.district, votes: Object.fromEntries(choices.map((choice) => [choice, 0])) as Record<Choice, number>, mixedVotes: 0, unplacedVotes: 0, counties: new Map(), precincts: [] }));
    const parts = {} as Record<Choice, number>;
    for (const choice of choices) { const part = votes[choice] * shareOf(placement, choice); entry.votes[choice] += part; given += part; parts[choice] = part; }
    entry.precincts.push({ unit: placement.unit, votes: parts });
    if (placement.split) entry.mixedVotes += given * (1 - given / sumOf(votes));
    entry.counties.set(county, (entry.counties.get(county) ?? 0) + given);
  }
  for (const unit of placed.unplaced) { const votes = votesOf(unit); if (votes) unplaced.set(unit.county, (unplaced.get(unit.county) ?? 0) + sumOf(votes)); }
  for (const entry of tallies.values()) for (const [county, votes] of entry.counties) placedByCounty.set(county, (placedByCounty.get(county) ?? 0) + votes);
  for (const entry of tallies.values()) for (const [county, votes] of entry.counties) entry.unplacedVotes += (votes / placedByCounty.get(county)!) * (unplaced.get(county) ?? 0);
  return tallies;
}

export const tallyPresident = (placed: PlacedPrecincts): Map<string, DistrictTally<keyof SideVotes>> =>
  tallyVotes(placed, (unit) => unit.president as unknown as Record<keyof SideVotes, number>, ({ parties }, side) => parties[side]);
/** A ballot question has no party to follow, so a split precinct's yes and no votes are shared alike. */
export const tallyQuestion = (placed: PlacedPrecincts, question: string): Map<string, DistrictTally<keyof QuestionVotes>> =>
  tallyVotes(placed, (unit) => unit.questions.get(question) as Record<keyof QuestionVotes, number> | undefined, ({ everyone }) => everyone);
