import type { MarginBand, MarginBands } from "@/lib/state-overview";

/** How a state's legislative districts voted for president, stacked by the party that holds each seat. */
const KINDS = [["democratic", "Democrat holds it"], ["republican", "Republican holds it"], ["other", "Neither"]] as const;
const nearest = ({ from, to }: MarginBand): number => (from >= 0 ? from : -to);
const words = ({ from, to }: MarginBand): string => { const [near, far, who] = from >= 0 ? [from, to, "Harris"] : [-to, -from, "Trump"]; return near === 50 ? `${who} by 50 or more` : `${who} by ${near} to ${far}`; };

export function MarginChart({ data, name }: { data: MarginBands; name: string }) {
  const total = (band: MarginBand): number => band.democratic + band.republican + band.other, most = Math.max(...data.bands.map(total)), kinds = KINDS.filter(([key]) => data.bands.some((band) => band[key] > 0));
  return (
    <figure className="margin-chart">
      {kinds.length > 1 && <ul className="margin-key" aria-hidden="true">{kinds.map(([key, label]) => <li key={key}><i className={`mark-${key}`} />{label}</li>)}</ul>}
      <div className="margin-plot" aria-hidden="true">
        {data.bands.map((band) => (
          <div key={band.from} className={band.from === 0 ? "margin-col margin-zero" : "margin-col"}>
            <div className="margin-bars">
              {total(band) > 0 && <b>{total(band)}</b>}
              {[...kinds].reverse().map(([key]) => band[key] > 0 && <i key={key} className={`mark-${key}`} style={{ height: `${(band[key] / most) * 100}%` }} />)}
            </div>
            <span>{nearest(band)}{nearest(band) === 50 ? "+" : <em>–{nearest(band) + 10}</em>}</span>
            {total(band) > 0 && <p className="margin-tip"><strong>{words(band)}</strong>{kinds.map(([key, label]) => band[key] > 0 && <span key={key}><i className={`mark-${key}`} />{band[key]} {label.toLowerCase().replace(" holds it", band[key] === 1 ? "" : "s").replace("neither", "neither party")}</span>)}</p>}
          </div>
        ))}
      </div>
      <div className="margin-sides" aria-hidden="true"><span>← Trump won by, points</span><span>Harris won by, points →</span></div>
      <figcaption>
        <details>
          <summary>The same figures as a table</summary>
          <table className="area-table">
            <caption className="sr-only">{name}’s legislative districts by the 2024 vote for president</caption>
            <thead><tr><th scope="col">2024 vote for president</th>{kinds.map(([key, label]) => <th key={key} scope="col">{label}</th>)}</tr></thead>
            <tbody>{data.bands.filter((band) => total(band) > 0).map((band) => <tr key={band.from}><th scope="row">{words(band)}</th>{kinds.map(([key]) => <td key={key}>{band[key]}</td>)}</tr>)}</tbody>
          </table>
        </details>
      </figcaption>
    </figure>
  );
}
