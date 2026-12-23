import { districtProfileFor, readDistrictProfiles, stateProfileFor, type DistrictProfiles } from "@/rapid-acquisition/district-profiles";
import { profileForSeat, seatFactsFor, type SeatFacts } from "@/lib/seat-facts";
import { districtKey } from "@/rapid-acquisition/state-legislative-roster";

import { buildTargets, type DistrictQuery, type ProfileForTargets, type TargetSet } from "./targets";

/**
 * Server-only: reads the retained Census package from disk. Nothing here needs a database.
 * The client component receives plain target sets and never imports this file.
 */

let cached: DistrictProfiles | null = null;
const profiles = (): DistrictProfiles => (cached ??= readDistrictProfiles());

export interface Lookup {
  readonly targets: TargetSet | null;
  /** Plain message to show above the tool when a district was asked for and not found. */
  readonly notice: string | null;
}

const CHAMBER_WORD = { lower: "lower chamber", upper: "upper chamber", unicameral: "legislature" } as const;

export function lookupTargets(query: DistrictQuery, read: () => DistrictProfiles = profiles): Lookup {
  if (query.kind === "none") return { targets: null, notice: null };
  if (query.kind === "invalid") return { targets: null, notice: query.message };
  let data: DistrictProfiles;
  try { data = read(); } catch {
    return { targets: null, notice: "The Census district figures could not be read, so targets are not filled in. Enter your own, or try again later." };
  }
  if (query.kind === "house") {
    const profile = districtProfileFor(data, query.label);
    return profile ? { targets: buildTargets(profile as ProfileForTargets, "house", profile.name, `house:${query.label}`), notice: null } : { targets: null, notice: `No U.S. House district ${query.label} in the Census package. Check the state and number, or enter targets by hand.` };
  }
  if (query.kind === "state") {
    const profile = stateProfileFor(data, query.stateCode);
    return profile ? { targets: buildTargets(profile as ProfileForTargets, "state", profile.name, `state:${query.stateCode}`), notice: null } : { targets: null, notice: `No state "${query.stateCode}" in the Census package.` };
  }
  const profile = districtProfileFor(data, { stateCode: query.stateCode, chamber: query.chamber, districtKey: districtKey(query.district) });
  return profile
    ? { targets: buildTargets(profile as ProfileForTargets, "state-seat", profile.name, `seat:${query.stateCode}:${query.chamber}:${query.district}`), notice: null }
    : { targets: null, notice: `No ${query.stateCode} ${CHAMBER_WORD[query.chamber]} district "${query.district}" in the Census package. Check the number or name, or enter targets by hand.` };
}

/** A seat's page links here with its id. The people come from the same Census package. */
export function lookupSeat(id: string): Lookup & { readonly seat: SeatFacts | null } {
  const seat = seatFactsFor(id);
  if (!seat) return { seat: null, targets: null, notice: "No seat has that address. Search for it on Find a seat, or enter targets by hand." };
  const profile = profileForSeat(seat);
  if (!profile) return { seat, targets: null, notice: `${seat.peopleReason ?? "The Census package has no figures for this district."} Enter targets by hand.` };
  return { seat, targets: buildTargets(profile as ProfileForTargets, profile.level === "state" ? "state" : seat.chamber === "house" ? "house" : "state-seat", seat.label, `seat:${seat.id}`), notice: null };
}

export interface StateTargets {
  readonly code: string;
  readonly name: string;
  readonly targets: TargetSet;
}

/** Targets for the fifty states and DC, for the state selector. Empty when the package cannot be read. */
export function stateTargets(read: () => DistrictProfiles = profiles): StateTargets[] {
  let data: DistrictProfiles;
  try { data = read(); } catch { return []; }
  return data.rows
    .filter((row) => row.level === "state")
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((row) => {
      const profile = stateProfileFor(data, row.stateCode);
      return profile ? [{ code: row.stateCode, name: row.name, targets: buildTargets(profile as ProfileForTargets, "state", row.name, `state:${row.stateCode}`) }] : [];
    });
}
