import Link from "next/link";

import { fmtCount } from "@/components/presentational";
import { fmtDay } from "@/lib/dates";
import { NEWS_FROM, NEWS_THROUGH, NEWS_TOPICS, NEWS_WEEKS, newsDigest, newsForSeat, newsMiddle, newsQuerySearch, storiesAbout, type NewsMember } from "@/lib/member-news";
import type { SeatFacts } from "@/lib/seat-facts";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";
import type { NewsStory } from "@/rapid-acquisition/member-news";

const seatHref = ({ seat }: NewsMember): string => `/priorities/${encodeURIComponent(seat.id)}`;
/** "latimes.com and 115 more". */
export const papersWords = ({ o, n }: Pick<NewsStory, "o" | "n">): string => n > 2 ? `${o} and ${fmtCount(n - 1)} more` : n === 2 ? `${o} and one more` : o;

/** Headlines as their papers printed them, each with a link to the paper. `who` adds the members a story names. */
export function HeadlineList({ stories, who }: { stories: readonly NewsStory[]; who?: (story: NewsStory) => readonly NewsMember[] }) {
  return (
    <ul className="headline-list">
      {stories.map((story) => {
        const people = who?.(story) ?? [], tags = (story.s ?? []).map((one) => NEWS_TOPICS[one]);
        return (
          <li key={story.u}>
            <p className="headline-when">{fmtDay(story.d)} · {papersWords(story)}</p>
            <p className="headline-title"><a href={story.u} rel="nofollow">{story.t}</a></p>
            {(people.length > 0 || tags.length > 0) && <p className="headline-who">{people.slice(0, 4).map((one, at) => <span key={one.key}>{at > 0 && ", "}<Link prefetch={false} href={seatHref(one)}>{one.name}</Link> ({one.seat.label})</span>)}{people.length > 4 && ` and ${people.length - 4} more`}{people.length > 0 && tags.length > 0 && " · "}{tags.join(", ")}</p>}
          </li>
        );
      })}
    </ul>
  );
}

const PEERS = { house: "House Democrat", senate: "Democratic senator", governor: "Democratic governor", legislature: "" } as const;
const stories = (count: number): string => count === 0 ? "no story" : count === 1 ? "one story" : `${fmtCount(count)} stories`;
/** "43 stories in the 13 weeks to December 20, 2026 name Jane Doe, and 12 in the 13 weeks before. The middle House Democrat had 12." */
export function newsWords({ name, recent, before, office, elect }: NewsMember): string {
  const { middle, some, of } = newsMiddle(office), peers = office === "legislature" ? `${fmtCount(some)} of the ${fmtCount(of)} Democratic legislators here were in at least one.` : `The middle ${PEERS[office]} was in ${fmtCount(middle)}.`;
  return `${stories(recent).replace(/^./, (letter) => letter.toUpperCase())} on the list ${recent === 1 || recent === 0 ? "names" : "name"} ${name}${elect ? ", who won the seat in November," : ""} in the ${NEWS_WEEKS} weeks to ${fmtDay(NEWS_THROUGH)}. In the ${NEWS_WEEKS} weeks before, ${stories(before)} did. ${peers}`;
}
function MemberHeadlines({ one, most, links }: { one: NewsMember; most: number; links: boolean }) {
  const { newest, widest, fire } = newsDigest(one.key, most, links ? 3 : 2), all = storiesAbout(one.key).length;
  return (
    <>
      <p className="seat-say">{newsWords(one)}</p>
      {newest.length > 0 && <><h3>Newest headlines about {one.name}</h3><HeadlineList stories={newest} /></>}
      {fire.length > 0 && <><h3>Earlier: {NEWS_TOPICS.fire.toLowerCase()}</h3><HeadlineList stories={fire} /></>}
      {widest.length > 0 && <><h3>Earlier, in the most papers</h3><HeadlineList stories={widest} /></>}
      {links && all > 0 && <p><Link prefetch={false} href={`/in-the-news${newsQuerySearch({ name: one.name, state: one.seat.stateCode })}#list`}>Every story on file about {one.name}</Link></p>}
    </>
  );
}
/** Whether there is anybody here the list follows: Democrats, and independents who sit with them in Congress. */
export const hasNews = (seat: SeatFacts): boolean => newsForSeat(seat).length > 0;
export function SeatHeadlines({ seat, most = 5, links = true }: { seat: SeatFacts; most?: number; links?: boolean }) {
  return (
    <div className="seat-news">
      {newsForSeat(seat).map((one) => <MemberHeadlines key={one.key} one={one} most={most} links={links} />)}
      <p className="seat-note">From GDELT’s list of news articles, which holds a headline and one line of each story and misses many papers, above all small ones. A program picks the stories since {fmtDay(NEWS_FROM)} by name and makes mistakes. {links ? <Link prefetch={false} href="/in-the-news#reading">How it picks them</Link> : `Read a story before you rely on it, and search the papers in ${US_STATE_NAMES[seat.stateCode]} yourself.`}</p>
    </div>
  );
}
