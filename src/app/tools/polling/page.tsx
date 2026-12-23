import type { Metadata } from "next";

import { PollKit } from "@/components/polling/PollKit";
import { Shell } from "@/components/presentational";
import { lookupTargets, stateTargets } from "@/lib/polling/district-lookup";
import { parseDistrictQuery } from "@/lib/polling/targets";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/tools/polling", "Poll kit", "Plan, write, weight and report a district poll in your browser. Respondent data never leaves your computer.");

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PollingToolPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseDistrictQuery(await searchParams);
  const { targets, notice } = lookupTargets(query);
  const states = stateTargets().map((state) => state.targets);
  return (
    <Shell>
      <main id="content" className="page poll-page">
        <p className="eyebrow">TOOLS</p>
        <h1>Poll kit</h1>
        <p className="lede">Plan a district poll, write the questions, weight the responses to Census targets and write the methods statement. It runs in your browser. Respondent files are read on this page and are not sent anywhere or saved.</p>
        <div className="disclosure poll-honest">
          <strong>What this does not do.</strong> It does not draw a sample, collect interviews or use a voter file. A margin shown here is the margin for a random sample of that size; a poll where people chose to take part, or where most people contacted did not respond, has no true margin of error.
        </div>
        {notice ? <p className="notice" role="status">{notice}</p> : null}
        {targets ? <p className="muted">Targets prefilled for {targets.label}.</p> : null}
        <PollKit initial={targets} states={states} />
      </main>
    </Shell>
  );
}
