#!/usr/bin/env python3
"""Compare the frozen pre-election Priority Index (v1.17) with the 2026 primaries of Democratic-held seats.

    python3 -I scripts/assess-democratic-primaries-2026.py [--out metrics.json]

Reads, from this checkout:
- data/metadata/seat-outcome-ledger-v1.json (each seat's v1.17 score and route, and its 2026 primary status
  and contest id);
- data/metadata/state-primary-results-2026-v1.json (the retained 2026 primary counts);
- the v1.17 state-legislative projection and roster, from Git at commit ca42977, for each seat's own-race margin,
  blue baseline, primary feasibility and the cycle of the primary that feasibility was read from;
- data/metadata/primary-loss-endorsements-2026-v1.json, the public endorsements of each loss's winner and holder by
  the six listed organizations (`endorsements` in the output counts them; it never changes a score).

A seat counts when it was scored on a Democratic-held route (deep_blue, aipac_supported_blue,
democratic_incumbent_primary) and the ledger settles its holder's 2026 primary as won or lost. Three outcomes are
tested: the holder lost; the primary was contested (two or more ballot-named candidates in the holder's
Democratic primary); and, in contested single-seat partisan primaries, the holder's share of the vote. Top-two,
top-four and all-party primaries are left out of the contested and vote-share tests, because their fields mix
parties. The holder is found in the count by family name; a seat whose holder cannot be found, or matches more
than one line, is left out of the vote-share test.

State-legislative primary feasibility is 100 minus the holder's share in the latest retained Democratic primary.
Where that primary is the 2026 one (GA, KY, NC and OH catalogs), the v1.17 score already contains the outcome
tested here, so the feasibility tests report those seats separately.
"""
import collections
import json
import re
import statistics
import subprocess
import sys
import unicodedata
from pathlib import Path

V117_COMMIT = "ca42977"
ROOT = Path(__file__).resolve().parent.parent
PROJECTION = "data/metadata/state-legislative-score-v01-projection-v1.json"
ROSTER = "data/metadata/state-legislative-roster-v1.json"
DEMOCRATIC_ROUTES = {"deep_blue", "aipac_supported_blue", "democratic_incumbent_primary"}
FEDERAL = {"house", "senate", "governor"}
SUFFIXES = {"jr", "sr", "ii", "iii", "iv", "v"}


def load():
    ledger = json.loads((ROOT / "data/metadata/seat-outcome-ledger-v1.json").read_text())
    primaries = json.loads((ROOT / "data/metadata/state-primary-results-2026-v1.json").read_text())
    show = lambda path: json.loads(subprocess.run(["git", "show", f"{V117_COMMIT}:{path}"], cwd=ROOT, check=True, capture_output=True).stdout)
    v117 = show(PROJECTION)
    cycles = {r["seatId"]: r["primaryEvidence"]["cycleYear"] for r in show(ROSTER)["rows"] if r["primaryEvidence"]["status"] == "matched"}
    return ledger, primaries, v117, cycles


def tokens(name):
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return [t for t in re.split(r"[^a-z]+", plain) if t and t not in SUFFIXES]


def family(name):
    """Last token of the holder's name, or the token before the comma in "LAST, First"."""
    if "," in name:
        head = tokens(name.split(",")[0])
        return head[-1] if head else None
    parts = tokens(name)
    return parts[-1] if parts else None


def holder_line(holder, candidates):
    surname = family(holder)
    found = [c for c in candidates if surname and surname in tokens(c["name"])]
    return found[0] if len(found) == 1 else None


def auc(values, outcomes):
    """Chance that a random positive case outranks a random negative one; ties count half."""
    pos = [v for v, o in zip(values, outcomes) if o]
    neg = [v for v, o in zip(values, outcomes) if not o]
    if not pos or not neg:
        return None
    wins = sum((p > n) + 0.5 * (p == n) for p in pos for n in neg)
    return round(wins / (len(pos) * len(neg)), 3)


def spearman(xs, ys):
    def ranks(values):
        order = sorted(range(len(values)), key=lambda i: values[i])
        out = [0.0] * len(values)
        i = 0
        while i < len(order):
            j = i
            while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
                j += 1
            for k in range(i, j + 1):
                out[order[k]] = (i + j) / 2
            i = j + 1
        return out
    rx, ry = ranks(xs), ranks(ys)
    mx, my = statistics.fmean(rx), statistics.fmean(ry)
    cov = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    var = (sum((a - mx) ** 2 for a in rx) * sum((b - my) ** 2 for b in ry)) ** 0.5
    return round(cov / var, 3) if var else None


def band(score):
    return "70+" if score >= 70 else "50-69.9" if score >= 50 else "under 50"


def join(ledger, primaries, v117, cycles):
    contests = {c["contestId"]: c for c in primaries["contests"]}
    components = {r["seatId"]: r for r in v117["rows"] if r["status"] == "scored"}
    seats = []
    for row in ledger["rows"]:
        if row["route"] not in DEMOCRATIC_ROUTES or row["scoreStatus"] != "scored":
            continue
        status = row["primary"]["status"]
        if status not in ("won", "lost"):
            continue
        contest = contests.get(row["primary"]["contestId"])
        partisan = bool(contest) and contest["system"] == "partisan" and contest["party"] == "Democratic" and (contest["seats"] or 1) == 1
        named = [c for c in contest["candidates"] if not c["writeIn"]] if contest else []
        share = None
        if partisan and len(named) >= 2:
            line = holder_line(row["holderName"], contest["candidates"])
            total = sum(c["votes"] for c in contest["candidates"])
            if line and total:
                share = 100 * line["votes"] / total
        part = components.get(row["seatId"], {})
        seats.append(dict(
            seatId=row["seatId"], label=row["seatLabel"], state=row["stateCode"], holder=row["holderName"],
            group="federal" if row["chamber"] in FEDERAL else "state_legislative", route=row["route"],
            score=row["score"], rank=row["rank"], lost=status == "lost", partisan=partisan,
            contested=len(named) >= 2 if partisan else None, holderShare=share,
            margin=part.get("ownRaceDemocraticMargin"), blueBaseline=part.get("blueBaseline"),
            feasibility=part.get("primaryFeasibility"), feasibilityStatus=part.get("primaryEvidenceStatus"),
            feasibilityCycle=cycles.get(row["seatId"]) if part.get("primaryFeasibility") is not None else None,
        ))
    return seats


def leaked(seat):
    return seat["feasibilityCycle"] == 2026


def summarize(seats):
    fair = [s for s in seats if not leaked(s)]
    out = {"seats": len(seats), "leakedExcluded": dict(settled=sum(map(leaked, seats)), lost=sum(s["lost"] for s in seats if leaked(s))), "groups": {}}
    for group in ("federal", "state_legislative", "all"):
        rows = [s for s in fair if group == "all" or s["group"] == group]
        bands = {}
        for b in ("70+", "50-69.9", "under 50"):
            inner = [s for s in rows if band(s["score"]) == b]
            partisan = [s for s in inner if s["partisan"]]
            shares = [s["holderShare"] for s in inner if s["holderShare"] is not None]
            bands[b] = dict(
                settled=len(inner), lost=sum(s["lost"] for s in inner),
                partisan=len(partisan), contested=sum(bool(s["contested"]) for s in partisan),
                contestedWithShare=len(shares), medianHolderShare=round(statistics.median(shares), 1) if shares else None,
                holderUnder60=sum(v < 60 for v in shares),
            )
        partisan = [s for s in rows if s["partisan"]]
        shared = [s for s in rows if s["holderShare"] is not None]
        measures = {"score": lambda s: s["score"]}
        if group == "state_legislative":
            measures["safeMargin"] = lambda s: s["margin"] if s["margin"] is not None else None
        tests = {}
        for name, get in measures.items():
            lost = [(get(s), s["lost"]) for s in rows if get(s) is not None]
            con = [(get(s), s["contested"]) for s in partisan if get(s) is not None]
            sh = [(get(s), s["holderShare"]) for s in shared if get(s) is not None]
            tests[name] = dict(
                aucLost=auc(*zip(*lost)) if lost else None,
                aucContested=auc(*zip(*con)) if con else None,
                spearmanHolderShare=spearman(*map(list, zip(*sh))) if len(sh) > 2 else None,
            )
        out["groups"][group] = dict(
            settled=len(rows), lost=sum(s["lost"] for s in rows), partisan=len(partisan),
            contested=sum(bool(s["contested"]) for s in partisan), withHolderShare=len(shared), bands=bands, tests=tests,
        )
    sl = [s for s in seats if s["group"] == "state_legislative"]
    ceiling = {}
    for name, test in (("86 (ceiling)", lambda v: v >= 86), ("70-85.9", lambda v: 70 <= v < 86), ("50-69.9", lambda v: 50 <= v < 70), ("under 50", lambda v: v < 50)):
        inner = [x for x in sl if not leaked(x) and test(x["score"])]
        partisan = [x for x in inner if x["partisan"]]
        shares = [x["holderShare"] for x in inner if x["holderShare"] is not None]
        ceiling[name] = dict(settled=len(inner), lost=sum(x["lost"] for x in inner), partisan=len(partisan),
                             contested=sum(bool(x["contested"]) for x in partisan),
                             medianHolderShare=round(statistics.median(shares), 1) if shares else None)
    out["stateLegislativeByScore"] = ceiling
    by_evidence = collections.defaultdict(list)
    for s in sl:
        if s["feasibility"] is None:
            by_evidence["without feasibility"].append(s)
        else:
            by_evidence["feasibility from the 2026 primary" if s["feasibilityCycle"] == 2026 else "feasibility from a 2022 or 2024 primary"].append(s)
    out["stateLegislativeByFeasibility"] = {
        k: dict(settled=len(v), lost=sum(s["lost"] for s in v),
                aucLostScore=auc([s["score"] for s in v], [s["lost"] for s in v]),
                aucLostMargin=auc([s["margin"] for s in v if s["margin"] is not None], [s["lost"] for s in v if s["margin"] is not None]),
                aucLostFeasibility=auc([s["feasibility"] for s in v if s["feasibility"] is not None], [s["lost"] for s in v if s["feasibility"] is not None]))
        for k, v in sorted(by_evidence.items())
    }
    out["losses"] = sorted(
        ({k: s[k] for k in ("label", "holder", "route", "score", "rank", "holderShare")} for s in seats if s["lost"]),
        key=lambda s: -s["score"],
    )
    out["endorsements"] = endorsements(seats)
    return out


def endorsements(seats):
    """Counts, for the losses, those whose winner or holder a listed organization endorsed or listed."""
    package = json.loads((ROOT / "data/metadata/primary-loss-endorsements-2026-v1.json").read_text())
    kinds = collections.defaultdict(set)
    for r in package["endorsements"]:
        kinds[(r["seatId"], r["role"])].add(r["kind"])
    losses = [s for s in seats if s["lost"]]
    assert {s["seatId"] for s in losses} == {p["seatId"] for p in package["people"]}, "package and ledger disagree on the losses"
    count = lambda rows: dict(
        losses=len(rows),
        winnerEndorsed=sum("endorsed" in kinds[(s["seatId"], "winner")] for s in rows),
        winnerListedOnly=sum(kinds[(s["seatId"], "winner")] == {"listed"} for s in rows),
        holderEndorsedOrListed=sum(bool(kinds[(s["seatId"], "holder")]) for s in rows),
    )
    groups = {}
    for group in ("federal", "state_legislative", "all"):
        rows = [s for s in losses if group == "all" or s["group"] == group]
        groups[group] = dict(count(rows), bands={b: count([s for s in rows if band(s["score"]) == b]) for b in ("70+", "50-69.9", "under 50")})
    return dict(packageSha256=package["packageSha256"], organizations=package["organizations"], groups=groups)


def main():
    ledger, primaries, v117, cycles = load()
    seats = join(ledger, primaries, v117, cycles)
    result = dict(v117Commit=V117_COMMIT, ledgerPackageSha256=ledger["packageSha256"], ledgerObservedAt=ledger["observedAt"],
                  primaryPackageSha256=primaries["packageSha256"], **summarize(seats))
    text = json.dumps(result, indent=1)
    if "--out" in sys.argv:
        Path(sys.argv[sys.argv.index("--out") + 1]).write_text(text + "\n")
    print(text)


if __name__ == "__main__":
    main()
