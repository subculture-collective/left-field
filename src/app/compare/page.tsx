import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { wholePercent } from "@/components/district-places";
import { fmtCount, fmtDate, fmtDollars, fmtMoney, Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { Gap, GeneralCell, PresidentCell, PrimaryCell } from "@/components/seat-cells";
import { PrintButton, WordButton } from "@/components/word-button";
import { votersToSwitch } from "@/components/seat-intelligence";
import { SeatSearch } from "@/components/seat-search";
import { ballotRuleFor, ballotWords } from "@/lib/ballot-access";
import { comparedSeat, compareHref, COMPARE_LIMIT, parseSeatChoice, standouts, type ComparedSeat } from "@/lib/compare-seats";
import { recordForSeat } from "@/lib/congress-record";
import { areaName, placesOf } from "@/lib/district-areas";
import type { Race } from "@/lib/campaign-math";
import { roundShare } from "@/components/money-mix";
import { votesForSeat } from "@/lib/key-votes";
import { moneyForSeat } from "@/lib/member-money";
import { raceForSeat } from "@/lib/outside-money";
import { leftVoteFor, leftVoteNote } from "@/lib/primary-precincts";
import { answersForSeat, CHAMBER_NAMES, octoberElection, profileForSeat, seatFactsFor, type SeatAnswer } from "@/lib/seat-facts";
import { pageMetadata } from "@/lib/seo";
import { electionWords, specialFor } from "@/lib/special-elections";
import { QUESTION_TOPICS } from "@/rapid-acquisition/ballot-questions";
import { sharePercent, type DistrictProfile, type ShareKey } from "@/rapid-acquisition/district-profiles";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/compare", "Compare seats", "Put up to four seats side by side: past votes, votes to win, how each district voted on the issues, who lives there and when to file.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const PEOPLE: readonly (readonly [label: string, key: ShareKey])[] = [["Rent their home", "renters"], ["Renters paying 30% or more", "rentBurdened30Plus"], ["Bachelor’s degree or more", "bachelorsOrHigher"], ["Below the poverty line", "poverty"], ["Work for a government", "publicSector"], ["White, not Hispanic", "nonHispanicWhite"], ["Black, not Hispanic", "nonHispanicBlack"], ["Hispanic", "hispanic"], ["Asian, not Hispanic", "nonHispanicAsian"]];

function VotesToWin({ row, race }: { row: ComparedSeat; race: Race }) {
  const votes = row.races.find((entry) => entry.race === race);
  if (!votes && race === "general" && octoberElection(row.seat)) return <Gap reason="Louisiana elects this office on one October ballot for every party. If nobody passes half, the first two meet in a November runoff.">No separate general election</Gap>;
  if (!votes) return <Gap reason={row.shared ? "The district fills several seats together, so no single number of votes wins one." : "Left Field has no vote count to work from."}>{row.shared ? "Several seats at once" : "—"}</Gap>;
  return <>{votes.rows.slice(0, 2).map(({ evidence, votesToWin }) => <span key={evidence.label} className="compare-pair"><strong>{fmtCount(votesToWin)}</strong><small>{evidence.label}</small></span>)}</>;
}

/** The three places with the most of a district's people. */
function Largest({ places, pick, reason }: { places: ReturnType<typeof placesOf>; pick: "counties" | "communities"; reason: string | null }) {
  if (!places || places[pick].length === 0) return <Gap reason={places ? "Its people live outside any city, town or named place." : reason ?? "The Census Bureau publishes no district for this seat."} />;
  return <>{places[pick].slice(0, 3).map(({ area, ofDistrict }) => <span key={area.code} className="compare-place">{areaName(area)} <b>{wholePercent(ofDistrict)}</b></span>)}</>;
}

export default async function Compare({ searchParams }: Props) {
  const params = await searchParams, choice = parseSeatChoice(params.seats), q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const rows = choice.ids.map((id) => comparedSeat(seatFactsFor(id)!)), answers = rows.map(({ seat }) => answersForSeat(seat)), profiles = rows.map(({ seat }) => profileForSeat(seat)), places = rows.map(({ seat }) => ({ places: placesOf(seat), reason: seat.peopleReason }));
  const lines = standouts(rows, fmtDate), room = rows.length < COMPARE_LIMIT;
  const best = (list: readonly SeatAnswer[], topic: string): SeatAnswer | undefined => [...list].filter(({ question }) => question.topic === topic).sort((left, right) => right.share - left.share)[0];
  const topics = Object.entries(QUESTION_TOPICS).filter(([topic]) => answers.some((list) => best(list, topic)));
  const people = (profile: DistrictProfile | null, index: number, value: (profile: DistrictProfile) => ReactNode | null): ReactNode => (profile ? value(profile) : null) ?? <Gap reason={rows[index]!.seat.peopleReason ?? "The Census Bureau publishes no estimate."} />;
  const line = (label: ReactNode, cell: (row: ComparedSeat, index: number) => ReactNode, key?: string) => <tr key={key}><th scope="row">{label}</th>{rows.map((row, index) => <td key={row.seat.id}>{cell(row, index)}</td>)}</tr>;
  const group = (title: string) => <tr className="compare-group"><th scope="rowgroup" colSpan={rows.length + 1}>{title}</th></tr>;
  return (
    <Shell>
      <main id="content" className="page compare-page">
        <header className="tool-hero">
          <p className="eyebrow">COMPARE</p>
          <h1>Seats side by side</h1>
          <p className="lede">Put up to {["one", "two", "three", "four"][COMPARE_LIMIT - 1]} seats next to each other to decide which to look at first. The page’s address keeps your choice, so you can save it or send it.</p>
        </header>
        {(choice.dropped > 0 || choice.unknown > 0) && <p className="plan-warning" role="status">{[choice.dropped > 0 ? `Only the first ${COMPARE_LIMIT} seats are shown; ${choice.dropped} more ${choice.dropped === 1 ? "was" : "were"} chosen.` : "", choice.unknown > 0 ? `${choice.unknown} of the seats in the address ${choice.unknown === 1 ? "is" : "are"} not on this site.` : ""].filter(Boolean).join(" ")}</p>}
        {room ? <SeatSearch action="/compare" q={q} keep={choice.ids.map((id) => ["seats", id] as const)} label={rows.length === 0 ? "Choose a seat to start" : "Add a seat"} help={rows.length === 0 ? "You can also tick seats in Find a seat and compare them from there." : undefined} link={(seat, words) => choice.ids.includes(seat.id) ? <span>{words} <small>already here</small></span> : <Link prefetch={false} href={compareHref([...choice.ids, seat.id])}>{words}</Link>} />
          : <p className="seat-note">Four is the most that fit. Remove one to add another.</p>}

        {rows.length === 1 && <p className="seat-gap">One seat is here. Add another to compare it with.</p>}
        {lines.length > 0 && <section className="compare-lines" aria-labelledby="compare-differ"><h2 id="compare-differ">Where they differ most</h2><ul>{lines.map((text) => <li key={text}>{text}</li>)}</ul></section>}
        {rows.length > 1 && <p className="plan-actions"><PrintButton className="button" /> <WordButton className="button" fileName="seats-compared" title={`Seats compared: ${rows.map(({ seat }) => seat.label).join(", ")}`} footer={`Seats compared: ${rows.map(({ seat }) => seat.label).join(", ")}`} /></p>}
        {rows.length > 0 && (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="The seats compared">
            <table className={`compare-table compare-${rows.length}`}>
              <caption className="sr-only">Each column is a seat and each row is one fact about it</caption>
              <thead><tr><td />{rows.map(({ seat }) => (
                <th key={seat.id} scope="col">
                  <Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link>
                  <small>{seat.holder} <span className={`party-letter holder-${seat.party[0]}`}>{seat.party === "Other" ? "Ind." : seat.party[0]}</span></small>
                  <Link prefetch={false} className="compare-remove" href={compareHref(choice.ids.filter((id) => id !== seat.id))}>Remove<span className="sr-only"> {seat.label}</span></Link>
                </th>
              ))}</tr></thead>
              <tbody>
                {line("Office", ({ seat }) => CHAMBER_NAMES[seat.chamber])}
                {line("Next election", ({ seat }) => specialFor(seat.id) ? electionWords(seat) : seat.nextElection ?? <Gap reason="The next election is not recorded." />)}
                {line("Filing closes", ({ seat, filing, early }) => filing ? <>{fmtDate(filing)}{early && <small>For the special election</small>}</> : <Gap reason={seat.nextElection === null ? "The next election is not recorded." : `The date for ${seat.nextElection} is not set or not in the calendar yet.`} />)}
                {line("To get on the primary ballot", ({ seat }) => { const rule = ballotRuleFor(seat); return rule ? <>{ballotWords(rule)}<small>From {rule.from}</small></> : <Gap reason="No rule for this office is recorded." />; })}
                {line("Priority score", ({ seat }) => seat.score === null || seat.rank === null ? <Gap reason={seat.unscoredReason ?? "The seat is not scored."}>Not scored</Gap> : <><strong>{seat.score.toFixed(1)}</strong><small>#{fmtCount(seat.rank)}. A place to look first, not a forecast</small></>)}
              </tbody>
              <tbody>
                {group("Winning it")}
                {line("Last primary", ({ seat }) => <PrimaryCell seat={seat} />)}
                {line("Switched votes that would change that winner", ({ seat }) => seat.primary?.contested && seat.primary.lead ? fmtCount(votersToSwitch(seat.primary.lead)) : <Gap reason={seat.primary ? "The primary was not contested, or the holder was not in it." : seat.primaryReason ?? "Left Field has no primary result here."} />)}
                {rows.some(({ seat }) => leftVoteFor(seat)) && line("For the candidate Bernie Sanders endorsed", ({ seat }) => { const vote = leftVoteFor(seat); return vote ? <><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}/primary?contest=${vote.primary.id}`}><strong>{Math.round(vote.here)}%</strong></Link><small>{leftVoteNote(vote)}</small></> : <Gap reason="No statewide or citywide primary is counted by district here." />; })}
                {line("Votes to win a primary", (row) => <VotesToWin row={row} race="primary" />)}
                {line("Last general", ({ seat }) => <GeneralCell seat={seat} />)}
                {line("President, 2024", ({ seat }) => <PresidentCell seat={seat} />)}
                {line("Votes to win a general", (row) => <VotesToWin row={row} race="general" />)}
                {rows.some(({ seat }) => raceForSeat(seat)) && line("Outside money in the 2026 Democratic primary", ({ seat }) => { const race = raceForSeat(seat); return race ? race.total > 0 ? <><strong>{fmtDollars(race.total)}</strong><small>{race.held ? "with a sitting member running" : "with no sitting member running"}</small></> : "None reported" : <Gap reason={seat.chamber === "house" ? "No contested Democratic primary in 2026." : "Left Field follows this for the U.S. House only."} />; })}
                {rows.some(({ seat }) => moneyForSeat(seat)) && line("Holder’s money from small donors", ({ seat }) => { const found = moneyForSeat(seat); return found?.raised ? <><strong>{roundShare(found.raised.share.small)}</strong><small>and {roundShare(found.raised.share.pacs)} from PACs</small></> : <Gap reason={found ? "The holder did not run in 2026, so there is no total." : "Only sitting members of Congress have this figure."} />; })}
                {rows.some(({ seat }) => moneyForSeat(seat)) && line("Sent to the holder through AIPAC’s PAC", ({ seat }) => { const found = moneyForSeat(seat); return found ? found.aipac.since > 0 ? <><strong>{fmtDollars(found.aipac.since)}</strong><small>since December 2021</small></> : "None" : <Gap reason="Only sitting members of Congress have this figure." />; })}
                {rows.some(({ seat }) => votesForSeat(seat)?.side === "D") && line("Holder’s votes against the left", ({ seat }) => { const found = votesForSeat(seat); return found?.side === "D" ? <><strong>{found.against} of {found.counted}</strong><small>that split Democrats in Congress</small></> : <Gap reason={found ? "These votes split Democrats, and the holder is a Republican." : "Only sitting members of Congress have roll-call votes here."} />; })}
                {rows.some(({ seat }) => recordForSeat(seat)) && line("Bills the holder signed", ({ seat }) => { const found = recordForSeat(seat); return found ? <><strong>{found.signed} of {found.open}</strong><small>that Left Field follows in Congress</small></> : <Gap reason={seat.chamber === "house" || seat.chamber === "senate" ? "The holder has left Congress." : "Only members of Congress have a bill record here."} />; })}
              </tbody>
              {topics.length > 0 && <tbody>
                {group("What its voters decided")}
                {topics.map(([topic, name]) => line(name, (_, index) => { const answer = best(answers[index]!, topic); return answer ? <><strong>{answer.share.toFixed(1)}%</strong> {answer.question.stand}<small>{answer.question.year}, {answer.statewideShare.toFixed(1)}% statewide{answer.quality === "estimate" ? ", estimate" : ""}</small></> : <Gap reason="No ballot question on this can be placed here." />; }, topic))}
              </tbody>}
              <tbody>
                {group("Who lives there")}
                {line("Largest counties", (_, index) => <Largest places={places[index]!.places} pick="counties" reason={places[index]!.reason} />)}
                {line("Largest cities and towns", (_, index) => <Largest places={places[index]!.places} pick="communities" reason={places[index]!.reason} />)}
                {profiles.some((profile) => profile?.redrawnAfterVintage) && line("The figures below are for", (_, index) => !profiles[index] ? "—" : profiles[index].redrawnAfterVintage ? "The old district, before its lines changed" : "The district as it is now")}
                {line("People", (_, index) => people(profiles[index]!, index, (profile) => profile.measures.totalPopulation.estimate === null ? null : fmtCount(profile.measures.totalPopulation.estimate)))}
                {line("Citizens aged 18 or over", (_, index) => people(profiles[index]!, index, (profile) => profile.measures.citizenVotingAgePopulation.estimate === null ? null : fmtCount(profile.measures.citizenVotingAgePopulation.estimate)))}
                {line("Median household income", (_, index) => people(profiles[index]!, index, (profile) => profile.measures.medianHouseholdIncome.estimate === null ? null : fmtMoney(profile.measures.medianHouseholdIncome.estimate)))}
                {PEOPLE.map(([label, key]) => line(label, (_, index) => people(profiles[index]!, index, (profile) => { const share = sharePercent(profile, key); return share === null ? null : `${share.toFixed(1)}%`; }), key))}
              </tbody>
              <tbody className="compare-next">
                {line("Next step", ({ seat }) => <><PrivateLink href={`/priorities/${encodeURIComponent(seat.id)}/brief`}>Make a brief</PrivateLink><br /><PrivateLink href={`/tools/campaign-math?seat=${encodeURIComponent(seat.id)}`}>Plan the votes</PrivateLink></>)}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > 1 && <section className="finder-reading"><h2>Reading across</h2><ul>
          <li>Votes to win assume one opponent and the turnout named under each figure.</li>
          <li>Ballot questions differ between states in wording and in who campaigned. Compare each district with its own state first.</li>
          <li>Figures about people are Census survey estimates for 2020 to 2024, and small districts have wide margins of error.</li>
        </ul></section>}
      </main>
    </Shell>
  );
}
