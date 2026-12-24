import type { NextRequest } from "next/server";

import { findNews, newsCsv, parseNewsQuery } from "@/lib/member-news";

export const dynamic = "force-dynamic";

/** The stories as filtered on the page. */
export function GET(request: NextRequest): Response {
  return new Response(newsCsv(findNews(parseNewsQuery(Object.fromEntries(request.nextUrl.searchParams)))), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-news.csv"', "X-Robots-Tag": "noindex" },
  });
}
