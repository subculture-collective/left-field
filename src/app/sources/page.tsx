import { closePrimaries } from "@/lib/close-primaries";
import { ENDORSED_RACES } from "@/lib/endorsements";
import { departed, DEPARTURE_YEARS } from "@/lib/house-departures";
import { fmtDay } from "@/lib/dates";
import { NEWS_FROM, newsTotals } from "@/lib/member-news";
import { openPrimaries } from "@/lib/open-primaries";
import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { KEY_VOTES } from "@/lib/key-votes";
import { MASSACHUSETTS_READ_ON } from "@/lib/massachusetts-questions";
import { membersMoney } from "@/lib/member-money";
import { dsaSeats } from "@/lib/dsa-officeholders";
import { MID_TERM_ENTRIES } from "@/lib/mid-term-entries";
import { openSeats } from "@/lib/open-seats";
import { ledgerSources, loadOutcomeLedger } from "@/lib/outcome-ledger-view";
import { loadSourceFiles } from "@/lib/source-files";
import {
  Shell,
  Status,
  fmtCount,
  words,
  fmtDate,
} from "@/components/presentational";
import { housePriorityBriefsV11 } from "@/lib/house-priority-index";
import { getDefaultPriorityRepository } from "@/lib/priority-index-store";
import listedPrimaries from "@/rapid-acquisition/listed-primaries.json";
import { loadRapidHousePrimaryCoverage } from "@/ui/rapid-house-primary-coverage";
import { loadRapidLocalContextCoverage } from "@/ui/rapid-local-context-coverage";
import { loadRapidExpansionStatus } from "@/ui/rapid-expansion-status";
import { MASSACHUSETTS_QUESTIONS, PRECINCT_FILE_QUESTIONS } from "@/rapid-acquisition/ballot-questions";
import { GENERAL_RESULTS } from "@/rapid-acquisition/general-results";
import { MEMBER_RECORD_ISSUES } from "@/rapid-acquisition/member-records";
import { readStateDistrictPresidential2024 } from "@/rapid-acquisition/state-district-presidential-2024";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/sources", "Source ledger", "Which inputs feed the Priority Index, how many seats each one covers, and the retained snapshots behind them.");

let districtSummary: ReturnType<typeof readStateDistrictPresidential2024>["summary"] | undefined;

export default async function Sources() {
  const [rapidCoverage, localContextCoverage, expansionStatus] =
    await Promise.all([
      loadRapidHousePrimaryCoverage(),
      loadRapidLocalContextCoverage(),
      loadRapidExpansionStatus(),
    ]);
  const sourceFiles = loadSourceFiles();
  const indexRows = housePriorityBriefsV11();
  const outcomeLedger = loadOutcomeLedger();
  const districtVotes = (districtSummary ??= readStateDistrictPresidential2024().summary);
  const priorityRepository = getDefaultPriorityRepository();
  const rankedRows = priorityRepository.getBriefs();
  const model = priorityRepository.getModelRelease();
  const rankedIn = (...chambers: string[]) =>
    rankedRows.filter((row) => chambers.includes(row.chamber)).length;
  const driverCoverage = (key: string) =>
    indexRows.filter((row) => {
      const driver = row.scoreDrivers.find(
        (candidate) => candidate.key === key,
      );
      return driver && driver.score !== null;
    }).length;
  const democraticSeats = indexRows.filter(
    (row) => row.incumbentParty === "Democratic",
  ).length;
  const republicanSeats = indexRows.filter(
    (row) => row.incumbentParty === "Republican",
  ).length;
  return (
    <Shell>
      <main id="content" className="page sources-page">
        <p className="eyebrow">SOURCE LEDGER</p>
        <h1>What we have, and what we do not.</h1>
        <p className="lede">
          Start with the seven inputs that affect the public ranking. Below them
          are the facts the seat pages and tools use, and everyone who published a
          file this site is built from.
        </p>
        <section
          className="source-scorecard"
          aria-label="Priority Index source coverage"
        >
          <article>
            <span>Ranked seats · model {model.version}</span>
            <strong>{fmtCount(rankedRows.length)}</strong>
            <p>
              House {fmtCount(rankedIn("house"))} · Senate {fmtCount(rankedIn("senate"))} · governors{" "}
              {fmtCount(rankedIn("governor"))} · state legislative{" "}
              {fmtCount(rankedIn("state_house", "state_senate"))}
            </p>
          </article>
          <article>
            <span>House cash on hand</span>
            <strong>
              {driverCoverage("cash_vulnerability")} / {indexRows.length}
            </strong>
            <p>
              {indexRows.length - driverCoverage("cash_vulnerability")} House
              seats without a reported value
            </p>
          </article>
          <article>
            <span>Files from other publishers</span>
            <strong>{fmtCount(sourceFiles.files)}</strong>
            <p>
              From {fmtCount(sourceFiles.publishers.length)} publishers, each with its
              address, size and hash. <a href="#publishers">See them all</a>
            </p>
          </article>
        </section>
        <section className="record-section">
          <div className="section-heading-pair">
            <div>
              <p className="eyebrow">WHAT FEEDS THE SCORE</p>
              <h2>Seven House inputs, two routes</h2>
            </div>
            <p>
              Coverage means a usable numeric component is present. It does not
              mean every desirable historical or challenger-level field has been
              collected. Counts on these cards are House seats; Senate,
              governor, and state-legislative coverage is described below and on
              the Method page.
            </p>
          </div>
          <div className="source-input-grid">
            <SourceInput
              title="District partisanship"
              coverage={`${indexRows.length} / ${indexRows.length}`}
              source="Retained 2024 presidential district results"
              use="Creates the Democratic blue baseline and Republican general-election competitiveness."
            />
            <SourceInput
              title="Primary feasibility"
              coverage={`${driverCoverage("primary_feasibility")} / ${democraticSeats}`}
              source="Published election facts and retained primary evidence"
              use="V0.9 directly measures 22 linked 2024 incumbent contests, including RI-01 through a reviewed alias; other seats retain the earlier partial estimate."
            />
            <SourceInput
              title="AIPAC support"
              coverage={`${driverCoverage("aipac_support")} / ${democraticSeats}`}
              source="FEC-derived AIPAC-network evidence"
              use="Used only on the Democratic AIPAC-supported route; unavailable values stay missing."
            />
            <SourceInput
              title="Incumbent alignment"
              coverage={`${driverCoverage("incumbent_alignment_gap")} / ${democraticSeats}`}
              source="119th House Left and Palestine trackers"
              use="Used only for Democratic incumbents; 210 are full and two are partial observations."
            />
            <SourceInput
              title="Cash vulnerability"
              coverage={`${driverCoverage("cash_vulnerability")} / ${indexRows.length}`}
              source="FEC candidate summary snapshot of November 3, 2026, the last before the general; the release aggregate is retained where the snapshot has no row"
              use="Affects both routes. Held at the pre-election snapshot until the House model moves to the 120th Congress; rapid:refresh still retains each new snapshot. Seats without a snapshot row keep the release aggregate."
            />
            <SourceInput
              title="Local context"
              coverage={`${driverCoverage("local_context")} / ${indexRows.length}`}
              source="County CVAP, turnout, registration, demographics, 2024 House results, and exact CD119 at-large geography"
              use="Four at-large seats have exact county-universe context. Split-county seats remain unchanged."
            />
            <SourceInput
              title="State primary contestation"
              coverage={`${driverCoverage("state_primary_contestation")} / ${republicanSeats}`}
              source="Retained state-legislative Democratic primary catalogs that record uncontested contests"
              use="Used only on the Republican route as state-level context; six states carry a value and the rest omit the weight."
            />
            <SourceInput
              title="Member and service history"
              coverage="Context, not scored"
              source="House Clerk and Congress Legislators"
              use="Provides identity, biography, and tenure context; it does not independently change rank."
            />
          </div>
          <p className="source-method-link">
            <Link href="/methodology">
              See every weight, formula, and missing-data rule →
            </Link>
          </p>
        </section>
        <section className="record-section">
          <p className="eyebrow">INDEX FINANCE PROJECTION</p>
          <h2>One published finance row per ranked seat</h2>
          <p>
            The v0.3 through v0.9 layers project the incumbent finance aggregate from{" "}
            <code>rel_full_20260804_v2</code> onto the 430 ranked House seats. Since
            v0.10 the active score refreshes cash from the FEC candidate summary
            snapshot; the release aggregate below remains the retained fallback.
            Cash changes the score; receipts and disbursements are displayed as
            context and do not receive separate weights.
          </p>
          <div className="source-projection-facts">
            <span>
              <b>427</b> cash values in the release aggregate
            </span>
            <span>
              <b>3</b> not reported in the release aggregate
            </span>
            <span>
              <b>cf00b2bcfaf0…</b> projection
            </span>
            <span>
              <b>a908273c32fe…</b> retained file
            </span>
          </div>
        </section>
        <section className="record-section">
          <div className="section-heading-pair">
            <div>
              <p className="eyebrow">RAPID ACQUISITION</p>
              <h2>Rapid House-primary acquisition</h2>
            </div>
            <p>
              This file-backed workstream remains separate from the
              factual-release ledger. V0.9 uses only the 22 official 2024
              contests that pass incumbent identity (exact, documented, or
              reviewed alias) and CD119 district-key joins.
            </p>
          </div>
          {!rapidCoverage ? (
            <p className="muted">
              No generated rapid House-primary coverage ledger is available yet.
            </p>
          ) : (
            <details className="coverage-group">
              <summary>
                <span>
                  <strong>
                    {rapidCoverage.rows.length} state-cycle scopes
                  </strong>
                  <small>Retained source files and parsing progress</small>
                </span>
                <span>
                  <b>
                    {rapidCoverage.rows.reduce(
                      (count, row) => count + row.parsedDistrictCount,
                      0,
                    )}{" "}
                    parsed contests ·{" "}
                    {rapidCoverage.rows.reduce(
                      (count, row) => count + row.sourceAbsentDistrictCount,
                      0,
                    )}{" "}
                    source absent
                  </b>
                  <small>
                    Only the separately gated 2024 subset enters v0.9
                  </small>
                </span>
              </summary>
              <div className="ledger-body">
                <div
                  className="table-wrap"
                  role="region"
                  tabIndex={0}
                  aria-label="Rapid House-primary acquisition coverage"
                >
                  <table>
                    <thead>
                      <tr>
                        <th>Scope</th>
                        <th>Status</th>
                        <th>Parsed / target districts</th>
                        <th>Retained artifacts</th>
                        <th>Missing or blocked</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rapidCoverage.rows.map((row) => (
                        <tr key={`${row.stateCode}-${row.cycleYear}`}>
                          <td>
                            <strong>
                              {row.stateCode} · {row.cycleYear}
                            </strong>
                          </td>
                          <td>
                            <Status>{words(row.status)}</Status>
                          </td>
                          <td>
                            Parsed {row.parsedDistrictCount} /{" "}
                            {row.expectedTargetDistricts.length}
                            {row.sourceAbsentDistrictCount
                              ? `; source absent ${row.sourceAbsentDistrictCount}`
                              : ""}
                          </td>
                          <td>{row.retainedArtifactCount}</td>
                          <td>
                            {row.missingByReason?.length
                              ? row.missingByReason
                                  .map(
                                    (item) =>
                                      `${words(item.reason)}: ${item.count}`,
                                  )
                                  .join("; ")
                              : "Not recorded"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          )}
        </section>
        <section className="record-section">
          <div className="section-heading-pair">
            <div>
              <p className="eyebrow">LOCAL CONTEXT INTAKE</p>
              <h2>Retained widely, scored in two places</h2>
            </div>
            <p>
              These retained county and state-legislative inputs are
              independently hash-verified. Two subsets affect the Priority
              Index: the exact at-large county rows, and a state-level
              Democratic contestation share from the state-legislative catalogs
              that record uncontested contests. Office catalogs remain separate.
            </p>
          </div>
          {!localContextCoverage ? (
            <p className="muted">
              No generated rapid local-context coverage receipt is available
              yet.
            </p>
          ) : (
            <details className="coverage-group">
              <summary>
                <span>
                  <strong>
                    {localContextCoverage.artifacts.length} retained context
                    sets
                  </strong>
                  <small>
                    County demographics and elections, state-legislative
                    primaries, and Indiana, New Mexico, and North Carolina
                    local-office catalogs
                  </small>
                </span>
                <span>
                  <b>
                    {expansionStatus
                      ? `${expansionStatus.stateContestation.statesWithContext} states feed contestation`
                      : "0 score-eligible rows"}
                  </b>
                  <small>Separate from released coverage</small>
                </span>
              </summary>
              <div className="ledger-body">
                <div
                  className="table-wrap"
                  role="region"
                  tabIndex={0}
                  aria-label="Rapid local context acquisition coverage"
                >
                  <table>
                    <thead>
                      <tr>
                        <th>Context set</th>
                        <th>Scope</th>
                        <th>Coverage</th>
                        <th>Score use</th>
                      </tr>
                    </thead>
                    <tbody>
                      {localContextCoverage.artifacts.map((artifact) => (
                        <tr key={artifact.id}>
                          <td>
                            <strong>{artifact.label}</strong>
                            <small>
                              <code>{artifact.id}</code>
                            </small>
                          </td>
                          <td>{artifact.scope}</td>
                          <td>
                            {Object.entries(artifact.summary)
                              .map(([key, value]) => `${words(key)}: ${value}`)
                              .join(" · ")}
                            {artifact.cyclesThrough !== undefined ? (
                              <>
                                <br />
                                <small>Cycles through {artifact.cyclesThrough}</small>
                              </>
                            ) : null}
                          </td>
                          <td>
                            {(() => {
                              const used = expansionStatus?.stateContestation.states.find(
                                (row) => row.sourceArtifactId === artifact.id,
                              );
                              return used
                                ? `State contestation for ${used.state} (${used.cycleYear}): ${used.contestationScore}`
                                : `Excluded — ${artifact.formulaEligibleCount} eligible rows`;
                            })()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          )}
        </section>
        <section className="record-section">
          <div className="section-heading-pair">
            <div>
              <p className="eyebrow">HOUSE LAYER V0.9</p>
              <h2>Coverage-scaled Republican route, direct primary evidence, and exact county context</h2>
            </div>
            <p>
              V0.9 removes the flat Republican-route cap, adds a state-level
              Democratic primary contestation component, and resolves RI-01
              through a reviewed alias. The four exact at-large local-context
              rows remain active.
            </p>
          </div>
          {!expansionStatus ? (
            <p className="muted">
              The retained v0.9 projection is unavailable.
            </p>
          ) : (
            <div className="source-input-grid">
              <article>
                <div>
                  <h3>House {expansionStatus.score.version}</h3>
                  <strong>
                    {expansionStatus.score.directPrimaryActiveSeats} direct
                    primary / {expansionStatus.score.democraticSeats} Democratic
                  </strong>
                </div>
                <p>
                  {expansionStatus.score.republicanSeatsWithStateContestation} of{" "}
                  {expansionStatus.score.republicanSeats} Republican seats carry
                  state contestation ·{" "}
                  {expansionStatus.score.republicanSeatsWithLocalContext} carry
                  exact local context · Republican maximum{" "}
                  {expansionStatus.score.republicanMaxScore}
                </p>
                <small>
                  {expansionStatus.score.newlyResolvedDistricts
                    .map(
                      (row) =>
                        `${row.districtLabel} activates through a reviewed alias (${row.previousScore} → ${row.activeScore})`,
                    )
                    .join("; ")}
                  . {expansionStatus.score.unresolvedPrimaryRows} identity rows
                  remain unresolved. {expansionStatus.score.unchangedSeats}{" "}
                  seats reproduce {expansionStatus.score.previousVersion}{" "}
                  exactly; the largest movement is{" "}
                  {expansionStatus.score.maxAbsoluteMovement} points. No
                  split-county allocation or winner inference is used.
                </small>
              </article>
              <article>
                <div>
                  <h3>State Democratic primary contestation</h3>
                  <strong>
                    {expansionStatus.stateContestation.statesWithContext} states
                  </strong>
                </div>
                <p>
                  {expansionStatus.stateContestation.states
                    .map(
                      (row) =>
                        `${row.state} ${row.cycleYear}: ${row.contestationScore}`,
                    )
                    .join(" · ")}
                </p>
                <small>
                  {expansionStatus.stateContestation.contestedDemocraticContests}{" "}
                  of {expansionStatus.stateContestation.democraticContests}{" "}
                  retained Democratic state-legislative contests drew more than
                  one named candidate across{" "}
                  {expansionStatus.stateContestation.catalogs} catalogs.{" "}
                  {expansionStatus.stateContestation.formulaEligibleRows} of{" "}
                  {expansionStatus.stateContestation.rows} state-cycle rows are
                  comparable; catalogs that retain contested primaries only are
                  ineligible.
                </small>
              </article>
              <article>
                <div>
                  <h3>Exact at-large local context</h3>
                  <strong>
                    {expansionStatus.score.localContextActiveSeats} seats
                  </strong>
                </div>
                <p>
                  {expansionStatus.score.activeDistricts
                    .map(
                      (row) =>
                        `${row.districtLabel} ${row.localContext} (${Math.round(row.localContextAvailableWeight * 100)}% weight)`,
                    )
                    .join(" · ")}
                </p>
                <small>
                  County turnout, registration, demographics, and the House
                  comparison apply only where every county closes against the
                  current Census universe.
                </small>
              </article>
              {expansionStatus.localOffice.map((catalog) => (
                <article key={catalog.id}>
                  <div>
                    <h3>{catalog.label}</h3>
                    <strong>{catalog.contests} contests</strong>
                  </div>
                  <p>
                    {Object.entries(catalog.summary)
                      .filter(([key]) => key !== "formulaEligibleContests")
                      .map(([key, value]) => `${words(key)}: ${value}`)
                      .join(" · ")}
                  </p>
                  <small>
                    Catalog only: current-holder identity and a local-office
                    scoring method are not collected, and no winner is inferred.
                  </small>
                </article>
              ))}
            </div>
          )}
        </section>
        <section className="record-section">
          <div className="section-heading-pair">
            <div>
              <p className="eyebrow">SENATE V0.1</p>
              <h2>Senate seats scored on the same two routes</h2>
            </div>
            <p>
              The 100 sitting senators are scored from the Congress Legislators
              roster, the statewide 2024 presidential result, the FEC candidate
              summary snapshot, the 119th Senate sheets of the alignment
              trackers, and state Democratic primary contestation. No Senate
              primary evidence is retained, so primary feasibility is omitted
              rather than estimated.
            </p>
          </div>
          {!expansionStatus ? (
            <p className="muted">The retained Senate projection is unavailable.</p>
          ) : (
            <div className="source-input-grid">
              <article>
                <div>
                  <h3>Senate {expansionStatus.senate.version}</h3>
                  <strong>{expansionStatus.senate.seats} seats · {expansionStatus.senate.upIn2026} on the 2026 ballot</strong>
                </div>
                <p>
                  {expansionStatus.senate.cashValues} cash values from{" "}
                  <code>{expansionStatus.senate.financeSnapshotId}</code>
                  {expansionStatus.senate.financeCoverageThrough ? ` (latest filing through ${expansionStatus.senate.financeCoverageThrough})` : ""} ·{" "}
                  {expansionStatus.senate.alignmentValues} alignment values ·{" "}
                  {expansionStatus.senate.stateContestationValues} state contestation values
                </p>
                <small>
                  Democratic-caucus route leaders:{" "}
                  {expansionStatus.senate.topDemocratic.map((row) => `${row.seatLabel} ${row.score} (${row.nextElectionYear})`).join(" · ")}.
                  Republican-held flip leaders:{" "}
                  {expansionStatus.senate.topRepublican.map((row) => `${row.seatLabel} ${row.score} (${row.nextElectionYear})`).join(" · ")}.
                </small>
              </article>
              <article>
                <div>
                  <h3>State legislatures</h3>
                  <strong>{expansionStatus.stateLegislative.legislators.toLocaleString("en-US")} legislators</strong>
                </div>
                <p>
                  {expansionStatus.stateLegislative.jurisdictions} jurisdictions ·{" "}
                  {expansionStatus.stateLegislative.chambers} chambers ·{" "}
                  {expansionStatus.stateLegislative.democraticHolders.toLocaleString("en-US")} Democratic ·{" "}
                  {expansionStatus.stateLegislative.republicanHolders.toLocaleString("en-US")} Republican ·{" "}
                  {expansionStatus.stateLegislative.independentHolders} independent or nonpartisan ·{" "}
                  {expansionStatus.stateLegislative.multiMemberDistricts} multi-member districts
                </p>
                <small>
                  Open States roster snapshot {expansionStatus.stateLegislative.snapshotDate} (CC0).{" "}
                  {expansionStatus.stateLegislative.primaryMatched} Democratic holders in{" "}
                  {expansionStatus.stateLegislative.catalogStates} catalog states match a candidate in their latest retained Democratic primary;{" "}
                  {expansionStatus.stateLegislative.holdersNotInLatestPrimary} do not.{" "}
                  {expansionStatus.stateLegislative.scored
                    ? `${expansionStatus.stateLegislative.scored.seats} seats in ${expansionStatus.stateLegislative.scored.coveredStates.join(", ")} are ranked from ${expansionStatus.stateLegislative.scored.generalContests} official general-election contests retained from each state's election authority; the seat's own most recent margin is the district baseline. ${expansionStatus.stateLegislative.scored.stateNotCovered.toLocaleString("en-US")} seats in other states wait for their returns.${expansionStatus.stateLegislative.scored.unofficialStates.length > 0 ? ` Returns for ${expansionStatus.stateLegislative.scored.unofficialStates.join(", ")} are unofficial and will be replaced by the certified canvass.` : ""}`
                    : "No state-legislative seats are ranked yet: no state returns are retained."}
                </small>
              </article>
              <article>
                <div>
                  <h3>2026 outcomes</h3>
                  <strong>{outcomeLedger.summary.upIn2026.toLocaleString("en-US")} seats on the ballot</strong>
                </div>
                <p>
                  {outcomeLedger.summary.byOutcome.unknown.toLocaleString("en-US")} without retained evidence ·{" "}
                  {outcomeLedger.summary.byOutcome.incumbent_lost_primary} lost a primary ·{" "}
                  {outcomeLedger.summary.byOutcome.incumbent_ran_for_other_office} ran for another office ·{" "}
                  evidence as of {outcomeLedger.observedAt}
                </p>
                <small>
                  {ledgerSources().map((artifact) => (
                    <span key={artifact.id}>
                      <code>{artifact.id}</code> — {artifact.label}; {artifact.byteSize.toLocaleString("en-US")} bytes; SHA-256 <code>{artifact.sha256}</code>.{" "}
                    </span>
                  ))}
                  Outcomes rest on FEC filings, the retained 2026 primary files, and the current rosters; a primary held before 2026 can be on a seat’s page but never settles a 2026 outcome; nothing is inferred from a count that is not certified. <Link href="/outcomes">How the index did</Link>
                </small>
              </article>
            </div>
          )}
        </section>
        <section className="record-section">
          <div className="section-heading-pair">
            <div>
              <p className="eyebrow">SEAT PAGES AND TOOLS</p>
              <h2>Facts beside the score</h2>
            </div>
            <p>
              Seat pages, the finder and the planning tools use these. Only one
              of them can change a score: the vote for president, in a
              legislative seat where one of the two parties had no candidate.{" "}
              <Link prefetch={false} href="/methodology#district-votes">How votes are placed in districts</Link>
            </p>
          </div>
          <div className="source-input-grid">
            <SourceInput
              title="President by legislative district"
              coverage={`${(districtVotes.districts - districtVotes.withheld).toLocaleString("en-US")} / ${districtVotes.districts.toLocaleString("en-US")}`}
              source="Official district counts from ten states and the District of Columbia; elsewhere precinct returns from the MIT Election Data and Science Lab, with gaps filled from OpenElections and the North Carolina State Board of Elections; for Louisiana, votes and voters by precinct from its Secretary of State and Legislature; for Mississippi, the resolutions and maps of the districts drawn in December 2026"
              use="The 2024 vote for president in each state-legislative district. A district without a figure shows the reason."
            />
            <SourceInput
              title="Votes by precinct"
              coverage="2024"
              source="Precinct returns from the MIT Election Data and Science Lab, with gaps filled from OpenElections and the North Carolina State Board of Elections; precinct names from the Minnesota Secretary of State and, for Pennsylvania, OpenElections"
              use="Which precincts each district’s votes came from, and how its own candidates did there. A district without a list shows the reason."
            />
            <SourceInput
              title="Democratic primaries by precinct"
              coverage="6 states, 2 cities"
              source="The precinct files of the election offices of Massachusetts, Minnesota, North Carolina, Maryland, Rhode Island and Philadelphia, New York City’s cast vote records, and Maine’s counts by town"
              use="How each district’s Democrats voted in a primary the whole state or city took part in, and precinct by precinct in the seat’s own contested primaries. Each contest was added up and compared with the total the state publishes."
            />
            <SourceInput
              title="Ballot questions"
              coverage={`${PRECINCT_FILE_QUESTIONS.length} questions`}
              source="Precinct returns for 2022 and 2024, MIT Election Data and Science Lab, checked against each state's published result"
              use="How each district voted on wages, housing, health care, abortion and other statewide questions."
            />
            <SourceInput
              title="Ballot questions in Massachusetts"
              coverage={`${MASSACHUSETTS_QUESTIONS.length} questions, 2022–2026`}
              source={`Election statistics by precinct, Secretary of the Commonwealth, read ${fmtDate(MASSACHUSETTS_READ_ON)}`}
              use="How each district voted on statewide questions, and what single house districts told their representative to back. Two of the advisory questions, on abolishing Norfolk County, are left out."
            />
            <SourceInput
              title="Congressional generals"
              coverage="House and Senate"
              source="Statistics of the election of November 5, 2024, Clerk of the U.S. House"
              use="Votes, shares and leads for each member's last general election."
            />
            <SourceInput
              title="People"
              coverage="2020–2024"
              source="American Community Survey five-year estimates, U.S. Census Bureau"
              use="Who lives in each district, and the targets a poll is weighted to. Estimates of residents, not a list of voters."
            />
            <SourceInput
              title="Counties, cities and shared voters"
              coverage="50 states and DC"
              source="2020 census blocks and the block lists for the 2026 district lines, U.S. Census Bureau"
              use="Which places each district covers, which seats a county or city votes for, and how far two districts overlap. Counts of residents in 2020."
            />
            <SourceInput
              title="People registered to run"
              coverage="Congress"
              source="Candidate master files, Federal Election Commission"
              use="Who has told the Commission they are running in 2028 or 2030, and whether they have passed $5,000. Registering is not filing for the ballot."
            />
            <SourceInput
              title="Outside money"
              coverage="2018–2026"
              source="Independent expenditure, committee and receipt files, Federal Election Commission"
              use="What groups outside the campaigns spent for and against each candidate in House Democratic primaries, and who gave to the largest of them. People who gave are a sum and are never listed."
            />
            <SourceInput
              title="Primary challengers"
              coverage="2018–2026"
              source="Campaign finance reports, payments by campaigns and election results, Federal Election Commission; Wikipedia’s state pages for 2024, CC BY-SA 4.0; state counts for 2026"
              use="Who ran against each sitting House Democrat, what they had raised before the vote, what kinds of things they paid for and what share they got. Nobody a campaign paid is named."
            />
            <SourceInput
              title="House Democrats who left"
              coverage={`${fmtCount(departed.length)} members since ${DEPARTURE_YEARS[0]}`}
              source="Terms and birthdays, congress-legislators, public domain; Wikipedia’s page on each House election, CC BY-SA 4.0"
              use="How often members of each age and length of service did not run again, and when they said so. It does not feed the score."
            />
            <SourceInput
              title="Open House primaries"
              coverage={`${fmtCount(openPrimaries().length)} primaries`}
              source="Payments by campaigns and election results, Federal Election Commission; Wikipedia’s state pages for 2024, CC BY-SA 4.0; state counts for 2026"
              use="What each campaign had paid out by primary day where no sitting member was running and the winner went to Congress. Only totals are kept, and nobody a campaign paid is named."
            />
            <SourceInput
              title="Democrats in the news"
              coverage={`${fmtCount(newsTotals().people)} people since ${fmtDay(NEWS_FROM)}`}
              source="Global Article List, the GDELT Project, free for any use with this citation and a link to gdeltproject.org"
              use="Which news stories name a Democrat who holds a seat here or won one, read from headlines and one line of summary. We keep the headline, date, paper and link. A program matches the names and sorts the subjects. It does not feed the score."
            />
            <SourceInput
              title="Close primaries in safe seats"
              coverage={`${fmtCount(closePrimaries().length)} seats`}
              source="Official 2026 primary counts; news reports, legislatures’ pages and endorsing groups’ own sites, read by hand"
              use="How each holder came to the seat, what the primary was about and who backed the runner-up. Each statement links the page it rests on."
            />
            <SourceInput
              title="Legislative campaign totals"
              coverage="Massachusetts"
              source="Office of Campaign and Political Finance; Secretary of the Commonwealth’s election statistics"
              use="What each candidate for a state legislature raised and spent, and what contested primaries cost. Only names, districts and totals are read."
            />
            <SourceInput
              title="Endorsements"
              coverage={`${fmtCount(ENDORSED_RACES.length)} primaries`}
              source="Wikipedia’s state and district election pages, CC BY-SA 4.0"
              use="Who endorsed whom in Democratic primaries for the US House since 2018. We keep only the endorsers we follow and link the report each entry rests on. Results are the same as for outside money."
            />
            <SourceInput
              title="DSA members and endorsees in office"
              coverage={`${fmtCount(dsaSeats().length)} seats`}
              source="Wikipedia’s list of DSA public officeholders, CC BY-SA 4.0"
              use="Who in Congress, legislatures, city councils and mayors’ offices is a member of the Democratic Socialists of America or was endorsed by it. We match each legislator to a seat by district and name, and leave out anyone the match does not settle."
            />
            <SourceInput
              title="Who pays for Congress"
              coverage={`${fmtCount(membersMoney().length)} members`}
              source="Campaign, committee and PAC reports, Federal Election Commission; member and committee lists from congress-legislators"
              use="How much each member of Congress raised, from small donors, larger ones and PACs by industry, and what AIPAC’s PAC passed on. People who gave are a sum and are never listed."
            />
            <SourceInput
              title="November 2026 general elections"
              coverage={`${fmtCount(GENERAL_RESULTS.length)} contests`}
              source="Wikipedia’s election pages, CC BY-SA 4.0; official canvasses from 16 states"
              use="Who won each seat in Congress and each governorship, with every candidate’s votes. The counts were checked against the official files of the 16 states Left Field has them for, and five typing errors were corrected. The House Clerk’s volume will replace them when it is published."
            />
            <SourceInput
              title="New Hampshire’s 2026 legislative primaries"
              coverage={`${fmtCount(listedPrimaries.primaries.length)} primaries`}
              source="Wikipedia’s pages on the 2026 elections, CC BY-SA 4.0; New Hampshire Secretary of State, lists of primary winners"
              use="How each party’s primary went in six of the ten counties and in four state Senate districts, because the state’s site refuses our requests. We kept a primary only where its votes add up and its winners are the ones on the state’s list. The score does not use them."
            />
            <SourceInput
              title="Open seats"
              coverage={`${fmtCount(openSeats().length)} seats`}
              source="State term-limit lists and laws, news reports, and Wikipedia’s member tables, CC BY-SA 4.0"
              use="Whose term limit runs out before the seat’s next election, and who has said they are leaving. Each row links what it rests on."
            />
            <SourceInput
              title="Members who won a seat mid-term"
              coverage={`${fmtCount(MID_TERM_ENTRIES.length)} seats`}
              source="Virginia, Louisiana and Mississippi election offices; Ballotpedia; local newspapers for the parties’ own firehouse primaries"
              use="How somebody who was not on the last regular ballot got the seat, and how close it was. Each count links its source."
            />
            <SourceInput
              title="Who is running in 2027"
              coverage="5 states"
              source="Wikipedia’s pages on the 2027 state elections, CC BY-SA 4.0; news reports; New Jersey Election Law Enforcement Commission, committee filings"
              use="People who have said they are running, registered a committee, or said they are thinking about it, before the state prints its list: Kentucky, Louisiana, Mississippi, New Jersey and Virginia. Each name links the report."
            />
            <SourceInput
              title="Special elections"
              coverage="2027"
              source="Wikipedia’s lists of special elections, CC BY-SA 4.0; state and county election offices for the dates"
              use="Seats that voters fill early, the day to file and who is running. The list is reread each week and the dates were checked by hand."
            />
            <SourceInput
              title="Member records"
              coverage={`${MEMBER_RECORD_ISSUES.length} issues`}
              source="Bill status files from GovInfo and member lists from congress-legislators"
              use="Which bills each member of Congress sponsored, cosponsored or did not sign."
            />
            <SourceInput
              title="Votes in Congress"
              coverage={`${KEY_VOTES.length} votes`}
              source="Roll calls of the House Clerk and the Senate, collected by Voteview at UCLA"
              use="How each member of Congress voted where Democrats split, and how often they side with the other party. Left Field chose the votes."
            />
            <SourceInput
              title="Union elections"
              coverage="Since 2020"
              source="Election reports, National Labor Relations Board"
              use="Where workers at private employers voted on a union since October 2020, the count at each workplace and which districts its city is in."
            />
            <SourceInput
              title="Ballot access"
              coverage="50 states and DC"
              source="State election laws, candidate guides, fee lists and party rules, read by hand"
              use="The fee, the signatures and who can run, for each office. Each rule links the pages it was read from."
            />
            <SourceInput
              title="City elections"
              coverage="2027"
              source="City clerks, county and state election offices, city charters and state laws"
              use="Which cities vote, for what offices and by what day candidates file. Each row links its own pages and says how sure the date is."
            />
            <SourceInput
              title="Filing days and primaries"
              coverage="50 states"
              source="State election offices and state election laws"
              use="The filing deadline and primary for 2027 and 2028, each with the law or page it comes from."
            />
          </div>
        </section>
        <section className="record-section" id="publishers">
          <p className="eyebrow">EVERY FILE</p>
          <h2>Who published what this site is built from</h2>
          <p>
            {fmtCount(sourceFiles.files)} files, {fmtSize(sourceFiles.bytes)} in all. The site keeps a copy of
            {" "}{fmtCount(sourceFiles.files - sourceFiles.notKept)}. For the other {fmtCount(sourceFiles.notKept)} it keeps
            the address, size and hash, because some hold candidates’ home addresses and others can only be read at their
            source. Another {fmtCount(sourceFiles.derived)} files were made here from these.
          </p>
          <p>
            <a href="https://github.com/subculture-collective/left-field/blob/main/data/source-lock.json">
              The full list, with every address and hash
            </a>
          </p>
          <details className="ledger-disclosure">
            <summary>
              <span><strong>{fmtCount(sourceFiles.publishers.length)} publishers</strong></span>
              <span><b>Most files first</b></span>
            </summary>
            <div className="ledger-body">
              <div className="table-wrap" role="region" tabIndex={0} aria-label="Publishers and how many of their files are used">
                <table className="publisher-table">
                  <thead><tr><th>Publisher</th><th>Files</th><th>Size</th></tr></thead>
                  <tbody>
                    {sourceFiles.publishers.map((publisher) => (
                      <tr key={publisher.name}>
                        <td><a href={publisher.url}>{publisher.name}</a></td>
                        <td>{fmtCount(publisher.files)}</td>
                        <td>{fmtSize(publisher.bytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </section>
      </main>
    </Shell>
  );
}

function SourceInput({
  title,
  coverage,
  source,
  use,
}: {
  title: string;
  coverage: string;
  source: string;
  use: string;
}) {
  return (
    <article>
      <div>
        <h3>{title}</h3>
        <strong>{coverage}</strong>
      </div>
      <p>{source}</p>
      <small>{use}</small>
    </article>
  );
}

/** 238 MB, 2.9 MB, 12 KB. */
function fmtSize(bytes: number) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(bytes >= 1e7 ? 0 : 1)} MB`;
  return `${fmtCount(Math.max(1, Math.round(bytes / 1e3)))} KB`;
}
