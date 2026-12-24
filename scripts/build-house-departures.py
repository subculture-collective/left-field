#!/usr/bin/env python3
"""How many House Democrats of each age left between one election and the next, and who sits there now.

    python3 -I scripts/build-house-departures.py fetch DIR   # members' terms and birthdays, and one election page a year
    python3 -I scripts/build-house-departures.py build DIR   # write src/rapid-acquisition/house-departures.json

Members, their terms and birthdays come from congress-legislators, which is in the public domain. What became of the ones
who did not come back comes from Wikipedia's page for each House election (CC BY-SA 4.0). `build` prints anyone it cannot
account for; nobody should be left. DIR stays outside the repository.
"""
import collections
import datetime
import json
import os
import re
import sys
import time
import unicodedata
import urllib.request

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "rapid-acquisition", "house-departures.json")
AGENT = {"User-Agent": "research-script/1.0"}
YEARS = range(2008, 2028, 2)
# Pages before 2022 give most retirements one shared source, so only the later ones say when each was announced.
DATED = 2022
STATES = dict(pair.split(":") for pair in (
    "Alabama:AL Alaska:AK Arizona:AZ Arkansas:AR California:CA Colorado:CO Connecticut:CT Delaware:DE Florida:FL Georgia:GA Hawaii:HI "
    "Idaho:ID Illinois:IL Indiana:IN Iowa:IA Kansas:KS Kentucky:KY Louisiana:LA Maine:ME Maryland:MD Massachusetts:MA Michigan:MI "
    "Minnesota:MN Mississippi:MS Missouri:MO Montana:MT Nebraska:NE Nevada:NV New_Hampshire:NH New_Jersey:NJ New_Mexico:NM New_York:NY "
    "North_Carolina:NC North_Dakota:ND Ohio:OH Oklahoma:OK Oregon:OR Pennsylvania:PA Rhode_Island:RI South_Carolina:SC South_Dakota:SD "
    "Tennessee:TN Texas:TX Utah:UT Vermont:VT Virginia:VA Washington:WA West_Virginia:WV Wisconsin:WI Wyoming:WY").split())
STATES = {name.replace("_", " "): code for name, code in STATES.items()}
MONTHS = {name: number + 1 for number, name in enumerate("January February March April May June July August September October November December".split())}
MONTHS.update({name[:3]: number for name, number in list(MONTHS.items())})


def fetch(folder):
    os.makedirs(folder, exist_ok=True)
    pages = {f"legislators-{kind}.json": f"https://unitedstates.github.io/congress-legislators/legislators-{kind}.json" for kind in ("current", "historical")}
    pages.update({f"{year}.wiki": f"https://en.wikipedia.org/w/index.php?title={year}_United_States_House_of_Representatives_elections&action=raw" for year in YEARS})
    for name, url in pages.items():
        path = os.path.join(folder, name)
        if os.path.exists(path):
            continue
        with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120) as answer, open(path, "wb") as out:
            out.write(answer.read())
        print("read", name)
        time.sleep(4)


def plain(name):
    return re.sub(r"[^a-z ]", "", unicodedata.normalize("NFD", name).encode("ascii", "ignore").decode().lower().replace("-", " ")).split()


def election_day(year):
    return next(day for day in (datetime.date(year, 11, number) for number in range(2, 9)) if day.weekday() == 1)


def years_between(start, day):
    return day.year - start.year - ((day.month, day.day) < (start.month, start.day))


def dates(text):
    for one in re.finditer(r"\bdate\s*=\s*(?:(\d{4})-(\d\d)-(\d\d)|([A-Z][a-z]+)\.? (\d{1,2}), (\d{4})|(\d{1,2}) ([A-Z][a-z]+) (\d{4}))", text):
        try:
            if one[1]:
                yield datetime.date(int(one[1]), int(one[2]), int(one[3]))
            else:
                yield datetime.date(int(one[6] or one[9]), MONTHS[one[4] or one[8]], int(one[5] or one[7]))
        except (KeyError, ValueError):
            pass


def sections(text):
    heads = [(one.start(), len(one[1]), one[2].strip()) for one in re.finditer(r"^(=+)\s*(.*?)\s*=+\s*$", text, re.M)]
    for index, (start, level, name) in enumerate(heads):
        yield name, text[start:next((place for place, depth, _ in heads[index + 1:] if depth <= level), len(text))]


class Page:
    """One election page: who retired, who was beaten and what the result tables say of the rest."""

    def __init__(self, folder, year):
        with open(os.path.join(folder, f"{year}.wiki"), encoding="utf-8") as file:
            text = file.read()
        self.year, self.notes = year, {}
        for one in re.finditer(r"<ref name\s*=\s*([^>/]+?)\s*>(.*?)</ref>", text, re.S):
            self.notes.setdefault(one[1].strip('" '), one[2])
        self.retired = [row for name, body in sections(text) if re.match(r"Retire|Retiring|Incumbents who retired", name) for row in self.rows(body)]
        self.beaten = [row for name, body in sections(text) if re.match(r"(Incumbents )?[Dd]efeated|Incumbents defeated", name) for row in self.rows(body)]
        self.tables = [(plain(one[1].replace("|", " ")), re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", one[2])) for one in re.finditer(r"\{\{[Ss]ortname\|([^{}]+?)\}\}(.*?)(?=\n\|-|\n\|\})", text, re.S)]

    def rows(self, body):
        for line in re.findall(r"^[#*]+\s*(.*)$", body, re.M):
            one = re.match(r"\{\{ushr\|([^|}]+)\|[^}]*\}\}[:,]?\s*\[\[([^\]]+)\]\](.*)", line) or re.match(r"\[\[[^\]|]+\|(\D+?) (?:\d+|at.large)\]\]:?\s*\[\[([^\]]+)\]\](.*)", line)
            if not one:
                continue
            words = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", re.sub(r"<ref.*?(?:/>|</ref>)", "", one[3]))
            told = list(dates(line)) + [day for name in re.findall(r"<ref name\s*=\s*([^>/]+?)\s*/>", line) for day in dates(self.notes.get(name.strip('" '), ""))]
            told = [day for day in told if datetime.date(self.year - 2, 11, 1) <= day <= election_day(self.year)]
            yield {"state": STATES.get(one[1].strip(), one[1].strip()), "page": one[2].split("|")[0].strip(), "name": plain(re.sub(r"\s*\([^)]*\)", "", one[2].split("|")[-1])), "words": words, "told": min(told) if told else None}

    def find(self, rows, person, state):
        """Their row in a list: by the page linked, or by state and last name where the link went to an older title."""
        last, page = plain(person["name"]["last"])[-1], person["id"].get("wikipedia")
        return next((row for row in rows if row["page"] == page), None) or next((row for row in rows if row["state"] == state and row["name"] and row["name"][-1] == last and row["page"] not in self.titles), None)

    def table(self, person):
        """What the result tables say of them, every table's words together."""
        names = [plain(person["name"][part])[0] for part in ("first", "nickname", "middle") if plain(person["name"].get(part) or "")] + plain(person["id"].get("wikipedia", ""))[:1]
        return " ".join(words for name, words in self.tables if name and plain(person["name"]["last"])[-1] in name and name[0] in names)


def house_term(person, day):
    return next((term for term in person["terms"] if term["type"] == "rep" and term["state"] in STATES.values() and datetime.date.fromisoformat(term["start"]) <= day < datetime.date.fromisoformat(term["end"])), None)


def is_democrat(term, day):
    told = [one["party"] for one in term.get("party_affiliations", []) if one.get("start", "") <= day.isoformat() < one.get("end", "9999")]
    return (told[0] if told else term["party"]) == "Democrat"


def named(person):
    return person["name"].get("official_full") or f'{person["name"].get("nickname") or person["name"]["first"]} {person["name"]["last"]}'


def build(folder):
    people = [one for kind in ("current", "historical") for one in json.load(open(os.path.join(folder, f"legislators-{kind}.json"), encoding="utf-8"))]
    members, left, unknown = {}, [], []
    for year in YEARS:
        page, sworn, day, count = Page(folder, year), datetime.date(year - 1, 1, 10), election_day(year), collections.defaultdict(list)
        page.titles = {person["id"].get("wikipedia") for person in people}
        for person in people:
            term = house_term(person, sworn)
            if not term or not is_democrat(term, sworn):
                continue
            age, first = years_between(datetime.date.fromisoformat(person["bio"]["birthday"]), day), min(one["start"] for one in person["terms"] if one["type"] == "rep")
            count[first[:4]].append(age)
            retired, table, early = page.find(page.retired, person, term["state"]), page.table(person), datetime.date.fromisoformat(term["end"]) < day
            gone = re.search(r"[Ii]ncumbent (?:\w+ )?retired[^|\n]{0,80}", table)
            if retired or gone:
                how = "office" if re.search(r"\brun\b|\bseek\b", retired["words"] if retired else re.sub(r"<.*", "", gone[0])) else "retired"
            elif early:
                how = "early"
            elif page.find(page.beaten, person, term["state"]) or re.search(r"[Ii]ncumbent (?:lost|re-?elected)", table) or house_term(person, datetime.date(year + 1, 1, 10)) or year == YEARS[-1]:
                continue
            elif datetime.date.fromisoformat(term["end"]) < datetime.date(year + 1, 1, 3):
                # Not among those who retired or lost, so they won again and were gone before the new term began.
                print("  won again, gone by January:", named(person), term["state"], term["district"], term["end"])
                continue
            else:
                unknown.append((year, term["state"], term["district"], named(person)))
                continue
            left.append({"year": year, "state": term["state"], "district": f'{term["district"]:02d}', "name": named(person), "age": age, "since": int(first[:4]), "how": how, **({"told": retired["told"].isoformat()} if retired and retired["told"] and year >= DATED else {})})
        members[str(year)] = {since: sorted(ages) for since, ages in sorted(count.items())}
        print(year, sum(map(len, count.values())), "Democrats,", collections.Counter(one["how"] for one in left if one["year"] == year))
    print("not accounted for:", unknown)
    now = datetime.date.today()
    sitting = {}
    for person in people:
        term = house_term(person, now)
        if term and is_democrat(term, now):
            sitting[person["id"]["bioguide"]] = [person["bio"]["birthday"], int(min(one["start"] for one in person["terms"] if one["type"] == "rep")[:4])]
    with open(OUT, "w", encoding="utf-8") as out:
        rows = ",\n".join("  " + json.dumps(one, ensure_ascii=False) for one in left)
        out.write("{\n" + f'"readOn": "{now.isoformat()}",\n"members": {json.dumps(members)},\n"left": [\n{rows}\n],\n"sitting": {json.dumps(sitting)}\n' + "}\n")
    print(len(left), "left;", len(sitting), "sitting")


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("fetch", "build"):
        sys.exit(__doc__)
    {"fetch": fetch, "build": build}[sys.argv[1]](sys.argv[2])
