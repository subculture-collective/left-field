import type { NextRequest } from "next/server";

import { challengesCsv, findChallenges, parseChallengeQuery } from "@/lib/primary-challenges";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each challenger. */
export function GET(request: NextRequest): Response {
  return new Response(challengesCsv(findChallenges(parseChallengeQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-house-primary-challengers.csv"', "X-Robots-Tag": "noindex" },
  });
}
