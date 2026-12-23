import { gunzipSync } from "node:zlib";

import { readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { sideTotal, type SideVotes } from "./precinct-vote-allocation";

/**
 * Each district's precincts, with their 2024 votes for president and, where
 * the seat was on the ballot, for the seat itself. One file per state, written
 * by the run that adds the same precincts up to the district figures, so a
 * district's list and its total cannot disagree.
 */
export const DISTRICT_PRECINCTS = { directory: "data/source/precincts-2024", id: (stateCode: string): string => `district-precincts-2024-${stateCode.toLowerCase()}`, path: (stateCode: string): string => `data/source/precincts-2024/${stateCode.toLowerCase()}.psv.gz` } as const;
export const PRECINCTS_HEADER = "COUNTY|PLACE|PRECINCT|CENTRAL|DEMOCRATIC|REPUBLICAN|OTHER|LOWER|UPPER|HOUSE";
export type PrecinctChamber = "lower" | "upper" | "house";
const CHAMBERS = ["lower", "upper", "house"] as const;

/** A district's part of one precinct. `president` is null when the district has all of it. */
export interface PrecinctShare { readonly district: string; readonly president: SideVotes | null; readonly race: SideVotes | null }
export interface PrecinctRecord {
  readonly county: string;
  readonly place: string;
  readonly precinct: string;
  /** Early, mail or provisional votes counted for a wider area under one heading: votes, but not a neighborhood. */
  readonly central: boolean;
  readonly president: SideVotes;
  readonly shares: Readonly<Record<PrecinctChamber, readonly PrecinctShare[]>>;
}
export interface DistrictPrecinct { readonly county: string; readonly place: string; readonly precinct: string; readonly central: boolean; readonly split: boolean; readonly president: SideVotes; readonly race: SideVotes | null }

const fail = (code: string): never => { throw new Error(`DISTRICT_PRECINCTS_${code}`); };

const CENTRAL = /\b(absent\w*|absen|abs|early(?! (?:branch|childhood|grove))|earlyvote|provisionals?|by mail|mail[- ]?in|mail ballots?|advanced? vot\w*|one ?stop|transfer|curbside|uocava|overseas|federal|fed|limited|question(ed)?|failsafe|county ?wide|county totals?|totals?|state floating|statistical adjustments|avcb)\b|\d ?cb$/i;
/** North Carolina lists each early voting site as "EV" and the site; elsewhere a name may simply start with those letters. */
export const isCentralName = (name: string, stateCode: string): boolean => CENTRAL.test(name) || stateCode === "NC" && /^ev/i.test(name);
/** A heading with this many votes and this many times its county's usual precinct is a county count under a precinct's number. */
export const COUNT_AT_LEAST = 25_000, COUNT_TIMES_USUAL = 20;

/**
 * Counties whose rows leave a race's parties blank: the whole race lands on
 * "other" there, or one party that ran in the rest of the district got nothing
 * in the county. Reading that as no votes would invent a collapse.
 */
export function countiesWithoutParties(counties: readonly string[], races: readonly (SideVotes | undefined)[]): ReadonlySet<string> {
  const sums = new Map<string, SideVotes>(), all = { democratic: 0, republican: 0, other: 0 };
  counties.forEach((county, index) => {
    const race = races[index], sum = sums.get(county) ?? { democratic: 0, republican: 0, other: 0 };
    if (race) for (const side of ["democratic", "republican", "other"] as const) { sum[side] += race[side]; all[side] += race[side]; }
    sums.set(county, sum);
  });
  return new Set([...sums].filter(([, sum]) => {
    const cast = sideTotal(sum);
    return cast > 0 && sum.democratic + sum.republican === 0 || cast >= 200 && (["democratic", "republican"] as const).some((side) => sum[side] === 0 && all[side] >= sideTotal(all) / 10);
  }).map(([county]) => county));
}

const votes = ({ democratic, republican, other }: SideVotes): string => [democratic, republican, other].map(Math.round).join(":");
const readVotes = (text: string): SideVotes => { const cells = text.split(":").map(Number); if (cells.length !== 3 || !cells.every(Number.isInteger)) fail(`VOTES:${text}`); return { democratic: cells[0]!, republican: cells[1]!, other: cells[2]! }; };
const shareText = ({ district, president, race }: PrecinctShare): string => `${/[:;=|]/.test(district) ? fail(`DISTRICT:${district}`) : district}${president ? `:${votes(president)}` : ""}${race ? `=${votes(race)}` : ""}`;
const readShare = (text: string): PrecinctShare => { const [left, race] = text.split("=") as [string, string?], cut = left.indexOf(":"); return { district: cut < 0 ? left : left.slice(0, cut), president: cut < 0 ? null : readVotes(left.slice(cut + 1)), race: race === undefined ? null : readVotes(race) }; };
const clean = (value: string): string => value.replace(/[|\r\n]/g, " ").replace(/\s+/g, " ").trim();

export function precinctsText(records: readonly PrecinctRecord[]): string {
  const order = (left: PrecinctRecord, right: PrecinctRecord): number => left.county.localeCompare(right.county) || left.place.localeCompare(right.place) || left.precinct.localeCompare(right.precinct, "en", { numeric: true });
  const lines = [...records].sort(order).map((row) => [row.county, clean(row.place), clean(row.precinct), row.central ? 1 : 0, Math.round(row.president.democratic), Math.round(row.president.republican), Math.round(row.president.other), ...CHAMBERS.map((chamber) => row.shares[chamber].map(shareText).join(";"))].join("|"));
  return `${[PRECINCTS_HEADER, ...lines].join("\n")}\n`;
}
export function parsePrecincts(text: string): PrecinctRecord[] {
  const [header, ...lines] = text.trimEnd().split("\n");
  if (header !== PRECINCTS_HEADER) fail("HEADER");
  return lines.map((line) => {
    const cells = line.split("|") as [string, string, string, string, string, string, string, string, string, string];
    if (cells.length !== 10 || !/^\d{5}$/.test(cells[0])) fail(`ROW:${line.slice(0, 60)}`);
    const shares = (cell: string): PrecinctShare[] => cell === "" ? [] : cell.split(";").map(readShare);
    return { county: cells[0], place: cells[1], precinct: cells[2], central: cells[3] === "1", president: readVotes(cells.slice(4, 7).join(":")), shares: { lower: shares(cells[7]), upper: shares(cells[8]), house: shares(cells[9]) } };
  });
}

/** Every district of the state, as "lower|57", with its precincts. */
export function byDistrict(records: readonly PrecinctRecord[]): ReadonlyMap<string, readonly DistrictPrecinct[]> {
  const out = new Map<string, DistrictPrecinct[]>();
  for (const { county, place, precinct, central, president, shares } of records) for (const chamber of CHAMBERS) for (const share of shares[chamber]) {
    const key = `${chamber}|${share.district}`, row = { county, place, precinct, central, split: share.president !== null, president: share.president ?? president, race: share.race }, list = out.get(key);
    if (list) list.push(row); else out.set(key, [row]);
  }
  return out;
}

export const readDistrictPrecincts = (stateCode: string, root = process.cwd(), lock: SourceLock = readSourceLock(root)): ReadonlyMap<string, readonly DistrictPrecinct[]> =>
  byDistrict(parsePrecincts(gunzipSync(readRetainedSource(lock, DISTRICT_PRECINCTS.id(stateCode), root).bytes).toString("utf8")));
