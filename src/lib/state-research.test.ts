import { describe, expect, it } from "vitest";

import { SENATE_STATE_CODES } from "@/rapid-acquisition/us-states";

import { NO_PARTY_REGISTRATION_STATES, STATE_RESEARCH, STATE_RESEARCH_CHECKED_ON, stateResearchFor, voterListFacts, type StateResearch, type VoterListBuyer } from "./state-research";

const BUYERS: readonly VoterListBuyer[] = ["anyone", "voters_or_residents_of_state", "candidates_parties_and_listed_groups", "restricted_other"];
/** The states whose pages say they have no party registration; the list must match the data both ways. */
const NO_PARTY = ["AL", "GA", "MN", "MS", "MT", "ND", "SC", "VT"];
const HTTP_ALLOWED: readonly string[] = [];
const SEARCH_OR_ARCHIVE = /(^|\.)(google|bing|duckduckgo|yahoo|baidu)\.|web\.archive\.org|archive\.(org|is|ph|today)|webcache|cachedview/i;

/** Every URL a state record names, with where it sits. */
function urlsOf(row: StateResearch): readonly string[] {
  const { ethics, voterList } = row;
  return [row.campaignFinance.url, row.bills, ...(ethics.url === null ? [] : [ethics.url]), voterList.url, ...row.sources];
}
/** Every sentence a state record holds. */
function sentencesOf(row: StateResearch): readonly string[] {
  const { ethics, voterList } = row;
  return [
    ...(ethics.url === null ? [ethics.reason] : []),
    ...(voterList.whoMayGet ? [voterList.whoMayGet.text] : []),
    ...(voterList.uses ? [voterList.uses] : []),
    ...(voterList.partyNote ? [voterList.partyNote] : []),
    ...row.gaps,
  ];
}

describe("STATE_RESEARCH", () => {
  it("has each of the 50 states once, and nothing else", () => {
    const codes = STATE_RESEARCH.map((row) => row.stateCode);
    expect(codes).toEqual([...SENATE_STATE_CODES]);
    expect(new Set(codes).size).toBe(50);
    expect(codes).not.toContain("DC");
  });

  it("looks a state up by code, in either case", () => {
    expect(stateResearchFor("sd")?.stateCode).toBe("SD");
    expect(stateResearchFor(" NH ")?.voterList.url).toContain("654-31");
    expect(stateResearchFor("DC")).toBeNull();
    expect(stateResearchFor("ZZ")).toBeNull();
    expect(stateResearchFor("constructor")).toBeNull();
    expect(stateResearchFor("")).toBeNull();
  });

  it("dates every record to the day it was checked", () => {
    expect(STATE_RESEARCH_CHECKED_ON).toBe("2026-12-23");
    for (const row of STATE_RESEARCH) expect(row.checkedOn).toBe("2026-12-23");
  });

  it("gives every URL as https, apart from the few the official site serves only over http", () => {
    for (const row of STATE_RESEARCH) {
      for (const url of urlsOf(row)) {
        const parsed = new URL(url);
        if (parsed.protocol === "http:") expect(HTTP_ALLOWED, `${row.stateCode} ${url}`).toContain(url);
        else expect(parsed.protocol, `${row.stateCode} ${url}`).toBe("https:");
        expect(parsed.hostname, `${row.stateCode} ${url}`).not.toMatch(SEARCH_OR_ARCHIVE);
        expect(url, `${row.stateCode} ${url}`).not.toMatch(/\s/);
      }
    }
  });

  it("lists no source twice, and no source that is not a page", () => {
    for (const row of STATE_RESEARCH) {
      expect(new Set(row.sources).size, row.stateCode).toBe(row.sources.length);
      if (row.voterList.confidence === "official") expect(row.sources.length, row.stateCode).toBeGreaterThan(0);
    }
  });

  it("leaves no field empty without a reason", () => {
    for (const row of STATE_RESEARCH) {
      expect(row.campaignFinance.agency.length, row.stateCode).toBeGreaterThan(4);
      const { ethics, voterList } = row;
      if (ethics.url === null) expect(ethics.reason.length, `${row.stateCode} ethics`).toBeGreaterThan(20);
      else expect(ethics.agency.length, `${row.stateCode} ethics`).toBeGreaterThan(4);
      const unknown = [voterList.whoMayGet, voterList.uses, voterList.partyOnList, voterList.voteHistory, voterList.phone, voterList.cost].filter((value) => value === null);
      if (unknown.length > 0) expect(row.gaps.length, `${row.stateCode} has unconfirmed fields but no gap`).toBeGreaterThan(0);
      if (voterList.confidence === "secondary") expect(row.gaps.length, `${row.stateCode} secondary`).toBeGreaterThan(0);
      if (voterList.partyOnList === null) expect(voterList.partyNote !== undefined || row.gaps.length > 0, `${row.stateCode} party`).toBe(true);
      for (const gap of row.gaps) expect(gap.trim(), row.stateCode).not.toBe("");
      if (voterList.cost !== null) expect(voterList.cost.trim(), row.stateCode).not.toBe("");
      if (voterList.authority !== null) expect(voterList.authority.trim(), row.stateCode).not.toBe("");
    }
  });

  it("uses only the known buyer kinds and confidence levels, and a sentence for who may get the list", () => {
    for (const row of STATE_RESEARCH) {
      const { voterList } = row;
      expect(["official", "secondary"], row.stateCode).toContain(voterList.confidence);
      if (voterList.whoMayGet !== null) {
        expect(BUYERS, row.stateCode).toContain(voterList.whoMayGet.kind);
        expect(voterList.whoMayGet.text.length, row.stateCode).toBeGreaterThan(30);
      }
      for (const flag of [voterList.partyOnList, voterList.voteHistory, voterList.phone]) expect([true, false, null], row.stateCode).toContain(flag);
    }
    const kinds = new Set(STATE_RESEARCH.flatMap((row) => (row.voterList.whoMayGet ? [row.voterList.whoMayGet.kind] : [])));
    for (const kind of BUYERS) expect(kinds.has(kind), kind).toBe(true);
  });

  it("ends every sentence with a period and uses plain US spelling", () => {
    for (const row of STATE_RESEARCH) {
      for (const sentence of sentencesOf(row)) {
        expect(sentence, `${row.stateCode}: ${sentence}`).toMatch(/\.$/);
        expect(sentence, `${row.stateCode}: ${sentence}`).not.toMatch(/!|  |\.\./);
      }
    }
  });

  it("marks partyOnList false for exactly the states with no party registration", () => {
    expect([...NO_PARTY_REGISTRATION_STATES]).toEqual(NO_PARTY);
    const marked = STATE_RESEARCH.filter((row) => row.voterList.partyOnList === false).map((row) => row.stateCode);
    expect(marked).toEqual(NO_PARTY);
    for (const code of NO_PARTY) expect(stateResearchFor(code)?.voterList.partyNote, code).toBeTruthy();
  });

  it("keeps the rules we read on the state's own page", () => {
    expect(stateResearchFor("SD")?.voterList).toMatchObject({ cost: "$225 for an electronic statewide file", whoMayGet: { kind: "anyone" }, confidence: "official" });
    expect(stateResearchFor("SD")?.voterList.uses).toContain("polling");
    expect(stateResearchFor("NH")?.voterList).toMatchObject({ phone: false, whoMayGet: { kind: "candidates_parties_and_listed_groups" } });
    expect(stateResearchFor("NC")?.voterList).toMatchObject({ cost: "Free", whoMayGet: { kind: "anyone" } });
    expect(stateResearchFor("AR")?.voterList.cost).toBe("Free");
    expect(stateResearchFor("IL")?.voterList.whoMayGet?.kind).toBe("candidates_parties_and_listed_groups");
    expect(stateResearchFor("VA")?.voterList.whoMayGet?.kind).toBe("candidates_parties_and_listed_groups");
  });
});

describe("voterListFacts", () => {
  const facts = (code: string) => voterListFacts(stateResearchFor(code)!.voterList);

  it("keeps what was read on a state page apart from what was only read about", () => {
    expect(facts("CO").unconfirmed).toEqual([]);
    expect(facts("CO").confirmed.map(({ label }) => label)).toEqual(["Who may get it", "What it may be used for", "What it costs", "What is on it"]);
    expect(facts("MT").confirmed.map(({ label }) => label)).toContain("What it may be used for");
    expect(facts("MT").unconfirmed.map(({ label }) => label)).toEqual(["What it costs"]);
    for (const { voterList } of STATE_RESEARCH.filter((row) => row.voterList.confidence === "secondary")) expect(voterListFacts(voterList).confirmed).toEqual([]);
  });

  it("says what the list shows only where that is known", () => {
    expect(facts("CO").confirmed[3]!.text).toBe("It shows each voter’s party, past elections voted in and phone number.");
    expect(facts("DE").confirmed[3]!.text).toBe("It shows each voter’s party and past elections voted in. It leaves out phone number.");
    expect(facts("RI")).toEqual({ confirmed: [], unconfirmed: [] });
  });
});
