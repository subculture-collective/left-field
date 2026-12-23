import { publicOrigin } from "@/lib/seo";
import { newsFeed, parseNewsQuery } from "@/lib/whats-new";

export const dynamic = "force-dynamic";

/** The page's list as an Atom feed; ?state= and ?kind= narrow it the same way. */
export function GET(request: Request): Response {
  const query = parseNewsQuery(Object.fromEntries(new URL(request.url).searchParams));
  return new Response(newsFeed(query, publicOrigin), { headers: { "content-type": "application/atom+xml; charset=utf-8", "cache-control": "public, max-age=3600", "x-robots-tag": "noindex" } });
}
