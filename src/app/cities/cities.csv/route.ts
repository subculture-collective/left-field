import type { NextRequest } from "next/server";

import { citiesCsv, findCities, parseCityQuery } from "@/lib/city-elections";

export const dynamic = "force-dynamic";

/** The city list as filtered on the page, with what each date rests on. */
export function GET(request: NextRequest): Response {
  return new Response(citiesCsv(findCities(parseCityQuery(Object.fromEntries(request.nextUrl.searchParams)), new Date())), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-city-elections-2027.csv"', "X-Robots-Tag": "noindex" },
  });
}
