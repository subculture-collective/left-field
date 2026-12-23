import Link from "next/link";

/** The strip above a planning tool that says which seat its numbers come from, or asks for one. */
export interface ToolSeatFacts { readonly id: string; readonly label: string; readonly office: string; readonly holder: string; readonly party: "Democratic" | "Republican" | "Other"; readonly nextElection: number | null }

export function ToolSeat({ seat, missing, start, help }: { seat: ToolSeatFacts | null; missing: boolean; start: string; help: string }) {
  if (seat) return (
    <p className="tool-seat">
      <Link href={`/priorities/${seat.id}`}><strong>{seat.label}</strong></Link>{" "}
      <span>{seat.office}, held by {seat.holder}{seat.party === "Other" ? "" : ` (${seat.party === "Democratic" ? "D" : "R"})`}{seat.nextElection ? `. Next elected in ${seat.nextElection}` : ""}.</span>{" "}
      <Link href="/find">Choose a different seat</Link>
    </p>
  );
  return (
    <form className="tool-start" action="/find">
      {missing && <p className="plan-warning">No seat has that address. Search for it instead.</p>}
      <label htmlFor="start-seat">{start}</label>
      <span><input id="start-seat" name="q" placeholder="Name, state or district" /><button className="button">Find it</button></span>
      <small>{help}</small>
    </form>
  );
}
