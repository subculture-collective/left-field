/**
 * Everyone who won a seat in Congress or a governorship in November 2026 that somebody else held, with whom they
 * replace and how they won their primary.
 *
 *     npx tsx scripts/build-new-members.ts
 *
 * Writes src/rapid-acquisition/new-members-2027.json. It has to be run before the January 2027 rosters arrive: after
 * that, the seat record names the new holders and no longer knows whom they replaced. The file is the only place that
 * keeps it, so do not run this again once the rosters have changed; correct the file by hand instead.
 */
import { writeFileSync } from "node:fs";

import { outsideRace } from "@/lib/outside-money";
import { seatFacts, type SeatFacts } from "@/lib/seat-facts";
import { readStatePrimaryResults2026, type StatePrimaryContest } from "@/rapid-acquisition/state-primary-results-2026";

const OFFICE = { house: "us_house", senate: "us_senate", governor: "governor" } as const;
/** Nominations no count of a party primary explains. */
const NOTES: Readonly<Record<string, string>> = {
  seat_senate_me_2_current: "The winner of the June primary withdrew, and a party convention chose Jackson in July.",
  seat_house_la_05_current: "Every party ran on one ballot in November, and a runoff on December 12 settled it.",
  seat_house_la_06_current: "Every party ran on one ballot in November, and a runoff on December 12 settled it.",
};
/** From Wikipedia's page (revision 1392686081); New Hampshire's September primary is not among the retained counts. */
const BY_HAND = { seat_senate_nh_2_current: { running: 5, share: 65.2, next: "Karishma Manzur", nextShare: 32.8 } } as const;
/** "MCKINNEY, DONAVAN" is Donavan McKinney. */
const forward = (name: string): string => /^[^,]+, (?!(?:jr|sr|ii|iii|iv)\b)/i.test(name) ? name.replace(/^([^,]+), (.*)$/, "$2 $1") : name;
const plain = (name: string): string[] => forward(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[^a-z\s-]/g, "").replace(/-/g, " ").trim().split(/\s+/);
/** The same person under two spellings: "Bob Brooks" and "Robert R Brooks". */
const same = (left: string, right: string): boolean => { const [a, b] = [plain(left), plain(right)]; return a.at(-1) === b.at(-1) || b.includes(a.at(-1)!) && a[0] === b[0]; };
const round = (value: number): number => Math.round(value * 10) / 10;
/** Names on the ballot print in capitals in some states. */
const tidy = (name: string): string => (/[a-z]{2}/.test(forward(name)) ? forward(name) : forward(name).toLowerCase().replace(/(^|[\s\-'’."“])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())).replace(/\s+/g, " ").trim();

function main(): void {
  const contests = readStatePrimaryResults2026().contests, everyone = seatFacts().filter(({ chamber }) => chamber === "house" || chamber === "senate" || chamber === "governor");
  const rows = everyone.filter(({ general }) => general?.year === 2026 && general.winner && !general.winner.holds), missing: string[] = [];
  const winners = new Map(everyone.flatMap((seat) => seat.general?.year === 2026 && seat.general.winner ? [[plain(seat.general.winner.name).join(" "), seat] as const] : []));
  const primaryOf = (seat: SeatFacts, name: string, party: string) => {
    const district = seat.chamber === "house" ? seat.label.replace(/^\w+-/, "") : null, office = OFFICE[seat.chamber as keyof typeof OFFICE];
    const here = contests.filter((one) => one.stateCode === seat.stateCode && one.office === office && one.district === district && (one.party === party || one.party === null && one.system !== "partisan"));
    const of = (stage: StatePrimaryContest["stage"]) => here.filter((one) => one.stage === stage).find(({ candidates }) => candidates.some((person) => same(name, person.name)));
    const first = of("primary"), runoff = of("runoff");
    if (seat.id in NOTES) return { note: NOTES[seat.id]! };
    if (seat.id in BY_HAND) return BY_HAND[seat.id as keyof typeof BY_HAND];
    if (!first) {
      const [won, next] = outsideRace(2026, seat.stateCode, `${seat.stateCode}-${Number(district)}`)?.candidates ?? [];
      if (won && next && party === "Democratic") return { running: outsideRace(2026, seat.stateCode, `${seat.stateCode}-${Number(district)}`)!.running, share: won.share, next: next.name, nextShare: next.share };
      missing.push(`${seat.label} ${name}`); return null;
    }
    const people = first.candidates.filter(({ writeIn }) => !writeIn), won = people.find((person) => same(name, person.name))!;
    if (first.unopposedWithoutCount || people.length === 1) return { running: 1 };
    const total = people.reduce((sum, { votes }) => sum + (votes ?? 0), 0), share = (votes: number | null) => round((100 * (votes ?? 0)) / total), rival = [...people].filter((person) => person !== won).sort((left, right) => (right.votes ?? 0) - (left.votes ?? 0))[0]!;
    const last = runoff?.candidates.find((person) => same(name, person.name))?.votes, lastTotal = runoff?.candidates.reduce((sum, { votes }) => sum + (votes ?? 0), 0);
    return { running: people.length, share: share(won.votes), next: tidy(rival.name), nextShare: share(rival.votes), ...(runoff && last && lastTotal ? { runoff: round((100 * last) / lastTotal) } : {}), ...(first.system === "partisan" ? {} : { oneBallot: true }), ...(people.some(({ votes }) => votes === 0) && first.stateCode === "ME" ? { ranked: true } : {}) };
  };
  const members = rows.map((seat) => {
    const winner = seat.general!.winner!, elsewhere = winners.get(plain(seat.holder).join(" ")), moved = elsewhere && elsewhere.id !== seat.id ? elsewhere : undefined;
    const fate = moved ? { won: moved.label } : seat.general!.won === false ? { lost: "general" } : seat.primary?.year === 2026 && seat.primary.won === false ? { lost: "primary" } : {};
    return { seat: seat.id, name: winner.name, party: winner.party, share: winner.share, from: seat.holder, fromParty: seat.party, ...fate, primary: primaryOf(seat, winner.name, winner.party) };
  });
  writeFileSync("src/rapid-acquisition/new-members-2027.json", `{\n"asOf": "${new Date().toISOString().slice(0, 10)}",\n"members": [\n${members.map((one) => JSON.stringify(one)).join(",\n")}\n]\n}\n`);
  console.log(members.length, "new;", "no primary found for", missing);
  console.log("moved:", members.filter((one) => "won" in one).map((one) => `${one.from} ${one.seat} -> ${(one as { won: string }).won}`), "lost a primary:", members.filter((one) => (one as { lost?: string }).lost === "primary").map(({ from }) => from), "lost in November:", members.filter((one) => (one as { lost?: string }).lost === "general").length);
}
main();
