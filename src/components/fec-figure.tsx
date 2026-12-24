/** A figure that opens the campaign's own page at the FEC, where a reader can check it. */
export function FecFigure({ page, children }: { page: string | null; children: string }) {
  return page === null ? <>{children}</> : <a className="fec-figure" href={page} aria-label={`${children}, the campaign’s page at the FEC`}>{children}</a>;
}
