import Link from "next/link";

import { fmtDate } from "@/components/presentational";
import { NEWS_KINDS, type NewsItem } from "@/lib/whats-new";

/** The records' own items under one heading a day, or in one run where the space is small. */
export function NewsList({ items, byDay = false }: { items: readonly NewsItem[]; byDay?: boolean }) {
  const row = (item: NewsItem) => (
    <li key={item.id} id={byDay ? item.id : undefined}>
      <span className="news-kind">{NEWS_KINDS[item.kind]}{!byDay && <time dateTime={item.date}>{fmtDate(item.date)}</time>}</span>
      <p><Link prefetch={false} href={item.href}>{item.title}</Link> {item.text}{(item.source || (byDay && item.also)) && <small>{item.source && <a href={item.source.url}>{item.source.label}<span className="sr-only"> on {item.title}</span></a>}{byDay && item.also && <Link prefetch={false} href={item.also.href}>{item.also.label}<span className="sr-only">, {item.title}</span></Link>}</small>}</p>
    </li>
  );
  if (!byDay) return <ul className="news-list">{items.map(row)}</ul>;
  const days = [...new Set(items.map(({ date }) => date))];
  return <>{days.map((day) => <section key={day} className="news-day" aria-labelledby={`day-${day}`}><h3 id={`day-${day}`}>{fmtDate(day)}</h3><ul className="news-list">{items.filter(({ date }) => date === day).map(row)}</ul></section>)}</>;
}
