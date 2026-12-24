import { readSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { PRIMARY_RUNOFF_THRESHOLDS } from "@/rapid-acquisition/seat-outcome-resolver";
import { readStatePrimaryResults2026 } from "@/rapid-acquisition/state-primary-results-2026";

import { type Evidence, type PlanSeat, type Race, type SharedRace, type TargetShare } from "./campaign-math";
import { linesFor, type SeatLines } from "./new-lines";
import { CHAMBER_NAMES, federalBallotsFor, octoberElection, seatFacts, type SeatContest, type SeatFacts } from "./seat-facts";

/** Planning figures measured from the retained results, so the planner starts from evidence and not from a rule of thumb. */
const at = (sorted: readonly number[], point: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * point))]!;
const ascending = (values: readonly number[]): number[] => [...values].sort((left, right) => left - right);
const round = (value: number): number => Math.round(value * 10) / 10;

let targets: readonly TargetShare[] | undefined;
/** 2026 Democratic primaries for one place, and all-party primaries that send two on, by number of named candidates. Six stands for six or more. */
export function targetShares(): readonly TargetShare[] {
  if (targets) return targets;
  const fields = new Map<string, { advance: number; candidates: number; last: number[]; missed: number[] }>();
  for (const contest of readStatePrimaryResults2026(process.cwd(), readSourceLock()).contests) {
    const { advance } = contest;
    if (contest.unopposedWithoutCount || !(contest.system === "partisan" ? contest.party === "Democratic" && advance === 1 : advance === 2)) continue;
    const votes = contest.candidates.filter((candidate) => !candidate.writeIn).map((candidate) => candidate.votes).sort((left, right) => right - left), total = votes.reduce((sum, value) => sum + value, 0);
    if (votes.length <= advance || total === 0) continue;
    const candidates = Math.min(6, votes.length), key = `${advance}|${candidates}`, field = fields.get(key) ?? { advance, candidates, last: [], missed: [] };
    fields.set(key, field);
    field.last.push((100 * votes[advance - 1]!) / total);
    field.missed.push((100 * votes[advance]!) / total);
  }
  return (targets = [...fields.values()].sort((left, right) => left.advance - right.advance || left.candidates - right.candidates)
    .map(({ advance, candidates, last, missed }) => ({ advance, candidates, contests: last.length, share: round(at(ascending(missed), 0.9)), medianLast: round(at(ascending(last), 0.5)) })));
}

export interface TurnoutNorm { readonly ratio: number; readonly low: number; readonly high: number; readonly contests: number; readonly where: string; readonly base: string }
/** The Democratic votes a primary's size is compared with: Harris's in the district, or the seat's own Democratic votes for a US House seat. */
const democraticBase = (seat: SeatFacts): number | null => seat.chamber === "house" ? seat.general?.democraticVotes ?? null : seat.president?.harrisVotes ?? null;
/** The new lines of a district drawn again since its last election. */
const redrawn = (seat: SeatFacts): SeatLines | null => { const lines = linesFor(seat); return lines?.changed ? lines : null; };
const isDemocraticPrimary = (seat: SeatFacts): boolean => seat.party === "Democratic" && seat.primary?.kind === "party_primary";
let ratios: ReadonlyMap<string, readonly number[]> | undefined;
function ratioIndex(): ReadonlyMap<string, readonly number[]> {
  if (ratios) return ratios;
  const map = new Map<string, number[]>();
  for (const seat of seatFacts()) {
    // A primary is compared with the district it was held in.
    const base = redrawn(seat)?.formerHarrisVotes ?? democraticBase(seat);
    if (!isDemocraticPrimary(seat) || !seat.primary!.contested || seat.primary!.places !== 1 || !seat.primary!.totalVotes || !base) continue;
    for (const key of [`${seat.stateCode}|${seat.chamber}`, seat.chamber]) map.set(key, [...(map.get(key) ?? []), seat.primary!.totalVotes / base]);
  }
  return (ratios = new Map([...map].map(([key, values]) => [key, ascending(values)])));
}
/** Votes in a contested Democratic primary as a share of the district's Democratic votes, Harris's in 2024 or the seat's own in its last general: the state's own median from five contests, or the country's. */
export function primaryTurnoutNorm(seat: SeatFacts): TurnoutNorm | null {
  const state = ratioIndex().get(`${seat.stateCode}|${seat.chamber}`), local = state !== undefined && state.length >= 5, values = local ? state : ratioIndex().get(seat.chamber);
  if (!values || values.length < 5) return null;
  return { ratio: at(values, 0.5), low: at(values, 0.1), high: at(values, 0.9), contests: values.length, where: local ? `${seat.stateCode} ${CHAMBER_NAMES[seat.chamber]} seats` : `${CHAMBER_NAMES[seat.chamber]} seats nationwide`, base: seat.chamber === "house" ? `the Democratic votes for the seat in ${seat.general!.year}` : "Harris’s votes there in 2024" };
}

let octobers: readonly number[] | undefined;
/** Votes in Louisiana's contested October elections as a share of the district's votes for Harris or Trump in 2024. */
function octoberRatios(): readonly number[] {
  return (octobers ??= ascending(seatFacts().flatMap((seat) => octoberElection(seat) && seat.chamber !== "governor" && seat.primary?.contested && seat.primary.totalVotes && seat.president?.harrisVotes && seat.president.trumpVotes ? [seat.primary.totalVotes / (seat.president.harrisVotes + seat.president.trumpVotes)] : [])));
}
function octoberTurnout({ primary, general, president, chamber }: SeatFacts): Evidence[] {
  const ballot = primary ?? general, last = ballot?.contested && ballot.totalVotes && ballot.date.slice(5, 7) === "10" ? [{ value: ballot.totalVotes, label: `Last October election, ${ballot.year}`, source: `${whole(ballot.totalVotes)} votes.` }] : [], ratios = octoberRatios();
  if (chamber === "governor" || !president?.harrisVotes || !president.trumpVotes || ratios.length < 5) return last;
  const base = president.harrisVotes + president.trumpVotes, middle = at(ratios, 0.5);
  return [...last, { value: Math.round(base * middle), label: "A typical contested October election here", source: `${whole(base * middle)} votes: ${Math.round(middle * 100)}% of the votes for Harris or Trump there in 2024, the median of ${ratios.length} contested elections for the legislature in 2023. Eight in ten fell between ${whole(base * at(ratios, 0.1))} and ${whole(base * at(ratios, 0.9))}.` }];
}

/** The races of a district that fills several places together, with the line between winning and missing where the retained count has one. */
function sharedRaces(seat: SeatFacts): SharedRace[] {
  const { primary, general } = seat, places = Math.max(general?.places ?? 1, primary?.kind === "party_primary" ? primary.places : 1);
  if (places === 1) return [];
  const own = isDemocraticPrimary(seat) && primary!.places > 1 ? primary : null, race = (name: Race, contest: SeatContest | null): SharedRace => ({ race: name, places, year: contest?.line ? contest.year : null, lastIn: contest?.line?.lastIn ?? null, firstOut: contest?.line?.firstOut ?? null });
  return [race("primary", own), race("general", general && general.places > 1 ? general : null)];
}

const whole = (value: number): string => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);

export function planSeat(seat: SeatFacts): PlanSeat {
  const primary: Evidence[] = [], general: Evidence[] = [], base = democraticBase(seat), norm = base ? primaryTurnoutNorm(seat) : null, { president } = seat;
  const runoff = PRIMARY_RUNOFF_THRESHOLDS[seat.stateCode], moved = redrawn(seat) !== null;
  const allPartyPrimary = seat.primary?.kind === "all_party_primary";
  const last = seat.primary?.totalVotes && (allPartyPrimary || (seat.primary.places === 1 && isDemocraticPrimary(seat))) ? { value: seat.primary.totalVotes, label: `Last ${allPartyPrimary ? "" : "Democratic "}primary, ${seat.primary.year}`, source: `${whole(seat.primary.totalVotes)} votes${allPartyPrimary ? (seat.primary.holderVotes !== null && seat.primary.lead === null ? ", with no more candidates than places" : "") : seat.primary.contested ? "" : ", with nobody running against the holder"}.${moved ? " The district’s lines have moved since." : ""}` } : null;
  const typical = norm && base && !allPartyPrimary ? { value: Math.round(base * norm.ratio), label: "A typical contested primary here", source: `${whole(base * norm.ratio)} votes: ${Math.round(norm.ratio * 100)}% of ${norm.base}, the median of ${norm.contests} contested Democratic primaries for ${norm.where}. Eight in ten fell between ${whole(base * norm.low)} and ${whole(base * norm.high)}.` } : null;
  // An uncontested primary says little about a contested one, and one on other lines little about this district, so they come second.
  if (last && ((seat.primary!.contested && !moved) || !typical)) primary.push(last);
  if (typical) primary.push(typical);
  if (last && !primary.includes(last)) primary.push(last);
  const lastGeneral = seat.general?.totalVotes && seat.general.places === 1 ? { value: seat.general.totalVotes, label: `Last general election, ${seat.general.year}`, source: `${whole(seat.general.totalVotes)} votes.${seat.general.note ? ` ${seat.general.note}` : ""}` } : null;
  // Far more people vote when the presidency is on the ballot too, so a House seat's 2024 count speaks for 2028 better than its 2026 one.
  const federal = federalBallotsFor(seat.id), earlier = federal?.presidentialYear?.totalVotes ? { value: federal.presidentialYear.totalVotes, label: `${federal.presidentialYear.date.slice(0, 4)} general election, a presidential year`, source: `${whole(federal.presidentialYear.totalVotes)} votes.${federal.lines ? ` ${federal.lines}` : ""}` } : null;
  const presidential = president?.harrisVotes && president.trumpVotes ? { value: president.harrisVotes + president.trumpVotes, label: "Presidential election, 2024", source: `${whole(president.harrisVotes + president.trumpVotes)} votes for Harris or Trump in the district.` } : null;
  const inPresidentialYear = seat.nextElection !== null && seat.nextElection % 4 === 0;
  for (const row of inPresidentialYear ? [presidential, earlier, lastGeneral] : [lastGeneral, presidential, earlier]) if (row) general.push(row);
  const bases: Evidence[] = [];
  if (president) { const share = president.harrisVotes && president.trumpVotes ? (100 * president.harrisVotes) / (president.harrisVotes + president.trumpVotes) : 50 + president.margin / 2; bases.push({ value: round(share), label: "Harris’s share in 2024", source: `Harris took ${round(share)}% of the votes for her or Trump.` }); }
  if (seat.general?.democraticVotes && seat.general.totalVotes && seat.general.democraticMargin !== null && seat.general.places === 1) { const share = (100 * seat.general.democraticVotes) / seat.general.totalVotes; bases.push({ value: round(share), label: `The Democrat’s share in ${seat.general.year}`, source: `The Democrat took ${round(share)}% of the votes for this seat in ${seat.general.year}.` }); }
  const october = octoberElection(seat), lowest = bases.sort((left, right) => left.value - right.value)[0] ?? null;
  return {
    id: seat.id, label: seat.label, office: CHAMBER_NAMES[seat.chamber], holder: seat.holder, party: seat.party, nextElection: seat.nextElection, race: seat.party === "Republican" && !october ? "general" : "primary",
    turnout: october ? { primary: octoberTurnout(seat), general: [] } : { primary, general }, generalBase: lowest, runoffShare: october ? 50 : runoff === undefined ? null : runoff * 100, advance: allPartyPrimary && !october ? seat.primary!.places : 1, shared: sharedRaces(seat), ...(october ? { october } : {}),
  };
}
