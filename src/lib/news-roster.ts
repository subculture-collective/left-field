import { normalizeName } from "@/rapid-acquisition/holder-name-match";
import { newsKey } from "@/rapid-acquisition/member-news";

import { newMembers } from "./new-members";
import { seatFacts, type SeatFacts } from "./seat-facts";

/** Who the news file follows: everybody who holds a seat on this site, or won one in Congress or a governorship in November 2026, once each. */
export interface RosterMember { /** "NY/alexandria-ocasio-cortez": state and name, so that a move to another seat keeps the stories. */ readonly key: string; readonly name: string; readonly seat: SeatFacts; readonly party: SeatFacts["party"]; /** Won the seat in November 2026. */ readonly elect: boolean; /** The seat they hold today, if there is one here. */ readonly holds: string | null }

const federal = ({ chamber }: SeatFacts): boolean => chamber === "house" || chamber === "senate" || chamber === "governor";
/** State, first name and family name: "Sarah Garriott" and "Sarah Trone Garriott" of Iowa are one person. */
const sameName = (state: string, name: string): string => { const parts = normalizeName(name.replace(/[“"(][^”")]+[”")]/g, " ").replace(/,? (?:Jr|Sr|II|III|IV)\.?$/i, "")).split(" "); return `${state} ${parts[0]} ${parts.at(-1)}`; };

let all: readonly RosterMember[] | undefined;
export function newsRoster(): readonly RosterMember[] {
  if (all) return all;
  const holders = new Map<string, SeatFacts[]>(), out = new Map<string, RosterMember>();
  for (const seat of seatFacts()) if (seat.holder) { const id = sameName(seat.stateCode, seat.holder); holders.set(id, [...(holders.get(id) ?? []), seat]); }
  for (const [id, seats] of holders) {
    // Nobody holds two seats, so these are two people with one name. Papers mean the member of Congress; between two legislators there is no telling.
    const one = seats.length === 1 ? seats : seats.filter(federal); if (one.length !== 1) continue;
    out.set(id, { key: newsKey(one[0]!.stateCode, one[0]!.holder), name: one[0]!.holder, seat: one[0]!, party: one[0]!.party, elect: false, holds: one[0]!.id });
  }
  // Somebody who holds one seat and has won another is listed once, under the one they won.
  for (const { seat, name, party } of newMembers()) { const id = sameName(seat.stateCode, name); out.set(id, { key: newsKey(seat.stateCode, name), name, seat, party, elect: true, holds: out.get(id)?.holds ?? null }); }
  return (all = [...out.values()]);
}
export const isFederal = federal;
