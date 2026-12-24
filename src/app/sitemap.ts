import type { MetadataRoute } from "next";
import { publicOrigin } from "@/lib/seo";
import { seatFacts } from "@/lib/seat-facts";
import { STATE_CODES } from "@/lib/state-overview";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["/", "/2027", "/about", "/ballot-access", "/calendar", "/challengers", "/cities", "/close-primaries", "/compare", "/congress", "/corrections", "/endorsements", "/find", "/in-the-news", "/issues", "/legislative-costs", "/map", "/may-open", "/member-money", "/methodology", "/mississippi-districts", "/new", "/new-members", "/open-seat-primaries", "/open-seats", "/outcomes", "/outside-money", "/primary-votes", "/priorities", "/registered", "/research", "/research/example", "/shortlist", "/sources", "/special-elections", "/states", "/unions", "/votes", ...STATE_CODES.map((code) => `/states/${code}`), "/tools", "/tools/brief", "/tools/goals", "/tools/precincts", "/tools/campaign-math", "/tools/my-seats", "/tools/polling"];
  const briefs = seatFacts().map(seat => `/priorities/${encodeURIComponent(seat.id)}`);
  return [...new Set([...routes, ...briefs])].map(path => ({ url: new URL(path, publicOrigin).href }));
}
