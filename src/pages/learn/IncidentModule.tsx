import { useState } from 'react';
import {
  blastRadius,
  gridCell,
  outcomeFor,
  rankRisks,
  riskBand,
  riskScore,
  timeline,
  type Level,
  type StepId,
} from '../../lib/incident';
import type { LearnIncidentModule } from '../../types';
import { Frame, Switch } from './shared';

const LEVELS: Level[] = [1, 2, 3];
const LEVEL_WORDS: Record<Level, string> = { 1: '1 (low)', 2: '2 (medium)', 3: '3 (high)' };

export function IncidentModule({ data }: { data: LearnIncidentModule }) {
  const { runbook, systems, accounts, risks } = data;
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<Partial<Record<StepId, string>>>({});
  const [account, setAccount] = useState<'narrow' | 'wide'>('wide');
  const [levels, setLevels] = useState(() => Object.fromEntries(risks.map((r) => [r.id, { likelihood: r.likelihood, impact: r.impact }])));

  const live = risks.map((risk) => ({ ...risk, ...levels[risk.id]! }));
  const ranked = rankRisks(live);
  const runbookStep = step < runbook.length ? runbook[step]! : null;
  const pickedId = runbookStep ? picks[runbookStep.id] : undefined;
  const picked = runbookStep && pickedId ? outcomeFor(runbook, runbookStep.id, pickedId) : null;
  const radius = blastRadius(accounts[account], systems);
  const lines = timeline(runbook, picks);

  const status = runbookStep
    ? picked
      ? `${picked.outcome}`
      : 'Pick an option to see what happens.'
    : `${ranked[0]!.name} is first, with a score of ${riskScore(ranked[0]!)}.`;

  const art = (
    <>
      {step === 0 && <p className="learn-pick">{data.scenario}</p>}

      {(step === 0 || step === 1) && (
        <>
          <Switch
            id="incident-account-label"
            label="Sam's account can open"
            value={account}
            options={[{ value: 'narrow', label: 'Only what the job needs' }, { value: 'wide', label: 'Everything' }]}
            onChange={setAccount}
          />
          <p className="learn-pick">
            Exposed: {radius.exposed.map((s) => s.name).join(', ')}. {radius.exposed.length} of {systems.length} systems,{' '}
            {radius.sensitive.length} sensitive.
          </p>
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

      {step === 4 && (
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
                      onChange={(event) =>
                        setLevels({ ...levels, [risk.id]: { ...levels[risk.id]!, [field]: Number(event.target.value) as Level } })
                      }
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
              <tr>
                <th scope="col">Impact \ Likelihood</th>
                {LEVELS.map((l) => <th scope="col" key={l}>Likelihood {l}</th>)}
              </tr>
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
            {ranked.map((risk) => (
              <li key={risk.id}>{risk.name}: score {riskScore(risk)}, {riskBand(riskScore(risk))}</li>
            ))}
          </ol>
        </>
      )}

      {lines.length > 0 && (
        <>
          <p className="learn-pick">Your runbook so far:</p>
          <ol className="learn-ranked">{lines.map((line) => <li key={line}>{line.replace(/^\d+\. /, '')}</li>)}</ol>
        </>
      )}

      <p className="learn-total" role="status">{status}</p>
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

  return <Frame data={data} step={step} onStep={setStep} art={art} readAll={readAll} />;
}
