const UPDATES = [
  {
    date: '2026-11-17',
    day: 'Nov 17, 2026',
    kind: 'Live trial',
    title: '800 Gb/s over 2,104 km',
    summary: 'Ciena and Internet2 sent data from Chicago to Kansas City and back using small, plug-in WaveLogic 6 Nano modules. It shows what worked on that network, under that setup.',
    detail: 'The trial used a 135 GBaud transmission mode and optical amplifiers without Raman amplification. Its reach is specific to the trial; the budget tool still uses its separate modeling assumptions.',
    url: 'https://www.ciena.com/about/newsroom/press-releases/ciena-and-internet2-reach-industry-record-for-longest-terrestrial-800-gbs-coherent-pluggable-link',
  },
  {
    date: '2026-11-10',
    day: 'Nov 10, 2026',
    kind: 'Ciena engineering blog',
    title: 'More fiber in the same space',
    summary: 'Ciena describes how RLS Hyper-Rail helps operators run many pairs of fiber side by side. That matters when a site needs more capacity but has limited rack space.',
    detail: 'Ciena describes up to 32× greater density for its multi-rail photonic line system. This is a vendor claim about equipment density, not a multiplier for an individual wavelength or the budget estimate.',
    url: 'https://www.ciena.com/insights/blog/2026/rls-hyper-rail-solving-the-challenges-of-multi-rail-photonics',
  },
  {
    date: '2026-10-29',
    day: 'Oct 29, 2026',
    kind: 'Ciena engineering blog',
    title: 'Different traffic, different paths',
    summary: 'A video call and an overnight backup don’t need the same kind of trip. Ciena explains how operators can give different services different rules for picking a path.',
    detail: 'The article covers Flexible Algorithm (Flex-Algo), which lets operators compute paths with different constraints or metrics on the same physical network.',
    url: 'https://www.ciena.com/insights/blog/2026/scaling-routing-and-traffic-engineering-for-the-ai-era',
  },
  {
    date: '2026-10-29',
    day: 'Oct 29, 2026',
    kind: 'Ciena engineering blog',
    title: 'A separate line for repairs',
    summary: 'If the main network goes down, staff still need a way to reach and fix the equipment. Ciena describes an expanded approach to building that separate management connection.',
    detail: 'Out-of-band management uses a separate path for operations traffic. Ciena calls its approach Data Center Out-of-Band Management (DCOM). It serves a different purpose from backing up customer traffic.',
    url: 'https://www.ciena.com/insights/blog/2026/the-next-evolution-of-cienas-dcom-oob-management-for-diverse-data-center-needs',
  },
  {
    date: '2026-09-03',
    day: 'Sep 3, 2026',
    kind: 'Financial results',
    title: 'Optical is Ciena’s biggest business',
    summary: 'Ciena reported $1.67 billion in revenue for fiscal Q3 2026, up 37% from a year earlier. Optical networking accounted for 71.3% of that quarter’s sales.',
    detail: 'The quarter ended August 1, 2026. Optical Networking revenue was $1,191.3 million. These are quarterly results; the technical lab also retains its labeled fiscal 2025 figures.',
    url: 'https://s25.q4cdn.com/550667411/files/doc_news/Ciena-Reports-Fiscal-Third-Quarter-2026-Financial-Results-2026.pdf',
  },
];

const REGIONAL_UPDATES = [
  {
    date: '2026-07-23',
    day: 'Jul 23, 2026',
    kind: 'Howard County · Office lease announcement',
    title: 'New offices near Columbia',
    summary: 'St. John Properties announced that Ciena signed a lease for 28,132 square feet at Maple Lawn in Fulton, Maryland, and planned to move about 160 employees from the BWI area. The announcement describes an office move; it does not confirm a headquarters change or say when the move was completed.',
    url: 'https://sjpi.com/press-releases/ciena-relocating-corporate-offices-to-maple-lawn',
    source: 'St. John Properties announcement',
  },
  {
    date: '2023-02-13',
    day: 'Feb 13, 2023',
    kind: 'Maryland · Network upgrade announcement',
    title: 'More room on Maryland’s fiber',
    summary: 'The Maryland Broadband Cooperative chose Ciena to upgrade its existing 2,500-mile fiber network with 400 Gb/s transport. This is the shared network that connects local providers to larger networks, rather than the last stretch of cable into a home.',
    url: 'https://www.ciena.com/about/newsroom/press-releases/maryland-broadband-cooperative-picks-ciena-for-statewide-middle-mile-network',
    source: 'Ciena newsroom announcement',
    followUp: 'https://www.ciena.com/about/customer-stories/maryland-broadband-cooperatives-middle-mile-is-future-ready',
  },
  {
    date: '2015-06-09',
    day: 'Jun 9, 2015',
    kind: 'D.C. metro · Historical network announcement',
    title: 'A private link for NOAA',
    summary: 'Ciena announced a 100 Gb/s private network for NOAA’s N-Wave science network. The four facilities named were in Suitland, Silver Spring and College Park, Maryland, and McLean, Virginia.',
    url: 'https://www.ciena.com/about/newsroom/press-releases/National-Oceanic-and-Atmospheric-Administration-NOAA-Improves-Environmental-Science-Research-with-Advanced-Network-Powered-by-Ciena_prx.html',
    source: 'Ciena’s 2015 NOAA announcement',
  },
];

const KIND_HEIGHT: Record<string, number> = {
  engineering: 44,
  trial: 30,
  financial: 56,
  regional: 24,
};

/** Regional kinds all follow the "<place> · <what> announcement" naming in the data. */
function newsKind(kind: string): 'engineering' | 'trial' | 'financial' | 'regional' {
  if (kind.includes(' · ')) return 'regional';
  if (kind === 'Live trial') return 'trial';
  if (kind === 'Financial results') return 'financial';
  return 'engineering';
}

const NEWS = [...UPDATES, ...REGIONAL_UPDATES].map(({ date, kind, url }) => ({ date, kind, url }));
const NEWS_START = Math.min(...NEWS.map((item) => Number(item.date.slice(0, 4))));
const NEWS_END = Math.max(...NEWS.map((item) => Number(item.date.slice(0, 4))));
// Whole calendar years, so an update late in the last year still sits inside the strip.
const NEWS_SPAN = NEWS_END + 1 - NEWS_START;

function newsLeft(date: string): number {
  const year = Number(date.slice(0, 4));
  const dayOfYear = (Date.UTC(year, Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) -
    Date.UTC(year, 0, 1)) / 86_400_000;
  return ((year - NEWS_START + dayOfYear / 365) / NEWS_SPAN) * 100;
}

const NEWS_COUNTS = NEWS.reduce(
  (counts, item) => {
    counts[newsKind(item.kind)] += 1;
    return counts;
  },
  { engineering: 0, trial: 0, financial: 0, regional: 0 },
);

export function CienaDevelopments() {
  return (
    <section className="story-developments" id="developments" aria-labelledby="developments-title">
      <h2 id="developments-title">What Ciena is working on</h2>
      <p>Selected updates checked <time dateTime="2026-12-01">Dec 1, 2026</time>. Follow the
        {' '}<a href="https://www.ciena.com/insights/list?type=blogs">official Ciena blog</a>
        {' '}or <a href="https://www.ciena.com/about/newsroom/press-releases">newsroom</a> for new posts.</p>
      <div className="story-news">
        <p className="story-news-label">
          Selected updates, {NEWS_START}-{NEWS_END} - not a full count.
        </p>
        <div className="story-news-plot" aria-hidden="true">
          {NEWS.map((item) => (
            <span
              key={item.url}
              className="story-news-tick"
              data-kind={newsKind(item.kind)}
              style={{
                left: `${newsLeft(item.date).toFixed(2)}%`,
                height: `${KIND_HEIGHT[newsKind(item.kind)]}px`,
              }}
            />
          ))}
        </div>
        <p className="story-news-summary">
          {NEWS.length} selected updates between {NEWS_START} and {NEWS_END}:{' '}
          {NEWS_COUNTS.engineering} Ciena engineering blog, {NEWS_COUNTS.trial} Live trial,{' '}
          {NEWS_COUNTS.financial} Financial results, and {NEWS_COUNTS.regional} about Maryland and
          the D.C. area.
        </p>
      </div>
      <section className="story-region" id="maryland-dc" aria-labelledby="region-title">
        <h3 id="region-title">Ciena in Maryland and the D.C. area</h3>
        <p>From the Columbia area to the Capital Beltway: an office move and two examples of what local fiber networks do.</p>
        <ul className="story-updates">
          {REGIONAL_UPDATES.map(({ date, day, kind, title, summary, url, source, followUp }) => (
            <li className="story-river-item" key={url}>
              <p className="story-river-date">
                <time dateTime={date}>{day}</time>
                <span>{kind}</span>
              </p>
              <div className="story-river-copy">
                <h4>{title}</h4>
                <p>{summary}</p>
                <a href={url}>{source} ↗</a>
                {followUp && <p><a href={followUp}>Read Ciena’s customer story ↗</a></p>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <h3 className="story-global-title">Engineering and company updates</h3>
      <ul className="story-updates">
        {UPDATES.map((update) => (
          <li className="story-river-item" key={update.url}>
            <p className="story-river-date">
              <time dateTime={update.date}>{update.day}</time>
              <span>{update.kind}</span>
            </p>
            <div className="story-river-copy">
              <h3>{update.title}</h3>
              <p>{update.summary}</p>
              <details className="story-disclosure">
                <summary>Technical context</summary>
                <p>{update.detail}</p>
              </details>
              <a href={update.url}>Read the original source ↗</a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
