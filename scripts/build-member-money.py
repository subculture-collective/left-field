#!/usr/bin/env python3
"""Who pays for each sitting member of Congress, from what campaigns and PACs reported to the FEC.

    python3 -I scripts/build-member-money.py fetch DIR   # download the public files (about 70 MB)
    python3 -I scripts/build-member-money.py build DIR   # write src/rapid-acquisition/member-money.json

DIR stays outside the repository: the FEC's files hold candidates' addresses. Only totals leave this script.
The industry of each PAC and its short name are in scripts/pac-industries.json; a PAC not listed there is
counted as unsorted. House members are read for the latest two years, senators for the latest six.
"""
import collections
import csv
import datetime
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = {"User-Agent": "election-results-check/1.0 (generic client)"}
CYCLES = (2022, 2024, 2026)
NOW = CYCLES[-1]
BULK = "https://www.fec.gov/files/bulk-downloads"
PEOPLE = "https://unitedstates.github.io/congress-legislators"
LISTS = ("legislators-current.json", "committee-membership-current.json", "committees-current.json")
# PACs that pass their donors' gifts on to candidates. Their own reports list each one; the FEC's yearly files do not.
CONDUITS = {"aipac": "C00797670", "jstreet": "C00441949"}
NAMES_KEPT = 5  # PACs named for each member and industry
PACS_FILED_AS_PARTY = {"F000459"}  # Fleischmann's campaign lists its PACs' gifts on the party line


def fetch(url, tries=4):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=180) as answer:
                return answer.read()
        except OSError:
            if attempt == tries - 1:
                raise
            time.sleep(30 * (attempt + 1))


def stage_fetch(folder):
    os.makedirs(f"{folder}/passed", exist_ok=True)
    files = {f"{kind}{year % 100}.zip": f"{BULK}/{year}/{kind}{year % 100}.zip" for year in CYCLES for kind in ("ccl", "cm", "pas2")}
    files |= {f"cs{year}.csv": f"{BULK}/{year}/candidate_summary_{year}.csv" for year in CYCLES}
    files |= {name: f"{PEOPLE}/{name}" for name in LISTS}
    for name, url in files.items():
        if not os.path.exists(f"{folder}/{name}"):
            data = fetch(url)
            with open(f"{folder}/{name}", "wb") as out:
                out.write(data)
            print(name, len(data), flush=True)
    for name, committee in CONDUITS.items():
        listed = json.loads(fetch(f"https://api.open.fec.gov/v1/committee/{committee}/filings/?api_key=DEMO_KEY&form_type=F3X&per_page=100&sort=-receipt_date&min_receipt_date=2021-01-01"))
        if listed["pagination"]["pages"] != 1:
            raise SystemExit("more reports than one page")
        for report in listed["results"]:
            number, target = report["fec_file_id"].split("-")[1], f"{folder}/passed/{committee}-{report['fec_file_id'].split('-')[1]}.json"
            if not report["most_recent"] or report["coverage_start_date"] < "2021" or os.path.exists(target):
                continue
            totals = collections.Counter()
            for line in fetch(f"https://docquery.fec.gov/dcdev/posted/{number}.fec").decode("latin-1").split("\n"):
                row = line.rstrip("\r").split("\x1c")
                if row[0].upper() == "SB23":  # a gift to a candidate; donors' names on the row are not kept
                    kind = "passed" if "earmark" in (row[22] + " " + (row[42] if len(row) > 42 else "")).lower() else "own"
                    totals[row[26] or "committee:" + row[24], row[19][:4], kind] += float(row[20] or 0)
            with open(target, "w") as out:
                json.dump({"from": report["coverage_start_date"][:10], "to": report["coverage_end_date"][:10], "spent": report["total_disbursements"], "rows": [[*key, round(value, 2)] for key, value in totals.items()]}, out)
            print(name, number, flush=True)
            time.sleep(2)
    # A campaign may name every donor, and then its line for small donors is zero. Split those by what each person gave.
    os.makedirs(f"{folder}/named", exist_ok=True)
    for candidate, committee, year in names_every_donor(folder):
        target = f"{folder}/named/{candidate}-{year}.json"
        if os.path.exists(target):
            continue
        listed = json.loads(fetch(f"https://api.open.fec.gov/v1/committee/{committee}/filings/?api_key=DEMO_KEY&form_type=F3&per_page=100&cycle={year}&most_recent=true"))["results"]
        gave = collections.Counter()
        for report in listed:
            if not report["coverage_start_date"] or not str(year - 1) <= report["coverage_start_date"][:4] <= str(year):
                continue
            for line in fetch(f"https://docquery.fec.gov/dcdev/posted/{report['fec_file_id'].split('-')[1]}.fec").decode("latin-1").split("\n"):
                row = line.rstrip("\r").split("\x1c")
                if row[0].upper() == "SA11AI" and (len(row) < 43 or row[42].upper() != "X"):  # an X marks a sum listed elsewhere
                    gave[tuple(row[7:9]) + (row[16][:5],)] += float(row[20] or 0)
            time.sleep(2)
        with open(target, "w") as out:  # totals only, no names
            json.dump({"small": round(sum(v for v in gave.values() if v <= 200), 2), "large": round(sum(v for v in gave.values() if v > 200), 2), "people": len(gave)}, out)
        print("named", candidate, year, len(gave), flush=True)


def names_every_donor(folder):
    """(candidate, committee, year) for each sitting member whose campaign put nothing on the line for small donors."""
    with open(f"{folder}/legislators-current.json") as source:
        sitting = {one for person in json.load(source) for one in person["id"].get("fec", [])}
    for year in CYCLES:
        committee_of = {row[14]: row[0] for row in rows(f"{folder}/cm{year % 100}.zip") if row[8] == "P"}
        with open(f"{folder}/cs{year}.csv", encoding="utf-8", errors="replace") as source:
            for row in csv.DictReader(source):
                if row["Cand_Id"] in sitting and not float(row["Individual_Unitemized_Contribution"] or 0) and float(row["Individual_Itemized_Contribution"] or 0) > 100_000:
                    yield row["Cand_Id"], committee_of[row["Cand_Id"]], year


def rows(path):
    with zipfile.ZipFile(path) as archive:
        name = next(one for one in archive.namelist() if one.endswith(".txt"))
        for line in io.TextIOWrapper(archive.open(name), encoding="latin-1"):
            yield line.rstrip("\n").split("|")


def tidy(name):
    """A readable name for a PAC that is not in the industry list; those file theirs in capitals."""
    plain = re.sub(r"\([^)]*\)?|\bA/?K/?A\b.*|,? (INC|LLC|LLP|CORP|CORPORATION|CO|COMPANY)\b\.?|\b(FEDERAL )?(POLITICAL ACTION|PAC) (COMMITTEE|FUND)\b|\bPOLITICAL ACTION COM\w*$", "", name.upper())
    plain = re.sub(r"\s+", " ", plain).strip(" ,.-/'\"") or name
    small = {"of", "and", "the", "for", "in", "on", "to", "a", "at"}
    capitals = {"PAC", "USA", "US", "NY", "CA", "TX", "PA", "NJ", "AFL-CIO", "II", "III", "LGBTQ", "GOP", "DC", "UAW", "IUOE", "IBEW", "UFCW", "SEIU"}
    def word(one, index):
        if one in capitals or any(c.isdigit() for c in one):
            return one
        if index and one.lower() in small:
            return one.lower()
        return re.sub(r"(^|[-/&.])([a-z])|(['’])([a-z])(?=[a-z])", lambda found: (found[1] or found[3] or "") + (found[2] or found[4]).upper(), one.lower())
    named = " ".join(word(one, index) for index, one in enumerate(plain.split()))
    return (named if len(named) <= 60 else named[:61].rsplit(" ", 1)[0]).strip(" ,.-")


def stage_build(folder):
    with open(f"{ROOT}/scripts/pac-industries.json") as source:
        sorted_pacs = json.load(source)["pacs"]
    load = lambda name: json.load(open(f"{folder}/{name}"))
    people, seats, bodies = (load(name) for name in LISTS)
    full = {body["thomas_id"]: body["name"] for body in bodies if body["type"] in ("house", "senate")}
    posts = collections.defaultdict(list)
    for body, members in seats.items():
        for member in members if body in full else ():
            posts[member["bioguide"]].append([body, {"Chairman": "chair", "Chair": "chair", "Chairwoman": "chair", "Ranking Member": "ranking member", "Vice Chairman": "vice chair", "Vice Chair": "vice chair"}.get(member.get("title"), "")])

    money, reported = {}, {}
    for year in CYCLES:
        with open(f"{folder}/cs{year}.csv", encoding="utf-8", errors="replace") as source:
            for row in csv.DictReader(source):
                number = lambda key: float(row[key] or 0)
                money[row["Cand_Id"], year] = {
                    "raised": number("Total_Receipt"), "small": number("Individual_Unitemized_Contribution"), "large": number("Individual_Itemized_Contribution"),
                    "pacs": number("Other_Committee_Contribution"), "party": number("Party_Committee_Contribution"), "own": number("Cand_Contribution") + number("Cand_Loan"),
                    "transfers": number("Transfer_From_Other_Auth_Committee"), "cash": number("Cash_On_Hand_COP"),
                }
                reported[row["Cand_Id"], year] = datetime.datetime.strptime(row["Coverage_End_Date"], "%m/%d/%Y").date().isoformat() if row["Coverage_End_Date"] else ""

    for candidate, _, year in names_every_donor(folder):
        split, known_total = load(f"named/{candidate}-{year}.json"), money[candidate, year]["large"]
        small = known_total * split["small"] / (split["small"] + split["large"])
        money[candidate, year] |= {"small": small, "large": known_total - small}

    wanted = {}  # candidate id -> member. A House member who ran for the Senate raised that money there.
    for person in people:
        house = person["terms"][-1]["type"] == "rep"
        wanted |= {one: person["id"]["bioguide"] for one in person["id"].get("fec", []) if one[0] == "S" or house and one[0] == "H"}
    given = collections.defaultdict(collections.Counter)  # (member, year) -> PAC -> dollars
    known, owner, also, corporate = {}, {}, {}, set()
    for year in CYCLES:
        committees = {row[0]: row for row in rows(f"{folder}/cm{year % 100}.zip")}
        # The FEC's list of candidates' committees leaves some out, which its list of committees has. A committee
        # keeps its member when it registers for another office, and that office's new id then belongs to them too.
        owner |= {row[0]: wanted[row[14]] for row in committees.values() if row[8] in ("P", "A") and row[14] in wanted}
        owner |= {row[3]: wanted[row[0]] for row in rows(f"{folder}/ccl{year % 100}.zip") if row[5] in ("P", "A") and row[0] in wanted}
        also |= {row[14]: owner[row[0]] for row in committees.values() if row[0] in owner and row[14] and row[14] not in wanted}
        for row in rows(f"{folder}/pas2{year % 100}.zip"):
            if row[5] not in ("24K", "24Z") or row[15] not in owner:
                continue
            pac = committees.get(row[0])
            if pac and pac[9] in ("X", "Y", "Z"):  # parties are counted apart
                continue
            given[owner[row[15]], year][row[0]] += float(row[14] or 0)
            if row[0] in sorted_pacs:
                known[row[0]] = sorted_pacs[row[0]]
            elif pac:
                kind = "political" if pac[9] in ("H", "S", "P") or pac[8] == "D" else "union" if pac[12] == "L" else "unsorted"
                known[row[0]] = [tidy(pac[1]), kind]
            else:
                known[row[0]] = [row[0], "unsorted"]
            if pac and pac[12] == "C" and known[row[0]][1] not in ("union", "issue", "israel", "political"):
                corporate.add(row[0])  # a corporation's own PAC, as the FEC records it

    passed, covered = {}, {}
    for name, committee in CONDUITS.items():
        totals, spans = collections.defaultdict(collections.Counter), []
        candidate_of = {}
        for year in CYCLES:
            candidate_of |= {row[0]: row[14] for row in rows(f"{folder}/cm{year % 100}.zip") if row[8] in ("P", "A") and row[14]}
            candidate_of |= {row[3]: row[0] for row in rows(f"{folder}/ccl{year % 100}.zip") if row[5] in ("P", "A")}
        for file in sorted(os.listdir(f"{folder}/passed")):
            if file.startswith(committee):
                report = load(f"passed/{file}")
                spans.append((report["from"], report["to"]))
                for candidate, year, _, dollars in report["rows"]:
                    totals[candidate_of.get(candidate[10:], candidate) if candidate.startswith("committee:") else candidate][int(year or 0)] += dollars
        spans.sort()
        gap = [(left, right) for left, right in zip(spans, spans[1:]) if (datetime.date.fromisoformat(right[0]) - datetime.date.fromisoformat(left[1])).days != 1]
        if gap:
            raise SystemExit(f"{name}: reports missing or doubled at {gap[:3]}")
        passed[name], covered[name] = totals, [spans[0][0], spans[-1][1]]

    names, places, members, off = [], {}, {}, []
    def place(name):
        if name not in places:
            places[name] = len(names)
            names.append(name)
        return places[name]

    for person in people:
        term, ids = person["terms"][-1], person["id"].get("fec", [])
        house = term["type"] == "rep"
        cycles = (NOW,) if house else CYCLES
        # Two ids can share one committee and so one total; count it once.
        found = {(year, *money[one, year].values()): (one, year) for one in ids if one in wanted for year in cycles if (one, year) in money and money[one, year]["raised"] > 0}
        keys = sorted(found.values(), key=lambda one: (one[1], one[0]))
        entry = {"committees": sorted(posts.get(person["id"]["bioguide"], []))}
        for name, totals in passed.items():
            by_year = collections.Counter()
            for one in [*ids, *(new for new, owned in also.items() if owned == person["id"]["bioguide"])]:
                by_year.update(totals.get(one, {}))
            if by_year:
                entry[name] = [round(sum(v for year, v in by_year.items() if year >= NOW - (1 if house else 5))), round(sum(by_year.values()))]
        if keys:
            total = lambda key: sum(money[one][key] for one in keys)
            split, by_kind = collections.Counter(), collections.defaultdict(collections.Counter)
            for year in cycles:
                split.update(given.get((person["id"]["bioguide"], year), {}))
            for pac, dollars in split.items():
                by_kind[known[pac][1]][known[pac][0]] += dollars
            parts = {key: round(total(key)) for key in ("raised", "small", "large", "pacs", "party", "own", "transfers")}
            if person["id"]["bioguide"] in PACS_FILED_AS_PARTY:
                parts["pacs"], parts["party"] = parts["pacs"] + parts["party"], 0
            last = max(keys, key=lambda one: (one[1], money[one]["raised"]))
            if house and any(one[0] == "S" for one, _ in keys):
                entry["ranFor"] = "senate"
            companies = [dollars for pac, dollars in split.items() if pac in corporate and dollars > 0]
            entry["corporate"] = [round(sum(companies)), len(companies)]
            entry["money"] = parts | {"other": parts["raised"] - sum(parts[key] for key in parts if key != "raised"), "cash": round(money[last]["cash"]), "years": [min(year for _, year in keys) - 1, last[1]], "through": reported[last]}
            if len(keys) == 1:  # the FEC has one page with this same total
                entry["money"]["campaign"] = last[0]
            entry["from"] = {kind: [round(sum(pacs.values())), len([1 for v in pacs.values() if v > 0]), [place(name) for name, v in sorted(pacs.items(), key=lambda one: (-one[1], one[0]))[:NAMES_KEPT] if v > 0]] for kind, pacs in sorted(by_kind.items()) if sum(pacs.values()) > 0}
            if entry["money"]["other"] < -5:
                off.append((person["name"].get("official_full"), entry["money"]["other"]))
        members[person["id"]["bioguide"]] = entry
    print(len(members), "members,", sum("money" in one for one in members.values()), "with money,", len(names), "PAC names; parts above the total:", off)
    out = {"readOn": datetime.date.fromtimestamp(os.path.getmtime(f"{folder}/cs{NOW}.csv")).isoformat(), "cycle": NOW, "covered": covered, "committees": {key: full[key] for key in sorted({body for one in members.values() for body, _ in one["committees"]})}, "pacs": names, "members": dict(sorted(members.items()))}
    with open(f"{ROOT}/src/rapid-acquisition/member-money.json", "w") as target:
        target.write("{\n" + ",\n".join(f'"{key}":{json.dumps(value, separators=(",", ":"), ensure_ascii=False)}' for key, value in out.items() if key != "members"))
        target.write(',\n"members":{\n' + ",\n".join(f'"{key}":{json.dumps(value, separators=(",", ":"))}' for key, value in out["members"].items()) + "\n}}\n")


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("fetch", "build"):
        raise SystemExit(__doc__)
    {"fetch": stage_fetch, "build": stage_build}[sys.argv[1]](sys.argv[2])
