import { crossYearUnit, precinctName, type PrecinctOffice, type PrecinctRow, type PrecinctUnit, type SideVotes } from "./precinct-vote-allocation";

/**
 * Finds the same precinct in two files that write its name differently.
 * Everywhere, a precinct matches when its name is the same after the clean-up
 * in `precinctName`. Michigan's files need the place, ward and number read out
 * of each name, New York's may or may not say "Town of", and Alabama's polling
 * places are abbreviated afresh every year.
 */

/** "ROYAL OAK CITY 9 Ward 0", "Royal Oak, Precinct 9" and "City of Royal Oak, Precinct 9" are one precinct. */
export function michiganPrecinct(value: string): string {
  const text = value.toUpperCase().replace(/[^A-Z0-9]+/g, " ").replace(/\bDE WITT\b/, "DEWITT").replace(/\bMOUNT\b/, "MT").trim(), ward = text.match(/\bWARD 0*(\d+)/)?.[1] ?? "0";
  const board = /\bWARD \d+CB\b|\b(AVCB|CB|ACB)\b/.test(text), rest = text.replace(/\bWARD \d+(CB)?\b/, " ");
  const number = rest.match(/\b(?:PRECINCT|PCT|AVCB|CB|ACB) 0*(\d+)/)?.[1] ?? rest.trim().match(/\b0*(\d+)[A-Z]*$/)?.[1];
  if (!number) return precinctName(value);
  const place = rest.replace(/\b(PRECINCT|PCT|AVCB|CB|ACB)\b.*$/, " ").replace(/\b0*\d+[A-Z]*\s*$/, " ").replace(/\b(CHARTER|OF|CITY|VILLAGE)\b/g, " ").replace(/\bTWP\b/g, "TOWNSHIP");
  const town = place.includes("TOWNSHIP");
  return `${place.replace("TOWNSHIP", " ").replace(/\s+/g, " ").trim()}${town ? " TOWNSHIP" : ""} ${ward}-${number}${board ? " BOARD" : ""}`;
}

/** The name a state's precincts are collected and looked up by. */
export const unitName = (stateCode: string) => (row: Pick<PrecinctRow, "county" | "precinct">): string => stateCode === "MI" ? `${row.county}|${michiganPrecinct(row.precinct)}` : crossYearUnit(row);

const WORDS: Readonly<Record<string, string>> = {
  VOTING: "", DISTRICT: "", DIST: "", THE: "", AND: "", OF: "", NO: "", NUMBER: "", CITY: "", VOL: "", VOLUNTEER: "", SCHOOL: "SCH", ELEMENTARY: "ELEM", ELEMENTAR: "ELEM", CHURCH: "CH", BAPTIST: "BAPT", METHODIST: "METH", PRESBYTERIAN: "PRESB", PRES: "PRESB",
  UNITED: "UTD", DEPARTMENT: "DEPT", COMMUNITY: "COMM", COM: "COMM", CENTER: "CTR", CENTE: "CTR", CNTR: "CTR", CNT: "CTR", BUILDING: "BLDG", STATION: "STA", NORTH: "N", SOUTH: "S", EAST: "E", WEST: "W", SAINT: "ST", MOUNT: "MT", ROAD: "RD", RECREATION: "REC", SENIOR: "SR",
  ACTIVITY: "ACT", ACTIVITIES: "ACT", CIVIC: "CVC", PUBLIC: "PUB", SPRINGS: "SPGS", SPGS: "SPGS", CHRISTIAN: "CHRISTIAN", FIRST: "1", SECOND: "2", THIRD: "3", FOURTH: "4", FIFTH: "5", COUNTY: "CO", COURTHOUSE: "CTHSE",
};
const PHRASES: readonly (readonly [RegExp, string])[] = [[/\bC ?O ?C\b/g, "CH CHRIST"], [/\bU ?M ?C\b/g, "UTD METH CH"], [/\b(V ?F ?D|F ?D|FIRE (DEPARTMENT|DEPT|HOUSE|STATION|STA))\b/g, "FIRE"], [/\bFIREHOUSE\b/g, "FIRE"]];
/** A polling place's name with its common abbreviations written one way. */
export function placeName(value: string): string {
  let text = value.toUpperCase().replace(/['’.]/g, "").replace(/[^A-Z0-9]+/g, " ").replace(/\b0+(?=\d)/g, "").replace(/\b(\d+)(ST|ND|RD|TH)\b/g, "$1");
  for (const [pattern, word] of PHRASES) text = text.replace(pattern, word);
  return precinctName(text).split(" ").map((word) => WORDS[word] ?? word).filter(Boolean).join(" ");
}

/** How alike two names are, from 0 to 1: shared pairs of letters. */
function likeness(left: string, right: string): number {
  const pairs = (value: string): Map<string, number> => { const text = value.replace(/ /g, ""), out = new Map<string, number>(); for (let index = 0; index < text.length - 1; index++) out.set(text.slice(index, index + 2), (out.get(text.slice(index, index + 2)) ?? 0) + 1); return out; };
  const one = pairs(left), two = pairs(right); let shared = 0, all = 0;
  for (const [pair, count] of one) { shared += Math.min(count, two.get(pair) ?? 0); all += count; }
  for (const count of two.values()) all += count;
  const numbers = (value: string): string => (value.match(/\d+/g) ?? []).join(" "), words = [left.split(" "), right.split(" ")].map((list) => new Set(list)), [few, many] = words[0]!.size <= words[1]!.size ? [words[0]!, words[1]!] : [words[1]!, words[0]!];
  if (numbers(left) && numbers(right) && numbers(left) !== numbers(right)) return 0;
  const inside = few.size >= 2 && [...few].every((word) => many.has(word)) ? 0.85 : 0;
  return Math.max(inside, all ? (2 * shared) / all : 0);
}

const CLOSE = 0.72, CLEARLY = 0.08;
/**
 * Alabama: pairs up one county's leftover names. A code of three digits or
 * more that both files give one precinct settles it; otherwise two names pair
 * when each is clearly the other's closest.
 */
export function pairNames(left: readonly string[], right: readonly string[]): Map<string, string> {
  const pairs = new Map<string, string>(), taken = new Set<string>();
  const once = (keyOf: (name: string) => string | undefined): void => {
    const group = (names: readonly string[]): Map<string, string[]> => { const out = new Map<string, string[]>(); for (const name of names) { const key = keyOf(name); if (key) out.set(key, [...(out.get(key) ?? []), name]); } return out; };
    const ours = group(left.filter((name) => !pairs.has(name))), theirs = group(right.filter((name) => !taken.has(name)));
    for (const [key, names] of ours) { const others = theirs.get(key); if (names.length === 1 && others?.length === 1) { pairs.set(names[0]!, others[0]!); taken.add(others[0]!); } }
  };
  once((name) => name.match(/\b\d{3,4}\b/)?.[0]);
  once(placeName);
  const ours = left.filter((name) => !pairs.has(name)), theirs = right.filter((name) => !taken.has(name)), score = new Map(ours.map((name) => [name, new Map(theirs.map((other) => [other, likeness(placeName(name), placeName(other))]))]));
  const best = (values: readonly (readonly [string, number])[]): string | undefined => { const [first, second] = [...values].sort((one, two) => two[1] - one[1]); return first && first[1] >= CLOSE && first[1] - (second?.[1] ?? 0) >= CLEARLY ? first[0] : undefined; };
  for (const name of ours) {
    const other = best([...score.get(name)!]);
    if (other && best(ours.map((item) => [item, score.get(item)!.get(other)!])) === name) pairs.set(name, other);
  }
  return pairs;
}

/** A whole place as one precinct: its votes for the legislature, added up. */
function wholePlace(list: readonly PrecinctUnit[]): PrecinctUnit {
  const offices = new Map<PrecinctOffice, Map<string, SideVotes>>();
  for (const unit of list) for (const [office, districts] of unit.offices) for (const [district, votes] of districts) {
    const into = offices.get(office) ?? new Map<string, SideVotes>(), sum = into.get(district) ?? { democratic: 0, republican: 0, other: 0 };
    offices.set(office, into.set(district, { democratic: sum.democratic + votes.democratic, republican: sum.republican + votes.republican, other: sum.other + votes.other }));
  }
  return { ...list[0]!, offices, races: offices };
}

/**
 * Michigan: cities number their precincts straight through their wards, and
 * not every file names the ward. A precinct that cannot be told apart votes as
 * its whole place did, which is exact where the place lies in one district.
 * Many places merged and renumbered theirs before 2026, and some counties'
 * before 2024: there that goes for every precinct.
 */
function michiganMatcher(others: ReadonlyMap<string, PrecinctUnit>, renumbered: boolean): (unit: PrecinctUnit) => PrecinctUnit | undefined {
  const parts = (unit: PrecinctUnit): { place: string; number: string; ward: string } => { const [, place, ward, number] = michiganPrecinct(unit.precinct).match(/^(.*) (\d+)-(\d+(?: BOARD)?)$/) ?? [, michiganPrecinct(unit.precinct), "", ""]; return { place: `${unit.county}|${place}`, number: number!, ward: ward! }; };
  const places = new Map<string, PrecinctUnit[]>();
  for (const unit of others.values()) { const { place } = parts(unit); places.set(place, [...(places.get(place) ?? []), unit]); }
  const whole = new Map([...places].map(([place, list]) => [place, wholePlace(list)]));
  return (unit) => {
    const { place, number, ward } = parts(unit), list = places.get(place) ?? [];
    const same = renumbered ? [] : list.filter((other) => parts(other).number === number), found = same.length === 1 ? same[0] : same.find((other) => parts(other).ward === ward);
    return found ?? whole.get(place);
  };
}

/** New York's counties write "Town of Union 20", "Union 20" or "Union 20 LD 1" for one election district. The short name counts only where one district on each side has it. */
function newYorkMatcher(units: readonly PrecinctUnit[], others: ReadonlyMap<string, PrecinctUnit>, exact: (unit: PrecinctUnit) => PrecinctUnit | undefined): (unit: PrecinctUnit) => PrecinctUnit | undefined {
  const short = (unit: PrecinctUnit): string => `${unit.county}|${precinctName(unit.precinct).replace(/^(TOWN|CITY|VILLAGE) (OF )?/, "").replace(/ LD \d+$/, "").replace(/\b(ED|DISTRICT|DIST) (?=\d)/g, "")}`;
  const once = (list: Iterable<PrecinctUnit>): Map<string, PrecinctUnit | null> => { const out = new Map<string, PrecinctUnit | null>(); for (const unit of list) { const name = short(unit); out.set(name, out.has(name) ? null : unit); } return out; };
  const ours = once(units), theirs = once(others.values());
  return (unit) => exact(unit) ?? (ours.get(short(unit)) === unit ? theirs.get(short(unit)) ?? undefined : undefined);
}

/** Looks a precinct up in another election's file. `renumbered`: Michigan's numbers changed since, so only its places can be told apart. */
export function precinctMatcher(stateCode: string, units: Iterable<PrecinctUnit>, others: ReadonlyMap<string, PrecinctUnit>, renumbered: boolean): (unit: PrecinctUnit) => PrecinctUnit | undefined {
  if (stateCode === "MI") return michiganMatcher(others, renumbered);
  const nameOf = unitName(stateCode), exact = (unit: PrecinctUnit): PrecinctUnit | undefined => others.get(nameOf(unit));
  if (stateCode === "NY") return newYorkMatcher([...units], others, exact);
  if (stateCode !== "AL") return exact;
  const list = [...units], known = new Set(list.map(exact)), left = new Map<string, string[]>(), right = new Map<string, Map<string, PrecinctUnit>>(), found = new Map<string, PrecinctUnit>();
  for (const unit of list) if (!exact(unit)) left.set(unit.county, [...(left.get(unit.county) ?? []), unit.precinct]);
  for (const unit of others.values()) if (!known.has(unit)) right.set(unit.county, (right.get(unit.county) ?? new Map<string, PrecinctUnit>()).set(unit.precinct, unit));
  for (const [county, names] of left) for (const [name, other] of pairNames(names, [...(right.get(county)?.keys() ?? [])])) found.set(`${county}|${name}`, right.get(county)!.get(other)!);
  return (unit) => exact(unit) ?? found.get(`${unit.county}|${unit.precinct}`);
}
