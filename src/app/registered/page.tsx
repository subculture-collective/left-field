import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { listed } from "@/components/registered-line";
import { registeredFor, type Registered, type RegisteredCandidate } from "@/lib/registered-candidates";
import { seatFacts, type SeatFacts } from "@/lib/seat-facts";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/registered", "Registered to run for Congress", "Everyone who has registered with the Federal Election Commission to run for a House or Senate seat in its next election, seat by seat, updated each week.");

type Entry = Readonly<{ seat: SeatFacts; registered: Registered; rivals: readonly RegisteredCandidate[] }>;
const words = (people: readonly RegisteredCandidate[]): string => listed(people.map(({ name, party }) => `${name} (${party})`));

function Table({ caption, entries }: { caption: string; entries: readonly Entry[] }) {
  const counted = entries.some((entry) => entry.rivals.some((row) => row.active));
  return (
    <>
    {!counted && <p className="seat-note">Nobody but a holder has passed $5,000 yet.</p>}
    <div className="table-wrap" tabIndex={0} role="region" aria-label={caption}>
      <table className="registered-table">
        <thead><tr><th scope="col">Seat</th>{counted && <th scope="col">Over $5,000 raised or spent</th>}<th scope="col">Registered only</th></tr></thead>
        <tbody>
          {entries.map(({ seat, registered, rivals }) => {
            const active = rivals.filter((row) => row.active), others = rivals.filter((row) => !row.active);
            return (
              <tr key={seat.id}>
                <th scope="row"><Link href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link><small>{seat.holder} ({seat.party}){registered.candidates.some((row) => row.standing === "holder") ? ", registered to run again" : ""}{seat.chamber === "senate" ? `. Next election ${registered.year}` : ""}</small></th>
                {counted && <td className="registered-active">{active.length ? words(active) : "Nobody"}</td>}
                <td className="registered-only">{others.length ? words(others) : "Nobody"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}

export default function RegisteredPage() {
  const all = seatFacts().flatMap((seat): Entry[] => { const registered = registeredFor(seat); return registered ? [{ seat, registered, rivals: registered.candidates.filter((row) => row.standing === null) }] : []; });
  const order = (left: Entry, right: Entry) => right.rivals.filter((row) => row.active).length - left.rivals.filter((row) => row.active).length || left.seat.label.localeCompare(right.seat.label);
  const of = (chamber: SeatFacts["chamber"]) => all.filter((entry) => entry.seat.chamber === chamber && entry.rivals.length > 0).sort(order);
  const senate = of("senate"), house = of("house"), asOf = all[0]!.registered.asOf, democrats = house.filter((entry) => entry.seat.party === "Democratic" && entry.rivals.some((row) => row.party === "Democratic"));
  return (
    <Shell>
      <main id="content" className="page registered-page">
        <header className="tool-hero">
          <p className="eyebrow">UPDATED WEEKLY</p>
          <h1>Who has registered to run</h1>
          <p className="lede">Someone other than the holder has registered with the Federal Election Commission to run in {fmtCount(house.length)} House seats and {fmtCount(senate.length)} Senate seats, as of {fmtDate(asOf)}. In {fmtCount(democrats.length)} of those House seats, a Democrat has registered against a Democratic holder.</p>
        </header>
        <section className="registered-list" aria-labelledby="house-title"><h2 id="house-title">House</h2><Table caption="House seats with someone registered to run" entries={house} /></section>
        <section className="registered-list" aria-labelledby="senate-title"><h2 id="senate-title">Senate</h2><Table caption="Senate seats with someone registered to run" entries={senate} /></section>
        <section className="finder-reading" aria-labelledby="registered-reading">
          <h2 id="registered-reading">How to read this</h2>
          <ul>
            <li>Anyone can register. The law counts a person as a candidate only once they have raised or spent more than $5,000, so that is the mark to watch. Anyone registered in more than two states for the same year is left out.</li>
            <li>Registering does not put a name on the ballot. The state does that, and its deadline is in the <Link href="/calendar">filing calendar</Link>.</li>
            <li>A seat that is not listed has nobody registered except, in some cases, its holder. Serious candidates often register a year or more after this point.</li>
            <li>Names and parties are as people gave them to the Commission. A party here is what the person wrote, not an endorsement by the party.</li>
            <li>States keep their own lists for governor and the legislature, and those are not collected here.</li>
          </ul>
          <p>Source: Federal Election Commission candidate master file, read each week.</p>
        </section>
      </main>
    </Shell>
  );
}
