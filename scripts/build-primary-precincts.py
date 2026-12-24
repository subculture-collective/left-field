#!/usr/bin/env python3
"""How each precinct voted in Democratic primaries, for the states whose own files say so.

    uv run --no-project --with python-calamine python scripts/build-primary-precincts.py fetch DIR
    uv run --no-project --with python-calamine python scripts/build-primary-precincts.py build DIR

Add state codes after DIR to do only those. Maine's office turns away scripts, so save its files by hand; `fetch` names them.
Maine counts by town: its "precincts" are towns, and a district that has only part of a town has no statewide count.

Writes src/rapid-acquisition/primary-precincts/<state>.json, one file per state:

  precincts   "area|name" of every precinct, as the state writes them
  districts   for each district, which precincts vote in it today, by their place in that list: "0-14 16"
  statewide   a primary every district of the state (or of New York City) voted in, precinct by precinct
  contests    each district's own contested Democratic primaries on its present lines, newest first, two at most
  partial     districts that reach outside the city, and the percent of their votes for president in 2024 cast inside it

A contest's rows are one line of text, "precinct votes votes others; ...", because the lists are long and are only ever read whole.

Every contest is added up and compared with the total the state publishes; the build stops where they differ. Votes a county
counts for a wider area are kept under the state's own heading and marked as such in the name.

New York City's ranked primary for mayor is counted from the Board of Elections' cast vote records, which give each ballot's
choices and its election district and nothing about the voter. Only totals for an election district are written.

DIR is any folder outside the repository. The city's records take about 90 MB.
"""
import collections, csv, gzip, html, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request, zipfile

OUT = "src/rapid-acquisition/primary-precincts"
AGENT = {"User-Agent": "Mozilla/5.0 (generic research client)"}
MOST_CONTESTS = 2
"""A candidate below the first two with less than this percent of a contest is added to "others"."""
SMALL = 3.0


def get(folder, name, url):
    path = f"{folder}/{name}"
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=300) as answer:
        data = answer.read()
    with open(path, "wb") as out:
        out.write(data)
    time.sleep(0.3)
    return path


def number(text):
    text = str(text or "").replace(",", "").strip()
    return int(text) if text else 0


def plain(markup):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", markup))).strip()


class State:
    """The precincts of one state, numbered in the order they are first met, and what was counted in them."""

    def __init__(self, code, sources):
        self.code, self.sources = code, sources
        self.index, self.precincts = {}, []
        self.districts, self.statewide, self.contests = {}, [], collections.defaultdict(list)
        self.partial, self.elsewhere = {}, set()

    def place(self, key, area, name):
        if key not in self.index:
            self.index[key] = len(self.precincts)
            self.precincts.append([area, name])
        return self.index[key]

    def contest(self, day, rows, expected=None):
        """rows: {precinct index: {candidate: votes}}. Named candidates by votes, then everyone else as one number."""
        total = collections.Counter()
        for votes in rows.values():
            total.update(votes)
        if expected is not None:
            wrong = {name: (total[name], votes) for name, votes in expected.items() if total[name] != votes}
            if wrong:
                raise SystemExit(f"{self.code} {day}: does not add up {wrong}")
        cast = sum(total.values())
        ranked = [(name, votes) for name, votes in total.most_common() if name != "others"]
        people = [name for place, (name, votes) in enumerate(ranked) if place < 2 or votes * 100 >= SMALL * cast]
        lines = [[at, *(votes.get(name, 0) for name in people), sum(count for name, count in votes.items() if name not in people)] for at, votes in sorted(rows.items()) if sum(votes.values()) > 0]
        return {"day": day, "people": people, "rows": lines, "cast": cast}, len(ranked)

    def own(self, district, day, rows, expected=None, seats=1):
        contest, ran = self.contest(day, rows, expected)
        if ran > seats and contest["cast"] > 0 and len(contest["people"]) > 1:
            self.contests[district].append({**contest, **({"seats": seats} if seats > 1 else {})})

    def reaches(self, partial):
        """Districts with most of their voters elsewhere are left out: the part inside would stand for the whole."""
        self.partial = {key: percent for key, percent in partial.items() if percent >= 50}
        self.elsewhere = set(partial) - set(self.partial)

    def write(self):
        for key in self.elsewhere:
            self.districts.pop(key, None), self.contests.pop(key, None)
        for district, found in self.contests.items():
            found.sort(key=lambda one: one["day"], reverse=True)
            del found[MOST_CONTESTS:]
        used = set(at for found in self.contests.values() for one in found for at, *_ in one["rows"]) | set(at for one in self.statewide for at, *_ in one["rows"])
        order = {old: new for new, old in enumerate(sorted(used, key=lambda at: (self.precincts[at][0], natural(self.precincts[at][1]))))}
        renumber = lambda one: {**{key: value for key, value in one.items() if key not in ("rows", "cast")}, "rows": ";".join(" ".join(map(str, row)) for row in sorted([order[row[0]], *row[1:]] for row in one["rows"]))}
        text = lambda value: json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        body = {
            "precincts": "[\n" + ",\n".join(text("|".join(self.precincts[old])) for old in order) + "\n]",
            "districts": "{\n" + ",\n".join(f"{text(name)}:{text(ranges(sorted(order[at] for at in inside if at in order)))}" for name, inside in sorted(self.districts.items())) + "\n}",
            "partial": text(self.partial),
            "statewide": "[\n" + ",\n".join(text(renumber(one)) for one in self.statewide) + "\n]",
            "contests": "{\n" + ",\n".join(f"{text(name)}:{text([renumber(one) for one in found])}" for name, found in sorted(self.contests.items())) + "\n}",
        }
        os.makedirs(OUT, exist_ok=True)
        path = f"{OUT}/{self.code.lower()}.json"
        with open(path, "w", encoding="utf-8") as out:
            out.write("{\n" + f'"readOn":"{time.strftime("%Y-%m-%d")}",\n"state":"{self.code}",\n"sources":{json.dumps(self.sources, ensure_ascii=False)},\n' + ",\n".join(f'"{key}":{value}' for key, value in body.items()) + "\n}\n")
        print(self.code, len(order), "precincts,", len(self.districts), "districts,", len(self.contests), "with a contested primary,", os.path.getsize(path) // 1024, "KB")


def ranges(numbers):
    out = []
    for one in numbers:
        if out and one == out[-1][1] + 1:
            out[-1][1] = one
        else:
            out.append([one, one])
    return " ".join(str(first) if first == last else f"{first}-{last}" for first, last in out)


def natural(text):
    return [int(part) if part.isdigit() else part.lower() for part in re.split(r"(\d+)", text)]


def reach(state, counties):
    """Districts that reach outside these counties, and the percent of their votes for president in 2024 cast inside them."""
    inside, whole = collections.Counter(), collections.Counter()
    with gzip.open(f"data/source/precincts-2024/{state}.psv.gz", "rt", encoding="utf-8") as lines:
        for row in csv.DictReader(lines, delimiter="|", quoting=csv.QUOTE_NONE):
            for chamber in ("LOWER", "UPPER", "HOUSE"):
                for share in filter(None, row[chamber].split(";")):
                    district, _, votes = share.split("=")[0].partition(":")
                    count = sum(map(int, votes.split(":"))) if votes else sum(int(row[side]) for side in ("DEMOCRATIC", "REPUBLICAN", "OTHER"))
                    whole[f"{chamber.lower()}|{district}"] += count
                    if row["COUNTY"] in counties:
                        inside[f"{chamber.lower()}|{district}"] += count
    return {key: round(100 * inside[key] / whole[key]) for key in sorted(inside) if inside[key] * 100 < 99.5 * whole[key]}


def workbook(path, sheet):
    from python_calamine import CalamineWorkbook

    book = CalamineWorkbook.from_path(path)
    return (book.get_sheet_by_name(sheet) if isinstance(sheet, str) else book.get_sheet_by_index(sheet)).to_python()


def cased(name):
    """"SMITH-JONES, ANN M" or "ANN M SMITH-JONES" as "Ann M. Smith-Jones"."""
    if "," in name:
        family, given = name.split(",", 1)
        name = f"{given.strip()} {family.strip()}"
    if name != name.upper():
        return re.sub(r"\s+", " ", name).strip()
    words = [word if re.fullmatch(r"(II|III|IV)", word) else re.sub(r"[A-Z][A-Z]*", lambda part: part[0].capitalize(), word) for word in name.split()]
    words = [f"{word}." if re.fullmatch(r"[A-Z]|Jr|Sr", word) else word for word in words]
    return re.sub(r"\b(Mc|O['’])([a-z])", lambda part: part[1] + part[2].upper(), " ".join(words)).replace("'S", "'s")


# ---- Massachusetts ----
MA_SITE = "https://electionstats.state.ma.us"
MA_OFFICES = {"house": 5, "lower": 8, "upper": 9}
MA_DAYS = {2022: "2022-09-06", 2024: "2024-09-03", 2026: "2026-09-01"}
MA_SENATE = "172905"


def ma_listed(folder, name):
    """[(id, year, district, special)] of one page of results."""
    with open(f"{folder}/{name}", encoding="utf-8") as page:
        parts = re.split(r'<tr[^>]*id="election-id-', page.read())[1:]
    for part in parts:
        cells = [plain(cell) for cell in re.findall(r"<td[^>]*>([\s\S]*?)</td>", part)]
        yield re.match(r"\d+", part).group(), int(cells[0]), cells[2], "special" in cells[3].lower(), len(re.findall(r'<td[^>]*class="[^"]*candidate[^"]*"', part)) - 4


def ma_file(folder, number_):
    with open(f"{folder}/ma-{number_}.csv", encoding="utf-8-sig") as lines:
        head, *rows = [row for row in csv.reader(lines) if any(cell.strip() for cell in row)]
    total = next(row for row in rows if row[0].upper().startswith("TOTAL"))
    return head, [row for row in rows if row[0] and not row[0].upper().startswith("TOTAL")], total


def ma_key(chamber, district):
    if chamber == "house":
        return f"house|MA-{int(re.match(r'[0-9]+', district).group()):02d}"
    name = district.lower().replace("&", "and")
    if chamber == "upper":
        for digit, word in (("1st", "first"), ("2nd", "second"), ("3rd", "third"), ("4th", "fourth"), ("5th", "fifth")):
            name = re.sub(rf"\b{digit}\b", word, name)
    return f"{chamber}|{' '.join(re.sub(r'[^a-z0-9 ]', ' ', name).split())}"


def ma_fetch(folder):
    for chamber, office in MA_OFFICES.items():
        get(folder, f"ma-primary-{chamber}.html", f"{MA_SITE}/elections/search/year_from:2022/year_to:2026/office_id:{office}/stage:Democratic")
        get(folder, f"ma-general-{chamber}.html", f"{MA_SITE}/elections/search/year_from:2026/year_to:2026/office_id:{office}/stage:General")
        wanted = [one[0] for one in ma_listed(folder, f"ma-primary-{chamber}.html") if one[4] > 1 and not one[3]] + [one[0] for one in ma_listed(folder, f"ma-general-{chamber}.html") if not one[3]]
        for one in wanted:
            get(folder, f"ma-{one}.csv", f"{MA_SITE}/elections/download/{one}/precincts_include:1/")
        print("MA", chamber, len(wanted), "files")
    get(folder, f"ma-{MA_SENATE}.csv", f"{MA_SITE}/elections/download/{MA_SENATE}/precincts_include:1/")


def ma_build(folder):
    state = State("MA", [["Massachusetts election statistics, Secretary of the Commonwealth", f"{MA_SITE}/elections/view/{MA_SENATE}/"]])

    def place(row, known=None):
        town, ward, precinct = (cell.strip() for cell in row[:3])
        if known is not None and precinct in ("", "-"):
            # Where one precinct of a town votes in a race, some files give the town alone.
            here = [at for at in known if state.precincts[at][0] == town]
            if len(here) == 1:
                return here[0]
        parts = [f"ward {ward}" if ward not in ("", "-") else "", f"precinct {precinct}" if precinct not in ("", "-") else ""]
        return state.place((town, ward, precinct), town, ", ".join(filter(None, [town, *parts])))

    def rows_of(number_, known=None):
        head, rows, total = ma_file(folder, number_)
        blanks, cast = head.index("Blanks"), len(head) - 1
        names = [re.sub(r"\s+", " ", name).strip() for name in head[3:blanks]]
        names = ["others" if name == "All Others" else name for name in names]
        read = lambda row: collections.Counter({name: number(cell) for name, cell in zip(names, row[3:blanks])})
        out = {}
        for row in rows:
            if len(row) <= cast or not row[cast].strip():
                continue
            at = place(row, known)
            if at in out:
                raise SystemExit(f"MA {number_}: {row[:3]} twice")
            out[at] = read(row)
        return out, read(total)

    rows, total = rows_of(MA_SENATE)
    contest, _ = state.contest(MA_DAYS[2026], rows, total)
    state.statewide.append({"id": "ma-senate-2026", **contest})
    for chamber in MA_OFFICES:
        seen = {}
        for number_, _, district, special, _ in ma_listed(folder, f"ma-general-{chamber}.html"):
            if special:
                continue
            key = ma_key(chamber, district)
            state.districts[key] = [place(row) for row in ma_file(folder, number_)[1]]
            for at in state.districts[key]:
                if at in seen:
                    raise SystemExit(f"MA {state.precincts[at]} votes in {key} and {seen[at]}")
                seen[at] = key
        missing = [at for at in rows if at not in seen]
        if missing:
            raise SystemExit(f"MA {chamber}: {len(missing)} precincts in no district, such as {state.precincts[missing[0]]}")
        for number_, year, district, special, people in ma_listed(folder, f"ma-primary-{chamber}.html"):
            if special or people < 2:
                continue
            key = ma_key(chamber, district)
            state.own(key, MA_DAYS[year], *rows_of(number_, state.districts[key]))
    state.write()


# ---- Minnesota ----
MN_SITE = "https://electionresultsfiles.sos.mn.gov"
MN_DAYS = {"20260811": "2026-08-11", "20240813": "2024-08-13", "20220809": "2022-08-09"}


def mn_fetch(folder):
    for day in MN_DAYS:
        for name in ("PrctTbl.txt", "allracesbyprecinct.txt", "cntytbl.txt"):
            get(folder, f"mn-{day}-{name}", f"{MN_SITE}/{day}/{name}")


def mn_build(folder):
    state = State("MN", [["Minnesota Secretary of State, results by precinct", "https://electionresults.sos.mn.gov/"]])
    read = lambda day, name: [line.split(";") for line in open(f"{folder}/mn-{day}-{name}", encoding="cp1252", errors="replace").read().splitlines() if line.strip()]
    for day, date in MN_DAYS.items():
        counties = {row[0]: row[1].strip() for row in read(day, "cntytbl.txt")}
        names = {}
        for county, precinct, name, congress, legislative, *_ in read(day, "PrctTbl.txt"):
            at = names[county, precinct] = state.place((county, name), counties[county], name.strip())
            if day == "20260811":
                for key in (f"house|MN-{int(congress):02d}", f"lower|{legislative.lower()}", f"upper|{int(legislative[:-1])}"):
                    state.districts.setdefault(key, []).append(at)
        races = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
        for row in read(day, "allracesbyprecinct.txt"):
            if row[10] == "DFL":
                races[row[4]][names[row[1], row[2]]][re.sub(r"\s*[\[(\"][^\])\"]*[\])\"]", "", row[7]).strip()] += number(row[13])
        for office, rows in races.items():
            if office == "U.S. Senator" and day == "20260811":
                contest, _ = state.contest(date, rows)
                state.statewide.append({"id": "mn-senate-2026", **contest})
            found = re.fullmatch(r"U\.S\. Representative District (\d+)|State Senator District (\d+)|State Representative District (\d+[AB])", office)
            if found:
                state.own(f"house|MN-{int(found[1]):02d}" if found[1] else f"upper|{int(found[2])}" if found[2] else f"lower|{found[3].lower()}", date, rows)
    state.write()


# ---- North Carolina ----
NC_DAYS = {"20260303": "2026-03-03", "20240305": "2024-03-05"}
"""Congressional lines were redrawn in 2023 and, for two districts, in 2025; the legislature's in 2023."""
NC_NEW_LINES = {"house|NC-01", "house|NC-03"}


def nc_fetch(folder):
    for day, date in NC_DAYS.items():
        get(folder, f"nc-{day}.zip", f"https://s3.amazonaws.com/dl.ncsbe.gov/ENRS/{date.replace('-', '_')}/results_pct_{day}.zip")


def nc_build(folder):
    state = State("NC", [["North Carolina State Board of Elections, results by precinct", "https://www.ncsbe.gov/results-data/election-results/historical-election-results-data"]])
    for day, date in NC_DAYS.items():
        with zipfile.ZipFile(f"{folder}/nc-{day}.zip") as box:
            text = box.read(box.namelist()[0]).decode("utf-8", "replace")
        races = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
        for row in csv.DictReader(io.StringIO(text), delimiter="\t"):
            found = re.fullmatch(r"(US|NC) (HOUSE OF REPRESENTATIVES|STATE SENATE) DISTRICT (\d+) \(DEM\)", row["Contest Name"].strip())
            if not found:
                continue
            key = f"house|NC-{int(found[3]):02d}" if found[1] == "US" else f"{'lower' if found[2].startswith('HOUSE') else 'upper'}|{int(found[3])}"
            if day == "20240305" and key in NC_NEW_LINES:
                continue
            county, name = row["County"].strip().title().replace("Mcdowell", "McDowell"), row["Precinct"].strip()
            if row.get("Real Precinct", "Y").strip() == "N":
                name = f"{name} (counted for the whole county)"
            races[key][state.place((county, name), county, name)][row["Choice"].strip()] += number(row["Total Votes"])
        for key, rows in races.items():
            state.own(key, date, rows)
    state.write()


# ---- New York City ----
NY_SITE = "https://www.vote.nyc"
NY_PAGES = {"2026": f"{NY_SITE}/page/election-results-summary", "2024": f"{NY_SITE}/page/election-results-summary-2024"}
NY_DAYS = {"20260623": "2026-06-23", "20240625": "2024-06-25"}
NY_RECORDS = f"{NY_SITE}/sites/default/files/pdf/election_results/2025/20250624Primary%20Election/rcv/2025_Primary_CVR_2025-07-17.zip"
NY_FINAL = ("Zohran Kwame Mamdani", "Andrew M. Cuomo")
NY_MAYOR = {"Zohran Kwame Mamdani": 469642, "Andrew M. Cuomo": 387137, "Brad Lander": 120634, "Adrienne E. Adams": 44192}
NY_LAST_ROUND = {"Zohran Kwame Mamdani": 573169, "Andrew M. Cuomo": 443229}
BOROUGHS = {"New York": "Manhattan", "Bronx": "The Bronx", "Kings": "Brooklyn", "Queens": "Queens", "Richmond": "Staten Island"}
NY_OFFICES = {"Representative in Congress": "house", "State Senator": "upper", "Member of the Assembly": "lower"}


def ny_files(folder):
    """The files by election district: contested Democratic primaries, and the general election of 2026 for the districts' lines."""
    for year, page in NY_PAGES.items():
        with open(f"{folder}/ny-{year}.html", encoding="utf-8") as text:
            links = sorted(set(html.unescape(link) for link in re.findall(r'href="([^"]+EDLevel\.csv)"', text.read())))
        for link in links:
            found = re.search(r"/(\d{8})(Primary|General) Election/(\w+?)(Crossover|New York|Bronx|Kings|Queens|Richmond) (Democratic )?(Representative in Congress|State Senator|Member of the Assembly) ", urllib.parse.unquote(link))
            if not found or found[4] == "Crossover":
                continue
            day, kind, democratic = found[1], found[2], bool(found[5])
            if day in NY_DAYS and democratic or day.startswith("202611") and kind == "General":
                yield day, kind, link, f"ny-{day}-{os.path.basename(link).replace(' ', '-')}"


def ny_fetch(folder):
    for year, page in NY_PAGES.items():
        get(folder, f"ny-{year}.html", page)
    files = list(ny_files(folder))
    for _, _, link, name in files:
        get(folder, name, NY_SITE + urllib.parse.quote(urllib.parse.unquote(link)))
    get(folder, "ny-2025-records.zip", NY_RECORDS)
    print("NY", len(files), "files")


def ny_rows(path):
    """Every line repeats the headings and then gives its own cells."""
    with open(path, encoding="utf-8-sig") as lines:
        for row in csv.reader(lines):
            half = row[len(row) // 2:]
            if len(half) == 11 and half[0] != "AD":
                yield half


def ny_mayor(folder):
    """First choices, and each ballot's vote between the last two standing, by election district."""
    kept = f"{folder}/ny-mayor-2025.json"
    if os.path.exists(kept):
        with open(kept, encoding="utf-8") as read:
            return json.load(read)
    from python_calamine import CalamineWorkbook

    first, last = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    with zipfile.ZipFile(f"{folder}/ny-2025-records.zip") as box:
        sheet = lambda name: CalamineWorkbook.from_filelike(io.BytesIO(box.read(name))).get_sheet_by_index(0)
        names = {str(row[0]): str(row[1]) for row in sheet(next(name for name in box.namelist() if name.endswith("To_Name.xlsx"))).to_python()[1:]}
        for name in sorted(name for name in box.namelist() if re.search(r"2025P\d", name)):
            rows = iter(sheet(name).iter_rows())
            head = [str(cell) for cell in next(rows)]
            choices = [at for _, at in sorted((title, at) for at, title in enumerate(head) if title.startswith("DEM Mayor Choice"))]
            for row in rows:
                if not choices:
                    break
                got = live = None
                for mark in (str(row[at]) for at in choices):
                    if mark in ("undervote", ""):
                        continue
                    if mark == "overvote":
                        break
                    person = names.get(mark, mark)
                    got = got or person
                    live = live or (person if person in NY_FINAL else None)
                if got:
                    first[row[head.index("Precinct")]]["others" if got == "Write-in" else got] += 1
                if live:
                    last[row[head.index("Precinct")]][live] += 1
            print(name, flush=True)
    with open(kept, "w", encoding="utf-8") as out:
        json.dump({"first": first, "last": last}, out)
    return {"first": first, "last": last}


def ny_build(folder):
    state = State("NY", [["New York City Board of Elections, results by election district", NY_PAGES["2026"]], ["Cast vote records of the 2025 primary", f"{NY_SITE}/page/election-results-summary-2025"]])
    borough = {}

    def place(assembly, district):
        assembly, district = int(assembly), int(district)
        return state.place((assembly, district), borough.get((assembly, district)) or borough[assembly], f"AD {assembly}, ED {district}")

    races, seats = {}, collections.defaultdict(set)
    files = list(ny_files(folder))
    for _, _, _, name in files:
        for assembly, district, county, *_ in ny_rows(f"{folder}/{name}"):
            borough[int(assembly), int(district)] = borough.setdefault(int(assembly), BOROUGHS[county]) and BOROUGHS[county]
    for day, kind, link, name in files:
        for assembly, district, county, status, _, _, office, number_, _, unit, tally in ny_rows(f"{folder}/{name}"):
            chamber = NY_OFFICES[office]
            key = f"house|NY-{int(number_):02d}" if chamber == "house" else f"{chamber}|{int(number_)}"
            at = place(assembly, district)
            if kind == "General":
                seats[key].add(at)
            elif unit not in ("Public Counter", "Manually Counted Emergency", "Absentee / Military", "Federal", "Affidavit"):
                races.setdefault((key, day), collections.defaultdict(collections.Counter))[at]["others" if re.search(r"write-?in|^scattered$", unit, re.I) else unit.strip()] += number(tally)
    state.districts = {key: sorted(inside) for key, inside in seats.items()}
    counts = ny_mayor(folder)
    for id_, rows, expected in (("ny-mayor-2025", counts["first"], NY_MAYOR), ("ny-mayor-2025-final", counts["last"], NY_LAST_ROUND)):
        placed = {}
        for label, votes in rows.items():
            found = re.fullmatch(r"AD: (\d+) ED: (\d+)", label)
            placed[place(found[1], found[2])] = collections.Counter(votes)
        contest, _ = state.contest("2025-06-24", placed, expected)
        state.statewide.append({"id": id_, **contest})
    for (key, day), rows in races.items():
        state.own(key, NY_DAYS[day], rows)
    # An election district's own number gives its Assembly district. Where the files of 2026 leave out one that was used in
    # 2025, nothing says which Senate or House seat it is in.
    lower = {at for key, inside in state.districts.items() if key.startswith("lower") for at in inside}
    for (assembly, _), at in state.index.items():
        if at not in lower:
            state.districts[f"lower|{assembly}"].append(at)
    state.reaches(reach("ny", ("36005", "36047", "36061", "36081", "36085")))
    placed = {at for key, inside in state.districts.items() if key.startswith("upper") for at in inside}
    lost = [row for row in state.statewide[0]["rows"] if row[0] not in placed]
    print("NY", len(lost), "election districts of 2025 with", sum(sum(row[1:]) for row in lost), "votes are not in the 2026 files")
    state.write()


# ---- Maryland ----
MD_FILE = "https://elections.maryland.gov/elections/2026/election_data/GP26_AllPrecinctsDemocratic.csv"
MD_DAY = "2026-06-23"


def md_fetch(folder):
    get(folder, "md-2026.csv", MD_FILE)


def md_build(folder):
    state = State("MD", [["Maryland State Board of Elections, results by precinct", "https://elections.maryland.gov/elections/2026/election_data/index.html"]])
    races, winners = collections.defaultdict(lambda: collections.defaultdict(collections.Counter)), collections.defaultdict(set)
    with open(f"{folder}/md-2026.csv", encoding="utf-8-sig") as lines:
        for row in csv.DictReader(lines):
            row = {key.strip(): value for key, value in row.items() if key}
            district = lambda text: re.sub(r"^0+", "", text.strip()).lower()
            county, name = row["County Name"].strip(), row["Election District - Precinct"].strip()
            at = state.place((county, name), county, f"Precinct {name}")
            office, number_ = row["Office Name"].strip(), row["Office District"].strip()
            if office == "Governor / Lt. Governor":
                for key in (f"house|MD-{int(row['Congressional']):02d}", f"upper|{re.match(r'[0-9]+', district(row['Legislative'])).group()}", f"lower|{district(row['Legislative'])}"):
                    state.districts.setdefault(key, set()).add(at)
            key = {"U.S. Congress": f"house|MD-{number_}", "State Senator": f"upper|{district(number_)}", "House of Delegates": f"lower|{district(number_)}"}.get(office)
            if key is None:
                continue
            person = row["Candidate Name"].strip()
            races[key][at]["others" if person == "Other Write-Ins" else person] += sum(number(value) for column, value in row.items() if column.endswith("Votes"))
            if row["Winner"].strip() == "Y":
                winners[key].add(person)
    for key, rows in races.items():
        state.own(key, MD_DAY, rows, seats=max(1, len(winners[key])))
    state.write()


# ---- Rhode Island ----
RI_FILE = "https://elections.ri.gov/sites/g/files/xkgbur756/files/2026-10/Prim26_CSV_ResultsEXPORT.csv"
RI_DAY = "2026-09-09"


def ri_fetch(folder):
    get(folder, "ri-2026.csv", RI_FILE)


def ri_build(folder):
    state = State("RI", [["Rhode Island Board of Elections, results by precinct", "https://elections.ri.gov/elections/previous-election-results"]])
    with open(f"{folder}/ri-2026.csv", encoding="latin-1") as lines:
        offices, parties, people, *rows = list(csv.reader(lines))
    races = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    keys = []
    for office in offices:
        found = re.fullmatch(r"DEM (Senator in Congress|Governor|Representative in Congress District (\d+)|Senator in General Assembly District (\d+)|Representative in General Assembly District (\d+))", office.strip())
        keys.append(None if not found else f"house|RI-{int(found[2]):02d}" if found[2] else f"upper|{int(found[3])}" if found[3] else f"lower|{int(found[4])}" if found[4] else "ri-senate-2026" if found[1].startswith("Senator") else "ri-governor-2026")
    totals = collections.defaultdict(collections.Counter)
    # Each precinct has three lines, for the ways of voting; they are added together.
    for row in rows:
        if len(row) < len(offices) or not row[2].strip():
            continue
        name = row[2].strip()
        town, whole = re.sub(r"\s+\d+$", "", name), row[1] == "Total:"
        at = None if whole else state.place(row[1], town, f"{name} (counted for the whole county)" if "Federal" in name else name)
        for key, person, cell in zip(keys, people, row):
            person = re.sub(r"\*$", "", person).strip().replace("Mu\u00ef\u00bf\u00bdoz", "Mu\u00f1oz")
            if key and person not in ("OVER VOTES", "UNDER VOTES"):
                (totals[key] if whole else races[key][at])["others" if re.search("write", person, re.I) else person] += number(cell)
    for key, by_precinct in races.items():
        if key.startswith("ri-"):
            state.statewide.append({"id": key, **state.contest(RI_DAY, by_precinct, totals[key])[0]})
        else:
            state.districts[key] = [at for at, votes in by_precinct.items() if sum(votes.values()) > 0]
            state.own(key, RI_DAY, by_precinct, totals[key])
    state.write()


# ---- Philadelphia ----
PA_SITE = "https://vote.phila.gov"
PA_FILES = {"2026-05-19": f"{PA_SITE}/media/2026_Primary_Results_Major_Office.xlsx", "2024-04-23": f"{PA_SITE}/media/24_Primary_Totals.xlsx", "2023-05-16": f"{PA_SITE}/media/2023_Primary_Results.xlsx", "2022-05-17": f"{PA_SITE}/files/raw-data/2022_Primary_Results_Major_Office.xlsx"}


def pa_fetch(folder):
    for day, url in PA_FILES.items():
        get(folder, f"pa-{day}.xlsx", url)


def pa_build(folder):
    state = State("PA", [["Philadelphia City Commissioners, results by division", f"{PA_SITE}/resources-data/past-election-results/archived-data-sets/"]])
    for day in PA_FILES:
        path = f"{folder}/pa-{day}.xlsx"
        try:
            rows = workbook(path, "Totals")
        except Exception:
            rows = workbook(path, 0)
        head = [re.sub(r"\s+", " ", str(cell)).strip() for cell in rows[0]]
        races, expected = collections.defaultdict(lambda: collections.defaultdict(collections.Counter)), collections.defaultdict(collections.Counter)
        columns = []
        for index, title in enumerate(head):
            found = re.fullmatch(r"(.*?) ?-? ?DEM - (.*)", title)
            office = found and found[1].strip(" -")
            which = office and re.fullmatch(r"(MAYOR)|(REPRESENTATIVE IN CONGRESS|SENATOR IN THE GENERAL ASSEMBLY|REPRESENTATIVE IN THE GENERAL ASSEMBLY)\D*(\d+)\D* DISTRICT.*", office)
            if which:
                key = "pa-philadelphia-mayor-2023" if which[1] else f"house|PA-{int(which[3]):02d}" if which[2].endswith("CONGRESS") else f"{'upper' if which[2].startswith('SEN') else 'lower'}|{int(which[3])}"
                columns.append((index, key, "others" if "write" in found[2].lower() else cased(found[2])))
        places = {chamber: next((at for at, title in enumerate(head) if re.fullmatch(words, title, re.I)), None) for chamber, words in (("house", r"Cong"), ("upper", r"(St ?)?Sen"), ("lower", r"(St ?)?Rep"))}
        for row in rows[1:]:
            title = str(row[0]).strip()
            division, overseas = re.fullmatch(r"(\d+)-(\d+)", title), re.fullmatch(r"(\d)(?:nd|rd|th) (?:Congressional|CD)", title, re.I)
            if not division and not overseas and "TOTAL" not in title.upper():
                raise SystemExit(f"PA {day}: what is {title}?")
            if overseas:
                at = state.place(("overseas", int(overseas[1])), "Philadelphia", "Overseas voters (counted for the whole county)")
            if division:
                at = state.place((int(division[1]), int(division[2])), "Philadelphia", f"Ward {int(division[1])}, division {int(division[2])}")
                for chamber, column in places.items():
                    if day == "2026-05-19" and column is not None and str(row[column]).strip():
                        number_ = int(float(row[column]))
                        state.districts.setdefault(f"house|PA-{number_:02d}" if chamber == "house" else f"{chamber}|{number_}", set()).add(at)
            for index, key, person in columns:
                votes = int(float(row[index] or 0))
                if division or overseas and votes:
                    races[key][at][person] += votes
                elif not overseas:
                    expected[key][person] += votes
        print("PA", day, len(races), "contests", {chamber: head[at] if at is not None else None for chamber, at in places.items()})
        for key, by_division in races.items():
            if key.startswith("pa-"):
                state.statewide.append({"id": key, **state.contest(day, by_division, expected[key])[0]})
            else:
                state.own(key, day, by_division, expected[key])
    state.reaches(reach("pa", ("42101",)))
    state.write()


# ---- Maine ----
ME_SITE = "https://www.maine.gov/sos"
ME_PAGE = f"{ME_SITE}/elections-voting/election-results-data"
ME_FILES = {"senate": "US_Senate_DEM_-_FINAL", "lower": "Rep_to_the_Legislature_DEM_-_FINAL", "upper": "State_Senate_DEM_-_FINAL", "house": "Rep_to_Congress_Dist_1_FINAL"}
ME_DAY = "2026-06-09"
ME_COUNTIES = {"AND": "Androscoggin", "ARO": "Aroostook", "CUM": "Cumberland", "FRA": "Franklin", "HAN": "Hancock", "KEN": "Kennebec", "KNO": "Knox", "LIN": "Lincoln", "OXF": "Oxford", "PEN": "Penobscot", "PIS": "Piscataquis", "SAG": "Sagadahoc", "SOM": "Somerset", "WAL": "Waldo", "WAS": "Washington", "YOR": "York"}


def me_fetch(folder):
    # The office's site turns away anything that does not look like a browser, so these are saved from its page by hand.
    missing = [name for name in ME_FILES.values() if not os.path.exists(f"{folder}/me-{name}.xlsx")]
    if missing:
        raise SystemExit(f"ME: save {', '.join(missing)} from {ME_PAGE} as me-<name>.xlsx in {folder}")


def me_build(folder):
    """Maine counts by town. A town split between two districts tells nothing about either, so only districts of whole towns get
    the statewide counts: those where each town cast as many ballots in the seat's file as in the whole state's, give or take
    one percent, because the files put a town's few neighbors without a government of their own under different headings."""
    state = State("ME", [["Maine Secretary of State, results by town", ME_PAGE]])
    text = lambda cell: str(cell).strip()

    count = lambda cell: int(cell or 0)
    town_of = lambda name: re.sub(r"[/ ]Twps?$", "", name.split("/")[0]).lower()
    rows = workbook(f"{folder}/me-{ME_FILES['senate']}.xlsx", 0)
    head = next(row for row in rows if "BLANK" in map(text, row))
    blank = [text(cell) for cell in head].index("BLANK")
    people = [cased(text(cell)) for cell in head[2:blank]]
    votes, ballots, towns, total = {}, {}, {}, None
    for row in rows:
        read = lambda: collections.Counter(dict(zip(people, map(count, row[2:blank]))))
        if text(row[1]) == "STATE TOTAL":
            total = read()
        elif text(row[1]) == "STATE UOCAVA":
            votes[state.place("abroad", "Maine", "Voters abroad (counted for the whole county)")] = read()
        elif text(row[0]) in ME_COUNTIES:
            at = state.place((text(row[0]), text(row[1])), ME_COUNTIES[text(row[0])], text(row[1]))
            votes[at], ballots[at] = read(), count(row[blank + 1])
            towns[text(row[0]), town_of(text(row[1]))] = at
    state.statewide.append({"id": "me-senate-2026", **state.contest(ME_DAY, votes, total)[0]})
    # Nobody ran against the first district's member, so its file serves only to say which towns it has; the second has the rest.
    first = {towns[text(row[1]), town_of(text(row[2]))]: count(row[5]) for row in workbook(f"{folder}/me-{ME_FILES['house']}.xlsx", 0) if text(row[1]) in ME_COUNTIES}
    split = [state.precincts[at] for at, cast in first.items() if abs(ballots[at] - cast) > max(2, cast / 100)]
    if split:
        raise SystemExit(f"ME: in both congressional districts {split}")
    state.districts["house|ME-01"], state.districts["house|ME-02"] = sorted(first), sorted(set(ballots) - set(first))
    for chamber in ("lower", "upper"):
        races, totals, people, blank, whole = collections.defaultdict(lambda: collections.defaultdict(collections.Counter)), {}, [], 0, collections.defaultdict(lambda: True)
        key = None
        for row in workbook(f"{folder}/me-{ME_FILES[chamber]}.xlsx", 0):
            if text(row[0]) == "DIS":
                blank = [text(cell) for cell in row].index("BLANK")
                people = [cased(text(cell)) for cell in row[3:blank]]
            elif isinstance(row[0], float):
                key, county, town = f"{chamber}|{int(row[0])}", text(row[1]), text(row[2])
                if town == "STATE UOCAVA":
                    at = state.place(("abroad", key), "Maine", "Voters abroad (counted for the whole county)")
                else:
                    at, cast = towns.get((county, town_of(town))), count(row[blank + 1])
                    if cast == 0:
                        continue
                    if at is not None and abs(ballots[at] - cast) <= max(2, ballots[at] / 100):
                        state.districts.setdefault(key, []).append(at)
                    else:
                        whole[key] = whole[key] and at is None and cast <= 20
                        at = state.place((county, town, key), ME_COUNTIES[county], town if at is None else f"{town}, the part in this district")
                races[key][at].update(dict(zip(people, map(count, row[3:blank]))))
            elif text(row[2]) == "Total" and key:
                totals[key] = dict(zip(people, map(count, row[3:blank])))
        for key, rows in races.items():
            state.own(key, ME_DAY, rows, totals.get(key))
            if not whole[key]:
                state.districts.pop(key, None)
        print("ME", chamber, len(races), "districts,", sum(whole[key] for key in races), "of whole towns")
    state.write()


STATES = {"MA": (ma_fetch, ma_build), "MN": (mn_fetch, mn_build), "NC": (nc_fetch, nc_build), "NY": (ny_fetch, ny_build), "MD": (md_fetch, md_build), "RI": (ri_fetch, ri_build), "PA": (pa_fetch, pa_build), "ME": (me_fetch, me_build)}

if __name__ == "__main__":
    command, folder, *only = sys.argv[1:]
    os.makedirs(folder, exist_ok=True)
    for code, (fetch, build) in STATES.items():
        if not only or code in only:
            (fetch if command == "fetch" else build)(folder)
