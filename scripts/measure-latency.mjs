/**
 * Measures the TLS handshake to a regional cloud endpoint from this machine and writes the
 * samples to src/data/latency.json. Rerun it to refresh the numbers.
 *
 *   node scripts/measure-latency.mjs
 *
 * This is one vantage point, not a global benchmark: it says how long this workstation took to
 * reach each region, which is a real measurement, honestly labelled.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import tls from 'node:tls';

const ENDPOINTS = [
  { provider: 'AWS', region: 'us-east-1', host: 'dynamodb.us-east-1.amazonaws.com' },
  { provider: 'AWS', region: 'us-west-2', host: 'dynamodb.us-west-2.amazonaws.com' },
  { provider: 'AWS', region: 'eu-west-1', host: 'dynamodb.eu-west-1.amazonaws.com' },
  { provider: 'AWS', region: 'ap-southeast-1', host: 'dynamodb.ap-southeast-1.amazonaws.com' },
  { provider: 'AWS', region: 'sa-east-1', host: 'dynamodb.sa-east-1.amazonaws.com' },
];

const SAMPLES = 15;

function handshake(host) {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const socket = tls.connect({ host, port: 443, servername: host }, () => {
      const ms = performance.now() - started;
      socket.destroy();
      resolve(ms);
    });
    socket.setTimeout(6000, () => {
      socket.destroy();
      reject(new Error('timeout'));
    });
    socket.on('error', reject);
  });
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (fraction) => sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))];
  const median = sorted[Math.floor(sorted.length / 2)];
  return {
    medianMs: Math.round(median * 10) / 10,
    p95Ms: Math.round(at(0.95) * 10) / 10,
    minMs: Math.round(sorted[0] * 10) / 10,
    maxMs: Math.round(sorted[sorted.length - 1] * 10) / 10,
  };
}

const results = [];
for (const endpoint of ENDPOINTS) {
  const samples = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    try {
      samples.push(await handshake(endpoint.host));
    } catch {
      // A failed attempt is not a latency sample; the count below shows what worked.
    }
  }
  results.push({
    ...endpoint,
    samples: samples.length,
    ...stats(samples.length ? samples : [0]),
    values: samples.map((v) => Math.round(v * 10) / 10),
  });
  const s = results[results.length - 1];
  console.log(`${endpoint.provider} ${endpoint.region}: ${s.medianMs} ms median, ${s.samples}/${SAMPLES} samples`);
}

const payload = {
  measuredAt: new Date().toISOString(),
  vantage: 'Columbia, Maryland — one workstation',
  method: 'TLS handshake (DNS + TCP + TLS) over 443, sequential samples',
  samplesPerEndpoint: SAMPLES,
  endpoints: results,
};

mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/latency.json', `${JSON.stringify(payload, null, 2)}\n`);
console.log('wrote src/data/latency.json');
