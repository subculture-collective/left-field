import type { NextRequest } from "next/server";

import { endorsementsCsv, findEndorsements, parseEndorsementQuery } from "@/lib/endorsements";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each candidate and endorser. */
export function GET(request: NextRequest): Response {
  return new Response(endorsementsCsv(findEndorsements(parseEndorsementQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-endorsements-house-primaries.csv"', "X-Robots-Tag": "noindex" },
  });
}
