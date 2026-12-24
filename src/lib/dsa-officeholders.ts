import file from "@/rapid-acquisition/dsa-officeholders.json";

import { placesInRegion } from "./district-areas";

/**
 * Members and endorsees of the Democratic Socialists of America who hold office, or won one in November 2026, from
 * Wikipedia's list. It is the only list that covers state legislatures and city councils nationwide. It misses people,
 * so a seat that is not on it says nothing about its holder.
 */
export interface DsaSeat { readonly seat: string; readonly name: string; readonly member: boolean; readonly endorsed: boolean; /** How many seats the district fills at once, where the count does not say which of them this person took. */ readonly oneOf?: number; /** The report it rests on, for somebody Wikipedia’s list misses. */ readonly source?: Readonly<{ publisher: string; date: string; url: string }> }
export interface DsaLocal { readonly area: string; readonly name: string; readonly office: string; /** Won in November 2026 and not sworn in when the list was read. */ readonly elected: boolean }
export const DSA_LIST: Readonly<{ url: string; readOn: string }> = { url: file.url, readOn: file.readOn };
const LOCAL: readonly DsaLocal[] = file.local, ADDED: readonly DsaSeat[] = [
  { seat: "seat_state_va_lower_77_1", name: "Charlie Schmidt", member: false, endorsed: true, source: { publisher: "The Richmonder", date: "2026-12-14", url: "https://www.richmonder.org/richmond-school-board-chair-will-run-against-dsa-backed-incumbent-in-statehouse-primary/" } },
], SEATS: ReadonlyMap<string, DsaSeat> = new Map([...ADDED, ...(file.seats as readonly DsaSeat[])].map((one) => [one.seat, one]));

export const dsaSeats = (): readonly DsaSeat[] => [...SEATS.values()];
export const dsaFor = (seatId: string): DsaSeat | undefined => SEATS.get(seatId);
/** Where a claim about somebody comes from. */
export const dsaSource = ({ source }: DsaSeat): Readonly<{ label: string; url: string; date: string; list: boolean }> => source ? { label: source.publisher, url: source.url, date: source.date, list: false } : { label: "Wikipedia’s list", url: file.url, date: file.readOn, list: true };
/** "Erika Uyterhoeven, who takes the seat in January 2027, is a member of DSA." */
export function dsaWords({ name, member, endorsed, oneOf }: DsaSeat, isNew: boolean): string {
  const what = member && endorsed ? "is a member of DSA, which endorsed them" : member ? "is a member of DSA" : endorsed ? "was endorsed by DSA" : "is a member of DSA or was endorsed by it";
  return isNew ? `${name}, who takes ${oneOf ? `one of the district’s ${oneOf} seats` : "the seat"} in January 2027, ${what}.` : `${name} ${what}.`;
}
/** Mayors, council members and county board members of the region's places, and of the counties and places it is part of. */
export function dsaLocalsIn(regions: readonly string[]): readonly DsaLocal[] {
  const places = placesInRegion(regions);
  return LOCAL.filter(({ area }) => places.has(area));
}
