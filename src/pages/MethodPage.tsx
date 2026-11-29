import type { ComputeSnapshot, IndexSnapshot, LatencySnapshot, OpticalVendor } from '../types';

const date = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const SOURCES = [
  ['AWS compute', 'EC2 on-demand price list, us-east-1', 'https://aws.amazon.com/ec2/pricing/on-demand/'],
  ['Azure compute', 'Retail Prices API and the VM pricing calculator data, East US', 'https://azure.microsoft.com/en-us/pricing/details/virtual-machines/linux/'],
  ['GCP compute', 'General-purpose machine type pricing, us-central1', 'https://cloud.google.com/products/compute/pricing/general-purpose'],
  ['Storage', 'gp3, Azure Standard SSD tiers, pd-balanced', 'https://aws.amazon.com/ebs/pricing/'],
  ['Egress', 'First paid internet egress tier in each region', 'https://cloud.google.com/vpc/network-pricing'],
  ['Functions', 'Lambda, Functions Consumption, Cloud Run functions', 'https://cloud.google.com/functions/pricing'],
  ['Managed Postgres', 'RDS, Flexible Server Ddsv5, Cloud SQL', 'https://cloud.google.com/sql/pricing'],
  ['Optical platforms', 'WaveLogic 6 Extreme, PSE-6s, ICE7 datasheets', 'https://www.ciena.com/products/wavelogic/wavelogic-6/wavelogic-6-extreme'],
  ['Measurements', 'TLS handshakes from one workstation', 'https://github.com/developer-az/cloudbench/tree/main/scripts'],
] as const;

const ASSUMPTIONS = [
  ['One region per provider', 'us-east-1, East US, us-central1. Same region class, different cities; latency differences are not priced.'],
  ['Smallest instance that fits', 'vCPU and memory are the matching criteria. An instance with more of either is allowed when nothing fits exactly.'],
  ['730 hours a month', 'The default for always-on. The hours control changes compute and database compute, not storage or egress.'],
  ['Azure disk tiers', 'Azure bills disks in 128 GB increments, so 100 GB costs the 128 GB price. AWS and GCP bill the provisioned size.'],
  ['Egress allowance', '100 GB free at AWS and Azure, 200 GB at GCP, then the first paid tier.'],
  ['Postgres shape', 'Two vCPU and 8 GB with 100 GB of storage. The database is priced separately from the application instances.'],
  ['Transponder cost', '$18,000 per 800G-class line-side unit, amortized over the chosen term. A model input, not a vendor quote.'],
  ['Fibre cost', '$2.50 per route-kilometre per month. A model input; dark fibre and right-of-way vary by route.'],
  ['Regeneration', 'Reach is the published distance at each wavelength rate. Spans = distance ÷ reach; transponders = wavelengths × spans × protection.'],
  ['Latency', '5 microseconds per kilometre, one way. Fibre propagation, not measured network latency.'],
] as const;

const EXCLUDED = [
  'Cloud interconnect (Direct Connect, ExpressRoute, Interconnect) — a traffic model, not a capacity build',
  'Support plans, tax, and negotiated or committed discounts',
  'Spot, preemptible, reserved and savings-plan pricing',
  'Windows, GPU and SQL Server licensing',
  'Power, cooling and rack space for the optical build',
  'SLAs, availability and migration costs',
  'Multi-region or multi-cloud replication',
] as const;

export function MethodPage({
  compute,
  index,
  latency,
  vendors,
}: {
  compute: ComputeSnapshot;
  index: IndexSnapshot;
  latency: LatencySnapshot;
  vendors: OpticalVendor[];
}) {
  const opticalDate = date(compute.retrievedAt);

  return (
    <>
      <header className="masthead">
        <p className="eyebrow">Method</p>
        <h1>Where every number comes from.</h1>
        <p className="lede">
          Cloudbench is a cost model, not a quote. Every price is a public list price with a source
          and a date; every assumption is stated; everything excluded is named so it cannot be
          mistaken for an omission.
        </p>
      </header>

      <section className="method-block" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources</h2>
        <p className="method-intro">
          Compute snapshot {date(compute.retrievedAt)} · index {date(index.builtAt)} · measurements{' '}
          {date(latency.measuredAt)} · optical platform data {opticalDate}.
        </p>
        <div className="table-wrap">
          <table className="wire-table method-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>What it covers</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {SOURCES.map(([name, what, url]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{what}</td>
                  <td>
                    <a href={url} target="_blank" rel="noreferrer">
                      Link ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="method-block" aria-labelledby="assumptions-title">
        <h2 id="assumptions-title">Assumptions</h2>
        <dl className="method-list">
          {ASSUMPTIONS.map(([term, text]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="method-block" aria-labelledby="excluded-title">
        <h2 id="excluded-title">Not in the model</h2>
        <ul className="method-excluded">
          {EXCLUDED.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="method-block" aria-labelledby="measure-title">
        <h2 id="measure-title">About the measurements</h2>
        <p className="method-intro">
          {latency.method}, {latency.samplesPerEndpoint} samples per endpoint, from{' '}
          {latency.vantage}. These are handshake times, not region round-trip times, and only AWS is
          measured: DynamoDB publishes a per-region endpoint, while Azure and GCP front their public
          endpoints at the nearest edge. A fair multi-cloud test needs a probe VM in each region.
        </p>
      </section>

      <p className="method-note">
        The optical comparison uses {vendors.map((v) => v.name).join(', ')} capacity and reach from
        their published material. Line-side list prices are negotiated, which is why the transponder
        cost is an input on the page rather than a number in this table.
      </p>
    </>
  );
}
