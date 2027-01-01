import { useEffect, useRef, useState, type MouseEvent } from 'react';
import computeRaw from '../data/compute.json';
import geometryRaw from '../data/atlas-geometry.json';
import indexRaw from '../data/index.json';
import latencyRaw from '../data/latency.json';
import sitesRaw from '../data/atlas-sites.json';
import { buildAtlasModel, sitesInView } from '../lib/atlas';
import type {
  AtlasData,
  AtlasGeometry,
  AtlasKind,
  AtlasLink,
  AtlasMeasurement,
  AtlasPrecision,
  AtlasSite,
  AtlasSource,
  AtlasViewId,
  ComputeInput,
  LatencyInput,
  MarketInput,
} from '../lib/atlas';
import { AtlasMap, siteVisible } from './AtlasMap';
import { OrgMark, PlaceMarks, SymbolPath } from './AtlasMark';
import { COUNTRY_NAMES, LINK_MARKS, orgOf, ORGS, placeMark, SYMBOL_WORDS, type OrgId, type PlaceSymbol } from './atlas-marks';
import { AtlasSearch } from './AtlasSearch';
import type { AtlasEntry } from './atlas-search';
import { ExhibitLink } from './nav';
import { SectionLabel } from './SectionLabel';
import { ATLAS_LINK_VIEWS } from './router';
import type { AtlasFrame, AtlasLayerState, AtlasTarget } from './AtlasMap';
import { SERVICE_KM } from '../lib/story-price';
import { TraceInspector } from './TraceInspector';
import './atlas-act.css';

const model = buildAtlasModel(
  sitesRaw as unknown as AtlasData,
  geometryRaw as unknown as AtlasGeometry,
  latencyRaw as unknown as LatencyInput,
  indexRaw as unknown as MarketInput,
  computeRaw as unknown as ComputeInput,
);

const VIEWS: Array<{ id: AtlasViewId; label: string }> = [
  { id: 'world', label: 'World' },
  { id: 'us', label: 'United States' },
  { id: 'midatlantic', label: 'Mid-Atlantic' },
  { id: 'pacific', label: 'Pacific' },
];

const DEFAULT_LAYERS: AtlasLayerState = {
  cloud: true,
  marylandFiber: true,
  subseaTrials: true,
  vendorOffices: true,
  measurements: true,
};

const LINK_KIND: Record<AtlasLink['kind'], string> = {
  'middle-mile': 'Reported middle-mile network',
  'subsea-corridor': 'Reported subsea corridor',
  'reported-trial': 'Reported trial',
  measurement: 'Measured TLS',
};

const FEATURED_ROUTES = [
  { id: 'mbc-chain-east', label: 'Maryland fiber' },
  { id: 'trial-internet2-2104', label: 'Internet2 trial' },
  { id: 'trial-bifrost', label: 'Bifrost trial' },
];

const KIND_WORDS: Record<AtlasKind, string> = {
  hq: 'Headquarters',
  office: 'Office',
  'cloud-region': 'Cloud region',
  'model-origin': 'Model origin',
  'measurement-vantage': 'Measurement vantage',
  'trial-proxy': 'Trial proxy',
};

const KIND_HINT: Record<AtlasKind, string> = {
  hq: 'HQ',
  office: 'Office',
  'cloud-region': 'Cloud region',
  'model-origin': 'Model origin',
  'measurement-vantage': 'Vantage',
  'trial-proxy': 'Trial proxy',
};

const PRECISION_WORDS: Record<AtlasPrecision, string> = {
  address: 'Address pin (geocoded; rounded)',
  campus: 'Campus pin (geocoded)',
  city: 'City proxy',
  state: 'State proxy',
  country: 'Country proxy',
  'regional-display-point': 'Regional display point',
};

const PRECISION_HINT: Record<AtlasPrecision, string> = {
  address: 'address pin',
  campus: 'campus pin',
  city: 'city proxy',
  state: 'state proxy',
  country: 'country proxy',
  'regional-display-point': 'display point',
};

/** What a pin does and does not tell you, in one line beside the map. */
const PRECISION_MEANING: Record<AtlasPrecision, string> = {
  address: 'The pin marks the published address, rounded slightly.',
  campus: 'The pin marks the campus, not one building.',
  city: 'The pin stands in for the city, not an exact site.',
  state: 'The pin stands in for the whole state, not an exact site.',
  country: 'The pin stands in for the country, not an exact site.',
  'regional-display-point': 'The pin is a display point for the region, not a building.',
};
const LINK_MEANING: Record<AtlasLink['kind'], string> = {
  'middle-mile': 'A source reports this network. The line joins stand-in points; it is not the cable’s path.',
  'subsea-corridor': 'A source reports this corridor. The line joins stand-in points; it is not the cable’s path.',
  'reported-trial': 'The participants reported this trial. The line joins stand-in points; it is not the fiber’s path.',
  measurement: 'Connection time was measured between these places. The line is not the path the traffic took.',
};

const SITE_IDS = Object.fromEntries(VIEWS.map(({ id }) =>
  [id, new Set(sitesInView(id, model.geometry.views[id], model.data.sites).map((site) => site.id))])) as Record<AtlasViewId, Set<string>>;
const holds = (view: AtlasViewId, ids: string[]) => ids.every((id) => SITE_IDS[view].has(id));
/** The closest region map that shows all of these places. */
const closestView = (ids: string[]): AtlasViewId =>
  (['midatlantic', 'us', 'pacific', 'world'] as const).find((view) => holds(view, ids)) ?? 'world';
/** A group opens on the map that shows most of it, so one stray city does not hold the zoom back. The list keeps them all. */
const groupView = (ids: string[], from: AtlasViewId): AtlasViewId => {
  const here = ids.filter((id) => SITE_IDS.midatlantic.has(id));
  return from !== 'pacific' && here.length >= ids.length * .65 ? 'midatlantic' : closestView(ids);
};
/** The crowded middle of a group: what the regional map zooms to, leaving outliers for the list. */
const groupCore = (ids: string[], view: AtlasViewId): string[] => {
  const sites = ids.flatMap((id) => SITE_IDS[view].has(id) ? [model.siteById.get(id)!] : []);
  if (view !== 'midatlantic' || sites.length < 6) return ids;
  const middle = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
  const [lat, lon] = [middle(sites.map((site) => site.lat)), middle(sites.map((site) => site.lon))];
  const away = (site: AtlasSite) => Math.hypot(site.lat - lat, (site.lon - lon) * .78);
  return sites.sort((a, b) => away(a) - away(b)).slice(0, Math.ceil(sites.length * .7)).map((site) => site.id);
};
const broaderView = (view: AtlasViewId): AtlasViewId | null => view === 'midatlantic' ? 'us' : view === 'world' ? null : 'world';

// UTC keeps a late-evening snapshot on the date it was measured.
function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function placeOf(site: AtlasSite): string {
  if (!site.publicAddress) return '';
  const parts = site.publicAddress.split(',').map((part) => part.trim()).filter(Boolean);
  return parts.length >= 2 ? parts.slice(-2).join(', ') : '';
}

function endpointName(site: AtlasSite): string {
  return site.label.replace(/\s*\(.*\)$/, '');
}

function routeName(link: AtlasLink): string {
  const [from, to] = [model.siteById.get(link.from), model.siteById.get(link.to)];
  return from && to ? `${endpointName(from)} → ${endpointName(to)}` : 'Route';
}

/** The logos of everyone the route's source names. */
const LinkMarks = ({ id }: { id: string }) => {
  const marks = LINK_MARKS[id] ?? (model.linkById.get(id)?.kind === 'measurement' ? [{ logo: 'aws' as const }] : undefined);
  return marks ? <span className="place-marks">{marks.map((mark, i) => <OrgMark key={i} {...mark} />)}</span> : null;
};

const countryOf = (site: AtlasSite) => {
  const { country } = placeMark(site);
  return country ? COUNTRY_NAMES[country] : '';
};

const ENTRIES: AtlasEntry[] = [
  ...model.data.links.map((link) => {
    const ends = [link.from, link.to].map((id) => model.siteById.get(id)!);
    const featured = FEATURED_ROUTES.find((route) => route.id === link.id)?.label;
    return {
      kind: 'link' as const, id: link.id, label: featured ? `${featured}: ${routeName(link)}` : routeName(link), hint: LINK_KIND[link.kind],
      text: ends.map((site) => `${site.label} ${site.operator}`).join(' '),
    };
  }).sort((a, b) => Number(!a.label.includes(':')) - Number(!b.label.includes(':'))),
  ...model.data.sites.map((site) => ({
    kind: 'site' as const, id: site.id, label: site.label, hint: `${KIND_WORDS[site.kind]} · ${PRECISION_HINT[site.precision]}`,
    text: `${site.operator} ${site.publicAddress ?? ''} ${countryOf(site)}`, mark: placeMark(site),
  })).sort((a, b) => a.label.localeCompare(b.label)),
];

function measurementForSite(siteId: string): AtlasMeasurement | null {
  const link = model.data.links.find((item) => item.kind === 'measurement' && item.to === siteId);
  if (!link) return null;
  return model.measurements.find((item) => item.linkId === link.id) ?? null;
}

function SourceLinks({ ids }: { ids: string[] }) {
  const seen = new Set<string>();
  const sources = ids
    .filter((id) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map((id) => model.sourceById.get(id))
    .filter((source): source is AtlasSource => Boolean(source));

  if (sources.length === 0) return null;

  return (
    <p className="atlas-sources">
      <span className="atlas-sources-label">Sources</span>{' '}
      {sources.map((source, index) => (
        <span key={source.id}>
          {index > 0 && ', '}
          <a href={source.url} target="_blank" rel="noreferrer">
            {source.label}
          </a>
        </span>
      ))}
    </p>
  );
}

function MeasurementFacts({ measurement }: { measurement: AtlasMeasurement }) {
  const snapshot = model.measurementSnapshot;
  return (
    <>
      <h4 className="atlas-detail-sub">TLS measurement</h4>
      <dl className="atlas-facts atlas-facts--reading">
        <div>
          <dt>Host</dt>
          <dd>{measurement.host}</dd>
        </div>
        <div>
          <dt>Median</dt>
          <dd>{measurement.medianMs} ms</dd>
        </div>
        <div>
          <dt>p95</dt>
          <dd>{measurement.p95Ms} ms</dd>
        </div>
        <div>
          <dt>Samples</dt>
          <dd>{measurement.samples}</dd>
        </div>
        <div>
          <dt>Measured</dt>
          <dd>{formatDate(snapshot.measuredAt)}</dd>
        </div>
        <div>
          <dt>Vantage</dt>
          <dd>{snapshot.vantage}</dd>
        </div>
      </dl>
      <p className="atlas-method">{snapshot.method}</p>
      <SourceLinks ids={['latency-snapshot']} />
    </>
  );
}

function SiteDetail({ site }: { site: AtlasSite }) {
  const measurement = measurementForSite(site.id);
  const market = model.marketBySite.get(site.id);
  const calculator = model.calculatorBySite.get(site.id);
  // The data note often repeats the precision line word for word; show it once.
  const note = site.note && !site.note.startsWith(PRECISION_WORDS[site.precision]) ? site.note : null;

  return (
    <>
      <p className="atlas-detail-kind"><PlaceMarks mark={placeMark(site)} /> {KIND_WORDS[site.kind]}</p>
      <h3 className="atlas-detail-title" id="atlas-detail-title" tabIndex={-1}>
        {site.label}
      </h3>
      <p className="atlas-detail-operator">{site.operator}</p>
      <dl className="atlas-facts">
        <div>
          <dt>Precision</dt>
          <dd>{PRECISION_WORDS[site.precision]}</dd>
        </div>
        {site.publicAddress && (
          <div>
            <dt>Address</dt>
            <dd>{site.publicAddress}</dd>
          </div>
        )}
        {site.asOf && (
          <div>
            <dt>As of</dt>
            <dd>{formatDate(site.asOf)}</dd>
          </div>
        )}
      </dl>
      {(market !== undefined || calculator !== undefined) && (
        <p className="atlas-detail-count">
          {market !== undefined && `Market Wall: ${market.toLocaleString('en-US')} prices`}
          {market !== undefined && calculator !== undefined && ' · '}
          {calculator !== undefined && `Calculator: ${calculator} quotes`}
        </p>
      )}
      {note && <p className="atlas-detail-note">{note}</p>}
      {measurement && <MeasurementFacts measurement={measurement} />}
      <SourceLinks
        ids={[
          site.coordinateSourceId,
          ...site.claimSourceIds,
          ...(market !== undefined ? ['market-index'] : []),
          ...(calculator !== undefined ? ['compute-snapshot'] : []),
        ]}
      />
    </>
  );
}

function LinkDetail({ link }: { link: AtlasLink }) {
  const from = model.siteById.get(link.from);
  const to = model.siteById.get(link.to);
  const ends = from && to ? `${endpointName(from)} → ${endpointName(to)}` : 'Route';
  const evidence = from && to && (
    <figure className="atlas-evidence-pair" data-kind={link.kind}>
      <figcaption>Map selection · {LINK_KIND[link.kind]}</figcaption>
      <ol>
        {[from, to].map((site, i) => <li key={site.id}>
          <b aria-hidden="true">{i ? 'B' : 'A'}</b>
          <span><strong>{site.label}</strong><small>{PRECISION_WORDS[site.precision]}</small></span>
        </li>)}
      </ol>
      <small>These markers identify display endpoints. The connector is schematic.</small>
    </figure>
  );

  if (link.kind !== 'measurement') {
    const trial = link.kind === 'reported-trial';
    return (
      <>
        <p className="atlas-detail-kind">{LINK_KIND[link.kind]}</p>
        <h3 className="atlas-detail-title" id="atlas-detail-title" tabIndex={-1}>
          {ends}
        </h3>
        {evidence}
        {trial && link.capacityGbps !== undefined && link.reportedDistanceKm !== undefined && (
          <p className="atlas-detail-figure">
            {link.capacityGbps} Gb/s single carrier · {link.reportedDistanceKm.toLocaleString('en-US')} km
            {link.id === 'trial-internet2-2104' ? ' on the reported round trip' : ' reported'}
          </p>
        )}
        <p className="atlas-detail-note">
          {trial ? 'Trial figures come from the named participants. The line connects endpoint proxies; it does not trace the installed fiber.'
            : 'The source identifies the network or corridor. This schematic joins display points; it gives no span length (a span is one stretch of fiber between two sites) or exact fiber alignment.'}
          {link.kind === 'middle-mile' && ' MBC is the Maryland Broadband Cooperative. A middle-mile network is regional fiber that joins local internet providers to the wider internet.'}
        </p>
        <SourceLinks ids={link.sourceIds ?? []} />
        {!trial && <p className="atlas-method"><ExhibitLink hash="#optical-restoration">Try a modeled fiber cut in the drill</ExhibitLink></p>}
      </>
    );
  }

  const measurement = model.measurements.find((item) => item.linkId === link.id);
  return (
    <>
      <p className="atlas-detail-kind">Measurement</p>
      <h3 className="atlas-detail-title" id="atlas-detail-title" tabIndex={-1}>
        {from && to ? `${from.label} → ${to.label}` : 'Measurement'}
      </h3>
      {evidence}
      {measurement ? (
        <MeasurementFacts measurement={measurement} />
      ) : (
        <p className="atlas-detail-note">No measurement row for this link.</p>
      )}
    </>
  );
}

function ClusterDetail({ group, onPick }: { group: Extract<AtlasTarget, { kind: 'cluster' }>; onPick: (id: string) => void }) {
  return (
    <>
      <p className="atlas-detail-kind">Nearby places</p>
      <h3 className="atlas-detail-title" id="atlas-detail-title" tabIndex={-1}>
        {group.ids.length} places in this group
      </h3>
      <p className="atlas-detail-note">
        These places sit close together. Choose one by name here, or use the pins now spread out on the map.
      </p>
      <div className="atlas-cluster-list">
        {[...group.ids].sort((a, b) => model.siteById.get(a)!.label.localeCompare(model.siteById.get(b)!.label)).map((id) => {
          const site = model.siteById.get(id);
          if (!site) return null;
          return (
            <button
              key={id}
              type="button"
              className="atlas-cluster-btn"
              onClick={() => onPick(id)}
            >
              <PlaceMarks mark={placeMark(site)} />
              <span>{site.label}<small>{PRECISION_WORDS[site.precision]}</small></span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function EmptyDetail() {
  return (
    <>
      <p className="atlas-detail-kind">Atlas</p>
      <h3 className="atlas-detail-title" id="atlas-detail-title" tabIndex={-1}>
        Choose a location.
      </h3>
      <p className="atlas-detail-note">
        Search by name, or choose a pin or a line on the map. The evidence, its sources and how exact each pin is appear here.
      </p>
    </>
  );
}

function SiteRow({ site, active, onSelect }: { site: AtlasSite; active: boolean; onSelect: () => void }) {
  return (
    <button type="button" className="atlas-row" aria-pressed={active} onClick={onSelect}>
      <PlaceMarks mark={placeMark(site)} />
      <span className="atlas-row-label">{site.label}</span>
      <span className="atlas-row-hint">
        {`${KIND_HINT[site.kind]} · ${PRECISION_HINT[site.precision]}`}
      </span>
    </button>
  );
}

function LinkRow({ link, active, onSelect }: { link: AtlasLink; active: boolean; onSelect: (event?: MouseEvent) => void }) {
  const from = model.siteById.get(link.from);
  const to = model.siteById.get(link.to);
  const measurement = model.measurements.find((item) => item.linkId === link.id);
  const label = from && to ? `${from.label} → ${to.label}` : 'Link';
  const hint = measurement ? `${measurement.medianMs} ms measured median` : LINK_KIND[link.kind];
  const content = <>
    <LinkMarks id={link.id} />
    {!LINK_MARKS[link.id] && !measurement && <span className="atlas-row-mark" aria-hidden="true" />}
    <span className="atlas-row-label">{label}</span>
    <span className="atlas-row-hint">{hint}</span>
  </>;

  return Object.hasOwn(ATLAS_LINK_VIEWS, link.id)
    ? <ExhibitLink className="atlas-row" hash={`#atlas-${link.id}`} aria-current={active || undefined} onClick={onSelect}>{content}</ExhibitLink>
    : <button type="button" className="atlas-row" aria-pressed={active} onClick={() => onSelect()}>{content}</button>;
}

/** A request from elsewhere in the exhibit: select a link or site, switch view, or both. */
export interface AtlasRequest {
  target?: string;
  view?: AtlasViewId;
  nonce: number;
}

/** One state of the map: the region, what is chosen, and what the map is fitted to. */
type AtlasPlace = { view: AtlasViewId; selection: AtlasTarget | null; frame: AtlasFrame; org?: OrgId };

export function AtlasAct({ request }: { request?: AtlasRequest | null }) {
  const [place, setPlace] = useState<AtlasPlace>({ view: 'world', selection: null, frame: {} });
  const [past, setPast] = useState<AtlasPlace[]>([]);
  const { view, selection, frame, org } = place;
  const [layers, setLayers] = useState<AtlasLayerState>(DEFAULT_LAYERS);
  const [hover, setHover] = useState<AtlasTarget | null>(null);
  const [announce, setAnnounce] = useState('');

  const geometry = model.geometry.views[view];
  const visibleSites = sitesInView(view, geometry, model.data.sites);
  const shownSites = visibleSites.filter((site) => siteVisible(site, layers, org));
  const visible = new Set(visibleSites.map((site) => site.id));
  const visibleLinks = model.data.links.filter(
    (link) => visible.has(link.from) && visible.has(link.to),
  );

  const officeSites = shownSites.filter((site) => site.kind === 'hq' || site.kind === 'office');
  const regionSites = shownSites.filter((site) => site.kind === 'cloud-region');
  const modelSites = shownSites.filter((site) => site.kind === 'model-origin' || site.kind === 'measurement-vantage');
  const trialSites = shownSites.filter((site) => site.kind === 'trial-proxy');
  const measurementLinks = visibleLinks.filter((link) => link.kind === 'measurement');
  const trialLinks = visibleLinks.filter(
    (link) => link.kind === 'reported-trial' || link.kind === 'subsea-corridor' || link.kind === 'middle-mile',
  );

  const outside = model.data.sites.length - visibleSites.length;

  const viewLabel = VIEWS.find((item) => item.id === view)!.label;

  /** Every change of place goes through here, so Back can undo it. */
  const go = (next: AtlasPlace) => {
    setPast((stack) => [...stack.slice(-19), place]);
    setPlace(next);
    setHover(null);
  };

  const announceFor = (target: AtlasTarget): string => {
    if (target.kind === 'cluster') {
      return `Opened ${target.ids.length} places: ${target.label}.`;
    }
    if (target.kind === 'site') {
      const site = model.siteById.get(target.id);
      if (!site) return '';
      const place = placeOf(site);
      return `Selected ${site.label}${place ? `, ${place}` : ''}.`;
    }
    const link = model.linkById.get(target.id);
    if (!link) return '';
    const from = model.siteById.get(link.from);
    const to = model.siteById.get(link.to);
    const ends = from && to ? `${endpointName(from)} to ${endpointName(to)}` : 'the selected link';
    return `Selected ${LINK_KIND[link.kind].toLowerCase()}, ${ends}.`;
  };

  const isSelected = (kind: 'site' | 'link', id: string) => selection?.kind === kind && selection.id === id;
  /** Letting go keeps the map where it is, and takes a route's address out of the address bar. */
  const clear = () => {
    if (!selection) return;
    if (/^#atlas-./.test(window.location.hash)) {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#exhibit-atlas`);
    }
    go({ ...place, selection: null });
    setAnnounce('Selection cleared.');
  };
  /** Show one organization's places, or everyone's again. */
  const chooseOrg = (next?: OrgId) => {
    if (!next) {
      go({ view, selection, frame: {} });
      setAnnounce('Showing every organization.');
      return;
    }
    const ids = model.data.sites.filter((site) => orgOf(site) === next).map((site) => site.id);
    const nextView = closestView(ids);
    setLayers(DEFAULT_LAYERS);
    go({ view: nextView, selection: null, frame: { sites: ids }, org: next });
    setAnnounce(`Showing ${ids.length} ${ids.length === 1 ? 'place' : 'places'} for ${ORGS.find(({ id }) => id === next)!.name}.`);
  };

  /** A tap on the map: a pin keeps the map still, a route or a numbered group is brought into view. */
  const select = (target: AtlasTarget) => {
    // A second tap lets go.
    if (target.kind !== 'cluster' && isSelected(target.kind, target.id)) return clear();
    if (target.kind === 'cluster') {
      const nextView = groupView(target.ids, view);
      go({ view: nextView, selection: target, frame: { sites: groupCore(target.ids, nextView) }, org });
    } else go({ view, selection: target, frame: target.kind === 'link' ? { link: target.id } : frame, org });
    setAnnounce(announceFor(target));
  };

  /** A choice made by name: move the map to it, then bring the map and its summary on screen. */
  const show = (kind: 'site' | 'link', id: string) => {
    const link = kind === 'link' ? model.linkById.get(id) : undefined;
    const ids = link ? [link.from, link.to] : [id];
    const nextView = (link && ATLAS_LINK_VIEWS[id]) ?? closestView(ids);
    const keptOrg = org && ids.every((each) => orgOf(model.siteById.get(each)!) === org) ? org : undefined;
    if (link || !siteVisible(model.siteById.get(id)!, layers)) setLayers(DEFAULT_LAYERS);
    revealMap.current = true;
    go({ view: nextView, selection: { kind, id }, frame: link ? { link: id } : { sites: [id] }, org: keptOrg });
    setAnnounce(announceFor({ kind, id }));
  };
  /** Route links keep a real address, but choosing one from beside the map does not jump back to the chapter title. */
  const showRoute = (id: string) => (event?: MouseEvent) => {
    if (event && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) return;
    event?.preventDefault();
    if (isSelected('link', id)) return clear();
    const hash = `#atlas-${id}`;
    if (event && hash !== window.location.hash) {
      window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
    }
    show('link', id);
  };

  const requestNonce = request?.nonce;
  useEffect(() => {
    if (!request) return;
    const linkView = request.target ? ATLAS_LINK_VIEWS[request.target] : undefined;
    const nextView = request.view ?? linkView;
    if (request.target && linkView) {
      setLayers(DEFAULT_LAYERS);
      const target: AtlasTarget = { kind: 'link', id: request.target };
      go({ view: nextView ?? linkView, selection: target, frame: { link: request.target } });
      setAnnounce(announceFor(target));
    } else if (nextView) {
      go({ view: nextView, selection: null, frame: {} });
      setAnnounce(`View changed to ${VIEWS.find((item) => item.id === nextView)!.label}.`);
    }
    // The page arriving is not a step to go back to.
    if (!arrived.current) setPast([]);
    arrived.current = true;
    // Keyed on the nonce so a repeat request for the same target re-selects it.
  }, [requestNonce]);

  const chooseView = (next: AtlasViewId) => {
    const ids = selection?.kind === 'site' ? [selection.id]
      : selection?.kind === 'link' ? [model.linkById.get(selection.id)!].flatMap((link) => [link.from, link.to]) : null;
    const kept = ids && holds(next, ids) ? selection : null;
    go({ view: next, selection: kept, frame: {}, org });
    setAnnounce(`Showing all of ${VIEWS.find((item) => item.id === next)!.label}.${selection && !kept ? ' Selection cleared.' : ''}`);
  };
  const back = () => {
    const last = past.at(-1);
    if (!last) return;
    setPast(past.slice(0, -1));
    setPlace(last);
    setHover(null);
    setAnnounce(last.selection ? announceFor(last.selection) : `Back to ${VIEWS.find((item) => item.id === last.view)!.label}.`);
  };

  // After a choice by name, focus the summary under the map and make sure the map itself is on screen.
  const arrived = useRef(false);
  const revealMap = useRef(false);
  useEffect(() => {
    if (!revealMap.current) return;
    revealMap.current = false;
    document.getElementById('atlas-status-title')?.focus({ preventScroll: true });
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelector('.atlas-figure')?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'instant' });
  }, [place]);

  const readEvidence = () => {
    const title = document.getElementById('atlas-detail-title');
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };

  const status = (() => {
    const site = selection?.kind === 'site' ? model.siteById.get(selection.id) : undefined;
    const link = selection?.kind === 'link' ? model.linkById.get(selection.id) : undefined;
    if (site) return { mark: placeMark(site), kind: [KIND_WORDS[site.kind], countryOf(site)].filter(Boolean).join(' · '), title: site.label, text: PRECISION_MEANING[site.precision] };
    if (link) return { link: link.id, kind: LINK_KIND[link.kind], title: routeName(link), text: LINK_MEANING[link.kind] };
    if (selection?.kind === 'cluster') {
      return { kind: 'Nearby places', title: `${selection.ids.length} places close together`, text: 'Choose a name in the list, or a pin on the map. A number still on the map zooms in further.' };
    }
    if (org) {
      const { name } = ORGS.find(({ id }) => id === org)!;
      return { kind: `${viewLabel} · ${shownSites.length} ${shownSites.length === 1 ? 'place' : 'places'}`, title: `Only ${name}`, text: 'Choose a pin for its evidence. Choose Everyone above the map to bring the rest back.' };
    }
    return { kind: `${viewLabel} · ${shownSites.length} places`, title: 'Nothing selected', text: 'A pin is one place. A line is a route. A number is several places close together: choose it to zoom in. Choose something again, press Escape or click the empty map to let it go.' };
  })();

  const detail = (() => {
    if (!selection) return <EmptyDetail />;
    if (selection.kind === 'cluster') {
      return (
        <ClusterDetail
          group={selection}
          onPick={(id) => show('site', id)}
        />
      );
    }
    if (selection.kind === 'site') {
      const site = model.siteById.get(selection.id);
      return site ? <SiteDetail site={site} /> : <EmptyDetail />;
    }
    const link = model.linkById.get(selection.id);
    return link ? <LinkDetail link={link} /> : <EmptyDetail />;
  })();

  const isSiteSelected = (id: string) =>
    selection?.kind === 'site' && selection.id === id;
  const pickRow = (id: string) => isSiteSelected(id) ? clear() : show('site', id);
  const isLinkSelected = (id: string) =>
    selection?.kind === 'link' && selection.id === id;

  return (
    <section id="exhibit-atlas" className="atlas-act" aria-labelledby="atlas-title">
      <div className="atlas-inner">
        <header className="atlas-head">
          <SectionLabel id="exhibit-atlas" className="atlas-chapter" />
          <div className="atlas-mast">
            <h2 id="atlas-title" tabIndex={-1}>
              Follow a route on the map.
            </h2>
            <p className="atlas-deck">
              Pick a route to see what was reported or measured and where the map uses proxy locations (stand-in points).{' '}
              <ExhibitLink hash="#trace-inspector">Trace your connection</ExhibitLink>.
            </p>
          </div>
        </header>

        <AtlasSearch entries={ENTRIES} onPick={(entry) => show(entry.kind, entry.id)}
          selected={selection && selection.kind !== 'cluster' ? status.title : ''} />
        <nav className="atlas-controls atlas-routes" aria-label="Featured routes">
          <span>Or start with a real route</span>
          {FEATURED_ROUTES.map((route) => (
            <ExhibitLink key={route.id} className="atlas-switch" hash={`#atlas-${route.id}`} onClick={showRoute(route.id)}
              aria-current={isLinkSelected(route.id) || undefined}><LinkMarks id={route.id} /> {route.label}{isLinkSelected(route.id) && <span aria-hidden="true"> ×</span>}</ExhibitLink>
          ))}
        </nav>

        <div className="atlas-orgs" role="group" aria-label="Show one organization on the map">
          <button type="button" aria-pressed={!org} onClick={() => { if (org) chooseOrg(); }}>Everyone</button>
          {ORGS.map(({ id, name, logo, letters }) => (
            <button key={id} type="button" aria-pressed={org === id} aria-label={name} title={name}
              onClick={() => chooseOrg(org === id ? undefined : id)}><OrgMark logo={logo} letters={letters} /></button>
          ))}
        </div>

        <div className="atlas-stage">
          <div className="atlas-figure">
            <div className="atlas-regions" role="group" aria-label="Map view">
              {VIEWS.map((item) => (
                <button key={item.id} type="button" aria-pressed={view === item.id}
                  onClick={() => chooseView(item.id)}>{item.label}</button>
              ))}
            </div>
            <div className="atlas-map">
              <AtlasMap view={view} layers={layers} model={model} selection={selection} frame={frame} hover={hover}
                onSelect={select} onClear={clear} org={org} onHover={setHover} onWhole={() => chooseView(view)}
                onBroader={broaderView(view) ? () => chooseView(broaderView(view)!) : undefined}>
                <button type="button" aria-label="Back to the previous map" aria-disabled={!past.length} onClick={back}>← Back</button>
              </AtlasMap>
            </div>
            <div className="atlas-status" data-selected={Boolean(selection)}>
              <p className="atlas-detail-kind">{'mark' in status && status.mark && <PlaceMarks mark={status.mark} />}{'link' in status && status.link && <LinkMarks id={status.link} />} {status.kind}</p>
              <p className="atlas-status-title" id="atlas-status-title" tabIndex={-1}>{status.title}</p>
              <p>{status.text}</p>
              {selection && <div>
                {selection.kind !== 'cluster' && <button type="button" className="atlas-status-evidence" onClick={readEvidence}>Evidence and sources ↓</button>}
                <button type="button" className="atlas-clear" onClick={() => {
                  clear();
                  // The button is about to leave the page, so focus waits on the line that says what happened.
                  document.getElementById('atlas-status-title')?.focus({ preventScroll: true });
                }}>Clear selection <span aria-hidden="true">×</span></button>
              </div>}
            </div>
          </div>

          <aside className="atlas-panel">
            <div className="atlas-detail">
              {selection && <button type="button" className="atlas-detail-close" aria-label="Clear selection and close this panel" onClick={() => {
                clear();
                document.getElementById('atlas-detail-title')?.focus({ preventScroll: true });
              }}>×</button>}
              {detail}
            </div>
            <ExhibitLink className="exhibit-beat-link" hash="#arena-optical">
              Compare rate and reach <span aria-hidden="true">→</span>
            </ExhibitLink>
            <details className="atlas-layer-settings">
              <summary>Filter the map layers</summary>
              <div className="atlas-layers" role="group" aria-label="Map layers">
                {([
                  ['cloud', 'Data centers & cloud'],
                  ['marylandFiber', 'Maryland & regional fiber'],
                  ['subseaTrials', 'Subsea & trials'],
                  ['vendorOffices', 'Vendor HQs & R&D'],
                  ['measurements', 'TLS measurements'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className="atlas-layer"
                    aria-pressed={layers[key]}
                    onClick={() => {
                      const next = { ...layers, [key]: !layers[key] };
                      const selectedSite = selection?.kind === 'site' ? model.siteById.get(selection.id) : undefined;
                      if (selection?.kind === 'cluster' || (selectedSite && !siteVisible(selectedSite, next))) {
                        setPlace({ ...place, selection: null });
                        setAnnounce('Map layers changed. Selection cleared.');
                      }
                      setLayers(next);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </details>

            <details className="atlas-list">
              <summary>{`Locations in this view (${shownSites.length})`}</summary>

              <div className="atlas-list-body">
                {officeSites.length > 0 && (
                  <div className="atlas-group">
                    <p className="atlas-group-title">Offices and headquarters</p>
                    {officeSites.map((site) => (
                      <SiteRow
                        key={site.id}
                        site={site}
                        active={isSiteSelected(site.id)}
                        onSelect={() => pickRow(site.id)}
                      />
                    ))}
                  </div>
                )}

                {regionSites.length > 0 && (
                  <div className="atlas-group">
                    <p className="atlas-group-title">Cloud regions</p>
                    {regionSites.map((site) => (
                      <SiteRow
                        key={site.id}
                        site={site}
                        active={isSiteSelected(site.id)}
                        onSelect={() => pickRow(site.id)}
                      />
                    ))}
                  </div>
                )}

                {modelSites.length > 0 && (
                  <div className="atlas-group">
                    <p className="atlas-group-title">Model and measurement</p>
                    {modelSites.map((site) => (
                      <SiteRow
                        key={site.id}
                        site={site}
                        active={isSiteSelected(site.id)}
                        onSelect={() => pickRow(site.id)}
                      />
                    ))}
                  </div>
                )}

                {measurementLinks.length > 0 && (
                  <div className="atlas-group">
                    <p className="atlas-group-title">Measurements</p>
                    {measurementLinks.map((link) => (
                      <LinkRow
                        key={link.id}
                        link={link}
                        active={isLinkSelected(link.id)}
                        onSelect={showRoute(link.id)}
                      />
                    ))}
                  </div>
                )}

                {trialLinks.length > 0 && (
                  <div className="atlas-group">
                    <p className="atlas-group-title">Reported corridors and trials</p>
                    {trialLinks.map((link) => (
                      <LinkRow
                        key={link.id}
                        link={link}
                        active={isLinkSelected(link.id)}
                        onSelect={showRoute(link.id)}
                      />
                    ))}
                    {trialSites.map((site) => (
                      <SiteRow
                        key={site.id}
                        site={site}
                        active={isSiteSelected(site.id)}
                        onSelect={() => pickRow(site.id)}
                      />
                    ))}
                  </div>
                )}

                {outside > 0 && (
                  <p className="atlas-outside">{`${outside} sites outside this view.`}</p>
                )}
              </div>
            </details>
          </aside>
          <div className="atlas-credit signal-instrument">
            <div className="atlas-keyset">
              <span className="atlas-key"><svg viewBox="0 0 26 10" aria-hidden="true"><path className="atlas-link atlas-link--corridor" d="M1 5H25" /></svg> Reported corridor</span>
              <span className="atlas-key"><svg viewBox="0 0 26 10" aria-hidden="true"><path className="atlas-link atlas-link--trial" d="M1 5H25" /></svg> Reported trial</span>
              <span className="atlas-key"><svg viewBox="0 0 26 10" aria-hidden="true"><path className="atlas-link atlas-link--measure" d="M1 5H25" /></svg> Measured TLS (connection time)</span>
              {view === 'midatlantic' && <span className="atlas-key"><svg viewBox="0 0 26 10" aria-hidden="true"><path className="atlas-modeled" d="M1 5H25" /></svg> Story’s route (modeled, not real)</span>}
            </div>
            <ul className="atlas-symbols" aria-label="Pin symbols">
              {(Object.keys(SYMBOL_WORDS) as PlaceSymbol[]).map((symbol) => <li key={symbol}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><SymbolPath symbol={symbol} /></svg> {SYMBOL_WORDS[symbol]}
              </li>)}
            </ul>
            A logo shows who a place is listed under, or who took part in a trial, and implies no endorsement (<a href="https://github.com/developer-az/cloudbench/blob/main/public/logos/README.md" target="_blank" rel="noreferrer">logo files</a>). MBC is initials, not a logo.
            Flags: <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noreferrer">flag-icons</a>.
            Every line is schematic. Drag the map with a mouse or two fingers; scrolling still moves the page. Base map:{' '}
            <a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">Natural Earth</a>.
          </div>
        </div>

        <p className="atlas-story">
          <strong>The story’s route is modeled, not real.</strong> Its {SERVICE_KM} km of fiber from Ashburn to Columbia is made up
          for this page. <ExhibitLink hash="#atlas-midatlantic">See it on the Mid-Atlantic map</ExhibitLink> as an amber line
          marked “modeled”. The featured routes above are real and reported by the sources named beside each one.
        </p>

        <p className="atlas-live" role="status" aria-live="polite">
          {announce}
        </p>
        <TraceInspector />
      </div>
    </section>
  );
}
