/** Lists who holds each state legislative seat and when it is next elected, for scripts/build-open-seats.py. Run: npx tsx scripts/list-seat-holders.ts <out.json> */
import { writeFileSync } from "node:fs";

import { outcomeFor } from "../src/lib/outcome-ledger-view";
import { holderPersonId, seatFacts } from "../src/lib/seat-facts";

const rows = seatFacts().filter((seat) => seat.chamber === "state_house" || seat.chamber === "state_senate").map((seat) => ({
  id: seat.id, holder: seat.holder, person: holderPersonId(seat.id), next: seat.nextElection, outcome: outcomeFor(seat.id)?.outcome ?? null,
}));
writeFileSync(process.argv[2]!, JSON.stringify(rows));
console.log(rows.length, "seats");
