import type { Metadata } from "next";
import Link from "next/link";

import { KeepSeat } from "@/components/keep-seat";
import { MySeats } from "@/components/my-seats";
import { Shell } from "@/components/presentational";
import { PrivatePage } from "@/components/private-page";
import { SeatSearch } from "@/components/seat-search";
import { pageMetadata } from "@/lib/seo";
import { WATCH_LIMIT } from "@/lib/watch-list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/tools/my-seats", "Your seats", "Keep a list of seats, see what changed since you last looked, and put their filing days in your calendar. The list stays in your browser.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function MySeatsPage({ searchParams }: Props) {
  const params = await searchParams, q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  return (
    <Shell>
      <PrivatePage />
      <main id="content" className="page watch-page">
        <header className="tool-hero">
          <p className="eyebrow">PLANNING TOOL</p>
          <h1>Your seats</h1>
          <p className="lede">Keep the seats you are working on in one place. Each visit shows what moved since the last one: who registered or says they are running, a filing day set or changed, a new holder, a new score, what papers wrote about whoever holds it.</p>
        </header>
        <SeatSearch action="/tools/my-seats" q={q} label="Add a seat" link={(seat, words) => <><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{words}</Link> <KeepSeat id={seat.id} label={seat.label} /></>} />
        <MySeats />
        <section className="finder-reading" aria-labelledby="watch-reading">
          <h2 id="watch-reading">How it works</h2>
          <ul>
            <li>The list, your notes and what you last saw are kept in this browser only. Clearing the browser’s data removes them, so save the list to a file if you would miss it.</li>
            <li>To show today’s facts the page sends the seats’ identifiers to this site, which answers and stores nothing. Your notes are never sent. The site’s visit records are off on this page.</li>
            <li>Federal registrations are refreshed weekly. A seat in a state legislature has no such list here, because each state keeps its own.</li>
            <li>Headlines are read weekly, for Democrats only. A program picks them by name and <Link prefetch={false} href="/in-the-news#reading">makes mistakes</Link>.</li>
            <li>A list holds up to {WATCH_LIMIT} seats.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
