# Learn view: spec (revision 2)

Status: built. Revision 1 treated the six topics as separate demos (a SQL tester, a pipeline tester and
so on). It did not read like the front page and it said little about Ciena. Revision 2 replaces it.

## What the Learn view is

One story told in seven chapters: a made-up operator, **Chesapeake Wave**, runs a Ciena optical
network. Every chapter takes one real Ciena product idea and makes it something you can operate:
photographs of real Ciena equipment, technical diagrams drawn from the model's own data, a "What Ciena
says" panel of dated and linked claims, and the engineering detail behind it.

| # | Chapter (slug) | The Ciena idea | What you operate | Logic in `src/lib/` |
|---|---|---|---|---|
| 0 | Ciena, layer by layer (`ciena`) | Chip to software, in one picture | A layered stack, a real 6500 photo, product cards that link to the chapters | `portfolio.ts`, `chapters.ts` |
| 1 | Inside the rack (`trip`) | Router, Waveserver, WaveLogic, the OTN frame | A photo with the active equipment outlined, the packet wrapped layer by layer | `trip.ts` |
| 2 | What is in the network? (`joins`) | Blue Planet Inventory | Services and the spans they cross; a bar chart shows the overcount | `joins.ts` |
| 3 | Lighting a wavelength (`light`) | Navigator NCS, Liquid Spectrum, WaveLogic rates | Route and spectrum assignment on a four-site mesh | `rwa.ts` |
| 4 | The fiber cut (`incident`) | Blue Planet assurance and agents | A cut, an alarm storm grouped by cause, a restoration you approve | `alarms.ts`, `incident.ts`, `rwa.ts` |
| 5 | Watching the light (`pipeline`) | Liquid Spectrum margin, telemetry | Readings, checks, a margin chart you can trace to rows | `pipeline.ts` |
| 6 | Handing work across time zones (`handoff`) | Ciena's offices, Emulation Cloud | Two workdays on a UTC clock, a failing then passing test | `handoff.ts` |

The chapters keep the earlier lesson mechanics (join fan-out, WHERE against HAVING, data checks,
idempotent loads, incident steps, risk ranking, test-first handoff). Each now runs on network data.

## Rules for every chapter

1. The first layer is plain language a fifth grader can follow: the story, the promise and every step
   text have sentences of 25 words or fewer. Technical detail is in `<details>` sections.
2. Every claim about a real product, company or standard is dated and linked. No invented metrics or
   customers. Vendor marketing percentages are left out.
3. All sample data is made up, and says so. The operator, its spans, services, readings, engineers and
   alarms are invented; the cities only place the sites. Modeled assumptions are labeled.
4. Every interactive control is a native element that works from the keyboard. Under
   `prefers-reduced-motion: reduce` transitions are off and nothing plays by itself.
5. Logic lives in `src/lib/` with unit tests. Components render what the functions return.
6. Each commit passes `npm run build && npm test`.

Checked by `src/lib/learn-data.test.ts`: a data file per chapter, a story of its own, "What Ciena says"
cards that cite sources that exist, short first-layer sentences, https links with read dates, and only
example domains and addresses in the data.

## Shared layout (`src/pages/learn/shared.tsx`)

Kicker and title, the story, an optional photo, a dark stage (words, a picture, step buttons),
"What Ciena says", a made-up-data note, "Read all the steps", "Go deeper" sections and dated sources.
The styles reuse `optical-story.css`; new rules are in `learn.css`. The view opens from `#learn` and
`#learn-<slug>`.

## The chapters

**0. Ciena, layer by layer.** Six layers: chips and modules, shelves and routers, line system, domain
control, operations software, test before rollout. Products come from `ciena.json`. A test requires
every Ciena product to sit in exactly one layer and every chapter to be reached from a layer.

**1. Inside the rack.** Eight steps from typing an address to light: DNS, TCP, TLS, HTTP, packets,
frames, OTN. The photo outlines the equipment doing the work at the router and Waveserver steps. The
nested boxes show TLS around HTTP and OTN around everything. Tests pin the nesting order and the TCP
exchange.

**2. What is in the network?** Four services and the spans they cross. INNER join: 4.4 Tb/s from 2.9
Tb/s sold. LEFT join: 4.5 Tb/s. Counting spans first: 2.9 Tb/s. HAVING returns S2 and S3; WHERE
long-haul then HAVING returns S3 only. Two bars to one scale show the copies.

**3. Lighting a wavelength.** Spectrum is 32 slots of 50 GHz. A wavelength needs the same slots on
every span. Reach per rate is the Ciena model in `optical.json`: 1.6 Tb/s 100 km, 1.2 Tb/s 1,000 km,
800G 2,000 km, 400G 4,000 km. Slots per rate (4, 3, 2, 1) are a labeled assumption. The controller
picks the shortest workable route and the first free gap, then lists a task for each site.

**4. The fiber cut.** Cutting L1 raises 11 alarms with both wavelengths on it; correlation explains 10
and leaves one unrelated alarm alone. With diverse routes only 7. Restoration moves P1 from 1.6 Tb/s to
1.2 Tb/s over Millbrook, Southbank, Northgate because the 130 km route has only 2-slot gaps. You approve or
reject; rejecting changes nothing. The "software" is plain code, not an AI model, and says so.

**5. Watching the light.** Readings of received power and OSNR per channel. Not-null, range and unique
checks; a blank OSNR read as 0 makes a healthy channel look 18 dB short. A renamed column stops the run
and names both columns. Loading by id twice equals once. The 18 dB the channel needs is a modeled
assumption.

**6. Handing work across time zones.** Meera (Gurugram) and Noor (Ottawa) are invented; the office cities
are from Ciena's worldwide page. A scheduling bug labels a maintenance window with its UTC day. The
chart shows the two 9-to-5 workdays almost never overlap.

## Photos

Real equipment photos from Wikimedia Commons, resized, credited in the page and in the sources:

- Ciena 6500 in a rack, and Waveserver units in a rack: C0pMer, CC BY-SA 4.0.
- Aerial fiber on a pole: RAIL P, CC0.

No product image from Ciena's own site is used.

## Known limits

- Sources marked "Living page" were read on the date shown; a person should reopen them before relying
  on a figure. Two Blue Planet press releases block automated fetching and were read through search.
- ITU recommendations show "edition in force on the ITU page" because the page dates were not read.
- NIST SP 800-30 and SP 800-53 were checked at their abstract pages only.
- Slot widths, the 18 dB threshold and the span lengths are modeled, not Ciena figures.

## Not done

Nothing is deployed from this spec. Pushing `main` deploys the GitHub Pages site.
