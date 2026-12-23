import { fmtDate } from "@/components/presentational";
import { registeredFor, type RegisteredCandidate } from "@/lib/registered-candidates";
import type { SeatFacts } from "@/lib/seat-facts";

const named = ({ name, party, standing }: RegisteredCandidate): string => `${name} (${party}${standing === "holder" ? ", holds the seat" : standing === "former_holder" ? ", held the seat when registering" : ""})`;
export const listed = (items: readonly string[]): string => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** Who has registered with the FEC for the seat's next election. Nothing for a state office, whose filings are kept by the state. */
export function RegisteredLine({ seat, registered = registeredFor(seat) }: { seat: SeatFacts; registered?: ReturnType<typeof registeredFor> }) {
  if (!registered) return null;
  const { year, asOf, candidates } = registered, active = candidates.filter((row) => row.active), others = candidates.filter((row) => !row.active);
  return (
    <p className="outcome-line">
      <strong>Registered for {year}:</strong>{" "}
      {candidates.length === 0 ? `nobody had told the Federal Election Commission they are running here in ${year}` : active.length > 0 ? `${listed(active.map(named))} had raised or spent more than $5,000` : "nobody had raised or spent $5,000, the point at which the Federal Election Commission counts someone as a candidate"}
      {" "}as of {fmtDate(asOf)}.
      {others.length > 0 && ` ${active.length > 0 ? "Also registered" : "Registered so far"}, with no report of that much money: ${listed(others.map(named))}.`}
      {candidates.length > 0 && " Anyone can register, and registering does not put a name on the ballot."}
    </p>
  );
}
