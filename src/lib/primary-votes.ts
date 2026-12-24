import { toCsv } from "./polling/csv";
import { electorateFor, electorateSeats, ELECTORATES, percent, type Electorate, type ElectorateSeat } from "./primary-precincts";
import { CHAMBER_NAMES } from "./seat-facts";

/** The districts of one state or city side by side, by how each voted in a primary they all voted in. */
export const PRIMARY_VOTE_OFFICES = { house: "U.S. House", upper: "State senate", lower: "State house" } as const;
export const PRIMARY_VOTE_HOLDERS = { unopposed: "Democrats nobody ran against last time", challenged: "Democrats somebody ran against", democrat: "Any Democrat", republican: "Republicans and others" } as const;
export const PRIMARY_VOTE_SORTS = { high: "Highest share for", low: "Lowest share for", votes: "Most votes cast", seat: "Seat" } as const;
export interface PrimaryVotesQuery {
  readonly primary: string;
  /** The candidate the order goes by, as a place among the contest's people. */
  readonly by: number;
  readonly office: "" | keyof typeof PRIMARY_VOTE_OFFICES;
  readonly held: "" | keyof typeof PRIMARY_VOTE_HOLDERS;
  readonly sort: keyof typeof PRIMARY_VOTE_SORTS;
}
const has = <T extends object>(names: T, key: string): key is Extract<keyof T, string> => Object.keys(names).includes(key);

/** Whom the page starts with: the candidate Bernie Sanders endorsed, or else the one with the most votes. */
const firstChoice = (primary: string): number => electorateFor(primary).sanders?.at ?? 0;
export function parsePrimaryVotesQuery(params: Readonly<Record<string, string | string[] | undefined>>): PrimaryVotesQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "", office = one("office"), held = one("held"), sort = one("sort"), primary = ELECTORATES.includes(one("primary")) ? one("primary") : ELECTORATES[0]!, by = /^\d$/.test(one("by")) ? Number(one("by")) : -1, { people } = electorateFor(primary);
  return { primary, by: by >= 0 && by < people.length ? by : firstChoice(primary), office: has(PRIMARY_VOTE_OFFICES, office) ? office : "", held: has(PRIMARY_VOTE_HOLDERS, held) ? held : "", sort: has(PRIMARY_VOTE_SORTS, sort) ? sort : "high" };
}
export function primaryVotesSearch({ primary = ELECTORATES[0]!, by, office, held, sort = "high" }: Partial<PrimaryVotesQuery>, page = 1): string {
  const params = new URLSearchParams([...(primary !== ELECTORATES[0] ? [["primary", primary]] : []), ...(by !== undefined && by !== firstChoice(primary) ? [["by", String(by)]] : []), ...(office ? [["office", office]] : []), ...(held ? [["held", held]] : []), ...(sort !== "high" ? [["sort", sort]] : []), ...(page > 1 ? [["page", String(page)]] : [])]);
  return params.size > 0 ? `?${params}` : "";
}

export const shareOf = ({ row }: Pick<ElectorateSeat, "row">, by: number): number => percent(row.totals[by]!, row.cast);
const chamberOf = ({ row }: ElectorateSeat): string => row.key.split("|")[0]!;
/** A Democrat with a contested or an unopposed last primary; a Republican's own primary says nothing about these voters. */
const holds = ({ seat: { party, primary } }: ElectorateSeat, held: keyof typeof PRIMARY_VOTE_HOLDERS): boolean => held === "republican" ? party !== "Democratic" : party === "Democratic" && (held === "democrat" || (primary !== null && primary.contested === (held === "challenged")));

export function findPrimaryVotes({ primary, by, office, held, sort }: PrimaryVotesQuery): readonly ElectorateSeat[] {
  const order: Readonly<Record<PrimaryVotesQuery["sort"], (left: ElectorateSeat, right: ElectorateSeat) => number>> = { high: (left, right) => shareOf(right, by) - shareOf(left, by), low: (left, right) => shareOf(left, by) - shareOf(right, by), votes: (left, right) => right.row.cast - left.row.cast, seat: () => 0 };
  return electorateSeats(primary).filter((one) => (office === "" || chamberOf(one) === office) && (held === "" || holds(one, held))).sort((left, right) => order[sort](left, right) || left.seat.label.localeCompare(right.seat.label, "en", { numeric: true }));
}

/** For one candidate: the districts of each chamber that gave them more than the whole state or city did. */
export interface PrimaryBase { readonly office: keyof typeof PRIMARY_VOTE_OFFICES; readonly districts: number; readonly above: number; /** Of the districts above, those held by Democrats nobody ran against last time. */ readonly unopposed: number }
export function primaryBases(primary: string, by: number): readonly PrimaryBase[] {
  const whole = electorateFor(primary), overall = percent(whole.totals[by]!, whole.cast), seats = electorateSeats(primary);
  return (Object.keys(PRIMARY_VOTE_OFFICES) as (keyof typeof PRIMARY_VOTE_OFFICES)[]).flatMap((office) => {
    const districts = [...byDistrict(seats.filter((one) => chamberOf(one) === office)).values()], above = districts.filter(([first]) => shareOf(first!, by) > overall);
    return districts.length === 0 ? [] : [{ office, districts: districts.length, above: above.length, unopposed: above.filter((seated) => seated.every((one) => holds(one, "unopposed"))).length }];
  });
}
function byDistrict(seats: readonly ElectorateSeat[]): ReadonlyMap<string, readonly ElectorateSeat[]> {
  const found = new Map<string, ElectorateSeat[]>();
  for (const one of seats) found.set(one.row.key, [...(found.get(one.row.key) ?? []), one]);
  return found;
}

export function primaryVotesCsv(all: Electorate, found: readonly ElectorateSeat[]): string {
  return toCsv([
    ["seat_id", "seat", "state", "office", "holder", "party", "votes_cast", ...all.people, ...all.people.map((name) => `${name} %`), "percent_of_district_covered", "harris_margin_2024", "last_primary_year", "last_primary"],
    ...found.map((one) => { const { seat, row } = one, { primary } = seat; return [seat.id, seat.label, seat.stateCode, CHAMBER_NAMES[seat.chamber], seat.holder, seat.party, row.cast, ...row.totals.slice(0, all.people.length), ...all.people.map((_, at) => shareOf(one, at).toFixed(1)), row.partial ?? 100, seat.president?.margin.toFixed(1) ?? "", primary?.year ?? "", primary === null ? "" : !primary.contested ? "nobody else ran" : primary.share === null ? "holder not on the ballot" : `${primary.share.toFixed(1)}%`]; }),
  ]);
}
