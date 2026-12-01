import { useEffect } from 'react';
import type {
  ComputeSnapshot,
  IndexSnapshot,
  InterconnectSnapshot,
  LatencySnapshot,
  OpticalVendor,
} from '../types';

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
  ['Internet egress', 'Full tier table per provider, after the free allowance', 'https://cloud.google.com/vpc/network-pricing'],
  ['Cloud interconnect', 'Direct Connect, ExpressRoute Standard, Dedicated Interconnect — 1, 10 and 100 Gbps', 'https://cloud.google.com/network-connectivity/docs/interconnect/pricing'],
  ['Functions', 'Lambda, Functions Consumption, Cloud Run functions', 'https://cloud.google.com/functions/pricing'],
  ['Managed Postgres', 'RDS, Flexible Server Ddsv5, Cloud SQL', 'https://cloud.google.com/sql/pricing'],
  ['Optical platforms', 'WaveLogic 6 Extreme, PSE-6s, ICE7 datasheets', 'https://www.ciena.com/products/wavelogic/wavelogic-6/wavelogic-6-extreme'],
  ['Measurements', 'TLS handshakes from one workstation', 'https://github.com/developer-az/cloudbench/tree/main/scripts'],
] as const;

const ASSUMPTIONS = [
  ['One region per provider', 'The calculator uses us-east-1, East US and us-east1; the index uses us-central1 for GCP. Same region class, different cities; latency differences are not priced.'],
  ['Smallest instance that fits', 'vCPU and memory are the matching criteria. An instance with more of either is allowed when nothing fits exactly.'],
  ['730 hours a month', 'The default for always-on. The hours control changes compute and database compute, not storage or egress.'],
  ['Azure disk tiers', 'Azure bills disks in 128 GB increments, so 100 GB costs the 128 GB price. AWS and GCP bill the provisioned size.'],
  ['Egress allowance', '100 GB free at AWS and Azure, 1 GiB at GCP, then the first paid tier. Above the allowance each provider steps down through its own tier table.'],
  ['Postgres shape', 'Two vCPU and 8 GB with 100 GB of storage. The database is priced separately from the application instances.'],
  ['Circuit sizing', 'The port or circuit plus the gateway or attachment that size needs. Azure pairs a 1 Gbps circuit with a Standard gateway and a 10 Gbps circuit with an Ultra Performance gateway.'],
  ['Circuit utilisation', '80% of line rate at peak, 730 hours a month. A 10 Gbps circuit carries 2,628 TB before a second circuit is added.'],
  ['Gigabytes and gibibytes', 'The page works in decimal GB. GCP publishes in GiB, so volume is converted (1 GiB = 1.0737 GB) before its rate is applied; the same conversion applies to its internet egress tiers.'],
  ['On-ramp break-even', 'The volume where internet egress equals circuit plus transfer, solved numerically because adding a second circuit steps the fee up. A provider that does not sell the chosen circuit size is shown, not guessed at.'],
  ['Optical vendor comparison', 'Six vendors are compared on published platform claims. Only Ciena, Nokia and Infinera enter the cost model, using a table of rates and reaches that mixes published figures, trial results and conservative modeling assumptions; Huawei, ZTE and Cisco are compared on portfolio and record, not priced.'],
  ['Transponder cost', '$18,000 per 800G-class line-side unit, amortized over the chosen term. A model input, not a vendor quote.'],
  ['Fibre cost', '$2.50 per route-kilometre per month. A model input; dark fibre and right-of-way vary by route.'],
  ['Regeneration', 'Reach is the modeled distance at each wavelength rate. Spans = distance ÷ reach; transponders = wavelengths × spans × protection.'],
  ['Latency', '5 microseconds per kilometre, one way. Fibre propagation, not measured network latency.'],
] as const;

const EXCLUDED = [
  'Cross-connects, carrier and partner fees, and your own router ports at the on-ramp',
  'ExpressRoute Direct and GCP Partner Interconnect, which are priced differently from the circuits here',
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
  vendorDate,
  interconnect,
}: {
  compute: ComputeSnapshot;
  index: IndexSnapshot;
  latency: LatencySnapshot;
  vendors: OpticalVendor[];
  vendorDate: string;
  interconnect: InterconnectSnapshot;
}) {
  useEffect(() => {
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <>
      <header className="masthead tool-masthead">
        <h1>How we get the numbers.</h1>
        <p className="lede">
          Cloud prices come from published price lists. Fiber costs are estimates built from
          equipment specs and assumptions you can change. Use them to compare options before
          asking for a quote.
        </p>
      </header>
      <nav className="tool-chapters" aria-label="Method chapters">
        <a href="#sources-title">Published sources</a>
        <a href="#assumptions-title">Model assumptions</a>
        <a href="#excluded-title">What’s left out</a>
        <a href="#measure-title">Connection measurements</a>
      </nav>

      <section className="method-block" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources</h2>
        <p className="method-intro">
          Compute snapshot {date(compute.retrievedAt)} · index {date(index.builtAt)} · on-ramp prices{' '}
          {date(interconnect.retrievedAt)} · measurements {date(latency.measuredAt)} · optical
          vendor profiles {date(vendorDate)}.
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
                      {name} source ↗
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

      <p className="method-note">
        The Optical view is the main comparison: six vendors on published claims, a route priced on
        the three in the cost model, and the Ciena hardware section underneath. The Ciena
        section is an explainer, not another price input; its company and product claims are sourced
        on that page, and the wire model still treats line-side cost as an input, not a quote.
      </p>
    </>
  );
}
