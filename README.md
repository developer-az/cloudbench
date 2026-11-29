# Cloudbench

Compare what the same workload costs on AWS, Azure and GCP — and, next, what it costs to connect it.

Cloud pricing pages sell instances, not workloads. The same 2 vCPU / 8 GB box is an `m7i.large`
at one provider, a `Standard_D2s_v5` at another, and an `e2-standard-2` at a third; the numbers are
easy to find and hard to compare. Cloudbench prices the *shape* on every provider, quotes the
smallest instance that fits, and shows the delta in money per month.

![Cloudbench comparing 2 vCPU / 8 GB across AWS, Azure and GCP](docs/cloudbench.png)

## What v1 does

- Pick a shape (2, 4 or 8 vCPU at 4 GB per vCPU) and the hours it runs.
- Each provider is quoted on the smallest instance that fits, from its own public list price.
- The cheapest is marked, every other offer states its premium over it, and each price links to
  the page it came from.

Everything is on-demand Linux compute for one instance. Storage, egress, managed Postgres,
serverless and the network are the next slices, not hidden assumptions.

## Provenance

Every number in `src/data/compute.json` carries the page it was read from and the snapshot date
shown in the header. The current snapshot is 2026-11-28, US East:

| Provider | Region | Instance | Hourly |
|---|---|---|---|
| AWS | us-east-1 | m7i.large | $0.1008 |
| Azure | eastus | Standard_D2s_v5 | $0.0960 |
| GCP | us-east1 | e2-standard-2 | $0.0670 |

Money is stored as integer nano-USD, because GCP publishes eight decimal places and hourly rates
are multiplied by hundreds of hours; floating point would drift by the monthly total.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # pricing and formatting tests
npm run build
```

## Roadmap

1. Storage, egress, managed Postgres and serverless on the same workload.
2. Transport: public internet vs cloud interconnect vs private optical, with the assumptions shown
   (wavelengths, regenerators, reach, power, latency) — where network vendors such as Ciena enter
   the comparison honestly, on specs rather than invented prices.
3. A methodology page listing every source, assumption and exclusion.
