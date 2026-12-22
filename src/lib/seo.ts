import type { Metadata } from "next";

export const publicOrigin = "https://left-field.subcult.tv";

const shareImage = { url: "/opengraph-image.png", width: 1200, height: 630, alt: "Left Field. Where the field bends. A research priority, not a forecast." };

export function pageMetadata(path: string, title: string, description?: string): Metadata {
  const url = new URL(path, publicOrigin).href;
  const fullTitle = `${title} | Left Field`;
  return {
    title: { absolute: fullTitle },
    ...(description ? { description } : {}),
    alternates: { canonical: url },
    // Setting openGraph here replaces the root's file-based image, so it is named again.
    openGraph: { siteName: "Left Field", type: "website", title: fullTitle, url, images: [shareImage], ...(description ? { description } : {}) },
  };
}
