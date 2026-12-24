import { declaredFor, declaredSaid } from "./declared-candidates";
import { filingCalendarFile, filingEntryFor, type FilingEntry } from "./filing-calendar";
import { NEWS_THROUGH, NEWS_WEEKS, newsForSeat, newsQuerySearch, storiesAbout } from "./member-news";
import { registeredFor } from "./registered-candidates";
import { CHAMBER_NAMES, seatFactsFor, type SeatFacts } from "./seat-facts";
import { generalWords, presidentWords } from "./seat-words";
import { publicOrigin } from "./seo";
import { unionsFor } from "./union-elections";
import type { WatchedSeat, WatchReply } from "./watch-list";

const NOTES = { printed: null, law: "Worked out from state law; not published yet", open: null } as const;

function primaryWords({ primary }: SeatFacts): string | null {
  if (!primary) return null;
  if (!primary.contested && !primary.holderReason) return `unopposed, ${primary.year}`;
  return primary.share === null ? `holder not on the ballot, ${primary.year}` : `${primary.won === false ? "lost with " : ""}${primary.share.toFixed(1)}%, ${primary.year}`;
}

/** Headlines a seat's row can show: enough to list three new ones and say there are more. */
const HEADLINES = 4;
function newsOf(seat: SeatFacts): WatchedSeat["news"] {
  const followed = newsForSeat(seat), one = followed[followed.length - 1];
  if (!one) return null;
  const headlines = storiesAbout(one.key).filter(({ w }) => w.includes(one.key)).slice(0, HEADLINES).map(({ d, t, u, o }) => ({ date: d, title: t, url: u, paper: o }));
  return { winner: one.elect ? one.name : null, stories: one.recent, weeks: NEWS_WEEKS, headlines, all: `/in-the-news${newsQuerySearch({ name: one.name, state: one.seat.stateCode })}#list` };
}

export function watchedSeat(seat: SeatFacts, entry: FilingEntry | null = filingEntryFor(seat)): WatchedSeat {
  const registered = registeredFor(seat), unions = unionsFor(seat, 0)?.inside ?? null;
  return {
    id: seat.id, label: seat.label, office: CHAMBER_NAMES[seat.chamber], stateCode: seat.stateCode, holder: seat.holder, party: seat.party, nextElection: seat.nextElection,
    score: seat.score, rank: seat.rank, unscoredReason: seat.unscoredReason,
    filing: entry?.deadline.date ?? null, filingTime: entry?.deadline.time ?? null, filingNote: entry ? NOTES[entry.deadline.basis] : null, primary: entry?.primary.date ?? null,
    lastPrimary: primaryWords(seat), lastGeneral: seat.general ? `${generalWords(seat.general)}, ${seat.general.year}` : null, president: seat.president ? presidentWords(seat.president) : null,
    registered: registered ? registered.candidates.filter(({ standing }) => standing !== "holder").map(({ name, party, active }) => ({ name, party, active })) : null,
    running: declaredFor(seat)?.others.map((row) => ({ name: row.name, said: declaredSaid(row) })) ?? null,
    unionElections: unions?.elections ?? null, unionWins: unions?.won ?? null, newsThrough: NEWS_THROUGH, news: newsOf(seat),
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
