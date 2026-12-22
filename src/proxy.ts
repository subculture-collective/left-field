import { NextResponse, type NextRequest } from "next/server";

import { getPool } from "@/db/client";
import { PostgresSeatResearchRepository } from "@/repositories/postgres";
import { reportPageFailure, UNAVAILABLE_COPY } from "@/ui/page-failure";

/**
 * Answers 503 for the pages that read the database when it cannot be read.
 *
 * A page cannot do this itself: the App Router has no way to set a page's
 * status, and `loading.tsx` commits 200 before the read finishes. So the read
 * every one of these pages starts with, the published release, runs here first.
 * Monitors, caches and search engines then see the outage. A read that fails
 * later in a page throws, which answers 500. The Priority Index and its briefs
 * need no database and are not in the matcher.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  // Without a database, development serves the in-memory release.
  if (process.env.NODE_ENV !== "production" && !process.env.WEB_DATABASE_URL && !process.env.DATABASE_URL) return NextResponse.next();
  try {
    await new PostgresSeatResearchRepository(getPool()).getActiveRelease();
    return NextResponse.next();
  } catch (error) {
    reportPageFailure(request.nextUrl.pathname.replace(/^\/seats\/.+/, "/seats/[id]"), error);
    return new NextResponse(unavailablePage, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "120" } });
  }
}

// A prefetch does not render the page, so it needs no check. Next reads this at build time: write every value out.
export const config = {
  matcher: [
    { source: "/browse", missing: [{ type: "header", key: "next-router-prefetch" }] },
    { source: "/methodology", missing: [{ type: "header", key: "next-router-prefetch" }] },
    { source: "/seats/:id", missing: [{ type: "header", key: "next-router-prefetch" }] },
    { source: "/sources", missing: [{ type: "header", key: "next-router-prefetch" }] },
  ],
};

const unavailablePage = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${UNAVAILABLE_COPY.heading} | Left Field</title>
<style>
body { margin: 0; background: #f4f0e6; color: #16221f; font: 1.15rem/1.5 Georgia, serif; }
header, main { max-width: 720px; margin: 0 auto; padding: 1.5rem; }
header { border-bottom: 1px solid #16221f; font-weight: bold; }
main { padding-top: 10vh; }
h1 { font-size: clamp(2rem, 5vw, 4rem); line-height: 1; letter-spacing: -.045em; margin: 0 0 1rem; }
a { color: inherit; }
</style>
</head>
<body>
<header><a href="/">Left Field</a></header>
<main id="content">
<h1>${UNAVAILABLE_COPY.heading}</h1>
<p>${UNAVAILABLE_COPY.body}</p>
<p>The <a href="/">Priority Index</a> and its seat briefs still work.</p>
</main>
</body>
</html>
`;
