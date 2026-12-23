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
export const presidentWords = (president: SeatPresident): string => president.margin === 0 ? "Tied" : `${president.margin > 0 ? "Harris" : "Trump"} +${Math.abs(president.margin).toFixed(1)}`;

/** The word for one person: "a Democrat", "a Republican". */
export const partyNoun = (party: SeatFacts["party"]): string => party === "Democratic" ? "Democrat" : party;

/** "Jeff Tate resigned November 13, 2026." from a reason that starts with its verb. */
export function holderSentence(holder: string, why: string): string {
  const verb = /^(?:\w+ing|Not)\b/.test(why) ? " is " : /^Declared\b/.test(why) ? " was " : " ";
  return `${holder}${verb}${why.charAt(0).toLowerCase()}${why.slice(1)}`;
}

/** "a, b and c". */
export const listed = (items: readonly string[]): string => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
