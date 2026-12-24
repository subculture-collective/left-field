#!/usr/bin/env python3
"""Mississippi's 2024 presidential vote by precinct, with the legislative districts adopted on December 11, 2026.

    uv run --no-project --with pypdf --with numpy python -I scripts/build-mississippi-2027-lines.py CACHE

The Legislature drew new districts for the 2027 elections in Joint Resolutions 1 and 201. The resolutions list the
precincts of each district by their 2020 Census names, and mark the ones that two districts share. Which blocks of a
shared precinct belong to which district is only filed on paper, but the state's map office publishes a map of each
district as a PDF that carries its outline and its place on the earth. This reads the outlines, finds the district of
every Census block, and checks the result against the resolutions' lists: each precinct has to lie in the districts
that name it, and in no other.

It writes three files: a line for each precinct of the 2024 returns, with its votes and how many adults it has in each
new district; the people in each combination of county, city and district, as data/source/district-areas-2026 has them
for the other states; and where the people of each new district lived before, with the old district's own vote. A precinct renamed since 2020 is placed
among its county's unclaimed precincts, by the districts its voters chose legislators in in 2023, and marked.

CACHE is a folder outside the repository; the resolutions, the 174 maps and the Census files are downloaded there when
missing (600 MB).
"""
import collections
import csv
import difflib
import gzip
import hashlib
import html
import io
import json
import math
import os
import re
import sys
import time
import urllib.request
import zipfile

import numpy
import pypdf
from pypdf.generic import ContentStream

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SOURCES = os.path.join(ROOT, "data", "source", "rapid")
OUT = os.path.join(SOURCES, "district-presidential-2024", "ms", "2024-11-05-precinct-votes-by-2027-district.tsv.gz")
PARTS = os.path.join(ROOT, "data", "source", "district-areas-2026", "ms-2027-parts.psv.gz")
ORIGINS = os.path.join(ROOT, "src", "rapid-acquisition", "mississippi-2027-districts.json")
BILLS = "https://billstatus.lbo.ms.gov/documents/"
MAPS = "https://maris.mississippi.edu/MARISdata/Redistricting/Proposed2026"
CENSUS = "https://www2.census.gov/programs-surveys/decennial"
CHAMBERS = {"lower": ("jr1.htm", 122, "h", "MS_House_2026"), "upper": ("jr201.htm", 52, "s", "MS_Senate_2026")}
FILES = {
    "jr1.htm": BILLS + "ZG9jdW1lbnRzLzIwMjYzRS9odG1sL0pSL0pSMDAwMVBTLmh0bQ",
    "jr201.htm": BILLS + "ZG9jdW1lbnRzLzIwMjYzRS9odG1sL0pSL0pSMDIwMVBTLmh0bQ",
    "ms2020.pl.zip": f"{CENSUS}/2020/data/01-Redistricting_File--PL_94-171/Mississippi/ms2020.pl.zip",
    "sldl_2022.zip": f"{CENSUS}/rdo/mapping-files/2023/2022-state-legislative-bef/sldl_2022.zip",
    "sldu_2022.zip": f"{CENSUS}/rdo/mapping-files/2023/2022-state-legislative-bef/sldu_2022.zip",
    "sldl26.zip": f"{CENSUS}/rdo/mapping-files/2027/2026-state-legislative-bef/sldl26.zip",
    "sldu26.zip": f"{CENSUS}/rdo/mapping-files/2027/2026-state-legislative-bef/sldu26.zip",
    "cd120.zip": f"{CENSUS}/rdo/mapping-files/2027/120-congressional-district-befs/cd120.zip",
    **{f"h{number}.pdf": f"{MAPS}/House2026/House2026Districts/Hou26_Dist_{number}.pdf" for number in range(1, 123)},
    **{f"s{number}.pdf": f"{MAPS}/Senate2026/Senate2026Districts/Sen26_Dist_{number}.pdf" for number in range(1, 53)},
}
STATEWIDE = (466667, 747744, 13596)


def download(cache):
    for name, url in FILES.items():
        path = os.path.join(cache, name)
        for attempt in range(5):
            if os.path.exists(path):
                break
            try:
                request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (district-lines reader)"})
                with urllib.request.urlopen(request, timeout=300) as answer, open(path + ".part", "wb") as out:
                    while chunk := answer.read(1 << 20):
                        out.write(chunk)
                os.rename(path + ".part", path)
            except OSError:
                time.sleep(5 * (attempt + 1))


# --- the Census blocks and the precincts of 2020 ---

def letters(name):
    """One spelling for a precinct: 'No. 07 Fire Station' and 'No.7 fire station'."""
    return re.sub(r"[^a-z0-9]", "", re.sub(r"\b0+(?=\d)", "", name.lower()))


def census(cache):
    counties, precincts, blocks, record = {}, {}, {}, {}
    with zipfile.ZipFile(os.path.join(cache, "ms2020.pl.zip")) as file:
        for line in io.TextIOWrapper(file.open("msgeo2020.pl"), "latin-1"):
            cell = line.split("|")
            if cell[2] == "050":
                counties[cell[14]] = cell[86]
            elif cell[2] == "700":
                precincts[cell[9]] = cell[86]
            elif cell[2] == "750":
                record[cell[7]] = cell[9]
                blocks[cell[9]] = [cell[14], "28" + cell[14] + cell[77], int(cell[90]), 0, float(cell[92]), float(cell[93]), f"P28{cell[29]}" if cell[30][0] in "CU" else ""]
        # The second file's first table after the five it shares with every line is the race of adults; its first cell counts them.
        for line in io.TextIOWrapper(file.open("ms000022020.pl"), "latin-1"):
            cell = line.split("|", 6)
            if cell[4] in record:
                blocks[record[cell[4]]][3] = int(cell[5])
    return counties, precincts, blocks


def block_list(cache, name):
    with zipfile.ZipFile(os.path.join(cache, name)) as file:
        member = next((item for item in file.namelist() if "28_MS" in item), None) or next(item for item in file.namelist() if item.startswith("National"))
        rows = [line.split(",") for line in io.TextIOWrapper(file.open(member), "latin-1") if line.startswith("28")]
    return {row[0]: row[-1].strip() for row in rows}


# --- the resolutions ---

# The resolutions' spelling, and the one the Census has.
RESPELLED = {"elliot": "elliott", "franklinbaptistchurch": "frankinbaptistchurch", "firstpresbyterian": "1stpresbyterian", "southavensouth": "southhavensouth", "southavennorth": "southhavennorth",
             "southavenwest": "southhavenwest", "northkilmichael": "northkilmicheal", "shiloh": "shilioh", "villamaria": "villiamaria"}


def resolution(path, count, counties, precincts):
    """The districts that name each precinct."""
    with open(path, encoding="utf-8") as file:
        text = html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"<(script|style)[\s\S]*?</\1>", "", re.sub(r"<(br|/p|/div)[^>]*>", "\n", file.read()))))
    text = re.sub(r"\s+", " ", text)
    text = text[text.index("composed as follows"):]
    parts = re.split(r"DISTRICT (\d+)\b", text[:text.index("BE IT FURTHER RESOLVED")])[1:]
    if [int(number) for number in parts[::2]] != list(range(1, count + 1)):
        raise SystemExit(f"{path} does not list every district once")
    codes = {letters(name): code for code, name in counties.items()}
    own = collections.defaultdict(lambda: collections.defaultdict(list))
    for code, name in precincts.items():
        own[code[2:5]][letters(name)].append(code)
    named = collections.defaultdict(set)
    for district, body in zip(parts[::2], parts[1::2]):
        # "Attala: McCool Precinct" lacks the word County.
        body = re.sub(r"\bAttala:", "Attala County:", body)
        for found in re.finditer(r"([A-Z][A-Za-z ]+?) County\s*(?:-|:)?\s*(.*?)(?=(?:[A-Z][A-Za-z]+(?: Davis)?(?: [A-Z][a-z]+)? County\s*(?:-|:|\.))|$)", body):
            county, rest = codes[letters(found[1])], re.sub(r"\s*Precincts?\s*\.?$", "", found[2].strip().rstrip("."))
            if rest in ("", "All"):
                for code in precincts:
                    if code[2:5] == county:
                        named[code].add(district)
                continue
            for name in filter(None, (part.strip() for part in re.split(r",| and (?=[^,]*$)", rest))):
                key = letters(name.replace("(part)", ""))
                codes_named = own[county].get(key) or own[county].get(RESPELLED.get(key, ""))
                if not codes_named:
                    raise SystemExit(f"{path}: {counties[county]} County has no precinct {name}")
                for code in codes_named:
                    named[code].add(district)
    if missing := [precincts[code] for code in precincts if code not in named]:
        raise SystemExit(f"{path} leaves out {missing}")
    return named


# --- the maps ---

def times(a, b):
    return (a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5])


def drawn(reader, content, resources, matrix, layer, wanted, out):
    """Every filled shape on the layer, as rings of points on the page."""
    def at(key):
        return (resources.get(key) or pypdf.generic.DictionaryObject()).get_object()

    def called(item):
        return str(item.get_object().get("/Name") or "")

    saved, marks, rings = [], [], []
    for operands, operator in ContentStream(content, reader).operations:
        if operator == b"q":
            saved.append(matrix)
        elif operator == b"Q":
            matrix = saved.pop()
        elif operator == b"cm":
            matrix = times([float(value) for value in operands], matrix)
        elif operator in (b"BDC", b"BMC"):
            marks.append(layer)
            if operator == b"BDC" and operands[0] == "/OC" and operands[1] in at("/Properties"):
                layer = called(at("/Properties")[operands[1]])
        elif operator == b"EMC":
            layer = marks.pop()
        elif operator in (b"m", b"l", b"c", b"v", b"y"):
            x, y = float(operands[-2]), float(operands[-1])
            point = (matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5])
            rings.append([point]) if operator == b"m" else rings[-1].append(point)
        elif operator in (b"f", b"F", b"f*", b"B", b"B*", b"b", b"b*"):
            if rings and layer == wanted:
                out.append(rings)
            rings = []
        elif operator in (b"S", b"s", b"n"):
            rings = []
        elif operator == b"Do":
            item = at("/XObject")[operands[0]].get_object()
            if item.get("/Subtype") == "/Form":
                inner = (item.get("/Resources") or resources).get_object()
                drawn(reader, item, inner, times([float(value) for value in item.get("/Matrix", [1, 0, 0, 1, 0, 0])], matrix), called(item["/OC"]) if "/OC" in item else layer, wanted, out)


def outline(path, layer):
    """The district's rings in degrees. The map is drawn in plain longitude and latitude."""
    reader = pypdf.PdfReader(path)
    page, shapes = reader.pages[0], []
    drawn(reader, page.get_contents(), page["/Resources"].get_object(), (1, 0, 0, 1, 0, 0), "", layer, shapes)
    view = page["/VP"][0].get_object()
    box, corners = [float(value) for value in view["/BBox"]], [float(value) for value in view["/Measure"]["/GPTS"]]
    if "GEOGCS" not in str(view["/Measure"]["/GCS"].get("/Type")):
        raise SystemExit(f"{path} is not drawn in degrees")
    (left, right), (low, high) = sorted(box[::2]), sorted(box[1::2])
    south, north, west, east = min(corners[::2]), max(corners[::2]), min(corners[1::2]), max(corners[1::2])
    # The small map of the state in the corner has the same layer.
    inside = [rings for rings in shapes if all(left - 2 <= x <= right + 2 and low - 2 <= y <= high + 2 for ring in rings for x, y in ring)]
    if len(inside) != 1:
        raise SystemExit(f"{path} has {len(inside)} outlines")
    return [numpy.array([(west + (x - left) / (right - left) * (east - west), south + (y - low) / (high - low) * (north - south)) for x, y in ring]) for ring in inside[0]]


def within(rings, longitude, latitude):
    result = numpy.zeros(len(longitude), bool)
    for ring in rings:
        near = numpy.where((longitude >= ring[:, 0].min()) & (longitude <= ring[:, 0].max()) & (latitude >= ring[:, 1].min()) & (latitude <= ring[:, 1].max()))[0]
        x, y, crossings = longitude[near], latitude[near], numpy.zeros(len(near), int)
        for (ax, ay), (bx, by) in zip(ring, numpy.roll(ring, -1, axis=0)):
            if ay != by:
                crossings += ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
        result[near] ^= crossings % 2 == 1
    return result


def new_districts(cache, chamber, counties, precincts, blocks):
    text, count, prefix, layer = CHAMBERS[chamber]
    named = resolution(os.path.join(cache, text), count, counties, precincts)
    codes = list(blocks)
    latitude, longitude = (numpy.array([blocks[code][index] for code in codes]) for index in (4, 5))
    found = {}
    for number in range(1, count + 1):
        for index in numpy.where(within(outline(os.path.join(cache, f"{prefix}{number}.pdf"), layer), longitude, latitude))[0]:
            if codes[index] in found:
                raise SystemExit(f"block {codes[index]} is on two maps")
            found[codes[index]] = str(number)
    moved = lost = 0
    for code, block in blocks.items():
        allowed = named[block[1]]
        if found.get(code) not in allowed:
            # A river block's middle can lie just outside the state's outline; no more than that may differ.
            moved, lost = moved + 1, lost + block[2]
            if len(allowed) > 1:
                raise SystemExit(f"{chamber}: block {code} with {block[2]} people is on map {found.get(code)}, its precinct in {allowed}")
            found[code] = next(iter(allowed))
    print(chamber, len(named), "precincts,", sum(len(districts) > 1 for districts in named.values()), "shared;", moved, "blocks with", lost, "people placed by the list, not the map")
    if lost > 200:
        raise SystemExit("the maps and the resolution differ")
    return found


# --- the returns ---

WORDS = {"comm": "community", "commun": "community", "com": "community", "ctr": "center", "cntr": "center", "cen": "center", "cent": "center", "bapt": "baptist", "bap": "baptist", "ch": "church", "meth": "methodist", "epis": "episcopal",
         "dpt": "department", "dept": "department", "mt": "mount", "n": "north", "s": "south", "e": "east", "w": "west", "so": "south", "ne": "northeast", "nw": "northwest", "sw": "southwest", "se": "southeast", "bldg": "building",
         "sch": "school", "stat": "station", "co": "county", "ft": "fort", "hgts": "heights", "rec": "recreation", "recreational": "recreation", "lib": "library", "mb": "baptist", "gwd": "greenwood", "gpt": "gulfport", "miss": "mississippi",
         **{word: str(index) for index, word in enumerate("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(), 1)},
         **dict(zip("first second third fourth fifth".split(), "1st 2nd 3rd 4th 5th".split()))}
FILLER = {"precinct", "voting", "the", "of", "at", "and", "no", "az"}
COMMON = {"center", "community", "church", "building", "station", "fire", "school", "baptist", "methodist", "dist", "district", "beat", "department", "volunteer", "vol", "united", "hall", "library"}
# Settled by hand, from the names of the churches, towns and halls. Two precincts can share one of 2020.
KNOWN = {county: dict(pair.split("=") for pair in pairs.split("; ")) for county, pairs in {
    "Adams": "Dist. 3, Nps Multi Purpose Bldg.=Convention Center",
    "Bolivar": "Gunnison=Round Lake Gunnison Deeson",
    "Choctaw": "Bywy=Byway",
    "Claiborne": "County Precinct 1-A=District 1A; County Precinct 1-B=District 1B; County Precinct 2-A=District 2A/B; County Precinct 2-B=District 2A/B; County Precinct 3-A=District 3A; County Precinct 3-B=District 3B; County Precinct 4-A=District 4A/B; County Precinct 4-B=District 4A/B; County Precinct 4-C=District 4C; County Precinct 5-A=District 5A; County Precinct 5-B=District 5B",
    "Coahoma": "Lyon=Lyons",
    "DeSoto": "Eudora=Endora",
    "Forrest": "Bar Mac=Barrontown-Macedonia; Petal Civic Center=East Petal",
    "Grenada": "FUTHEYVILLE 1ST PENTECOST=Futheyville; SWEETHOME HOL # 2 FIRE STAT=Sweethome Holcomb",
    "Humphreys": "BELZONI - 4010=Central Belzoni; FOURMILE NORTH - 1FN 1010=Four Mile; ISOLA NORTH - 2IN 2010=Isola; LAKE CITY SOUTH - 3LS 3030=Wolf Lake/Lake City; LOUISE SOUTH - 5LS 5030=Louise; MIDNIGHT SOUTH - 5MS 5020=Midnight; PUTNAM SOUTH - 4PS 4030=Putnam",
    "Itawamba": "AMERICAN LEGION=Fulton Dist.4 Am. Legion; BOUNDS=Bounds/Mt. Gilead; COURTHOUSE=Fulton Dist.1 Courthouse; EVERGREEN=Bigbee Fork/Evergreen; TILDEN=New Salem/Tilden; TREMONT=Wigginton/Oakland/Tremont",
    "Jefferson Davis": "Bassfield Highway 42-31=Bassfield Hwy 42; North East Prentiss 43=Northeast Prentiss; North West Prentiss 53=Northwest Prentiss",
    "Jones": "GEORGE HARRISON=G.V. Harrison Multipurpose Bldg.",
    "Kemper": "Fort Stephens=Ft. Stevens",
    "Lafayette": "Oxford 3=West Spring Hill - Oxford 3; Denmark-Laf Springs-Pine Bluff=Lafayette Springs",
    "Lamar": "NORTHEAST LAMAR=N E Lamar",
    "Lawrence": "Stringer/N Pleasant Hill=Stringer",
    "Leflore": "North Gwd=North Greenwood; South Gwd=South Greenwood",
    "Lincoln": "ALEXANDER=Alexander Jr. High",
    "Madison": "Gluckstadt @ St Joe Catholic=Gluckstadt; China Grove A.M.E. Church=China Grove; Northbay Bayview Clubhouse=NorthBay; Sunnybrook Retirement Village=SunnyBrook; Mad.Co.Baptist Family Life Ct=Mad. Co. Bap. Fam. Lf.Ct",
    "Marshall": "1 Red Banks=Redbanks",
    "Oktibbeha": "Oktibbeha Co Storm Shelter=West Starkville",
    "Panola": "Crowder Wastewater Treatment Building=Crowder",
    "Perry": "Beaumont District 1 1030=Beaumont City Hall; Courthouse 5110=N.A. Courthouse",
    "Pike": "(04) Mlk Center=Martin Luther King Center",
    "Pontotoc": "Bethel/Endville Be=Bethel; Oakhill Oh=Oak Hill",
    "Scott": "Beat 3/Cooperville/Springf=Cooperville/Springfield; Beat 3/Eastwest Morton=East-West Morton",
    "Stone": "ELARBEE-SILVER RUN=Elarbee; TUXECHANA-SUNFLOWER=Tuxachanie",
    "Tate": "Senatobia 1=Senatobia No.1; Senatobia 2=Senatobia No.2; Senatobia 4=Senatobia No.4; Coldwater 3=Coldwater",
    "Tippah": "Southwest Ripley=S.W. Ripley",
    "Tishomingo": "Iuka=Luka",
    "Tunica": "Workforce Center=WIN Job Center",
    "Walthall": "4th District West Tylertown=Dist.4 West; St Paul=Saint Paul",
    "Warren": "Lee Rd Fire=Lee Road",
    "Washington": "Elks Lodge=Elks Club; Metcalfe Municipal Building=Metcalfe City Hall",
    "Wayne": "Matherville/Coyt=Matherville/Coit",
    "Webster": "MATHISTON NO. 3=Mathiston; MATHISTON NO. 4=Mathiston",
    "Yalobusha": "Scuna - Vann's Mill North=Skuna Mills; Scuna - Vann's Mill South=Skuna Mills",
}.items()}
# Names that look alike and are not the same place, seen from the districts their voters chose legislators in.
UNLIKE = {("DeSoto", "Colonial Hills Hernando"), ("DeSoto", "Southaven Library"), ("Pike", "(07) St Mary Free Will Bapt. Ch."), ("Warren", "Plumbers & Pipefitters"), ("Madison", "Parkway Pentecostal Church")}


def words(name):
    name = re.sub(r"[^a-z0-9]+", " ", name.lower().replace("'", "").replace("a-z", "").replace("firestation", "fire station")).split()
    return [re.sub(r"^0+(?=\d)", "", WORDS.get(word, word)) for word in name if word not in FILLER]


def bare(name):
    """Without the number or the supervisor's district some counties put first."""
    return re.sub(r"^(\(\d+\)|\d+\s*-|dist\. ?\d+,|beat \d/|dist(rict)? \d+[ ,-]+|\d+ (?=[a-z][a-z]))\s*", "", name, flags=re.I)


def plain(name):
    return [word for word in words(name) if not any(letter.isdigit() for letter in word) and word not in ("district", "dist", "beat", "prec")]


def alike(left, right, weight):
    left, right = set(left), set(right)
    if (numbers := {word for word in left if word.isdigit()}) and (others := {word for word in right if word.isdigit()}) and numbers != others:
        return 0

    def shared(one, other):
        return sum(weight(word) for word in one if word in other or len(word) > 4 and any(difflib.SequenceMatcher(None, word, near).ratio() > 0.84 for near in other))

    total = sum(map(weight, left)) + sum(map(weight, right))
    score = (shared(left, right) + shared(right, left)) / total if total else 0
    return score if {word for word in left if word.isdigit()} == {word for word in right if word.isdigit()} else score * 0.8


def returns(counties):
    votes, chosen = collections.defaultdict(lambda: [0, 0, 0]), collections.defaultdict(lambda: {"State House": collections.Counter(), "State Senate": collections.Counter()})
    with zipfile.ZipFile(os.path.join(SOURCES, "county-house-results", "2024", "ms24.zip")) as file:
        for row in csv.DictReader(io.TextIOWrapper(file.open(next(name for name in file.namelist() if name.endswith(".csv"))), "utf-8", errors="replace")):
            if row["office"] == "US PRESIDENT":
                votes[(row["county_fips"][-3:], row["precinct"])][{"DEMOCRAT": 0, "REPUBLICAN": 1}.get(row["party_simplified"], 2)] += int(float(row["votes"]))
    if tuple(map(sum, zip(*votes.values()))) != STATEWIDE:
        raise SystemExit("the returns do not add up to the state's total")
    codes = {letters(name): code for code, name in counties.items()}
    with gzip.open(os.path.join(SOURCES, "district-presidential-2024", "ms", "2023-11-07-general-precinct-extract.tsv.gz"), "rt") as file:
        for row in csv.DictReader(file, delimiter="\t"):
            if row["office"] != "Governor" and row["votes"]:
                chosen[(codes[letters(row["county"])], letters(row["precinct"]))][row["office"]][row["district"]] += int(float(row["votes"]))
    return votes, chosen


def pair(counties, precincts, votes):
    """The 2020 precinct each precinct of the returns goes by, where the names say so."""
    out, taken = {}, set()

    def match(county, title, one, other, least):
        """Pairs the likeliest names first, each only once."""
        names = {code: other(precincts[code]) for code in precincts if code[2:5] == county and code not in taken}
        often = collections.Counter(word for name in names.values() for word in set(name))
        weigh = lambda word: (0.25 if word in COMMON else 1) / math.sqrt(max(1, often[word]))
        score = []
        for name in (name for own, name in votes if own == county and (own, name) not in out and (title, name) not in UNLIKE):
            for code, own in names.items():
                same = letters(name) == letters(precincts[code]) or one(name)[0] == own
                score.append((2 if same else max(alike(read, own, weigh) for read in one(name)), name, code))
        for likeness, name, code in sorted(score, reverse=True):
            if likeness >= least and (county, name) not in out and code not in taken:
                out[(county, name)] = code
                taken.add(code)

    for county, title in counties.items():
        title = title.replace(" County", "")
        for name, own in KNOWN.get(title, {}).items():
            found = [code for code in precincts if code[2:5] == county and precincts[code] == own]
            if not found or (county, name) not in votes:
                raise SystemExit(f"{title} County has no precincts {name} and {own}")
            out[(county, name)] = found[0]
            taken.add(found[0])
        match(county, title, lambda name: (words(name), words(bare(name))), words, 0.54)
        # What is left over differs in its numbers or in words like "precinct" and "district".
        match(county, title, lambda name: (plain(name),), plain, 0.8)
    return out


def main():
    cache = sys.argv[1]
    os.makedirs(cache, exist_ok=True)
    download(cache)
    counties, precincts, blocks = census(cache)
    now = {chamber: new_districts(cache, chamber, counties, precincts, blocks) for chamber in CHAMBERS}
    before = {chamber: {block: district.lstrip("0") for block, district in block_list(cache, name).items()} for chamber, name in (("lower", "sldl26.zip"), ("upper", "sldu26.zip"))}
    chosen_in = {office: {block: district.lstrip("0") for block, district in block_list(cache, name).items()} for office, name in (("State House", "sldl_2022.zip"), ("State Senate", "sldu_2022.zip"))}
    votes, chosen = returns(counties)
    names = pair(counties, precincts, votes)
    members = collections.defaultdict(list)
    for code, block in blocks.items():
        members[block[1]].append(code)

    def areas(codes, lines):
        out = {chamber: collections.Counter() for chamber in CHAMBERS}
        for code, weight in codes:
            for chamber in CHAMBERS:
                out[chamber][lines[chamber][code]] += weight
        return out

    def spread(pool, past):
        """The precinct's adults by block, or nothing where it had voters in none of these blocks' districts of 2023. Each pair of
        districts gets the share of the votes cast there, whatever the number of adults it has here."""
        cells = collections.defaultdict(list)
        for block in pool:
            if blocks[block][3]:
                cells[tuple(lines.get(block) for lines in chosen_in.values())].append(block)
        size = {cell: math.prod(past[office][district] / sum(past[office].values()) if past and past[office] else 1 for office, district in zip(chosen_in, cell)) for cell in cells}
        if past:
            return [(block, 1000 * size[cell] * blocks[block][3] / sum(blocks[other][3] for other in own)) for cell, own in cells.items() if size[cell] for block in own]
        return [(block, blocks[block][3]) for own in cells.values() for block in own]

    claimed, rows, placed, checked, unlike = set(names.values()), [], 0, 0, []
    former_vote = {chamber: collections.defaultdict(lambda: [0, 0, 0]) for chamber in CHAMBERS}
    for (county, name), sides in sorted(votes.items()):
        code, past = names.get((county, name)), chosen.get((county, letters(name)))
        if code:
            pools = [members[code]]
            if past:
                checked += 1
                if any(past[office] and not {district for district, count in past[office].items() if count >= 5} & {lines.get(block) for block in members[code]} for office, lines in chosen_in.items()):
                    unlike.append(f"{counties[county]} {name} ({sum(sides)})")
        else:
            everywhere = [block for block, cell in blocks.items() if cell[0] == county]
            pools = [[block for block in everywhere if blocks[block][1] not in claimed], everywhere]
        codes = next(filter(None, (spread(pool, past) for pool in pools)), None) or [(block, blocks[block][3] or 1) for block in pools[-1]]
        there = areas(codes, now)
        for chamber, own in areas(codes, before).items():
            for district, weight in own.items():
                for side in range(3):
                    former_vote[chamber][district][side] += sides[side] * weight / sum(own.values())
        placed += sum(sides) if code else 0
        rows.append(["28" + county, name, "name" if code else "2023" if past else "county", *sides, *(",".join(f"{district}:{round(weight)}" for district, weight in sorted(there[chamber].items(), key=lambda item: int(item[0])) if round(weight)) for chamber in CHAMBERS)])
    print(len(rows), "precincts;", f"{placed / sum(STATEWIDE):.1%} of the vote placed by name;", checked, "checked against 2023,", len(unlike), "unlike:", "; ".join(unlike))

    save(OUT, ["\t".join(map(str, row)) for row in [["COUNTY", "PRECINCT", "PLACED", "HARRIS", "TRUMP", "OTHER", "LOWER", "UPPER"], *rows]])

    congress, parts, origins = block_list(cache, "cd120.zip"), collections.Counter(), {}
    for code, block in blocks.items():
        if block[2]:
            parts["|".join(["MS", "C28" + block[0], block[6], congress[code], *(now[chamber][code].zfill(3) for chamber in ("upper", "lower"))])] += block[2]
    save(PARTS, ["STATE|COUNTY|COMMUNITY|CD|SLDU|SLDL|PEOPLE", *(f"{key}|{people}" for key, people in sorted(parts.items()))])
    for chamber in CHAMBERS:
        former, came = collections.Counter(), collections.defaultdict(collections.Counter)
        for code, block in blocks.items():
            former[before[chamber][code]] += block[2]
            came[now[chamber][code]][before[chamber][code]] += block[2]
        origins[chamber] = {district: {"formerPeople": former[district], "formerMargin": round(100 * (former_vote[chamber][district][0] - former_vote[chamber][district][1]) / sum(former_vote[chamber][district]), 1), "formerHarris": round(former_vote[chamber][district][0]), "from": {own: count for own, count in came[district].most_common() if count}} for district in sorted(came, key=int)}
        print(chamber, sum(row["from"] != {district: row["formerPeople"]} for district, row in origins[chamber].items()), "of", len(origins[chamber]), "districts changed")
    with open(ORIGINS, "w", encoding="utf-8") as file:
        file.write(json.dumps({
            "note": "Where the people of each district adopted on December 11, 2026 lived before: 2020 Census people by the district of November 2026. formerMargin and formerHarris are Harris's lead and votes in 2024 in the district as it was. Built by scripts/build-mississippi-2027-lines.py.",
            "adopted": "2026-12-11",
            "sources": {"lower": "https://billstatus.lbo.ms.gov/sessions/20263E/measures/JR/1", "upper": "https://billstatus.lbo.ms.gov/sessions/20263E/measures/JR/201", "lowerMaps": "https://maris.mississippi.edu/HTML/Redistricting/MS_House2026.html", "upperMaps": "https://maris.mississippi.edu/HTML/Redistricting/MS_Senate2026.html"},
            **origins,
        }, indent=1).replace("\n    ", " ").replace("\n   }", " }").replace("\n   ", " ").replace("\n  }", " }") + "\n")


def save(path, lines):
    """The same bytes on every run."""
    buffer = io.BytesIO()
    with gzip.GzipFile(fileobj=buffer, mode="wb", mtime=0, compresslevel=9) as file:
        file.write(("\n".join(lines) + "\n").encode())
    with open(path, "wb") as file:
        file.write(buffer.getvalue())
    print(os.path.basename(path), len(lines), "lines,", len(buffer.getvalue()), "bytes, SHA-256", hashlib.sha256(buffer.getvalue()).hexdigest())


if __name__ == "__main__":
    main()
