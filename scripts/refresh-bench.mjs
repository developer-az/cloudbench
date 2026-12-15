/**
 * Measures TLS handshake time from this machine or a GitHub Actions runner to regional
 * AWS, Azure and GCP endpoints on port 443 and writes src/data/cloudbench-live.json.
 *
 *   node scripts/refresh-bench.mjs
 *
 * One vantage point, honestly labelled: it is not a global latency benchmark. The weekly
 * workflow runs this on a GitHub-hosted runner; a local run is labelled as a local workstation.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import tls from 'node:tls';

const ENDPOINTS = [
  { provider: 'AWS', region: 'us-east-1', host: 'dynamodb.us-east-1.amazonaws.com' },
  { provider: 'AWS', region: 'us-west-2', host: 'dynamodb.us-west-2.amazonaws.com' },
  { provider: 'AWS', region: 'eu-west-1', host: 'dynamodb.eu-west-1.amazonaws.com' },
  { provider: 'AWS', region: 'ap-southeast-1', host: 'dynamodb.ap-southeast-1.amazonaws.com' },
  { provider: 'AWS', region: 'sa-east-1', host: 'dynamodb.sa-east-1.amazonaws.com' },
  { provider: 'Azure', region: 'eastus', host: 'eastus.blob.core.windows.net' },
  { provider: 'Azure', region: 'westus2', host: 'westus2.blob.core.windows.net' },
  { provider: 'Azure', region: 'westeurope', host: 'westeurope.blob.core.windows.net' },
  { provider: 'Azure', region: 'southeastasia', host: 'southeastasia.blob.core.windows.net' },
  { provider: 'Azure', region: 'brazilsouth', host: 'brazilsouth.blob.core.windows.net' },
  { provider: 'GCP', region: 'us-central1', host: 'us-central1-run.googleapis.com' },
  { provider: 'GCP', region: 'us-east1', host: 'us-east1-run.googleapis.com' },
  { provider: 'GCP', region: 'us-east4', host: 'us-east4-run.googleapis.com' },
  { provider: 'GCP', region: 'europe-west1', host: 'europe-west1-run.googleapis.com' },
  { provider: 'GCP', region: 'europe-west4', host: 'europe-west4-run.googleapis.com' },
  { provider: 'GCP', region: 'asia-southeast1', host: 'asia-southeast1-run.googleapis.com' },
  { provider: 'GCP', region: 'southamerica-east1', host: 'southamerica-east1-run.googleapis.com' },
];

const SAMPLES = 8;
const ATTEMPT_TIMEOUT_MS = 4000;
const SOFT_BUDGET_MS = 95_000;
const startedAt = Date.now();

function handshake(host) {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const socket = tls.connect({ host, port: 443, servername: host }, () => {
      const ms = performance.now() - started;
      socket.destroy();
      resolve(ms);
    });
    socket.setTimeout(ATTEMPT_TIMEOUT_MS, () => {
      socket.destroy();
      reject(new Error('timeout'));
    });
    socket.on('error', reject);
  });
}

function round(value) {
  return Math.round(value * 10) / 10;
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const weight = position - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

function stats(values) {
  if (values.length === 0) {
    return { medianMs: null, p95Ms: null, minMs: null, maxMs: null };
  }
  const sorted = [...values].sort((a, b) => a - b);
  return {
    medianMs: round(percentile(sorted, 0.5)),
    p95Ms: round(percentile(sorted, 0.95)),
    minMs: round(sorted[0]),
    maxMs: round(sorted[sorted.length - 1]),
  };
}

function vantage() {
  if (process.env.GITHUB_ACTIONS === 'true') {
    const runner = [process.env.RUNNER_NAME, process.env.ImageOS ?? process.env.RUNNER_OS, process.env.RUNNER_ARCH]
      .filter(Boolean)
      .join(', ');
    return {
      kind: 'github-actions-runner',
      label: `GitHub Actions runner${runner ? ` (${runner})` : ''}`,
      location: 'Not exposed by GitHub Actions environment; runner region is not assumed.',
      note: 'Measured from a GitHub-hosted runner inside the workflow; location metadata is limited to runner name/OS/architecture.',
    };
  }
  return {
    kind: 'local-workstation',
    label: 'Columbia, Maryland — one workstation (local manual run)',
    location: 'Columbia, Maryland, US (operator-supplied label from existing latency.json)',
    note: 'Measured from a Windows workstation on a residential/office ISP; one vantage point, not a global benchmark.',
  };
}

const results = [];
for (const endpoint of ENDPOINTS) {
  const samples = [];
  let consecutiveFailures = 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    if (Date.now() - startedAt > SOFT_BUDGET_MS) break;
    try {
      samples.push(await handshake(endpoint.host));
      consecutiveFailures = 0;
    } catch {
      consecutiveFailures += 1;
      if (consecutiveFailures >= 3) break;
    }
  }
  const row = {
    ...endpoint,
    port: 443,
    samples: samples.length,
    ...stats(samples),
    values: samples.map(round),
  };
  results.push(row);
  const timing = row.medianMs === null ? 'no samples' : `${row.medianMs} ms median, ${row.p95Ms} ms p95`;
  console.log(`${endpoint.provider} ${endpoint.region}: ${timing}, ${row.samples}/${SAMPLES} samples`);
}

const payload = {
  measuredAt: new Date().toISOString(),
  vantage: vantage(),
  method:
    'TLS handshake (DNS + TCP + TLS) to port 443 from one vantage point; sequential samples per endpoint; percentile p95 uses linear interpolation between closest ranks. Measures connection setup, not HTTP payload time.',
  samplesPerEndpoint: SAMPLES,
  endpoints: results,
};

mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/cloudbench-live.json', `${JSON.stringify(payload, null, 2)}\n`);
console.log(`wrote src/data/cloudbench-live.json in ${Math.round((Date.now() - startedAt) / 1000)}s`);
