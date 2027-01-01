import { useEffect, useRef, useState } from 'react';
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
import { ExhibitLink } from './nav';
import { SectionLabel } from './SectionLabel';
import { ATLAS_LINK_VIEWS } from './router';
import type { AtlasLayerState, AtlasTarget } from './AtlasMap';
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
      <p className="atlas-detail-kind">{KIND_WORDS[site.kind]}</p>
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
      <p className="atlas-detail-kind">Cluster</p>
      <h3 className="atlas-detail-title" id="atlas-detail-title" tabIndex={-1}>
        {group.label}
      </h3>
      <p className="atlas-detail-operator">{group.ids.length} sites</p>
      <p className="atlas-detail-note">
        One hit target on the map. Each site stays selectable here.
      </p>
      <div className="atlas-cluster-list">
        {group.ids.map((id) => {
          const site = model.siteById.get(id);
          if (!site) return null;
          return (
            <button
              key={id}
              type="button"
              className="atlas-cluster-btn"
              onClick={() => onPick(id)}
            >
              {site.label}
              <small>{PRECISION_WORDS[site.precision]}</small>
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
        Pick a route above, a line on the map, or a location below. The detail names the evidence and how precisely the endpoints are known.
      </p>
    </>
  );
}

function SiteRow({ site, active, onSelect }: { site: AtlasSite; active: boolean; onSelect: () => void }) {
  return (
    <button type="button" className="atlas-row" aria-pressed={active} onClick={onSelect}>
      <span className="atlas-row-mark" aria-hidden="true" />
      <span className="atlas-row-label">{site.label}</span>
      <span className="atlas-row-hint">
        {`${KIND_HINT[site.kind]} · ${PRECISION_HINT[site.precision]}`}
      </span>
    </button>
  );
}

function LinkRow({ link, active, onSelect }: { link: AtlasLink; active: boolean; onSelect: () => void }) {
  const from = model.siteById.get(link.from);
  const to = model.siteById.get(link.to);
  const measurement = model.measurements.find((item) => item.linkId === link.id);
  const label = from && to ? `${from.label} → ${to.label}` : 'Link';
  const hint = measurement ? `${measurement.medianMs} ms measured median` : LINK_KIND[link.kind];
  const content = <>
    <span className="atlas-row-mark" aria-hidden="true" />
    <span className="atlas-row-label">{label}</span>
    <span className="atlas-row-hint">{hint}</span>
  </>;

  return Object.hasOwn(ATLAS_LINK_VIEWS, link.id)
    ? <ExhibitLink className="atlas-row" hash={`#atlas-${link.id}`} aria-current={active || undefined}>{content}</ExhibitLink>
    : <button type="button" className="atlas-row" aria-pressed={active} onClick={onSelect}>{content}</button>;
}

/** A request from elsewhere in the exhibit: select a link or site, switch view, or both. */
export interface AtlasRequest {
  target?: string;
  view?: AtlasViewId;
  nonce: number;
}

export function AtlasAct({ request }: { request?: AtlasRequest | null }) {
  const [view, setView] = useState<AtlasViewId>('world');
  const [layers, setLayers] = useState<AtlasLayerState>(DEFAULT_LAYERS);
  const [selection, setSelection] = useState<AtlasTarget | null>(null);
  const [frameSelection, setFrameSelection] = useState(false);
  const [hover, setHover] = useState<AtlasTarget | null>(null);
  const [announce, setAnnounce] = useState('');

  const geometry = model.geometry.views[view];
  const visibleSites = sitesInView(view, geometry, model.data.sites);
  const shownSites = visibleSites.filter((site) => siteVisible(site, layers));
  const pickableSites = [...shownSites].sort((a, b) => a.label.localeCompare(b.label));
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

  const keepSelection = (target: AtlasTarget, nextView: AtlasViewId): boolean => {
    const nextGeometry = model.geometry.views[nextView];
    const ids = new Set(
      sitesInView(nextView, nextGeometry, model.data.sites).map((site) => site.id),
    );
    if (target.kind === 'cluster') return false;
    if (target.kind === 'site') return ids.has(target.id);
    return model.data.links.some(
      (link) => link.id === target.id && ids.has(link.from) && ids.has(link.to),
    );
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

  const select = (target: AtlasTarget, reveal = false) => {
    if (reveal) focusDetail.current = true;
    setSelection(target);
    setFrameSelection(target.kind === 'link');
    setAnnounce(announceFor(target));
  };

  const requestNonce = request?.nonce;
  useEffect(() => {
    if (!request) return;
    const linkView = request.target ? ATLAS_LINK_VIEWS[request.target] : undefined;
    const nextView = request.view ?? linkView;
    if (nextView) setView(nextView);
    setHover(null);
    setFrameSelection(Boolean(request.target && linkView));
    if (!request.target || !linkView) {
      if (nextView) {
        setSelection(null);
        setAnnounce(`View changed to ${VIEWS.find((item) => item.id === nextView)!.label}.`);
      }
      return;
    }
    setLayers(DEFAULT_LAYERS);
    const target: AtlasTarget = { kind: 'link', id: request.target };
    setSelection(target);
    setAnnounce(announceFor(target));
    // Keyed on the nonce so a repeat request for the same target re-selects it.
  }, [requestNonce]);

  const chooseView = (next: AtlasViewId) => {
    if (next === view && !frameSelection) return;
    setFrameSelection(false);
    setView(next);
    setHover(null);
    if (selection && !keepSelection(selection, next)) {
      setSelection(null);
      setAnnounce(`View changed to ${VIEWS.find((item) => item.id === next)!.label}. Selection cleared.`);
    }
  };

  // The picked button unmounts with the cluster list, so focus moves to the new detail heading.
  const focusDetail = useRef(false);
  useEffect(() => {
    if (!focusDetail.current) return;
    focusDetail.current = false;
    const title = document.getElementById('atlas-detail-title');
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [selection]);

  const detail = (() => {
    if (!selection) return <EmptyDetail />;
    if (selection.kind === 'cluster') {
      return (
        <ClusterDetail
          group={selection}
          onPick={(id) => {
            focusDetail.current = true;
            select({ kind: 'site', id });
          }}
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

        <nav className="atlas-controls atlas-routes" aria-label="Featured routes">
          <span>Featured routes</span>
          {FEATURED_ROUTES.map((route) => (
            <ExhibitLink key={route.id} className="atlas-switch" hash={`#atlas-${route.id}`}
              aria-current={isLinkSelected(route.id) || undefined}>{route.label}</ExhibitLink>
          ))}
        </nav>

        <p className="atlas-story">
          <strong>The story’s route is modeled, not real.</strong> Its {SERVICE_KM} km of fiber from Ashburn to Columbia is made up
          for this page. <ExhibitLink hash="#atlas-midatlantic">See it on the Mid-Atlantic map</ExhibitLink> as an amber line
          marked “modeled”. The featured routes above are real and reported by the sources named beside each one.
        </p>

        <div className="atlas-controls atlas-views choice-strip" role="group" aria-label="Map view">
          <span>Map view</span>
          {VIEWS.map((item) => (
            <button key={item.id} type="button" className="atlas-switch" aria-pressed={view === item.id}
              onClick={() => chooseView(item.id)}>{item.label}</button>
          ))}
        </div>
        <div className="atlas-place-jump">
          <label htmlFor="atlas-place-jump">Find a place on this map</label>
          <select id="atlas-place-jump" value={selection?.kind === 'site' && pickableSites.some((site) => site.id === selection.id) ? selection.id : ''}
            onChange={(event) => { if (event.target.value) select({ kind: 'site', id: event.target.value }, true); }}>
            <option value="" disabled>Choose a place by name</option>
            {pickableSites.map((site) => <option key={site.id} value={site.id}>{site.label}</option>)}
          </select>
          <span>Numbered pins group nearby places. Open one to choose by name.</span>
        </div>
        <div className="atlas-stage">
          <figure className="atlas-figure signal-instrument">
            <div className="atlas-map">
              <AtlasMap view={view} layers={layers} model={model} selection={selection} frameSelection={frameSelection} hover={hover}
                onSelect={select} onHover={setHover} />
            </div>
            <figcaption className="atlas-credit">
              <div className="atlas-keyset">
                <span className="atlas-key"><svg viewBox="0 0 26 10" aria-hidden="true"><path className="atlas-link atlas-link--corridor" d="M1 5H25" /></svg> Reported corridor</span>
                <span className="atlas-key"><svg viewBox="0 0 26 10" aria-hidden="true"><path className="atlas-link atlas-link--trial" d="M1 5H25" /></svg> Reported trial</span>
                <span className="atlas-key"><svg viewBox="0 0 26 10" aria-hidden="true"><path className="atlas-link atlas-link--measure" d="M1 5H25" /></svg> Measured TLS (connection time)</span>
                {view === 'midatlantic' && <span className="atlas-key"><svg viewBox="0 0 26 10" aria-hidden="true"><path className="atlas-modeled" d="M1 5H25" /></svg> Story’s route (modeled, not real)</span>}
              </div>
              Every line is schematic. Base map:{' '}
              <a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">Natural Earth</a>.
            </figcaption>
          </figure>

          <aside className="atlas-panel">
            <div className="atlas-detail">{detail}</div>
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
                        setSelection(null);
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
                        onSelect={() => select({ kind: 'site', id: site.id })}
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
                        onSelect={() => select({ kind: 'site', id: site.id })}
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
                        onSelect={() => select({ kind: 'site', id: site.id })}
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
                        onSelect={() => select({ kind: 'link', id: link.id })}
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
                        onSelect={() => select({ kind: 'link', id: link.id })}
                      />
                    ))}
                    {trialSites.map((site) => (
                      <SiteRow
                        key={site.id}
                        site={site}
                        active={isSiteSelected(site.id)}
                        onSelect={() => select({ kind: 'site', id: site.id })}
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
        </div>

        <p className="atlas-live" role="status" aria-live="polite">
          {announce}
        </p>
        <TraceInspector />
      </div>
    </section>
  );
}
