import type { NextRequest } from "next/server";

import { findOpenSeats, openSeatsCsv, parseOpenQuery } from "@/lib/open-seats";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each seat. */
export function GET(request: NextRequest): Response {
  return new Response(openSeatsCsv(findOpenSeats(parseOpenQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-open-seats.csv"', "X-Robots-Tag": "noindex" },
  });
}
