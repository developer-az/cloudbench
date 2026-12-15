import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SAMPLES,
  LATENCY_ENDPOINTS,
  jitterMs,
  percentile,
  probeLatency,
  rankResults,
  summarizeSamples,
} from './latency-probe';
import type {
  LatencyEndpoint,
  LatencyFetch,
  LatencyResult,
  ProbeProgress,
} from './latency-probe';

const endpoint = (
  id: string,
  provider: LatencyEndpoint['provider'] = 'AWS',
  region = id,
): LatencyEndpoint => ({
  id,
  provider,
  region,
  url: `https://${id}.example/`,
});

function opaqueResponse(): Response {
  return { type: 'opaque', status: 0 } as unknown as Response;
}

function fakeResult(id: string, medianMs: number | null): LatencyResult {
  return {
    ...endpoint(id),
    status: medianMs === null ? 'error' : 'ok',
    error: medianMs === null ? 'network' : undefined,
    samples: medianMs === null ? [] : [medianMs],
    stats:
      medianMs === null
        ? null
        : { count: 1, medianMs, minMs: medianMs, p95Ms: medianMs, jitterMs: 0 },
    attempts: 1,
    failures: medianMs === null ? 1 : 0,
  };
}

describe('LATENCY_ENDPOINTS', () => {
  it('lists 16 unique HTTPS hosts across AWS, Azure and GCP', () => {
    expect(LATENCY_ENDPOINTS).toHaveLength(16);
    expect(new Set(LATENCY_ENDPOINTS.map((entry) => entry.id)).size).toBe(16);
    expect(new Set(LATENCY_ENDPOINTS.map((entry) => entry.url)).size).toBe(16);

    const count = (provider: LatencyEndpoint['provider']) =>
      LATENCY_ENDPOINTS.filter((entry) => entry.provider === provider).length;
    expect(count('AWS')).toBe(6);
    expect(count('Azure')).toBe(5);
    expect(count('GCP')).toBe(5);

    for (const entry of LATENCY_ENDPOINTS) {
      const url = new URL(entry.url);
      expect(url.protocol, entry.id).toBe('https:');
      expect(url.pathname, entry.id).toBe('/');
      const host = url.hostname;
      if (entry.provider === 'AWS') {
        expect(host, entry.id).toMatch(/^dynamodb\.[a-z0-9-]+\.amazonaws\.com$/);
        expect(host, entry.id).toBe(`dynamodb.${entry.region}.amazonaws.com`);
      } else if (entry.provider === 'Azure') {
        expect(host, entry.id).toBe(`${entry.region}.api.cognitive.microsoft.com`);
      } else {
        expect(host, entry.id).toBe(`${entry.region}-run.googleapis.com`);
      }
    }
  });
});

describe('percentile and jitter', () => {
  it('uses linear interpolation and keeps p95 inside the data range', () => {
    expect(percentile([50, 10, 30, 20, 40], 0.5)).toBe(30);
    expect(percentile([10, 20, 30, 40], 0.5)).toBe(25);
    expect(percentile([10, 20, 30, 40, 50], 0.95)).toBeCloseTo(48, 9);
    expect(percentile([10, 20, 30, 40], 0.95)).toBeCloseTo(38.5, 9);
    expect(percentile([10, 20], 0)).toBe(10);
    expect(percentile([10, 20], 1)).toBe(20);
    expect(percentile([10, 20], 2)).toBe(20);
    expect(percentile([10, 20], -1)).toBe(10);
    expect(Number.isNaN(percentile([], 0.5))).toBe(true);
  });

  it('computes jitter as mean absolute change between successive samples', () => {
    expect(jitterMs([30, 10, 20, 40, 50])).toBeCloseTo(15, 9);
    expect(jitterMs([10, 30, 20])).toBeCloseTo(15, 9);
    expect(jitterMs([42])).toBe(0);
    expect(jitterMs([])).toBe(0);
    expect(jitterMs([10, Number.NaN, 20])).toBeCloseTo(10, 9);
  });

  it('summarizes samples into median, min, p95, jitter and count', () => {
    expect(summarizeSamples([30, 10, 20, 40, 50])).toEqual({
      count: 5,
      medianMs: 30,
      minMs: 10,
      p95Ms: 48,
      jitterMs: 15,
    });
    const even = summarizeSamples([40, 10, 30, 20]);
    expect(even).not.toBeNull();
    expect(even!.medianMs).toBe(25);
    expect(even!.minMs).toBe(10);
    expect(even!.p95Ms).toBeCloseTo(38.5, 9);
    expect(even!.jitterMs).toBe(20);

    expect(summarizeSamples([42])).toEqual({
      count: 1,
      medianMs: 42,
      minMs: 42,
      p95Ms: 42,
      jitterMs: 0,
    });
    expect(summarizeSamples([])).toBeNull();
    expect(summarizeSamples([Number.NaN, Infinity, -1])).toBeNull();
    expect(summarizeSamples([10, Number.NaN, Infinity, -5, 20])).toEqual({
      count: 2,
      medianMs: 15,
      minMs: 10,
      p95Ms: 19.5,
      jitterMs: 10,
    });
  });
});

describe('rankResults', () => {
  it('orders working results by median ascending, ties by input order, failures last in input order', () => {
    const input = [
      fakeResult('slow', 90),
      fakeResult('fail-a', null),
      fakeResult('tie-1', 20),
      fakeResult('fast', 12),
      fakeResult('fail-b', null),
      fakeResult('tie-2', 20),
    ];
    const snapshot = input.map((result) => result.id);
    const ranked = rankResults(input);

    expect(ranked.map((result) => result.id)).toEqual([
      'fast',
      'tie-1',
      'tie-2',
      'slow',
      'fail-a',
      'fail-b',
    ]);
    expect(input.map((result) => result.id)).toEqual(snapshot);
    expect(rankResults([])).toEqual([]);
  });

  it('treats an ok result without stats as a failure', () => {
    const broken: LatencyResult = { ...fakeResult('broken', null), status: 'ok', error: undefined };
    const ok = fakeResult('ok', 30);
    expect(rankResults([broken, ok]).map((result) => result.id)).toEqual(['ok', 'broken']);
  });
});

describe('probeLatency success path', () => {
  it('warms up each endpoint untimed, times sequential samples, ranks results and reports nearest', async () => {
    const endpoints: LatencyEndpoint[] = [
      endpoint('a'),
      endpoint('b', 'Azure'),
      endpoint('c', 'GCP'),
    ];
    // The first request per host is the warm-up; its delay must not enter the stats.
    const delays: Record<string, number[]> = {
      'https://a.example/': [1000, 30, 10, 20, 40, 50],
      'https://b.example/': [800, 5, 7, 6, 8, 9],
      'https://c.example/': [1200, 100, 120, 110, 90, 130],
    };
    const clock = { t: 0 };
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const counts = new Map<string, number>();
    const fetcher: LatencyFetch = async (url, init) => {
      calls.push({ url, init });
      const index = counts.get(url) ?? 0;
      counts.set(url, index + 1);
      clock.t += delays[url]![index] ?? 0;
      return opaqueResponse();
    };
    const progress: ProbeProgress[] = [];

    // Concurrency 1 keeps the shared fake clock deterministic; bounded parallelism is covered below.
    const report = await probeLatency({
      endpoints,
      samples: 5,
      concurrency: 1,
      now: () => clock.t,
      fetcher,
      onProgress: (event) => progress.push(event),
    });

    expect(report.cancelled).toBe(false);
    expect(report.offline).toBe(false);
    expect(report.samplesPerEndpoint).toBe(DEFAULT_SAMPLES);
    expect(report.okCount).toBe(3);
    expect(report.failedCount).toBe(0);
    expect(report.nearestId).toBe('b');
    expect(report.results.map((result) => result.id)).toEqual(['b', 'a', 'c']);

    const [b, a, c] = report.results as [LatencyResult, LatencyResult, LatencyResult];
    expect(b.samples).toEqual([5, 7, 6, 8, 9]);
    expect(b.stats).toEqual({
      count: 5,
      medianMs: 7,
      minMs: 5,
      p95Ms: 8.8,
      jitterMs: 1.5,
    });
    expect(a.samples).toEqual([30, 10, 20, 40, 50]);
    expect(a.stats!.medianMs).toBe(30);
    expect(a.stats!.minMs).toBe(10);
    expect(a.stats!.p95Ms).toBe(48);
    expect(a.stats!.jitterMs).toBe(15);
    expect(c.stats!.medianMs).toBe(110);
    expect(c.stats!.jitterMs).toBe(22.5);
    for (const result of report.results) {
      expect(result.status).toBe('ok');
      expect(result.attempts).toBe(6);
      expect(result.failures).toBe(0);
      expect(result.provider).toBe(endpoints.find((entry) => entry.id === result.id)!.provider);
      expect(result.region).toBe(result.id);
    }

    // 1 warm-up + 5 timed samples per endpoint.
    expect(calls).toHaveLength(18);
    expect(counts.get('https://a.example/')).toBe(6);
    expect(counts.get('https://b.example/')).toBe(6);
    expect(counts.get('https://c.example/')).toBe(6);
    for (const call of calls) {
      expect(call.init.mode).toBe('no-cors');
      expect(call.init.cache).toBe('no-store');
      expect(call.init.credentials).toBe('omit');
      expect(call.init.referrerPolicy).toBe('no-referrer');
      expect(call.init.signal).toBeInstanceOf(AbortSignal);
    }

    expect(progress).toHaveLength(3);
    expect(progress.map((event) => event.completed).sort((x, y) => x - y)).toEqual([1, 2, 3]);
    expect(progress.every((event) => event.total === 3)).toBe(true);
    expect(progress[progress.length - 1]!.completed).toBe(3);
  });

  it('keeps endpoint concurrency bounded and samples within an endpoint sequential', async () => {
    const endpoints = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'].map((id) => endpoint(id));
    const clock = { t: 0 };
    let active = 0;
    let maxActive = 0;
    const activeByUrl = new Map<string, number>();
    let maxPerUrl = 0;

    const fetcher: LatencyFetch = async (url) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      const perUrl = (activeByUrl.get(url) ?? 0) + 1;
      activeByUrl.set(url, perUrl);
      maxPerUrl = Math.max(maxPerUrl, perUrl);
      await new Promise((resolve) => setTimeout(resolve, 1));
      clock.t += 4;
      activeByUrl.set(url, perUrl - 1);
      active -= 1;
      return opaqueResponse();
    };

    const report = await probeLatency({
      endpoints,
      samples: 2,
      concurrency: 2,
      now: () => clock.t,
      fetcher,
    });

    expect(report.okCount).toBe(6);
    expect(maxActive).toBe(2);
    expect(maxPerUrl).toBe(1);
    for (const result of report.results) expect(result.attempts).toBe(3);
  });
});

describe('probeLatency failure handling', () => {
  it('reports an endpoint whose warm-up fails without timing extra samples', async () => {
    const good = endpoint('good');
    const bad = endpoint('bad', 'Azure');
    const clock = { t: 0 };
    const counts = new Map<string, number>();
    const fetcher: LatencyFetch = async (url) => {
      counts.set(url, (counts.get(url) ?? 0) + 1);
      if (url === bad.url) throw new TypeError('Failed to fetch');
      clock.t += 10;
      return opaqueResponse();
    };

    const report = await probeLatency({
      endpoints: [bad, good],
      samples: 3,
      now: () => clock.t,
      fetcher,
    });

    expect(report.cancelled).toBe(false);
    expect(report.offline).toBe(false);
    expect(report.okCount).toBe(1);
    expect(report.failedCount).toBe(1);
    expect(report.nearestId).toBe('good');
    expect(report.results.map((result) => result.id)).toEqual(['good', 'bad']);

    const failed = report.results[1]!;
    expect(failed.status).toBe('error');
    expect(failed.error).toBe('network');
    expect(failed.samples).toEqual([]);
    expect(failed.stats).toBeNull();
    expect(failed.attempts).toBe(1);
    expect(failed.failures).toBe(1);
    expect(counts.get(bad.url)).toBe(1);
    expect(counts.get(good.url)).toBe(4);
  });

  it('keeps good samples but stops sampling after a failed sample', async () => {
    const target = endpoint('flaky');
    const clock = { t: 0 };
    let calls = 0;
    const fetcher: LatencyFetch = async () => {
      calls += 1;
      if (calls === 1) {
        clock.t += 500; // warm-up, untimed
        return opaqueResponse();
      }
      if (calls === 2) {
        clock.t += 10;
        return opaqueResponse();
      }
      if (calls === 3) {
        clock.t += 20;
        return opaqueResponse();
      }
      throw new TypeError('Failed to fetch');
    };

    const report = await probeLatency({
      endpoints: [target],
      samples: 5,
      now: () => clock.t,
      fetcher,
    });

    expect(calls).toBe(4);
    const result = report.results[0]!;
    expect(result.status).toBe('ok');
    expect(result.error).toBeUndefined();
    expect(result.samples).toEqual([10, 20]);
    expect(result.stats).toEqual({
      count: 2,
      medianMs: 15,
      minMs: 10,
      p95Ms: 19.5,
      jitterMs: 10,
    });
    expect(result.attempts).toBe(4);
    expect(result.failures).toBe(1);
    expect(report.okCount).toBe(1);
    expect(report.nearestId).toBe('flaky');
  });

  it('turns all-failed sample runs into endpoint errors', async () => {
    const target = endpoint('dead-later');
    let calls = 0;
    const fetcher: LatencyFetch = async () => {
      calls += 1;
      if (calls === 1) return opaqueResponse(); // warm-up works
      throw new TypeError('Failed to fetch');
    };
    const report = await probeLatency({
      endpoints: [target],
      samples: 3,
      now: () => 0,
      fetcher,
    });
    expect(calls).toBe(2);
    expect(report.results[0]!.status).toBe('error');
    expect(report.results[0]!.error).toBe('network');
    expect(report.results[0]!.stats).toBeNull();
    expect(report.okCount).toBe(0);
    expect(report.nearestId).toBeNull();
    expect(report.failedCount).toBe(1);
  });

  it('times out a stalled request and marks it as a timeout', async () => {
    const target = endpoint('stalled');
    const fetcher: LatencyFetch = () => new Promise<Response>(() => {});
    const started = Date.now();
    const report = await probeLatency({
      endpoints: [target],
      samples: 3,
      timeoutMs: 25,
      now: () => 0,
      fetcher,
    });
    expect(Date.now() - started).toBeLessThan(1000);
    const result = report.results[0]!;
    expect(result.status).toBe('error');
    expect(result.error).toBe('timeout');
    expect(result.attempts).toBe(1);
    expect(result.failures).toBe(1);
    expect(report.okCount).toBe(0);
  });

  it('short-circuits without any request when offline', async () => {
    const endpoints = [endpoint('a'), endpoint('b', 'GCP')];
    let calls = 0;
    const fetcher: LatencyFetch = async () => {
      calls += 1;
      return opaqueResponse();
    };
    const report = await probeLatency({
      endpoints,
      isOffline: () => true,
      fetcher,
    });
    expect(calls).toBe(0);
    expect(report.offline).toBe(true);
    expect(report.cancelled).toBe(false);
    expect(report.okCount).toBe(0);
    expect(report.failedCount).toBe(2);
    expect(report.nearestId).toBeNull();
    expect(report.results.every((result) => result.error === 'offline')).toBe(true);
    expect(report.results.every((result) => result.attempts === 0)).toBe(true);
  });
});

describe('probeLatency cancellation', () => {
  it('reports cancellation immediately when the signal is already aborted', async () => {
    const endpoints = [endpoint('a'), endpoint('b', 'Azure')];
    const controller = new AbortController();
    controller.abort();
    let calls = 0;
    const fetcher: LatencyFetch = async () => {
      calls += 1;
      return opaqueResponse();
    };
    const report = await probeLatency({
      endpoints,
      signal: controller.signal,
      fetcher,
      isOffline: () => false,
    });
    expect(calls).toBe(0);
    expect(report.cancelled).toBe(true);
    expect(report.offline).toBe(false);
    expect(report.okCount).toBe(0);
    expect(report.failedCount).toBe(2);
    expect(report.results.map((result) => result.id)).toEqual(['a', 'b']);
    expect(report.results.every((result) => result.error === 'cancelled')).toBe(true);
  });

  it('stops between endpoints when aborted in onProgress and keeps finished results', async () => {
    const endpoints = [endpoint('a'), endpoint('b', 'Azure'), endpoint('c', 'GCP')];
    const controller = new AbortController();
    const clock = { t: 0 };
    const counts = new Map<string, number>();
    const fetcher: LatencyFetch = async (url) => {
      counts.set(url, (counts.get(url) ?? 0) + 1);
      clock.t += 6;
      return opaqueResponse();
    };

    const report = await probeLatency({
      endpoints,
      samples: 3,
      concurrency: 1,
      signal: controller.signal,
      now: () => clock.t,
      fetcher,
      onProgress: ({ completed }) => {
        if (completed === 1) controller.abort();
      },
    });

    expect(report.cancelled).toBe(true);
    expect(report.okCount).toBe(1);
    expect(report.failedCount).toBe(2);
    expect(report.nearestId).toBe('a');
    expect(report.results.map((result) => result.id)).toEqual(['a', 'b', 'c']);
    expect(report.results[0]!.status).toBe('ok');
    expect(report.results[0]!.stats!.medianMs).toBe(6);
    expect(report.results[1]!.error).toBe('cancelled');
    expect(report.results[2]!.error).toBe('cancelled');
    expect(report.results[1]!.attempts).toBe(0);
    expect(report.results[2]!.attempts).toBe(0);
    expect(counts.get('https://a.example/')).toBe(4);
    expect(counts.has('https://b.example/')).toBe(false);
    expect(counts.has('https://c.example/')).toBe(false);
  });

  it('resolves promptly when aborted mid-request even if the fetcher ignores its signal', async () => {
    const endpoints = [endpoint('a'), endpoint('b'), endpoint('c'), endpoint('d')];
    const controller = new AbortController();
    let started = 0;
    let markStarted: () => void = () => {};
    const twoStarted = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const fetcher: LatencyFetch = () => {
      started += 1;
      if (started === 2) markStarted();
      return new Promise<Response>(() => {});
    };

    const pending = probeLatency({
      endpoints,
      samples: 3,
      concurrency: 2,
      timeoutMs: 5000,
      signal: controller.signal,
      fetcher,
      isOffline: () => false,
    });
    await twoStarted;
    expect(started).toBe(2);
    controller.abort();
    const report = await pending;

    expect(report.cancelled).toBe(true);
    expect(report.okCount).toBe(0);
    expect(report.failedCount).toBe(4);
    expect(report.results.every((result) => result.error === 'cancelled')).toBe(true);
    expect(report.results.filter((result) => result.attempts === 1)).toHaveLength(2);
    expect(report.results.filter((result) => result.attempts === 0)).toHaveLength(2);
    expect(started).toBe(2);
  });
});
