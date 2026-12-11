#!/usr/bin/env python3
"""Compare the frozen pre-election Priority Index (v1.17) with certified 2026 state-legislative generals.

    python3 -I scripts/assess-state-legislative-general-2026.py [--states TX,MO] [--out metrics.json]

--states limits every figure to those states.

Reads, from this checkout:
- data/metadata/priority-index-pre-election-2026-v1.json (the frozen v1.17 rows, for rank);
- data/metadata/state-legislative-general-results-v1.json (certified returns, all cycles);
- the v1.17 state-legislative projection, from Git at the commit that published v1.17 (ca42977), for each
  seat's baseline contest, own-race margin and score components.

A seat counts when it was scored in v1.17, its state has certified 2026 returns retained, and exactly one
2026 general contest exists for its district and position. Winners are those the contest's `winners` names (a
ranked-choice tabulation or a runoff), else the top `seats` candidates of the certified count; a contest is
left out when a write-in line reaches the winning places, when the last winning place is tied, or (Georgia)
when the leader is at or under 50% and no runoff winner is retained. Single-seat contests carry the analysis;
multi-member contests (ND, SD, VT) are counted but left out of the rates.
"""
import bisect
import collections
import json
import math
import statistics
import subprocess
import sys
from pathlib import Path

V117_COMMIT = "ca42977"
ROOT = Path(__file__).resolve().parent.parent
PROJECTION = "data/metadata/state-legislative-score-v01-projection-v1.json"


def load():
    v117 = json.loads(subprocess.run(["git", "show", f"{V117_COMMIT}:{PROJECTION}"], cwd=ROOT, check=True, capture_output=True).stdout)
    snapshot = json.loads((ROOT / "data/metadata/priority-index-pre-election-2026-v1.json").read_text())
    general = json.loads((ROOT / "data/metadata/state-legislative-general-results-v1.json").read_text())
    return v117, snapshot, general


def winners(contest):
    if contest.get("winners"):
        return [c for c in contest["candidates"] if c["name"] in contest["winners"]], None
    candidates = sorted(contest["candidates"], key=lambda c: -c["votes"])
    k = contest["seats"] or 1
    top = candidates[:k]
    if any(c["writeIn"] for c in top):
        return None, "write_in_in_winning_places"
    if len(candidates) > k and candidates[k - 1]["votes"] == candidates[k]["votes"]:
        return None, "tie"
    if contest["stateCode"] == "GA" and k == 1 and len(candidates) > 1 and top[0]["votes"] / contest["totalVotes"] <= 0.5:
        return None, "georgia_runoff"
    return top, None


def join(v117, snapshot, general):
    rank = {row["seatId"]: row["rank"] for row in snapshot["rows"]}
    by_id = {c["contestId"]: c for c in general["contests"]}
    key = lambda c: (c["stateCode"], c["chamber"], c["districtKey"], c["position"] or "")
    current = collections.defaultdict(list)
    for c in general["contests"]:
        if c["electionDate"] == "2026-11-03" and c["electionKind"] == "general":
            current[key(c)].append(c)
    states = {k[0] for k in current}
    seats, skipped = [], collections.Counter()
    for row in v117["rows"]:
        if row["status"] != "scored" or row["stateCode"] not in states:
            continue
        base = by_id[row["baselineContestId"]]
        found = current.get(key(base), [])
        if len(found) != 1:
            skipped["no_2026_contest" if not found else "several_2026_contests"] += 1
            continue
        contest = found[0]
        top, why = winners(contest)
        if top is None:
            skipped[why] += 1
            continue
        seats.append(dict(
            seatId=row["seatId"], label=row["seatLabel"], state=row["stateCode"], holder=row["holderName"], caucus=row["caucus"],
            score=row["score"], rank=rank[row["seatId"]], competitiveness=row["competitiveness"],
            baseMargin=row["ownRaceDemocraticMargin"], baseYear=row["baselineCycleYear"], baseDem=base["democraticVotes"], baseRep=base["republicanVotes"],
            seats=contest["seats"] or 1, margin=contest["democraticMarginPercentagePoints"], dem=contest["democraticVotes"], rep=contest["republicanVotes"],
            winner=top[0]["party"], winners=[c["party"] for c in top],
        ))
    return seats, skipped, sorted(states)


def auc(pos, neg):
    """Probability that a random positive outranks a random negative (ties count half)."""
    if not pos or not neg:
        return None
    ordered = sorted(neg)
    wins = sum(bisect.bisect_left(ordered, p) + 0.5 * (bisect.bisect_right(ordered, p) - bisect.bisect_left(ordered, p)) for p in pos)
    return wins / (len(pos) * len(neg))


def within_state_auc(rows, value, label):
    num = den = 0.0
    groups = collections.defaultdict(list)
    for r in rows:
        groups[r["state"]].append(r)
    for group in groups.values():
        pos = [value(r) for r in group if label(r)]
        neg = [value(r) for r in group if not label(r)]
        a = auc(pos, neg)
        if a is not None:
            num += a * len(pos) * len(neg)
            den += len(pos) * len(neg)
    return num / den if den else None


def spearman(xs, ys):
    def ranks(values):
        order = sorted(range(len(values)), key=lambda i: values[i])
        out, i = [0.0] * len(values), 0
        while i < len(order):
            j = i
            while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
                j += 1
            for k in range(i, j + 1):
                out[order[k]] = (i + j) / 2
            i = j + 1
        return out
    a, b = ranks(xs), ranks(ys)
    ma, mb = statistics.mean(a), statistics.mean(b)
    return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))


def fisher_two_sided(a, b, c, d):
    n, row, col = a + b + c + d, a + b, a + c
    p = lambda x: math.comb(row, x) * math.comb(n - row, col - x) / math.comb(n, col)
    observed = p(a)
    return sum(p(x) for x in range(max(0, col - (n - row)), min(row, col) + 1) if p(x) <= observed * (1 + 1e-9))


def band(score):
    return "70+" if score >= 70 else "50-69.9" if score >= 50 else "under 50"


def margin_bin(s):
    m = s["baseMargin"]
    if s["baseDem"] == 0:
        return "no Democrat on the baseline ballot"
    for limit, name in ((-50, "R+50 or more"), (-25, "R+25 to R+50"), (-15, "R+15 to R+25"), (-10, "R+10 to R+15"), (-5, "R+5 to R+10"), (0, "R+0 to R+5")):
        if m < limit:
            return name
    return "Democrat led the baseline"


def assess(seats):
    single = [s for s in seats if s["seats"] == 1]
    rep = [s for s in single if s["caucus"] == "Republican"]
    dem = [s for s in single if s["caucus"] == "Democratic"]
    flipped = lambda s: s["winner"] == "Democratic"
    out = {"seats": len(seats), "singleSeat": len(single), "multiMember": len(seats) - len(single),
           "republicanHeld": len(rep), "flippedToDemocrat": sum(map(flipped, rep)), "republicanLostToOther": sum(1 for s in rep if s["winner"] not in ("Democratic", "Republican")),
           "democraticHeld": len(dem), "democraticLost": sum(1 for s in dem if s["winner"] != "Democratic")}

    bands = collections.defaultdict(lambda: [0, 0, 0])
    for s in rep:
        bands[band(s["score"])][0] += 1
        bands[band(s["score"])][1] += flipped(s)
        bands[band(s["score"])][2] += s["dem"] == 0
    out["republicanBands"] = {k: {"seats": n, "flipped": f, "noDemocratOn2026Ballot": nd} for k, (n, f, nd) in bands.items()}
    a = sum(1 for s in rep if s["score"] >= 70 and flipped(s)); b = sum(1 for s in rep if s["score"] >= 70) - a
    c = sum(1 for s in rep if s["score"] < 70 and flipped(s)); d = sum(1 for s in rep if s["score"] < 70) - c
    out["fisher70VersusRest"] = fisher_two_sided(a, b, c, d)

    ordered = sorted(rep, key=lambda s: -s["score"])
    total = out["flippedToDemocrat"]
    out["topK"] = [{"k": k, "flipped": sum(map(flipped, ordered[:k])), "shareOfAllFlips": round(sum(map(flipped, ordered[:k])) / total, 3)} for k in (50, 100, 200, 400) if k <= len(ordered)]
    out["deciles"] = []
    for i in range(10):
        chunk = ordered[i * len(ordered) // 10:(i + 1) * len(ordered) // 10]
        out["deciles"].append({"decile": i + 1, "seats": len(chunk), "flipped": sum(map(flipped, chunk)), "scoreRange": [min(s["score"] for s in chunk), max(s["score"] for s in chunk)]})

    measures = {"score": lambda s: s["score"], "baseline margin": lambda s: s["baseMargin"], "competitiveness": lambda s: s["competitiveness"], "cross-chamber rank": lambda s: -s["rank"]}
    out["auc"] = {name: {"pooled": round(auc([f(s) for s in rep if flipped(s)], [f(s) for s in rep if not flipped(s)]), 3), "withinState": round(within_state_auc(rep, f, flipped), 3)} for name, f in measures.items()}

    contested = [s for s in rep if s["dem"] > 0 and s["rep"] > 0]
    out["spearmanWith2026Margin"] = {"seats": len(contested), "score": round(spearman([s["score"] for s in contested], [s["margin"] for s in contested]), 3), "baseline margin": round(spearman([s["baseMargin"] for s in contested], [s["margin"] for s in contested]), 3)}

    bins = collections.defaultdict(lambda: {"seats": 0, "flipped": 0, "scores": [], "swings": []})
    for s in rep:
        entry = bins[margin_bin(s)]
        entry["seats"] += 1
        entry["flipped"] += flipped(s)
        entry["scores"].append(s["score"])
        if s["baseDem"] > 0 and s["baseRep"] > 0 and s["dem"] > 0 and s["rep"] > 0:
            entry["swings"].append(s["margin"] - s["baseMargin"])
    out["byBaselineMargin"] = {k: {"seats": v["seats"], "flipped": v["flipped"], "meanScore": round(statistics.mean(v["scores"]), 1), "medianSwing": round(statistics.median(v["swings"]), 1) if v["swings"] else None} for k, v in bins.items()}
    no_dem = [s for s in rep if s["baseDem"] == 0]
    out["noDemocratOnBaseline"] = {"seats": len(no_dem), "democratOn2026Ballot": sum(1 for s in no_dem if s["dem"] > 0), "flipped": sum(map(flipped, no_dem))}

    both = [s for s in single if s["baseDem"] > 0 and s["baseRep"] > 0 and s["dem"] > 0 and s["rep"] > 0]
    swing = [s["margin"] - s["baseMargin"] for s in both]
    out["swing"] = {"seats": len(both), "median": round(statistics.median(swing), 1), "mean": round(statistics.mean(swing), 1), "sd": round(statistics.pstdev(swing), 1)}
    states = collections.defaultdict(list)
    for s in both:
        states[s["state"]].append(s["margin"] - s["baseMargin"])
    out["swingByState"] = {k: {"seats": len(v), "median": round(statistics.median(v), 1)} for k, v in sorted(states.items(), key=lambda kv: -statistics.median(kv[1]))}
    eligible = [s for s in rep if s["baseDem"] > 0]
    for shift in (0, 5, 10, out["swing"]["median"], 15):
        called = [s for s in eligible if s["baseMargin"] + shift > 0]
        out.setdefault("uniformSwingRule", []).append({"shift": shift, "called": len(called), "correct": sum(map(flipped, called)), "flipsAmongEligible": sum(map(flipped, eligible))})

    out["lowestScoredFlips"] = [{"seat": s["label"], "score": s["score"], "baselineMargin": s["baseMargin"], "margin2026": s["margin"]} for s in sorted([s for s in rep if flipped(s)], key=lambda s: s["score"])[:10]]
    out["highestScoredHolds"] = [{"seat": s["label"], "score": s["score"], "baselineMargin": s["baseMargin"], "margin2026": s["margin"], "winner": s["winner"]} for s in ordered if not flipped(s)][:10]
    dem_bands = collections.defaultdict(lambda: [0, 0])
    for s in dem:
        dem_bands[band(s["score"])][0] += 1
        dem_bands[band(s["score"])][1] += s["winner"] != "Democratic"
    out["democraticBands"] = {k: {"seats": n, "lost": l} for k, (n, l) in dem_bands.items()}
    out["democraticLosses"] = [{"seat": s["label"], "score": s["score"], "baselineMargin": s["baseMargin"], "margin2026": s["margin"], "winner": s["winner"]} for s in dem if s["winner"] != "Democratic"]
    return out


def main():
    v117, snapshot, general = load()
    if "--states" in sys.argv:
        only = set(sys.argv[sys.argv.index("--states") + 1].split(","))
        v117 = {**v117, "rows": [row for row in v117["rows"] if row["stateCode"] in only]}
        general = {**general, "contests": [c for c in general["contests"] if c["stateCode"] in only]}
    seats, skipped, states = join(v117, snapshot, general)
    result = {"v117Commit": V117_COMMIT, "generalResultsPackageSha256": general["packageSha256"], "snapshotPackageSha256": snapshot["packageSha256"],
              "states": states, "skipped": dict(skipped), **assess(seats)}
    text = json.dumps(result, indent=1)
    if "--out" in sys.argv:
        Path(sys.argv[sys.argv.index("--out") + 1]).write_text(text + "\n")
    print(text)


if __name__ == "__main__":
    main()
