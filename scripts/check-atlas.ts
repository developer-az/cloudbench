/**
 * Runs the real Atlas model over the real data files and asserts the contract.
 *
 *   node --experimental-strip-types scripts/check-atlas.ts
 */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import {
  buildAtlasModel,
  projectAtlasPoint,
  sitesInView,
  splitAtlasConnector,
  splitAtlasLonLat,
} from '../src/lib/atlas.ts';
import type { AtlasViewGeometry, AtlasViewId } from '../src/lib/atlas.ts';

const read = (name: string) => JSON.parse(readFileSync(`src/data/${name}.json`, 'utf8'));
const geometryRaw = readFileSync('src/data/atlas-geometry.json');
const sitesJson = read('atlas-sites');
const geometry = JSON.parse(geometryRaw.toString('utf8'));
const latency = read('latency');
const index = read('index');
const compute = read('compute');

let checks = 0;
function assert(ok: boolean, message: string) {
  checks++;
  if (!ok) {
    console.error(`check-atlas FAILED: ${message}`);
    process.exit(1);
  }
}
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

const model = buildAtlasModel(sitesJson, geometry, latency, index, compute);

// ---- joins: seven exact tuples ----
const count = (rows: Array<{ provider: string; region: string }>, provider: string, region: string) =>
  rows.filter((r) => r.provider === provider && r.region === region).length;
const tuples: Array<[string, string, string, number, number]> = [
  ['market', 'AWS', 'us-east-1', 870, count(index.entries, 'AWS', 'us-east-1')],
  ['market', 'Azure', 'eastus', 1501, count(index.entries, 'Azure', 'eastus')],
  ['market', 'GCP', 'us-central1', 315, count(index.entries, 'GCP', 'us-central1')],
  ['market', 'GCP', 'us-east1', 3, count(index.entries, 'GCP', 'us-east1')],
  ['calculator', 'AWS', 'us-east-1', 3, count(compute.entries, 'AWS', 'us-east-1')],
  ['calculator', 'Azure', 'eastus', 3, count(compute.entries, 'Azure', 'eastus')],
  ['calculator', 'GCP', 'us-east1', 3, count(compute.entries, 'GCP', 'us-east1')],
];
for (const [dataset, provider, region, want, got] of tuples) {
  assert(got === want, `${dataset} ${provider}:${region} is ${got}, want ${want}`);
  const site = sitesJson.sites.find(
    (s: { datasetProvider?: string; regionKey?: string; priceDatasets?: string[] }) =>
      s.datasetProvider === provider && s.regionKey === region && s.priceDatasets?.includes(dataset),
  );
  assert(!!site, `no ${dataset}-tagged site for ${provider}:${region}`);
  const modelCount = (dataset === 'market' ? model.marketBySite : model.calculatorBySite).get(site.id);
  assert(modelCount === want, `model ${dataset} count for ${site.id} is ${modelCount}, want ${want}`);
}
assert(index.entries.length === 2689, `market total ${index.entries.length}, want 2689`);
assert(
  [...model.marketBySite.values()].reduce((a, b) => a + b, 0) === 2689,
  'model market total is not 2689',
);

// ---- measurement links ----
assert(model.measurements.length === 5, `measurement links ${model.measurements.length}, want 5`);
for (const m of model.measurements) {
  const e = latency.endpoints.filter((x: { provider: string; region: string }) => `${x.provider}:${x.region}` === m.endpointKey);
  assert(e.length === 1, `endpoint ${m.endpointKey} matches ${e.length} rows`);
  assert(
    e[0].host === m.host && e[0].medianMs === m.medianMs && e[0].p95Ms === m.p95Ms && e[0].samples === m.samples,
    `measurement values differ for ${m.endpointKey}`,
  );
}
assert(
  new Set(model.measurements.map((m) => m.endpointKey)).size === 5,
  'measurement endpointKeys are not one-to-one',
);
assert(model.measurementSnapshot.measuredAt === latency.measuredAt, 'snapshot measuredAt mismatch');

// ---- visible sets ----
const viewIds: AtlasViewId[] = ['world', 'us', 'midatlantic', 'pacific'];
const visible = Object.fromEntries(
  viewIds.map((id) => [id, sitesInView(id, geometry.views[id], sitesJson.sites).map((s) => s.id).sort()]),
) as Record<AtlasViewId, string[]>;
const usSites = [
  'ciena-fulton', 'ciena-hanover', 'aws-seattle', 'microsoft-redmond', 'google-mountain-view',
  'aws-us-east-1', 'azure-eastus', 'gcp-us-central1', 'gcp-us-east1', 'aws-us-west-2', 'ashburn', 'columbia',
];
const overseas = ['aws-eu-west-1', 'aws-ap-southeast-1', 'aws-sa-east-1'];
const sameIds = (got: string[], want: string[]) => JSON.stringify(got) === JSON.stringify([...want].sort());
const trialLand = ['trial-chicago', 'trial-kansas-city'];
assert([...usSites, ...overseas].every((id) => visible.world.includes(id)), `world missing core US/overseas sites`);
assert(visible.world.length > 20, `world set too small: ${visible.world.length}`);
assert(usSites.every((id) => visible.us.includes(id)) && trialLand.every((id) => visible.us.includes(id)), `us missing sites`);
assert(visible.us.length > 20, `us set too small: ${visible.us.length}`);
for (const id of [
  'ciena-fulton',
  'ciena-hanover',
  'ashburn',
  'columbia',
  'aws-us-east-1',
  'azure-eastus',
  'baltimore-metro',
  'virginia-beach-landing',
  'noaa-suitland',
  'mbc-annapolis',
]) {
  assert(visible.midatlantic.includes(id), `midatlantic missing ${id}`);
}
assert(visible.midatlantic.length > 12, `midatlantic set too small: ${visible.midatlantic.length}`);
assert(!visible.midatlantic.includes('trial-chicago'), 'trial-chicago should not be in midatlantic');
for (const id of [...usSites, 'trial-singapore', 'us-california']) {
  assert(visible.pacific.includes(id), `pacific missing ${id}`);
}
assert(visible.pacific.length > 20, `pacific set too small: ${visible.pacific.length}`);
assert(!visible.pacific.includes('aws-ap-southeast-1'), 'aws-ap-southeast-1 is in pacific');
assert(!visible.world.includes('trial-singapore'), 'trial-singapore is in world');

// ---- control points ----
const world: AtlasViewGeometry = geometry.views.world;
const [, , ww, wh] = world.viewBox;
const centre = projectAtlasPoint(world, 0, 0);
assert(near(centre.x, ww / 2, 1e-6) && near(centre.y, wh / 2, 1e-6), `(0,0) at ${centre.x},${centre.y}`);
const east = projectAtlasPoint(world, 180, 0);
const west = projectAtlasPoint(world, -180, 0);
assert(near(east.x + west.x, ww, 1e-6) && east.x > ww / 2, 'world ±180 are not symmetric about the centre');
assert(east.x <= ww && west.x >= 0, '±180 fall outside the world viewBox');
const pole = projectAtlasPoint(world, 0, 90);
assert(near(pole.x, ww / 2, 1e-6) && pole.y >= 0 && pole.y < centre.y, '(0,90) is not on the vertical axis');
for (const lon of [10, 77.49, 120]) {
  const a = projectAtlasPoint(world, lon, 35);
  const b = projectAtlasPoint(world, -lon, 35);
  assert(near(a.x + b.x, ww, 1e-6) && near(a.y, b.y, 1e-9), `lon symmetry fails at ±${lon}`);
}
for (const id of viewIds) {
  const view: AtlasViewGeometry = geometry.views[id];
  const [x0, y0, w, h] = view.viewBox;
  for (const siteId of visible[id]) {
    const s = model.siteById.get(siteId)!;
    const p = projectAtlasPoint(view, s.lon, s.lat);
    assert(p.x >= x0 && p.x <= x0 + w && p.y >= y0 && p.y <= y0 + h, `${siteId} outside ${id} viewBox`);
  }
}

// ---- seam: Columbia -> Singapore in the world view ----
const columbia = model.siteById.get('columbia')!;
const singapore = model.siteById.get('aws-ap-southeast-1')!;
const parts = splitAtlasLonLat(world, columbia, singapore);
assert(parts.length === 2, `columbia->singapore world has ${parts.length} parts, want 2`);
const [p1, p2] = parts;
const end1 = p1[p1.length - 1];
const start2 = p2[0];
assert(Math.abs(end1.lon) === 180 && Math.abs(start2.lon) === 180 && end1.lon === -start2.lon, `seam lons ${end1.lon},${start2.lon}`);
assert(near(end1.lat, start2.lat), `seam latitudes differ: ${end1.lat} vs ${start2.lat}`);
for (const part of parts) {
  const lons = part.map((p) => p.lon);
  assert(Math.max(...lons) - Math.min(...lons) <= 180, 'a world connector part spans more than 180 degrees');
}
const conn = splitAtlasConnector(world, columbia, singapore);
assert(conn.length === 2, 'connector part count');
const c1 = conn[0].points;
const c2 = conn[1].points;
const seamL = c1[c1.length - 1];
const seamR = c2[0];
const edgeL = projectAtlasPoint(world, -180, end1.lat);
const edgeR = projectAtlasPoint(world, 180, end1.lat);
assert(near(seamL.x, edgeL.x) && near(seamR.x, edgeR.x), 'seam ends are not on the ±180 world boundary');
assert(seamL.x < ww / 2 && seamR.x > ww / 2 && near(seamL.x + seamR.x, ww, 1e-6), 'seam ends are not on opposite world edges');
const sa = projectAtlasPoint(world, columbia.lon, columbia.lat);
const sb = projectAtlasPoint(world, singapore.lon, singapore.lat);
assert(near(c1[0].x, sa.x) && near(c1[0].y, sa.y), 'connector start differs from projectAtlasPoint');
assert(near(c2[c2.length - 1].x, sb.x) && near(c2[c2.length - 1].y, sb.y), 'connector end differs from projectAtlasPoint');
const pacific: AtlasViewGeometry = geometry.views.pacific;
const sg = model.siteById.get('trial-singapore')!;
const ca = model.siteById.get('us-california')!;
assert(splitAtlasLonLat(pacific, sg, ca).length === 1, 'singapore->california pacific is not 1 part');

// ---- geometry ----
assert(geometryRaw.length <= 90 * 1024, `geometry raw ${geometryRaw.length} B > 90 KB`);
const gz = gzipSync(geometryRaw).length;
assert(gz <= 35 * 1024, `geometry gzip ${gz} B > 35 KB (wider Mid-Atlantic window)`);
assert(
  geometry.sources.length >= 4 && geometry.sources.every((s: { sha256: string }) => /^[0-9a-f]{64}$/.test(s.sha256)),
  'geometry sources missing sha256',
);
for (const id of viewIds) {
  const view: AtlasViewGeometry = geometry.views[id];
  const [x0, y0, w, h] = view.viewBox;
  assert(view.land.length > 0, `${id} land is empty`);
  if (id === 'us') assert((view.states?.length ?? 0) > 0, 'us states are empty');
  const sets: Array<[string, string[], boolean]> = [['land', view.land, true], ['states', view.states ?? [], false]];
  for (const [label, paths, closed] of sets) {
    for (const d of paths) {
      assert(d.startsWith('M'), `${id} ${label} path does not start with M`);
      for (const sub of d.split('M').filter(Boolean)) {
        assert(closed ? sub.endsWith('Z') : !sub.endsWith('Z'), `${id} ${label} subpath closure wrong`);
        for (const pair of sub.replace('Z', '').split('L')) {
          const [x, y] = pair.split(' ').map(Number);
          assert(
            Number.isFinite(x) && Number.isFinite(y) && x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h,
            `${id} ${label} vertex ${pair} outside viewBox`,
          );
        }
      }
    }
  }
}

console.log(`check-atlas ok: ${checks} assertions`);
console.log(`visible: world ${visible.world.length}, us ${visible.us.length}, pacific ${visible.pacific.length}`);
console.log(`geometry: raw ${geometryRaw.length} B, gzip ${gz} B`);
console.log(`world seam: lat ${end1.lat.toFixed(4)} at lon ${end1.lon}/${start2.lon}`);
