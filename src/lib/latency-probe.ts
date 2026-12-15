import type { Provider } from '../types';

/**
 * Measures the visitor's own round-trip latency to regional cloud endpoints.
 *
 * Nothing is sent to a backend and nothing is stored: the browser makes
 * opaque `no-cors` requests directly to the provider hosts and the timings
 * stay in memory. Each endpoint gets one untimed warm-up request (which
 * absorbs DNS, TCP and TLS setup) followed by sequential timed samples.
 */

export interface LatencyEndpoint {
  id: string;
  provider: Provider;
  region: string;
  url: string;
}

export type ProbeFailure = 'timeout' | 'network' | 'offline' | 'cancelled';

export interface LatencyStats {
  count: number;
  medianMs: number;
  minMs: number;
  p95Ms: number;
  jitterMs: number;
}

export interface LatencyResult extends LatencyEndpoint {
  status: 'ok' | 'error';
  error?: ProbeFailure;
  /** Successful timed samples, in the order they were measured. */
  samples: number[];
  stats: LatencyStats | null;
  /** Requests sent, including the untimed warm-up. */
  attempts: number;
  /** Requests that failed or were cancelled. */
  failures: number;
}

export interface LatencyReport {
  /** Ranked: working endpoints by median ascending, then failures in input order. */
  results: LatencyResult[];
  nearestId: string | null;
  okCount: number;
  failedCount: number;
  cancelled: boolean;
  offline: boolean;
  samplesPerEndpoint: number;
}

export interface ProbeProgress {
  completed: number;
  total: number;
  result: LatencyResult;
}

export type LatencyFetch = (url: string, init: RequestInit) => Promise<Response>;

export interface ProbeOptions {
  endpoints?: readonly LatencyEndpoint[];
  /** Timed samples per reachable endpoint. Default 5. */
  samples?: number;
  /** Per-request timeout in milliseconds. Default 4000. */
  timeoutMs?: number;
  /** Endpoints probed at once; samples within one endpoint stay sequential. Default 4. */
  concurrency?: number;
  signal?: AbortSignal;
  /** Injectable clock, defaulting to performance.now(). */
  now?: () => number;
  /** Injectable fetch, defaulting to the global fetch bound at call time. */
  fetcher?: LatencyFetch;
  /** Injectable offline check, defaulting to navigator.onLine === false. */
  isOffline?: () => boolean;
  onProgress?: (progress: ProbeProgress) => void;
}

export const WARMUP_REQUESTS = 1;
export const DEFAULT_SAMPLES = 5;
export const DEFAULT_TIMEOUT_MS = 4000;
export const DEFAULT_CONCURRENCY = 4;

/**
 * Every host below returned a small direct response (no redirect) over HTTPS
 * from real browser fetches when this list was verified:
 *   AWS   DynamoDB regional endpoints        200, 42-47 bytes
 *   Azure Cognitive Services regional hosts  200, 0 bytes
 *   GCP   Cloud Run regional API endpoints   404, 1.5 KB (opaque to fetch)
 * The roots are used on purpose: no credentials, no query strings, tiny bodies.
 * GCP uses the Cloud Run API hosts rather than Cloud Functions because the
 * latter answered 404 from the edge with no Server-Timing header and nearly
 * identical timings in every region; Cloud Run responses vary by region.
 */
export const LATENCY_ENDPOINTS: readonly LatencyEndpoint[] = [
  {
    id: 'aws-us-east-1',
    provider: 'AWS',
    region: 'us-east-1',
    url: 'https://dynamodb.us-east-1.amazonaws.com/',
  },
  {
    id: 'aws-us-west-2',
    provider: 'AWS',
    region: 'us-west-2',
    url: 'https://dynamodb.us-west-2.amazonaws.com/',
  },
  {
    id: 'aws-eu-west-1',
    provider: 'AWS',
    region: 'eu-west-1',
    url: 'https://dynamodb.eu-west-1.amazonaws.com/',
  },
  {
    id: 'aws-ap-southeast-1',
    provider: 'AWS',
    region: 'ap-southeast-1',
    url: 'https://dynamodb.ap-southeast-1.amazonaws.com/',
  },
  {
    id: 'aws-ap-northeast-1',
    provider: 'AWS',
    region: 'ap-northeast-1',
    url: 'https://dynamodb.ap-northeast-1.amazonaws.com/',
  },
  {
    id: 'aws-sa-east-1',
    provider: 'AWS',
    region: 'sa-east-1',
    url: 'https://dynamodb.sa-east-1.amazonaws.com/',
  },
  {
    id: 'azure-eastus',
    provider: 'Azure',
    region: 'eastus',
    url: 'https://eastus.api.cognitive.microsoft.com/',
  },
  {
    id: 'azure-westus2',
    provider: 'Azure',
    region: 'westus2',
    url: 'https://westus2.api.cognitive.microsoft.com/',
  },
  {
    id: 'azure-westeurope',
    provider: 'Azure',
    region: 'westeurope',
    url: 'https://westeurope.api.cognitive.microsoft.com/',
  },
  {
    id: 'azure-southeastasia',
    provider: 'Azure',
    region: 'southeastasia',
    url: 'https://southeastasia.api.cognitive.microsoft.com/',
  },
  {
    id: 'azure-japaneast',
    provider: 'Azure',
    region: 'japaneast',
    url: 'https://japaneast.api.cognitive.microsoft.com/',
  },
  {
    id: 'gcp-us-central1',
    provider: 'GCP',
    region: 'us-central1',
    url: 'https://us-central1-run.googleapis.com/',
  },
  {
    id: 'gcp-us-east1',
    provider: 'GCP',
    region: 'us-east1',
    url: 'https://us-east1-run.googleapis.com/',
  },
  {
    id: 'gcp-us-west1',
    provider: 'GCP',
    region: 'us-west1',
    url: 'https://us-west1-run.googleapis.com/',
  },
  {
    id: 'gcp-europe-west1',
    provider: 'GCP',
    region: 'europe-west1',
    url: 'https://europe-west1-run.googleapis.com/',
  },
  {
    id: 'gcp-asia-southeast1',
    provider: 'GCP',
    region: 'asia-southeast1',
    url: 'https://asia-southeast1-run.googleapis.com/',
  },
];

class ProbeError extends Error {
  reason: ProbeFailure;

  constructor(reason: ProbeFailure) {
    super(reason);
    this.name = 'ProbeError';
    this.reason = reason;
  }
}

function defaultNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function defaultOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function defaultFetch(url: string, init: RequestInit): Promise<Response> {
  return globalThis.fetch(url, init);
}

/**
 * Linear-interpolation percentile (the same rule as Excel's PERCENTILE.INC):
 * p50 of an even list averages the two middle values, p95 stays inside [min, max].
 * Returns NaN for an empty list.
 */
export function percentile(values: readonly number[], fraction: number): number {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return Number.NaN;
  if (sorted.length === 1) return sorted[0]!;
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const position = clamped * (sorted.length - 1);
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const weight = position - lower;
  return sorted[lower]! * (1 - weight) + sorted[upper]! * weight;
}

/**
 * Mean absolute change between successive samples, in measurement order.
 * Unlike p95 this uses the raw order, because jitter is about sample-to-sample movement.
 */
export function jitterMs(samples: readonly number[]): number {
  const valid = samples.filter((value) => Number.isFinite(value));
  if (valid.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < valid.length; i += 1) {
    total += Math.abs(valid[i]! - valid[i - 1]!);
  }
  return total / (valid.length - 1);
}

export function summarizeSamples(samples: readonly number[]): LatencyStats | null {
  const valid = samples.filter((value) => Number.isFinite(value) && value >= 0);
  if (valid.length === 0) return null;
  const sorted = [...valid].sort((a, b) => a - b);
  return {
    count: valid.length,
    medianMs: percentile(sorted, 0.5),
    minMs: sorted[0]!,
    p95Ms: percentile(sorted, 0.95),
    jitterMs: jitterMs(valid),
  };
}

/** Working results first by median ascending (ties keep input order), then failures in input order. */
export function rankResults(results: readonly LatencyResult[]): LatencyResult[] {
  return results
    .map((result, index) => ({ result, index }))
    .sort((a, b) => {
      const aOk = a.result.status === 'ok' && a.result.stats !== null;
      const bOk = b.result.status === 'ok' && b.result.stats !== null;
      if (aOk && bOk) {
        const delta = a.result.stats!.medianMs - b.result.stats!.medianMs;
        return delta !== 0 ? delta : a.index - b.index;
      }
      if (aOk) return -1;
      if (bOk) return 1;
      return a.index - b.index;
    })
    .map(({ result }) => result);
}

function failedResult(
  endpoint: LatencyEndpoint,
  error: ProbeFailure,
  attempts: number,
  failures: number,
): LatencyResult {
  return {
    id: endpoint.id,
    provider: endpoint.provider,
    region: endpoint.region,
    url: endpoint.url,
    status: 'error',
    error,
    samples: [],
    stats: null,
    attempts,
    failures,
  };
}

/**
 * One HTTP request with a per-request timeout and cancellation.
 * Rejects with a ProbeError tagged timeout | cancelled | network.
 * Races the fetch against the timers so a stalled request or a fetcher that
 * ignores its AbortSignal cannot hang the probe.
 */
function requestOnce(
  fetcher: LatencyFetch,
  url: string,
  timeoutMs: number,
  outerSignal: AbortSignal | undefined,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (outerSignal?.aborted) {
      reject(new ProbeError('cancelled'));
      return;
    }
    const controller = new AbortController();
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function settle(outcome: ProbeError | null): void {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onOuterAbort);
      if (outcome) reject(outcome);
      else resolve();
    }

    function onOuterAbort(): void {
      controller.abort();
      settle(new ProbeError('cancelled'));
    }

    timer = setTimeout(() => {
      controller.abort();
      settle(new ProbeError('timeout'));
    }, timeoutMs);
    outerSignal?.addEventListener('abort', onOuterAbort, { once: true });

    let request: Promise<Response>;
    try {
      request = fetcher(url, {
        mode: 'no-cors',
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });
    } catch {
      settle(new ProbeError(outerSignal?.aborted ? 'cancelled' : 'network'));
      return;
    }

    Promise.resolve(request).then(
      () => settle(null),
      () => settle(new ProbeError(outerSignal?.aborted ? 'cancelled' : 'network')),
    );
  });
}

function failureOf(error: unknown): ProbeFailure {
  return error instanceof ProbeError ? error.reason : 'network';
}

function positiveInt(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.floor(value));
}

function positiveMs(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return fallback;
  return value;
}

function buildReport(
  results: readonly LatencyResult[],
  meta: { cancelled: boolean; offline: boolean; samplesPerEndpoint: number },
): LatencyReport {
  const ranked = rankResults(results);
  const okCount = ranked.filter((result) => result.status === 'ok' && result.stats !== null).length;
  const nearest = ranked.find((result) => result.status === 'ok' && result.stats !== null) ?? null;
  return {
    results: ranked,
    nearestId: nearest?.id ?? null,
    okCount,
    failedCount: ranked.length - okCount,
    cancelled: meta.cancelled,
    offline: meta.offline,
    samplesPerEndpoint: meta.samplesPerEndpoint,
  };
}

export async function probeLatency(options: ProbeOptions = {}): Promise<LatencyReport> {
  const endpoints = options.endpoints ?? LATENCY_ENDPOINTS;
  const total = endpoints.length;
  const samplesPerEndpoint = positiveInt(options.samples, DEFAULT_SAMPLES);
  const timeoutMs = positiveMs(options.timeoutMs, DEFAULT_TIMEOUT_MS);
  const now = options.now ?? defaultNow;
  const fetcher = options.fetcher ?? defaultFetch;
  const isOffline = options.isOffline ?? defaultOffline;
  const signal = options.signal;
  const concurrency = Math.max(
    1,
    Math.min(total || 1, positiveInt(options.concurrency, DEFAULT_CONCURRENCY)),
  );

  if (total === 0) {
    return buildReport([], {
      cancelled: Boolean(signal?.aborted),
      offline: false,
      samplesPerEndpoint,
    });
  }

  if (isOffline()) {
    const results = endpoints.map((endpoint) => failedResult(endpoint, 'offline', 0, 0));
    return buildReport(results, { cancelled: false, offline: true, samplesPerEndpoint });
  }

  if (signal?.aborted) {
    const results = endpoints.map((endpoint) => failedResult(endpoint, 'cancelled', 0, 0));
    return buildReport(results, { cancelled: true, offline: false, samplesPerEndpoint });
  }

  const runEndpoint = async (endpoint: LatencyEndpoint): Promise<LatencyResult> => {
    let attempts = 0;
    let failures = 0;

    // One untimed warm-up: pays DNS, TCP and TLS so timed samples see a warm connection.
    if (signal?.aborted) return failedResult(endpoint, 'cancelled', attempts, failures);
    attempts += 1;
    try {
      await requestOnce(fetcher, endpoint.url, timeoutMs, signal);
    } catch (error) {
      failures += 1;
      return failedResult(endpoint, failureOf(error), attempts, failures);
    }

    const samples: number[] = [];
    let lastError: ProbeFailure = 'network';

    for (let i = 0; i < samplesPerEndpoint; i += 1) {
      if (signal?.aborted) {
        return failedResult(endpoint, 'cancelled', attempts, failures);
      }
      attempts += 1;
      const startedAt = now();
      try {
        await requestOnce(fetcher, endpoint.url, timeoutMs, signal);
        const elapsed = now() - startedAt;
        if (Number.isFinite(elapsed)) samples.push(Math.max(0, elapsed));
      } catch (error) {
        failures += 1;
        lastError = failureOf(error);
        if (lastError === 'cancelled') {
          return failedResult(endpoint, 'cancelled', attempts, failures);
        }
        // Stop at the first timeout/network failure so one dead host cannot stall the run.
        break;
      }
    }

    if (signal?.aborted) {
      return failedResult(endpoint, 'cancelled', attempts, failures);
    }

    const stats = summarizeSamples(samples);
    if (!stats) {
      return failedResult(endpoint, lastError, attempts, failures);
    }

    return {
      id: endpoint.id,
      provider: endpoint.provider,
      region: endpoint.region,
      url: endpoint.url,
      status: 'ok',
      samples,
      stats,
      attempts,
      failures,
    };
  };

  const raw: Array<LatencyResult | undefined> = new Array(total);
  let nextIndex = 0;
  let completed = 0;

  const worker = async (): Promise<void> => {
    while (!signal?.aborted) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= total) return;
      const endpoint = endpoints[index]!;
      const result = await runEndpoint(endpoint);
      raw[index] = result;
      completed += 1;
      try {
        options.onProgress?.({ completed, total, result });
      } catch {
        // A broken progress listener must not abort the measurement.
      }
    }
  };

  const workerCount = Math.min(concurrency, total);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const results: LatencyResult[] = [];
  for (let i = 0; i < total; i += 1) {
    const result = raw[i];
    if (result) results.push(result);
    else results.push(failedResult(endpoints[i]!, signal?.aborted ? 'cancelled' : 'network', 0, 0));
  }

  const cancelled = Boolean(signal?.aborted) || results.some((result) => result.error === 'cancelled');
  return buildReport(results, { cancelled, offline: false, samplesPerEndpoint });
}
