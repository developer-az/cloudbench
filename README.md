# Cloudbench

**Live:** https://developer-az.github.io/cloudbench/

Cloudbench explains how data crosses a fiber network, then helps you estimate what that network and
the cloud on either end of it cost. It starts with a photo moving between two phones, and goes as
deep as transponders, modulation and network software for readers who want that. The site opens on one lit fiber between
Virginia and Maryland that you can cut and restore, hands you the full drill, then follows the signal through thirteen chapters.

![The opening page: light crossing a bundle of fibers from Ashburn to Columbia](docs/cloudbench.png)

Contents: [Why](#why) · [What it does](#what-it-does) · [How to use it](#how-to-use-it) ·
[How the model works](#how-the-model-works) · [Data and sources](#data-and-sources) ·
[Limits](#limits) · [Run it](#run-it) · [Roadmap](#roadmap)

## Why

Cloud price comparisons usually stop at the data center door. Data still has to travel between
sites, and for a private high-capacity link, that trip can cost far more than the servers. In the
default example, a small app costs about $260 a month in the cloud, while its modeled 500 km,
3.2 Tb/s fiber route costs $2,750: **91.4% of the combined estimate**.

Optical networking is also hard to learn and hard to compare:

- **Explanations assume too much.** Most material starts with wavelengths and modulation.
  Cloudbench starts with a photo, and introduces a term only when the story needs it.
- **Vendors describe speed and reach differently.** A top speed means little without the distance
  it covers. Cloudbench shows both, and asks the three modeled platforms the same question about
  the same route.
- **Equipment prices are negotiated.** There is rarely a list price to look up. Cloudbench uses
  visible assumptions you can change, instead of presenting a guess as a quote.
- **Claims get mixed together.** A live trial, a datasheet figure and a financial result are
  different kinds of evidence. Company updates here are dated, labeled and linked to their source.

Ciena gets the deepest coverage because its main business is optical networking, which makes it a
good way to see how the hardware and software fit together. It is also a Maryland company, so the
site includes a section on Ciena in Maryland and the D.C. area.

### Who it is for

| If you are | Start with | You can answer |
|---|---|---|
| New to networking | The photo journey | How does a picture cross a country inside glass? |
| In business or procurement | Route budget and vendors | What drives the cost, and who sells what? |
| A cloud or infrastructure engineer | Cloud and On-ramp | When does a private circuit beat internet egress? |
| A network engineer or student | The engineering lab | What does each box on the signal path do? |
| Following Ciena | Developments, Maryland & D.C. | What has been announced, when, and by whom? |
| Learning by doing | Learn | How do joins, data checks, incidents and network operations work? |

## What it does

### Puts contenders in an arena

Right under the opening photo, an unnumbered arena runs the same sourced tests for every
contender: a Geekbench 6 multi-core leaderboard for the benchmarked cloud instances (with
points-per-dollar and list price on each row), a top-rate leaderboard for the six optical
platforms, and a pick-two head-to-head that scores each row — multi-core, single-core,
points per dollar, price, published network for cloud; top rate and reach for optical.
Unpublished reaches score no win, and instances without a sourced benchmark are priced
elsewhere but never given an invented score. Tapping leaderboard rows sets contender A
then B. A Ciena watch strip closes the arena with the newest dated Ciena items.

### Follows a photo through the network

Four stops show the trip in an interactive 3D scene: send, turn into light, cross the distance, and
arrive. The scene uses CSS 3D and respects reduced-motion settings.

![A photo’s path: six stops from phone to server, with the long-haul fiber selected and 2.5 ms of light in glass](docs/journey.png)

### Estimates a route budget

Choose a distance, a capacity and whether to add backup equipment. Cloudbench prices the route on
Ciena, Nokia and Infinera platforms and draws it. **Every platform tied for the lowest price is
highlighted**; at 500 km and 1.6 Tb/s, all three come to $2,250 a month.

![The fiber price tool at 500 km: transponder, fibre and term dials above a monthly price curve, with the bill split between equipment and fibre](docs/route-budget.png)

### Compares six platforms

Ciena, Nokia, Infinera, Huawei, ZTE and Cisco are compared on what they sell, their top speed per
light channel, the distance at that speed and their published results. Infinera is now part of
Nokia and is listed separately as a platform. The last three are not priced.

![Six equipment makers on one speed-versus-reach chart, with Ciena’s profile beside it](docs/vendors.png)

### Opens Ciena's engineering

The optional lab covers the signal path, a 3D hardware stack, network types, modulation, a glossary
and the software: Navigator NCS for running the optical network, Blue Planet for automation across
networks, and Emulation Cloud for testing without the hardware.

![From data to light: bits turning into light across the signal path, with the same path in 3D](docs/engineering-lab.png)

### Tracks Ciena, including Maryland and D.C.

Updates come from Ciena's engineering blog, newsroom and investor releases. A local section covers:

- the [Maple Lawn office lease](https://sjpi.com/press-releases/ciena-relocating-corporate-offices-to-maple-lawn)
  in Fulton, near Columbia (July 2026);
- the [Maryland Broadband Cooperative upgrade](https://www.ciena.com/about/newsroom/press-releases/maryland-broadband-cooperative-picks-ciena-for-statewide-middle-mile-network)
  (February 2023);
- [NOAA's D.C.-area network](https://www.ciena.com/about/newsroom/press-releases/National-Oceanic-and-Atmospheric-Administration-NOAA-Improves-Environmental-Science-Research-with-Advanced-Network-Powered-by-Ciena_prx.html)
  (June 2015, labeled historical).

This list is curated by hand and was last checked December 1, 2026. It is not an automatic feed,
and announcements never change the calculator's inputs.

![The Mid-Atlantic route map, with Maryland Broadband Cooperative, Ciena and cloud locations](docs/maryland-dc.png)

### Compares cloud bills and ways to connect

The same workload is priced on AWS, Azure and Google Cloud: server, storage, data sent out,
functions and managed Postgres. The on-ramp section then compares internet egress with a dedicated
circuit and finds the monthly volume where the circuit pays for itself.

![The workload sliders and a cloud bill broken into compute, storage, Postgres, egress and functions](docs/cloud.png)

![A modeled monthly total split between the cloud bill and the private fiber link, with the workload controls below](docs/onramp.png)

### Gives worked examples and a price index

Three scenarios (a software team, a film studio and a bank) open in the calculator with their
inputs filled in. The index searches 2,689 server prices by provider, size and text.

![Three worked jobs with their cloud and fiber costs: Regional SaaS, Media production and Global enterprise](docs/scenarios.png)

![The market wall: 2,689 cloud prices plotted by server size and monthly bill](docs/index.png)

### Puts Ciena's company story on one page

The Ciena view (`#showcase`) lays out a dated timeline from 1992 to 2026, five principles from Gary Smith's published words, how the company earns and builds, where its software meets its hardware, and a six-vendor comparison. Each claim links to a dated source, and the hinge stages open the matching [Learn](#runs-a-ciena-network-as-a-story) chapter.

### Runs a Ciena network as a story

The Learn view follows a made-up operator, Chesapeake Wave, through one working Ciena network. It opens
with Ciena layer by layer, from chip to software, then goes through six chapters. Each one pairs a
real Ciena product idea with real photos, a technical diagram drawn from the model's own data, a
"What Ciena says" panel of dated claims, and the engineering behind it:

- **Inside the rack:** a photo of Ciena Waveserver units, with the equipment doing each step outlined,
  from the router port to the light in the fiber.
- **What is in the network?** Blue Planet Inventory as two tables. A join makes a report say 4.4 Tb/s
  when 2.9 Tb/s was sold, and a chart shows the copies.
- **Lighting a wavelength:** route and spectrum assignment on a four-site mesh. A faster rate reaches a
  shorter distance, and the same slice of spectrum must be free on every span.
- **The fiber cut:** 11 alarms grouped into one cause, then a restoration at a lower rate that you
  approve or reject. The software that suggests it is plain code, not an AI model.
- **Watching the light:** readings, checks and a margin chart you can trace back to the rows behind it.
- **Handing work across time zones:** two workdays on a UTC clock, and a failing test that becomes a passing one.

Every claim about a real product or standard carries a date and a link. The first layer is plain language,
technical detail is in expandable sections, all sample data is made up, and everything works from the
keyboard. The logic lives in `src/lib/` with unit tests; the specification is in
[docs/learn-spec.md](docs/learn-spec.md).

![Inside the rack lab: a photo of Ciena Waveserver units with the line-side units outlined, beside the protocol stack](docs/learn-rack.png)

![Backup comparison: finding capacity after the cut measured against reserving a backup, with 0 Gb/s against 800 Gb/s at the cut](docs/learn-restore.png)

## How to use it

**Learn how fiber works.** Open the site, choose *Follow the photo*, and step through the four stops.
*Read the whole journey* shows all of it as text.

**Estimate a route.** Go to *Route budget*, set the distance and data rate, then open the capacity and
equipment details to see the light channels, signal rebuild stops and cost split. Select another
platform to draw it on the route.

**Compare a cloud bill.** Open *Cloud* and set the server size, hours, storage and data sent out. The
combined total adds the cheapest cloud bill to the cheapest fiber route. Change the equipment and
fiber costs under *Assumptions* if you have real figures.

**Decide on a private circuit.** Open *On-ramp*, set your monthly volume and circuit size, and read
the break-even. The on-ramp is an alternative to compare, and is not added to the combined total.

**Check a number.** Follow the source link beside it, or open *Method and sources* in the footer.

## How the model works

For each platform and each speed it can run:

```text
light channels = round up(capacity / speed per channel)
spans          = round up(distance / modeled reach at that speed)
equipment      = light channels x spans x (2 with backup, otherwise 1)
monthly cost   = equipment x unit cost / months in term
               + distance x fiber cost per km
```

Cloudbench keeps the speed that needs the least equipment. Defaults are **$18,000 per line-side unit**,
**$2.50 per km per month** for fiber, and a **three-year term**. All platforms share the same unit cost,
so price differences come from speed and reach, not negotiated discounts. Backup doubles equipment
but does not add a second fiber charge.

Cloud offers use the smallest instance that fits the requested vCPU and memory. Money is stored as
integer nano-USD, because hourly rates with up to eight decimals are multiplied by hundreds of hours.

## Data and sources

Every number in `src/data/compute.json` carries the page it was read from and the snapshot date
shown in the header. The current snapshot is 2026-11-28, US East:

| Provider | Region | Instance | Hourly |
|---|---|---|---|
| AWS | us-east-1 | m7i.large | $0.1008 |
| Azure | eastus | Standard_D2s_v5 | $0.0960 |
| GCP | us-east1 | e2-standard-2 | $0.0670 |

Storage and egress in `src/data/bill.json`, same region, same date:

| Provider | Storage | Free egress | Internet egress after |
|---|---|---|---|
| AWS | gp3, $0.08/GB-month | 100 GB | $0.09 to $0.05/GB across four tiers |
| Azure | Standard SSD, $0.075/GB-month in 128 GB tiers | 100 GB | $0.08 to $0.04/GB across four tiers |
| GCP | pd-balanced, $0.10/GiB-month | 1 GiB | $0.12 to $0.08/GiB across three tiers |

Egress is charged through each provider's full tier table after its free allowance.

Serverless, same workload (5M calls, 200 ms, 512 MB):

| Provider | Requests | Compute |
|---|---|---|
| AWS Lambda | $0.20 per million | $0.0000166667 per GB-second |
| Azure Functions | $0.20 per million | $0.000016 per GB-second |
| GCP Cloud Run functions | $0.40 per million | $0.000024 per vCPU-second + $0.0000025 per GiB-second |

Managed Postgres (2 vCPU / 8 GB, 100 GB storage):

| Provider | Compute | Storage |
|---|---|---|
| AWS | RDS db.m7g.large, $0.168/hr | gp3, $0.115/GB-month |
| Azure | Flexible Server Ddsv5, $0.089/vCore-hr (2 vCore) | $0.115/GB-month |
| GCP | Cloud SQL 2 vCPU / 8 GiB, $0.1386/hr | SSD, $0.17/GiB-month |

Cloud interconnect in `src/data/interconnect.json`, read 2026-11-29. Fixed costs include the
gateway or VLAN attachment each circuit size needs:

| Provider | Product | 1 Gbps | 10 Gbps | 100 Gbps | Over the circuit |
|---|---|---|---|---|---|
| AWS | Direct Connect | $219/mo | $1,642.50/mo | $16,425/mo | $0.02/GB |
| Azure | ExpressRoute Standard | $574.70/mo | $4,765.10/mo | not offered | $0.03/GB |
| GCP | Dedicated Interconnect | not offered | $1,772.44/mo | $17,724.40/mo | $0.02/GiB |

A 10 Gbps circuit carries 2,628 TB a month at 80% of line rate before a second one is added.
The 1 Gbps ports pay back at about 3 TB (AWS) and 12 TB (Azure); the 10 Gbps circuits at about
25 TB (AWS), 26 TB (GCP) and 139 TB (Azure). Above those volumes the circuit is cheaper than
the same bytes on the public internet.

Optical inputs are in `src/data/optical.json`. They mix published figures, trial results and
conservative modeling assumptions:

| Platform | Modeled speed and reach |
|---|---|
| Ciena WaveLogic 6 Extreme | 1.6T to 100 km; 1.2T to 1,000 km; 800G to 2,000 km; 400G to 4,000 km |
| Nokia PSE-6s | 1.2T to 118 km; 800G to 2,019 km; 400G to 4,000 km |
| Infinera ICE7 | 1.2T to 100 km; 800G to 3,000 km; 400G to 4,500 km |

The index covers EC2 in us-east-1, Azure VMs in East US and general-purpose GCP machines in
us-central1. The latency table measures TLS handshakes to five AWS regions from Columbia, Maryland,
15 samples each.

## Limits

- Fiber prices are planning estimates, not vendor quotes. Installation, power, staffing, rack space
  and real route conditions are excluded.
- Reach depends on the fiber, amplifiers and channel plan. A trial result on one network does not
  guarantee the same result on another.
- Cloud prices are dated snapshots of one region per provider, without commitments, support or tax.
- Amplifier positions in the route drawing are illustrative.
- The measurements come from one location and only AWS. Azure and GCP route their public endpoints
  through a nearby edge, so the same test would not measure the region.

## Run it

Requires Node 22 or later.

```bash
npm install
npm run dev           # http://localhost:5173
npm test              # pricing and data tests
npm run build         # type-check and build to dist/

npm run build:index   # refresh the server price index
npm run measure       # rerun the AWS handshakes
```

The site is React 19, TypeScript and Vite, with no backend, database or API keys. The price index and
method pages load only when opened.

| Path | What is there |
|---|---|
| `src/exhibit/ArenaAct.tsx`, `src/lib/arena.ts` | The arena: leaderboards, head-to-head comparator, Ciena watch |
| `src/pages/OpticalStory.tsx` | The photo journey |
| `src/pages/OpticalPage.tsx` | Route budget and vendor comparison |
| `src/pages/CienaDeepDive.tsx` | Engineering lab |
| `src/pages/CienaDevelopments.tsx` | Dated Ciena, Maryland and D.C. updates |
| `src/pages/CienaShowcase.tsx`, `src/data/ciena-showcase.json`, `src/pages/ciena-showcase.css` | The Ciena showcase page |
| `src/pages/LearnPage.tsx`, `src/pages/learn/` | The Learn story: seven chapters and their diagrams |
| `src/App.tsx` | Navigation, cloud calculator and on-ramp |
| `src/lib/` | Pricing models, lesson logic and tests |
| `src/data/` | Price snapshots, vendor profiles, scenarios and lesson content (`learn-*.json`) |

Pushing to `main` runs the tests, builds and deploys to GitHub Pages through
`.github/workflows/pages.yml`.

## Design

- **Dark is where light is shown, white is where you read.** Amber always means the signal and red means a break.
  Every color, type size and space is a token in `src/styles.css`; chapters do not define their own.
- **The story runs in the dark.** Everything from the opening through the reach comparison sits in `.night`, which
  turns the same tokens over. The page fades to a soft white where the cost chapter starts.
- **Look before you jump.** The cards after the drill and the Chapters menu play a short recording of the place they
  open (`src/exhibit/Preview.tsx`, files in `public/previews`). A recording downloads only when someone points at it,
  and stays a still picture with reduced motion or data saving on. They are captures of this page, so record them
  again when a chapter's look changes.
- **One fiber ties the chapters together.** `SectionLabel` draws it above every headline, and it lights as you scroll.
- **One typeface.** Headlines use the wide end of the same variable font (Archivo, in `src/fonts`) that sets the
  text. IBM Plex Mono is for data and terminal output.
- **The loading line is real.** `index.html` draws an unlit fiber before any script runs. It lights as the code, the
  page and the type arrive, then opens into the scene, which uses the same curve (`src/lib/light-route.ts`).
  It never waits longer than loading does, and the entrance plays once per tab.
- **The opening loads first.** `src/exhibit/Sections.tsx` holds every other chapter and arrives as one piece, so a
  deep link never lands on a page that is still growing above it.

## Roadmap

1. Probe servers in each region, so measurements cover all three clouds.
2. More regions and committed-use discounts.
3. ExpressRoute Direct and GCP Partner Interconnect.

## Credits

- Mountain photo: [Luca Zanon / Unsplash](https://unsplash.com/photos/X0OoHrPvgXE).
- Fiber cable: [Infestor](https://commons.wikimedia.org/wiki/File:RibbonCutout1.jpg),
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); resized.
- Ciena 6500 and Waveserver rack photos in Learn: C0pMer on Wikimedia Commons,
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); resized
  ([6500](https://commons.wikimedia.org/wiki/File:Ciena_6500.jpg),
  [Waveserver](https://commons.wikimedia.org/wiki/File:Ciena_6500_alt.jpg)).
- Aerial fiber on a pole in Learn: [RAIL P](https://commons.wikimedia.org/wiki/File:Aerial_ADSS_FTTH_Poland.jpg),
  CC0; resized.
- Cable installation: [Stealth Communications](https://commons.wikimedia.org/wiki/File:Stealth_Fiber_Crew_installing_fiber_cable_underneath_the_streets_of_Manhattan.jpg),
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/); resized.

Cloudbench is an independent project and is not affiliated with the vendors it compares. Vendor
names and logos belong to their owners.
