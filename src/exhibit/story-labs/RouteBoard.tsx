import { OPTICAL_RATES, type OpticalInputs, type RouteRow } from '../../lib/optical-restoration';

const VERDICT: Record<RouteRow['state'], string> = {
  carrying: 'Carrying traffic', held: 'Backup held', cut: 'Cut', pick: 'Controller’s pick', fits: 'Would work', slower: 'Slower rate only', rejected: 'Won’t work',
};
const SIGN: Record<RouteRow['state'], string> = { carrying: '●', held: '◐', cut: '×', pick: '→', fits: '○', slower: '○', rejected: '–' };
const SCALE_KM = 600;

/** The operator's view: every route between the two cities, its two limits, and what it can do right now. */
export function RouteBoard({ rows, rate, selected, onSelect }: {
  rows: RouteRow[];
  rate: OpticalInputs['rate'];
  selected?: string;
  onSelect: (key: string) => void;
}) {
  const { reachKm, slots } = OPTICAL_RATES.find((option) => option.gbps === rate)!;
  return (
    <section className="route-board" aria-labelledby="route-board-title">
      <header>
        <h3 id="route-board-title">Which route can carry it?</h3>
        <p>A route works when it is uncut, within {reachKm} km, and has {slots} free slots side by side on every span. Select one to find it on the drawings below.</p>
      </header>
      <ul>
        {rows.map((row) => {
          const short = row.km <= reachKm;
          return (
            <li key={row.key} data-state={row.state}>
              <button type="button" aria-pressed={selected === row.key} onClick={() => onSelect(row.key)}>
                <span className="route-name"><strong>{row.name}</strong><span>{row.path.join(' + ')}</span></span>
                <span className="route-verdict"><i aria-hidden="true">{SIGN[row.state]}</i> {VERDICT[row.state]}</span>
                <span className="route-gauge">
                  <span>{row.km} km <small>{short ? `within ${reachKm}` : `over ${reachKm}`}</small></span>
                  <span className="route-reach" data-over={!short || undefined} aria-hidden="true">
                    <i style={{ width: `${Math.min(100, row.km / SCALE_KM * 100)}%` }} /><b style={{ left: `${reachKm / SCALE_KM * 100}%` }} />
                  </span>
                </span>
                <span className="route-gauge">
                  <span>{row.state === 'cut' ? 'No slots while cut'
                    : row.state === 'carrying' || row.state === 'held' ? `Slots ${row.place!.start}–${row.place!.start + row.place!.width - 1} in use by this service`
                      : <>{row.longestGap} free side by side <small>needs {slots}</small></>}</span>
                  <span className="route-slots" aria-hidden="true">
                    {row.free.map((free, slot) => {
                      const ours = row.place && slot >= row.place.start && slot < row.place.start + row.place.width;
                      return <i key={slot} data-slot={row.state === 'cut' ? 'cut' : ours ? (row.state === 'carrying' ? 'live' : 'ours') : free ? 'free' : 'busy'} />;
                    })}
                  </span>
                </span>
                <span className="route-reason">{row.reason}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="route-key" aria-hidden="true">
        <span><i data-slot="live" /> carrying</span><span><i data-slot="ours" /> held or would be used</span>
        <span><i data-slot="free" /> free on every span</span><span><i data-slot="busy" /> in use</span><span><b /> {reachKm} km limit</span>
      </p>
    </section>
  );
}
