import { filingCalendarFile, filingEntryFor, type FilingEntry } from "./filing-calendar";
import { registeredFor } from "./registered-candidates";
import { CHAMBER_NAMES, seatFactsFor, type SeatFacts } from "./seat-facts";
import { generalWords, presidentWords } from "./seat-words";
import { publicOrigin } from "./seo";
import { unionsFor } from "./union-elections";
import type { WatchedSeat, WatchReply } from "./watch-list";

const NOTES = { printed: null, law: "Worked out from state law; not published yet", open: null } as const;

function primaryWords({ primary }: SeatFacts): string | null {
  if (!primary) return null;
  if (!primary.contested) return `unopposed, ${primary.year}`;
  return primary.share === null ? `holder not on the ballot, ${primary.year}` : `${primary.won === false ? "lost with " : ""}${primary.share.toFixed(1)}%, ${primary.year}`;
}

export function watchedSeat(seat: SeatFacts, entry: FilingEntry | null = filingEntryFor(seat)): WatchedSeat {
  const registered = registeredFor(seat), unions = unionsFor(seat, 0)?.inside ?? null;
  return {
    id: seat.id, label: seat.label, office: CHAMBER_NAMES[seat.chamber], stateCode: seat.stateCode, holder: seat.holder, party: seat.party, nextElection: seat.nextElection,
    score: seat.score, rank: seat.rank, unscoredReason: seat.unscoredReason,
    filing: entry?.deadline.date ?? null, filingTime: entry?.deadline.time ?? null, filingNote: entry ? NOTES[entry.deadline.basis] : null, primary: entry?.primary.date ?? null,
    lastPrimary: primaryWords(seat), lastGeneral: seat.general ? `${generalWords(seat.general)}, ${seat.general.year}` : null, president: seat.president ? presidentWords(seat.president) : null,
    registered: registered ? registered.candidates.filter(({ standing }) => standing !== "holder").map(({ name, party, active }) => ({ name, party, active })) : null,
    unionElections: unions?.elections ?? null, unionWins: unions?.won ?? null,
  };
}

/** Today's facts for the seats asked about, and one calendar file with their dates. */
export function watchReply(ids: readonly string[]): WatchReply {
  const found = ids.flatMap((id) => { const seat = seatFactsFor(id); return seat ? [{ seat, entry: filingEntryFor(seat) }] : []; });
  return {
    seats: found.map(({ seat, entry }) => watchedSeat(seat, entry)),
    unknown: ids.filter((id) => !seatFactsFor(id)),
    calendar: filingCalendarFile([...new Set(found.flatMap(({ entry }) => entry ? [entry] : []))], `${publicOrigin}/calendar`),
  };
}
