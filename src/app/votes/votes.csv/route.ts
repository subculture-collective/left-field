import type { NextRequest } from "next/server";

import { findVotes, parseVoteQuery, votesCsv } from "@/lib/key-votes-view";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each member and one column for each vote. */
export function GET(request: NextRequest): Response {
  const query = parseVoteQuery(Object.fromEntries(request.nextUrl.searchParams));
  return new Response(votesCsv(findVotes(query), query), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-votes.csv"', "X-Robots-Tag": "noindex" },
  });
}
