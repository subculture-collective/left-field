import type { NextRequest } from "next/server";

import { findNewMembers, newMembersCsv, parseNewQuery } from "@/lib/new-members";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each person. */
export function GET(request: NextRequest): Response {
  return new Response(newMembersCsv(findNewMembers(parseNewQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-new-members-2027.csv"', "X-Robots-Tag": "noindex" },
  });
}
