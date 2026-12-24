import file from "@/rapid-acquisition/dsa-officeholders.json";

import { placesInRegion } from "./district-areas";

/**
 * Members and endorsees of the Democratic Socialists of America who hold office, or won one in November 2026, from
 * Wikipedia's list. It is the only list that covers state legislatures and city councils nationwide. It misses people,
 * so a seat that is not on it says nothing about its holder.
 */
export interface DsaSeat { readonly seat: string; readonly name: string; readonly member: boolean; readonly endorsed: boolean; /** How many seats the district fills at once, where the count does not say which of them this person took. */ readonly oneOf?: number }
export interface DsaLocal { readonly area: string; readonly name: string; readonly office: string; /** Won in November 2026 and not sworn in when the list was read. */ readonly elected: boolean }
export const DSA_LIST: Readonly<{ url: string; readOn: string }> = { url: file.url, readOn: file.readOn };
const LOCAL: readonly DsaLocal[] = file.local, SEATS: ReadonlyMap<string, DsaSeat> = new Map((file.seats as readonly DsaSeat[]).map((one) => [one.seat, one]));

export const dsaSeats = (): readonly DsaSeat[] => [...SEATS.values()];
export const dsaFor = (seatId: string): DsaSeat | undefined => SEATS.get(seatId);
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
