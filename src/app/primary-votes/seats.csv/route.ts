import type { NextRequest } from "next/server";

import { electorateFor } from "@/lib/primary-precincts";
import { findPrimaryVotes, parsePrimaryVotesQuery, primaryVotesCsv } from "@/lib/primary-votes";

export const dynamic = "force-dynamic";

/** The list as filtered on the page. */
export function GET(request: NextRequest): Response {
  const query = parsePrimaryVotesQuery(Object.fromEntries(request.nextUrl.searchParams));
  return new Response(primaryVotesCsv(electorateFor(query.primary), findPrimaryVotes(query)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="left-field-${query.primary}-by-district.csv"`, "X-Robots-Tag": "noindex" },
  });
}
