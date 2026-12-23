#!/usr/bin/env python3
"""Test the 2024 presidential vote as a state-legislative seat's baseline against the 2026 elections.

    python3 -I scripts/assess-district-presidential-baseline-2026.py

The question behind release v1.32: how a seat should be scored when one major party sat out its last general, so that
its own margin sits near D+100 or R+100. It joins the seats of the two earlier assessments, which hold what was known
before the 2026 elections, to `state-district-presidential-2024-v1`, and compares three measures:

- own: the seat's own-race margin before 2026;
- presidential: the 2024 presidential margin in the district;
- rule: own where both major parties were on that ballot, presidential where one was not (what v1.32 scores).

"Within state" compares seats only with others in the same state. AUC is the chance that a random seat where the event
happened ranks above a random one where it did not; 0.5 is chance.
"""
import importlib.util
import json
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def module(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / "scripts" / f"{name}.py")
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


GENERAL = module("assess-state-legislative-general-2026")
PRIMARY = module("assess-democratic-primaries-2026")
OWN = lambda s: s["own"]
PRESIDENTIAL = lambda s: s["presidential"]
RULE = lambda s: s["own"] if s["twoParty"] else s["presidential"]
MEASURES = {"own": OWN, "presidential": PRESIDENTIAL, "rule": RULE}


def auc(rows, event):
    ordered = lambda f: [round(value, 3) if value is not None else None for value in (
        GENERAL.auc([f(s) for s in rows if event(s)], [f(s) for s in rows if not event(s)]), GENERAL.within_state_auc(rows, f, event))]
    return {name: dict(zip(("pooled", "withinState"), ordered(f))) for name, f in MEASURES.items()}


def main():
    v117, snapshot, general = GENERAL.load()
    presidential = json.loads((ROOT / "data/metadata/state-district-presidential-2024-v1.json").read_text())
    roster = json.loads((ROOT / "data/metadata/state-legislative-roster-v1.json").read_text())
    vote = {(r["stateCode"], r["chamber"], r["districtKey"]): r["democraticMarginPercentagePoints"] for r in presidential["rows"]}
    margin = {r["seatId"]: vote.get((r["stateCode"], r["chamber"], r["districtKey"])) for r in roster["rows"]}
    contests = {c["contestId"]: c for c in general["contests"]}
    scored = {r["seatId"]: r for r in v117["rows"] if r["status"] == "scored"}
    both = lambda row: {"Democratic", "Republican"} <= {c["party"] for c in contests[row["baselineContestId"]]["candidates"] if not c["writeIn"]}
    place = lambda s, own: {**s, "own": own, "presidential": margin.get(s["seatId"]), "twoParty": both(scored[s["seatId"]])}

    held = [place(s, s["baseMargin"]) for s in GENERAL.join(v117, snapshot, general)[0] if s["seats"] == 1]
    held = [s for s in held if s["presidential"] is not None]
    republican = [s for s in held if s["caucus"] == "Republican"]
    flipped = lambda s: s["winner"] == "Democratic"
    groups = {"all": republican, "both parties on the earlier ballot": [s for s in republican if s["twoParty"]], "no Democrat on the earlier ballot": [s for s in republican if not s["twoParty"]]}
    out = {"packages": {"presidential": presidential["packageSha256"], "generalResults": general["packageSha256"], "snapshot": snapshot["packageSha256"]}}
    out["republicanHeldFlips"] = {name: {"seats": len(rows), "flipped": sum(map(flipped, rows)), "auc": auc(rows, flipped)} for name, rows in groups.items()}
    bins = [(-101, -30), (-30, -20), (-20, -15), (-15, -10), (-10, 0), (0, 101)]
    out["noDemocratBeforeByPresidentialMargin"] = [
        {"from": low, "to": high, "seats": len(rows), "democratRanIn2026": sum(s["dem"] > 0 for s in rows), "flipped": sum(map(flipped, rows))}
        for low, high in bins for rows in [[s for s in groups["no Democrat on the earlier ballot"] if low <= s["presidential"] < high]]]
    on_both = lambda rows: [s for s in rows if s["dem"] > 0 and s["rep"] > 0]
    gap = lambda rows: {"seats": len(rows), "median": round(statistics.median(s["margin"] - s["presidential"] for s in rows), 1), "sd": round(statistics.pstdev(s["margin"] - s["presidential"] for s in rows), 1)}
    out["margin2026MinusPresidential2024"] = {"Republican-held, both parties before": gap(on_both(groups["both parties on the earlier ballot"])), "Republican-held, no Democrat before": gap(on_both(groups["no Democrat on the earlier ballot"])),
                                              "Democratic-held": gap(on_both([s for s in held if s["caucus"] == "Democratic"]))}

    settled = [s for s in PRIMARY.join(*PRIMARY.load()) if s["group"] == "state_legislative" and not PRIMARY.leaked(s) and s["seatId"] in scored and s["margin"] is not None]
    settled = [s for s in (place(s, s["margin"]) for s in settled) if s["presidential"] is not None]
    lost, partisan = lambda s: s["lost"], [s for s in settled if s["partisan"]]
    out["democraticHeldPrimaries"] = {"settled": len(settled), "lost": sum(map(lost, settled)), "aucLost": auc(settled, lost), "partisan": len(partisan), "contested": sum(bool(s["contested"]) for s in partisan), "aucContested": auc(partisan, lambda s: bool(s["contested"]))}
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
