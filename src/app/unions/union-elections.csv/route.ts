import type { NextRequest } from "next/server";

import { findUnionElections, parseUnionQuery, unionElectionsCsv } from "@/lib/union-elections";

export const dynamic = "force-dynamic";

/** The union-election list as filtered, as a spreadsheet. */
export function GET(request: NextRequest): Response {
  return new Response(unionElectionsCsv(findUnionElections(parseUnionQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-union-elections.csv"', "X-Robots-Tag": "noindex" },
  });
}
