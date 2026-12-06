import { useEffect, useMemo, useRef, useState } from 'react';
import { alarmsFor, correlate, sharedRisk } from '../../lib/alarms';
import {
  gridCell,
  outcomeFor,
  rankRisks,
  riskBand,
  riskScore,
  timeline,
  type Level,
  type StepId,
} from '../../lib/incident';
import { act, initialState, nodeName, type Action, type Network, type RateOption, type SimState } from '../../lib/rwa';
import type { LearnIncidentModule } from '../../types';
import { Frame, Photo, Switch } from './shared';
import { Spectrum, SpectrumKey } from './Spectrum';
import { PathLegend, Topology } from './Topology';

const LEVELS: Level[] = [1, 2, 3];
const LEVEL_WORDS: Record<Level, string> = { 1: '1 (low)', 2: '2 (medium)', 3: '3 (high)' };
const rateWords = (gbps: number) => (gbps >= 1000 ? `${Number((gbps / 1000).toFixed(2))} Tb/s` : `${gbps} Gb/s`);

type Route = 'shared' | 'diverse';

/** Two customers' wavelengths between Ashburn and Columbia, sharing a span or on different ones. */
function lit(network: Network, rates: RateOption[], route: Route): SimState {
  let state = initialState(network);
  state = act(state, { type: 'provision', request: { id: 'P1', from: 'ASH', to: 'COL', gbps: 1600 } }, rates);
  const second = { id: 'P2', from: 'ASH', to: 'COL', gbps: 800 };
  return act(state, { type: 'provision', request: route === 'diverse' ? { ...second, avoid: ['L1'] } : second }, rates);
}

export function IncidentModule({ data, network, rates }: { data: LearnIncidentModule; network: Network; rates: RateOption[] }) {
  const { runbook, risks, background } = data;
  const [step, setStep] = useState(0);
  const [route, setRoute] = useState<Route>('shared');
  const [state, setState] = useState<SimState>(() => lit(network, rates, 'shared'));
  const [grouped, setGrouped] = useState(false);
  const [picks, setPicks] = useState<Partial<Record<StepId, string>>>({});
  const [levels, setLevels] = useState(() => Object.fromEntries(risks.map((r) => [r.id, { likelihood: r.likelihood, impact: r.impact }])));
  const [needFocus, setNeedFocus] = useState(false);
  const messageRef = useRef<HTMLParagraphElement>(null);

  const send = (...actions: Action[]) => setState((current) => actions.reduce((s, a) => act(s, a, rates), current));
  const reset = (next: Route) => {
    setRoute(next);
    setState(lit(network, rates, next));
  };

  useEffect(() => {
    if (needFocus) {
      messageRef.current?.focus();
      setNeedFocus(false);
    }
  }, [needFocus, state]);

  const { lightpaths, proposals, log } = state;
  const cut = state.network.spans.find((span) => !span.up)?.id;
  const alarms = useMemo(() => (cut ? alarmsFor(state.network, lightpaths, cut, background) : alarmsFor(state.network, [], 'L1', background).filter((a) => a.kind === 'amp-low')), [cut, state.network, lightpaths, background]);
  const correlation = cut ? correlate(alarms, state.network, lightpaths, cut) : null;
  const shared = sharedRisk(lightpaths.filter((lp) => lp.state === 'up' || !cut));
  const live = risks.map((risk) => ({ ...risk, ...levels[risk.id]! }));
  const ranked = rankRisks(live);
  const down = lightpaths.filter((lp) => lp.state === 'down');
  const runbookStep = step >= 1 && step <= 4 ? runbook[step - 1]! : null;
  const pickedId = runbookStep ? picks[runbookStep.id] : undefined;
  const picked = runbookStep && pickedId ? outcomeFor(runbook, runbookStep.id, pickedId) : null;
  const lines = timeline(runbook, picks);

  const decide = (action: Action) => {
    send(action);
    setNeedFocus(true);
  };

  const status =
    step === 0
      ? shared.length > 0
        ? `${shared[0]!.ids.join(' and ')} both ride ${shared[0]!.spanId}. One cut there takes both down.`
        : 'No span carries both wavelengths. One cut takes down at most one.'
      : step === 5
        ? `${ranked[0]!.name} is first, with a score of ${riskScore(ranked[0]!)}.`
        : picked
          ? picked.outcome
          : state.message || 'Make a choice to see what happens.';

  const art = (
    <>
      <Topology network={state.network} lightpaths={lightpaths} label="The mesh after the last change" />
      <PathLegend lightpaths={lightpaths} network={state.network} />

      {step === 0 && (
        <Switch
          id="incident-route-label"
          label="Where does P2 run?"
          value={route}
          options={[{ value: 'shared', label: 'Same span as P1' }, { value: 'diverse', label: 'A different route' }]}
          onChange={reset}
        />
      )}

      {step === 1 && (
        <>
          <div className="learn-control">
            <button type="button" className="learn-try" disabled={Boolean(cut)} onClick={() => send({ type: 'fail', spanId: 'L1' }, { type: 'detect' })}>
              Cut span L1
            </button>
            <button type="button" className="learn-try" disabled={!cut} onClick={() => send({ type: 'repair', spanId: 'L1' })}>
              Repair it
            </button>
            <Switch
              id="incident-group-label"
              label="Show alarms"
              value={grouped ? 'grouped' : 'raw'}
              options={[{ value: 'raw', label: 'All of them' }, { value: 'grouped', label: 'Grouped by cause' }]}
              onChange={(next) => setGrouped(next === 'grouped')}
            />
          </div>
          {correlation && grouped ? (
            <div className="learn-alarms">
              <p className="learn-cause"><strong>1 root cause:</strong> {correlation.root.text}.</p>
              <p className="learn-pick">It explains {correlation.explained.length} of the {alarms.length} alarms.</p>
              {correlation.unexplained.length > 0 && (
                <>
                  <p className="learn-pick">Not explained by the cut, so it stays on its own:</p>
                  <ul className="learn-alarm-list">
                    {correlation.unexplained.map((a) => <li key={a.id}><strong>{a.severity}</strong> · {nodeName(state.network, a.node)}: {a.text}</li>)}
                  </ul>
                </>
              )}
            </div>
          ) : (
            <ul className="learn-alarm-list" aria-label={`${alarms.length} open alarms`}>
              {alarms.map((a) => <li key={a.id}><strong>{a.severity}</strong> · {nodeName(state.network, a.node)}: {a.text}</li>)}
            </ul>
          )}
        </>
      )}

      {step === 2 && (
        <>
          {!cut && <p className="learn-pick">No span is cut. In the previous step, press “Cut span L1”, then come back.</p>}
          {cut && down.length === 0 && proposals.length === 0 && <p className="learn-pick">Every lightpath is running again.</p>}
          {cut && down.length > 0 && proposals.length === 0 && (
            <p className="learn-error"><strong>Nothing to suggest.</strong> No other route has both the reach and a free gap of spectrum for {down.map((l) => l.id).join(', ')}, or you rejected the suggestion.</p>
          )}
          {proposals.map((proposal) => (
            <article className="learn-proposal" key={proposal.lightpathId}>
              <h4>
                {proposal.lightpathId}: {rateWords(proposal.from.gbps)} → {rateWords(proposal.chosen.fit.rate.gbps)} over {proposal.chosen.path.join(' + ')} ({proposal.chosen.km} km)
              </h4>
              {proposal.warnings.map((warning) => <p className="learn-error" key={warning}><strong>Note.</strong> {warning}</p>)}
              <Spectrum network={state.network} path={proposal.chosen.path} lightpaths={lightpaths} place={{ start: proposal.chosen.fit.start, width: proposal.chosen.fit.rate.slots }} />
              <table className="learn-table">
                <caption>Every other route the software considered</caption>
                <thead><tr><th scope="col">Route</th><th scope="col">Length</th><th scope="col">Best it can carry</th><th scope="col">Why</th></tr></thead>
                <tbody>
                  {proposal.options.map((o) => (
                    <tr key={o.path.join()} className={o === proposal.chosen ? 'is-picked' : undefined}>
                      <td>{o.path.join(' + ')}{o === proposal.chosen ? ' (suggested)' : ''}</td>
                      <td>{o.km} km</td>
                      <td>{o.fit ? rateWords(o.fit.rate.gbps) : 'nothing'}</td>
                      <td>{o.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="learn-control">
                <button type="button" className="learn-try" onClick={() => decide({ type: 'approve', lightpathId: proposal.lightpathId })}>Approve</button>
                <button type="button" className="learn-try" onClick={() => decide({ type: 'reject', lightpathId: proposal.lightpathId })}>Reject</button>
              </div>
            </article>
          ))}
          {proposals.length > 0 && <SpectrumKey />}
        </>
      )}

      {runbookStep && (
        <fieldset className="learn-choices">
          <legend>{runbookStep.prompt}</legend>
          {runbookStep.choices.map((choice) => (
            <label className="learn-check" key={choice.id}>
              <input
                type="radio"
                name={`incident-${runbookStep.id}`}
                checked={pickedId === choice.id}
                onChange={() => setPicks({ ...picks, [runbookStep.id]: choice.id })}
              />
              {choice.label}
            </label>
          ))}
        </fieldset>
      )}

      {step === 5 && (
        <>
          <div className="learn-risks">
            {live.map((risk) => (
              <div className="learn-control" key={risk.id}>
                <span>{risk.name}</span>
                {(['likelihood', 'impact'] as const).map((field) => (
                  <label className="learn-select" key={field}>
                    <span>{field === 'likelihood' ? 'Likelihood' : 'Impact'}</span>
                    <select
                      value={risk[field]}
                      aria-label={`${risk.name}: ${field}`}
                      onChange={(event) => setLevels({ ...levels, [risk.id]: { ...levels[risk.id]!, [field]: Number(event.target.value) as Level } })}
                    >
                      {LEVELS.map((level) => <option key={level} value={level}>{LEVEL_WORDS[level]}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            ))}
          </div>
          <table className="learn-table">
            <caption>Risk grid</caption>
            <thead>
              <tr><th scope="col">Impact \ Likelihood</th>{LEVELS.map((l) => <th scope="col" key={l}>Likelihood {l}</th>)}</tr>
            </thead>
            <tbody>
              {[...LEVELS].reverse().map((impact) => (
                <tr key={impact}>
                  <th scope="row">Impact {impact}</th>
                  {LEVELS.map((likelihood) => (
                    <td key={likelihood}>{gridCell(live, likelihood, impact).map((r) => r.name).join('; ') || '–'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="learn-pick">Fix in this order:</p>
          <ol className="learn-ranked">
            {ranked.map((risk) => <li key={risk.id}>{risk.name}: score {riskScore(risk)}, {riskBand(riskScore(risk))}</li>)}
          </ol>
        </>
      )}

      {step >= 2 && step <= 4 && log.length > 0 && (
        <>
          <p className="learn-pick">Record of changes:</p>
          <ol className="learn-ranked" aria-label="Record of changes">
            {log.map((entry) => <li key={entry.step}><strong>{entry.actor === 'you' ? 'You' : 'Software'}:</strong> {entry.text}</li>)}
          </ol>
        </>
      )}

      {lines.length > 0 && step >= 3 && (
        <>
          <p className="learn-pick">Your runbook so far:</p>
          <ol className="learn-ranked">{lines.map((line) => <li key={line}>{line.replace(/^\d+\. /, '')}</li>)}</ol>
        </>
      )}

      <p className="learn-total" role="status" tabIndex={-1} ref={messageRef}>{status}</p>
    </>
  );

  const readAll = (
    <>
      {runbook.map((item) => (
        <table className="learn-table learn-static" key={item.id}>
          <caption>{item.prompt} ({item.id})</caption>
          <thead><tr><th scope="col">Choice</th><th scope="col">Kind</th><th scope="col">What happens</th></tr></thead>
          <tbody>
            {item.choices.map((choice) => (
              <tr key={choice.id}><td>{choice.label}</td><td>{choice.quality}</td><td>{choice.outcome}</td></tr>
            ))}
          </tbody>
        </table>
      ))}
      <table className="learn-table learn-static">
        <caption>The five risks, ranked</caption>
        <thead><tr><th scope="col">Risk</th><th scope="col">Likelihood</th><th scope="col">Impact</th><th scope="col">Score</th><th scope="col">Band</th></tr></thead>
        <tbody>
          {rankRisks(risks).map((r) => (
            <tr key={r.id}><td>{r.name}</td><td>{r.likelihood}</td><td>{r.impact}</td><td>{riskScore(r)}</td><td>{riskBand(riskScore(r))}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );

  const figure = (
    <Photo
      src="aerial-fibre-pole.jpg"
      width={640}
      height={790}
      alt="A concrete utility pole with black fiber cable coiled on it near the top, a closure box, and wires running off in several directions"
      caption="Fiber on a utility pole: a span like this is exposed to anything that hits a pole or digs near it. Photo: RAIL P, CC0,"
      data={data}
      sourceId="photo-aerial"
    />
  );

  return <Frame data={data} kicker="Chapter 5 · Assurance" step={step} onStep={setStep} art={art} figure={figure} readAll={readAll} />;
}
