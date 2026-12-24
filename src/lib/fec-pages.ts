/** A campaign's totals for the two years up to an election, on the FEC's own site. Null for someone who never registered there. */
export const fecCandidatePage = (candidate: string, year: number): string | null => !/^[HS]\d[A-Z]{2}\d{5}$/.test(candidate) ? null : `https://www.fec.gov/data/candidate/${candidate}/?cycle=${year}&election_full=false`;
export const AIPAC_PAC_PAGE = "https://www.fec.gov/data/committee/C00797670/";
