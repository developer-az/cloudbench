import { opticalContenders, opticalReach } from '../lib/arena';
import { kmLabel, rateLabel, sourcesFor } from '../lib/field-act';
import { OPTICAL_DEFAULT, OPTICAL_RATES } from '../lib/optical-restoration';
import { SERVICE_KM } from '../lib/story-price';

const reaches = opticalReach('model').filter((point) => point.vendorId === 'ciena').sort((a, b) => b.gbps - a.gbps);
const farthest = Math.max(...reaches.map(({ km }) => km));
const platform = opticalContenders().find(({ id }) => id === 'ciena')!.platform.split(' · ')[0];
const DRILL_REACH = OPTICAL_RATES.find(({ gbps }) => gbps === OPTICAL_DEFAULT.rate)!.reachKm;
const sources = sourcesFor([...new Set(reaches.flatMap(({ sourceIds }) => sourceIds))]);

/** One platform, four speeds: the whole idea is that the bars get longer as the numbers get smaller. */
export function DistanceStep() {
  const service = reaches.find(({ gbps }) => gbps === OPTICAL_DEFAULT.rate);
  return (
    <figure className="reach-step signal-instrument">
      <figcaption>
        <h2>How far one color of light can go</h2>
        <p>Planning estimates for {platform}, Ciena’s optics</p>
      </figcaption>
      <ol>
        {reaches.map(({ gbps, km }) => (
          <li key={gbps} data-service={gbps === OPTICAL_DEFAULT.rate || undefined}>
            <strong>{rateLabel(gbps)}</strong>
            <span className="reach-step-track" aria-hidden="true"><i style={{ width: `${(km / farthest) * 100}%` }} /></span>
            <span>{kmLabel(km)}</span>
          </li>
        ))}
      </ol>
      {service && <p>Our service needs {rateLabel(service.gbps)} over {SERVICE_KM} km, from Ashburn to Columbia, so it fits easily. The practice network in the next step sets a stricter limit of {DRILL_REACH} km.</p>}
      <p className="reach-step-source">
        Modeled, not measured. {sources.map((source) => (
          <a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
        ))}
      </p>
    </figure>
  );
}
