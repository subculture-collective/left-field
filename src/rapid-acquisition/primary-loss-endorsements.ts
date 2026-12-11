import { createHash } from "node:crypto";

import { hash } from "./shared";

/**
 * Public endorsements of the people in each 2026 Democratic primary that a Democratic holder lost
 * (issue #82): the winner or winners and the losing holder. The package records only that a listed
 * organization endorsed or listed a person, with its own words, page and copy. It never labels views.
 * See docs/data/primary-loss-endorsements.md.
 */
export const ENDORSING_ORGANIZATIONS = [
  "Democratic Socialists of America",
  "Working Families Party",
  "Justice Democrats",
  "Our Revolution",
  "Sunrise Movement",
  "Leaders We Deserve",
] as const;
export type EndorsingOrganization = (typeof ENDORSING_ORGANIZATIONS)[number];

/** Aggregators may lead to a page but are never evidence. */
export const AGGREGATOR_HOSTS = ["bluevoterguide.org", "ballotpedia.org", "wikipedia.org", "vote411.org", "pol-rev.com", "brookings.edu", "runforsomething.net", "trackaipac.com"] as const;

/** Words that would label a person's views. No authored field or quote may carry them. */
const VIEW_LABEL = /\b(progressives?|left(ist|-wing)?|moderates?|conservatives?|centrists?|establishment|insurgents?|radicals?|socialists?|liberals?|far-left|far-right|right-wing)\b/i;

export const PACKAGE_HASH_DOMAIN = "dsa-seats:primary-loss-endorsements-package:v1";

const DEMOCRATIC_HELD_ROUTES = new Set(["deep_blue", "aipac_supported_blue", "democratic_incumbent_primary"]);

/** The seats whose Democratic holder lost a 2026 primary, as the evaluation counts them. */
export const primaryLossSeatIds = (rows: readonly { readonly seatId: string; readonly outcome: string; readonly route: string | null }[]): Set<string> =>
  new Set(rows.filter((row) => row.outcome === "incumbent_lost_primary" && row.route !== null && DEMOCRATIC_HELD_ROUTES.has(row.route)).map((row) => row.seatId));

export type EndorsementPerson = {
  readonly seatId: string;
  readonly seatLabel: string;
  readonly contestId: string;
  readonly role: "winner" | "holder";
  readonly name: string;
  readonly status: "found" | "not_found";
  readonly searchedOn: string;
  readonly searched: readonly string[];
};

export type EndorsementRecord = {
  readonly seatId: string;
  readonly contestId: string;
  readonly role: "winner" | "holder";
  readonly name: string;
  readonly organization: EndorsingOrganization;
  readonly unit: string;
  readonly kind: "endorsed" | "listed";
  readonly evidence: "organization_page" | "news_report";
  readonly quote: string | null;
  readonly url: string;
  readonly pageDate: string;
  readonly retrievedAt: string;
  readonly readFrom: "live" | "wayback";
  readonly waybackUrl: string;
  readonly retainedPath: string;
  readonly sha256: string;
};

export type EndorsementSummary = {
  readonly losses: number;
  readonly winners: { readonly people: number; readonly endorsed: number; readonly listedOnly: number; readonly notFound: number };
  readonly holders: { readonly people: number; readonly endorsed: number; readonly listedOnly: number; readonly notFound: number };
  readonly lossesToWinnerWithRecord: number;
  readonly lossesWithHolderRecord: number;
  readonly winnersByOrganization: Readonly<Record<EndorsingOrganization, number>>;
  readonly records: number;
};

export type PrimaryLossEndorsementPackage = {
  readonly schema: "dsa-seats:primary-loss-endorsements:v1";
  readonly version: string;
  readonly researchedOn: string;
  readonly ledger: { readonly version: string; readonly packageSha256: string };
  readonly organizations: readonly EndorsingOrganization[];
  readonly people: readonly EndorsementPerson[];
  readonly endorsements: readonly EndorsementRecord[];
  readonly summary: EndorsementSummary;
  readonly packageSha256: string;
};

const PERSON_KEYS = ["seatId", "seatLabel", "contestId", "role", "name", "status", "searchedOn", "searched"];
const RECORD_KEYS = ["seatId", "contestId", "role", "name", "organization", "unit", "kind", "evidence", "quote", "url", "pageDate", "retrievedAt", "readFrom", "waybackUrl", "retainedPath", "sha256"];
const PACKAGE_KEYS = ["schema", "version", "researchedOn", "ledger", "organizations", "people", "endorsements", "summary", "packageSha256"];

const personKey = (value: { seatId: string; role: string; name: string }) => `${value.seatId}\0${value.role}\0${value.name}`;
/** Compares a quote with saved page text, ignoring spacing and typographic quote and dash forms. */
const flatten = (text: string) => text.normalize("NFC").replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const sameKeys = (value: object, keys: readonly string[]) => Object.keys(value).length === keys.length && keys.every((key) => key in value);

const tally = (people: readonly EndorsementPerson[], records: readonly EndorsementRecord[]) => {
  const kinds = new Map<string, Set<string>>();
  for (const record of records) {
    const key = personKey(record);
    kinds.set(key, (kinds.get(key) ?? new Set()).add(record.kind));
  }
  return {
    people: people.length,
    endorsed: people.filter((person) => kinds.get(personKey(person))?.has("endorsed")).length,
    listedOnly: people.filter((person) => kinds.get(personKey(person))?.has("listed") && !kinds.get(personKey(person))?.has("endorsed")).length,
    notFound: people.filter((person) => !kinds.has(personKey(person))).length,
  };
};

export const summarizeEndorsements = (people: readonly EndorsementPerson[], records: readonly EndorsementRecord[]): EndorsementSummary => {
  const winners = people.filter((person) => person.role === "winner");
  const holders = people.filter((person) => person.role === "holder");
  const seatsWith = (role: EndorsementRecord["role"]) => new Set(records.filter((record) => record.role === role).map((record) => record.seatId)).size;
  const winnersByOrganization = Object.fromEntries(ENDORSING_ORGANIZATIONS.map((organization) => [
    organization,
    new Set(records.filter((record) => record.role === "winner" && record.organization === organization).map(personKey)).size,
  ])) as Record<EndorsingOrganization, number>;
  return {
    losses: new Set(people.map((person) => person.seatId)).size,
    winners: tally(winners, records.filter((record) => record.role === "winner")),
    holders: tally(holders, records.filter((record) => record.role === "holder")),
    lossesToWinnerWithRecord: seatsWith("winner"),
    lossesWithHolderRecord: seatsWith("holder"),
    winnersByOrganization,
    records: records.length,
  };
};

export const packageHash = (value: Omit<PrimaryLossEndorsementPackage, "packageSha256">): string => hash(PACKAGE_HASH_DOMAIN, value);

/** Recomputes the summary and the package hash from the people and records. */
export const signPackage = (value: PrimaryLossEndorsementPackage): PrimaryLossEndorsementPackage => {
  const unsigned = Object.fromEntries(Object.entries({ ...value, summary: summarizeEndorsements(value.people, value.endorsements) }).filter(([key]) => key !== "packageSha256")) as Omit<PrimaryLossEndorsementPackage, "packageSha256">;
  return { ...unsigned, packageSha256: packageHash(unsigned) };
};

/**
 * Returns every rule the package breaks; an empty list means it passes. `readRetained` returns a
 * retained file's bytes or null, and `lossSeatIds` the seats whose Democratic holder lost.
 */
export const verifyEndorsementPackage = (value: PrimaryLossEndorsementPackage, readRetained: (path: string) => Buffer | null, lossSeatIds: ReadonlySet<string>): string[] => {
  const errors: string[] = [];
  const fail = (message: string) => errors.push(message);
  if (!sameKeys(value, PACKAGE_KEYS)) fail("PACKAGE_KEYS");
  if (value.schema !== "dsa-seats:primary-loss-endorsements:v1") fail("SCHEMA");
  if (value.organizations.join("|") !== ENDORSING_ORGANIZATIONS.join("|")) fail("ORGANIZATION_LIST");

  const people = new Map<string, EndorsementPerson>();
  for (const person of value.people) {
    const at = `${person.seatLabel} ${person.role} ${person.name}`;
    if (!sameKeys(person, PERSON_KEYS)) fail(`PERSON_KEYS:${at}`);
    if (people.has(personKey(person))) fail(`PERSON_DUPLICATE:${at}`);
    people.set(personKey(person), person);
    if (!lossSeatIds.has(person.seatId)) fail(`PERSON_NOT_A_LOSS:${at}`);
    if (person.role !== "winner" && person.role !== "holder") fail(`PERSON_ROLE:${at}`);
    if (!isDate(person.searchedOn)) fail(`PERSON_SEARCHED_ON:${at}`);
    if (person.status === "not_found" && person.searched.length === 0) fail(`NOT_FOUND_WITHOUT_SEARCH:${at}`);
    if (VIEW_LABEL.test(person.name) || person.searched.some((entry) => !entry.startsWith("http") && VIEW_LABEL.test(entry))) fail(`VIEW_LABEL:${at}`);
  }
  for (const seatId of lossSeatIds) {
    const roles = value.people.filter((person) => person.seatId === seatId).map((person) => person.role);
    if (roles.filter((role) => role === "holder").length !== 1 || !roles.includes("winner")) fail(`LOSS_PEOPLE:${seatId}`);
  }

  const texts = new Map<string, string | null>();
  for (const record of value.endorsements) {
    const at = `${record.seatId} ${record.name} ${record.organization} ${record.url}`;
    if (!sameKeys(record, RECORD_KEYS)) fail(`RECORD_KEYS:${at}`);
    const person = people.get(personKey(record));
    if (!person || person.contestId !== record.contestId) fail(`RECORD_PERSON:${at}`);
    if (!(ENDORSING_ORGANIZATIONS as readonly string[]).includes(record.organization)) fail(`ORGANIZATION_OUTSIDE_LIST:${at}`);
    if (!record.unit) fail(`UNIT:${at}`);
    if (record.kind !== "endorsed" && record.kind !== "listed") fail(`KIND:${at}`);
    if (record.evidence !== "organization_page" && record.evidence !== "news_report") fail(`EVIDENCE:${at}`);
    let host = "";
    try {
      const url = new URL(record.url);
      host = url.hostname;
      if (url.protocol !== "https:" && url.protocol !== "http:") fail(`URL:${at}`);
    } catch {
      fail(`URL:${at}`);
    }
    if (AGGREGATOR_HOSTS.some((aggregator) => host === aggregator || host.endsWith(`.${aggregator}`))) fail(`AGGREGATOR:${at}`);
    if (!/^https:\/\/web\.archive\.org\/web\/\d{14}\/.+/.test(record.waybackUrl)) fail(`WAYBACK_URL:${at}`);
    if (record.pageDate !== "undated" && !isDate(record.pageDate)) fail(`PAGE_DATE:${at}`);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(record.retrievedAt)) fail(`RETRIEVED_AT:${at}`);
    if (record.readFrom !== "live" && record.readFrom !== "wayback") fail(`READ_FROM:${at}`);
    if (!/^[a-f0-9]{64}$/.test(record.sha256)) fail(`SHA256:${at}`);
    if (!texts.has(record.retainedPath)) {
      const bytes = readRetained(record.retainedPath);
      texts.set(record.retainedPath, bytes && createHash("sha256").update(bytes).digest("hex") === record.sha256 ? bytes.toString("utf8") : null);
    }
    const text = texts.get(record.retainedPath);
    if (text === null || text === undefined) fail(`RETAINED_TEXT:${at}`);
    if (record.quote !== null) {
      if (record.quote.split(/\s+/).length > 30) fail(`QUOTE_LENGTH:${at}`);
      if (VIEW_LABEL.test(record.quote.replace(/Democratic Socialists of America/g, ""))) fail(`VIEW_LABEL:${at}`);
      if (text && !flatten(text).includes(flatten(record.quote))) fail(`QUOTE_NOT_ON_PAGE:${at}`);
    }
  }
  for (const person of value.people) {
    const found = value.endorsements.some((record) => personKey(record) === personKey(person));
    if ((person.status === "found") !== found) fail(`STATUS:${person.seatLabel} ${person.name}`);
  }

  const { packageSha256, ...unsigned } = value;
  if (JSON.stringify(summarizeEndorsements(value.people, value.endorsements)) !== JSON.stringify(value.summary)) fail("SUMMARY");
  if (packageHash(unsigned) !== packageSha256) fail("PACKAGE_SHA256");
  return errors;
};
