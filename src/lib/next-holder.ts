import { ballotName } from "./close-primaries";
import { newMemberFor } from "./new-members";
import { successorFor } from "./open-seats";
import type { SeatFacts } from "./seat-facts";
import { specialFor } from "./special-elections";
import { stateLegislativeSeatRecord } from "./state-legislative-seat-record";

/** Whoever holds the seat once everybody elected in 2026 is sworn in, and those who leave for another office are replaced. `name` is null where the record does not say which winner took it. */
export interface Next { readonly name: string | null; readonly party: SeatFacts["party"]; readonly isNew: boolean; /** Chosen to serve until an election, not elected to this seat. */ readonly appointed?: true }

/** Who takes the seat in January 2027, from the result and not from a guess: the holder, unless somebody else won. */
export function nextHolder(seat: SeatFacts): Next {
  const { general, primary, holder, party } = seat, one = newMemberFor(seat.id), same: Next = { name: holder, party, isNew: false };
  if (one) return { name: one.name, party: one.party, isNew: true };
  const chosen = specialFor(seat.id)?.successor ?? successorFor(seat.id);
  if (chosen && chosen.name !== holder) return { ...chosen, isNew: true, appointed: true };
  if (general?.winner) return general.year === 2026 && !general.winner.holds ? { name: general.winner.name, party: general.winner.party, isNew: true } : same;
  if (seat.chamber !== "state_house" && seat.chamber !== "state_senate") return same;
  if (general?.year === 2026 && (general.won === false || general.holderReason !== null)) {
    const ballot = stateLegislativeSeatRecord(seat.id)?.lastGeneral.value, lines = (ballot?.candidates ?? []).filter(({ writeIn }) => !writeIn).sort((left, right) => (right.votes.value ?? 0) - (left.votes.value ?? 0)).slice(0, general.places);
    const parties = [...new Set(lines.map((line) => line.party.value))], won = parties.length === 1 ? parties[0] : null;
    return { name: lines.length === 1 ? ballotName(lines[0]!.name) : null, party: won === "Democratic" || won === "Republican" ? won : lines.length === 1 && won ? "Other" : party, isNew: true };
  }
  return primary?.year === 2026 && primary.won === false && general?.year !== 2026 ? { name: null, party, isNew: true } : same;
}
