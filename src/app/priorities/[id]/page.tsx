import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { KeepSeat } from "@/components/keep-seat";
import { PrivateLink } from "@/components/private-page";
import { ReportByEmail } from "@/components/report-error";
import { SeatVerdict } from "@/components/seat-case";
import { SeatIntelligence } from "@/components/seat-intelligence";
import { SeatSummary } from "@/components/seat-summary";
import { Shell, fmtCount, fmtDate, fmtMoney } from "@/components/presentational";
import { electionHeld } from "@/lib/election-years";
import { formatPartisanMargin } from "@/lib/house-priority-index";
import { getDefaultPriorityRepository } from "@/lib/priority-index-store";
import { lacksPrimaryEvidence, measuredInputs, priorityStandings, serviceSentence } from "@/lib/priority-index-view";
import { briefFindings } from "@/lib/seat-brief";
import { CHAMBER_NAMES, seatFactsFor, type SeatFacts } from "@/lib/seat-facts";
import { partyNoun } from "@/lib/seat-words";
import { electionWords } from "@/lib/special-elections";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const seat = seatFactsFor((await params).id);
  if (!seat) return { title: "Seat not found", robots: { index: false, follow: false } };
  return pageMetadata(`/priorities/${encodeURIComponent(seat.id)}`, `${seat.label} · ${seat.holder}`, [`${seat.label}, held by ${seat.holder}${seat.party === "Other" ? "" : `, a ${partyNoun(seat.party)}`}.`, ...briefFindings(seat).slice(0, 2)].join(" "));
}

const SeatStart = ({ seat }: { seat: SeatFacts }) => (
  <p className="seat-start"><KeepSeat id={seat.id} label={seat.label} link /><PrivateLink href={`/priorities/${encodeURIComponent(seat.id)}/brief`}>Make a brief</PrivateLink></p>
);

const ROUTE_NAMES = { deep_blue: "Deep blue", aipac_supported_blue: "AIPAC-supported blue", democratic_incumbent_primary: "Democratic incumbent route", republican_fringe_general: "Republican-held flip screen" } as const;
const SeatLede = ({ seat }: { seat: SeatFacts }) => <p className="lede">{seat.party === "Other" ? "Belongs to neither major party" : partyNoun(seat.party)}. {electionWords(seat)}</p>;

/** A seat the score cannot rank still has votes, issues and people worth reading. */
function UnscoredSeat({ seat }: { seat: SeatFacts }) {
  return (
    <Shell>
      <main id="content" className="page priority-detail">
        <Link className="back-link" href="/find">← Find a seat</Link>
        <header className="brief-hero unscored">
          <div>
            <p className="eyebrow">{seat.label} · {CHAMBER_NAMES[seat.chamber]} · NOT SCORED</p>
            <h1>{seat.holder}</h1>
            <SeatLede seat={seat} />
          </div>
          <div className="unscored-why"><strong>Why there is no score</strong><p>{seat.unscoredReason}</p></div>
        </header>
        <SeatStart seat={seat} />
        <SeatVerdict seat={seat} />
        <SeatSummary seat={seat} />
        <SeatIntelligence seat={seat} />
      </main>
    </Shell>
  );
}

export default async function PriorityBrief({ params }: Props) {
  const repo = getDefaultPriorityRepository();
  const model = repo.getModelRelease();
  const briefs = repo.getBriefs();
  const id = (await params).id, row = repo.getBrief(id), seat = seatFactsFor(id);
  if (!row) return seat ? <UnscoredSeat seat={seat} /> : notFound();
  const standing = priorityStandings(briefs).get(row.seatCycleId)!;
  const inputs = measuredInputs(row);
  const service = serviceSentence(row), flags = [row.openSeatSignal && "open seat", row.noDemocratFiled && "no Democrat filed", lacksPrimaryEvidence(row) && "no primary evidence"].filter(Boolean);
  const stateOffice = row.chamber === "governor" || row.chamber === "state_house" || row.chamber === "state_senate";
  return (
    <Shell>
      <main id="content" className="page priority-detail">
        <Link className="back-link" href="/priorities">
          ← Priority index
        </Link>
        <header className="brief-hero">
          <div>
            <p className="eyebrow">{row.districtLabel} · {CHAMBER_NAMES[row.chamber]}</p>
            <h1>{row.officialHouseName}</h1>
            {seat && <SeatLede seat={seat} />}
          </div>
          <div className="score-seal">
            <span>Priority score</span>
            <strong>{row.provisionalTargetScore.toFixed(1)}</strong>
            <b>#{fmtCount(standing.rank)} of {fmtCount(briefs.length)}</b>
            <small>scored seats{standing.tiedWith > 1 && <>, tie of {fmtCount(standing.tiedWith)}</>}</small>
          </div>
        </header>
        {seat && <SeatStart seat={seat} />}

        {seat && <SeatVerdict seat={seat} />}
        {seat && <SeatSummary seat={seat} service={service} />}

        {seat && <SeatIntelligence seat={seat} bioguideId={row.chamber === "house" || row.chamber === "senate" ? row.bioguideId : undefined} />}

        <section className="score-anatomy" style={{ "--drivers": row.scoreDrivers.length } as CSSProperties}>
          <div className="section-intro">
            <p className="eyebrow">SCORE ANATOMY</p>
            <h2>What makes the score</h2>
          </div>
          {row.scoreDrivers.map((driver) => (
            <article key={driver.key}>
              <div>
                <h3>{driver.label}</h3>
                {driver.score !== null && <strong>{driver.score.toFixed(1)}</strong>}
              </div>
              {driver.score === null ? (
                <p className="driver-absent">Not in this score</p>
              ) : (
                <div className="driver-track">
                  <i style={{ width: `${driver.score}%` }} />
                </div>
              )}
              <p>{driver.explanation}</p>
            </article>
          ))}
        </section>

        <section className="record-section score-notes" aria-labelledby="score-notes-title">
          <h2 id="score-notes-title">How this score was worked out</h2>
          <p>{row.scoreSummary}</p>
          <p>{row.districtSummary}</p>
          {!service && <p>{row.personSummary}</p>}
          {row.chamber === "house" && electionHeld(row.nextElectionYear) && <p>The score is frozen on the member and district lines of the 119th Congress.</p>}
          <dl className="brief-facts">
            <dt>Model</dt>
            <dd>{model.version}, {inputs} {inputs === 1 ? "input" : "inputs"} measured</dd>
            {flags.length > 0 && <><dt>Flags</dt><dd>{flags.join(", ")}</dd></>}
            <dt>Route</dt>
            <dd>{ROUTE_NAMES[row.qualifyingRoute]}</dd>
            <dt>Baseline score</dt>
            <dd>{row.baselineTargetScore.toFixed(1)}</dd>
            <dt>{row.marginSource === "own_race" ? `Own-race margin${row.marginMoved ? ", on the new lines" : ""}` : "2024 presidential margin"}</dt>
            <dd>{formatPartisanMargin(row.presidentialDemocraticMargin2024)}</dd>
            <dt>Alignment gap</dt>
            <dd>{row.scoreDrivers.find((driver) => driver.key === "incumbent_alignment_gap")?.score?.toFixed(1) ?? "Not in this score"}</dd>
            {row.financeCoverageThrough && <>
              <dt>Cash on hand</dt>
              <dd>{row.incumbentCashOnHand === null ? "Not reported" : fmtMoney(row.incumbentCashOnHand)}</dd>
              <dt>Receipts / disbursements</dt>
              <dd>{row.incumbentReceipts === null ? "Not reported" : fmtMoney(row.incumbentReceipts)} / {row.incumbentDisbursements === null ? "Not reported" : fmtMoney(row.incumbentDisbursements)}</dd>
              <dt>Finance through</dt>
              <dd>{fmtDate(row.financeCoverageThrough)}</dd>
            </>}
            <dt>{row.chamber === "governor" ? "Term start" : row.chamber === "state_house" || row.chamber === "state_senate" ? "Baseline election" : `First ${row.chamber === "senate" ? "Senate" : "House"} service`}</dt>
            <dd>{fmtDate(row.firstHouseServiceDate)}</dd>
            {row.chamber === "house" && <><dt>District changes</dt><dd>{row.districtChangeCount}</dd></>}
            <dt>{stateOffice ? "Open States record" : "Bioguide record"}</dt>
            <dd><code>{row.bioguideId}</code></dd>
          </dl>
        </section>

        <section className="record-section">
          <p className="eyebrow">{row.chamber === "senate" ? "SENATE SERVICE" : row.chamber === "governor" ? "GUBERNATORIAL TERM" : row.chamber === "state_house" || row.chamber === "state_senate" ? "CURRENT TERM" : "HOUSE HISTORY"}</p>
          <h2>Recorded service</h2>
          <div className="service-timeline" tabIndex={0} role="region" aria-label="Recorded service, scrolls sideways">
            {row.serviceHistory.map((term) => (
              <div key={`${term.stateCode}-${term.district}-${term.start}`}>
                <span>
                  {term.start.slice(0, 4)}–
                  {term.currentAtCutoff ? "now" : term.end.slice(0, 4)}
                </span>
                <strong>
                  {term.stateCode}-{typeof term.district === "number" ? String(term.district).padStart(2, "0") : term.district}
                </strong>
                <small>
                  {term.currentAtCutoff
                    ? "Current at source cutoff"
                    : "Completed term"}
                </small>
              </div>
            ))}
          </div>
        </section>

        <section className="brief-method">
          <p>
            <strong>Formula</strong> {row.formula}
          </p>
          <p>
            Source cutoff {fmtDate(model.cutoffDate)} ·{" "}
            <Link href="/methodology">How the score is built</Link> ·{" "}
            <Link href="/sources">Source ledger</Link>
          </p>
          <p>
            See something wrong? Write to <ReportByEmail seat={`${row.districtLabel} (${row.seatCycleId})`} /> and say
            where you saw the right figure.
          </p>
        </section>
      </main>
    </Shell>
  );
}
