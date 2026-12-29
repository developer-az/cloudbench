# Cloudbench

**Live:** https://developer-az.github.io/cloudbench/

Cloudbench tells the story of one fiber service: 800 Gb/s between Ashburn, Virginia, and Columbia,
Maryland. In six short steps you see data become light, take a route and meet a distance limit. Then
you repair the service after its fiber is cut, and see what a backup would cost. Everything else, from
cloud prices to equipment makers, is sorted by question under Explore.

![The opening screen: Keep the light on](docs/cloudbench.png)

Contents: [Why](#why) · [What it does](#what-it-does) · [How to use it](#how-to-use-it) ·
[How the model works](#how-the-model-works) · [Data and sources](#data-and-sources) ·
[Limits](#limits) · [Run it](#run-it) · [Roadmap](#roadmap)

## Why

Cloud price comparisons usually stop at the data center door. Data still has to travel between
sites, and for a private high-capacity link, that trip can cost far more than the servers. In the
*Add up an app's cloud bill* example, a small app costs about $260 a month in the cloud, while its modeled 500 km,
3.2 Tb/s fiber route costs $2,750: **91.4% of the combined estimate**.

Optical networking is also hard to learn and hard to compare:

- **Explanations assume too much.** Most material starts with wavelengths and modulation.
  Cloudbench follows one service and explains a term when the story needs it.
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
| New to networking | The story, from step 1 | How does data cross a city inside glass, and what happens when the glass breaks? |
| In business or procurement | Price a fiber route; Compare equipment makers | What drives the cost, and who sells what? |
| A cloud engineer | Pick a cloud for a job; Nearest cloud to a city | Which cloud fits, and how close is it? |
| A network engineer or student | The fiber-cut drill; Find room for a signal | Why does one route work and another fail? |
| Following Ciena | Get to know Ciena | What has been announced, when, and by whom? |

## What it does

### Tells one story

The story follows the same modeled service from the first screen to the last:

1. **Equipment:** how data becomes light, with Ciena's equipment as the example.
2. **Route:** Ashburn to Columbia on a map. The route is made up and says so. The real Maryland
   Broadband Cooperative network is drawn behind it for context.
3. **Distance:** how far a signal goes at each speed.
4. **Fiber cut:** a drill in which you switch the service on, cut its fiber and restore it. Any run can be
   shared as a replay link.
5. **Backup:** how much fiber capacity a reserved path uses.
6. **Cost:** the price of that link, $700 a month alone and $2,175 with its backup. Both are modeled.

![The fiber-cut drill after the service is restored through Richmond](docs/fiber-cut.png)

![The last step: the link's monthly price with and without a backup](docs/link-price.png)

### Answers questions in Explore

| Question | Topics |
|---|---|
| How does light carry data? | Follow a photo to a server; step through a web request; find room for a signal |
| How do people keep it running? | See the layers of a network; trace many alarms to one cut; check readings before trusting them |
| How do engineers check their work? | Count capacity correctly; hand work across time zones |
| Who builds it, and where? | Compare six equipment makers; see networks on a map; get to know Ciena |
| What does it cost, and which cloud fits? | Price a fiber route; add up an app's cloud bill; compare 2,689 server prices; nearest cloud to a city; pick a cloud for a job; test your own connection |
| What do the words and numbers mean? | Check the assumptions and sources; look up a word |

![The Explore page, sorted by question](docs/explore.png)

The lessons use a made-up network with made-up towns, separate from the story's service. Its signals are
narrower and reach farther than the drill's, so the two can accept different routes.

An unpublished figure never counts as a win, and a server without a sourced benchmark never gets an
invented score. Company news is curated by hand and never changes the calculator's inputs.

## How to use it

**Learn how fiber works.** Open the site and choose *Start the story*. If you leave partway, the opening
screen offers to continue where you stopped.

**Price a route.** In Explore, open *Price a fiber route* and type a distance or drag the slider. Change
the equipment price, fiber price or contract length if you have real figures.

**Compare a cloud bill.** Open *Add up an app's cloud bill* and set the server size, storage and data
sent out. The three example businesses use the same two models.

**Check a number.** Follow the source link beside it, or open *Check the assumptions and sources*.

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
so price differences come from speed and reach, not negotiated discounts. The model's backup
switch doubles equipment but does not add a second fiber charge. The story's backup runs over a much longer
path, so the last step prices it as a second link with its own fiber.

Cloud offers use the smallest instance that fits the requested vCPU and memory. Money is stored as
integer nano-USD, because hourly rates with up to eight decimals are multiplied by hundreds of hours.

## Data and sources

Every number in `src/data/compute.json` carries the page it was read from and the snapshot date. The current snapshot is 2026-11-28, US East:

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

The site is React 19, TypeScript and Vite, with no backend, database or API keys.

| Path | What is there |
|---|---|
| `src/exhibit/site.ts` | Every page: its name, address, introduction and place in the Story or Explore |
| `src/exhibit/router.ts` | Which page each address opens, including older links |
| `src/exhibit/ExhibitApp.tsx`, `SiteBar.tsx`, `PageFrame.tsx` | Page switching, the top bar and the shared heading and footer |
| `src/exhibit/*Act.tsx`, `*Step.tsx` | The content of each page |
| `src/exhibit/story-labs/` | The hands-on lessons and the fiber-cut drill |
| `src/lib/` | Pricing models, lesson logic and tests |
| `src/data/` | Price snapshots, vendor profiles, scenarios and lesson content (`learn-*.json`) |

Pushing to `main` runs the tests, builds and deploys to GitHub Pages through
`.github/workflows/pages.yml`.

## Roadmap

1. Probe servers in each region, so measurements cover all three clouds.
2. More regions and committed-use discounts.
3. ExpressRoute Direct and GCP Partner Interconnect.

## Credits

- Mountain photo: [Luca Zanon / Unsplash](https://unsplash.com/photos/X0OoHrPvgXE).
- Fiber cable: [Infestor](https://commons.wikimedia.org/wiki/File:RibbonCutout1.jpg),
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); resized.
- Ciena 6500 and Waveserver rack photos in the lessons: C0pMer on Wikimedia Commons,
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); resized
  ([6500](https://commons.wikimedia.org/wiki/File:Ciena_6500.jpg),
  [Waveserver](https://commons.wikimedia.org/wiki/File:Ciena_6500_alt.jpg)).
- Aerial fiber on a pole in the photo topic: [RAIL P](https://commons.wikimedia.org/wiki/File:Aerial_ADSS_FTTH_Poland.jpg),
  CC0; resized.
- Cable installation: [Stealth Communications](https://commons.wikimedia.org/wiki/File:Stealth_Fiber_Crew_installing_fiber_cable_underneath_the_streets_of_Manhattan.jpg),
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/); resized.

Cloudbench is an independent project and is not affiliated with the vendors it compares. Vendor
names and logos belong to their owners.
