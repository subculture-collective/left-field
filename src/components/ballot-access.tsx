import Link from "next/link";
import type { ReactNode } from "react";

import { fmtCount, fmtDate } from "@/components/presentational";
import { BALLOT_CHECKED_ON, ballotHref, ballotRuleFor, ballotWords, guideCovers, petitionGoal, SIGNATURES_AN_HOUR, type BallotRule } from "@/lib/ballot-access";
import type { PriorityChamber } from "@/lib/house-priority-index";

const host = (url: string): string => new URL(url).host.replace(/^www\./, "");
/** One link for each page the rule was read from. Two pages on one site are told apart by number. */
export function BallotSources({ rule }: { rule: BallotRule }) {
  const seen = new Map<string, number>();
  return <>{rule.pages.map(({ url }, index) => {
    const name = host(url), count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return <span key={url}>{index > 0 && ", "}<a href={url}>{name}{count > 1 && ` (${count})`}</a></span>;
  })}</>;
}
const Line = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>;
/** Everything after the first sentence: when to start, how many to plan for, who can run and what is not settled. */
export function BallotDetail({ rule }: { rule: BallotRule }) {
  const goal = petitionGoal(rule);
  return (
    <dl className="ballot-detail">
      {rule.note && <Line name="Worth knowing">{rule.note}</Line>}
      {rule.signatures && <Line name="First day to collect">{rule.collect ?? "Not found in the law or the guide. Ask the election office before anyone signs."}</Line>}
      {goal && <Line name="Plan for">About {fmtCount(goal.collect)} signatures, so that enough are left after some are thrown out. At {SIGNATURES_AN_HOUR} an hour, a guess, that is {fmtCount(goal.hours)} volunteer hours.</Line>}
      <Line name="Party">{rule.party ?? "No rule on party membership was found."}</Line>
      <Line name="Who can run">{rule.who}</Line>
      {rule.gaps.length > 0 && <Line name="Not settled">{rule.gaps.join(" ")}</Line>}
      <Line name="Where it comes from">{rule.from.charAt(0).toUpperCase()}{rule.from.slice(1)}. <BallotSources rule={rule} />. Checked {fmtDate(BALLOT_CHECKED_ON)}.</Line>
    </dl>
  );
}

type Seat = Readonly<{ stateCode: string; chamber: PriorityChamber; nextElection: number | null }>;
/** What to hand in, in a paragraph. Left out where the seat's filing line already says it for the coming election. */
export function BallotLine({ seat }: { seat: Seat }) {
  const rule = guideCovers(seat) ? null : ballotRuleFor(seat);
  return rule && <p className="outcome-line"><strong>To get on the primary ballot:</strong> {ballotWords(rule)} From {rule.from}. <span className="screen-links"><Link prefetch={false} href={ballotHref(rule.stateCode, rule.chamber)}>The rest of the rule and its sources</Link>.</span></p>;
}
