import { Fragment } from "react";

import { listed } from "@/lib/seat-words";
import { endorsementQuerySearch, endorsementsFor, leftBackers, otherBackers, UNIONS_WITH_THE_LEFT, unionBackers, type BackedCandidate, type Backer, type EndorsedRace } from "@/lib/endorsements";
import type { SeatFacts } from "@/lib/seat-facts";

const names = (backers: readonly Backer[]): string[] => backers.map(({ endorser }) => endorser.name);
export function BackerNames({ backers, most = Infinity }: { backers: readonly Backer[]; most?: number }) {
  const shown = names(backers).slice(0, most), rest = backers.length - shown.length;
  return <>{shown.length === 0 ? "None listed" : `${shown.join(", ")}${rest > 0 ? `, and ${rest} more` : ""}`}</>;
}
/** One person's endorsers in three lines: the left, unions, everyone else. */
export function BackerLines({ person, most = 6 }: { person: BackedCandidate; most?: number }) {
  const lines = ([["The left", leftBackers(person)], ["Unions", unionBackers(person)], ["Others", otherBackers(person)]] as const).filter(([, backers]) => backers.length > 0);
  return <span className="backer-lines">{lines.length === 0 ? "Nobody we follow" : lines.map(([label, backers]) => <Fragment key={label}><b>{label}:</b> <BackerNames backers={backers} most={label === "Others" ? most : Infinity} />. </Fragment>)}</span>;
}

/** Who endorsed whom in a House seat's last contested Democratic primary. */
export function PrimaryEndorsements({ seat, race, links = true, most = 6 }: { seat: SeatFacts; race: EndorsedRace; links?: boolean; most?: number }) {
  const people = race.candidates.filter(({ backers }, index) => index < 2 || backers.length > 0), rest = race.candidates.length - people.length, winner = race.candidates[0]!;
  const willing = new Set(UNIONS_WITH_THE_LEFT.filter(({ against }) => against.backed > 0).map(({ endorser }) => endorser.id)), elsewhere = winner.standing === "member" && seat.party === "Democratic" ? unionBackers(winner).filter(({ endorser }) => willing.has(endorser.id)) : [];
  return (
    <div className="district-money">
      <div className="table-wrap" tabIndex={0} role="region" aria-label={`Endorsements in the ${race.year} Democratic primary`}>
        <table className="area-table primary-backers">
          <thead><tr><th scope="col">Candidate</th><th scope="col">The left</th><th scope="col">Unions</th><th scope="col">Others</th></tr></thead>
          <tbody>{people.map((person) => <tr key={person.name}><th scope="row">{person.name}<small>{person.share.toFixed(1)}%{person.won ? ", won" : ""}{person.standing === "member" ? ", in office" : ""}</small></th><td data-label="The left"><BackerNames backers={leftBackers(person)} /></td><td data-label="Unions"><BackerNames backers={unionBackers(person)} /></td><td data-label="Others"><BackerNames backers={otherBackers(person)} most={most} /></td></tr>)}</tbody>
        </table>
      </div>
      {elsewhere.length > 0 && <p>Of the unions behind {winner.name}, {listed(names(elsewhere))} {elsewhere.length === 1 ? "has" : "have"} backed a challenger to a sitting Democrat somewhere else since 2018, alongside a group on the left.</p>}
      <p className="seat-note">From the lists Wikipedia’s editors keep, so some endorsements are missing. We follow about 130 endorsers.{rest > 0 && ` ${rest} other ${rest === 1 ? "candidate" : "candidates"} had none of them.`}{links && <> <a href={`/endorsements${endorsementQuerySearch({ state: race.stateCode, year: String(race.year) })}#${race.id}`}>Every endorsement here, with its source</a></>}</p>
    </div>
  );
}
export const endorsedRaceFor = (seat: SeatFacts): EndorsedRace | undefined => endorsementsFor(seat);
