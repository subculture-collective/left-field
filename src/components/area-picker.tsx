import Link from "next/link";
import type { ReactNode } from "react";

import { fmtCount } from "@/components/presentational";
import { areaLabel, MOST_REGIONS, onlyArea, regionLabel, searchAreas } from "@/lib/district-areas";

/** The place a reader typed, cut to a length worth searching for. */
export const placeOf = (value: string | string[] | undefined): string => typeof value === "string" ? value.trim().slice(0, 80) : "";
/** A name that can mean only one place goes straight to its seats, so the address always holds the place itself. */
export const chosenPlace = (place: string): string | null => place ? onlyArea(place)?.code ?? null : null;

type Props = Readonly<{
  regions: readonly string[]; place: string; button: string; help: ReactNode;
  /** The page's address with these places in it. */
  href: (regions: readonly string[]) => string;
  /** Other choices the address must keep. */
  keep: readonly (readonly [name: string, value: string])[];
}>;

/** Choose counties, cities and towns by name, one at a time. */
export function AreaPicker({ regions, place, button, help, href, keep }: Props) {
  const choices = place ? searchAreas(place) : [], chosen = regions.map((code) => ({ code, label: regionLabel(code) })), full = chosen.length >= MOST_REGIONS;
  return (
    <section className="finder-place" aria-labelledby="place-title">
      <form className="tool-start" method="get">
        <h2 id="place-title"><label htmlFor="place">{chosen.length ? "Add another place" : "Start from your area"}</label></h2>
        {keep.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <span><input id="place" name="place" defaultValue={place} placeholder="County, city or town" autoComplete="off" disabled={full} /><button className="button">{chosen.length ? "Add it" : button}</button></span>
        <small>{full ? `${MOST_REGIONS} places is the most one list can hold.` : help}</small>
      </form>
      {place && (choices.length > 0
        ? <div role="status"><p>Which “{place}”?</p><ul className="seat-search-found">{choices.map((area) => <li key={area.code}><Link prefetch={false} href={href([...regions, area.code])}><strong>{areaLabel(area)}</strong> <span>{fmtCount(area.people)} people</span></Link></li>)}</ul></div>
        : <p className="seat-gap" role="status">No county, city or town matches “{place}”. Try the county, or add the state: “Springfield, IL”.</p>)}
      {chosen.length > 0 && <ul className="finder-regions" aria-label="Chosen places">{chosen.map(({ code, label }) => <li key={code}>{label} <Link prefetch={false} href={href(regions.filter((other) => other !== code))} aria-label={`Remove ${label}`}>Remove</Link></li>)}</ul>}
    </section>
  );
}
