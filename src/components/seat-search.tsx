import type { ReactNode } from "react";

import { CHAMBER_NAMES, type SeatFacts } from "@/lib/seat-facts";
import { searchSeats } from "@/lib/seat-search";

const SHOWN = 12;
/**
 * A search box that answers on the page it sits on. `keep` carries the address
 * parts the page needs again, and `link` says where a chosen seat leads.
 */
export function SeatSearch({ action, q, label, help, keep = [], link }: { action: string; q: string; label: string; help?: string; keep?: readonly (readonly [name: string, value: string])[]; link: (seat: SeatFacts, words: ReactNode) => ReactNode }) {
  const found = q ? searchSeats(q, SHOWN + 1) : [];
  return (
    <div className="seat-search">
      <form className="tool-start" action={action}>
        {keep.map(([name, value], index) => <input key={`${name}-${index}`} type="hidden" name={name} value={value} />)}
        <label htmlFor="seat-search">{label}</label>
        <span><input id="seat-search" name="q" type="search" defaultValue={q} placeholder="Name, state or district" autoComplete="off" /><button className="button">Search</button></span>
        {help && <small>{help}</small>}
      </form>
      {q && (found.length === 0
        ? <p className="seat-gap" role="status">No seat matches “{q}”. Try a district such as NY-14 or TX House 49, or the holder’s last name.</p>
        : (
          <ul className="seat-search-found" aria-label="Seats found">
            {found.slice(0, SHOWN).map((seat) => <li key={seat.id}>{link(seat, <><strong>{seat.label}</strong> <span>{CHAMBER_NAMES[seat.chamber]}, {seat.holder}{seat.party === "Other" ? "" : ` (${seat.party[0]})`}</span></>)}</li>)}
            {found.length > SHOWN && <li>More seats match. Add a district number or a name.</li>}
          </ul>
        ))}
    </div>
  );
}
