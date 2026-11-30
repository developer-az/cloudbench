# Cloudbench

**Live:** https://developer-az.github.io/cloudbench/

Compare the optical vendors that carry the traffic, then the same cloud workload on AWS, Azure
and GCP — and what the wire or circuit costs.

Optical transport is sold as boxes and promises, not workloads. Cloudbench starts with the market:
Ciena, Nokia, Infinera, Huawei, ZTE and Cisco compared on the fastest wavelength they publish, the
reach at that rate, what else they sell and a sourced deployment record. Then it prices a route on
the three with a full rate/reach ladder, and opens up the hardware inside Ciena. The cloud bill is
the demand side: the same 2 vCPU / 8 GB workload on AWS, Azure and GCP.

![Cloudbench's optical landing page: a live route, the three priced platforms, and the vendor board](docs/cloudbench.png)

## What v1 does

- Land on the optical market: six vendors compared on maximum wavelength, reach at that rate,
  platform, portfolio and a real deployment record. Three of them — Ciena, Nokia and Infinera —
  publish a complete rate-and-reach ladder and are priced on a route you control.
- Pick a shape (2, 4 or 8 vCPU at 4 GB per vCPU), the hours it runs, block storage, egress, a
  serverless usage profile (calls, duration, memory) and managed Postgres.
- Each provider is quoted on the smallest instance that fits, from its own public list price, plus
  its own storage, egress, serverless and database rules — Azure's 128 GB disk tiers, each
  provider's free egress allowance, the fact that GCP bills vCPU-seconds where AWS and Azure bill
  GB-seconds, and a Postgres instance priced on its own shape.
- The cheapest total is marked, every other offer states its premium over it, and each price links
  to the page it came from.
- Set a route — distance, capacity, protection — and the same page prices a private optical build
  on Ciena, Nokia and Infinera: the fastest wavelength that reaches, the regenerators the reach
  forces, the transponders that follow, and the monthly cost. Scrub the distance to see the exact
  steps where a rate or a regenerator changes the price.
- The total at the bottom is the cloud bill plus the wire. At 500 km and 3.2 Tbps the wire is 91.4%
  of it, which is the point: cloud pricing pages stop where the interesting cost starts.
- The on-ramp chapter prices the other way into a cloud: a dedicated circuit (Direct Connect,
  ExpressRoute, Interconnect) against the same volume of internet egress. Pick 1, 10 or 100 Gbps
  and the model charges the port, its gateway or attachment, and every gigabyte over it, then finds
  the volume where the fixed fee pays for itself. It also states which provider will not sell the
  circuit you asked for — GCP has no 1 Gbps dedicated interconnect, Azure no 100 Gbps standard
  circuit.
- A Ciena section inside the optical page explains what the wire actually is, without leaving the
  main view. It follows one signal from client port to client port — transponder, mux, amplifier,
  ROADM, fibre, receiver — then maps the route model onto Ciena's parts and shows the wavelengths,
  regenerators and line-side units a route implies. It also covers the hardware layers (silicon,
  modules, shelves, line system, routing), the software (Navigator NCS, Blue Planet), the four
  deployment types (metro DCI, long haul, submarine, coherent routing) and the modulation trade-off.
  Every company and product claim links to Ciena, the SEC, ITU-T or OIF.

Managed Postgres and serverless are the next slices, not hidden assumptions.

## Scenarios and terms

Three presets — a regional SaaS, a media studio and a protected global enterprise — price a whole
workload end to end with the same model, so the tool can be read without configuring it first. The
Scenarios tab also carries a glossary of the words in the numbers: vCPU, egress, free allowance,
block storage tier, wavelength, regenerator, transponder, 1+1 protection and p95.

## Provenance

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
| AWS | gp3, $0.08/GB-month | 100 GB | $0.09 → $0.05/GB across four tiers |
| Azure | Standard SSD, $0.075/GB-month in 128 GB tiers | 100 GB | $0.08 → $0.04/GB across four tiers |
| GCP | pd-balanced, $0.10/GiB-month | 1 GiB | $0.12 → $0.08/GiB across three tiers |

The earlier build used a flat first-tier rate and a 200 GB GCP allowance. Both were wrong at
volume: every provider steps the rate down, and GCP's internet egress table gives 1 GiB free.
The full tier walk is now the only egress model.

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

Optical capacity and reach in `src/data/optical.json` come from each vendor's own material:

| Platform | Max per wavelength | Published reach |
|---|---|---|
| Ciena WaveLogic 6 Extreme | 1.6T | 1.2T at 1,000 km; 800G long-haul |
| Nokia PSE-6s | 1.2T | 800G over 2,019 km (live trial) |
| Infinera ICE7 | 1.2T | 800G up to 3,000 km |

Line-side equipment is quoted, not listed, so the transponder cost and fibre rate are inputs on
the page, not facts. The reach used for each rate is shown next to the price.

## What Ciena is

Ciena is not a cloud. It builds the optical layer and the software that runs it, and sells it to
telcos, cloud providers and enterprises. Fiscal 2025 revenue was $4.77B, up 18.8%, and the year
split like this:

| Segment | FY2025 revenue | Share |
|---|---|---|
| Optical networking | $3.25B | 68% |
| Routing and switching | $430M | 9% |
| Platform software and services | $364M | 8% |
| Global services | $614M | 13% |
| Blue Planet automation | $116M | 2% |

Source: Ciena's [Q4 FY2025 release](https://www.sec.gov/Archives/edgar/data/0000936395/000162828025056425/ex9912025q4earningspressre.htm)
filed with the SEC.

The optical page carries the long Ciena section inside the main view: company and segment facts, an
interactive signal path, the hardware stack from WaveLogic DSPs to the 6500 and RLS, the software
layer, the four deployment types, a QAM constellation you can switch, a glossary, and a source
table. The vendor board above it links each competitor to its own product page.

Money is stored as integer nano-USD, because GCP publishes eight decimal places and hourly rates
are multiplied by hundreds of hours; floating point would drift by the monthly total.

## Searchable index

![Cloudbench index: 876 prices with provider and vCPU filters, medians and a cheapest-per-vCPU row](docs/index.png)

`npm run build:index` fetches 2,689 on-demand Linux prices with specs — every EC2 instance in
us-east-1, every Azure VM size with an East US list price, and every general-purpose GCP machine
type in us-central1 — and writes `src/data/index.json`. The Index view filters by provider, vCPU
floor and text, and reports the median price per vCPU-hour and the median monthly cost of the
filtered set. Coverage is one region per provider; the page states that rather than implying a
global catalogue.

## Measured, not quoted

`npm run measure` opens a TLS handshake to DynamoDB's regional endpoint in five AWS regions, 15
times each, and writes the samples to `src/data/latency.json` with the median, p95 and range. It is
one vantage point — Columbia, Maryland — and a handshake, not round-trip time. Azure and GCP front
their public endpoints at the nearest edge, so measuring them would measure the edge, not the
region; a fair multi-cloud test needs a probe VM in each region.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # pricing and formatting tests
npm run build
```

Two scripts refresh the data rather than the page:

```bash
npm run build:index   # re-fetch the 2,689 VM prices
npm run measure       # re-run the AWS handshakes
```

## Deploy

The app is static and runs two ways:

- **GitHub Pages** — `.github/workflows/pages.yml` runs the tests, builds, and deploys on every
  push to `main`. Live at https://developer-az.github.io/cloudbench/.
- **Vercel** — import the repo; it builds with `npm run build` and serves `dist`. No environment
  variables, no server.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2Fdeveloper-az%2Fcloudbench)

## Method

The Method page inside the app lists every source, assumption and exclusion. The short version:

- One region per provider, on-demand Linux, list prices, one snapshot date.
- The workload is matched on vCPU and memory, not instance names.
- Optical capacity and reach are vendor figures; line-side cost is an input.
- Measurements are one vantage point and a handshake, not a benchmark.

## Roadmap

1. Probe VMs in each region, so the measured section covers all three clouds instead of only AWS
   handshakes.
2. More regions and committed-use discounts, which move the ranking more than list prices do.
3. ExpressRoute Direct and GCP Partner Interconnect, priced separately from the standard circuits.
