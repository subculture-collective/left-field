import { describe, expect, it } from "vitest";

import { registrationChanges, type RegistrationFile } from "./registered-candidates";
import { BIG_WORKPLACE, findNews, latest, NEWS_DAYS, newsFeed, newsQuerySearch, parseNewsQuery, whatsNew, type NewsItem } from "./whats-new";

const NOW = new Date("2026-12-23T18:00:00Z");
const everything = { state: "", kind: "" } as const;

describe("what's new", () => {
  it("keeps the last 60 days in order, each item once and with a page behind it", () => {
    const items = whatsNew(NOW), from = new Date(NOW.getTime() - NEWS_DAYS * 86_400_000).toISOString().slice(0, 10);
    expect(new Set(items.map(({ kind }) => kind))).toEqual(new Set(["open", "special", "signed", "registered", "union"]));
    expect(new Set(items.map(({ id }) => id)).size).toBe(items.length);
    expect(items.map(({ date }) => date)).toEqual(items.map(({ date }) => date).sort().reverse());
    for (const item of items) {
      expect(item.date >= from && item.date <= "2026-12-23", item.id).toBe(true);
      expect(item.href, item.id).toMatch(/^\/(priorities|special-elections|unions)/);
      expect(item.text, item.id).toMatch(/^\S.*[.]$/);
      expect(`${item.title} ${item.text}`, item.id).not.toMatch(/undefined|null|NaN|\.\.| {2}/);
    }
  });

  it("puts members who signed one bill together, and people in one file, only in the national list", () => {
    const together = findNews(everything, NOW).filter(({ stateCode }) => stateCode === "");
    expect(together.find(({ title }) => title === "11 members of Congress")?.text).toMatch(/^Signed on: Homes Act \(social housing\)\. They are Adelita Grijalva \(AZ-07\), .* and Yvette Clarke \(NY-09\)\.$/);
    expect(together.some(({ kind, text }) => kind === "registered" && text.includes("AZ-S3: Wendy Rogers (Republican); CA-11:"))).toBe(true);
    const york = findNews({ state: "NY", kind: "signed" }, NOW);
    expect(york.map(({ title }) => title)).toContain("Ritchie Torres (NY-15)");
    expect(york.every(({ stateCode }) => stateCode === "NY")).toBe(true);
  });

  it("leaves small workplaces to their own state", () => {
    const small = whatsNew(NOW).find((item) => item.small)!;
    expect(small.kind).toBe("union");
    expect(findNews(everything, NOW)).not.toContain(small);
    expect(findNews({ state: small.stateCode, kind: "" }, NOW)).toContain(small);
    expect(BIG_WORKPLACE).toBe(100);
  });

  it("reads and writes the filters", () => {
    expect(parseNewsQuery({ state: "ny", kind: "union" })).toEqual({ state: "NY", kind: "union" });
    expect(parseNewsQuery({ state: "ZZ", kind: "toString" })).toEqual(everything);
    expect(newsQuerySearch({ state: "NY", kind: "open" }, 2)).toBe("?state=NY&kind=open&page=2");
    expect(newsQuerySearch(everything)).toBe("");
  });

  it("takes one of each kind before a second of any", () => {
    const item = (id: string, kind: NewsItem["kind"]): NewsItem => ({ id, kind, date: "2026-12-01", stateCode: "NY", title: id, text: "", href: "/", also: null, source: null, small: false, crowd: null });
    expect(latest([item("a", "special"), item("b", "special"), item("c", "special"), item("d", "open"), item("e", "union")], 4).map(({ id }) => id)).toEqual(["a", "b", "d", "e"]);
  });

  it("writes a feed a reader can parse", () => {
    const feed = new DOMParser().parseFromString(newsFeed({ state: "NY", kind: "" }, "https://example.org", NOW), "application/xml");
    expect(feed.querySelector("parsererror")).toBeNull();
    expect(feed.querySelector("feed > title")!.textContent).toBe("Left Field: New York: what’s new");
    expect(feed.querySelector("feed > id")!.textContent).toBe("https://example.org/new?state=NY");
    expect(feed.querySelectorAll("entry").length).toBe(findNews({ state: "NY", kind: "" }, NOW).length);
    expect(new Set([...feed.querySelectorAll("entry > id")].map((id) => id.textContent)).size).toBe(feed.querySelectorAll("entry").length);
  });
});

describe("who is new in the Commission's file", () => {
  const seat = { chamber: "house", stateCode: "NY", label: "NY-14", nextElection: 2028, holder: "Alexandria Ocasio-Cortez" } as const;
  const row = (candidateName: string, over: Partial<RegistrationFile["rows"][number]> = {}) => ({ candidateId: candidateName, candidateName, party: "DEM", electionYear: 2028, officeState: "NY", office: "H" as const, officeDistrict: "14", incumbentChallengerStatus: null, status: "N" as const, principalCommitteeId: null, ...over });
  const file = (asOf: string, ...rows: ReturnType<typeof row>[]): RegistrationFile => ({ asOf, rows });

  it("names people the file before did not have, and those who have since passed $5,000", () => {
    const changes = registrationChanges(seat, [file("2026-12-01", row("DOE, JANE")), file("2026-12-08", row("DOE, JANE", { status: "C" }), row("ROE, RICHARD", { party: "REP" })), file("2026-12-15", row("DOE, JANE", { status: "C" }), row("ROE, RICHARD", { party: "REP" }))]);
    expect(changes.map(({ asOf, registered, passed }) => [asOf, registered.map(({ name }) => name), passed.map(({ name }) => name)])).toEqual([["2026-12-08", ["Richard Roe"], ["Jane Doe"]]]);
  });

  it("does not count a second registration or a change of party as someone new", () => {
    expect(registrationChanges(seat, [file("2026-12-01", row("DOE, JANE")), file("2026-12-08", row("DOE, JANE"), row("DOE, JANE MARIE", { candidateId: "2", party: "IND" }))])).toEqual([]);
  });

  it("says nothing with one file, or about a state office", () => {
    expect(registrationChanges(seat, [file("2026-12-01", row("DOE, JANE"))])).toEqual([]);
    expect(registrationChanges({ ...seat, chamber: "state_house" }, [file("2026-12-01"), file("2026-12-08", row("DOE, JANE"))])).toEqual([]);
  });
});
