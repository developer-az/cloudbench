/**
 * Builds the searchable index: on-demand Linux VM prices with specs, one region per provider.
 *
 *   node scripts/build-index.mjs
 *
 * AWS  — every instance in us-east-1, from the public EC2 price list (via ec2.shop).
 * Azure — every Linux VM size with an East US list price, from the public pricing calculator data.
 * GCP  — every general-purpose machine type, us-central1, from the public pricing page.
 *
 * The downloads are large (about 100 MB together) and the script keeps only what it needs.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const AWS_SOURCE = 'https://aws.amazon.com/ec2/pricing/on-demand/';
const AZURE_SOURCE = 'https://azure.microsoft.com/en-us/pricing/details/virtual-machines/linux/';
const GCP_SOURCE = 'https://cloud.google.com/products/compute/pricing/general-purpose';

function parseNumber(value) {
  const match = /([\d.]+)/.exec(String(value));
  return match ? Number(match[1]) : null;
}

async function fetchText(url, headers = {}) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response.text();
}

async function awsEntries() {
  const payload = JSON.parse(
    await fetchText('https://ec2.shop?region=us-east-1', { accept: 'json' }),
  );
  return payload.Prices.flatMap((row) => {
    const vcpu = Number(row.VCPUS);
    const memoryGb = parseNumber(row.Memory?.replace(/GiB/i, ''));
    const hourly = Number(row.Cost);
    if (!Number.isFinite(vcpu) || !memoryGb || !Number.isFinite(hourly) || hourly <= 0) return [];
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
}

async function azureEntries() {
  const payload = JSON.parse(
    await fetchText('https://azure.microsoft.com/api/v3/pricing/virtual-machines/calculator/?culture=en-us'),
  );
  const group = payload.dropdown.find((d) => d.slug === 'all') ?? payload.dropdown[0];
  const seen = new Set();
  const entries = [];

  for (const series of group.series) {
    for (const instance of series.instances) {
      if (seen.has(instance.slug)) continue;
      seen.add(instance.slug);
      const offer = payload.offers[`linux-${instance.slug}-standard`];
      const price = offer?.prices?.perhour?.['us-east']?.value;
      if (!offer || !price || !offer.cores || !offer.ram) continue;
      const name = instance.displayName.split(':')[0]?.trim();
      if (!name) continue;
      entries.push({
        provider: 'Azure',
        region: 'eastus',
        instance: `Standard_${name.replace(/\s+/g, '_')}`,
        vcpu: offer.cores,
        memoryGb: offer.ram,
        hourlyNanoUsd: Math.round(price * 1e9),
        source: AZURE_SOURCE,
      });
    }
  }
  return entries;
}

async function gcpEntries() {
  const html = await fetchText(GCP_SOURCE + '?hl=en');
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((match) => match[1]);
  const entries = [];

  for (const row of rows) {
    const cells = [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((cell) =>
      cell[1]
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    );
    const [name, vcpuText, memoryText, priceText] = cells;
    if (!name || !vcpuText || !memoryText || !priceText) continue;
    if (!/^[a-z][a-z0-9]*-[a-z0-9]+-\d+$/.test(name)) continue;
    const vcpu = Number(vcpuText);
    const memoryGb = parseNumber(memoryText);
    const price = priceText.match(/\$([\d.]+)/)?.[1];
    if (!Number.isFinite(vcpu) || !memoryGb || !price) continue;
    entries.push({
      provider: 'GCP',
      region: 'us-central1',
      instance: name,
      vcpu,
      memoryGb,
      hourlyNanoUsd: Math.round(Number(price) * 1e9),
      source: GCP_SOURCE,
    });
  }
  return entries;
}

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

const [aws, azure, gcp] = await Promise.all([awsEntries(), azureEntries(), gcpEntries()]);

const seen = new Set();
const entries = [...curatedEntries, ...aws, ...azure, ...gcp].filter((entry) => {
  const key = `${entry.provider}|${entry.region}|${entry.instance}`;
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
});

entries.sort((a, b) => a.provider.localeCompare(b.provider) || a.instance.localeCompare(b.instance));

const payload = {
  builtAt: new Date().toISOString(),
  coverage:
    'One region per provider, on-demand Linux: every EC2 instance in us-east-1, every Azure VM size with an East US price, every general-purpose GCP machine type in us-central1.',
  entries,
};

mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/index.json', `${JSON.stringify(payload)}\n`);
const byProvider = entries.reduce((acc, entry) => {
  acc[entry.provider] = (acc[entry.provider] ?? 0) + 1;
  return acc;
}, {});
console.log(
  `wrote src/data/index.json: ${entries.length} rows`,
  JSON.stringify(byProvider),
);
