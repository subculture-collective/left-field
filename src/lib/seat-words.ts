import { formatPartisanMargin } from "./house-priority-index";
import type { SeatFacts, SeatGeneral, SeatPresident } from "./seat-facts";

/** What the general says about the parties, for a list; the seat's own page gives the holder's votes. */
export function generalWords(general: SeatGeneral): string {
  if (!general.contested) return general.democrats === 0 && general.republicans === 1 ? "Republican unopposed" : general.republicans === 0 && general.democrats === 1 ? "Democrat unopposed" : "Uncontested";
  if (general.democrats === 0 && general.republicans === 0) return "No Democrat or Republican";
  if (general.democrats === 0) return "No Democrat ran";
  if (general.republicans === 0) return "No Republican ran";
  return general.democraticMargin === null ? "No party margin" : formatPartisanMargin(general.democraticMargin);
}
export const presidentWords = (president: Pick<SeatPresident, "margin">): string => president.margin === 0 ? "Tied" : `${president.margin > 0 ? "Harris" : "Trump"} +${Math.abs(president.margin).toFixed(1)}`;

/** Why a presidential figure is an estimate, to follow "An estimate". */
export const estimateWords = (seat: Pick<SeatFacts, "stateCode">): string => seat.stateCode === "LA" ? "Louisiana counts early votes by parish, not by precinct" : seat.stateCode === "MS" ? "Mississippi drew its districts again in December 2026, and a precinct that two of them share is divided by where its adults live" : "many of its precincts are shared with neighboring districts";

/** The word for one person: "a Democrat", "a Republican". */
export const partyNoun = (party: SeatFacts["party"]): string => party === "Democratic" ? "Democrat" : party;

/** When the winner of the last general election takes over from the present holder; null once they have, or for a seat nobody new won. */
export function takesOffice(seat: Pick<SeatFacts, "chamber" | "general">, now = new Date()): string | null {
  const { general } = seat;
  if (!general?.winner || general.winner.holds || general.year !== 2026) return null;
  const governor = seat.chamber === "governor";
  return now.toISOString() < (governor ? "2027-02" : "2027-01-04") ? (governor ? "in January 2027" : "January 3, 2027") : null;
}
/** Who won the last general election for Congress or governor, and what became of the holder. */
export function electedWords(seat: Pick<SeatFacts, "chamber" | "general" | "holder">, now = new Date()): string | null {
  const { general, holder } = seat, winner = general?.winner;
  if (!general || !winner) return null;
  const share = winner.share === null ? "" : ` with ${winner.share.toFixed(1)}%`, race = `the ${general.year} general election`;
  if (winner.holds) return winner.share === null ? `${holder} was the only candidate in ${race}.` : `${holder} won ${race}${share}.`;
  const next = takesOffice(seat, now), who = winner.party === "Other" ? winner.name : `${winner.name}, a ${partyNoun(winner.party)},`;
  return `${who} won ${race}${share}${next ? ` and takes office ${next}` : ""}. ${holder} ${general.won === false ? `lost${general.share === null ? "" : ` with ${general.share.toFixed(1)}%`}` : "was not on that ballot"}.`;
}

/** "Jeff Tate resigned November 13, 2026." from a reason that starts with its verb. */
export function holderSentence(holder: string, why: string): string {
  const verb = /^(?:\w+ing|Not)\b/.test(why) ? " is " : /^Declared\b/.test(why) ? " was " : " ";
  return `${holder}${verb}${why.charAt(0).toLowerCase()}${why.slice(1)}`;
}

/** "a, b and c". */
export const listed = (items: readonly string[]): string => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
