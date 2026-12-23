import type { AnchorHTMLAttributes } from "react";

/**
 * The edge adds an analytics loader to every page. It records clicks and copied
 * text, and stands down when this flag is already set. Pages where someone types
 * a campaign plan or opens a survey file set it before the loader runs.
 */
export const PRIVATE_TOOL_PATHS = ["/tools/campaign-math", "/tools/my-seats", "/tools/polling"] as const;
export const PrivatePage = () => <script dangerouslySetInnerHTML={{ __html: "window.__subcultRybbit=true" }} />;

/** Opens a private page as a fresh document: an in-app link would carry a running tracker along. */
export function PrivateLink({ children, ...anchor }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a {...anchor}>{children}</a>;
}
