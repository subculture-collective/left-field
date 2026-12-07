# Does a contested primary predict the next one? December 7

Written 2026-12-07 for issue #67. It tests whether a Democratic legislator who faced a challenger in one primary is more likely to face one, or lose, in their next primary, and whether that tells the score anything the holder's primary share does not. `python3 -I scripts/assess-contested-primary-persistence-2026.py` reproduces every number below from this checkout.

## Short answer

- **A contested primary is followed by another more often.** 36% of holders who were contested faced a challenger next time, against 15% of holders who were unopposed.
- **For losses, it adds nothing.** Holders who were contested lost their next primary 3.0% of the time, against 1.8% for those unopposed, but the holder's share of the vote orders losses better than the contested flag (AUC 0.601 against 0.562), and the flag adds nothing once the share is known (p = 0.14).
- **No component is added.** The flag orders neither contests nor losses better than primary feasibility already does, which is the test the issue set. The Democratic legislative route keeps primary feasibility as its only primary input.

## Data

Primaries come from the ten state catalogs the roster reads (AL, DE, GA, HI, IN, KY, MO, NC, OH, TN) for 2022 and 2024, and from `state-primary-results-2026-v1` for 2026 in those states.

A pair is a Democratic primary winner in one cycle who appears, by name, in the same chamber and district's Democratic primary in the state's next retained cycle: 2022 to 2024, 2024 to 2026, or 2022 to 2026 for four-year seats. Names match on the family name and a compatible first name (equal, a prefix of the other, or an initial). Only single-seat partisan primaries count. A winner absent from the next primary (retired, ran for another office, or moved by redistricting) forms no pair.

- "Contested" means two or more ballot-named candidates.
- "Lost" means not leading the last retained round, which is the runoff where one is retained.
- Feasibility is 100 minus the winner's share of named-candidate votes, and 0 for an unopposed winner. The score already uses it.

### Sources that omit unopposed primaries

The Alabama, Delaware, Kentucky and North Carolina catalogs record no single-candidate Democratic primary. In those states every holder looks contested, and a holder unopposed next time drops out instead of counting as uncontested. The tests therefore use only pairs whose two cycles both come from a source that records unopposed primaries. That leaves 564 of 630 pairs, in Georgia, Hawaii, Indiana, Missouri, Ohio and Tennessee.

| State | Pairs | Contested at first | Unopposed at first |
|---|---|---|---|
| GA | 186 | 60 | 126 |
| HI | 99 | 52 | 47 |
| IN | 73 | 8 | 65 |
| MO | 109 | 21 | 88 |
| OH | 35 | 11 | 24 |
| TN | 62 | 14 | 48 |

## Results

| Next primary | After contested | After unopposed | After contested, holder took 80% or more |
|---|---|---|---|
| Contested | 60 of 166 (36.1%) | 61 of 398 (15.3%) | 12 of 28 (42.9%) |
| Lost | 5 of 166 (3.0%) | 7 of 398 (1.8%) | 0 of 28 |

AUC is the chance that a randomly chosen holder who was contested (or lost) next time ranks above one who was not; 0.5 is chance. The last column asks whether the contested flag still helps once feasibility is in a logistic model (likelihood-ratio test, one degree of freedom).

| Next primary | AUC, contested flag | AUC, feasibility | AUC, feasibility among contested holders | Flag beyond feasibility |
|---|---|---|---|---|
| Contested | 0.628 | 0.624 | 0.455 | p = 0.001 |
| Lost | 0.562 | 0.601 | 0.809 | p = 0.14 |

For losses, feasibility does the work: among holders who were contested, a lower share went with losing next time (AUC 0.809 on 5 losses), and the flag adds nothing.

For contests, the effect is a step, not a slope. Being contested at all raised the chance of another challenger, but among contested holders a narrower share did not raise it further (AUC 0.455). Holders who were contested yet took 80% or more were challenged again as often as the rest. Feasibility is linear in the share, so it misses that step, which is why the flag is significant beside it (p = 0.001). On its own, the flag still orders next-cycle contests no better than feasibility (0.628 against 0.624).

With all 630 pairs, including the four states that omit unopposed primaries, the picture is the same: contested-next AUC 0.641 for the flag against 0.639 for feasibility, and for losses the flag adds nothing (p = 0.47).

## Decision

The issue adds the input only if it orders next-cycle contests or losses better than the holder's primary share. It does neither, so no component is added. The route is meant to rank primary vulnerability, and losses are the outcome that matters most: there the flag is weaker than feasibility.

If the project later wants to predict whether a seat will draw a challenger at all, rather than whether the holder will lose, the step effect above is the evidence to start from. That would be a separate input with its own weight and an owner decision.

## What this does not show

- **Few losses.** 12 losses in 564 pairs. The loss results can change with one more cycle.
- **Six states.** Most pairs come from Georgia, Missouri and Hawaii. States with top-two or top-four primaries are not covered.
- **No margin.** The own-race margin is not in the model. The decision rule compares the flag with primary share, so the margin does not change it.
- **Name linking.** A holder whose ballot name changes beyond a first-name prefix (a new family name, for example) forms no pair.
