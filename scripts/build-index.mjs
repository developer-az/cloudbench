/**
 * Builds the searchable index: every on-demand Linux EC2 instance in us-east-1, plus the curated
 * Azure and GCP shapes the calculator uses.
 *
 *   node scripts/build-index.mjs
 *
 * AWS prices and specs come from the public EC2 on-demand price list (via ec2.shop). Azure and GCP
 * are curated until a spec source for their whole catalogues is wired in; the page says so.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const AWS_SOURCE = 'https://aws.amazon.com/ec2/pricing/on-demand/';

function parseMemory(value) {
  const match = /([\d.]+)\s*GiB/i.exec(String(value));
  return match ? Number(match[1]) : null;
}

const response = await fetch('https://ec2.shop?region=us-east-1', {
  headers: { accept: 'json' },
});
if (!response.ok) throw new Error(`ec2.shop ${response.status}`);
const aws = await response.json();

const awsEntries = aws.Prices.flatMap((row) => {
  const vcpu = Number(row.VCPUS);
  const memoryGb = parseMemory(row.Memory);
  const hourly = Number(row.Cost);
  if (!Number.isFinite(vcpu) || !Number.isFinite(memoryGb) || !Number.isFinite(hourly)) return [];
  return [
    {
      provider: 'AWS',
      region: 'us-east-1',
      instance: row.InstanceType,
      vcpu,
      memoryGb,
      hourlyNanoUsd: Math.round(hourly * 1e9),
      source: AWS_SOURCE,
    },
  ];
});

const curated = JSON.parse(readFileSync('src/data/compute.json', 'utf8'));
const curatedEntries = curated.entries.map((entry) => ({
  provider: entry.provider,
  region: entry.region,
  instance: entry.instance,
  vcpu: entry.vcpu,
  memoryGb: entry.memoryGb,
  hourlyNanoUsd: entry.hourlyNanoUsd,
  source: entry.source,
}));

const seen = new Set();
const entries = [...curatedEntries, ...awsEntries].filter((entry) => {
  const key = `${entry.provider}|${entry.region}|${entry.instance}`;
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
});

entries.sort((a, b) => a.provider.localeCompare(b.provider) || a.instance.localeCompare(b.instance));

const payload = {
  builtAt: new Date().toISOString(),
  coverage:
    'AWS complete for us-east-1. Azure and GCP are the curated shapes from the calculator until a full spec source is wired in.',
  entries,
};

mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/index.json', `${JSON.stringify(payload)}\n`);
console.log(`wrote src/data/index.json: ${entries.length} rows (${awsEntries.length} AWS, ${curatedEntries.length} curated)`);
