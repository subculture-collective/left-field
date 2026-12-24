import { seatFacts, type SeatFacts } from "./seat-facts";

/** Finds the seat a news report or a list of races means, from the state, the chamber and the district printed there. */
export interface RacePlace { readonly state: string; readonly chamber: "congress" | "senate" | "governor" | "upper" | "lower" | "council"; readonly district: string; readonly holder: string }

const plain = (value: string): string => value.normalize("NFD").replace(/\p{M}/gu, "").replace(/['’.]/g, "").toLowerCase();
const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv"]);
const surname = (name: string): string => plain(name).replace(/,/g, "").split(/\s+/).filter((word) => !SUFFIXES.has(word)).at(-1) ?? "";
export const sameSurname = (left: string, right: string): boolean => { const a = surname(left), b = surname(right); return a === b || plain(left).split(/[\s-]+/).includes(b) || plain(right).split(/[\s-]+/).includes(a); };

const CHAMBERS = { congress: "house", senate: "senate", governor: "governor", upper: "state_senate", lower: "state_house", council: "state_senate" } as const;
/** State seat ids carry the district as the state writes it: seat_state_nj_lower_21_2, seat_state_mn_lower_51a_1. */
const districtOf = (seat: SeatFacts): string => seat.chamber === "house" ? String(Number(/(\d+)$/.exec(seat.label)?.[1] ?? 0)) : /^seat_state_[a-z]{2}_(?:lower|upper|unicameral)_(.+)_\d+$/.exec(seat.id)?.[1] ?? "";
const written = (place: RacePlace): string => place.chamber === "council" && /^\d/.test(place.district) ? `ward-${place.district}` : place.chamber === "congress" ? String(Number(place.district) || 0) : place.district.toLowerCase();

/** The seats of one district, or of the state for a governor or a senator. A senator's district is the class of the seat, where it is given. */
export function seatsAt(place: RacePlace, seats: readonly SeatFacts[] = seatFacts()): readonly SeatFacts[] {
  const chamber = CHAMBERS[place.chamber], statewide = place.chamber === "senate" || place.chamber === "governor", district = written(place);
  return seats.filter((seat) => seat.stateCode === place.state && seat.chamber === chamber && (statewide ? district === "" || seat.label.endsWith(`-S${district}`) : districtOf(seat) === district));
}
/** The one seat meant: by district where it has one seat, and by the holder's surname where it has several. Null when neither settles it. */
export function seatAt(place: RacePlace, seats?: readonly SeatFacts[]): SeatFacts | null {
  const near = seatsAt(place, seats), named = near.filter(({ holder }) => sameSurname(holder, place.holder));
  return named.length === 1 ? named[0]! : near.length === 1 && (place.chamber !== "senate" || place.district !== "") ? near[0]! : null;
}
