import { useState } from 'react';
import {
  act,
  candidates,
  chooseRoute,
  commonFree,
  fitsAt,
  initialState,
  longestRun,
  nodeName,
  workflow,
  type Action,
  type SimState,
} from '../../lib/rwa';
import { ratesFor } from '../../lib/compare';
import type { LearnLightModule, OpticalVendor } from '../../types';
import { Frame, Switch } from './shared';
import { Spectrum, SpectrumKey } from './Spectrum';
import { PathLegend, Topology } from './Topology';

const rateWords = (gbps: number) => (gbps >= 1000 ? `${Number((gbps / 1000).toFixed(2))} Tb/s` : `${gbps} Gb/s`);

export function LightModule({ data, vendors }: { data: LearnLightModule; vendors: OpticalVendor[] }) {
  const { network: start } = data;
  const [vendorId, setVendorId] = useState('ciena');
  const vendor = vendors.find((item) => item.id === vendorId) ?? vendors[0]!;
  const rates = ratesFor(vendor, data.slotsByGbps);
  const [step, setStep] = useState(0);
  const [state, setState] = useState<SimState>(() => initialState(start));
  const [from, setFrom] = useState('ASH');
  const [to, setTo] = useState('COL');
  const [gbps, setGbps] = useState(1600);
  const [picked, setPicked] = useState<string | null>(null);

  const { network, lightpaths } = state;
  const send = (action: Action) => setState((current) => act(current, action, rates));
  const rate = rates.find((item) => item.gbps === gbps) ?? rates[0]!;
  const changeVendor = (id: string) => {
    const next = vendors.find((item) => item.id === id)!;
    setVendorId(id);
    setState(initialState(start));
    setPicked(null);
    setGbps(Math.max(...next.rates.map((r) => r.gbps)));
  };
  const options = candidates(network, from, to, rates, gbps).sort((a, b) => a.km - b.km);
  const best = chooseRoute(network, from, to, rate);
  const chosenKey = picked && options.some((o) => o.path.join(',') === picked) ? picked : (best?.path.join(',') ?? options[0]?.path.join(',') ?? '');
  const shown = options.find((o) => o.path.join(',') === chosenKey);
  const last = lightpaths[lightpaths.length - 1];
  const free = shown ? commonFree(network, shown.path) : [];
  const prospective = shown ? fitsAt(network, shown.path, rate) : null;
  const place =
    last && shown && last.path.join(',') === shown.path.join(',')
      ? { start: last.start, width: last.width }
      : prospective !== null
        ? { start: prospective, width: rate.slots }
        : null;
  const tasks = last ? workflow(network, last) : [];

  const controls = (
    <div className="learn-control">
      {[
        { label: 'From', value: from, set: setFrom },
        { label: 'To', value: to, set: setTo },
      ].map((field) => (
        <label className="learn-select" key={field.label}>
          <span>{field.label}</span>
          <select value={field.value} onChange={(event) => { field.set(event.target.value); setPicked(null); }}>
            {network.nodes.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
          </select>
        </label>
      ))}
      <label className="learn-select">
        <span>Rate</span>
        <select value={gbps} onChange={(event) => { setGbps(Number(event.target.value)); setPicked(null); }}>
          {rates.map((item) => <option key={item.gbps} value={item.gbps}>{rateWords(item.gbps)}</option>)}
        </select>
      </label>
    </div>
  );

  const status =
    state.message ||
    (step === 0
      ? `${network.nodes.length} sites, ${network.spans.length} spans, ${network.slotCount} slots on each.`
      : step === 1
        ? `${options.length} routes from ${nodeName(network, from)} to ${nodeName(network, to)}. At ${rateWords(gbps)}, ${options.filter((o) => fitsAt(network, o.path, rate) !== null).length} of them work.`
        : 'Press “Light it” to let the controller choose.');

  const art = (
    <>
      <Topology network={network} lightpaths={lightpaths} focus={step > 0 && shown ? shown.path : []} />
      <PathLegend lightpaths={lightpaths} network={network} />

      <Switch
        id="light-vendor-label"
        label="Whose equipment?"
        value={vendorId}
        options={vendors.map((item) => ({ value: item.id, label: `${item.name} ${item.platform}` }))}
        onChange={changeVendor}
      />
      <p className="learn-key">Rates and reach are that company's published figures, modeled. Try the same route with another maker.</p>

      {step === 0 && (
        <>
          <Spectrum network={network} path={network.spans.map((s) => s.id)} lightpaths={lightpaths} common={false} />
          <SpectrumKey />
        </>
      )}

      {step >= 1 && step <= 2 && controls}

      {step === 1 && (
        <table className="learn-table">
          <caption>Routes from {nodeName(network, from)} to {nodeName(network, to)}, shortest first</caption>
          <thead>
            <tr><th scope="col">Route</th><th scope="col">Length</th><th scope="col">Distance allows</th><th scope="col">At {rateWords(gbps)}</th></tr>
          </thead>
          <tbody>
            {options.map((option) => {
              const at = fitsAt(network, option.path, rate);
              const key = option.path.join(',');
              return (
                <tr key={key} className={key === chosenKey ? 'is-picked' : undefined}>
                  <td>
                    <button type="button" aria-pressed={key === chosenKey} onClick={() => setPicked(key)}>
                      {option.path.join(' + ')}
                    </button>
                  </td>
                  <td>{option.km} km</td>
                  <td>{option.reachRate ? rateWords(option.reachRate.gbps) : 'nothing'}</td>
                  <td>
                    {at !== null
                      ? `fits, slots ${at} to ${at + rate.slots - 1}`
                      : option.km > rate.reachKm
                        ? `too far (reach ${rate.reachKm} km)`
                        : 'no shared gap'}
                  </td>
                </tr>
              );
            })}
            {options.length === 0 && <tr><td colSpan={4}>No route between these sites.</td></tr>}
          </tbody>
        </table>
      )}

      {step === 2 && shown && (
        <>
          <p className="learn-pick">Route {shown.path.join(' + ')}: the longest gap free on every span is <strong>{longestRun(free)} slots</strong>. {rateWords(gbps)} needs <strong>{rate.slots}</strong>.</p>
          <Spectrum network={network} path={shown.path} lightpaths={lightpaths} place={place} />
          <SpectrumKey />
          <div className="learn-control">
            <button type="button" className="learn-try" onClick={() => send({ type: 'provision', request: { id: `P${lightpaths.length + 1}`, from, to, gbps } })}>
              Light it
            </button>
            <button type="button" className="learn-try" onClick={() => { setState(initialState(start)); setPicked(null); }}>Reset</button>
          </div>
        </>
      )}

      {step === 3 && (
        last ? (
          <ol className="learn-ranked" aria-label={`Tasks to light ${last.id}`}>
            {tasks.map((task) => (
              <li key={task.node}><strong>{task.node} ({task.role}):</strong> {task.task}</li>
            ))}
          </ol>
        ) : (
          <p className="learn-pick">Nothing is lit yet. In the previous step, press “Light it”, then come back.</p>
        )
      )}

      <p className="learn-total" role="status">{status}</p>
    </>
  );

  const readAll = (
    <table className="learn-table learn-static">
      <caption>The rates in this model</caption>
      <thead><tr><th scope="col">{vendor.name} rate</th><th scope="col">Reach</th><th scope="col">Slots of 50 GHz</th></tr></thead>
      <tbody>
        {rates.map((item) => <tr key={item.gbps}><td>{rateWords(item.gbps)}</td><td>{item.reachKm.toLocaleString('en-US')} km</td><td>{item.slots}</td></tr>)}
      </tbody>
    </table>
  );

  return <Frame data={data} kicker="Chapter 4 · Orchestration" step={step} onStep={setStep} art={art} readAll={readAll} />;
}
