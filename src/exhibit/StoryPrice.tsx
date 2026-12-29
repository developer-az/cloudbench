import { OPTICAL_DEFAULT } from '../lib/optical-restoration';
import { BACKUP_KM, SERVICE_KM, storyPrice, STORY_YEARS } from '../lib/story-price';
import { DEFAULT_FIBER_PER_KM_CENTS, DEFAULT_TRANSPONDER_COST_CENTS } from '../lib/wire';

const { link, spare, withBackupCents } = storyPrice();
const usd = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;

const PLANS = [
  { name: 'The link on its own', total: link.monthlyCents, parts: [link] },
  { name: 'The link with its backup', total: withBackupCents, parts: [link, spare] },
];
const PATHS = [
  { name: 'Working path', km: SERVICE_KM, ...link },
  { name: 'Backup path', km: BACKUP_KM, ...spare },
];

/** The price of the link from the story, above the separate example the calculator opens with. */
export function StoryPrice() {
  return (
    <>
      <figure className="price-step signal-instrument" id="link-price">
        <figcaption>
          <h3>The story’s link: Ashburn to Columbia at {OPTICAL_DEFAULT.rate} Gb/s</h3>
          <p>Modeled price per month</p>
        </figcaption>
        <div className="price-step-body">
          <ul>
            {PLANS.map((plan) => (
              <li key={plan.name}>
                <h4>{plan.name}</h4>
                <strong>{usd(plan.total)}<small> a month</small></strong>
                <div className="price-step-bar" aria-hidden="true">
                  {plan.parts.map((part, index) => (
                    <span key={index} data-backup={index > 0 || undefined} style={{ width: `${(part.monthlyCents / withBackupCents) * 100}%` }} />
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <table>
            <thead>
              <tr><th scope="col">Path</th><th scope="col">Equipment</th><th scope="col">Fiber</th><th scope="col">Total</th></tr>
            </thead>
            <tbody>
              {PATHS.map((path, index) => (
                <tr key={path.name}>
                  <th scope="row"><i data-backup={index > 0 || undefined} aria-hidden="true" />{path.name} <span>{path.km} km</span></th>
                  <td>{usd(path.monthlyCapexCents)}</td><td>{usd(path.monthlyFiberCents)}</td><td>{usd(path.monthlyCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          This is a model, not a quote, for the drill’s default settings. Each path is charged one equipment unit at {usd(DEFAULT_TRANSPONDER_COST_CENTS)}, spread
          over {STORY_YEARS} years, and fiber at {usd(DEFAULT_FIBER_PER_KM_CENTS)} per km a month. The backup is priced as a second
          link over its own, longer path. Without a backup, a detour after a cut may cost extra, which this model does not price.
        </p>
      </figure>
      <p className="price-next">
        <strong>The calculator below is a different example.</strong> It adds a small app’s cloud bill to a private fiber
        link that is longer and carries more: 500 km at 3,200 Gb/s, with no backup.
      </p>
    </>
  );
}
