import Link from "next/link";

import { fmtCount } from "@/components/presentational";
import { areaName, coversState, districtCode, placesOf, seatsSharingVoters, type AreaShare } from "@/lib/district-areas";
import { linesUsed } from "@/lib/new-lines";
import type { SeatFacts } from "@/lib/seat-facts";
import { seatQuerySearch } from "@/lib/seat-finder";

/** Where a district's people live, and which other seats the same people vote for. */
export const wholePercent = (value: number): string => value >= 100 ? "100%" : value > 99 ? "over 99%" : value < 1 ? "under 1%" : `${Math.round(value)}%`;

function AreaTable({ title, areas, limit, whole, links, stateCode }: { title: string; areas: readonly AreaShare[]; limit: number; whole: boolean; links: boolean; stateCode: string }) {
  const shown = areas.slice(0, limit), rest = areas.slice(limit), restShare = rest.reduce((sum, { ofDistrict }) => sum + ofDistrict, 0);
  return (
    <table className="area-table">
      <thead><tr><th scope="col">{title}</th><th scope="col">Share of {whole ? stateCode : "district"}</th>{!whole && <th scope="col">Share of place</th>}</tr></thead>
      <tbody>
        {shown.map(({ area, ofDistrict, ofArea }) => (
          <tr key={area.code}>
            <th scope="row">{links ? <Link prefetch={false} href={`/find${seatQuerySearch({ area: area.code })}`}>{areaName(area)}</Link> : areaName(area)}</th>
            <td>{wholePercent(ofDistrict)}</td>{!whole && <td>{wholePercent(ofArea)}</td>}
          </tr>
        ))}
        {rest.length > 0 && <tr className="area-rest"><th scope="row">{fmtCount(rest.length)} more</th><td>{wholePercent(restShare)}</td>{!whole && <td />}</tr>}
      </tbody>
    </table>
  );
}

export function DistrictPlaces({ seat, limit = 8, links = true }: { seat: SeatFacts; limit?: number; links?: boolean }) {
  const places = placesOf(seat), whole = coversState(seat);
  if (!places) return <p className="seat-gap">{seat.peopleReason ?? "The Census Bureau publishes no district for this seat, so its people cannot be placed."}</p>;
  const outside = (places.elsewhere / places.people) * 100;
  return (
    <>
      <div className="area-tables">
        <AreaTable title={seat.stateCode === "LA" ? "Parish" : seat.stateCode === "AK" ? "Borough" : "County"} areas={places.counties} limit={limit} whole={whole} links={links} stateCode={seat.stateCode} />
        {places.communities.length > 0 && <AreaTable title="City or town" areas={places.communities} limit={limit} whole={whole} links={links} stateCode={seat.stateCode} />}
      </div>
      <p className="seat-note">{outside >= 1 && `${wholePercent(outside)} of people live outside any city, town or named place. `}{whole ? "Residents of all ages counted in the 2020 census." : `Residents of all ages counted in the 2020 census (${fmtCount(places.people)}), on ${linesUsed(seat.stateCode)}.`}{!whole && " “Share of place” is how much of that county, city or town votes in this district."}{links && " Each name opens every seat its residents vote for."}</p>
    </>
  );
}

const SHARED = 8;
export function SharedSeats({ seat, limit = SHARED, links = true }: { seat: SeatFacts; limit?: number; links?: boolean }) {
  const shared = seatsSharingVoters(seat), code = districtCode(seat);
  if (shared.length === 0 || !code) return null;
  const name = (other: SeatFacts, label: string) => links ? <Link prefetch={false} href={`/priorities/${encodeURIComponent(other.id)}`}>{label}</Link> : label;
  return (
    <>
      <table className="area-table shared-table">
        <thead><tr><th scope="col">Seat</th><th scope="col">Share of this district</th><th scope="col">Share of that one</th><th scope="col">Next</th></tr></thead>
        <tbody>
          {shared.slice(0, limit).map(({ seats, share }) => {
            const [first] = seats, years = [...new Set(seats.flatMap(({ nextElection }) => nextElection ?? []))].sort();
            return (
              <tr key={first!.id}>
                <th scope="row">{name(first!, first!.label.replace(/ \(Seat \w+\)$/, ""))}<small>{seats.map(({ holder, party }, index) => <span key={`${holder}-${index}`}>{index > 0 && ", "}{holder} <b className={`party-letter holder-${party[0]}`}>{party === "Other" ? "Ind." : party[0]}</b></span>)}</small></th>
                <td>{wholePercent(share.ofRegion)}</td><td>{wholePercent(share.ofDistrict)}</td><td>{years.length > 0 ? years.join(", ") : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="seat-note">The first share is how many of this district’s residents also vote for that seat. The second is how much of that seat’s own district lives here.{links && <> <Link prefetch={false} href={`/find${seatQuerySearch({ area: code })}`}>{shared.length > limit ? `All ${fmtCount(shared.length)} districts, and the statewide seats` : "List these seats with their votes"}</Link>.</>}</p>
    </>
  );
}
