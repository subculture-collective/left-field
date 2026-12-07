#!/usr/bin/env python3
"""Does a contested Democratic legislative primary predict a contested or lost one next cycle?

    python3 -I scripts/assess-contested-primary-persistence-2026.py [--out metrics.json]

Reads this checkout only: the ten state-legislative primary catalogs the roster
reads (AL, DE, GA, HI, IN, KY, MO, NC, OH, TN) and `state-primary-results-2026-v1`.

A pair is a Democratic primary winner in cycle t who appears again, by name, in
the same chamber and district's Democratic primary in the state's next retained
cycle. "Contested" is two or more ballot-named candidates in a single-seat
partisan Democratic primary. "Lost" is not leading the last retained round.
Feasibility is 100 minus the winner's share of named-candidate votes at t (0
when uncontested), the score's existing primary input. The question is whether
the contested flag carries information feasibility does not.

Some sources leave unopposed primaries off (the Alabama, Delaware, Kentucky and
North Carolina catalogs record no single-candidate Democratic contest). There a
holder can only appear contested, and an unopposed holder next cycle drops out
rather than counting as uncontested, so the tests use only pairs whose two
cycles both come from a source that records unopposed primaries. All pairs are
reported too.
"""
import json
import math
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOGS = {
    "rapid-alabama-state-legislative-primary-results-v1": ("AL", {"DEM"}, "district", "candidates"),
    "rapid-delaware-state-legislative-primary-results-v1": ("DE", {"Democratic Party"}, "district", "candidates"),
    "rapid-georgia-state-legislative-primary-results-v1": ("GA", {"D"}, "district", "candidates"),
    "rapid-hawaii-state-legislative-primary-results-v1": ("HI", {"D"}, "district", "candidates"),
    "rapid-indiana-state-legislative-primary-results-v1": ("IN", {"D"}, "district", "candidates"),
    "rapid-kentucky-state-legislative-primary-results-v1": ("KY", {"Democratic"}, "district", "candidates"),
    "rapid-missouri-state-legislative-primary-results-v1": ("MO", {"Democratic"}, "district", "candidates"),
    "rapid-north-carolina-state-legislative-primary-results-v1": ("NC", {"D"}, "district", "candidates"),
    "rapid-ohio-state-legislative-democratic-primary-results-v1": ("OH", {"DEM"}, "districtCode", "candidates"),
    "rapid-tennessee-state-legislative-primary-results-v1": ("TN", {"D"}, "district", "sourceObservations"),
}
CHAMBER = {"lower": "lower", "upper": "upper", "state_house": "lower", "state_senate": "upper", "state_lower": "lower", "state_upper": "upper"}


def norm(value):
    value = unicodedata.normalize("NFKD", value.lower())
    value = "".join(ch for ch in value if not unicodedata.combining(ch)).replace("'", "").replace("’", "")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z ]", " ", value)).strip()


def tokens(name):
    name = re.sub(r"\((?:I|i)\)|\*", " ", name)
    if "," in name:
        head, tail = name.split(",", 1)
        if not all(re.fullmatch(r"(jr|sr|ii|iii|iv|v)", t) for t in norm(tail).split()):
            name = f"{tail} {head}"
    return [t for t in norm(name).split() if t not in {"jr", "sr", "ii", "iii", "iv", "v"} and len(t) > 0]


def same_person(left, right):
    """Same family name (last token) and a compatible first name: equal, prefix either way, or an initial."""
    a, b = tokens(left), tokens(right)
    if not a or not b or a[-1] != b[-1]:
        return False
    first_a, first_b = a[0], b[0]
    return first_a == first_b or first_a.startswith(first_b) or first_b.startswith(first_a) or any(t in b for t in a[:-1] if len(t) > 2)


def district_key(value):
    value = str(value).strip()
    digits = re.sub(r"^[A-Za-z]+[- ]?0*", "", value) if re.fullmatch(r"[A-Za-z]+[- ]?\d+", value) else value
    return str(int(digits)) if digits.isdigit() else norm(value)


def load_contests():
    """{(state, chamber, district): {cycle: {"first": [(name, votes)], "runoff": [...] or None, "seats": n}}}"""
    lock = {entry["id"]: entry for entry in json.loads((ROOT / "data/source-lock.json").read_text())["entries"]}
    by_seat = defaultdict(dict)
    for catalog_id, (state, labels, district_field, candidate_field) in CATALOGS.items():
        for contest in json.loads((ROOT / lock[catalog_id]["retainedPath"]).read_text())["contests"]:
            if str(contest.get("rawParty")) not in labels:
                continue
            runoff = "runoff" in str(contest["contestId"]).lower() or "runoff" in str(contest.get("rawOfficeTitle", "")).lower()
            rows = contest.get(candidate_field) or []
            if candidate_field == "sourceObservations":
                rows = [row for row in rows if row.get("entryKind") == "source_named_candidate"]
            named = [(str(row.get("sourceName") or row.get("candidateName") or row.get("name") or ""), int(row.get("votes") or row.get("totalVotes") or 0)) for row in rows]
            named = [row for row in named if row[0] and not re.search(r"write[- ]?in|scattering|all others", row[0], re.I)]
            key = (state, CHAMBER[str(contest["chamber"])], district_key(contest.get(district_field, "")))
            cycle = by_seat[key].setdefault(int(contest["cycleYear"]), {"first": None, "runoff": None, "seats": 1, "source": catalog_id})
            cycle["runoff" if runoff else "first"] = named
    # The 2026 layer replaces a catalog's 2026 contests, so every state reads 2026 the same way.
    layer = json.loads((ROOT / "data/metadata/state-primary-results-2026-v1.json").read_text())["contests"]
    states = {state for state, *_ in CATALOGS.values()}
    for contest in layer:
        if contest["stateCode"] not in states or contest["system"] != "partisan" or contest["party"] != "Democratic" or contest["special"]:
            continue
        if contest["office"] not in ("state_lower", "state_upper") or contest["district"] is None:
            continue
        key = (contest["stateCode"], CHAMBER[contest["office"]], district_key(contest["district"]))
        cycle = by_seat[key].get(2026)
        if cycle is None or cycle["source"] != "state-primary-results-2026-v1":
            cycle = by_seat[key][2026] = {"first": None, "runoff": None, "seats": contest["seats"], "source": "state-primary-results-2026-v1"}
        named = [(c["name"], c["votes"]) for c in contest["candidates"] if not c["writeIn"]]
        cycle["runoff" if contest["stage"] == "runoff" else "first"] = named
        cycle["seats"] = contest["seats"]
    return by_seat


def leader(rows):
    return max(rows, key=lambda row: row[1])[0] if rows else None


def auc(scores, labels):
    pos = [s for s, y in zip(scores, labels) if y]
    neg = [s for s, y in zip(scores, labels) if not y]
    if not pos or not neg:
        return None
    wins = sum((p > n) + 0.5 * (p == n) for p in pos for n in neg)
    return round(wins / (len(pos) * len(neg)), 3)


def logistic(xs, ys, iterations=50):
    """Newton-Raphson logistic regression; returns (coefficients, log-likelihood). xs rows exclude the intercept."""
    rows = [[1.0, *x] for x in xs]
    k = len(rows[0])
    beta = [0.0] * k
    for _ in range(iterations):
        grad = [0.0] * k
        hess = [[0.0] * k for _ in range(k)]
        for row, y in zip(rows, ys):
            p = 1 / (1 + math.exp(-sum(b * v for b, v in zip(beta, row))))
            for i in range(k):
                grad[i] += (y - p) * row[i]
                for j in range(k):
                    hess[i][j] += p * (1 - p) * row[i] * row[j]
        step = solve(hess, grad)
        beta = [b + s for b, s in zip(beta, step)]
        if max(abs(s) for s in step) < 1e-9:
            break
    ll = 0.0
    for row, y in zip(rows, ys):
        p = 1 / (1 + math.exp(-sum(b * v for b, v in zip(beta, row))))
        p = min(max(p, 1e-12), 1 - 1e-12)
        ll += y * math.log(p) + (1 - y) * math.log(1 - p)
    return beta, ll


def solve(matrix, vector):
    n = len(vector)
    a = [row[:] + [vector[i]] for i, row in enumerate(matrix)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(a[r][col]))
        a[col], a[pivot] = a[pivot], a[col]
        if abs(a[col][col]) < 1e-12:
            return [0.0] * n
        for r in range(n):
            if r != col:
                factor = a[r][col] / a[col][col]
                a[r] = [x - factor * y for x, y in zip(a[r], a[col])]
    return [a[i][n] / a[i][i] for i in range(n)]


def lr_test(xs_small, xs_large, ys):
    """Likelihood-ratio test for the extra column in xs_large; chi-square with one degree of freedom."""
    _, small = logistic(xs_small, ys)
    beta, large = logistic(xs_large, ys)
    statistic = max(0.0, 2 * (large - small))
    return {"statistic": round(statistic, 3), "p": round(math.erfc(math.sqrt(statistic / 2)), 3), "contestedCoefficient": round(beta[-1], 3)}


def rate(rows, field):
    return {"n": len(rows), field: sum(r[field] for r in rows), "rate": round(sum(r[field] for r in rows) / len(rows), 3) if rows else None}


def records_unopposed(by_seat):
    """(state, cycle) pairs whose source records at least one single-candidate Democratic primary."""
    found = set()
    for (state, _chamber, _district), cycles in by_seat.items():
        for year, cycle in cycles.items():
            if cycle["first"] is not None and len(cycle["first"]) == 1:
                found.add((state, year))
    return found


def main():
    by_seat = load_contests()
    recorded = records_unopposed(by_seat)
    pairs, unlinked = [], Counter()
    for (state, chamber, district), cycles in by_seat.items():
        years = sorted(cycles)
        for t, t2 in zip(years, years[1:]):
            before, after = cycles[t], cycles[t2]
            if before["seats"] != 1 or after["seats"] != 1 or not before["first"] or not after["first"]:
                continue
            winner = leader(before["runoff"] or before["first"])
            if winner is None:
                continue
            line = [row for row in after["first"] if same_person(winner, row[0])]
            if len(line) != 1:
                unlinked[(state, t, t2)] += 1
                continue
            first = before["first"]
            total = sum(v for _, v in first)
            share = next(v for n, v in first if n == winner) / total * 100 if total > 0 and any(n == winner for n, _ in first) else (100.0 if len(first) == 1 else None)
            if share is None:
                continue
            final = after["runoff"] or after["first"]
            lost = not any(same_person(winner, name) for name, votes in final if votes == max(v for _, v in final)) if any(v > 0 for _, v in final) else False
            pairs.append({
                "state": state, "chamber": chamber, "district": district, "from": t, "to": t2, "holder": winner,
                "contested": len(first) >= 2, "feasibility": round(100 - share, 1),
                "contestedNext": len(after["first"]) >= 2, "lostNext": lost,
            })

    every = pairs
    pairs = [p for p in every if (p["state"], p["from"]) in recorded and (p["state"], p["to"]) in recorded]
    result = {"allPairs": len(every), "pairs": len(pairs), "statesTested": sorted({p["state"] for p in pairs}), "sourcesOmittingUnopposed": sorted(f"{s} {y}" for s, y in {(s, y) for (s, _c, _d), cy in by_seat.items() for y in cy} - recorded), "byPair": {}, "byState": {}, "tests": {}, "testsAllPairs": {}}
    for key, count in sorted(Counter(f"{p['from']}->{p['to']}" for p in pairs).items()):
        result["byPair"][key] = count
    for state in sorted({p["state"] for p in pairs}):
        rows = [p for p in pairs if p["state"] == state]
        result["byState"][state] = {"pairs": len(rows), "contested": sum(p["contested"] for p in rows), "uncontestedRecorded": sum(not p["contested"] for p in rows)}
    for label, rows in (("tests", pairs), ("testsAllPairs", every)):
        result[label] = tests(rows)
    result["unlinked"] = {f"{s} {a}->{b}": n for (s, a, b), n in sorted(unlinked.items())}
    text = json.dumps(result, indent=1)
    print(text)
    if "--out" in sys.argv:
        Path(sys.argv[sys.argv.index("--out") + 1]).write_text(text + "\n")


def tests(pairs):
    out = {}
    contested = [p for p in pairs if p["contested"]]
    uncontested = [p for p in pairs if not p["contested"]]
    near = [p for p in contested if p["feasibility"] <= 20]
    for outcome in ("contestedNext", "lostNext"):
        ys = [int(p[outcome]) for p in pairs]
        out[outcome] = {
            "afterContested": rate(contested, outcome),
            "afterUncontested": rate(uncontested, outcome),
            "afterContestedHolderOver80": rate(near, outcome),
            "aucContestedFlag": auc([int(p["contested"]) for p in pairs], ys),
            "aucFeasibility": auc([p["feasibility"] for p in pairs], ys),
            "aucFeasibilityWithinContested": auc([p["feasibility"] for p in contested], [int(p[outcome]) for p in contested]),
            "flagBeyondFeasibility": lr_test([[p["feasibility"] / 100] for p in pairs], [[p["feasibility"] / 100, int(p["contested"])] for p in pairs], ys) if sum(ys) > 0 else None,
        }
    return out


if __name__ == "__main__":
    main()
