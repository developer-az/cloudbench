import { OPTICAL_DEFAULT } from '../lib/optical-restoration';
import { BACKUP_KM, SERVICE_KM, storyPrice, STORY_YEARS } from '../lib/story-price';
import { DEFAULT_FIBER_PER_KM_CENTS, DEFAULT_TRANSPONDER_COST_CENTS } from '../lib/wire';
import { ExhibitLink } from './nav';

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

/** The last step prices the link the reader has just run, with and without the backup they compared. */
export function CostStep() {
  return (
    <>
      <figure className="price-step signal-instrument">
        <figcaption>
          <h2>Ashburn to Columbia at {OPTICAL_DEFAULT.rate} Gb/s</h2>
          <p>Modeled price per month</p>
        </figcaption>
        <ul>
          {PLANS.map((plan) => (
            <li key={plan.name}>
              <h3>{plan.name}</h3>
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
        <p>
          The backup adds {usd(spare.monthlyCents)} a month, more than twice the price of the link it protects, because
          its path is almost five times as long. In return, a full-speed path is ready when the working fiber is cut.
        </p>
      </figure>
      <aside className="price-notes" aria-labelledby="price-notes-title">
        <h2 id="price-notes-title">What this price covers</h2>
        <ul>
          <li>It is a model, not a quote. Real prices are negotiated.</li>
          <li>
            Each path is charged one equipment unit at {usd(DEFAULT_TRANSPONDER_COST_CENTS)}, spread over {STORY_YEARS} years, and
            fiber at {usd(DEFAULT_FIBER_PER_KM_CENTS)} per km a month. Both prices are assumptions. The model counts one unit
            per path, though a real link has equipment at both ends.
          </li>
          <li>The backup is priced as a second link over its own path. Installation, power and staff are left out.</li>
          <li>
            It always prices the {OPTICAL_DEFAULT.rate} Gb/s service with an open detour, even if you changed the drill’s settings.
          </li>
          <li>Without a backup, the detour after a cut may cost extra. This model does not price that.</li>
        </ul>
        <p>
          <ExhibitLink hash="#model">Change the prices in the fiber tool</ExhibitLink>
          <ExhibitLink hash="#cost">See an app’s cloud bill</ExhibitLink>
        </p>
      </aside>
    </>
  );
}
