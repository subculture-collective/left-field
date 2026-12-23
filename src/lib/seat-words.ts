import { formatPartisanMargin } from "./house-priority-index";
import type { SeatGeneral, SeatPresident } from "./seat-facts";

/** What the general says about the parties, for a list; the seat's own page gives the holder's votes. */
export function generalWords(general: SeatGeneral): string {
  if (!general.contested) return general.democrats === 0 && general.republicans === 1 ? "Republican unopposed" : general.republicans === 0 && general.democrats === 1 ? "Democrat unopposed" : "Uncontested";
  if (general.democrats === 0 && general.republicans === 0) return "No Democrat or Republican";
  if (general.democrats === 0) return "No Democrat ran";
  if (general.republicans === 0) return "No Republican ran";
  return general.democraticMargin === null ? "No party margin" : formatPartisanMargin(general.democraticMargin);
}
export const presidentWords = (president: SeatPresident): string => president.margin === 0 ? "Tied" : `${president.margin > 0 ? "Harris" : "Trump"} +${Math.abs(president.margin).toFixed(1)}`;
