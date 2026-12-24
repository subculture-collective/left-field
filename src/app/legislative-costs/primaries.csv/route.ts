import type { NextRequest } from "next/server";

import { costsCsv, findCosts, parseCostQuery } from "@/lib/legislative-costs";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each candidate. */
export function GET(request: NextRequest): Response {
  return new Response(costsCsv(findCosts(parseCostQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-legislative-primary-costs.csv"', "X-Robots-Tag": "noindex" },
  });
}
