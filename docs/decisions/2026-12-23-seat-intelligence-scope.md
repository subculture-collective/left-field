# Seat facts and planning tools

**Status:** adopted 2026-12-23. Changes the scope in `PRD.md` sections 1, 3, 4B
and 9, and one invariant in `ARCHITECTURE.md`.

## Context

The site began as a ranking. A rank tells a campaign, union or organizer where
to look first, but not what to do about the seat. The questions that follow are
the same for every seat: who lives here, how did the district vote on the
issues, what did it take to win last time, when is the filing deadline, and what
would a poll need. Public records answer most of them, at district level.

## Decision

Left Field covers two things side by side:

1. **The Priority index.** Unchanged. Its inputs, formula, exclusions and
   release process stay as they are.
2. **Seat facts and planning tools.** The 2024 presidential vote and ballot
   question results by district, Census profiles, member records, filing
   deadlines, a seat finder, a campaign math planner and a poll kit.

The seat finder may filter, sort and export seats by district-level Census
facts and ballot question results. The PRD used to forbid this for any ranked
list. The rule existed to keep demographics out of the ranking, and that part
stands: none of these facts is an input to the score, and choosing a filter
never changes a score or a rank.

## What does not change

- Nothing at voter level: no voter files, no modeled individuals, no turnout or
  persuasion scores, no lookup of individual donors.
- No belief is inferred from a demographic. The site shows what a district
  voted, never what a group is assumed to think.
- A missing figure shows its reason and is never a zero.
- An estimate is labeled as one, with the size of its error where it can be
  measured.
- The score is a research priority, not a forecast or an endorsement.

## Consequences

- Seat facts live in `src/lib/seat-facts.ts` and the packages it reads. They do
  not pass through the priority release, so a corrected fact needs no new model
  version.
- The campaign math and poll kit pages hold plans, and the poll kit reads
  respondents' answers. They run in the browser, send nothing to the server, and
  turn the visit tracker off (`src/components/private-page.tsx`).
- A district estimate of issue support, if one is added, needs a measured error
  from held-out districts before it is shown.
