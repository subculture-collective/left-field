#!/usr/bin/env python3
"""How each sitting member of Congress voted on a short list of votes, and how often they vote with the other party.

    python3 -I scripts/build-key-votes.py fetch DIR   # download Voteview's roll calls and votes (about 70 MB)
    python3 -I scripts/build-key-votes.py build DIR   # write src/rapid-acquisition/key-votes.json

Voteview (UCLA) republishes the roll calls of the House Clerk and the Senate. The list of votes and the words for
each are written by hand below; every count is worked out here. A party vote is one where most Democrats
voted one way and most Republicans the other.
"""
import collections
import csv
import datetime
import json
import os
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = {"User-Agent": "election-results-check/1.0 (generic client)"}
SOURCE = "https://voteview.com/static/data/out"
CONGRESSES = (118, 119)
NOW = CONGRESSES[-1]
# The left's side of a vote is how most of these members voted.
LEFT = {
    "House": {"O000172": "Alexandria Ocasio-Cortez", "O000173": "Ilhan Omar", "P000617": "Ayanna Pressley", "T000481": "Rashida Tlaib", "L000602": "Summer Lee", "C001131": "Greg Casar", "R000617": "Delia Ramirez"},
    "Senate": {"S000033": "Bernie Sanders", "W000817": "Elizabeth Warren", "M000133": "Edward Markey", "M001176": "Jeff Merkley"},
}
# (id, congress, year, number in that year, whose votes it sorts, topic, name, what a yes vote did)
HOUSE = (
    ("h-israel-aid", 119, 2026, 243, "D", "war", "End military aid to Israel", "A yes vote was to cut the $3.3 billion a year in weapons money for Israel. The $500 million for missile defense was not part of it. It failed."),
    ("h-israel-2024", 118, 2024, 152, "D", "war", "Send Israel weapons during the war in Gaza", "A yes vote was for $26 billion: weapons and missile defense for Israel, U.S. operations in the region, and about $9 billion in aid for civilians in Gaza and elsewhere. It became law."),
    ("h-boycott", 119, 2026, 295, "D", "speech", "Penalize colleges that boycott Israel", "A yes vote was to take federal education money away from colleges that join a commercial boycott of Israel. It passed the House."),
    ("h-lebanon", 119, 2026, 201, "D", "war", "Take U.S. forces out of Lebanon", "A yes vote was to order the president to remove U.S. troops from Lebanon. Party leaders opposed this version and backed a later one. It failed."),
    ("h-ndaa", 119, 2025, 320, "D", "war", "The $901 billion military budget for 2026", "A yes vote was for the yearly military policy bill, S. 1071. It became law."),
    ("h-laken", 119, 2025, 23, "D", "immigration", "Laken Riley Act", "A yes vote was to jail immigrants without legal status who are arrested for theft or shoplifting, before any trial. It became law."),
    ("h-ice-thanks", 119, 2025, 158, "D", "immigration", "Thank ICE", "A yes vote was for a resolution on the attack in Boulder, Colorado, that also “expresses gratitude” to Immigration and Customs Enforcement. It passed."),
    ("h-dhs", 119, 2026, 42, "D", "immigration", "Fund Homeland Security and ICE for 2026", "A yes vote was for the Homeland Security budget, which pays for ICE and the Border Patrol. Party leaders opposed it. It passed the House."),
    ("h-crypto-2", 119, 2025, 199, "D", "money", "CLARITY Act, rules for crypto", "A yes vote was to move much of the oversight of crypto from the securities regulator to the smaller commodities regulator. It passed the House."),
    ("h-crypto", 119, 2025, 200, "D", "money", "GENIUS Act, private digital dollars", "A yes vote was to set rules that let companies issue stablecoins, a kind of crypto tied to the dollar. It became law."),
    ("h-permits", 119, 2026, 332, "D", "money", "Faster permits for energy and building projects", "A yes vote was for the Senate’s permitting bill (H.R. 2347), which shortens environmental reviews. It passed both houses."),
    ("h-franchise", 119, 2026, 337, "D", "work", "Franchise chains are not their workers’ employer", "A yes vote was to count a chain, such as a fast-food brand, as an employer only when it directly controls workers’ pay, hiring or firing. It passed the House."),
    ("h-bail", 119, 2025, 298, "D", "police", "Require jail before trial in Washington, D.C.", "A yes vote was to hold everyone charged with a violent or dangerous crime in D.C. until trial. It passed the House."),
    ("h-fentanyl", 119, 2025, 166, "D", "police", "HALT Fentanyl Act", "A yes vote was to put all fentanyl-like drugs in the strictest class for good, with mandatory minimum sentences. It became law."),
    ("h-spying", 119, 2026, 142, "D", "police", "Three more years of surveillance without a warrant", "A yes vote was to extend Section 702, which collects messages of people abroad and catches those of Americans who write to them. It passed the House as S. 1318."),
    ("h-citizens", 119, 2026, 372, "D", "speech", "Amend the Constitution to bar noncitizens from voting", "A yes vote was for an amendment on federal elections, where noncitizens already may not vote. It fell short of two thirds."),
    ("h-socialism", 119, 2025, 305, "D", "speech", "Denounce socialism", "A yes vote was for a resolution that “denounces socialism in all its forms, and opposes the implementation of socialist policies in the United States.” It passed."),
    ("h-impeach", 119, 2025, 175, "D", "speech", "Set aside Trump’s impeachment", "A yes vote was to drop articles of impeachment over the strikes on Iran in June 2025. It passed."),
    ("h-shutdown", 119, 2025, 285, "D", "health", "End the 2025 shutdown without the health subsidies", "A yes vote was to reopen the government with no extension of the subsidies for health insurance bought on the marketplaces. It became law."),
    ("h-tax-law", 119, 2025, 190, "R", "health", "The 2025 tax and Medicaid law", "A yes vote was for the One Big Beautiful Bill Act, which extended the 2017 tax cuts, cut Medicaid and food aid and paid for more immigration jails. It became law."),
    ("h-aca", 119, 2026, 11, "R", "health", "Extend the health insurance subsidies", "A yes vote was to bring back, for three years, the larger marketplace subsidies that ran out at the end of 2025. It passed the House."),
    ("h-unions", 119, 2025, 332, "R", "work", "Give federal workers their unions back", "A yes vote was to undo Trump’s orders that ended union contracts at many federal agencies. It passed the House."),
    ("h-tariffs", 119, 2026, 65, "R", "money", "End the emergency behind the tariffs on Canada", "A yes vote was to end the emergency Trump declared to put tariffs on Canada. It passed the House."),
    ("h-iran", 119, 2026, 199, "R", "war", "Stop the war with Iran", "A yes vote was to order the president to take U.S. forces out of hostilities with Iran. Both houses passed it in June 2026."),
)
SENATE = (
    ("s-bombs", 119, 2026, 81, "D", "war", "Block 1,000-pound bombs for Israel", "A yes vote was to stop a sale of about $152 million. It failed."),
    ("s-bulldozers", 119, 2026, 80, "D", "war", "Block armored bulldozers for Israel", "A yes vote was to stop a $295 million sale of Caterpillar bulldozers. It failed."),
    ("s-rifles", 119, 2025, 454, "D", "war", "Block assault rifles for Israel’s police", "A yes vote was to stop the export of automatic rifles, in July 2025. It failed."),
    ("s-ndaa", 119, 2025, 648, "D", "war", "The $901 billion military budget for 2026", "A yes vote was for the yearly military policy bill, S. 1071. It became law."),
    ("s-laken", 119, 2025, 7, "D", "immigration", "Laken Riley Act", "A yes vote was to jail immigrants without legal status who are arrested for theft or shoplifting, before any trial. It became law."),
    ("s-noem", 119, 2025, 17, "D", "immigration", "Confirm Kristi Noem to run Homeland Security", "A yes vote put her in charge of ICE and the Border Patrol. She was confirmed."),
    ("s-crypto", 119, 2025, 318, "D", "money", "GENIUS Act, private digital dollars", "A yes vote was to set rules that let companies issue stablecoins, a kind of crypto tied to the dollar. It became law."),
    ("s-permits", 119, 2026, 270, "D", "money", "Faster permits for energy and building projects", "A yes vote was for a permitting bill (H.R. 2347) that shortens environmental reviews. It passed both houses."),
    ("s-fentanyl", 119, 2025, 127, "D", "police", "HALT Fentanyl Act", "A yes vote was to put all fentanyl-like drugs in the strictest class for good, with mandatory minimum sentences. It became law."),
    ("s-march", 119, 2025, 128, "D", "money", "Let the March 2025 Republican budget through", "A yes vote was to end debate on a Republican spending bill that most Democrats wanted to block. It became law."),
    ("s-shutdown", 119, 2025, 610, "D", "health", "End the 2025 shutdown without the health subsidies", "A yes vote was to go ahead with reopening the government with no extension of the subsidies for health insurance bought on the marketplaces. It became law."),
    ("s-tax-law", 119, 2025, 372, "R", "health", "The 2025 tax and Medicaid law", "A yes vote was for the One Big Beautiful Bill Act, which extended the 2017 tax cuts, cut Medicaid and food aid and paid for more immigration jails. It became law."),
    ("s-aca", 119, 2025, 644, "R", "health", "Extend the health insurance subsidies", "A yes vote was to take up a three-year extension of the larger marketplace subsidies that ran out at the end of 2025. It failed."),
    ("s-wage", 119, 2025, 184, "R", "work", "Make way for a $17 minimum wage", "A yes vote was to let the Senate raise the federal minimum wage to $17 an hour by a simple majority. It failed."),
    ("s-tariffs", 119, 2025, 600, "R", "money", "End the emergency behind the worldwide tariffs", "A yes vote was to end the emergency Trump declared to put tariffs on nearly every country. It passed the Senate."),
    ("s-iran", 119, 2026, 184, "R", "war", "Stop the war with Iran", "A yes vote was to order the president to take U.S. forces out of hostilities with Iran. Both houses passed it in June 2026."),
)


def fetch(folder):
    os.makedirs(folder, exist_ok=True)
    for congress in CONGRESSES:
        for kind in ("rollcalls", "votes", "members"):
            name = f"HS{congress}_{kind}.csv"
            if not os.path.exists(f"{folder}/{name}"):
                with urllib.request.urlopen(urllib.request.Request(f"{SOURCE}/{kind}/{name}", headers=AGENT), timeout=300) as answer, open(f"{folder}/{name}", "wb") as out:
                    out.write(answer.read())
                print(name, flush=True)


def rows(folder, congress, kind):
    with open(f"{folder}/HS{congress}_{kind}.csv", encoding="utf8", newline="") as file:
        yield from csv.DictReader(file)


def side(row):
    """Independents in the Senate sit with the Democrats. The House's one independent sits with neither party here."""
    return {"100": "D", "200": "R"}.get(row["party_code"], "D" if row["chamber"] == "Senate" else "O")


CAST = {1: "y", 2: "y", 3: "y", 4: "n", 5: "n", 6: "n", 7: "p", 8: "p", 9: "a"}


def build(folder):
    seated = json.load(open(f"{ROOT}/src/rapid-acquisition/member-money.json", encoding="utf8"))["members"]
    chosen = {(congress, chamber, year, number): (chamber, item) for chamber, items in (("House", HOUSE), ("Senate", SENATE)) for item in items for congress, year, number in [item[1:4]]}
    votes, ballots, records, through = {}, collections.defaultdict(dict), {}, ""
    for congress in CONGRESSES:
        people = {(row["chamber"], row["icpsr"]): row for row in rows(folder, congress, "members")}
        cast = collections.defaultdict(list)
        for row in rows(folder, congress, "votes"):
            person, mark = people.get((row["chamber"], row["icpsr"])), CAST.get(int(float(row["cast_code"])))
            if person and mark:
                cast[row["chamber"], row["rollnumber"]].append((person["bioguide_id"], side(person), mark))
        for call in rows(folder, congress, "rollcalls"):
            if call["chamber"] not in ("House", "Senate"):
                continue
            marks = cast[call["chamber"], call["rollnumber"]]
            tally = {party: collections.Counter(mark for _, one, mark in marks if one == party) for party in "DRO"}
            lean = {party: (tally[party]["y"] > tally[party]["n"]) - (tally[party]["y"] < tally[party]["n"]) for party in "DR"}
            if congress == NOW:
                through = max(through, call["date"])
            # Members can hold one seat and then the other, so each chamber counts by itself.
            if congress == NOW and lean["D"] * lean["R"] < 0:
                for member, party, mark in marks:
                    if party in "DR" and mark in "yn":
                        record = records.setdefault((member, call["chamber"]), [0, 0])
                        record[1] += 1
                        record[0] += ("y" if lean["R" if party == "D" else "D"] > 0 else "n") == mark
            picked = chosen.get((congress, call["chamber"], int(call["date"][:4]), int(call["clerk_rollnumber"])))
            if not picked:
                continue
            chamber, (key, _, year, number, whose, topic, name, did) = picked
            left = collections.Counter(mark for member, _, mark in marks if member in LEFT[chamber] and mark in "yn")
            assert left and 0 in (left["y"], left["n"]), (key, left)  # the page says they never split
            url = f"https://clerk.house.gov/Votes/{year}{number}" if chamber == "House" else f"https://www.senate.gov/legislative/LIS/roll_call_votes/vote{congress}{call['session']}/vote_{congress}_{call['session']}_{number:05d}.htm"
            votes[key] = {"id": key, "chamber": chamber.lower(), "of": whose, "topic": topic, "date": call["date"], "congress": congress, "bill": call["bill_number"], "url": url, "name": name, "did": did, "left": "y" if left["y"] else "n", "counts": {party: [tally[party][mark] for mark in "ynpa"] for party in "DRO"}}
            for member, _, mark in marks:
                ballots[member][key] = mark
    order = [votes[item[0]] for item in HOUSE + SENATE]
    assert len(order) == len(chosen)
    members = {}
    for member in sorted(seated):
        chamber = "Senate" if (member, "Senate") in records else "House"
        crossed = records.get((member, chamber))
        marks = "".join(ballots[member].get(vote["id"], "-") if vote["chamber"] == chamber.lower() else "-" for vote in order)
        if crossed:
            members[member] = {"v": marks, "with": crossed}
    out = {"readOn": datetime.date.today().isoformat(), "through": through, "congress": NOW, "left": {chamber.lower(): list(names.values()) for chamber, names in LEFT.items()}, "votes": order, "members": members}
    with open(f"{ROOT}/src/rapid-acquisition/key-votes.json", "w", encoding="utf8") as file:
        file.write("{\n" + ",\n".join(f'"{key}":' + (("{\n" + ",\n".join(f'"{member}":{json.dumps(row, separators=(",", ":"))}' for member, row in value.items()) + "\n}") if key == "members" else ("[\n" + ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in value) + "\n]") if key == "votes" else json.dumps(value, ensure_ascii=False, separators=(",", ":"))) for key, value in out.items()) + "\n}\n")
    for vote in order:
        print(vote["date"], vote["id"], vote["bill"], "left", vote["left"], vote["counts"])
    print(len(members), "members,", len(seated), "seated, through", through)


if __name__ == "__main__":
    {"fetch": fetch, "build": build}[sys.argv[1]](sys.argv[2])
