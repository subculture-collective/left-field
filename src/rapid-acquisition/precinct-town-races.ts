import { districtName, precinctName, sideTotal, type PrecinctOffice, type PrecinctUnit, type SideVotes } from "./precinct-vote-allocation";

/**
 * Vermont's 2024 file splits a town between House districts for president and
 * Congress, under precincts named for the district ("Chittenden 13" in
 * Burlington), but lists the House races, and some Senate ones, once for the
 * whole town. These move each race to the precinct it belongs to.
 */
type Offices = PrecinctUnit["offices"];
const give = (offices: Offices, office: PrecinctOffice, district: string, votes: SideVotes, share: number): void => {
  const districts = offices.get(office) ?? new Map<string, SideVotes>();
  offices.set(office, districts.set(district, { democratic: votes.democratic * share, republican: votes.republican * share, other: votes.other * share }));
};
/** Essex lies in two Senate districts. Its ballot counts settle which: 8,878 times three seats in Chittenden Central, 5,614 times one in Chittenden North. */
const SENATE_BY_HOUSE: Readonly<Record<string, Readonly<Record<string, string>>>> = { ESSEX: { "chittenden 23": "chittenden central", "chittenden 24": "chittenden north" } };

export function placeTownRaces(units: ReadonlyMap<string, PrecinctUnit>): void {
  const towns = new Map<string, PrecinctUnit[]>();
  for (const unit of units.values()) { const key = `${unit.county}|${unit.jurisdiction.toUpperCase()}`; towns.set(key, [...(towns.get(key) ?? []), unit]); }
  for (const list of towns.values()) for (const town of list) {
    if (sideTotal(town.president) > 0) continue;
    const voted = list.filter((unit) => sideTotal(unit.president) > 0), named = (district: string): PrecinctUnit[] => voted.filter((unit) => `${districtName(unit.precinct)} `.startsWith(`${district} `));
    const move = (office: PrecinctOffice, district: string, targets: readonly PrecinctUnit[]): void => {
      const all = targets.reduce((sum, unit) => sum + sideTotal(unit.president), 0);
      if (all === 0) return;
      for (const from of ["offices", "races"] as const) {
        const votes = town[from].get(office)?.get(district);
        if (votes) for (const unit of targets) give(unit[from], office, district, votes, sideTotal(unit.president) / all);
        town[from].get(office)?.delete(district);
        if (town[from].get(office)?.size === 0) town[from].delete(office);
      }
    };
    for (const district of [...(town.offices.get("lower")?.keys() ?? [])]) move("lower", district, named(district));
    const open = voted.filter((unit) => !unit.offices.has("upper")), senate = [...(town.offices.get("upper")?.keys() ?? [])], known = SENATE_BY_HOUSE[town.jurisdiction.toUpperCase()];
    if (senate.length === 1) move("upper", senate[0]!, open);
    else if (known) for (const district of senate) move("upper", district, Object.entries(known).filter(([, name]) => name === district).flatMap(([house]) => named(house)));
  }
}

/** Hawaii names each precinct for its House district: "02-01" is in the second, whether or not that seat had a race. */
export function placeByHouseDistrictName(units: ReadonlyMap<string, PrecinctUnit>): void {
  for (const unit of units.values()) {
    const district = unit.precinct.match(/^0*(\d+)-\d+/)?.[1];
    if (district && !unit.offices.has("lower")) unit.offices.set("lower", new Map([[district, { ...unit.president }]]));
  }
}

const LEGISLATURE = ["lower", "upper"] as const;
/**
 * Maine counts a small township's votes with a neighboring town's for
 * president ("Caribou/Connor Twp"), and apart for the legislature. The joint
 * precinct gets the races of both.
 */
export function placeJointTowns(units: ReadonlyMap<string, PrecinctUnit>): void {
  const apart = new Map<string, PrecinctUnit>();
  for (const unit of units.values()) if (sideTotal(unit.president) === 0) apart.set(`${unit.county}|${precinctName(unit.precinct)}`, unit);
  for (const unit of units.values()) {
    const [town, joined, ...rest] = unit.precinct.split("/").map((part) => precinctName(part));
    if (!town || !joined || rest.length || sideTotal(unit.president) === 0) continue;
    const parts = [town, joined, `${town} ${joined}`].flatMap((name) => apart.get(`${unit.county}|${name}`) ?? []);
    for (const office of LEGISLATURE) for (const from of ["offices", "races"] as const) {
      if (unit[from].has(office)) continue;
      const sums = new Map<string, SideVotes>();
      for (const part of parts) for (const [district, votes] of part[from].get(office) ?? []) { const sum = sums.get(district) ?? { democratic: 0, republican: 0, other: 0 }; for (const side of ["democratic", "republican", "other"] as const) sum[side] += votes[side]; sums.set(district, sum); }
      if (sums.size) unit[from].set(office, sums);
    }
  }
}

/** Takes the legislative races away from a county's leftover count ("COUNTY TOTALS" in Illinois: write-ins, one race's two votes beside another's 12,000), and any race whose district does not reach the county, which is a misprinted number. Returns the votes for president in the precincts changed. */
export function dropWrongRaces(units: ReadonlyMap<string, PrecinctUnit>, reaches: (office: "lower" | "upper", district: string, county: string) => boolean): number {
  let votes = 0;
  for (const unit of units.values()) for (const office of ["us_house", ...LEGISLATURE] as const) {
    const districts = [...(unit.offices.get(office)?.keys() ?? [])], wrong = /^COUNTY TOTALS?$/i.test(unit.precinct.trim()) ? districts : office === "us_house" ? [] : districts.filter((district) => !reaches(office, district, unit.county));
    if (!wrong.length) continue;
    votes += sideTotal(unit.president);
    for (const from of ["offices", "races"] as const) { for (const district of wrong) unit[from].get(office)?.delete(district); if (unit[from].get(office)?.size === 0) unit[from].delete(office); }
  }
  return votes;
}

/**
 * Two of Indiana's 2024 county files count their votes twice. St. Joseph lists
 * every precinct by its number and again by its name and number. Hendricks
 * adds the county's totals to its last precinct, so that line holds every
 * other precinct's votes and twice its own.
 */
export function countOnce(units: Map<string, PrecinctUnit>): void {
  const inCounty = (county: string): [string, PrecinctUnit][] => [...units].filter(([, unit]) => unit.county === county), joseph = inCounty("18141"), hendricks = inCounty("18063");
  for (const [key, unit] of joseph) if (/^\d+$/.test(unit.precinct) && joseph.some(([, other]) => other !== unit && other.precinct.endsWith(` ${unit.precinct}`) && sideTotal(other.president) === sideTotal(unit.president))) units.delete(key);
  const most = hendricks.map(([, unit]) => unit).sort((left, right) => sideTotal(right.president) - sideTotal(left.president))[0], rest = hendricks.map(([, unit]) => unit).filter((unit) => unit !== most);
  if (!most || sideTotal(most.president) <= rest.reduce((sum, unit) => sum + sideTotal(unit.president), 0)) return;
  const own = (votes: SideVotes, of: (unit: PrecinctUnit) => SideVotes | undefined): void => { for (const side of ["democratic", "republican", "other"] as const) votes[side] = Math.max(0, votes[side] - rest.reduce((sum, unit) => sum + (of(unit)?.[side] ?? 0), 0)) / 2; };
  own(most.president, (unit) => unit.president);
  for (const from of ["offices", "races"] as const) for (const [office, districts] of most[from]) for (const [district, votes] of [...districts]) { own(votes, (unit) => unit[from].get(office)?.get(district)); if (sideTotal(votes) === 0) districts.delete(district); }
}
