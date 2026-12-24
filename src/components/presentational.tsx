import Link from "next/link";
import type { ReactNode } from "react";
export function fmtDate(value: string | null | undefined) {
  if (!value) return "Not published";
  // Leave a value that is not a date readable instead of throwing on it.
  if (Number.isNaN(Date.parse(value))) return value;
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}
export function fmtNumber(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(
    value,
  );
}
export function fmtCount(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    value,
  );
}
/** $41.2 million, $360,000, $4,200: enough figures to compare, no more. */
export function fmtDollars(value: number) {
  if (value >= 999_500) return `$${(value / 1e6).toFixed(value >= 99_950_000 ? 0 : 1)} million`;
  const step = value >= 100_000 ? 10_000 : value >= 10_000 ? 1_000 : 100;
  return `$${fmtCount(Math.round(value / step) * step)}`;
}
export function fmtMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}
export function words(value: string) {
  return value.replace(/_/g, " ");
}
/** Party values arrive lower-case from the release; show them as names. */
export function partyLabel(value: string) {
  const text = words(value);
  return text.charAt(0).toLocaleUpperCase("en-US") + text.slice(1);
}
export function incumbencyLabel(status: string) {
  if (status === "unknown") return "incumbency not recorded";
  if (status === "open") return "open seat";
  return words(status);
}
export function missing(reason: string) {
  return `Unavailable — ${words(reason)}`;
}
export function fact(
  value: { kind: "value"; value: number } | { kind: "missing"; reason: string },
  formatter = fmtNumber,
) {
  return value.kind === "value"
    ? formatter(value.value)
    : missing(value.reason);
}
export function Status({ children }: { children: string }) {
  return (
    <span className={`status status-${children.replace(/_/g, "-")}`}>
      {words(children)}
    </span>
  );
}
export function Lineage({
  status,
  asOf,
  methodology,
  inputs,
}: {
  status: string;
  asOf: string;
  methodology: string;
  inputs: readonly unknown[];
}) {
  return (
    <p className="lineage">
      <Status>{status}</Status>
      <span>As of {fmtDate(asOf)}</span>
      <span>{words(methodology)}</span>
      <span>
        {inputs.length} input {inputs.length === 1 ? "snapshot" : "snapshots"}
      </span>
    </p>
  );
}
/** The approved LF mark from the Studio pack (logos/mark-primary.svg), drawn in the page's own ink and rust. */
export function LeftFieldMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="18 18 126 126" aria-hidden="true" focusable="false">
      <path d="M18 18h26v100h50v26H18z M68 18h74v26H94v24h40v26H94v50H68z" fill="currentColor" />
      <rect x="68" y="118" width="26" height="26" fill="var(--signal)" />
    </svg>
  );
}
export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header className="masthead">
        <Link prefetch={false} className="wordmark" href="/">
          <LeftFieldMark />
          LEFT FIELD
        </Link>
        <nav aria-label="Primary navigation">
          <Link prefetch={false} href="/priorities">
            Priority index
          </Link>
          <Link prefetch={false} href="/find">
            Find a seat
          </Link>
          <Link prefetch={false} href="/map">
            Map
          </Link>
          <Link prefetch={false} href="/issues">
            Issues
          </Link>
          <Link prefetch={false} href="/tools">
            Tools
          </Link>
          <Link prefetch={false} href="/calendar">
            Calendar
          </Link>
          <Link prefetch={false} href="/methodology">
            Method
          </Link>
        </nav>
      </header>
      {children}
      <footer>
        <span>
          LEFT FIELD · Seat research for Congress, governorships, and state
          legislatures · Published by SUBCULT,{" "}
          <a href="https://subcult.tv">subcult.tv</a>. Support goes to the studio’s development work, not a campaign, and cannot buy a conclusion or change a score. <a href="https://subcult.tv/support">Support SUBCULT</a>
        </span>
        <nav aria-label="Footer navigation">
          <Link prefetch={false} href="/new">
            What’s new
          </Link>
          <Link prefetch={false} href="/priorities">
            Priority index
          </Link>
          <Link prefetch={false} href="/states">
            States
          </Link>
          <Link prefetch={false} href="/methodology">
            Method
          </Link>
          <Link prefetch={false} href="/sources">
            Source ledger
          </Link>
          <Link prefetch={false} href="/outcomes">
            2026 outcomes
          </Link>
          <Link prefetch={false} href="/shortlist">
            Area shortlist
          </Link>
          <Link prefetch={false} href="/registered">
            Registered to run
          </Link>
          <Link prefetch={false} href="/open-seats">
            Open seats
          </Link>
          <Link prefetch={false} href="/new-members">
            New members
          </Link>
          <Link prefetch={false} href="/close-primaries">
            Close primaries
          </Link>
          <Link prefetch={false} href="/special-elections">
            Special elections
          </Link>
          <Link prefetch={false} href="/ballot-access">
            Getting on the ballot
          </Link>
          <Link prefetch={false} href="/cities">
            City elections
          </Link>
          <Link prefetch={false} href="/congress">
            Bills signed
          </Link>
          <Link prefetch={false} href="/votes">
            How they vote
          </Link>
          <Link prefetch={false} href="/unions">
            Union elections
          </Link>
          <Link prefetch={false} href="/challengers">
            Primary challengers
          </Link>
          <Link prefetch={false} href="/may-open">
            Seats that may open
          </Link>
          <Link prefetch={false} href="/open-seat-primaries">
            Open House primaries
          </Link>
          <Link prefetch={false} href="/legislative-costs">
            Legislative costs
          </Link>
          <Link prefetch={false} href="/member-money">
            Who pays for Congress
          </Link>
          <Link prefetch={false} href="/outside-money">
            Outside money
          </Link>
          <Link prefetch={false} href="/endorsements">
            Endorsements
          </Link>
          <Link prefetch={false} href="/corrections">
            Corrections
          </Link>
          <Link prefetch={false} href="/about">
            About
          </Link>
          <Link prefetch={false} href="/research">
            Seat research
          </Link>
        </nav>
      </footer>
    </>
  );
}
export function Notice({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="notice" aria-labelledby="notice-title">
      <h2 id="notice-title">{title}</h2>
      <div>{children}</div>
    </section>
  );
}
export function RouteState({
  code,
}: {
  code:
    | "not_found"
    | "page_not_found";
}) {
  const copy = {
    not_found: [
      "Seat not in this release",
      "This seat is not present in the active factual release.",
    ],
    page_not_found: [
      "Page not found",
      "This address does not match a page, seat record, or brief in the current release.",
    ],
  }[code];
  return (
    <Shell>
      <main id="content" className="page state">
        <p className="eyebrow">RECORD STATUS</p>
        <h1>{copy[0]}</h1>
        <p>{copy[1]}</p>
        <div className="state-actions">
          <Link prefetch={false} className="button" href="/priorities">
            Open the priority index
          </Link>
          <Link prefetch={false} className="button" href="/find">
            Find a seat
          </Link>
        </div>
      </main>
    </Shell>
  );
}
