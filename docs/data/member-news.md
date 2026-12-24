# Democrats in the news

Written 2026-12-24. Pages: `/in-the-news`, the "What papers wrote" section of a seat page, the brief, and "Your seats", which lists the headlines since the reader's last visit. It feeds no score.

## Where it comes from

The [GDELT Project](https://www.gdeltproject.org/)'s Global Article List: one file for most minutes, at `https://storage.googleapis.com/data.gdeltproject.org/gdeltv3/gal/YYYYMMDDHHMM00.gal.json.gz`, with the date, link, paper, headline and one line of summary of each article GDELT found. A day is about 190 files, 130 MB and 130,000 English articles. A minute without a file answers 404, which is normal. GDELT lets anybody use it for anything, as long as the use cites and links the project.

The list is a sample. It has few small papers, none that keep programs out, and nothing of a story beyond its first line. So the pages never say that nobody wrote about somebody.

## What is kept

`src/rapid-acquisition/member-news.json`, written by `scripts/build-member-news.ts`:

| Field | What it says |
|---|---|
| `from`, `through` | First and last day read. Weeks run Monday to Sunday |
| `weeks` | The Monday of each week, up to 53 |
| `counts` | For each person, the stories in each week. Every story counts, also those not kept below |
| `stories` | One row per event: `d` first day, `t` headline, `u` link, `o` paper, `n` papers that ran it, `w` people in the headline, `m` people in the summary only, `f` people on the receiving end, `s` subjects |

A person's key is their state and name (`NY/alexandria-ocasio-cortez`), so the stories follow somebody who moves to another seat. `src/lib/news-roster.ts` decides who is in it: every Democrat who holds a seat on this site or won one in Congress or a governorship in November 2026, and independents in Congress. New state legislators join when the site has their new roster. Two legislators of one state with the same name are left out. Where a member of Congress shares a name with a legislator of the same state, papers mean the member of Congress.

For each person the file keeps the 15 newest stories, the 6 that the most papers ran, the 6 newest that put them on the receiving end, and the 6 newest on each of five subjects (leaving, the left, Israel, money, elections). Every story of the last four days stays until the next run, which may add papers to it. Nothing older than 184 days stays.

## The rules

They are in `src/rapid-acquisition/member-news.ts`, with examples in its test.

1. **Name.** The full name in capitals, or a title and a family name that only one member of Congress has. Members of Congress and governors are also found by the usual short names (Chuck for Charles). When a summary gives the full name, a family name by itself or initials (AOC) count as a name in the headline, unless eight people here have that family name or the story also names another of them.
2. **Proof that it is them.** A title beside the name, or their state and a word about politics. For Congress and governors a word about politics is enough, unless eight people here have the family name. Legislators need the title, or the state and a word like "lawmaker". A legislator's name after "former" or "U.S." does not count.
3. **One event, one row.** Two headlines are one event when they name the same person within four days and share half the words of the shorter one, and at least three. A headline or link that comes back later is not counted again. The row shows the headline most papers printed, of those that name somebody.
4. **Subjects.** Lists of words. A row gets a subject when a third of its articles use one.
5. **Criticized, sued or investigated.** The headline alone has to put the name on the receiving end: "X slams Rep. Y" counts for Y. Half of the articles about the event have to do so. It does not say whether the criticism was fair.
6. **Papers left out.** Sites that copy other papers, press releases, sites that argue for a side (`COPIES` and `PARTISAN`), governments' own sites, and `unreliable-sites.json`: the sites Wikipedia's editors rate as generally unreliable, from revision 1392488290 of their [list](https://en.wikipedia.org/wiki/Wikipedia:Reliable_sources/Perennial_sources).

## How good it is

Checked by hand on 2026-12-24, on the 28 weeks to 2026-12-20:

- **Names.** Of 55 stories where only a word about politics and a full name placed somebody whose family name others here share, 53 were about the right person. One was a Republican candidate and one a comedian with a member's name. These are the hardest matches, and about one in twenty.
- **Short names in a headline.** Of about 170 headlines with only a family name, picked to include names that are also words (Case, Golden, Sand), one was about something else: a charity called Golden Rule.
- **Criticized, sued or investigated.** All 41 rows about legislators were right. Of 161 about members of Congress and governors, about 10 were wrong: headlines where the member was the one talking, or was only mentioned.
- **What the list misses** we cannot say. Several states' largest papers are not in it.

## Running it

- `npx tsx scripts/build-member-news.ts` adds the weeks that ended since the last run, about two minutes each. The weekly workflow does this.
- `--weeks 28` starts over with that many weeks: about 25 GB to download, which is not kept. It trims the list after each week, so the result is the same as 28 weekly runs.
- `--report FILE` writes the new rows with an `f` as Markdown.
- `--cache DIR` reads `DIR/YYYYMMDD.gz` where it exists: that day's files, one after the other.

Before you merge a week, read its rows with an `f`; the weekly pull request lists them. Delete the line of any story that names the wrong person or gets the tag wrong. The script never goes back to a week it has read, so a deleted line stays deleted; the week's count stays one too high.
