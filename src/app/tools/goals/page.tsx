import type { Metadata } from "next";
import Link from "next/link";

import { Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { SeatSearch } from "@/components/seat-search";
import { PLACES } from "@/lib/primary-precincts";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/tools/goals", "Vote goals by precinct", "Split the votes a campaign needs over a district's precincts, by how each one has voted before.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function GoalsStart({ searchParams }: Props) {
  const params = await searchParams, q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  return (
    <Shell>
      <main id="content" className="page">
        <header className="tool-hero">
          <p className="eyebrow">PLANNING TOOL</p>
          <h1>Vote goals by precinct</h1>
          <p className="lede">Five thousand votes is hard to picture. A hundred and forty in the precinct around your corner is not. Choose a seat to split its goal over the places where the votes could come from.</p>
        </header>
        <SeatSearch action="/tools/goals" q={q} label="Which seat?" link={(seat, words) => <PrivateLink href={`/priorities/${encodeURIComponent(seat.id)}/goals`}>{words}</PrivateLink>} />
        <section className="finder-reading" aria-labelledby="goals-using">
          <h2 id="goals-using">How the split works</h2>
          <ol>
            <li>It starts with the seat’s own numbers: the votes to expect and the votes that win. Change both if you know better.</li>
            <li>It spreads the votes expected over the precincts the way they were cast before.</li>
            <li>It gives each precinct a share of the goal by how it voted for the candidate you pick. For {PLACES}, that can be somebody in a Democratic primary. Elsewhere every precinct gets the same share of its Democrats.</li>
            <li>The goals add up to exactly the votes you need. Take them to your next meeting as a spreadsheet and correct them with what you know.</li>
          </ol>
          <p>It says where the votes would have to come from, not whether they will. <Link prefetch={false} href="/methodology#planning">How votes to win are worked out</Link>.</p>
        </section>
      </main>
    </Shell>
  );
}
