import { useState } from 'react';
import { carryTable, winnersAt } from '../../lib/compare';
import { formatRate } from '../../lib/joins';
import { formatCents } from '../../lib/money';
import { compareWire, DEFAULT_FIBER_PER_KM_CENTS, DEFAULT_TRANSPONDER_COST_CENTS } from '../../lib/wire';
import type { CienaSnapshot, LearnCompareModule, OpticalVendor, OpticalVendorProfile } from '../../types';
import { ReachChart, SpeedBars, VENDOR_COLORS } from './CompareCharts';
import { Frame, Photo, SourceLinks } from './shared';

const HARDWARE_LAYERS = ['Silicon', 'Module', 'Shelf', 'Line system', 'Routing'] as const;
const CAPACITIES = [1600, 3200, 6400];

export function CompareModule({
  data,
  vendors,
  profiles,
  ciena,
}: {
  data: LearnCompareModule;
  vendors: OpticalVendor[];
  profiles: OpticalVendorProfile[];
  ciena: CienaSnapshot;
}) {
  const [step, setStep] = useState(0);
  const [km, setKm] = useState(500);
  const [capacity, setCapacity] = useState(3200);

  const name = (id: string) => profiles.find((p) => p.id === id)?.name ?? id;
  const route = (distanceKm: number, capacityGbps: number) =>
    compareWire(vendors, {
      distanceKm,
      capacityGbps,
      protected: false,
      years: 3,
      transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
      fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
    });

  const carry = carryTable(vendors, km);
  const offers = route(km, capacity);
  const maxCost = Math.max(...offers.map((o) => o.monthlyCents), 1);
  const cheapest = offers.filter((o) => o.monthlyCents === offers[0]!.monthlyCents).map((o) => o.vendor.name);
  const namesOf = (ids: string[]) => ids.map(name).join(' and ') || 'nobody';

  const verdict = [
    {
      question: 'Fastest single beam listed',
      answer: namesOf(
        profiles.filter((p) => p.maxGbps === Math.max(...profiles.map((q) => q.maxGbps))).map((p) => p.id),
      ),
      meaning: 'Each company lists its own top figure, so this is a claim, not a race.',
    },
    ...[100, 1000, 2500].map((d) => ({
      question: `Fastest over ${d.toLocaleString('en-US')} km (model)`,
      answer: namesOf(winnersAt(vendors, d)),
      meaning:
        d === 100
          ? 'Over a short hop, the fastest beam wins.'
          : d === 1000
            ? 'Slower beams are needed as the route gets longer.'
            : 'Past 2,000 km the model favors the platform with the longest 800G reach.',
    })),
    {
      question: `Cheapest ${formatRate(3200)} over 500 km (model)`,
      answer: route(500, 3200)
        .filter((o, _i, all) => o.monthlyCents === all[0]!.monthlyCents)
        .map((o) => o.vendor.name)
        .join(' and '),
      meaning: 'The model prices every vendor’s box the same, so only speed and distance change the bill.',
    },
  ];

  const status =
    step === 0
      ? `${namesOf(profiles.filter((p) => p.maxGbps === Math.max(...profiles.map((q) => q.maxGbps))).map((p) => p.id))} list the fastest single beam: ${formatRate(Math.max(...profiles.map((p) => p.maxGbps)))}.`
      : step === 1
        ? `At ${km.toLocaleString('en-US')} km the fastest is ${namesOf(winnersAt(vendors, km))}. The cheapest ${formatRate(capacity)} is ${cheapest.join(' and ')}.`
        : step === 5
          ? 'Ask the same questions of the route you actually have.'
          : `${profiles.length} companies compared.`;

  const art = (
    <>
      {step === 0 && (
        <>
          <SpeedBars profiles={profiles} />
          <p className="learn-key">Longer bar: more data in one beam of light. Source: each company's own product page.</p>
          <ul className="learn-big-list">
            {profiles.map((p) => (
              <li key={p.id}>
                <span className="learn-swatch" style={{ background: VENDOR_COLORS[p.id] }} aria-hidden="true" />
                <strong>{p.name}</strong> {p.platform}: {p.maxNote}
              </li>
            ))}
          </ul>
        </>
      )}

      {step === 1 && (
        <>
          <ReachChart vendors={vendors} km={km} />
          <ul className="learn-legend" aria-label="Chart key">
            {vendors.map((v) => (
              <li key={v.id}><span className="learn-swatch" style={{ background: VENDOR_COLORS[v.id] }} aria-hidden="true" /> <strong>{v.name}</strong> {v.platform}</li>
            ))}
          </ul>
          <div className="learn-control">
            <label className="learn-slider">
              <span>Route length: <strong>{km.toLocaleString('en-US')} km</strong></span>
              <input type="range" min={50} max={4500} step={50} value={km} onChange={(event) => setKm(Number(event.target.value))} aria-label="Route length in kilometers" />
            </label>
            <label className="learn-select">
              <span>Need</span>
              <select value={capacity} onChange={(event) => setCapacity(Number(event.target.value))}>
                {CAPACITIES.map((c) => <option key={c} value={c}>{formatRate(c)}</option>)}
              </select>
            </label>
          </div>
          <table className="learn-table">
            <caption>One beam over {km.toLocaleString('en-US')} km, with no repeater in the middle</caption>
            <thead><tr><th scope="col">Company</th><th scope="col">Platform</th><th scope="col">Fastest it can carry</th></tr></thead>
            <tbody>
              {carry.map((row) => (
                <tr key={row.vendorId}>
                  <td>{row.name}</td><td>{row.platform}</td>
                  <td>{row.gbps ? formatRate(row.gbps) : 'too far in this model'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="learn-table">
            <caption>Monthly cost of {formatRate(capacity)} over {km.toLocaleString('en-US')} km (the site's model)</caption>
            <tbody>
              {offers.map((offer) => (
                <tr key={offer.vendor.id}>
                  <th scope="row">{offer.vendor.name}</th>
                  <td className="learn-bar-cell">
                    <span className="learn-bar" style={{ width: `${(offer.monthlyCents / maxCost) * 100}%`, background: VENDOR_COLORS[offer.vendor.id] }} />
                  </td>
                  <td>{formatCents(offer.monthlyCents)}</td>
                  <td>{offer.wavelengths} × {formatRate(offer.rate.gbps)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="learn-key">Only Ciena, Nokia and Infinera are priced. The site's cost model does not cover Huawei, ZTE or Cisco.</p>
        </>
      )}

      {step === 2 && (
        <div className="learn-cards-dark">
          {profiles.map((p) => (
            <article className="learn-product" key={p.id}>
              <h5><span className="learn-swatch" style={{ background: VENDOR_COLORS[p.id] }} aria-hidden="true" /> {p.name}: {p.platform}</h5>
              <p><span className="learn-tag">Also sells</span> {p.portfolio}</p>
              <p><span className="learn-tag">Record</span> {p.record}</p>
              {p.id === 'ciena' && (
                <ul className="learn-layer-list">
                  {HARDWARE_LAYERS.map((layer) => (
                    <li key={layer}><strong>{layer}:</strong> {ciena.products.filter((q) => q.layer === layer).map((q) => q.name).join(', ')}</li>
                  ))}
                </ul>
              )}
              <p><a href={p.source}>The company's page ↗</a></p>
            </article>
          ))}
        </div>
      )}

      {step === 3 && (
        <div className="learn-cards-dark">
          {profiles.map((p) => (
            <article className="learn-product" key={p.id}>
              <h5><span className="learn-swatch" style={{ background: VENDOR_COLORS[p.id] }} aria-hidden="true" /> {p.name}</h5>
              {(data.software[p.id] ?? []).map((s) => (
                <div key={s.name}>
                  <p><strong>{s.name}.</strong> {s.role}</p>
                  <SourceLinks ids={[s.sourceId]} sources={data.sources} />
                </div>
              ))}
            </article>
          ))}
        </div>
      )}

      {step === 4 && (
        <div className="learn-cards-dark">
          {data.laserInRouter.map((item) => (
            <article className="learn-product" key={item.vendorId}>
              <h5><span className="learn-swatch" style={{ background: VENDOR_COLORS[item.vendorId] }} aria-hidden="true" /> {name(item.vendorId)}: {item.name}</h5>
              <p>{item.text}</p>
              <SourceLinks ids={[item.sourceId]} sources={data.sources} />
            </article>
          ))}
          <p className="learn-key">Infinera, Huawei and ZTE are not shown: this chapter did not collect a sourced version for them.</p>
        </div>
      )}

      {step === 5 && (
        <table className="learn-table">
          <caption>Who is ahead on each question</caption>
          <thead><tr><th scope="col">Question</th><th scope="col">Answer</th><th scope="col">What it means</th></tr></thead>
          <tbody>
            {verdict.map((row) => (
              <tr key={row.question}><td>{row.question}</td><td><strong>{row.answer}</strong></td><td>{row.meaning}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="learn-total" role="status">{status}</p>
    </>
  );

  const readAll = (
    <table className="learn-table learn-static">
      <caption>The modeled rate and reach of the three priced platforms</caption>
      <thead><tr><th scope="col">Company</th><th scope="col">Rate</th><th scope="col">Reach in the model</th></tr></thead>
      <tbody>
        {vendors.flatMap((v) => v.rates.map((r) => (
          <tr key={`${v.id}-${r.gbps}`}><td>{v.name}</td><td>{formatRate(r.gbps)}</td><td>{r.reachKm.toLocaleString('en-US')} km</td></tr>
        )))}
      </tbody>
    </table>
  );

  const figure = (
    <Photo
      src="waveserver-rack.jpg"
      width={900}
      height={1200}
      alt="Three Ciena Waveserver units in a data-center rack below a router, with yellow fiber patch cords"
      caption="One company's boxes in a real rack: Ciena Waveserver units under a router in a data center. Every company in this chapter sells something that fits in a rack like this. Photo: C0pMer, CC BY-SA 4.0,"
      data={data}
      sourceId="photo-waveserver"
    />
  );

  return <Frame data={data} kicker="Chapter 1 · The field" step={step} onStep={setStep} art={art} figure={figure} readAll={readAll} />;
}
