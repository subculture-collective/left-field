import type { NextRequest } from "next/server";

import { seatFacts } from "@/lib/seat-facts";
import { findSeats, parseSeatQuery, seatsCsv } from "@/lib/seat-finder";

export const dynamic = "force-dynamic";

/** The finder's current list as a spreadsheet, with a reason column beside every group of values that can be missing. */
export function GET(request: NextRequest): Response {
  const query = parseSeatQuery(Object.fromEntries(request.nextUrl.searchParams));
  return new Response(seatsCsv(findSeats(seatFacts(), query)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-seats.csv"', "X-Robots-Tag": "noindex" },
  });
}
