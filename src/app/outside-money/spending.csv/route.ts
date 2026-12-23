import type { NextRequest } from "next/server";

import { findOutside, outsideCsv, parseOutsideQuery } from "@/lib/outside-money";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each group, candidate and side. */
export function GET(request: NextRequest): Response {
  return new Response(outsideCsv(findOutside(parseOutsideQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-outside-money-house-primaries.csv"', "X-Robots-Tag": "noindex" },
  });
}
