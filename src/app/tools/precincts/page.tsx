import type { Metadata } from "next";
import Link from "next/link";

import { Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { SeatSearch } from "@/components/seat-search";
import { PLACES } from "@/lib/primary-precincts";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/tools/precincts", "Where to knock first", "The precincts in any congressional or legislative district, with their 2024 votes, in the order a campaign should walk them.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PrecinctStart({ searchParams }: Props) {
  const params = await searchParams, q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  return (
    <Shell>
      <main id="content" className="page">
        <header className="tool-hero">
          <p className="eyebrow">PLANNING TOOL</p>
          <h1>Where to knock first</h1>
          <p className="lede">Half of a district’s Democratic votes usually come from about three in ten of its precincts. Choose a seat to see which ones, with the 2024 count in each.</p>
        </header>
        <SeatSearch action="/tools/precincts" q={q} label="Which seat?" link={(seat, words) => <Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}/precincts`}>{words}</Link>} />
        <section className="finder-reading" aria-labelledby="precincts-using">
          <h2 id="precincts-using">From this list to a walk list</h2>
          <ol>
            <li>Take precincts from the top until the running total covers the votes you need. <PrivateLink href="/tools/campaign-math">Campaign math</PrivateLink> gives that number, and <Link prefetch={false} href="/tools/goals">vote goals</Link> splits it over the precincts.</li>
            <li>Get the state’s voter list, which has the names and addresses. <Link prefetch={false} href="/states">Each state’s page</Link> says who may have it.</li>
            <li>Keep the voters in your precincts who vote in the election you are running in. For a primary, that is people who voted in the last two.</li>
            <li>Ask the county for its current precinct map, because lines move between elections.</li>
          </ol>
          <h2>Votes in Democratic primaries</h2>
          <p>The list above is a general election. For {PLACES}, a seat also has its votes in recent Democratic primaries: its own, and one the whole state or city voted in. <Link href="/primary-votes">Compare districts by them</Link>.</p>
          <h2>What is missing</h2>
          <p>Some districts have no list: Louisiana’s returns leave out early votes, nine states have redrawn their U.S. House districts since 2024, and a few states’ returns do not name every legislative district. The seat’s page says which of these applies.</p>
        </section>
      </main>
    </Shell>
  );
}
