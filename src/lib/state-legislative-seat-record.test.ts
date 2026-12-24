import { describe, expect, it } from "vitest";

import { readSourceLock } from "@/rapid-acquisition/intake/source-lock";
import listed from "@/rapid-acquisition/listed-primaries.json";
import { readStateLegislativeScoreV01Projection } from "@/rapid-acquisition/state-legislative-score-v01";

import { stateLegislativeSeatRecord, stateLegislativeSeatSummaries, type Fact, type SeatElection, type StateLegislativeSeatRecord } from "./state-legislative-seat-record";

const record = (seatId: string): StateLegislativeSeatRecord => stateLegislativeSeatRecord(seatId) ?? expect.fail(`no record for ${seatId}`);
const valueOf = <T,>(fact: Fact<T>): T => fact.value ?? expect.fail(`missing: ${"reason" in fact ? fact.reason : ""}`);
const reasonOf = (fact: Fact<unknown>): string => "reason" in fact ? fact.reason : expect.fail(`not missing: ${JSON.stringify(fact)}`);
const lineOf = (election: SeatElection) => valueOf(election.holder);

describe("state-legislative seat record", () => {
  it("answers for a contested seat with sources on every value", () => {
    const va1 = record("seat_state_va_lower_1_1");
    expect(va1.holder).toEqual({ value: { name: "Patrick Hope", personId: expect.stringMatching(/^ocd-person\//), party: "Democratic", caucus: "Democratic" }, sourceIds: [expect.stringMatching(/^openstates-people-va-\d{8}$/)] });
    expect(valueOf(va1.nextElection)).toEqual({ year: 2027, termYears: 2 });
    expect(valueOf(va1.score).components.map((component) => component.key)).toEqual(["blue_baseline", "primary_feasibility", "incumbent_alignment_gap", "cash_vulnerability"]);

    const general = valueOf(va1.lastGeneral);
    expect(general).toMatchObject({ kind: "general", electionDate: "2025-11-04", special: false, places: 1, contested: true, certified: true, totalVotes: { value: 41541 } });
    expect(general.candidates.map((line) => [line.name, line.party.value, line.votes.value, line.writeIn])).toEqual([["Patrick A. Hope", "Democratic", 33850, false], ['William J. "Bill" Moher III', "Republican", 7595, false], ["Write-In", null, 96, true]]);
    expect(lineOf(general)).toMatchObject({ votes: { value: 33850 }, share: { value: 81.5 }, lead: { value: 33850 - 7595 }, won: { value: true, sourceIds: ["va-2025-general-ballot-items-json"] } });

    const primary = valueOf(va1.lastPrimary);
    expect(primary).toMatchObject({ kind: "party_primary", party: "Democratic", electionDate: "2025-06-17" });
    expect(lineOf(primary)).toMatchObject({ share: { value: 72.3 }, lead: { value: 9316 - 2445 }, won: { value: true } });
  });

  it("gives an uncontested holder a share but no lead, and never a zero for votes nobody counted", () => {
    const seat = record("seat_state_nc_lower_101_1"), general = valueOf(seat.lastGeneral), primary = valueOf(seat.lastPrimary);
    expect(general.contested).toBe(false);
    expect(lineOf(general)).toMatchObject({ votes: { value: 27115 }, share: { value: 100 }, won: { value: true } });
    expect(reasonOf(lineOf(general).lead)).toContain("Nobody lost");
    // North Carolina names an unopposed nominee and prints no count.
    expect(lineOf(primary).won.value).toBe(true);
    for (const fact of [primary.totalVotes, primary.candidates[0]!.votes, lineOf(primary).votes, lineOf(primary).share]) expect(reasonOf(fact)).toContain("without printing a count");
    expect(seat.missing).toContainEqual({ field: "lastPrimary.totalVotes", reason: reasonOf(primary.totalVotes) });
  });

  it("measures both holders of a two-member district against the first candidate who won no seat", () => {
    const [first, second] = ["seat_state_az_lower_1_1", "seat_state_az_lower_1_2"].map(record) as [StateLegislativeSeatRecord, StateLegislativeSeatRecord];
    const general = valueOf(first.lastGeneral);
    expect(general.places).toBe(2);
    expect(valueOf(second.lastGeneral).candidates).toEqual(general.candidates);
    // Each voter could mark two names, so neither share is a two-way one, and the holders do not run against each other.
    expect(lineOf(general)).toMatchObject({ votes: { value: 69444 }, share: { value: 38.9 }, lead: { value: 69444 - 42795 }, won: { value: true } });
    expect(lineOf(valueOf(second.lastGeneral))).toMatchObject({ votes: { value: 66134 }, share: { value: 37.1 }, lead: { value: 66134 - 42795 }, won: { value: true } });
    expect(lineOf(valueOf(second.lastPrimary)).lead.value).toBe(33231 - 12074);
  });

  it("shows a tied primary as a lead of 0 and says what settled it", () => {
    const rerun = valueOf(record("seat_state_hi_lower_43_1").lastPrimary);
    expect(lineOf(rerun)).toMatchObject({ votes: { value: 842 }, lead: { value: 0 }, won: { value: true, sourceIds: ["hi-2026-primary-certified-summary-txt", "hi-2026-general-summary-txt"] } });
    expect(lineOf(rerun.runoff!)).toMatchObject({ votes: { value: 2591 }, lead: { value: 103 } });

    // Bob McDermott won the drawing and Kurt Fevella lost it, so the answer turns over with the seat.
    const drawnSeat = record("seat_state_hi_upper_20_1"), drawn = valueOf(drawnSeat.lastPrimary);
    expect(lineOf(drawn)).toMatchObject({ votes: { value: 1212, sourceIds: ["hi-2026-primary-certified-summary-txt"] }, lead: { value: 0 }, won: { value: valueOf(drawnSeat.holder).name !== "Kurt Fevella" } });
    expect(drawn.settledBy).toMatchObject({ sourceIds: ["hi-2026-primary-senate-20-drawing-pdf"] });
    expect(drawn.runoff).toBeUndefined();
  });

  it("says when the holder was not in the last election instead of showing someone else's result", () => {
    // Elected since, on a date whose returns are not retained.
    const since = record("seat_state_ms_lower_22_1"), general = valueOf(since.lastGeneral);
    expect(general.electionDate).toBe("2023-11-07");
    expect(general.candidates[0]!.party.value).toBe("Republican");
    expect(reasonOf(general.holder)).toContain("won a special election since");
    expect(reasonOf(since.score)).toContain("The other major party won");
    expect(since.missing).toContainEqual({ field: "lastGeneral.holder", reason: reasonOf(general.holder) });
    // Still on the roster after an election they were not in. No seat is, once every winner has been seated.
    const outgoing = readStateLegislativeScoreV01Projection().rows.find((row) => row.status === "roster_predates_contest" && row.baselineContestId !== null && row.baselineSeats === 1);
    if (outgoing) expect(reasonOf(valueOf(record(outgoing.seatId).lastGeneral).holder)).toContain("roster was taken before");
    // Printed under an earlier surname, which a retained source ties to the holder.
    expect(lineOf(valueOf(record("seat_state_tx_lower_87_1").lastGeneral)).ballotName).toBe("CAROLINE FAIRLY");
  });

  it("reads a special election held on a November ballot as the last general", () => {
    const general = valueOf(record("seat_state_co_upper_17_1").lastGeneral);
    expect(general).toMatchObject({ special: true, electionDate: "2026-11-03" });
    expect(lineOf(general)).toMatchObject({ ballotName: "Katie Wallace", won: { value: true } });
  });

  it("keeps the first count's votes apart from the later count that chose the winner", () => {
    const general = valueOf(record("seat_state_ak_lower_30_1").lastGeneral);
    expect(general.settledBy).toMatchObject({ value: expect.stringContaining("ranked-choice") });
    // Kevin McCabe led the first count and lost the ranked-choice one.
    const mccabe = general.candidates[0]!;
    expect(mccabe).toMatchObject({ name: "McCabe, Kevin J.", votes: { value: 3012 } });
    expect(lineOf(general).won.value).toBe(lineOf(general).ballotName !== mccabe.name);
  });

  it("says why a seat has no last primary", () => {
    expect(reasonOf(record("seat_state_ut_upper_10_1").lastPrimary)).toMatch(/^The Democratic Party nominated .+ for this seat in 2024 without a state-run primary\.$/);
    expect(reasonOf(record("seat_state_fl_upper_21_1").lastPrimary)).toContain("The latest one it has is from 2024");
    expect(reasonOf(record("seat_state_nh_upper_5_1").lastPrimary)).toBe("Left Field has no primary for this seat.");
  });

  it("has a primary nobody ran in for a sole candidate, in the states that then hold none", () => {
    const primary = valueOf(record("seat_state_va_lower_10_1").lastPrimary);
    expect(primary).toMatchObject({ electionDate: "2025-06-17", party: "Democratic", contested: false, totalVotes: { value: null } });
    expect(lineOf(primary)).toMatchObject({ votes: { value: null } });
    expect(valueOf(record("seat_state_de_upper_6_1").lastPrimary)).toMatchObject({ electionDate: "2024-09-10", contested: false });
    // Virginia's Republicans chose many of their 2023 nominees at conventions.
    expect(reasonOf(record("seat_state_va_upper_4_1").lastPrimary)).toContain("without a state-run primary");
  });

  it("takes a primary the state's files are out of reach for from a fixed Wikipedia page, and says so", () => {
    const primary = valueOf(record("seat_state_nh_lower_hillsborough-26_2").lastPrimary);
    expect(primary).toMatchObject({ electionDate: "2026-09-08", party: "Democratic", places: 2, contested: true, certified: false, page: expect.stringMatching(/^https:\/\/en\.wikipedia\.org\/.*oldid=\d+$/) });
    expect(primary.totalVotes).toMatchObject({ sourceIds: [expect.stringMatching(/^wikipedia-revision-\d+$/)] });
    // The score reads the state's own counts only.
    expect(record("seat_state_nh_lower_hillsborough-26_2").score.value?.components.find(({ key }) => key === "primary_feasibility")?.value).toMatchObject({ value: null, reason: expect.stringContaining("reads only a state’s own count") });
  });

  it("has the election that filled a seat left off the November ballot, with no votes in it", () => {
    const seat = record("seat_state_ok_lower_92_1"), general = valueOf(seat.lastGeneral);
    expect(general).toMatchObject({ electionDate: "2026-11-03", contested: false, places: 1 });
    expect(general.candidates.map((line) => [line.name, line.party.value, line.votes.value])).toEqual([["SAM WARGIN GRIMALDO", "Democratic", null]]);
    for (const fact of [general.totalVotes, lineOf(general).votes, lineOf(general).share]) expect(reasonOf(fact)).toBe("Only one candidate was left for this seat, so the race was not on the ballot and there is no count.");
    expect(lineOf(general).won.value).toBe(true);
    expect(valueOf(seat.nextElection).year).toBe(2028);
    // The regular primary, not the special one held the same day.
    expect(valueOf(seat.lastPrimary)).toMatchObject({ special: false, contested: true, totalVotes: { value: 1118 } });
  });

  it("does not call an all-party primary with two names unopposed", () => {
    const primary = valueOf(record("seat_state_wa_lower_10_2").lastPrimary);
    expect(primary).toMatchObject({ kind: "all_party_primary", places: 2, contested: true });
    expect(primary.candidates.filter((line) => !line.writeIn).map((line) => line.party.value).sort()).toEqual(["Democratic", "Republican"]);
    expect(reasonOf(lineOf(primary).lead)).toContain("Nobody lost");
  });

  it("has a record with its reason for an unscored seat, and none for an unknown id", () => {
    const seat = record("seat_state_tn_lower_93_1");
    expect(seat.holder.value?.name).toBe("T.J. Hardaway");
    expect(reasonOf(seat.score)).toContain("no contest for this seat");
    expect(reasonOf(seat.lastGeneral)).toBe(reasonOf(seat.generalMargin));
    expect(seat.missing.map((gap) => gap.field)).toEqual(expect.arrayContaining(["nextElection", "generalMargin", "score", "lastGeneral"]));
    expect(stateLegislativeSeatRecord("seat_state_zz_lower_1_1")).toBeNull();
  });

  it("holds for every seat: sources are in the lock or a fixed Wikipedia page, gaps have reasons, and the record agrees with the score rows", () => {
    const lockIds = new Set([...readSourceLock().entries.map((entry) => entry.id), ...listed.pages.map(({ revision }) => `wikipedia-revision-${revision}`)]), rows = readStateLegislativeScoreV01Projection().rows;
    const faults: string[] = [];
    const walk = (value: unknown, path: string, inFact = false): void => {
      if (value === null || value === undefined || value === "") { faults.push(`${path}: silent gap`); return; }
      if (Array.isArray(value)) { value.forEach((item, index) => walk(item, `${path}.${index}`)); return; }
      if (typeof value !== "object") return;
      if (!inFact && "reason" in value && "value" in value) { if (value.value !== null || typeof value.reason !== "string" || value.reason.length < 20) faults.push(`${path}: bad reason`); return; }
      if (!inFact && "sourceIds" in value) {
        const ids = value.sourceIds as string[];
        if (ids.length === 0 || ids.some((id) => !lockIds.has(id))) faults.push(`${path}: source not in the lock`);
        walk((value as unknown as { value: unknown }).value, path, true);
        return;
      }
      for (const [key, item] of Object.entries(value)) walk(item, `${path}.${key}`);
    };
    expect(stateLegislativeSeatSummaries().map((seat) => seat.seatId)).toEqual(rows.map((row) => row.seatId));
    for (const row of rows) {
      const { missing, ...seat } = record(row.seatId);
      walk(seat, row.seatId);
      if (missing.some((gap) => gap.reason === "")) faults.push(`${row.seatId}: empty reason`);
      if (seat.score.value?.score !== (row.score ?? undefined)) faults.push(`${row.seatId}: score`);
      const general = seat.lastGeneral.value;
      if ((general?.electionDate ?? null) !== row.baselineElectionDate || (general?.places ?? null) !== row.baselineSeats || (general?.contested ?? null) !== row.baselineContested) faults.push(`${row.seatId}: general`);
      // The score's primary share is this record's.
      if (row.primaryFeasibility === null) continue;
      const line = seat.lastPrimary.value?.holder.value;
      if (!line) faults.push(`${row.seatId}: the score reads a primary the record does not have`);
      else if (line.share.value === null ? row.primaryFeasibility !== 0 : Math.abs(100 - line.share.value - row.primaryFeasibility) > 0.051) faults.push(`${row.seatId}: primary share ${line.share.value}`);
    }
    expect(faults).toEqual([]);
  });
});
