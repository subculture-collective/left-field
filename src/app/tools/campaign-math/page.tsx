import type { Metadata } from "next";
import Link from "next/link";

import { CampaignPlanner } from "@/components/campaign-planner";
import { Shell } from "@/components/presentational";
import { candidateCounts, defaultCandidates, parseOverrides, type Race } from "@/lib/campaign-math";
import { planSeat, targetShares } from "@/lib/planning-norms";
import { seatFactsFor } from "@/lib/seat-facts";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/tools/campaign-math", "Campaign math", "How many votes a seat takes to win, how many a campaign has to find, and the conversations, volunteer hours and money that takes. Starts from the seat's own results.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function CampaignMath({ searchParams }: Props) {
  const params = await searchParams, id = typeof params.seat === "string" ? params.seat : null, facts = id ? seatFactsFor(id) : undefined, seat = facts ? planSeat(facts) : null;
  const race: Race = params.race === "primary" || params.race === "general" ? params.race : seat?.race ?? "primary", asked = Number(params.candidates), candidates = candidateCounts(seat).includes(asked) ? asked : defaultCandidates(seat);
  return (
    <Shell>
      <main id="content" className="page planner-page">
        <header className="tool-hero">
          <p className="eyebrow">PLANNING TOOL</p>
          <h1>Campaign math</h1>
          <p className="lede">How many votes a seat takes, how many you still have to find, and the hours and money that takes. Change any number. The page’s address keeps your changes, so you can save it or send it.</p>
        </header>
        {seat ? (
          <p className="tool-seat"><Link href={`/priorities/${seat.id}`}><strong>{seat.label}</strong></Link> <span>{seat.office}, held by {seat.holder}{seat.party === "Other" ? "" : ` (${seat.party === "Democratic" ? "D" : "R"})`}{seat.nextElection ? `. Next elected in ${seat.nextElection}` : ""}.</span> <Link href="/find">Plan a different seat</Link></p>
        ) : (
          <form className="tool-start" action="/find">
            {id && <p className="plan-warning">No seat has that address. Search for it instead.</p>}
            <label htmlFor="start-seat">Start from a seat’s own results</label>
            <span><input id="start-seat" name="q" placeholder="Name, state or district" /><button className="button">Find it</button></span>
            <small>Open the seat’s page and choose Plan a campaign. You can also fill in the numbers below by hand.</small>
          </form>
        )}
        {/* A new seat starts a new plan instead of keeping the last one's numbers. */}
        <CampaignPlanner key={seat?.id ?? "none"} seat={seat} targets={targetShares()} initial={{ race, candidates, overrides: parseOverrides(params) }} />
        <section className="finder-reading" aria-labelledby="plan-sources">
          <h2 id="plan-sources">Measured and guessed</h2>
          <ul>
            <li><strong>Measured.</strong> Turnout, the share to aim for and the party vote a general election starts with come from the results Left Field retains. <Link href="/methodology#planning">How they are worked out</Link>.</li>
            <li><strong>Guessed.</strong> Contact rates, how many conversations end with a supporter, and prices are starting guesses. Your first two weekends of canvassing will tell you more than they do.</li>
            <li><strong>Why a general election starts with a lower rate.</strong> Across 49 field experiments, the average effect of campaign contact on who people voted for in a general election was close to zero. Contact changed more votes in primaries and on ballot measures, where voters have no party label to go by (<a href="https://www.cambridge.org/core/journals/american-political-science-review/article/minimal-persuasive-effects-of-campaign-contact-in-general-elections-evidence-from-49-field-experiments/753665A313C4AB433DBF7110299B7433">Kalla and Broockman, 2018</a>). In a general election, count mostly on getting your own supporters to vote.</li>
            <li>The plan says what winning would take. It does not say how likely winning is.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
