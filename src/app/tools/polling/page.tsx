import type { Metadata } from "next";

import { PollKit } from "@/components/polling/PollKit";
import { Shell } from "@/components/presentational";
import { PrivatePage } from "@/components/private-page";
import { ToolSeat } from "@/components/tool-seat";
import { lookupSeat, lookupTargets, stateTargets } from "@/lib/polling/district-lookup";
import { knownResults } from "@/lib/polling/known-results";
import { parseDistrictQuery } from "@/lib/polling/targets";
import { VoterList } from "@/components/voter-list";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";
import { CHAMBER_NAMES, type SeatFacts } from "@/lib/seat-facts";
import { pageMetadata } from "@/lib/seo";
import { LOWER_NAMES } from "@/lib/special-elections";

/** Other pages are told only the site they were reached from. */
export const metadata: Metadata = pageMetadata("/tools/polling", "Poll kit", "Plan, write, weight and report a district poll in your browser. Respondent data never leaves your computer.");

/** The office as a question would name it to a voter: "New York Assembly". */
const officeWords = ({ chamber, stateCode }: SeatFacts): string => chamber === "house" || chamber === "senate" ? CHAMBER_NAMES[chamber] : chamber === "governor" ? "governor" : stateCode === "DC" ? "DC Council" : `${US_STATE_NAMES[stateCode]} ${stateCode === "NE" ? "Legislature" : chamber === "state_senate" ? "Senate" : LOWER_NAMES[stateCode] ?? "House"}`;
type SearchParams = Record<string, string | string[] | undefined>;

export default async function PollingToolPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams, id = typeof params.seat === "string" ? params.seat : null;
  const { seat, targets, notice } = id === null ? { seat: null, ...lookupTargets(parseDistrictQuery(params)) } : lookupSeat(id);
  const states = stateTargets().map((state) => state.targets), known = seat ? knownResults(seat) : [];
  return (
    <Shell>
      <PrivatePage />
      <main id="content" className="page poll-page">
        <header className="tool-hero">
          <p className="eyebrow">PLANNING TOOL</p>
          <h1>Poll kit</h1>
          <p className="lede">Plan a district poll, write the questions, weight the responses to Census targets and write the methods statement. It runs in your browser. Respondent files are read on this page and are not sent anywhere or saved.</p>
        </header>
        <ToolSeat seat={seat ? { ...seat, office: CHAMBER_NAMES[seat.chamber] } : null} missing={id !== null && !seat} start="Fill in a seat’s Census targets" help="You can also pick a state, or type targets by hand, under Weight and report." action="/tools/polling" q={typeof params.q === "string" ? params.q.trim().slice(0, 80) : ""} />
        <div className="disclosure poll-honest">
          <strong>What this does not do.</strong> It does not draw a sample, collect interviews or use a voter file. A margin shown here is the margin for a random sample of that size; a poll where people chose to take part, or where most people contacted did not respond, has no true margin of error.
        </div>
        {notice && (id === null || seat) ? <p className="notice" role="status">{notice}</p> : null}
        {targets ? <p className="muted">Targets filled in for {targets.label}, from the Census Bureau.</p> : null}
        <PollKit key={targets?.key ?? "none"} initial={targets} states={states} office={seat ? officeWords(seat) : undefined} />
        {seat && (
          <section className="poll-known" aria-labelledby="sample-title">
            <h2 id="sample-title">Where a sample comes from</h2>
            <p>A fair sample of {seat.label} starts from the list of its registered voters. Get it yourself, or have a sample firm draw one: tell it the district, how many answers you want and how many people you expect to contact for each. These are {US_STATE_NAMES[seat.stateCode]}’s rules for the list.</p>
            <VoterList stateCode={seat.stateCode} stateName={US_STATE_NAMES[seat.stateCode]!} />
          </section>
        )}
        {seat && (
          <section className="poll-known" aria-labelledby="known-title">
            <h2 id="known-title">Check your sample against real votes</h2>
            <p>Voters in {seat.label} have already answered these. Ask one or two of them, then compare the weighted answer with the count. A gap much wider than the margin means the sample is missing people the weights cannot replace.</p>
            {known.length === 0 ? <p className="seat-gap">Left Field has no past result that can be placed in this district.</p> : (
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Past results to check your sample against">
                <table className="poll-known-table">
                  <thead><tr><th scope="col">Question to ask</th><th scope="col">The count</th></tr></thead>
                  <tbody>{known.map((row) => <tr key={row.id}><th scope="row">{row.ask}</th><td><strong>{row.result}</strong><small>{row.from}.</small></td></tr>)}</tbody>
                </table>
              </div>
            )}
            <p className="seat-note">Compare only people who say they voted. People tend to over-report voting, and to remember voting for the winner, so a gap of a few points is normal. Do not weight to these results unless you say so in the methods statement.</p>
          </section>
        )}
      </main>
    </Shell>
  );
}
