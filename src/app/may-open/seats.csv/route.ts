import type { NextRequest } from "next/server";

import { findMayOpen, mayOpenCsv, parseMayOpenQuery } from "@/lib/house-departures";

export const dynamic = "force-dynamic";

/** The list as filtered on the page. */
export function GET(request: NextRequest): Response {
  return new Response(mayOpenCsv(findMayOpen(parseMayOpenQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-house-seats-that-may-open.csv"', "X-Robots-Tag": "noindex" },
  });
}
