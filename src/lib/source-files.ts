/** Who published the files the site was built from, counted from the source lock. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

type LockEntry = Readonly<{ url?: string | null; byteSize?: number | null; retainedStatus: string }>;
export type SourcePublisher = Readonly<{ name: string; url: string; files: number; bytes: number }>;
export type SourceFiles = Readonly<{
  /** Files as someone else published them, whether or not a copy is kept. */
  files: number;
  bytes: number;
  /** Files this project made from those. */
  derived: number;
  /** Files recorded by address, size and hash only: some hold candidates’ home addresses, others were too large or not ours to copy. */
  notKept: number;
  publishers: readonly SourcePublisher[];
}>;

/** The site a file came from: the repository for GitHub, and the original site for a copy at the Internet Archive. */
export function sourcePublisher(address: string): Readonly<{ name: string; url: string }> {
  const url = new URL(address);
  if (url.hostname === "raw.githubusercontent.com" || url.hostname === "github.com") {
    const name = `github.com/${url.pathname.split("/").slice(1, 3).join("/")}`;
    return { name, url: `https://${name}` };
  }
  const archived = url.hostname === "web.archive.org" ? url.pathname.match(/^\/web\/[^/]+\/(https?:\/\/?.+)$/)?.[1] : undefined;
  if (archived) return sourcePublisher(archived.replace(/^(https?:)\/+/, "$1//"));
  const name = url.hostname.replace(/^www\./, "");
  return { name, url: `https://${url.hostname}/` };
}

export function summarizeSourceFiles(entries: readonly LockEntry[]): SourceFiles {
  const publishers = new Map<string, { name: string; url: string; files: number; bytes: number }>();
  let files = 0, bytes = 0, derived = 0, notKept = 0;
  for (const entry of entries) {
    if (!entry.url) { derived += 1; continue; }
    const publisher = sourcePublisher(entry.url);
    const row = publishers.get(publisher.name) ?? { ...publisher, files: 0, bytes: 0 };
    row.files += 1; row.bytes += entry.byteSize ?? 0;
    publishers.set(publisher.name, row);
    files += 1; bytes += entry.byteSize ?? 0;
    if (entry.retainedStatus !== "retained") notKept += 1;
  }
  return { files, bytes, derived, notKept, publishers: [...publishers.values()].sort((left, right) => right.files - left.files || left.name.localeCompare(right.name)) };
}

let loaded: SourceFiles | undefined;
export function loadSourceFiles(root = process.cwd()): SourceFiles {
  return (loaded ??= summarizeSourceFiles((JSON.parse(readFileSync(join(root, "data/source-lock.json"), "utf8")) as { entries: LockEntry[] }).entries));
}
