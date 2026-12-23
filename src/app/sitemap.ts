import type { MetadataRoute } from "next";
import { publicOrigin } from "@/lib/seo";
import { seatFacts } from "@/lib/seat-facts";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["/", "/about", "/browse", "/calendar", "/compare", "/corrections", "/find", "/issues", "/map", "/methodology", "/outcomes", "/registered", "/sources", "/tools", "/tools/brief", "/tools/campaign-math", "/tools/polling"];
  const briefs = seatFacts().map(seat => `/priorities/${encodeURIComponent(seat.id)}`);
  return [...new Set([...routes, ...briefs])].map(path => ({ url: new URL(path, publicOrigin).href }));
}
