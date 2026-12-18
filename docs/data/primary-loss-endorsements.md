# Endorsements in the 2026 primaries Democratic holders lost

Status: active, 2026-12-18. Issue #82, after the owner's decision on #65 (2026-12-11). Updated with the three losses that Arizona's and Michigan's canvasses added.

`primary-loss-endorsements-2026-v1` (`data/metadata/primary-loss-endorsements-2026-v1.json`) records which of six organizations publicly endorsed the winner, and the losing holder, of each 2026 Democratic primary that a holder on a Democratic-held route lost. The evaluation counts a loss the same whether the winner ran with these organizations' backing or not; this package lets it say how many did. It is not a score input: no score or rank reads it.

## Who is covered

The 58 seats that `seat-outcome-ledger-v1` marks `incumbent_lost_primary` on the `deep_blue`, `aipac_supported_blue` and `democratic_incumbent_primary` routes, the losses in `scripts/assess-democratic-primaries-2026.py`. For each seat: every winner (three in Maryland House 40 and 45, two in Vermont Windsor-1 and Windsor-Orange-2, two in Arizona House 21 and 24) and the losing holder, 124 people. Names are as the retained primary count spells them.

- AL House 52: the holder finished third in the first round; the winner is GiGi Hayes, who won the June 16 runoff.
- TX-09 and TX-32 are labelled by the holder's 119th Congress district. The 2026 races were in the new TX-18 (Christian Menefee beat Al Green in the runoff) and TX-33 (Colin Allred beat Julie Johnson).
- GA Senate 15 is not a loss: the "Edward D Harbison" on the ballot is the holder's son, resolved in #71.

No other candidates are recorded.

## The six organizations

1. Democratic Socialists of America: the national organization and its chapters.
2. Working Families Party: the national party and its state parties.
3. Justice Democrats.
4. Our Revolution (national).
5. Sunrise Movement (national).
6. Leaders We Deserve.

The list records which organizations publish endorsements in a form that can be cited. It is not a measure of anyone's views. An organization is added only by a reviewed change that says why.

Not counted: Run for Something (it recruits Democrats of every kind), Track AIPAC (federal races only, all rights reserved), local Our Revolution groups and Sunrise hubs, groups with a similar name that do not say they belong to one of the six (Chicago's "33rd Ward Working Families"), the Vermont Progressive Party, Progressive Maryland, unions, and aggregators (Blue Voter Guide, Ballotpedia, Wikipedia, Vote411, pol-rev.com, Brookings). An aggregator may lead to a page; it is never evidence.

## What a record holds

Candidate, seat, contest id, role (`winner` or `holder`), organization and the unit that spoke (for example `Denver DSA`), `kind`, `evidence`, one short quote in the page's own words, the page URL, the date the page gives, the retrieval time, whether the page was read live or from the Wayback Machine, a Wayback URL, and the path and SHA-256 of the saved copy. Nothing else about the person: no biography, photo, contact details, donors or social profiles.

## Evidence rules

- **Evidence** is the organization's own page (`organization_page`), or a news report that attributes the endorsement to the organization for this person and this race (`news_report`).
- **Endorsed** means the page endorses, supports or recommends a vote for the person.
- **Listed** means the person appears on the organization's roster or slate without that wording, or in a voter guide whose recommendations the organization itself says are not endorsements (Denver DSA's "Recommend YES"; Memphis-Midsouth DSA's guide).
- **Timing.** A page counts when it is dated on or before the primary, or when a later page says the organization backed the person in that primary ("WFP challenger", "Working Families Party candidate"). Endorsements made after the primary for the November general are not recorded; Our Revolution's September 2026 New York Assembly slates are an example. A results page that only reports the person's win is not recorded either; the New York WFP's June 25 memo naming Diana Ayala is an example.
- **One record per organization unit.** Where several pages show the same unit's support, the record keeps the strongest: endorsement wording over a listing, the organization's page over news, then the earliest.
- **Date.** `pageDate` is the date shown on the page, else the page's published-time metadata, else `undated`.
- **Not found** is recorded per person with the pages searched and the date (`searched`, `searchedOn`). It means not found on those pages and in a web search by name, never "not endorsed". Support announced only on social media or in a page shown as an image cannot be cited and is missed.

## Saved copies

Each page's visible text is saved under `data/source/endorsements/primary-2026/` and listed in `data/source-lock.json` (`endorsement_page_capture`, license `unknown`). Two pages are saved differently: the Memphis-Midsouth DSA guide is a PDF, saved as `pdftotext` output, and Delaware DSA's endorsements page draws its text with scripts that no longer run from the archived copy, so its archived HTML is saved as served. The verifier checks every quote against the saved copy.

## Terms of use and access

Checked 2026-12-07 and 2026-12-11. This is a research note, not legal advice.

- No terms of use were found on the Working Families Party, Justice Democrats, Our Revolution, Sunrise Movement or Leaders We Deserve sites, only privacy policies. That is not a grant of rights. A record states a fact with a link; the saved copy is kept as evidence, under license `unknown` like the project's other retained sources.
- `electoral.dsausa.org` signals `search=yes, ai-train=no, use=reference` and disallows some AI crawlers. `dsausa.org` was not crawled: its endorsements were read from the site's feed, which named none of the people (read 2026-12-11, and again 2026-12-18 for the eight added then).
- `workingfamilies.org`, `leaderswedeserve.com` and `dedsa.org` refuse automated reads from this project's network, so their pages were saved from Wayback Machine copies. `web.archive.org` refuses some VPN addresses; the capture script takes a proxy for it.

## Results, 2026-12-18

Of the 58 losses, 27 went to a winner that a listed organization endorsed (23) or only listed (4). Four losing holders had such support: John Larson (CT-01, Connecticut WFP), Mandy Lindsay (CO House 42, Denver DSA's recommendation), Gabby Salinas (TN House 96, Memphis-Midsouth DSA's recommendation) and Stephanie Stahl Hamilton (AZ House 21, listed by Arizona WFP beside Miranda Lopez, who won one of the two nominations). Of the 66 winners, Working Families Party units endorsed or listed 23, DSA units 12, Our Revolution 9, Sunrise 4, Justice Democrats 3 and Leaders We Deserve 3. The evaluation reports these beside the loss counts by score band: `docs/reviews/pre-election-index-2026-results-update-2026-12-06.md`.

Research gaps: Wichita DSA's old domain now serves spam and no current site was found (KS House 83 and 84); the WFP national roster loads its names by script and could not be read; Lehigh Valley DSA shows its 2026 endorsement of Ce-Ce Gerlach only as an image (the record cites Spotlight PA instead); Syracuse DSA's page lists only campaign links (the record for Maurice Brown cites City & State). Arizona WFP lists its candidates on its state page and published no release for them, so its four records are listings; the saved copy is the Wayback Machine's of July 15, six days before the primary. DSA announced its national endorsement of Donavan McKinney (MI-13) on social media, so that record cites Common Dreams. Phoenix DSA's site has no endorsements page.

## Updating it, and the 2028 cycle

1. List the losses: `python3 -I scripts/assess-democratic-primaries-2026.py` (`losses`), or the 2028 equivalent once the ledger covers it. Note each seat's winners from the retained primary count, including runoffs.
2. Read the organization-level pages for each state: the WFP state party's endorsement releases, the WFP roster, Our Revolution's state category, the Leaders We Deserve, Justice Democrats and Sunrise lists, the DSA feed, and the chapter covering each district. Then search each person by name with each organization's name. Capture before the primary where possible: pages are edited in place (Denver DSA's guide changed after the primary; the WFP roster now shows 2027).
3. Save each cited page: `npx tsx scripts/capture-endorsement-pages.ts --input pages.json --out-dir DIR [--proxy URL]`. Each entry is `{"id", "url", "via": "live" | "wayback"}`, with `timestamp`, `javascript`, `pdf` or `raw` where a page needs them (see the script's header). A live read also asks the Wayback Machine to save the page and records the snapshot.
4. Copy the saved files to `data/source/endorsements/<cycle>/`, write the people and records into the package by hand, then run `npm run data:endorsements` to fill in the summary and hash and run the verifier. `npm run data:endorsements:check` fails if the file is out of date.
5. Add a source-lock entry for each saved page and for the package, then run `npm run data:verify` and `npm run data:licenses`.

The verifier (`src/rapid-acquisition/primary-loss-endorsements.ts`, run by its test) fails on: a missing URL, Wayback URL or hash; a saved copy whose bytes do not match its hash; a quote not on the saved page or longer than 30 words; an organization outside the list; an aggregator URL; a field outside the record's fixed set; a word that labels a person's views (progressive, left, moderate, establishment and similar) in a name, quote or search note; a person marked not found with no pages searched; a loss without its holder and a winner; and a stale summary or package hash.
