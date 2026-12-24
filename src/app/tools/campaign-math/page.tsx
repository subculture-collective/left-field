import type { Metadata } from "next";
import Link from "next/link";

import { CampaignPlanner } from "@/components/campaign-planner";
import { fmtDollars, Shell } from "@/components/presentational";
import { PrivatePage } from "@/components/private-page";
import { ToolSeat } from "@/components/tool-seat";
import { ballotHref, ballotRuleFor, ballotWords, petitionGoal } from "@/lib/ballot-access";
import { candidateCounts, defaultCandidates, parseOverrides, type Race } from "@/lib/campaign-math";
import { costNorms } from "@/lib/legislative-costs";
import { openNorm } from "@/lib/open-primaries";
import { planSeat, targetShares } from "@/lib/planning-norms";
import { memberRuns, safeHouseSeat, votePriceFor } from "@/lib/race-cost";
import { seatFactsFor } from "@/lib/seat-facts";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
/** The address can hold a plan, so other pages are told only the site they were reached from. */
export const metadata: Metadata = pageMetadata("/tools/campaign-math", "Campaign math", "How many votes a seat takes to win, how many a campaign has to find, and the conversations, volunteer hours and money that takes. Starts from the seat's own results.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function CampaignMath({ searchParams }: Props) {
  const params = await searchParams, id = typeof params.seat === "string" ? params.seat : null, facts = id ? seatFactsFor(id) : undefined, seat = facts ? planSeat(facts) : null;
  const race: Race = (params.race === "primary" || params.race === "general") && !seat?.october ? params.race : seat?.race ?? "primary", asked = Number(params.candidates), candidates = candidateCounts(seat).includes(asked) ? asked : defaultCandidates(seat);
  const norm = facts ? costNorms().find((one) => one.chamber === facts.chamber && one.held === memberRuns(facts)) : undefined, price = facts ? votePriceFor(facts) : null, safe = facts ? safeHouseSeat(facts) : null;
  const costs = norm ? { words: `For comparison: in Massachusetts since 2020, the middle winner of a contested primary for a ${norm.chamber === "state_house" ? "state house" : "state senate"} seat ${norm.held ? "with a member running" : "with no Democratic member running"} spent ${fmtDollars(norm.winner)}. Districts there are small.`, link: "What legislative primaries cost there", href: "/legislative-costs", price }
    : safe !== null && facts && !memberRuns(facts) ? { words: `For comparison: the middle winner of an open primary for a ${safe ? "safe" : "closer"} House seat since 2018 had paid out ${fmtDollars(openNorm(safe).middle)} by primary day.`, link: "What it takes to win an open House seat", href: "/open-seat-primaries", price }
    : safe !== null ? { words: "For comparison: nobody who raised under $250,000 has beaten a sitting House Democrat in a primary since 2018.", link: "What it takes to win", href: "/challengers", price } : null;
  const rule = facts ? ballotRuleFor(facts) : null, ballot = rule && { words: ballotWords(rule), from: rule.from, goal: petitionGoal(rule), href: ballotHref(rule.stateCode, rule.chamber) };
  return (
    <Shell>
      <PrivatePage />
      <main id="content" className="page planner-page">
        <header className="tool-hero">
          <p className="eyebrow">PLANNING TOOL</p>
          <h1>Campaign math</h1>
          <p className="lede">How many votes a seat takes, how many you still have to find, and the hours and money that takes. Change any number. The page’s address keeps your changes, so you can save it or send it.</p>
        </header>
        <ToolSeat seat={seat} missing={id !== null && !seat} start="Start from a seat’s own results" help="You can also fill in the numbers below by hand." action="/tools/campaign-math" q={typeof params.q === "string" ? params.q.trim().slice(0, 80) : ""} />
        {/* A new seat starts a new plan instead of keeping the last one's numbers. */}
        <CampaignPlanner key={seat?.id ?? "none"} seat={seat} ballot={ballot} costs={costs} targets={targetShares()} initial={{ race, candidates, overrides: parseOverrides(params) }} />
        <section className="finder-reading" aria-labelledby="plan-sources">
          <h2 id="plan-sources">Measured and guessed</h2>
          <ul>
            <li><strong>Measured.</strong> Turnout, the share to aim for and the party vote a general election starts with come from past results. <Link href="/methodology#planning">How they are worked out</Link>.</li>
            <li><strong>Guessed.</strong> Contact rates, how many conversations end with a supporter, and prices are starting guesses. Your first two weekends of canvassing will tell you more than they do.</li>
            <li><strong>Why a general election starts with a lower rate.</strong> Across 49 field experiments, the average effect of campaign contact on who people voted for in a general election was close to zero. Contact changed more votes in primaries and on ballot measures, where voters have no party label to go by (<a href="https://www.cambridge.org/core/journals/american-political-science-review/article/minimal-persuasive-effects-of-campaign-contact-in-general-elections-evidence-from-49-field-experiments/753665A313C4AB433DBF7110299B7433">Kalla and Broockman, 2018</a>). In a general election, count mostly on getting your own supporters to vote.</li>
            <li>The plan says what winning would take. It does not say how likely winning is.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
