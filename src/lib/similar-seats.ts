import type { SeatFacts } from "./seat-facts";

/**
 * Seats of the same office whose districts look most alike: how they voted for
 * president and who lives there. A campaign that won in one of them is a better
 * guide than a campaign that won somewhere with a similar score.
 */
type Trait = readonly [name: string, weight: number, value: (seat: SeatFacts) => number | null];
const TRAITS: readonly Trait[] = [
  ["presidential vote", 2, (seat) => seat.president?.margin ?? null],
  ["renters", 1, (seat) => seat.people?.renters ?? null],
  ["college graduates", 1, (seat) => seat.people?.college ?? null],
  ["household income", 1, (seat) => seat.people?.medianIncome ? Math.log(seat.people.medianIncome) : null],
  ["adults under 30", 1, (seat) => seat.people?.under30 ?? null],
  ["white residents", 1, (seat) => seat.people?.white ?? null],
  ["Black residents", 1, (seat) => seat.people?.black ?? null],
  ["Hispanic residents", 1, (seat) => seat.people?.hispanic ?? null],
  ["Asian residents", 1, (seat) => seat.people?.asian ?? null],
];
export const SIMILARITY_TRAITS: readonly string[] = TRAITS.map(([name]) => name);

/** Same office and near in size: a 3,000-person House district in New Hampshire is no guide to one of 500,000. */
const comparable = (left: SeatFacts, right: SeatFacts): boolean => {
  if (left.id === right.id || left.chamber !== right.chamber) return false;
  const [small, large] = [left.people?.adultCitizens ?? 0, right.people?.adultCitizens ?? 0].sort((a, b) => a - b) as [number, number];
  return small > 0 && large / small <= 3;
};

const vectors = new WeakMap<readonly SeatFacts[], ReadonlyMap<string, readonly number[]>>();
function vectorsOf(seats: readonly SeatFacts[]): ReadonlyMap<string, readonly number[]> {
  const kept = vectors.get(seats);
  if (kept) return kept;
  // Seats with a gap are left out: a missing presidential vote must not read as a tie.
  const full = seats.map((seat) => ({ seat, values: TRAITS.map(([, , value]) => value(seat)) })).filter((row): row is { seat: SeatFacts; values: number[] } => row.values.every((value) => value !== null));
  const scale = TRAITS.map(([, weight], index) => {
    const values = full.map((row) => row.values[index]!), mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return { mean, factor: Math.sqrt(weight) / (Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length) || 1) };
  });
  const map = new Map(full.map(({ seat, values }) => [seat.id, values.map((value, index) => (value - scale[index]!.mean) * scale[index]!.factor)]));
  vectors.set(seats, map);
  return map;
}

/** Empty when the seat itself lacks one of the traits. Districts that elect several members count once. */
export function similarSeats(seat: SeatFacts, seats: readonly SeatFacts[], count = 6): SeatFacts[] {
  const all = vectorsOf(seats), own = all.get(seat.id);
  if (!own) return [];
  const taken = new Set<string>(), near: SeatFacts[] = [];
  const ranked = seats.filter((other) => all.has(other.id) && comparable(seat, other))
    .map((other) => ({ other, distance: all.get(other.id)!.reduce((sum, value, index) => sum + (value - own[index]!) ** 2, 0) }))
    .sort((left, right) => left.distance - right.distance || left.other.label.localeCompare(right.other.label));
  for (const { other, distance } of ranked) {
    if (distance === 0 || taken.has(other.label)) continue;
    taken.add(other.label); near.push(other);
    if (near.length === count) break;
  }
  return near;
}
