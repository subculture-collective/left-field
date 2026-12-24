"""Build two extracts about Democratic primaries for the US House since 2018: house-primary-money.json, what each
person who ran against a sitting member had raised about 20 days before the primary and the votes they got, and
house-primary-outside.json, what outside groups spent in every contested primary.

  python3 -I scripts/build-house-primary-money.py fetch <folder>     official files, slowly fetched 2024 pages
  python3 -I scripts/build-house-primary-money.py reports <folder>   pre-primary reports from the FEC (10 requests an hour with DEMO_KEY)
  python3 -I scripts/build-house-primary-money.py check <folder>     how well the 2024 method reproduces the FEC's own 2022 results
  python3 -I scripts/build-house-primary-money.py build <folder>     write house-primary-money.json
  python3 -I scripts/build-house-primary-money.py outside <folder>   write house-primary-outside.json (no FEC key needed)
  python3 -I scripts/build-house-primary-money.py donors <folder>    write house-primary-donors.json, who gave to the groups in spending-groups.json

<folder> also needs house-2026.json (the us_house contests of readStatePrimaryResults2026) and the retained
legislators-current file as legislators.json. Downloaded files are data only; nothing in them is run.
"""

import collections, csv, datetime, difflib, hashlib, json, os, re, statistics, subprocess, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request, zipfile
import xml.etree.ElementTree as ET

YEARS = (2018, 2020, 2022, 2024, 2026)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "rapid-acquisition", "house-primary-money.json")
OUTSIDE = OUT.replace("money", "outside")
DONORS = OUT.replace("money", "donors")
AGENT = {"User-Agent": "election-results-check/1.0 (generic client)"}
STATES = {"AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming"}
# California, Washington and Louisiana put every party on one ballot; Alaska has done so since 2022.
ONE_BALLOT = {"CA", "WA", "LA"}
AT_LARGE = {"AK", "DE", "ND", "SD", "VT", "WY"}
WIKI_2026 = {"NH": "2026-09-08"}  # our own copy of the official results has only one of New Hampshire's two districts
# Ohio called off its March 2020 primary on the day and held it on April 28, so campaigns there filed twice.
MOVED = {(2020, "OH"): "2020-04-08"}
# Where the FEC's "(I)" mark does not say who was defending the seat on the day of the primary.
MARKS = {
    (2018, "PA", "02", "D", "Boyle"): True,  # held the old 13th
    (2020, "MD", "07", "D", "Mfume"): True,  # sworn in on May 5, primary on June 2
    (2022, "CO", "07", "R", "Reichert"): False,  # never held the seat
    (2022, "MI", "11", "D", "Levin"): True,  # two members in one new district
    (2022, "NY", "10", "D", "Jones"): False,  # member for the 17th, ran in the open 10th
    (2022, "NY", "18", "D", "Ryan"): False,  # won his special election the same day
}
# People missing from the FEC's yearly file though they reported to it.
UNLISTED = {(2024, "John McGuire"): "H0VA07133", (2024, "Keith Self"): "H2TX03290", (2024, "Glenn Ivey"): "H2MD04232"}
# People whose committee for that year the yearly file leaves out or lists only in part.
ASK_ALONE = [(2018, "H8NY12129"), (2022, "H0IL07167")]
# Numbers the FEC's results books print beside the wrong person: Fernando Cabrera's, Niki Conforti's, Thomas Bookwalter's and Gregg Mele's.
MISPRINTED = {(2020, "H0NY14338"), (2022, "H2IL06090"), (2022, "H2IN04168"), (2022, "H2NJ06210")}


def fetch(url, tries=6):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=90) as answer:
                return answer.read()
        except urllib.error.HTTPError as error:
            if error.code != 429:
                raise
            wait = max(60 * (attempt + 1), int(error.headers.get("Retry-After") or 0))
            print("  asked to wait", wait, "seconds", flush=True)
            time.sleep(wait)
    raise SystemExit("still refused: " + url.split("?")[0])


def stage_fetch(folder):
    for year in YEARS:
        for name in (f"weball{year % 100}.zip", f"cn{year % 100}.zip"):
            if not os.path.exists(f"{folder}/{name}"):
                open(f"{folder}/{name}", "wb").write(fetch(f"https://www.fec.gov/files/bulk-downloads/{year}/{name}"))
    for year in (2018, 2020, 2022):
        if not os.path.exists(f"{folder}/fe{year}.xlsx"):
            open(f"{folder}/fe{year}.xlsx", "wb").write(fetch(f"https://www.fec.gov/resources/cms-content/documents/federalelections{year}.xlsx"))
    os.makedirs(f"{folder}/wiki", exist_ok=True)
    os.makedirs(f"{folder}/ie", exist_ok=True)
    for year in YEARS:
        if not os.path.exists(f"{folder}/ie/ie_{year}.csv"):
            open(f"{folder}/ie/ie_{year}.csv", "wb").write(fetch(f"https://www.fec.gov/files/bulk-downloads/{year}/independent_expenditure_{year}.csv"))
    for year in (2024, 2022, 2026):
        for code, name in STATES.items():
            if year == 2026 and code not in WIKI_2026:
                continue
            target = f"{folder}/wiki/{year}-{code}.json"
            if os.path.exists(target) or (code == "AK"):
                continue
            title = f"{year} United States House of Representatives election{'' if code in AT_LARGE else 's'} in {'Georgia' if code == 'GA' else name}"
            query = urllib.parse.urlencode({"action": "query", "prop": "revisions", "rvprop": "content|ids|timestamp", "rvslots": "main", "format": "json", "formatversion": "2", "redirects": "1", "titles": title})
            pages = [page for page in json.loads(fetch("https://en.wikipedia.org/w/api.php?" + query))["query"]["pages"] if "revisions" in page]
            if not pages:
                print("no page:", title)
                continue
            revision = pages[0]["revisions"][0]
            json.dump({"title": pages[0]["title"], "revid": revision["revid"], "timestamp": revision["timestamp"], "text": revision["slots"]["main"]["content"]}, open(target, "w"))
            time.sleep(8)


# ---- names ----
NICKNAMES = [line.split() for line in """bob robert rob bobby|bill william will billy|jim james jimmy jamie|mike michael|tom thomas tommy|dan daniel danny|dave david|joe joseph joey|steve steven stephen|chris christopher christian christina christine|matt matthew|ed edward eddie edwin|ted theodore edward|tony anthony|greg gregory|ken kenneth kenny|rick richard dick rich|ron ronald|don donald|larry lawrence|jeff jeffrey geoffrey|sam samuel samantha|ben benjamin|nick nicholas nicolas|andy andrew drew|pat patrick patricia|liz elizabeth beth betsy|kathy katherine kathleen kate katie cathy catherine|sue susan suzanne|debbie deborah debra|jerry gerald jerold jerrold gerry|chuck charles charlie|hank henry|jack john|alex alexander alexandria alexandra al|max maxwell|frank franklin francis|russ russell|stan stanley|cindy cynthia|val valerie|jen jennifer jenny|nate nathan nathaniel|gabe gabriel|zach zachary zack|al albert alan alfred|art arthur|ray raymond|phil phillip philip|tim timothy|vince vincent|marty martin|abe abraham|jon jonathan john|josh joshua|jake jacob|lou louis|manny emanuel manuel|mel melvin|terri teresa theresa terry|wes wesley|kim kimberly|barb barbara|becky rebecca|pam pamela|sandy sandra|vicky victoria vicki|gene eugene|hal harold|fred frederick|peggy margaret maggie|nikki nicole|leo leonard|walt walter|herb herbert|cal calvin|dutch charles|buddy earl|rudy rodolfo|gil gilbert|tammy tamara|bernie bernard|dottie dorothy|angie angela|jess jessica jesse|trish patricia""".split("|")]
SAME_NAME = collections.defaultdict(set)
for group in NICKNAMES:
    for name in group:
        SAME_NAME[name] |= set(group)


def words(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    text = re.sub(r"[^a-z]+", " ", re.sub(r"['`.]", "", text))
    return [word for word in text.split() if word not in ("jr", "sr", "ii", "iii", "iv", "dr", "mr", "mrs", "ms", "hon", "rep", "md", "phd", "esq")]


def likeness(name, filed, opening=False):
    """How well "First Last" fits the FEC's "LAST, FIRST": 0 not at all, 1 by an initial or opening letters, 2 a nickname, 3 the same first name."""
    last, _, first = filed.partition(",")
    last, first, name = words(last), words(first), words(name)
    if not last or not first or len(name) < 2:
        return 0
    if not all(word in name for word in last) and not (len(last) > 1 and (last[-1] in name[1:] or last[0] in name[1:])) and "".join(last) not in ("".join(name[-2:]), "".join(name[1:])):
        return 0
    rest, best = [word for word in name if word not in last] or name, 0
    if opening:  # somewhere else in the state: a middle name is not enough
        rest, first = rest[:1], first[:1]
    for one in first:
        for other in rest:
            if one == other:
                best = max(best, 3 if len(one) > 1 else 1)
            elif other in SAME_NAME.get(one, ()):
                best = max(best, 2)
            elif (len(one) == 1 or len(other) == 1) and one[0] == other[0]:
                best = max(best, 1)
            elif len(one) > 3 and len(other) > 3 and one[:4] == other[:4]:
                best = max(best, 1)
    return best


# ---- results ----
XLSX, REL = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}", "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"


def sheet_rows(path, wanted):
    book = zipfile.ZipFile(path)
    shared = ["".join(t.text or "" for t in item.iter(XLSX + "t")) for item in ET.parse(book.open("xl/sharedStrings.xml")).getroot()]
    targets = {rel.get("Id"): rel.get("Target") for rel in ET.parse(book.open("xl/_rels/workbook.xml.rels")).getroot()}
    part = next("xl/" + targets[s.get(REL + "id")].lstrip("/").replace("xl/", "") for s in ET.parse(book.open("xl/workbook.xml")).getroot().find(XLSX + "sheets") if wanted in s.get("name"))
    for _, element in ET.iterparse(book.open(part)):
        if element.tag != XLSX + "row":
            continue
        row = {}
        for cell in element:
            column = 0
            for letter in re.match(r"[A-Z]+", cell.get("r")).group(0):
                column = column * 26 + ord(letter) - 64
            value = cell.find(XLSX + "v")
            text = "".join(t.text or "" for t in cell.iter(XLSX + "t")) if cell.get("t") == "inlineStr" else None if value is None else shared[int(value.text)] if cell.get("t") == "s" else value.text
            if text is not None:
                row[column - 1] = text.replace("\xa0", " ").strip()
        yield row
        element.clear()


def whole(text):
    text = str(text or "").replace(",", "").strip()
    return round(float(text)) if re.fullmatch(r"\d+(\.\d+)?", text) else None


def fec_contests(folder, year):
    rows = sheet_rows(f"{folder}/fe{year}.xlsx", "US House Results")
    heads = {label: column for column, label in next(rows).items()}
    contests = collections.defaultdict(list)
    for row in rows:
        name, votes, state, district = row.get(heads["CANDIDATE NAME"]), row.get(heads["PRIMARY VOTES"]), row.get(1), row.get(3) or ""
        label = re.match(r"(?:W\([A-Z]+\)/)?(D|DFL|DNL|DCG|R)\*?(?:/|$)", row.get(heads["PARTY"]) or "")  # "D/IP/WF": nominated by several parties
        party = label and ("R" if label.group(1) == "R" else "D")
        if not name or not votes or not party or state not in STATES or (state == "AK" and year >= 2022) or not re.match(r"\d\d", district) or "UNEXP" in district.upper() or re.search("scatter|uncommitted|none of these", name, re.I):
            continue
        full = " ".join(filter(None, (row.get(6), row.get(7)))) or name
        incumbent = MARKS.get((year, state, district[:2], party, words(row.get(7) or name)[-1].capitalize()), "(I)" in (row.get(5) or ""))
        entry = {"name": full, "id": row.get(4), "votes": whole(votes), "runoff": whole(row.get(heads["RUNOFF VOTES"])), "incumbent": incumbent}
        twin = next((one for one in contests[state, district[:2], party] if one["name"] == full), None)
        if not twin:
            contests[state, district[:2], party].append(entry)
    return contests


def wiki_contests(folder, year):
    contests = {}
    for code in STATES:
        path = f"{folder}/wiki/{year}-{code}.json"
        if not os.path.exists(path):
            continue
        text = re.sub(r"<!--.*?-->", "", json.load(open(path))["text"], flags=re.S)
        text = re.sub(r"<ref[^>/]*/>|<ref.*?</ref>", "", text, flags=re.S)
        text = re.sub(r"\{\{\s*(?:nowrap|no wrap|nobold|small)\s*\|((?:\[\[[^\]]*\]\]|[^{}|])*)\}\}", r"\1", text, flags=re.I)
        district = "00" if code in AT_LARGE or code == "MT" and year < 2022 else None
        side = None
        for piece in re.finditer(r"^(=+)\s*(.*?)\s*\1\s*$|\{\{\s*Election box begin(.*?)\{\{\s*Election box end", text, re.S | re.M):
            if piece.group(1):
                title = piece.group(2)
                found = re.fullmatch(r"District (\d+)", title)
                if found:
                    district, side = found.group(1).zfill(2), None
                elif re.search(r"primary", title, re.I) and re.search(r"democrat|dfl|democratic–farmer", title, re.I):
                    side = "D"
                elif re.search(r"primary", title, re.I) and re.search(r"republican", title, re.I):
                    side = "R"
                elif len(piece.group(1)) <= 3:
                    side = None
                continue
            block = piece.group(3)
            title = (re.search(r"title\s*=\s*([^|}]*)", block) or [None, ""])[1]
            if not re.search(r"primary|runoff", title, re.I) or not district:
                continue
            party = "D" if re.search(r"democrat|dfl", title, re.I) else "R" if re.search(r"republican", title, re.I) else side
            if not party or re.search(r"convention|caucus|straw|recount", title, re.I):
                continue
            people = []
            for box in re.finditer(r"\{\{\s*Election box (?:winning )?(?:candidate|write-in)([^{}]*(?:\{\{[^{}]*\}\}[^{}]*)*)\}\}", block):
                fields = {key.strip().lower(): value.strip() for key, value in re.findall(r"\|\s*(candidate|votes)\s*=((?:\[\[[^\]]*\]\]|[^|])*)", box.group(1), re.I)}
                name = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", fields.get("candidate", ""))
                name = re.sub(r"\{\{[^}]*(?:\}\}|$)|''+|<[^>]+>", "", name).strip()
                votes = whole(re.sub(r"[^\d,]", "", fields.get("votes", "")))
                incumbent = bool(re.search(r"\(incumbent\)|\(Incumbent\)|incumbent", name))
                name = re.sub(r"\s*\((?:[^)]*incumbent[^)]*|write-in|withdrawn|withdrew|suspended)\)\s*", "", name, flags=re.I).strip()
                if name and votes is not None and not re.search(r"write-?in|other|uncommitted|none of these|scatter", name, re.I):
                    people.append({"name": name, "id": None, "votes": votes, "runoff": None, "incumbent": incumbent})
            key = (code, district, party)
            if re.search(r"runoff", title, re.I):
                for person in people:
                    for first in contests.get(key, []):
                        if first["name"] == person["name"] or words(first["name"])[-1:] == words(person["name"])[-1:]:
                            first["runoff"] = person["votes"]
            elif people and key not in contests:
                contests[key] = people
    return contests


def own_contests(folder):
    """2026, from the official results this site already keeps."""
    members = {fec: member for member in json.load(open(f"{folder}/legislators.json")) if member["terms"][-1]["type"] == "rep" for fec in member["id"].get("fec", [])}
    contests, runoffs = {}, []
    for contest in json.load(open(f"{folder}/house-2026.json")):
        party = {"Democratic": "D", "Republican": "R"}.get(contest["party"])
        if not party or contest["special"] or contest["stateCode"] not in STATES or contest["stateCode"] == "AK":
            continue
        key = (contest["stateCode"], "00" if contest["district"] == "AL" else contest["district"].zfill(2), party)
        people = [{"name": one["name"], "id": None, "votes": None if contest["unopposedWithoutCount"] else one["votes"], "runoff": None, "incumbent": False, "day": contest["electionDate"]} for one in contest["candidates"] if not one["writeIn"]]
        if contest["stage"] == "primary":
            contests[key] = people
        else:
            runoffs.append((key, people))
    for key, people in runoffs:
        for person in people:
            for first in contests.get(key, []):
                if first["name"].lower() == person["name"].lower():
                    first["runoff"] = person["votes"]
    return contests, members


# ---- money ----
def summary(folder, year):
    book = zipfile.ZipFile(f"{folder}/weball{year % 100}.zip")
    rows = []
    for line in book.read(book.namelist()[0]).decode("latin1").splitlines():
        cell = line.split("|")
        if cell[0].startswith("H"):
            rows.append({"id": cell[0], "name": cell[1], "party": cell[4], "raised": round(float(cell[5] or 0)), "state": cell[18], "district": cell[19]})
    return rows


def committees(folder, year):
    book = zipfile.ZipFile(f"{folder}/cn{year % 100}.zip")
    rows = [line.split("|") for line in book.read(book.namelist()[0]).decode("latin1").splitlines()]
    return {row[0]: {"committee": row[9], "name": row[1], "party": row[2], "state": row[4], "office": row[5], "district": row[6]} for row in rows if row[0].startswith("H")}


def join(folder, year, contests, members=None):
    """Adds each candidate's FEC numbers: every one that fits, because some people file under two."""
    listed = {row["id"]: row for row in summary(folder, year)}
    for key, row in committees(folder, year).items():
        listed.setdefault(key, {"id": key, "name": row["name"], "party": row["party"], "raised": None, "state": row["state"], "district": row["district"]})
    by_state = collections.defaultdict(list)
    for row in listed.values():
        by_state[row["state"]].append(row)
    for (state, district, party), people in contests.items():
        fit = lambda person, key: likeness(person["name"], listed[key]["name"]) if key in listed else 0
        for person in people:
            found = []
            for row in by_state[state]:
                if (year, row["id"]) in MISPRINTED and not likeness(person["name"], row["name"]):
                    continue
                here = row["district"] == district
                like, ours = likeness(person["name"], row["name"], opening=not here), row["party"] in {"D": ("DEM", "DFL", "DNL"), "R": ("REP",)}[party]
                alone = here and ours and words(row["name"].partition(",")[0]) == words(person["name"])[-1:] and sum(words(one["name"].partition(",")[0]) == words(person["name"])[-1:] and one["district"] == district for one in by_state[state]) == 1
                # The book sometimes prints the number of somebody else with the same family name.
                printed = row["id"] == person["id"] and (like > 0 or words(row["name"].partition(",")[0])[-1:] != words(person["name"])[-1:])
                if printed or alone or like and (here and (ours or like >= 2) or like >= 2 and ours):
                    found.append((here, row))
            if any(here for here, _ in found):
                found = [one for one in found if one[0] or one[1]["id"] == person["id"]]
            person["ids"] = sorted({row["id"] for _, row in found}) or sorted(one for one in [UNLISTED.get((year, person["name"])) or person["id"] or ""] if re.fullmatch(r"H\w{8}", one))
        # New Hampshire counts the names written in on the other party's ballot: a few votes for somebody who was running in that party.
        other = {"D": "REP", "R": "DEM"}[party]
        people[:] = [person for person in people if not (person["votes"] is not None and person["votes"] < 0.001 * sum(one["votes"] or 0 for one in people) and any(key in listed for key in person["ids"]) and all(listed[key]["party"] == other for key in person["ids"] if key in listed))]
        for person in people:
            # Two people on one ballot cannot share a number: the FEC's 2022 book prints Ruppersberger's beside another name.
            person["ids"] = [key for key in person["ids"] if not any(other is not person and key in other["ids"] and fit(other, key) > fit(person, key) for other in people)]
            totals = [listed[key]["raised"] for key in person["ids"] if key in listed and listed[key]["raised"] is not None]
            person["cycle"] = max(totals) if totals else None
            if members is not None:
                held = [members[one] for one in person["ids"] if one in members]
                person["incumbent"] = any(any(term["type"] == "rep" and term["start"] <= person["day"] < term["end"] for term in member["terms"]) for member in held)


def load(folder):
    years = {}
    for year in YEARS:
        contests, members = own_contests(folder) if year == 2026 else (wiki_contests(folder, year) if year == 2024 else fec_contests(folder, year), None)
        if year == 2026:
            for key, people in wiki_contests(folder, year).items():
                if key not in contests:
                    contests[key] = [person | {"day": WIKI_2026[key[0]]} for person in people]
        join(folder, year, contests, members)
        years[year] = {key: people for key, people in contests.items() if len(people) > 1 and all(one["votes"] is not None for one in people) and sum(one["votes"] for one in people) > 0}
    return years


def stage_reports(folder):
    os.makedirs(f"{folder}/reports", exist_ok=True)
    years = load(folder)
    wanted = []
    for party, held in (("D", True), ("R", True), ("D", False)):
        for year, contests in years.items():
            ids = sorted({one for (_, _, side), people in contests.items() if side == party and any(p["incumbent"] for p in people) == held for p in people for one in p["ids"]})
            wanted += [(f"{party}{'h' if held else 'o'}-{year}-{start // 90}", year, ids[start:start + 90]) for start in range(0, len(ids), 90)]
    listed = {year: committees(folder, year) for year in YEARS}
    alone = [(year, one) for year, contests in years.items() for (_, _, side), people in contests.items() if any(p["incumbent"] for p in people) for p in people for one in p["ids"] if one not in listed[year] and p["votes"] > 0.2 * sum(q["votes"] for q in people) and side == "D"]
    wanted += [(f"one-{year}-{one}", year, [one]) for year, one in ASK_ALONE + alone]
    wanted = [one for one in wanted if one[0].startswith(("Dh", "one-")) or "--all" in sys.argv]  # only challenges to Democrats are published so far
    print(len(wanted), "requests")
    for name, year, ids in wanted:
        target = f"{folder}/reports/{name}.json"
        if os.path.exists(target):  # delete a file to ask again
            continue
        results, page = [], 1
        while True:
            query = urllib.parse.urlencode([("api_key", "DEMO_KEY"), ("cycle", year), ("report_type", "12P"), ("most_recent", "true"), ("per_page", 100), ("page", page)] + [("candidate_id", one) for one in ids])
            answer = json.loads(fetch("https://api.open.fec.gov/v1/reports/house-senate/?" + query, tries=40))
            results += [{"committee": r["committee_id"], "from": r["coverage_start_date"][:10], "to": r["coverage_end_date"][:10], "raised": float(r["total_receipts_ytd"] or 0), "own": float(r["loans_made_by_candidate_ytd"] or 0) + float(r["candidate_contribution_ytd"] or 0), "cash": float(r["cash_on_hand_end_period"] or 0), "file": r["file_number"]} for r in answer["results"] if r["coverage_end_date"]]
            if page >= answer["pagination"]["pages"]:
                break
            page += 1
        json.dump({"count": len(ids), "results": results}, open(target, "w"))
        print(name, len(ids), "candidates", len(results), "reports", flush=True)
        time.sleep(3)


def stage_check(folder):
    """Reads 2022 the way 2024 is read, and compares it with the FEC's own 2022 book."""
    official, read = fec_contests(folder, 2022), wiki_contests(folder, 2022)
    official = {key: people for key, people in official.items() if len(people) > 1 and all(p["votes"] is not None for p in people)}
    same = near = off = missing = 0
    for key, people in sorted(official.items()):
        other = read.get(key)
        if not other or len(other) < 2:
            missing += 1
            print("not read", key, [p["name"] for p in people][:4])
            continue
        total, total2 = sum(p["votes"] for p in people), sum(p["votes"] for p in other)
        for person in people:
            match = [p for p in other if words(p["name"])[-1:] == words(person["name"])[-1:] or set(words(p["name"])) & set(words(person["name"]))]
            gap = min((abs(100 * p["votes"] / total2 - 100 * person["votes"] / total) for p in match), default=None)
            if gap is None:
                off += 1
                print("no name", key, person["name"], [p["name"] for p in other])
            elif gap < 0.05:
                same += 1
            elif gap < 0.5:
                near += 1
            else:
                off += 1
                print("off", key, person["name"], round(gap, 1))
    print({"contests": len(official), "not read": missing, "same to 0.1 point": same, "within half a point": near, "off": off})


# ---- the extract ----
def tidy(name):
    """"MCKINNEY, DONAVAN" and "George S., Jr. Flinn" as people write them."""
    suffix = re.search(r",?\s*\b(Jr|Sr|JR|SR|II|III|IV)\b\.?", name)
    if suffix:
        name = (name[:suffix.start()] + name[suffix.end():]).strip()
    if "," in name:
        last, _, first = name.partition(",")
        name = f"{first.strip()} {last.strip()}"
    parts = []
    for part in name.split():
        if part.isupper() and len(part.strip(".")) > 1:
            part = re.sub(r"[A-Z]+", lambda m: m.group(0).capitalize(), part)
            part = re.sub(r"^Mc([a-z])", lambda m: "Mc" + m.group(1).upper(), part)
        parts.append(part)
    name = " ".join(parts)
    if suffix:
        name += " " + (suffix.group(1).title() + "." if suffix.group(1).lower() in ("jr", "sr") else suffix.group(1))
    return name


def member_name(member):
    return member["name"].get("official_full") or f"{member['name']['first']} {member['name']['last']}"


def before_primary(folder, year):
    """What each candidate had raised for the election by the close of the report due 12 days before the primary."""
    owner = collections.defaultdict(list)
    for key, row in committees(folder, year).items():
        owner[row["committee"]].append(key)
    filed = collections.defaultdict(list)
    names = [name for name in sorted(os.listdir(f"{folder}/reports")) if name.startswith((f"Dh-{year}-", f"one-{year}-"))]
    for name in names:
        for report in json.load(open(f"{folder}/reports/{name}"))["results"]:
            for key in owner.get(report["committee"], []) or ([name[9:-5]] if name.startswith("one-") else []):
                filed[name[9:-5] if name.startswith("one-") else key].append(report)
    closes = collections.defaultdict(collections.Counter)
    for key, reports in filed.items():
        closes[key[2:4]].update({report["to"] for report in reports})
    found = {}
    for key, reports in filed.items():
        # The same form is filed for a special primary and a runoff, so take the last one due before this primary.
        usual = datetime.date.fromisoformat(MOVED.get((year, key[2:4])) or closes[key[2:4]].most_common(1)[0][0])
        near = [report for report in reports if -75 <= (datetime.date.fromisoformat(report["to"]) - usual).days <= 14]
        if near:
            last = max(near, key=lambda report: (report["to"], float(report["raised"] or 0)))
            found[key] = {"raised": float(last["raised"] or 0), "own": float(last["own"] or 0), "through": last["to"]}
    return found, bool(names)


def stage_build(folder):
    contests, left_out, same = [], [], {}
    members = {fec: member for member in json.load(open(f"{folder}/legislators.json")) for fec in member["id"].get("fec", [])}

    def first(key):
        while same.get(key, key) != key:
            key = same[key]
        return key

    def person(one, state):
        """One key for everyone who is the same candidate, across years and across double filings."""
        keys = sorted(first(key) for key in one["ids"]) or [f"{state}:{'-'.join(words(tidy(one['name'])))}"]
        for key in keys:
            same[key] = keys[0]
        return keys[0]
    for year, listed in load(folder).items():
        reports, complete = before_primary(folder, year)
        if not complete:
            print("no reports yet for", year)
        for (state, district, party), people in sorted(listed.items()):
            holders = [one for one in people if one["incumbent"]]
            if party != "D" or not holders:
                continue
            if len(holders) > 1:
                left_out.append({"year": year, "state": state, "district": district, "members": sorted(tidy(one["name"]) for one in holders)})
                continue
            runoff = any(one["runoff"] for one in people)
            winner = max(people, key=lambda one: ((one["runoff"] or 0) if runoff else 0, one["votes"]))
            rows = []
            for one in sorted(people, key=lambda one: -one["votes"]):
                report = max((reports[key] for key in one["ids"] if key in reports), key=lambda report: report["raised"], default=None)
                member = next((members[key] for key in one["ids"] if key in members), None)
                row = {"name": member_name(member) if member else tidy(one["name"]), "person": person(one, state), "votes": one["votes"]}
                row["ids"] = one["ids"]
                if one["incumbent"]:
                    row["holder"] = True
                    row.update({"member": member["id"]["bioguide"]} if member else {})
                if one is winner:
                    row["won"] = True
                if one["runoff"]:
                    row["runoff"] = one["runoff"]
                if report:
                    row.update(raised=round(report["raised"]), own=round(report["own"]), through=report["through"])
                elif one["cycle"] is not None:
                    row.update(raised=one["cycle"], wholeCycle=True)
                rows.append(row)
            contests.append({"year": year, "state": state, "district": district, "candidates": rows})
    spelled = collections.defaultdict(set)
    for one in (one for contest in contests for one in contest["candidates"]):
        one["person"] = first(one["person"])
        if one["ids"] in ([], [one["person"]]):  # kept only where it says more than the key
            del one["ids"]
        spelled[one["person"]].add(one["name"])
    for one in (one for contest in contests for one in contest["candidates"]):
        if "member" in one:
            continue
        plain = [name for name in spelled[one["person"]] if '"' not in name] or list(spelled[one["person"]])
        one["name"] = min(plain, key=lambda name: (-sum(a.islower() and b.isupper() for a, b in zip(name, name[1:])), len(name), name))
    for key, names in sorted(spelled.items()):
        if len({(words(name)[0], words(name)[-1]) for name in names}) > 1:
            print("  one person?", key, sorted(names))
    files = [f"fe{year}.xlsx" for year in (2018, 2020, 2022)] + [f"{kind}{year % 100}.zip" for year in YEARS for kind in ("weball", "cn")]
    pages = [json.load(open(f"{folder}/wiki/2024-{code}.json")) | {"state": code} for code in STATES if any(c["year"] == 2024 and c["state"] == code for c in contests)]
    document = {
        "about": "Democratic primaries for the US House in which a sitting member faced at least one other candidate. Money is each campaign's receipts for the election up to the close of the report due 12 days before the primary, which ends 20 days before it; wholeCycle marks a candidate who filed no such report, whose number is receipts over the whole two years.",
        "files": [{"name": name, "sha256": hashlib.sha256(open(f"{folder}/{name}", "rb").read()).hexdigest()} for name in files],
        "pages2024": [{"state": page["state"], "title": page["title"], "revision": page["revid"]} for page in pages],
        "twoMembers": left_out,
        "contests": contests,
    }
    with open(OUT, "w") as out:
        out.write("{\n" + ",\n".join(f"  {json.dumps(key)}: " + (json.dumps(value, ensure_ascii=False) if not isinstance(value, list) else "[\n" + ",\n".join("    " + json.dumps(item, ensure_ascii=False) for item in value) + "\n  ]") for key, value in document.items()) + "\n}\n")
    print(len(contests), "contests", sum(len(c["candidates"]) - 1 for c in contests), "challengers; two members:", len(left_out))


# ---- spending by outside groups ----
PRANKS = {"C00785352", "C00800508", "C00823013", "C00843094", "C00874586"}  # billions for one candidate, SpongeBob SquarePants for Congress


def day(text):
    try:
        return datetime.datetime.strptime(text.title(), "%d-%b-%y").date()
    except ValueError:
        return None


def outside_rows(folder, year):
    """Reports of spending in House primaries, the last version of each."""
    with open(f"{folder}/ie/ie_{year}.csv", encoding="utf-8", errors="replace", newline="") as file:
        rows = list(csv.DictReader(file))
    before = {row["file_num"]: row["prev_file_num"] for row in rows}

    def first(number):
        seen = set()
        while before.get(number) and before[number] != number and number not in seen:
            seen.add(number)
            number = before[number]
        return number
    last, told = collections.defaultdict(int), set()
    for number in before:
        last[first(number)] = max(last[first(number)], int(number))
    for row in rows:
        same = tuple(row[key] for key in ("spe_id", "tran_id", "cand_name", "sup_opp", "exp_amo", "exp_date", "dissem_dt", "pay"))
        if row["can_office"] == "H" and row["ele_type"] in ("P", "R") and row["sup_opp"] in ("S", "O") and int(row["file_num"]) == last[first(row["file_num"])] and same not in told and float(row["exp_amo"] or 0) > 0:
            told.add(same)
            yield row


def stage_outside(folder):
    races, names, latest = [], {}, {}
    members = {fec: member for member in json.load(open(f"{folder}/legislators.json")) for fec in member["id"].get("fec", [])}
    for year, listed in load(folder).items():
        ours = {key: people for key, people in listed.items() if key[2] == "D"}
        owner = {one: (key, person["name"]) for key, people in listed.items() for person in people for one in person["ids"]}
        spent, late, missing = collections.defaultdict(lambda: collections.defaultdict(float)), collections.defaultdict(lambda: collections.defaultdict(float)), collections.Counter()
        for row in outside_rows(folder, year):
            amount, where = float(row["exp_amo"]), (row["can_office_state"], row["can_office_dis"].zfill(2))
            found = owner.get(row["cand_id"])
            if not found:
                fits = sorted(((likeness(person["name"], row["cand_name"]), key, person["name"]) for key, people in listed.items() if key[:2] == where for person in people), reverse=True)
                fits = [one for one in fits if one[0] > 0]
                if fits and (len(fits) == 1 or fits[0][0] > fits[1][0]):
                    found = fits[0][1:]
                elif not fits:  # "Espaillot, Adriano"
                    near = [(key, person["name"]) for key, people in listed.items() if key[:2] == where for person in people if difflib.SequenceMatcher(None, " ".join(words(row["cand_name"].partition(",")[0])), words(person["name"])[-1]).ratio() > 0.8]
                    found = near[0] if len(near) == 1 else None
            if amount > 20_000_000 or row["spe_id"] in PRANKS:
                print("  left out as a prank or a slip:", year, row["spe_id"], row["spe_nam"], row["cand_name"], round(amount))
                continue
            if not found:
                if where + ("D",) in ours:
                    missing[(where, row["cand_name"], row["cand_id"], row["cand_pty_aff"][:3])] += amount
                continue
            key, person = found
            if key not in ours:
                continue
            spent[key][(row["spe_id"], person, "for" if row["sup_opp"] == "S" else "against")] += amount
            if latest.get(row["spe_id"], (0, 0)) <= (year, int(row["file_num"])):
                latest[row["spe_id"]], names[row["spe_id"]] = (year, int(row["file_num"])), re.sub(r"\s+", " ", row["spe_nam"]).strip()
            if year == 2026:
                when = day(row["dissem_dt"]) or day(row["exp_date"])
                before = (datetime.date.fromisoformat(ours[key][0]["day"]) - when).days if when else -99
                if -90 < before < 365:
                    late[key][max(0, before // 7)] += amount
        print(year, len(ours), "contested primaries,", len(spent), "with outside money,", round(sum(sum(one.values()) for one in spent.values()) / 1e6, 1), "million; no such candidate:", round(sum(missing.values()) / 1e6, 2), [(key, round(value)) for key, value in missing.most_common(5)])
        for (state, district, _), people in sorted(ours.items()):
            runoff = any(one["runoff"] for one in people)
            order = sorted(people, key=lambda one: (-(one["runoff"] or 0) if runoff else 0, -one["votes"]))
            total, touched = sum(one["votes"] for one in people), {person for _, person, _ in spent[(state, district, "D")]}
            race = {"year": year, "state": state, "district": district, "running": len(people)} | ({"runoff": True} if runoff else {})
            if spent[(state, district, "D")]:
                kept = [one for index, one in enumerate(order) if index < 2 or one["name"] in touched]
                race["candidates"] = [{"name": next((member_name(members[key]) for key in one["ids"] if key in members), None) or tidy(one["name"]), "share": round(100 * one["votes"] / total, 1)} | ({"holder": True} if one["incumbent"] else {}) for one in kept]
                race["spent"] = sorted(([group, [one["name"] for one in kept].index(person), side, round(amount)] for (group, person, side), amount in spent[(state, district, "D")].items()), key=lambda row: -row[3])
                if late[(state, district, "D")]:
                    race["weeks"] = {str(week): round(amount) for week, amount in sorted(late[(state, district, "D")].items())}
            elif any(one["incumbent"] for one in people):
                race["holder"] = True
            races.append(race)
    totals = collections.Counter()
    for race in races:
        for group, _, _, amount in race.get("spent", []):
            totals[group] += amount
    document = {
        "about": "Independent spending in contested Democratic primaries for the US House, from the reports groups file with the FEC. 'spent' rows are [group, candidate, for or against, dollars]. Candidates are in order of finish, winner first. CA, WA, LA and AK (from 2022) have no party primary and are left out, and so are special elections.",
        "files": [{"name": f"independent_expenditure_{year}.csv", "sha256": hashlib.sha256(open(f"{folder}/ie/ie_{year}.csv", "rb").read()).hexdigest()} for year in YEARS],
        "groups": [{"id": group, "name": names[group]} for group, _ in totals.most_common()],
        "races": races,
    }
    with open(OUTSIDE, "w") as out:
        out.write("{\n" + ",\n".join(f"  {json.dumps(key)}: " + (json.dumps(value, ensure_ascii=False) if not isinstance(value, list) else "[\n" + ",\n".join("    " + json.dumps(item, ensure_ascii=False) for item in value) + "\n  ]") for key, value in document.items()) + "\n}\n")
    for group, amount in totals.most_common(60):
        print(f"{amount / 1e6:7.2f}  {group}  {names[group]}")


# How donors' names, as filed, are written on the site. Two spellings of one donor share a label; None is a group's own second account or its broker.
DONOR_NAMES = {
    "AMERICAN ISRAEL PUBLIC AFFAIRS COMMITTEE": "AIPAC", "UNITED DEMOCRACY PROJECT": "United Democracy Project", "FAIRSHAKE": "Fairshake", "COINBASE": "Coinbase", "COINBASE COMMERCE": "Coinbase", "RIPPLE LABS": "Ripple", "JUMP CRYPTO": "Jump Crypto", "GMI PAC": "GMI PAC",
    "LEADING FUTURE": "Leading the Future", "PUBLIC FIRST ACTION": "Public First Action", "PUBLIC FIRST": "Public First", "SMP": "Senate Majority PAC", "SENATE MAJORITY PAC": "Senate Majority PAC", "HOUSE MAJORITY PAC": "House Majority PAC", "HMP": "House Majority PAC", "FF PAC": "Future Forward PAC",
    "EMILY S LIST": "EMILYs List", "EMILYS LIST": "EMILYs List", "EMILY S LIST NON-FEDERAL": "EMILYs List", "EMILY S LIST ACTION": "EMILYs List", "EMILYS LIST ACTION": "EMILYs List", "MERRILL LYNCH": None, "314 ACTION FUND: CONTRIBUTION ACCOUNT": None, "314 ACTION": "314 Action",
    "DEMOCRATIC MAJORITY FOR ISRAEL": "Democratic Majority for Israel", "AFT SOLIDARITY": "AFT Solidarity", "J STREET": "J Street", "SEIU COPE": "SEIU COPE", "CHC BOLD PAC": "CHC BOLD PAC", "SD PAC": "Save Democracy PAC", "AB PAC": "American Bridge", "EDW ACTION FUND": "EDW Action Fund", "NEXT NY": "Next NY Inc.",
    "INSTITUTE FOR MIDDLE EAST UNDERSTANDING POLICY PROJECT": "IMEU Policy Project", "ELECT CHICAGO WOMEN AKA ECW": "Elect Chicago Women", "WITH HONOR FUND III": "With Honor Fund II and III", "WITH HONOR FUND II": "With Honor Fund II and III", "UNIDOSUS ACTION FUND": "UnidosUS Action Fund", "BENCH": "The Bench",
    "EARN INTERNATIONAL UNION OF OPERATING ENGINEERS": "Operating Engineers union", "INTERNATIONAL UNION OF OPERATING ENGINEERS": "Operating Engineers union", "ENGINEERS POLITICAL EDUCATION COMMITTEE /INTERNATIONAL UNION OF OPERATING ENGINEERS": "Operating Engineers union", "LGBTQ VICTORY FUND": "LGBTQ Victory Fund",
    "AMERICA S PROGRESSIVE PROMISE PAC": "America’s Progressive Promise PAC", "PEOPLE FOR AMERICAN WAY": "People for the American Way", "INTERNATIONAL ASSOCIATION OF FIREFIGHTERS": "Fire Fighters union", "SF PROPERTIES": "SF Properties LLC", "WAY BACK PAC": "The Way Back PAC", "WELCOME PARTY": "The Welcome Party", "MAKE ROAD ACTION": "Make the Road Action",
    "PAVE WAY": "Pave the Way", "LEAGUE OF CONSERVATION VOTERS": "League of Conservation Voters", "EVERYTOWN FOR GUN SAFETY ACTION FUND": "Everytown for Gun Safety Action Fund", "EVERYTOWN-DEMAND A SEAT PAC": "Everytown-Demand a Seat PAC", "FIG AND OLIVE ACTION": "Fig and Olive Action",
    "RASHIDA TLAIB FOR CONGRESS": "Rashida Tlaib for Congress", "CITIZENS FOR JOE KENNEDY 1988": "Citizens for Joe Kennedy", "WORKING FOR WORKING AMERICANS ? FEDERAL": "Working for Working Americans", "BLUE DOG POLITICAL ACTION COMMITTEE": "Blue Dog PAC",
}
# One list of receipts per two years: groups and committees by name, people only as a sum. Addresses and employers are never kept.
DONOR_ROWS = r"""curl -sSL --retry 3 "https://www.fec.gov/files/bulk-downloads/20$2/$1$2.zip" 2>/dev/null | funzip 2>/dev/null | LC_ALL=C awk -F'|' -v OFS='|' 'NR==FNR{want[$1]=1;next} ($1 in want) && $6 ~ /^1/ { if (($7=="IND"||$7=="CAN") && $8 ~ /,/ && $8 !~ /[ ,.](INC|LLC|LP|LLP|CORP|CO|FUND|PAC|TRUST|FOUNDATION|ACTION|COMMITTEE|UNION|COUNCIL|LOCAL)([ ,.]|$)/) {s[$1]+=$15*($19!="X")} else print $1,$6,$7,$8,$14,$15,$16,$17,$18,$19 } END { for (c in s) print c,"IND","IND","people","",s[c],"","","","" }' "$3" -"""


def donor_key(name):
    name = re.sub(r"\(.*?\)|\(.*$|[.,'’*]", " ", name.upper())
    return re.sub(r"\s+", " ", re.sub(r"\b(INC|LLC|CORP|CORPORATION|COMPANY|CO|LP|THE)\b", " ", name)).strip()


def plain_label(name):
    text = " ".join(word if word in ("PAC", "AFL", "CIO", "USA") else re.sub(r"(^|-)([a-z])", lambda found: found[1] + found[2].upper(), word.lower()) for word in name.split())
    return re.sub(r"(?<!^)\b(Of|And|For|The|To)\b", lambda found: found[0].lower(), text)


def stage_donors(folder):
    """Who gave to each described group, by the FEC's lists of receipts."""
    ids = [group["id"] for group in json.load(open(OUT.replace("house-primary-money", "spending-groups")))["groups"]]
    os.makedirs(f"{folder}/donors", exist_ok=True)
    with open(f"{folder}/donors/ids.txt", "w") as out:
        out.write("\n".join(ids) + "\n")
    named, people, told = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, set()])), collections.Counter(), set()
    for year in YEARS:
        for kind in ("oth", "indiv"):  # each file is up to 4 GB, so it is read as it arrives
            path = f"{folder}/donors/{kind}{year % 100}.txt"
            if not os.path.exists(path):
                with open(path + ".part", "wb") as out:
                    subprocess.run(["bash", "-c", DONOR_ROWS, "donors", kind, str(year % 100), f"{folder}/donors/ids.txt"], stdout=out, check=True)
                os.rename(path + ".part", path)
            for line in open(path, encoding="latin1").read().split("\n"):
                row = line.split("|")
                if len(row) != 10 or row[9] == "X":  # X: counted elsewhere already
                    continue
                group, _, _, name, _, amount, _, number, filing, _ = row
                if name == "people" or re.fullmatch(r"[A-Z'-]+, [A-Z .]+", name) and not re.search(r"\b(INC|LLC|CORP|PAC|FUND)\b", name):
                    people[group] += float(amount or 0)
                elif not number or (group, filing, number) not in told:
                    told.add((group, filing, number))
                    named[group][donor_key(name)][0] += float(amount or 0)
                    named[group][donor_key(name)][1].add(year)
    groups = {}
    for group in ids:
        total, by = people[group] + sum(amount for amount, _ in named[group].values()), collections.defaultdict(lambda: [0, set()])
        for name, (amount, years) in named[group].items():
            label = DONOR_NAMES.get(name, plain_label(name))
            if label:
                by[label][0] += amount
                by[label][1] |= years
        top = sorted(by.items(), key=lambda one: -one[1][0])
        if total >= 100_000:
            groups[group] = {"total": round(total), "people": round(people[group]), "top": [[label, round(amount), min(years), max(years)] for label, (amount, years) in top[:4] if amount >= max(100_000, 0.03 * total)]}
            print(f"{total / 1e6:7.1f}  {group}  people {100 * people[group] / total:.0f}%  ", groups[group]["top"])
    document = {"about": "Money received by the groups in spending-groups.json, 2017 on, from the FEC's lists of receipts over $200. 'people' is the sum from individuals, who are not named. 'top' rows are [organization, dollars, first two-year period, last].", "groups": groups}
    with open(DONORS, "w") as out:
        out.write("{\n  \"about\": " + json.dumps(document["about"]) + ",\n  \"groups\": {\n" + ",\n".join(f"    {json.dumps(group)}: {json.dumps(one, ensure_ascii=False)}" for group, one in groups.items()) + "\n  }\n}\n")


if __name__ == "__main__":
    stage, folder = sys.argv[1], sys.argv[2].rstrip("/")
    {"fetch": stage_fetch, "reports": stage_reports, "check": stage_check, "build": stage_build, "outside": stage_outside, "donors": stage_donors}[stage](folder)
