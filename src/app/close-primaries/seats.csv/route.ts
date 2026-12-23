import type { NextRequest } from "next/server";

import { closeCsv, findClosePrimaries, parseCloseQuery } from "@/lib/close-primaries";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each seat. */
export function GET(request: NextRequest): Response {
  return new Response(closeCsv(findClosePrimaries(parseCloseQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-close-primaries-2026.csv"', "X-Robots-Tag": "noindex" },
  });
}
