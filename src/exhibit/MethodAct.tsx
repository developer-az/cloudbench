import { useMemo, useState } from 'react';
import cienaRaw from '../data/ciena.json';
import glossaryRaw from '../data/glossary.json';
import showcaseRaw from '../data/ciena-showcase.json';
import vendorsRaw from '../data/vendors.json';
import type { CienaSnapshot } from '../types';
import { ExhibitLink } from './nav';
import { hoverOpen } from './hoverIntent';
import './method-act.css';

const ciena = cienaRaw as CienaSnapshot;
const cloudGlossary = glossaryRaw as Array<{ term: string; group: string; plain: string }>;

type GlossaryRow = { term: string; group: string; plain: string; origin: 'cloud' | 'ciena' };

const ASSUMPTIONS: Array<[string, string]> = [
  [
    'Companies in the fiber price model',
    'Ciena, Nokia and Infinera only — rates and reaches mix published figures, trials and conservative planning assumptions from optical.json.',
  ],
  [
    'Companies that are not priced',
    'Huawei, ZTE and Cisco are compared on portfolio and published records in vendors.json; they are not priced in the calculator.',
  ],
  [
    'Transponder and fiber costs',
    'Default transponder and per-kilometer fiber costs are editable in Price a fiber route; totals are illustrative, not quotes.',
  ],
  [
    'Cloud workloads',
    'Scenario workloads in scenarios.json set vCPU hours, storage and egress; provider price rows come from checked-in market and calculator snapshots.',
  ],
  [
    'Latency snapshot',
    'Connection (TLS) times on the map are from one Columbia, Maryland vantage on the date in latency.json — not a service guarantee.',
  ],
];

const EXCLUDED = [
  'Cabinet space, power, cross-connects, IRU fees, taxes, and currency hedging.',
  'Unpublished data-center street addresses — the map uses city, campus or regional display proxies only.',
  'Huawei and ZTE equipment pricing in regions where they are not offered.',
];

const allGlossary: GlossaryRow[] = [
  ...cloudGlossary.map((item) => ({ ...item, origin: 'cloud' as const })),
  ...ciena.glossary.map((item) => ({ term: item.term, group: 'optical', plain: item.plain, origin: 'ciena' as const })),
];

const SOURCE_ROWS = [
  ...ciena.sources.map((s) => ({ label: s.label, url: s.url, note: s.note })),
  ...showcaseRaw.sources.slice(0, 6).map((s) => ({ label: s.label, url: s.url, note: s.supports })),
  ...vendorsRaw.vendors.map((v) => ({
    label: `${v.name} (${v.platform})`,
    url: v.source,
    note: v.record,
  })),
];

const SOURCES = SOURCE_ROWS.filter((source, index) => SOURCE_ROWS.findIndex((item) => item.url === source.url) === index);

export function MethodAct({ part }: { part: 'assumptions' | 'glossary' | 'sources' }) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<'all' | 'cloud' | 'optical' | 'measurement'>('all');
  const [hoverTerm, setHoverTerm] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allGlossary.filter((row) => {
      if (group !== 'all' && row.group !== group) return false;
      if (!q) return true;
      return row.term.toLowerCase().includes(q) || row.plain.toLowerCase().includes(q);
    });
  }, [query, group]);

  return (
    <section id={`exhibit-${part}`} className="method-act" aria-labelledby="page-title">
      <div className="method-inner page-inner">

        {part === 'assumptions' && <div className="method-intro">
          <figure className="method-plate">
            <picture>
              <source srcSet={`${import.meta.env.BASE_URL}story/installation.webp`} type="image/webp" />
              <img
                src={`${import.meta.env.BASE_URL}story/installation.jpg`}
                width={1600}
                height={900}
                loading="lazy"
                alt="Workers feed a coil of fiber cable into a manhole on a Manhattan street at night"
              />
            </picture>
            <figcaption>
              <span>Every figure here starts with someone pulling glass under a street.</span>{' '}
              <span className="method-credit">
                <a
                  href="https://commons.wikimedia.org/wiki/File:Stealth_Fiber_Crew_installing_fiber_cable_underneath_the_streets_of_Manhattan.jpg"
                  target="_blank"
                  rel="noreferrer"
                >
                  Photo by Stealth Communications
                </a>{' '}
                ·{' '}
                <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">
                  CC BY-SA 3.0
                </a>
              </span>
            </figcaption>
          </figure>

          <section className="method-block" id="method-assumptions" aria-labelledby="assumptions-title">
            <h3 id="assumptions-title">What the models assume</h3>
            <p className="method-lead">
              You can change the equipment and fiber prices yourself in{' '}
              <ExhibitLink hash="#model">Price a fiber route</ExhibitLink>.
            </p>
            <dl className="method-list">
              {ASSUMPTIONS.map(([term, text]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <h3 id="excluded-title" className="method-subhead">
              What is excluded
            </h3>
            <ul className="method-excluded">
              {EXCLUDED.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        </div>}

        {part === 'glossary' && <section className="method-block" id="method-glossary" aria-labelledby="page-title">
          <div className="method-glossary-controls">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search terms"
              aria-label="Search glossary"
            />
            <div className="choice-strip" role="group" aria-label="Kind of term">
              {(['all', 'cloud', 'optical', 'measurement'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={group === id}
                  onClick={() => setGroup(id)}
                  {...hoverOpen(() => setGroup(id))}
                >
                  {id === 'all' ? 'All' : id[0]!.toUpperCase() + id.slice(1)}
                </button>
              ))}
            </div>
          </div>
          {rows.length === 0 ? (
            <p className="method-empty">No term matches that search.</p>
          ) : (
            <dl className="method-glossary">
              {rows.map((row, index) => {
                const key = `${row.origin}:${index}:${row.term}`;
                return (
                  <div
                    key={key}
                    className={hoverTerm === key ? 'is-hot' : undefined}
                    {...hoverOpen(() => setHoverTerm(key), () => setHoverTerm(null))}
                  >
                    <dt>{row.term}</dt>
                    <dd>{row.plain}</dd>
                    <span className="method-glossary-meta">{row.group}</span>
                  </div>
                );
              })}
            </dl>
          )}
        </section>}

        {part === 'sources' && <section className="method-block" id="method-sources" aria-labelledby="page-title">
          <ul className="method-sources">
            {SOURCES.map((source, index) => (
              <li key={`${index}:${source.url}`}>
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.label}
                  <span>{source.note}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>}
      </div>
    </section>
  );
}
