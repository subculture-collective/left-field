import type { Metadata } from "next";
import Link from "next/link";

import { Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { SeatSearch } from "@/components/seat-search";
import { BRIEF_NOTE_IDS, BRIEF_NOTES } from "@/lib/seat-brief";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/tools/brief", "Seat brief", "A printable brief for any seat: votes to win, who has run, the holder, the money, filing dates and the district, with space for what a person has to find out.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const FILLED: readonly (readonly [part: string, what: string])[] = [
  ["Votes to win", "at the seat’s own turnout and at a typical contested one"],
  ["Who has run", "every candidate in the last primary and general election, with votes"],
  ["The holder", "for Congress, which of 20 bills they have signed"],
  ["Money", "for Congress, what the holder reported to the Federal Election Commission"],
  ["Getting on the ballot", "the filing day and the rule behind it"],
  ["The district", "how it voted on ballot questions, or how districts like it did, and who lives there"],
];

export default async function BriefStart({ searchParams }: Props) {
  const params = await searchParams, q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  return (
    <Shell>
      <main id="content" className="page">
        <header className="tool-hero">
          <p className="eyebrow">PLANNING TOOL</p>
          <h1>Seat brief</h1>
          <p className="lede">Three or four printed pages that help a group decide whether to run for one seat. The record is filled in. The rest is a list of questions, with room for the answers.</p>
        </header>
        <SeatSearch action="/tools/brief" q={q} label="Which seat?" link={(seat, words) => <PrivateLink href={`/priorities/${encodeURIComponent(seat.id)}/brief`}>{words}</PrivateLink>} />
        <div className="brief-start">
          <section aria-labelledby="filled"><h2 id="filled">Filled in for you</h2><dl>{FILLED.map(([part, what]) => <div key={part}><dt>{part}</dt><dd>{what}</dd></div>)}</dl></section>
          <section aria-labelledby="yours"><h2 id="yours">Yours to find out</h2><dl>{BRIEF_NOTE_IDS.map((id) => <div key={id}><dt>{BRIEF_NOTES[id].title}</dt><dd>{BRIEF_NOTES[id].ask}</dd></div>)}</dl></section>
        </div>
        <section className="finder-reading" aria-labelledby="brief-reading">
          <h2 id="brief-reading">Before you share one</h2>
          <ul>
            <li>What you type stays in your browser until you save it to a file or print it. The site’s visit records are off on the brief.</li>
            <li>A section nobody has written is left off the paper. The last page lists it as not researched yet, so a reader can tell it from one with nothing to report.</li>
            <li>A brief describes past results and public records. It does not say who will win.</li>
          </ul>
          <p>Want to see one with the answers in? <Link href="/research/example">Read a finished brief</Link>. Deciding between seats first? <Link prefetch={false} href="/compare">Put up to four side by side</Link>.</p>
        </section>
      </main>
    </Shell>
  );
}
