import type { NextRequest } from "next/server";

import { findOpenPrimaries, openPrimariesCsv, parseOpenPrimaryQuery } from "@/lib/open-primaries";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each candidate. */
export function GET(request: NextRequest): Response {
  return new Response(openPrimariesCsv(findOpenPrimaries(parseOpenPrimaryQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-open-house-primaries.csv"', "X-Robots-Tag": "noindex" },
  });
}
