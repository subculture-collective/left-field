/** "April 6, 2027", from an ISO day. */
export const fmtDay = (date: string): string => new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
