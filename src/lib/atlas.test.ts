import { describe, expect, it } from 'vitest';
import geometryText from '../data/atlas-geometry.json?raw';
import geometryRaw from '../data/atlas-geometry.json';
import sitesRaw from '../data/atlas-sites.json';
import computeRaw from '../data/compute.json';
import indexRaw from '../data/index.json';
import latencyRaw from '../data/latency.json';
import {
  atlasEvidenceConnector,
  buildAtlasModel,
  projectAtlasPoint,
  sitesInView,
  splitAtlasConnector,
  splitAtlasLonLat,
} from './atlas';
import type {
  AtlasData,
  AtlasGeometry,
  AtlasViewGeometry,
  AtlasViewId,
  ComputeInput,
  LatencyInput,
  MarketInput,
} from './atlas';

const data = sitesRaw as unknown as AtlasData;
const geometry = geometryRaw as unknown as AtlasGeometry;
const latency = latencyRaw as unknown as LatencyInput;
const market = indexRaw as unknown as MarketInput;
const compute = computeRaw as unknown as ComputeInput;
const model = buildAtlasModel(data, geometry, latency, market, compute);

const viewIds: AtlasViewId[] = ['world', 'us', 'midatlantic', 'pacific'];
const { world, us, midatlantic, pacific } = geometry.views;
const site = (id: string) => model.siteById.get(id)!;
const RAD = Math.PI / 180;

describe('atlas data integrity', () => {
  it('has unique ids and resolving references', () => {
    for (const list of [data.sites, data.sources, data.links]) {
      expect(new Set(list.map((item) => item.id)).size).toBe(list.length);
    }
    for (const item of data.sites) {
      for (const id of [...item.claimSourceIds, item.coordinateSourceId]) {
        expect(model.sourceById.has(id), `${item.id}:${id}`).toBe(true);
      }
    }
    for (const link of data.links) {
      expect(model.siteById.has(link.from), link.id).toBe(true);
      expect(model.siteById.has(link.to), link.id).toBe(true);
      for (const id of link.sourceIds ?? []) expect(model.sourceById.has(id), `${link.id}:${id}`).toBe(true);
    }
  });

  it('keeps coordinates, unions and price tags in range', () => {
    for (const s of data.sites) {
      expect(Math.abs(s.lon), s.id).toBeLessThanOrEqual(180);
      expect(Math.abs(s.lat), s.id).toBeLessThanOrEqual(90);
      expect(['hq', 'office', 'cloud-region', 'model-origin', 'measurement-vantage', 'trial-proxy']).toContain(s.kind);
      expect(['address', 'campus', 'city', 'state', 'country', 'regional-display-point']).toContain(s.precision);
      for (const tag of s.priceDatasets ?? []) expect(['market', 'calculator']).toContain(tag);
    }
    for (const link of data.links) {
      expect(['measurement', 'reported-trial', 'middle-mile', 'subsea-corridor']).toContain(link.kind);
    }
    expect(site('trial-singapore').operator).not.toBe('AWS');
  });
});

describe('atlas joins', () => {
  const counts = (bySite: Map<string, number>) =>
    Object.fromEntries([...bySite].map(([id, n]) => [`${site(id).datasetProvider}:${site(id).regionKey}`, n]));

  it('joins the exact market and calculator rows', () => {
    expect(counts(model.marketBySite)).toEqual({
      'AWS:us-east-1': 870,
      'Azure:eastus': 1501,
      'GCP:us-central1': 315,
      'GCP:us-east1': 3,
    });
    expect([...model.marketBySite.values()].reduce((a, b) => a + b, 0)).toBe(2689);
    expect(market.entries).toHaveLength(2689);
    expect(counts(model.calculatorBySite)).toEqual({ 'AWS:us-east-1': 3, 'Azure:eastus': 3, 'GCP:us-east1': 3 });
  });

  it('matches the five TLS links one-to-one with the snapshot', () => {
    expect(model.measurements).toHaveLength(5);
    expect(new Set(model.measurements.map((m) => m.endpointKey)).size).toBe(5);
    for (const m of model.measurements) {
      const to = site(model.linkById.get(m.linkId)!.to);
      expect(`${to.datasetProvider}:${to.regionKey}`).toBe(m.endpointKey);
      const rows = latency.endpoints.filter((e) => `${e.provider}:${e.region}` === m.endpointKey);
      expect(rows).toHaveLength(1);
      const { host, medianMs, p95Ms, samples } = rows[0]!;
      expect(m).toMatchObject({ host, medianMs, p95Ms, samples });
    }
    const { measuredAt, vantage, method } = latency;
    expect(model.measurementSnapshot).toEqual({ measuredAt, vantage, method });
    expect(measuredAt && vantage && method).toBeTruthy();
  });

  it('throws when a measurement link points away from its endpoint', () => {
    const broken = structuredClone(data);
    broken.links.find((link) => link.id === 'measure-us-east-1')!.to = 'aws-us-west-2';
    expect(() => buildAtlasModel(broken, geometry, latency, market, compute)).toThrow(
      /measure-us-east-1.*endpointKey "AWS:us-east-1".*destination "aws-us-west-2"/,
    );
    expect(() => buildAtlasModel(data, geometry, latency, market, compute)).not.toThrow();
  });

  it('throws when rows move to another region with the total unchanged', () => {
    const swapped: MarketInput = {
      entries: market.entries.map((e) => (e.region === 'us-east-1' ? { ...e, region: 'eastus' } : { ...e })),
    };
    expect(swapped.entries).toHaveLength(market.entries.length);
    expect(() => buildAtlasModel(data, geometry, latency, swapped, compute)).toThrow(/us-east-1/);
  });
});

describe('atlas geometry', () => {
  it('has four views with finite view boxes and land', () => {
    expect(Object.keys(geometry.views).sort()).toEqual(['midatlantic', 'pacific', 'us', 'world']);
    for (const id of viewIds) {
      const { viewBox } = geometry.views[id];
      expect(viewBox).toHaveLength(4);
      expect(viewBox.every(Number.isFinite), id).toBe(true);
    }
    expect(world.land.length).toBeGreaterThan(100);
    expect(us.land.length).toBeGreaterThan(40);
    expect(pacific.land.length).toBeGreaterThan(0);
    expect(us.states?.length ?? 0).toBeGreaterThan(0);
  });

  it('closes land, leaves state lines open and keeps every vertex in view', () => {
    for (const id of viewIds) {
      const view = geometry.views[id];
      const [x0, y0, w, h] = view.viewBox;
      const bad: string[] = [];
      for (const [paths, closed] of [[view.land, true], [view.states ?? [], false]] as const) {
        for (const d of paths) {
          if (!d.startsWith('M')) bad.push(d.slice(0, 40));
          for (const sub of d.split('M').filter(Boolean)) {
            if (sub.endsWith('Z') !== closed) bad.push(`closure ${sub.slice(0, 40)}`);
            for (const pair of sub.replace('Z', '').split('L')) {
              const [x = NaN, y = NaN] = pair.split(' ').map(Number);
              if (!(x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h)) bad.push(pair);
            }
          }
        }
      }
      expect(bad, id).toEqual([]);
    }
  });

  it('stays inside the size budget', async () => {
    const bytes = new TextEncoder().encode(geometryText);
    expect(bytes.length).toBeLessThanOrEqual(92_160);
    // CompressionStream instead of node:zlib: the project has no Node types.
    const gzip = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    expect((await new Response(gzip).arrayBuffer()).byteLength).toBeLessThanOrEqual(35_000);
  });

  it('records a name, URL and digest for every geometry source', () => {
    expect(geometry.sources.length).toBeGreaterThanOrEqual(4);
    for (const source of geometry.sources) {
      expect(source.name).toBeTruthy();
      expect(source.url, source.name).toMatch(/^https:\/\//);
      expect(source.sha256, source.name).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});

describe('atlas projection', () => {
  // Textbook inverse Equal Earth (Newton on theta), written apart from the forward code under test.
  function inverseEqualEarth(view: AtlasViewGeometry, p: { x: number; y: number }) {
    const [a1, a2, a3, a4] = [1.340264, -0.081106, 0.000893, 0.003796];
    const x = (p.x - view.translate[0]) / view.scale;
    const y = (view.translate[1] - p.y) / view.scale;
    const poly = (t: number) => t * (a1 + a2 * t ** 2 + t ** 6 * (a3 + a4 * t ** 2));
    const slope = (t: number) => a1 + 3 * a2 * t ** 2 + t ** 6 * (7 * a3 + 9 * a4 * t ** 2);
    let t = y;
    for (let i = 0; i < 20; i++) t -= (poly(t) - y) / slope(t);
    return {
      lon: (3 * x * slope(t)) / (2 * Math.sqrt(3) * Math.cos(t)) / RAD + (view.centralMeridian ?? 0),
      lat: Math.asin((2 * Math.sin(t)) / Math.sqrt(3)) / RAD,
    };
  }

  it('places the Equal Earth control points', () => {
    const [, , w, h] = world.viewBox;
    const centre = projectAtlasPoint(world, 0, 0);
    expect(centre.x).toBeCloseTo(w / 2, 6);
    expect(centre.y).toBeCloseTo(h / 2, 6);
    const east = projectAtlasPoint(world, 180, 0);
    const west = projectAtlasPoint(world, -180, 0);
    expect(east.x + west.x).toBeCloseTo(w, 6);
    // the edges sit inside the view box padding
    expect(w - east.x).toBeGreaterThanOrEqual(0);
    expect(w - east.x).toBeLessThanOrEqual(20);
    const pole = projectAtlasPoint(world, 0, 90);
    expect(pole.x).toBeCloseTo(w / 2, 6);
    expect(pole.y).toBeGreaterThanOrEqual(0);
    expect(pole.y).toBeLessThan(centre.y);
    for (const lon of [10, 77.49, 120]) {
      const a = projectAtlasPoint(world, lon, 35);
      const b = projectAtlasPoint(world, -lon, 35);
      expect(a.x + b.x).toBeCloseTo(w, 6);
      expect(a.y).toBeCloseTo(b.y, 9);
    }
  });

  it('round-trips through the inverse Equal Earth', () => {
    for (const view of [world, us]) {
      for (const lon of [-179, -122.34, -76.9, -6.26, 0, 45, 103.85, 179]) {
        for (const lat of [-80, -23.56, 0, 1.29, 39.15, 53.35, 85]) {
          const back = inverseEqualEarth(view, projectAtlasPoint(view, lon, lat));
          expect(Math.abs(back.lon - lon), `lon ${lon},${lat}`).toBeLessThan(1e-6);
          expect(Math.abs(back.lat - lat), `lat ${lon},${lat}`).toBeLessThan(1e-6);
        }
      }
    }
  });

  it('maps the Pacific window corners to the padded view box corners', () => {
    const [x0, y0, w, h] = pacific.viewBox;
    const { lonMin, lonMax, latMin, latMax } = pacific.window!;
    expect([lonMin, lonMax, latMin, latMax]).toEqual([90, 290, -60, 65]);
    const topLeft = projectAtlasPoint(pacific, lonMin, latMax);
    const bottomRight = projectAtlasPoint(pacific, lonMax, latMin);
    const pad = topLeft.x - x0;
    expect(pad).toBeGreaterThanOrEqual(0);
    expect(pad).toBeLessThanOrEqual(20);
    expect(x0 + w - bottomRight.x).toBeCloseTo(pad, 6);
    expect(topLeft.y - y0).toBeCloseTo(y0 + h - bottomRight.y, 6);
    expect(topLeft.y - y0).toBeLessThanOrEqual(20);
    expect(projectAtlasPoint(pacific, lonMax, latMax)).toEqual({ x: bottomRight.x, y: topLeft.y });
    expect(projectAtlasPoint(pacific, lonMin, latMin)).toEqual({ x: topLeft.x, y: bottomRight.y });
    expect(projectAtlasPoint(pacific, (lonMin + lonMax) / 2, 0).x).toBeCloseTo(x0 + w / 2, 6);
  });
});

describe('atlas seam', () => {
  const from = site('columbia');
  const to = site('aws-ap-southeast-1');

  it('cuts Columbia to Singapore at the antimeridian in the world view', () => {
    const parts = splitAtlasLonLat(world, from, to);
    expect(parts).toHaveLength(2);
    const end = parts[0]!.at(-1)!;
    const start = parts[1]![0]!;
    expect(Math.abs(end.lon)).toBe(180);
    expect(start.lon).toBe(-end.lon);
    // Westward from Maryland leaves at -180 and re-enters at +180.
    expect(end.lon).toBe(-180);
    expect(Math.abs(end.lat - start.lat)).toBeLessThan(1e-9);
    for (const part of parts) {
      expect(Math.abs(part.at(-1)!.lon - part[0]!.lon)).toBeLessThanOrEqual(180);
    }
  });

  it('puts both seam ends at the independently computed latitude', () => {
    const cm = world.centralMeridian ?? 0;
    const rel = (lon: number) => ((((lon - cm + 180) % 360) + 360) % 360) - 180;
    const d1 = rel(from.lon);
    const wrapped = d1 > 0 ? rel(to.lon) + 360 : rel(to.lon) - 360;
    const seam = d1 > 0 ? 180 : -180;
    const expected = from.lat + ((seam - d1) / (wrapped - d1)) * (to.lat - from.lat);
    const [first, second] = splitAtlasLonLat(world, from, to);
    expect(Math.abs(first!.at(-1)!.lat - expected)).toBeLessThan(1e-9);
    expect(Math.abs(second![0]!.lat - expected)).toBeLessThan(1e-9);
  });

  it('keeps both projected endpoints for coincident seam longitudes', () => {
    const cases = [
      [{ lon: 180, lat: 10 }, { lon: -180, lat: 20 }],
      [{ lon: -180, lat: 10 }, { lon: 180, lat: 20 }],
    ] as const;
    for (const [a, b] of cases) {
      const parts = splitAtlasLonLat(world, a, b);
      expect(parts).toHaveLength(2);
      for (const p of parts.flat()) {
        expect(Number.isFinite(p.lon) && Number.isFinite(p.lat)).toBe(true);
        expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
      }
      const connector = splitAtlasConnector(world, a, b);
      expect(connector).toHaveLength(2);
      const first = connector[0]!;
      const second = connector[1]!;
      for (const [got, want] of [
        [first.points[0]!, projectAtlasPoint(world, a.lon, a.lat)],
        [second.points.at(-1)!, projectAtlasPoint(world, b.lon, b.lat)],
      ] as const) {
        expect(Math.abs(got.x - want.x)).toBeLessThan(1e-9);
        expect(Math.abs(got.y - want.y)).toBeLessThan(1e-9);
      }
      for (const part of connector) {
        expect(part.lonLat[0]!.lon).toBe(part.lonLat.at(-1)!.lon);
        expect(Math.abs(part.lonLat[0]!.lon)).toBe(180);
        expect(part.points).toEqual(
          part.lonLat.map((p) => projectAtlasPoint(world, p.lon, p.lat)),
        );
        expect(part.lonLat[0]!.lat).toBe(10);
        expect(part.lonLat.at(-1)!.lat).toBe(20);
      }
    }
  });

  it('projects the two parts to opposite edges and keeps the original endpoints', () => {
    const [first, second] = splitAtlasConnector(world, from, to);
    const out = first!.points.at(-1)!;
    const back = second!.points[0]!;
    const lat = first!.lonLat.at(-1)!.lat;
    expect(out).toEqual(projectAtlasPoint(world, -180, lat));
    expect(back).toEqual(projectAtlasPoint(world, 180, lat));
    expect(out.x + back.x).toBeCloseTo(world.viewBox[2], 6);
    expect(first!.points[0]).toEqual(projectAtlasPoint(world, from.lon, from.lat));
    expect(second!.points.at(-1)).toEqual(projectAtlasPoint(world, to.lon, to.lat));
  });

  it('keeps Singapore to California in one Pacific part', () => {
    expect(splitAtlasLonLat(pacific, site('trial-singapore'), site('us-california'))).toHaveLength(1);
  });

  it('draws the Singapore measurement below the pole with matched seam exits', () => {
    const from = site('columbia');
    const to = site('aws-ap-southeast-1');
    const parts = atlasEvidenceConnector('world', world, from, to, 'measurement');
    expect(parts).toHaveLength(2);
    const [west, east] = parts;
    const exit = west!.lonLat.at(-1)!;
    const entry = east!.lonLat[0]!;
    expect([exit.lon, entry.lon]).toEqual([-180, 180]);
    expect(exit.lat).toBe(entry.lat);
    expect(exit.lat).toBeGreaterThan(to.lat);
    expect(exit.lat).toBeLessThan(from.lat);
    expect(west!.points[0]).toEqual(projectAtlasPoint(world, from.lon, from.lat));
    expect(east!.points.at(-1)).toEqual(projectAtlasPoint(world, to.lon, to.lat));
  });
});

describe('atlas visible sets', () => {
  const visible = (id: AtlasViewId) =>
    sitesInView(id, geometry.views[id], data.sites)
      .map((s) => s.id)
      .sort();
  const midMust = [
    'ashburn',
    'aws-us-east-1',
    'azure-eastus',
    'ciena-fulton',
    'ciena-hanover',
    'columbia',
    'baltimore-metro',
    'virginia-beach-landing',
    'noaa-suitland',
    'mbc-annapolis',
  ];

  it('shows world, US, Mid-Atlantic and Pacific visible sets', () => {
    expect(visible('us')).toContain('trial-chicago');
    expect(visible('us')).toContain('trial-kansas-city');
    expect(visible('world')).toContain('aws-eu-west-1');
    for (const id of midMust) expect(visible('midatlantic'), id).toContain(id);
    expect(visible('midatlantic').length).toBeGreaterThan(12);
    expect(visible('pacific')).toContain('trial-singapore');
    expect(visible('midatlantic')).not.toContain('trial-chicago');
    expect(visible('pacific')).not.toContain('aws-ap-southeast-1');
    expect(visible('world')).not.toContain('trial-singapore');
  });

  it('draws trial links on a great-circle sample', () => {
    const chicago = site('trial-chicago');
    const kc = site('trial-kansas-city');
    const parts = splitAtlasConnector(us, chicago, kc, { greatCircle: true });
    expect(parts.length).toBeGreaterThan(0);
    const verts = parts.reduce((sum, part) => sum + part.lonLat.length, 0);
    expect(verts).toBeGreaterThan(10);
    const straight = splitAtlasConnector(us, chicago, kc, { greatCircle: false });
    const straightVerts = straight.reduce((sum, part) => sum + part.lonLat.length, 0);
    expect(verts).toBeGreaterThan(straightVerts);
  });

  it('has a mid-Atlantic equirectangular window', () => {
    expect(midatlantic.projection).toBe('equirectangular');
    expect(midatlantic.window).toMatchObject({ lonMin: -79.6, lonMax: -74.8, latMin: 36.5, latMax: 40 });
    expect(midatlantic.states?.length).toBeGreaterThan(0);
  });
});
