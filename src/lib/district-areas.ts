import { readDistrictAreas, type Area, type AreaPart } from "@/rapid-acquisition/district-areas";
import { US_STATE_CODES } from "@/rapid-acquisition/us-states";

import { profileForSeat, seatFacts, type SeatFacts } from "./seat-facts";

/**
 * Where a district's people live, which seats an area votes for, and which
 * seats share voters. Everything here is a sum over the same rows of 2020
 * census blocks, on the district lines used in November 2026.
 *
 * A region is named by a code: "C36047" a county, "P3651000" a city,
 * "T3605934000" a town, and "H3614", "U36012" or "L36034" the district of a
 * House, state senate or state house seat.
 */
type Part = AreaPart & Readonly<{ house: string; senate: string; lowerHouse: string }>;
type Model = Readonly<{ areas: ReadonlyMap<string, Area>; parts: readonly Part[]; people: ReadonlyMap<string, number>; statePeople: ReadonlyMap<string, number>; repeated: ReadonlySet<string> }>;
let cache: Model | undefined;
function model(): Model {
  if (cache) return cache;
  const { areas, parts: raw } = readDistrictAreas(), people = new Map<string, number>(), statePeople = new Map<string, number>();
  const parts = raw.map((part): Part => { const fips = part.county.slice(1, 3); return { ...part, house: `H${fips}${part.congressional}`, senate: part.upper ? `U${fips}${part.upper}` : "", lowerHouse: part.lower ? `L${fips}${part.lower}` : "" }; });
  for (const part of parts) {
    statePeople.set(part.stateCode, (statePeople.get(part.stateCode) ?? 0) + part.people);
    for (const key of [part.county, part.community, part.house, part.senate, part.lowerHouse]) if (key) people.set(key, (people.get(key) ?? 0) + part.people);
  }
  const names = new Map<string, number>();
  for (const area of areas.values()) { const key = `${area.name}|${area.stateCode}`; names.set(key, (names.get(key) ?? 0) + 1); }
  return (cache = { areas, parts, people, statePeople, repeated: new Set([...names].filter(([, count]) => count > 1).map(([key]) => key)) });
}

/** "Hennepin County, MN", or with its county where a state has several towns of the name. */
export const areaLabel = (area: Area): string => `${areaName(area)}, ${area.stateCode}`;
/** The same without the state, for a page about one state. */
export function areaName(area: Area): string {
  const county = area.kind === "town" && model().repeated.has(`${area.name}|${area.stateCode}`) ? model().areas.get(`C${area.code.slice(1, 6)}`) : undefined;
  return `${area.name}${county ? ` (${county.name})` : ""}`;
}
export const areaFor = (code: string): Area | null => model().areas.get(code) ?? null;

const LEVELS: Partial<Record<SeatFacts["chamber"], string>> = { house: "H", state_senate: "U", state_house: "L" };
/** The code of a seat's own district, or null for a statewide seat or one the Census gives no district. */
export function districtCode(seat: Pick<SeatFacts, "id" | "chamber" | "stateCode" | "label">): string | null {
  const level = LEVELS[seat.chamber], geoid = level && profileForSeat(seat)?.geoid;
  if (!level || !geoid) return null;
  const code = `${level}${geoid.slice(geoid.indexOf("US") + 2)}`;
  return model().people.has(code) ? code : null;
}
/** Whether everyone in the state votes for the seat: a Senate seat, a governor, or one of DC's citywide council seats. */
export const coversState = (seat: SeatFacts): boolean => seat.chamber === "senate" || seat.chamber === "governor" || (districtCode(seat) === null && profileForSeat(seat)?.level === "state");
let codes: ReadonlyMap<string, readonly SeatFacts[]> | undefined;
/** Seats by district code; a district that elects several members has several. */
function seatsByCode(): ReadonlyMap<string, readonly SeatFacts[]> {
  if (codes) return codes;
  const out = new Map<string, SeatFacts[]>();
  for (const seat of seatFacts()) { const code = districtCode(seat); if (code) out.set(code, [...(out.get(code) ?? []), seat]); }
  return (codes = out);
}

export interface AreaShare { readonly area: Area; readonly people: number; readonly ofDistrict: number; readonly ofArea: number }
export interface DistrictPlaces { readonly people: number; readonly counties: readonly AreaShare[]; readonly communities: readonly AreaShare[]; /** People in open country, outside any city, town or named place. */ readonly elsewhere: number }
export function placesOf(seat: SeatFacts): DistrictPlaces | null {
  const { areas, parts, people, statePeople } = model(), statewide = coversState(seat), code = statewide ? null : districtCode(seat);
  if (!statewide && !code) return null;
  const total = statewide ? statePeople.get(seat.stateCode) ?? 0 : people.get(code!)!, field = seat.chamber === "house" ? "house" : seat.chamber === "state_senate" ? "senate" : "lowerHouse";
  const counties = new Map<string, number>(), communities = new Map<string, number>();
  for (const part of parts) {
    if (statewide ? part.stateCode !== seat.stateCode : part[field] !== code) continue;
    counties.set(part.county, (counties.get(part.county) ?? 0) + part.people); communities.set(part.community, (communities.get(part.community) ?? 0) + part.people);
  }
  const shares = (sums: ReadonlyMap<string, number>): AreaShare[] => [...sums].filter(([key]) => key !== "").map(([key, count]) => ({ area: areas.get(key)!, people: count, ofDistrict: (count / total) * 100, ofArea: (count / people.get(key)!) * 100 })).sort((left, right) => right.people - left.people);
  return { people: total, counties: shares(counties), communities: shares(communities), elsewhere: communities.get("") ?? 0 };
}

/** A district that holds under 1% of the region, and has under 1% of its own people there, only touches it. */
const belongs = (inside: number, region: number, district: number): boolean => (inside / region) * 100 >= 1 || (inside / district) * 100 >= 1;
export interface LargestPlace { readonly area: Area; readonly ofState: number; /** Seats its residents vote for, statewide ones not counted. */ readonly seats: number }
/** A state's counties, or its cities and towns, with the most people first. */
export function largestPlaces(stateCode: string, kind: "county" | "community", limit: number): LargestPlace[] {
  const { areas, parts, people: everyone, statePeople } = model(), total = statePeople.get(stateCode) ?? 0;
  const found = [...areas.values()].filter((area) => area.stateCode === stateCode && (area.kind === "county") === (kind === "county")).sort((left, right) => right.people - left.people || left.name.localeCompare(right.name)).slice(0, limit);
  const districts = new Map(found.map(({ code }) => [code, new Map<string, number>()]));
  for (const part of parts) { const inside = districts.get(kind === "county" ? part.county : part.community); if (inside) for (const code of [part.house, part.senate, part.lowerHouse]) if (code) inside.set(code, (inside.get(code) ?? 0) + part.people); }
  return found.map((area) => ({ area, ofState: (area.people / total) * 100, seats: [...districts.get(area.code)!].filter(([code, people]) => belongs(people, area.people, everyone.get(code)!)).reduce((sum, [code]) => sum + (seatsByCode().get(code)?.length ?? 0), 0) }));
}

export interface RegionShare { readonly people: number; /** Percent of the region's people who live in the seat's district. */ readonly ofRegion: number; /** Percent of the district's people who live in the region. */ readonly ofDistrict: number }
export const MOST_REGIONS = 12;
const REGION = /^(?:C\d{5}|P\d{7}|T\d{10}|[HUL]\d{2}[0-9A-Z]{2,3})$/;
/** The known codes in a comma-separated list, in order and without repeats. */
export const regionCodes = (text: string): string[] => [...new Set(text.split(",").map((code) => code.trim()).filter((code) => REGION.test(code) && model().people.has(code)))].slice(0, MOST_REGIONS);
export function regionLabel(code: string): string {
  const area = areaFor(code);
  return area ? areaLabel(area) : seatsByCode().get(code)?.[0]?.label.replace(/ \(Seat \w+\)$/, "") ?? code;
}

let latest: Readonly<{ key: string; seats: ReadonlyMap<string, RegionShare> }> | undefined;
/** One page asks for the same region several times, so the last answer is kept. */
export function seatsInRegion(wanted: readonly string[]): ReadonlyMap<string, RegionShare> {
  const key = wanted.join();
  if (latest?.key !== key) latest = { key, seats: countRegion(wanted) };
  return latest.seats;
}
function countRegion(wanted: readonly string[]): ReadonlyMap<string, RegionShare> {
  const { parts, people, statePeople } = model(), codesWanted = new Set(wanted), inside = new Map<string, number>(), states = new Map<string, number>(), out = new Map<string, RegionShare>();
  let region = 0;
  for (const part of parts) {
    if (![part.county, part.community, part.house, part.senate, part.lowerHouse].some((code) => codesWanted.has(code))) continue;
    region += part.people; states.set(part.stateCode, (states.get(part.stateCode) ?? 0) + part.people);
    for (const code of [part.house, part.senate, part.lowerHouse]) if (code) inside.set(code, (inside.get(code) ?? 0) + part.people);
  }
  if (region === 0) return out;
  for (const [code, count] of inside) {
    if (!belongs(count, region, people.get(code)!)) continue;
    const share = { people: count, ofRegion: (count / region) * 100, ofDistrict: (count / people.get(code)!) * 100 };
    for (const seat of seatsByCode().get(code) ?? []) out.set(seat.id, share);
  }
  for (const seat of seatFacts()) if (states.has(seat.stateCode) && coversState(seat)) out.set(seat.id, { people: states.get(seat.stateCode)!, ofRegion: (states.get(seat.stateCode)! / region) * 100, ofDistrict: (states.get(seat.stateCode)! / statePeople.get(seat.stateCode)!) * 100 });
  return out;
}

/** Every county, city and town with people in the region, whole or in part. */
export function placesInRegion(wanted: readonly string[]): ReadonlySet<string> {
  const codesWanted = new Set(wanted), found = new Set<string>();
  for (const part of model().parts) if ([part.county, part.community, part.house, part.senate, part.lowerHouse].some((code) => codesWanted.has(code))) { found.add(part.county); if (part.community) found.add(part.community); }
  return found;
}

export interface SharedSeats { readonly seats: readonly SeatFacts[]; readonly share: RegionShare }
/** Districts for other offices whose people overlap this seat's, largest overlap first. Members of one district are grouped. */
export function seatsSharingVoters(seat: SeatFacts): SharedSeats[] {
  const code = districtCode(seat);
  if (!code) return [];
  const shares = seatsInRegion([code]), groups = new Map<string, { seats: SeatFacts[]; share: RegionShare }>();
  for (const [other, seats] of seatsByCode()) { const share = other[0] === code[0] ? undefined : shares.get(seats[0]!.id); if (share) groups.set(other, { seats: [...seats], share }); }
  return [...groups.values()].sort((left, right) => right.share.people - left.share.people || left.seats[0]!.label.localeCompare(right.seats[0]!.label));
}

const plain = (text: string): string => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’'.]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const ALIASES: Readonly<Record<string, string>> = { nyc: "new york", "new york city": "new york", la: "los angeles", philly: "philadelphia", "saint paul": "st paul", "saint louis": "st louis" };
let index: readonly (readonly [Area, readonly string[]])[] | undefined;
const EXACT = 0, NO_FIT = 3;
function rankedAreas(text: string): { area: Area; fit: number }[] {
  const whole = text.trim(), comma = whole.lastIndexOf(","), states = Object.entries(US_STATE_CODES).map(([name, code]) => [plain(name), code] as const);
  let words = plain(comma > 0 ? whole.slice(0, comma) : whole), state = comma > 0 ? plain(whole.slice(comma + 1)) : "";
  if (!state) for (const [name, code] of [...states, ...states.map(([, code]) => [code.toLowerCase(), code] as const)]) if (words.endsWith(` ${name}`)) { state = code.toLowerCase(); words = words.slice(0, -name.length - 1); break; }
  const stateCode = states.find(([name, code]) => name === state || code.toLowerCase() === state)?.[1] ?? null;
  words = ALIASES[words] ?? words;
  if (words.length < 2 || (state && !stateCode)) return [];
  index ??= [...model().areas.values()].map((area) => [area, [plain(area.name), plain(area.fullName), plain(area.name.replace(/ (?:County|Parish|Borough|Census Area|Municipality)\b.*$/, "")), plain(/\(([^)]+)\)/.exec(area.name)?.[1] ?? "")].filter(Boolean)] as const);
  const found = index.filter(([area]) => !stateCode || area.stateCode === stateCode)
    .map(([area, names]) => ({ area, fit: names.includes(words) ? EXACT : names.some((name) => name.startsWith(words)) ? 1 : names.some((name) => ` ${name}`.includes(` ${words}`)) ? 2 : NO_FIT }))
    .filter(({ fit }) => fit < NO_FIT).sort((left, right) => left.fit - right.fit || right.area.people - left.area.people);
  // Philadelphia the city and Philadelphia County are one place. The city's name is the one people use.
  const same = ({ stateCode: code, people }: Area): string => `${code} ${people}`, cities = new Set(found.flatMap(({ area }) => area.kind === "county" ? [] : [same(area)]));
  return found.filter(({ area }) => area.kind !== "county" || !cities.has(same(area)));
}
/** Counties, cities and towns by name, with or without the state. An exact name comes first, then the most people. */
export const searchAreas = (text: string, limit = 12): Area[] => rankedAreas(text).slice(0, limit).map(({ area }) => area);
/** The one area a name can only mean, or null when a person has to choose. */
export function onlyArea(text: string): Area | null {
  const found = rankedAreas(text), exact = found.filter(({ fit }) => fit === EXACT);
  return found.length === 1 ? found[0]!.area : exact.length === 1 ? exact[0]!.area : null;
}
