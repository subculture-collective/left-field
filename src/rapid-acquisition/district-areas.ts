import { gunzipSync } from "node:zlib";

import { readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";

/**
 * Which counties, cities and towns each district covers, and which districts
 * overlap, counted in people.
 *
 * Every 2020 census block has a population, a county and a city or town, and
 * the Census Bureau's block files say which congressional and legislative
 * district it is in on the lines used in November 2026. Adding up the blocks
 * that share all of those gives one row per combination, so any two of them
 * can be compared without a map. Mississippi drew new legislative districts in
 * December 2026; its rows are for those (`mississippi-2027-districts.ts`).
 *
 * A block's community is the incorporated place it is in. Outside one it is
 * the town or township, in the twelve states where those are governments in
 * their own right, and elsewhere the unincorporated place the Census names.
 * Open country in the other states has none.
 */
export const DISTRICT_AREAS = {
  manifestId: "census-district-areas-2026-upstream-manifest",
  namesId: "census-district-areas-2026-names",
  partsId: "census-district-areas-2026-parts",
  /** Mississippi's rows on the lines of 2027. */
  newPartsId: "ms-2027-district-areas-parts",
  directory: "data/source/district-areas-2026",
} as const;
export const NAMES_HEADER = "CODE|STATE|NAME|FULL_NAME|PEOPLE";
export const PARTS_HEADER = "STATE|COUNTY|COMMUNITY|CD|SLDU|SLDL|PEOPLE";
/** States whose towns and townships govern the land outside cities. */
export const TOWN_STATES: ReadonlySet<string> = new Set(["CT", "ME", "MA", "MI", "MN", "NH", "NJ", "NY", "PA", "RI", "VT", "WI"]);

/** "C36061" for a county, "P3651000" for an incorporated or named place, "T3605934000" for a town (county and subdivision). */
export interface Area { readonly code: string; readonly stateCode: string; readonly name: string; readonly fullName: string; readonly people: number; readonly kind: "county" | "place" | "town" }
export interface AreaPart { readonly stateCode: string; readonly county: string; readonly community: string; readonly congressional: string; readonly upper: string; readonly lower: string; readonly people: number }
export interface DistrictAreas { readonly areas: ReadonlyMap<string, Area>; readonly parts: readonly AreaPart[] }

const fail = (code: string): never => { throw new Error(`DISTRICT_AREAS_${code}`); };
const KINDS = { C: "county", P: "place", T: "town" } as const;
const rowsOf = (text: string, header: string): string[][] => {
  const [first, ...lines] = text.trimEnd().split("\n"), width = header.split("|").length;
  if (first !== header) fail("HEADER");
  return lines.map((line) => { const cells = line.split("|"); if (cells.length !== width || !/^\d+$/.test(cells[width - 1]!)) fail("ROW"); return cells; });
};

export function parseDistrictAreas(names: string, parts: string): DistrictAreas {
  const areas = new Map<string, Area>();
  for (const [code, stateCode, name, fullName, people] of rowsOf(names, NAMES_HEADER) as [string, string, string, string, string][]) {
    const kind = KINDS[code[0] as keyof typeof KINDS] ?? fail(`KIND:${code}`);
    if (areas.has(code)) fail(`AREA_DUPLICATE:${code}`);
    areas.set(code, { code, stateCode, name, fullName, people: Number(people), kind });
  }
  const read = (rowsOf(parts, PARTS_HEADER) as [string, string, string, string, string, string, string][]).map(([stateCode, county, community, congressional, upper, lower, people]): AreaPart => ({ stateCode, county, community, congressional, upper, lower, people: Number(people) }));
  const counted = new Map<string, number>();
  for (const part of read) for (const code of [part.county, part.community]) if (code) counted.set(code, (counted.get(code) ?? 0) + part.people);
  for (const area of areas.values()) if (counted.get(area.code) !== area.people) fail(`PEOPLE:${area.code}:${counted.get(area.code)}:${area.people}`);
  if (counted.size !== areas.size) fail("AREA_UNNAMED");
  return { areas, parts: read };
}

const namesText = (areas: readonly Area[]): string => `${[NAMES_HEADER, ...areas.map((area) => [area.code, area.stateCode, area.name, area.fullName, area.people].join("|"))].join("\n")}\n`;

export function readDistrictAreas(root = process.cwd(), lock: SourceLock = readSourceLock(root)): DistrictAreas {
  const text = (id: string): string => gunzipSync(readRetainedSource(lock, id, root).bytes).toString("utf8");
  const { areas, parts } = parseDistrictAreas(text(DISTRICT_AREAS.namesId), text(DISTRICT_AREAS.partsId)), before = parts.filter(({ stateCode }) => stateCode === "MS"), names = [...areas.values()].filter(({ stateCode }) => stateCode === "MS");
  // Parsing them with the state's names checks that every county and city has the same people as before.
  const now = parseDistrictAreas(namesText(names), text(DISTRICT_AREAS.newPartsId)).parts;
  return { areas, parts: parts.flatMap((part) => part === before[0] ? now : part.stateCode === "MS" ? [] : [part]) };
}
