import type { NextRequest } from "next/server";

import { findMoney, moneyCsv, parseMoneyQuery } from "@/lib/member-money-view";

export const dynamic = "force-dynamic";

/** The list as filtered on the page, one row for each member. */
export function GET(request: NextRequest): Response {
  return new Response(moneyCsv(findMoney(parseMoneyQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-member-money.csv"', "X-Robots-Tag": "noindex" },
  });
}
