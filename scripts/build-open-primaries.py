#!/usr/bin/env python3
"""What candidates paid out in House primaries where no sitting Democrat was running and the winner went to Congress.

    python3 -I scripts/build-open-primaries.py build PRIMARIES PAYMENTS   # write src/rapid-acquisition/house-open-primaries.json

PRIMARIES is the folder build-house-primary-money.py and build-endorsements.py fill: the candidates, their votes and the
election pages. PAYMENTS is the folder build-challenger-spending.py fills: every payment campaigns reported. Both stay
outside the repository, and only totals leave this script. Nothing is downloaded here.
"""
import collections
import datetime
import importlib.util
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "rapid-acquisition", "house-open-primaries.json")
sys.dont_write_bytecode = True


def module(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), os.path.join(HERE, name + ".py"))
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


ENDORSED, SPENT = module("build-endorsements"), module("build-challenger-spending")
MONEY, PAGES = ENDORSED.MONEY, ENDORSED.PAGES
# Runoff days, for the candidates who were in one: their payments count up to the runoff.
RUNOFFS = {year: {one[:2]: datetime.date(year, int(one[2:4]), int(one[4:])) for one in days.split()} for year, days in {
    2018: "AL0717 AR0619 GA0724 MS0626 OK0828 SC0626 TX0522",
    2020: "AL0714 GA0811 MS0623 OK0825 SC0623 TX0714",
    2022: "AL0621 AR0621 GA0621 MS0628 NC0726 OK0823 SC0628 TX0524",
    2024: "AL0416 AR0402 GA0618 MS0402 NC0514 OK0827 SC0625 TX0528",
    2026: "AL0616 AR0331 GA0616 MS0407 NC0512 OK0825 SC0623 TX0526",
}.items()}
# Campaigns the FEC's lists do not tie to a candidate. Most became a PAC after the primary, and the lists give what a
# committee is now. Payments count only up to the primary, so these are still the campaign's.
SPENT.OTHER_COMMITTEES |= {(year, number): committee for year, number, committee in (one.split() for one in """2018 H8NY25139 C00674663|2018 H8OK05158 C00673426|2018 H8PA04132 C00673848
2018 H8PA01278 C00668186|2020 H0NM03110 C00705483|2022 H8NC02086 C00807479|2022 H2MD04315 C00792283|2022 H2NC06098 C00793380
2022 H4NC02127 C00800201|2024 H4AZ03117 C00836890|2024 H4MD03263 C00864512|2024 H4MI08192 C00840587|2024 H4VA10204 C00853887
2026 H4MD03263 C00937573|2026 H6GA13062 C00901157|2026 H6NC11271 C00924431|2026 H6NY17205 C00904961""".replace("\n", "|").split("|")) for year in [int(year)]}
# 2024 pages that show the count for these districts from another page. The House Clerk's figures, in points.
NOVEMBER = {(2024, "FL", "27"): -20.8, (2024, "NY", "22"): 9.1, (2024, "OR", "05"): 2.7}


def books(folder, year):
    """(state, district) -> the Democrat's lead in November, from the FEC's book of official results."""
    rows = MONEY.sheet_rows(f"{folder}/fe{year}.xlsx", "US House Results")
    heads = {label: column for column, label in next(rows).items()}
    joint = next(column for label, column in heads.items() if re.match(r"COMBINED (?:GE PARTY )?%", label))
    shares = collections.defaultdict(lambda: collections.defaultdict(lambda: ("", 0)))
    for row in rows:
        district, name = row.get(3) or "", row.get(heads["CANDIDATE NAME"])
        share = row.get(joint) or row.get(heads["GENERAL %"])
        if not name or not share or not re.match(r"\d\d", district) or "UNEXP" in district.upper():
            continue
        side = "D" if re.match(r"(?:W\([A-Z]+\)/)?(?:D|DFL|DNL|DCG)\*?(?:/|$)", row.get(heads["PARTY"]) or "") else ""
        old = shares[row.get(1), district[:2]][name]
        shares[row.get(1), district[:2]][name] = (old[0] or side, max(old[1], 100 * float(share)))
    return {key: lead(people.values()) for key, people in shares.items()}


def lead(people):
    """How far the first Democrat finished ahead of everybody else, in points."""
    ours = max((share for side, share in people if side == "D"), default=None)
    rest = sorted((share for side, share in people), reverse=True)
    if ours is None:
        return None
    rest.remove(ours)
    return round(ours - (rest[0] if rest else 0), 1)


def counted(people):
    total = sum(one["votes"] or 0 for one in people)
    # Nobody else on the ballot, so no count was needed.
    return lead([("D" if one["party"] == "Democratic" else "", 100 * (one["votes"] or 0) / total if total else 100) for one in people])


def november(folder, year):
    if year == 2026:
        with open(PAGES.OUT, encoding="utf-8") as file:
            contests = [one for one in json.load(file)["contests"] if one["office"] == "house"]
        return {(one["stateCode"], "00" if one["district"] == "AL" else one["district"]): counted(one["candidates"]) for one in contests}
    if year != 2024:
        return books(folder, year)
    found = {}
    for code in PAGES.STATES:
        with open(f"{folder}/endorsements/house-{year}-{code}.json", encoding="utf-8") as file:
            text = json.load(file)["text"]
        for district, title, place, rows in PAGES.contests(text, "house", code):
            if "special" not in f"{title} {place}".lower():
                found[code, "00" if district == "AL" else district] = counted(PAGES.read(rows)["people"])
    return found | {key[1:]: points for key, points in NOVEMBER.items()}


def build(folder, bills):
    with open(f"{folder}/legislators.json", encoding="utf-8") as file:
        members = {number: member for member in json.load(file) for number in member["id"].get("fec", [])}
    races, people, unknown = [], {}, []
    for year, listed in MONEY.load(folder).items():
        leads = november(folder, year)
        for (state, district, side), running in sorted(listed.items()):
            if side != "D" or any(one["incumbent"] for one in running):
                continue
            ahead = leads.get((state, district))
            if ahead is None or ahead <= 0:
                if ahead is None and (state, district) not in leads:
                    unknown.append(f"{state}-{district} {year}")
                continue
            day = ENDORSED.DAYS.get(year, {}).get(state) or datetime.date.fromisoformat(running[0]["day"][:10])
            runoff = any(one["runoff"] for one in running)
            order = sorted(running, key=lambda one: (-(one["runoff"] or 0) if runoff else 0, -one["votes"]))
            race = {"year": year, "state": state, "district": district, "day": day.isoformat(), "november": ahead, "candidates": []}
            for one in order:
                numbers = one["ids"]
                last = RUNOFFS[year][state] if one["runoff"] else day
                if numbers:
                    people[year, numbers[0]] = numbers, last
                name = next((MONEY.member_name(members[number]) for number in numbers if number in members), None) or MONEY.tidy(one["name"])
                race["candidates"].append({"name": name, "person": numbers[0] if numbers else None, "votes": one["votes"]} | ({"runoff": one["runoff"]} if one["runoff"] else {}))
            races.append(race)
    if unknown:
        sys.exit(f"no count for November: {', '.join(unknown)}")
    SPENT.challengers = lambda: (people, [])
    paid = {(year, person): round(sum(dollars for dollars, _ in rows)) for year, person, _, rows in SPENT.payments(bills)}
    for race in races:
        for one in race["candidates"]:
            total = paid.get((race["year"], one["person"]), 0)
            if total > 0:
                one["paid"] = total
            if one["person"] is None:
                del one["person"]
        votes = sum(one["votes"] for one in race["candidates"])
        for at, one in enumerate(race["candidates"]):
            if at == 0 and one.get("paid", 0) < 100_000 or one["votes"] > 0.12 * votes and "paid" not in one:
                print("  worth a look:", race["year"], race["state"], race["district"], "won" if at == 0 else "lost", one)
    document = {
        "about": "Democratic primaries for the US House since 2018 with at least two candidates, no sitting member among them, and a winner who went on to win in November. paid is what each campaign reported paying up to the primary, or the runoff if it was in one, leaving out payments of $200 or less; it is missing where nothing was reported. november is the Democrat's lead in points. Candidates are in order of finish. CA, WA, LA and AK (from 2022) have no party primary and are left out, and so are special elections.",
        "readOn": datetime.date.today().isoformat(),
    }
    with open(OUT, "w", encoding="utf-8") as out:
        out.write("{\n" + "".join(f"  {json.dumps(key)}: {json.dumps(value)},\n" for key, value in document.items()) + '  "races": [\n' + ",\n".join("    " + json.dumps(race, ensure_ascii=False) for race in races) + "\n  ]\n}\n")
    print(len(races), "primaries,", collections.Counter(race["year"] for race in races), sum(len(race["candidates"]) for race in races), "candidates")


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] != "build":
        sys.exit(__doc__)
    build(sys.argv[2].rstrip("/"), sys.argv[3].rstrip("/"))
