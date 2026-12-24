import Link from "next/link";

import { FecFigure } from "@/components/fec-figure";
import { listed } from "@/components/registered-line";
import { fmtCount, fmtDollars } from "@/components/presentational";
import { fecCandidatePage } from "@/lib/fec-pages";
import { leftByMoney, openNorm } from "@/lib/open-primaries";
import { leanForSeat, outsideQuerySearch, raceForSeat, type OutsideLean, type OutsideRace } from "@/lib/outside-money";
import { challengesTo, type Challenge } from "@/lib/primary-challenges";
import { memberRuns, safeHouseSeat } from "@/lib/race-cost";
import { HOUSE_LINES_CHANGED, type SeatFacts } from "@/lib/seat-facts";

const YEAR = 2026;
/** States with one primary ballot for every party. */
const NO_PARTY_PRIMARY: Readonly<Record<string, string>> = { AK: "Alaska", CA: "California", LA: "Louisiana", WA: "Washington" };
const percent = (value: number): string => `${value.toFixed(1)}%`;

function Race({ race, most, links }: { race: OutsideRace; most: number; links: boolean }) {
  const rows = [...race.spent].sort((left, right) => right.dollars - left.dollars), rest = rows.slice(most), href = `/outside-money${outsideQuerySearch({ state: race.stateCode, year: String(race.year) })}#${race.id}`;
  if (rows.length === 0) return <p>{fmtCount(race.running)} people ran in the {race.year} Democratic primary here. No group outside the campaigns reported spending on it.</p>;
  return (
    <>
      <p>Groups outside the campaigns reported spending <strong>{fmtDollars(race.total)}</strong> on the {race.year} Democratic primary here. {race.candidates[0]!.name} won{race.runoff ? ", after a runoff" : ""}.</p>
      <div className="table-wrap" tabIndex={0} role="region" aria-label={`Outside money in the ${race.year} primary`}>
        <table className="area-table primary-money primary-groups">
          <thead><tr><th scope="col">Group</th><th scope="col">Spent on</th><th scope="col">Dollars</th></tr></thead>
          <tbody>{rows.slice(0, most).map((one) => <tr key={`${one.group.id}${one.candidate}${one.side}`}><th scope="row">{one.group.name}{one.group.kind && one.group.kind !== "Other" && <small>{one.group.kind}</small>}</th><td>{one.side === "for" ? "Backing" : "Opposing"} {one.candidate}</td><td>{fmtDollars(one.dollars)}</td></tr>)}</tbody>
        </table>
      </div>
      {(rest.length > 0 || links) && <p>{rest.length > 0 && `${fmtCount(rest.length)} smaller ${rest.length === 1 ? "sum adds" : "sums add"} ${fmtDollars(rest.reduce((sum, { dollars }) => sum + dollars, 0))}. `}{links && <a href={href}>Who is behind each group, and every payment</a>}</p>}
    </>
  );
}

const drew = ({ primaries, any, million, middle }: OutsideLean): string => {
  const middling = middle > 0 ? `. The middle one drew ${fmtDollars(middle)}` : "";
  if (any > 0 && million === primaries) return `every one of ${fmtCount(primaries)} contested primaries drew over $1 million${middling}`;
  return `${any === primaries ? "all" : any === 0 ? "none" : fmtCount(any)} of ${fmtCount(primaries)} contested primaries drew outside money${any === 0 ? "" : ` and ${million === 0 ? "none" : fmtCount(million)} drew over $1 million`}${middling}`;
};

function Challenges({ challenges, holder, most, links }: { challenges: readonly Challenge[]; holder: string; most: number; links: boolean }) {
  const shown = [...challenges].sort((left, right) => right.share - left.share).slice(0, most), whole = shown.some(({ raised }) => raised !== null && raised.through === null), rest = challenges.length - shown.length;
  return (
    <>
      <h3>Who has run against {holder}</h3>
      <div className="table-wrap" tabIndex={0} role="region" aria-label={`Primary challengers to ${holder}`}>
        <table className="area-table primary-money">
          <thead><tr><th scope="col">Challenger</th><th scope="col">Primary</th><th scope="col">Share</th><th scope="col">Raised</th></tr></thead>
          <tbody>{shown.map((one) => <tr key={one.id}><th scope="row">{one.challenger}</th><td>{one.seat}, {one.year}</td><td>{percent(one.share)}</td><td>{one.raised === null ? "No report" : <><FecFigure page={links ? fecCandidatePage(one.person, one.year) : null}>{one.raised.dollars > 0 ? fmtDollars(one.raised.dollars) : "Nothing"}</FecFigure>{one.raised.through === null && "*"}</>}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="seat-note">{rest > 0 && `The ${fmtCount(shown.length)} best results of ${fmtCount(challenges.length)}. `}Primaries since 2018. Raised is what the campaign had reported by about 20 days before the vote{whole ? "; an asterisk marks a total for the whole two years" : ""}. “No report” usually means under $5,000.{links && <> A figure opens the campaign’s page at the FEC, which shows the whole two years. <Link prefetch={false} href="/challengers">What it has taken to beat a sitting House Democrat</Link></>}</p>
    </>
  );
}

/** What winners paid out for a seat like this one, where the Democrat holding it is leaving. */
function OpenCost({ seat, links }: { seat: SeatFacts; links: boolean }) {
  const safe = memberRuns(seat) ? null : safeHouseSeat(seat); if (safe === null) return null;
  const norm = openNorm(safe), left = leftByMoney(), enough = [left[0]!.left, left[1]!.left], short = left[2]!.left;
  return (
    <>
      <h3>What winners of open House seats paid out</h3>
      <p>Since 2018, the middle winner of an open primary for a {safe ? "safe" : "closer"} seat had paid out {fmtDollars(norm.middle)} by primary day. Half of them paid out between {fmtDollars(norm.low)} and {fmtDollars(norm.high)}. Of the candidates the left backed, {enough[0]!.won + enough[1]!.won} of {enough[0]!.candidates + enough[1]!.candidates} won with at least half of what their best-funded rival paid out, and {short.won} of {short.candidates} with less.{links && <> <Link prefetch={false} href="/open-seat-primaries">What it takes to win an open House seat</Link></>}</p>
    </>
  );
}

/** What outside groups spent in a House seat's last Democratic primary, what seats like it drew, and who has challenged the member before. */
export function PrimaryMoney({ seat, memberId, most = 6, links = true }: { seat: SeatFacts; memberId?: string; most?: number; links?: boolean }) {
  if (seat.chamber !== "house") return null;
  const race = raceForSeat(seat), held = seat.party === "Democratic" ? leanForSeat(seat, true) : undefined, open = leanForSeat(seat, false), challenges = memberId && seat.party === "Democratic" ? challengesTo(memberId) : [], shared = NO_PARTY_PRIMARY[seat.stateCode], redrawn = HOUSE_LINES_CHANGED[seat.stateCode];
  const alike = open ?? held;
  return (
    <div className="district-money">
      {race ? <Race race={race} most={most} links={links} />
        : <p>{shared ? `${shared} puts every party on one primary ballot, so it has no Democratic primary to count.` : `The ${YEAR} Democratic primary here was not contested, so there was nothing for outside groups to spend on.`}</p>}
      {race && redrawn && <p className="seat-note">{redrawn} has drawn new House districts since 2024. This is the {race.year} primary for the seat with this number.</p>}
      {alike && (
        <>
          <h3>What primaries in districts like this drew</h3>
          <p>{shared ? "Elsewhere in" : "In"} {YEAR}, in districts {alike.lean === "Within 5 points" ? "where Harris and Trump finished within 5 points" : `that voted for ${alike.lean.replace(" or more", " points or more").replace(/(\d+ to \d+)$/, "$1 points")}`}:</p>
          <ul>{open && <li>With no sitting Democrat running, {drew(open)}.</li>}{held && <li>With the member running, {drew(held)}.</li>}</ul>
        </>
      )}
      <OpenCost seat={seat} links={links} />
      {challenges.length > 0 && <Challenges challenges={challenges} holder={seat.holder} most={most} links={links} />}
    </div>
  );
}

/** The two facts above worth leading with. */
export function moneyFindings(seat: SeatFacts, memberId: string | undefined): string[] {
  const race = raceForSeat(seat), challenges = memberId && seat.party === "Democratic" ? challengesTo(memberId) : [], best = [...challenges].sort((left, right) => right.share - left.share)[0], people = new Set(challenges.map(({ person }) => person)).size, years = [...new Set(challenges.map(({ year }) => year))].sort();
  return [
    ...(race && race.total >= 100_000 ? [`Groups outside the campaigns spent ${fmtDollars(race.total)} on the ${race.year} Democratic primary for this seat.`] : []),
    ...(best && challenges.length > 1 ? [`${people === 1 ? "One person has" : `${fmtCount(people)} people have`} run against ${seat.holder} in primaries since 2018, in ${listed(years.map(String))}. ${best.challenger} ${best.won ? "won with" : "did best, with"} ${percent(best.share)} in ${best.year}.`] : []),
  ];
}
