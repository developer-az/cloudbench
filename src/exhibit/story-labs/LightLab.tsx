import { useState } from 'react';
import lightRaw from '../../data/learn-light.json';
import { Spectrum, SpectrumKey, SpectrumStats } from '../../charts/Spectrum';
import { PathLegend, Topology } from '../../charts/Topology';
import {
  act,
  candidates,
  fitsAt,
  initialState,
  nodeName,
  workflow,
  type SimState,
} from '../../lib/rwa';
import type { LearnLightModule } from '../../types';
import type { AtlasViewRequest } from '../router';
import { hoverOpen } from '../hoverIntent';
import { LabHead, LabStatus, rateWords, Seg, SourceLine } from './shared';

const data = lightRaw as unknown as LearnLightModule;
const start = data.network;
const rates = data.rates;

/** Pick two sites, a rate and a route, then light it and watch the shared spectrum fill. */
export function LightLab({ onOpenAtlas }: { onOpenAtlas?: (target: string, view?: AtlasViewRequest) => void }) {
  const [state, setState] = useState<SimState>(() => initialState(start));
  const [from, setFrom] = useState('ASH');
  const [to, setTo] = useState('COL');
  const [gbps, setGbps] = useState(1600);
  const [picked, setPicked] = useState<string | null>(null);

  const { network, lightpaths } = state;
  const rate = rates.find((item) => item.gbps === gbps) ?? rates[0]!;
  const options = candidates(network, from, to, rates, gbps).sort((a, b) => a.km - b.km);
  const firstWorking = options.find((option) => fitsAt(network, option.path, rate) !== null);
  const chosenKey =
    picked && options.some((option) => option.path.join(',') === picked)
      ? picked
      : (firstWorking ?? options[0])?.path.join(',') ?? '';
  const shown = options.find((option) => option.path.join(',') === chosenKey);
  const at = shown ? fitsAt(network, shown.path, rate) : null;
  const last = lightpaths[lightpaths.length - 1];
  const tasks = last ? workflow(network, last) : [];
  // Right after lighting, the outline stays on what was lit; after any other change it shows where the next one would go.
  const justLit = Boolean(last && shown && state.message.startsWith('Lit ') && last.path.join(',') === shown.path.join(','));
  const place = justLit && last ? { start: last.start, width: last.width } : at !== null ? { start: at, width: rate.slots } : null;
  const touch = () => setState((current) => (current.message ? { ...current, message: '' } : current));

  const lightIt = () => {
    if (!shown || at === null) return;
    // Every span off the chosen route is avoided, so the controller can only use this route.
    const avoid = network.spans.map((span) => span.id).filter((id) => !shown.path.includes(id));
    setState((current) =>
      act(current, { type: 'provision', request: { id: `P${current.lightpaths.length + 1}`, from, to, gbps, avoid } }, rates),
    );
  };

  const reset = () => {
    setState(initialState(start));
    setPicked(null);
  };

  const status =
    state.message ||
    (from === to
      ? 'Pick two different sites.'
      : `${options.length} routes from ${nodeName(network, from)} to ${nodeName(network, to)}; ${options.filter((option) => fitsAt(network, option.path, rate) !== null).length} can carry ${rateWords(gbps)}.`);

  return (
    <div className="lab lab--light">
      <LabHead
        name="Wavelength allocator"
        madeUp="Chesapeake Wave, its four sites, spans and existing traffic are invented. The rate and reach steps are the modelled WaveLogic 6 table."
      />

      <div className="lab-controls">
        {[
          { label: 'From', value: from, set: setFrom },
          { label: 'To', value: to, set: setTo },
        ].map((field) => (
          <label className="lab-field lab-select" key={field.label}>
            <span className="lab-label">{field.label}</span>
            <select
              value={field.value}
              onChange={(event) => {
                field.set(event.target.value);
                setPicked(null);
                touch();
              }}
            >
              {network.nodes.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <Seg
          label="Rate"
          value={gbps}
          options={rates.map((item) => ({ value: item.gbps, label: rateWords(item.gbps) }))}
          onChange={(next) => {
            setGbps(next);
            setPicked(null);
            touch();
          }}
        />
      </div>

      <div className="lab-split">
        <div className="lab-art">
          <Topology network={network} lightpaths={lightpaths} focus={shown ? shown.path : []} label="Chesapeake Wave mesh" />
          <PathLegend lightpaths={lightpaths} network={network} />
        </div>
        <div className="lab-copy-col">
          <table className="lab-table lab-table--routes">
            <caption>
              Routes, shortest first. At {rateWords(gbps)} one beam reaches {rate.reachKm.toLocaleString('en-US')} km.
            </caption>
            <thead>
              <tr>
                <th scope="col">Route</th>
                <th scope="col">Length</th>
                <th scope="col">Fit at {rateWords(gbps)}</th>
              </tr>
            </thead>
            <tbody>
              {options.map((option) => {
                const key = option.path.join(',');
                const fit = fitsAt(network, option.path, rate);
                return (
                  <tr key={key} className={key === chosenKey ? 'is-picked' : undefined}>
                    <td>
                      <button type="button" className="lab-cell-btn" aria-pressed={key === chosenKey} onClick={() => {
                          setPicked(key);
                          touch();
                        }}
                        {...hoverOpen(() => {
                          setPicked(key);
                          touch();
                        })}>
                        {option.path.join(' + ')}
                      </button>
                    </td>
                    <td className="lab-num">{option.km} km</td>
                    <td>
                      {fit !== null ? (
                        <span className="lab-fit is-ok">
                          slots {fit}–{fit + rate.slots - 1}
                        </span>
                      ) : option.km > rate.reachKm ? (
                        <span className="lab-fit is-bad">too far</span>
                      ) : (
                        <span className="lab-fit is-bad">no shared gap</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {options.length === 0 ? (
                <tr>
                  <td colSpan={3}>No route between these sites.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
          <div className="lab-actions">
            <button type="button" className="lab-btn lab-btn--primary" disabled={!shown || at === null} onClick={lightIt}>
              Light {rateWords(gbps)} on this route
            </button>
            <button type="button" className="lab-btn" disabled={lightpaths.length === 0} onClick={reset}>
              Reset
            </button>
          </div>
        </div>
      </div>

      {shown ? (
        <div className="lab-block lab-spectrum">
          <div className="lab-block-head">
            <p className="lab-kicker">Spectrum on {shown.path.join(' + ')}</p>
            <SpectrumStats network={network} path={shown.path} rateSlots={rate.slots} />
          </div>
          <div className="lab-scroll">
            <Spectrum network={network} path={shown.path} lightpaths={lightpaths} place={place} />
          </div>
          <SpectrumKey />
        </div>
      ) : null}

      {last ? (
        <ol className="lab-tasks" aria-label={`What the controller does to light ${last.id}`}>
          {tasks.map((task) => (
            <li key={task.node}>
              <span className="lab-label">
                {task.node} · {task.role}
              </span>{' '}
              {task.task}
            </li>
          ))}
        </ol>
      ) : null}

      <div className="lab-foot">
        <SourceLine ids={['itu-g694', 'wavelogic-family']} sources={data.sources} />
        {onOpenAtlas ? (
          <button type="button" className="lab-link" onClick={() => onOpenAtlas('', 'midatlantic')}>
            See the real Ashburn and Columbia sites in the Atlas
          </button>
        ) : null}
      </div>
      <LabStatus>{status}</LabStatus>
    </div>
  );
}
