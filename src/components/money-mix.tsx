import { FecFigure } from "@/components/fec-figure";
import { fmtCount, fmtDate, fmtDollars } from "@/components/presentational";
import { AIPAC_PAC_PAGE } from "@/lib/fec-pages";
import { AIPAC_COVERED, PAC_KINDS, peersOf, type MemberMoney, type MoneySource } from "@/lib/member-money";

type Share = Readonly<Record<MoneySource, number>>;
/** The four parts every page shows; the last joins the small ones. */
const PARTS = [["small", "People who gave $200 or less"], ["large", "People who gave more"], ["pacs", "PACs"], ["rest", "Everything else"]] as const;
const partOf = (share: Share, key: (typeof PARTS)[number][0]): number => key === "rest" ? share.transfers + share.own + share.party + share.other : share[key];
const percent = (value: number): string => value > 0 && value < 0.5 ? "under 1%" : `${Math.round(value)}%`;
export const roundShare = percent;

export function MixKey() {
  return <p className="mix-key">{PARTS.map(([key, name]) => <span key={key}><i className={`mix-${key}`} /> {name}</span>)}</p>;
}
/** Where a campaign's money came from, as one bar and in figures. */
export function MixBar({ share, figures = true }: { share: Share; figures?: boolean }) {
  return (
    <>
      <span className="mix-bar" aria-hidden="true">{PARTS.map(([key]) => partOf(share, key) > 0.4 && <i key={key} className={`mix-${key}`} style={{ flexGrow: partOf(share, key) }} />)}</span>
      {figures && <span className="mix-figures">{percent(share.small)} small, {percent(share.large)} larger, {percent(share.pacs)} PACs, {percent(partOf(share, "rest"))} other</span>}
    </>
  );
}

const span = ({ from, to }: { from: number; to: number }): string => `${from} and ${to}`;
const since = Number(AIPAC_COVERED[0].slice(0, 4));

/** Who paid for the member of Congress who holds a seat. */
export function MemberMoneyDetail({ row, most = 7, links = true }: { row: MemberMoney; most?: number; links?: boolean }) {
  const { raised, seat, pacs, corporate, aipac } = row, peers = peersOf(row), senate = seat.chamber === "senate";
  const kinds = pacs.filter(({ kind, dollars }) => kind !== "unsorted" && dollars > 0), rest = pacs.filter((one) => !kinds.slice(0, most).includes(one)), restDollars = rest.reduce((sum, { dollars }) => sum + dollars, 0);
  const throughAipac = aipac.since === 0 ? <>AIPAC’s PAC has sent {seat.holder} nothing since it began in December {since}.</>
    : <>AIPAC’s PAC has sent {seat.holder} <strong>{fmtDollars(aipac.since)}</strong> since it began in December {since}{senate ? "" : aipac.now === 0 ? ", none of it for the 2026 election" : aipac.now === aipac.since ? "" : `, ${fmtDollars(aipac.now)} of it for the 2026 election`}. Most of that is money its donors gave through it.</>;
  if (!raised) return <div className="member-money"><p>{seat.holder} did not run for Congress in 2026, so the FEC’s totals for the year leave them out.</p><p>{throughAipac}</p></div>;
  return (
    <div className="member-money">
      <p>In {span(raised)} {seat.holder} raised <FecFigure page={links ? raised.page : null}>{fmtDollars(raised.total)}</FecFigure>{row.ranForSenate && !senate ? ", running for the Senate" : ""}, by their report through {fmtDate(raised.through)}. People who gave $200 or less supplied <strong>{percent(raised.share.small)}</strong> of it and PACs <strong>{percent(raised.share.pacs)}</strong>.{peers && ` For the middle ${peers.name.replace(/s$/, "")} it was ${percent(peers.small)} and ${percent(peers.pacs)}.`}</p>
      <MixBar share={raised.share} figures={false} /><MixKey />
      {kinds.length > 0 && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label={`PACs that gave to ${seat.holder}`}>
          <table className="area-table primary-money member-pacs">
            <thead><tr><th scope="col">PACs of</th><th scope="col">Among the largest</th><th scope="col">Dollars</th></tr></thead>
            <tbody>
              {kinds.slice(0, most).map((one) => <tr key={one.kind}><th scope="row">{PAC_KINDS[one.kind]}<small>{fmtCount(one.pacs)} {one.pacs === 1 ? "PAC" : "PACs"}</small></th><td>{one.names.slice(0, 3).join(", ")}</td><td>{fmtDollars(one.dollars)}</td></tr>)}
              {restDollars > 0 && <tr><th scope="row">Every other PAC</th><td /><td>{fmtDollars(restDollars)}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <p>{corporate.dollars > 0 ? <>{fmtDollars(corporate.dollars)} came from {fmtCount(corporate.pacs)} {corporate.pacs === 1 ? "corporation’s own PAC" : "corporations’ own PACs"}{peers && <>. The middle {peers.name.replace(/s$/, "")} got {fmtDollars(peers.corporate)}</>}.</> : <>None came from a corporation’s own PAC.{row.companies > 0 && <> Trade and professional groups’ PACs gave {fmtDollars(row.companies)}.</>}</>} {throughAipac}</p>
      {links && <p className="seat-note">From campaigns’ reports to the FEC and those of PACs, <a href={AIPAC_PAC_PAGE}>AIPAC’s</a> included.{senate && " PAC gifts are counted over the last six years, the shares over the two years up to the last election."} <a href="/member-money">Every member, and how to read this</a></p>}
    </div>
  );
}

/** The facts above worth leading with: only what sets the member apart. */
export function memberMoneyFindings(row: MemberMoney | undefined): string[] {
  const peers = row && peersOf(row);
  if (!row || !peers) return [];
  const { raised, corporate, aipac, seat } = row, found: string[] = [], middle = `the middle ${peers.name.replace(/s$/, "")}`;
  if (raised && (raised.share.small < peers.small / 2 || raised.share.pacs > peers.pacs + 12)) found.push(`People who gave $200 or less supplied ${percent(raised.share.small)} of what ${seat.holder} raised in ${span(raised)}, and PACs ${percent(raised.share.pacs)}. For ${middle} it was ${percent(peers.small)} and ${percent(peers.pacs)}.`);
  if (raised && corporate.dollars === 0) found.push(`${seat.holder} took no money from corporations’ own PACs.`);
  else if (raised && corporate.dollars > peers.corporate * 1.4) found.push(`${seat.holder} took ${fmtDollars(corporate.dollars)} from ${fmtCount(corporate.pacs)} corporations’ own PACs, against ${fmtDollars(peers.corporate)} for ${middle}.`);
  if (aipac.since >= 100_000) found.push(`AIPAC’s PAC has sent ${seat.holder} ${fmtDollars(aipac.since)} since December ${since}, most of it given through it by donors.`);
  return found;
}
