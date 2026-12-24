#!/usr/bin/env python3
"""Louisiana's 2024 presidential vote by precinct, with what is needed to spread its early votes.

    uv run --no-project --with python-calamine python -I scripts/build-louisiana-precinct-votes.py CACHE

Louisiana counts early votes, about half of all, for whole parishes. Its election office also says how many people of
each precinct voted, and the Legislature's files say which districts each precinct's registered voters live in. This
puts the three in one table, which src/rapid-acquisition/louisiana-early-votes.ts turns into district figures.

CACHE is a folder outside the repository; the five files are downloaded there when missing (28 MB).
"""
import collections
import csv
import gzip
import hashlib
import io
import os
import re
import sys
import time
import urllib.parse
import urllib.request

from python_calamine import CalamineWorkbook

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "data", "source", "rapid", "district-presidential-2024", "la", "2024-11-05-precinct-votes-and-turnout.tsv.gz")
LINES = "https://redist.legis.la.gov/2023_07/Adopted Plans From the 2022 1st Extraordinary Session/Block Equivalency Files"
FILES = {
    "results.xlsx": "https://s3-us-west-2.amazonaws.com/mediaresults.sos.la.gov/HumanReadableElectionResults/20241105/Election+Results+(11-05-2024).xlsx",
    "turnout.xls": "https://electionstatistics.sos.la.gov/Data/Post_Election_Statistics/parish/2024_1105_par.xls",
    "blocks.txt": "https://redist.legis.la.gov/2025 1RS/BlockEqu/LA_2025_01_BLOCK_DATA.txt",
    "house.txt": f"{LINES}/House - Act 4 (HB14) 1st ES (2022).txt",
    "senate.txt": f"{LINES}/Senate - Act 1 (SB1) 1st ES (2022).txt",
}
STATEWIDE = (766870, 1208505, 31600)


def download(cache):
    for name, url in FILES.items():
        path = os.path.join(cache, name)
        for attempt in range(4):
            if os.path.exists(path):
                break
            try:
                request = urllib.request.Request(urllib.parse.quote(url, safe=":/+()%"), headers={"User-Agent": "precinct-returns-reader"})
                with urllib.request.urlopen(request, timeout=300) as answer, open(path + ".part", "wb") as out:
                    out.write(answer.read())
                os.rename(path + ".part", path)
            except OSError:
                time.sleep(5 * (attempt + 1))
        with open(path, "rb") as file:
            print(name, hashlib.sha256(file.read()).hexdigest())


def precinct(name):
    """One spelling for a precinct: '00 K01' and 'K1', '01 - 02' and '1-2'."""
    name = re.sub(r"\s*-\s*", "-", re.sub(r"^00\s+", "", name.strip().upper()))
    name = re.sub(r"(?<=[A-Z])0+(?=\d)", "", re.sub(r"\b0+(?=\d)", "", name))
    return re.sub(r"\s+", "-", name)


def at_legislature(parish, name):
    """The Legislature's name for a precinct the election office calls something else."""
    if parish == "039":
        return name.split("-", 1)[-1]
    if parish == "051" and (jefferson := re.match(r"([A-Z]+)(\d+)([A-Z]?)$", name)):
        return f"{jefferson[2]}-{jefferson[1]}{jefferson[3]}"
    if parish == "079":
        return re.sub(r"(?<=\d)-(?=[A-Z]$)", "", name)
    return name


def whole(name):
    """The precinct itself, then the one it is a part of: 7-3A and 7-3-1 are parts of 7-3."""
    part = re.sub(r"-\d+$", "", name)
    return (name, re.sub(r"[A-Z]$", "", name), part, re.sub(r"-?[A-Z]$", "", part), re.sub(r"-?[A-Z]+\d*$", "", name))


def number(value):
    return int(float(str(value).replace(",", "") or 0))


def results(cache, parishes):
    """Votes for Harris, Trump and everybody else: on election day by precinct, and early or provisional by parish."""
    day, central, parish, order, statewide = {}, collections.defaultdict(lambda: [0, 0, 0]), None, None, None
    for row in CalamineWorkbook.from_path(os.path.join(cache, "results.xlsx")).get_sheet_by_name("Multi-Parish(Precinct)").to_python():
        cells = [cell for cell in row if cell not in (None, "")]
        first = str(cells[0]).strip() if cells else ""
        if any("Harris" in str(cell) for cell in cells):
            order = [next(i for i, cell in enumerate(cells) if last in str(cell)) for last in ("Harris", "Trump")]
        elif order and len(cells) == 1 and letters(first) in parishes:
            parish = parishes[letters(first)]
        elif order and len(cells) > 2:
            votes = [number(cell) for cell in cells[1:]]
            sides = [votes[order[0]], votes[order[1]], sum(votes) - votes[order[0]] - votes[order[1]]]
            if first == "Total Votes":
                statewide = sides
            elif re.match(r"Early|Provisional", first):
                central[parish] = [a + b for a, b in zip(central[parish], sides)]
            else:
                day[(parish, precinct(first))] = sides
        elif order and day and cells:
            break
    if tuple(statewide) != STATEWIDE or [sum(v[i] for v in [*day.values(), *central.values()]) for i in range(3)] != list(STATEWIDE):
        raise SystemExit("the results do not add up to the state's total")
    return day, central


def letters(name):
    return re.sub(r"[^A-Z]", "", name.upper())


def turnout(cache):
    """How many people registered in each precinct voted, early or on the day."""
    out, parish_totals = {}, {}
    for sheet in (book := CalamineWorkbook.from_path(os.path.join(cache, "turnout.xls"))).sheet_names:
        place = None
        for row in book.get_sheet_by_name(sheet).to_python():
            label = str(row[1]).strip()
            if found := re.match(r"PAR (\d+)(?: W (\S+) P (.+))?$", label):
                place = (f"{2 * int(found[1]) - 1:03d}", found[2] and precinct(found[3] if found[2] == "00" else f"{found[2]}-{found[3]}"))
            elif label == "# VOTING" and place:
                (out if place[1] else parish_totals)[place if place[1] else place[0]] = number(row[3])
                place = None
    for parish, voted in parish_totals.items():
        if sum(count for (own, _), count in out.items() if own == parish) != voted:
            raise SystemExit(f"parish {parish}'s precincts do not add up to its voters")
    return out


def main():
    cache = sys.argv[1]
    os.makedirs(cache, exist_ok=True)
    download(cache)
    lines = [dict(line.split() for line in open(os.path.join(cache, name)) if line.strip()) for name in ("house.txt", "senate.txt")]
    voters, parishes = collections.defaultdict(lambda: (collections.Counter(), collections.Counter())), {}
    with open(os.path.join(cache, "blocks.txt")) as file:
        for block in csv.DictReader(file):
            parishes[letters(block["COUNTY_NAME"])] = parish = block["COUNTY"]
            unit = voters[(parish, at_legislature(parish, precinct(block["VTD_NAME"])) if parish == "079" else precinct(block["VTD_NAME"]))]
            for chamber, line in zip(unit, lines):
                # Blocks drawn after the districts, with 1% of the voters, are in no list; the rest of the precinct stands for them.
                if district := line.get(block["BLOCK_CODE"]):
                    chamber[district] += int(block["REG_TOTAL_24_12"])
    day, central = results(cache, parishes)
    voted = turnout(cache)

    units, lost = collections.defaultdict(lambda: [0, 0, 0, 0]), []
    for source, start in ((voted, 0), (day, 1)):
        for (parish, name), value in source.items():
            name = at_legislature(parish, name)
            known = next((part for part in whole(name) if (parish, part) in voters), None)
            if known is None:
                known = name
                if (parish, name) not in voters:
                    lost.append(f"{parish} {name} {value}")
            row = units[(parish, known)]
            for index, count in enumerate([value] if start == 0 else value):
                row[start + index] += count
    print(len(units), "precincts;", "not in the Legislature's file:", "; ".join(lost))

    def districts(parish, name, chamber):
        counted = voters[(parish, name)][chamber] if (parish, name) in voters else collections.Counter()
        if not sum(counted.values()):  # gone from the Legislature's file since: its ward's districts, or its parish's
            same = [key for key in voters if key[0] == parish and sum(voters[key][chamber].values())]
            for key in [key for key in same if key[1].split("-")[0] == name.split("-")[0]] or same:
                counted += voters[key][chamber]
        return ",".join(f"{int(district)}:{count}" for district, count in sorted(counted.items(), key=lambda item: int(item[0])) if count)

    rows = [["PARISH", "PRECINCT", "VOTED", "HARRIS", "TRUMP", "OTHER", "LOWER", "UPPER"]]
    rows += [[f"22{parish}", "", "", *sides, "", ""] for parish, sides in sorted(central.items())]
    rows += [[f"22{parish}", name, *row, districts(parish, name, 0), districts(parish, name, 1)] for (parish, name), row in sorted(units.items())]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    buffer = io.BytesIO()
    with gzip.GzipFile(fileobj=buffer, mode="wb", mtime=0, compresslevel=9) as file:
        file.write("".join("\t".join(map(str, row)) + "\n" for row in rows).encode())
    with open(OUT, "wb") as file:
        file.write(buffer.getvalue())
    print(len(rows), "rows,", len(buffer.getvalue()), "bytes, SHA-256", hashlib.sha256(buffer.getvalue()).hexdigest())


if __name__ == "__main__":
    main()
