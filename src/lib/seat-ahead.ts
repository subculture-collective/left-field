import { fmtDay } from "./dates";
import { daysUntil } from "./filing-calendar";
import { LIMIT_RULES, openSeatFor, termLimitFor } from "./open-seats";
import type { SeatFacts } from "./seat-facts";
import { holderSentence } from "./seat-words";
import { specialFor } from "./special-elections";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

/** What is known about who will be on the ballot next: a special election, an open seat, or a term limit further off. */
export interface SeatAhead {
  readonly kind: "special" | "open" | "limit";
  readonly label: string;
  readonly text: string;
  readonly source: Readonly<{ label: string; url: string }> | null;
  readonly page: string;
}

export function seatAhead(seat: SeatFacts, now = new Date()): SeatAhead | null {
  const race = specialFor(seat.id, now);
  if (race) {
    const { date, filingDeadline } = race, shut = filingDeadline !== null && daysUntil(filingDeadline, now) < 0;
    const when = date ? `voters fill this seat early, on ${fmtDay(date)}.${filingDeadline ? shut ? " Filing has closed." : ` Candidates file by ${fmtDay(filingDeadline)}.` : ""}` : `voters will fill this seat early. ${race.dateNote ?? "No date is set."}`;
    const url = race.official ?? race.source?.url;
    return { kind: "special", label: "Special election", text: `${when} ${holderSentence(race.holder, race.why)}`, source: url ? { label: race.official ? "Official page" : race.source!.publisher, url } : null, page: `/special-elections#${race.id}` };
  }
  const open = openSeatFor(seat.id), name = US_STATE_NAMES[seat.stateCode]!, rule = LIMIT_RULES[seat.stateCode]?.rule, state = seat.chamber === "state_house" || seat.chamber === "state_senate";
  const page = `/open-seats?state=${seat.stateCode}&party=all`;
  if (open) {
    const pending = open.resultPending ? " The record kept here has no 2026 result for the seat, so somebody else may have won it." : "";
    const text = open.kind === "limit" && state ? `${seat.holder} cannot run again. ${name} allows ${rule}.${pending}` : open.kind === "limit" ? `${seat.holder} cannot run again. ${open.why}` : holderSentence(seat.holder, open.why);
    return { kind: "open", label: `No incumbent in ${open.year}`, text, source: open.source, page: open.year > 2028 ? `${page}&year=${open.year}` : page };
  }
  const limit = termLimitFor(seat);
  if (!limit || !rule || (seat.nextElection !== null && limit.barredFrom <= seat.nextElection)) return null;
  return { kind: "limit", label: "Term limit", text: `${seat.holder} cannot run from ${limit.barredFrom}. ${name} allows ${rule}.`, source: null, page: `/open-seats#limits` };
}
