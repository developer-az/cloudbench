import { useState } from 'react';
import { dayOf, dayOfUtcOnly, localTime, runCases, weekdayIn } from '../../lib/handoff';
import type { LearnHandoffModule } from '../../types';
import { TimeZones } from './Charts';
import { Frame, Switch } from './shared';

type Code = 'buggy' | 'fixed';

const PINS: { step: number; label: string }[] = [
  { step: 1, label: 'test pushed' },
  { step: 2, label: 'fix pushed' },
  { step: 3, label: 'checks green' },
  { step: 4, label: 'Meera back' },
];

export function HandoffModule({ data }: { data: LearnHandoffModule }) {
  const { people, cases, code, checks, steps } = data;
  const [step, setStep] = useState(0);
  const [version, setVersion] = useState<Code>('buggy');
  const [ranKey, setRanKey] = useState('');

  const current = steps[step]!;
  const showTests = step === 1 || step === 2;
  // Step 2 always runs the code as Meera found it; step 3 runs whichever version is picked.
  const active: Code = step === 1 ? 'buggy' : version;
  const key = `${step}:${active}`;
  const results = runCases(active === 'buggy' ? dayOfUtcOnly : dayOf, cases);
  const ran = ranKey === key;
  const failed = results.filter((result) => !result.pass).length;
  const fixedResults = runCases(dayOf, cases);
  const pins = PINS.filter((pin) => pin.step <= step).map((pin) => ({ label: pin.label, instant: steps[pin.step]!.instant }));
  const folks = Object.values(people);

  const status = showTests
    ? ran
      ? failed > 0
        ? `${failed} of ${results.length} cases failed.`
        : `All ${results.length} cases pass.`
      : 'Press “Run the tests”.'
    : step === 3
      ? `Simulated run: ${checks.length} of ${checks.length} checks passed.`
      : step === 4
        ? 'Green. Meera can move on.'
        : 'No test yet.';

  const art = (
    <>
      <TimeZones people={folks} now={current.instant} pins={pins} />
      <table className="learn-table">
        <caption>Two clocks, one moment</caption>
        <thead><tr><th scope="col">Who</th><th scope="col">Where</th><th scope="col">Day</th><th scope="col">Time</th></tr></thead>
        <tbody>
          {folks.map((person) => (
            <tr key={person.name}>
              <td>{person.name}</td>
              <td>{person.city}</td>
              <td>{weekdayIn(current.instant, person.zone)}</td>
              <td>{localTime(current.instant, person.zone)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {step === 0 && (
        <p className="learn-pick">
          Meera's note to Noor: “The maintenance calendar puts some work on the wrong day. Can you look?” Noor is asleep, and there is nothing to run.
        </p>
      )}

      {step === 2 && (
        <Switch
          id="handoff-code-label"
          label="Code"
          value={version}
          options={[{ value: 'buggy', label: 'Before' }, { value: 'fixed', label: 'After' }]}
          onChange={(next) => setVersion(next)}
        />
      )}

      {showTests && (
        <>
          <p className="learn-pick">The code, in simplified form. The page runs the real function.</p>
          <pre className="learn-sql" aria-label={`The ${active === 'buggy' ? 'before' : 'after'} code`}>{code[active === 'buggy' ? 'buggy' : 'fixed']}</pre>
          <div className="learn-control">
            <button type="button" className="learn-try" onClick={() => setRanKey(key)}>Run the tests</button>
          </div>
          {ran && (
            <table className="learn-table">
              <caption>Test results</caption>
              <thead><tr><th scope="col">Case</th><th scope="col">Expected</th><th scope="col">Received</th><th scope="col">Result</th></tr></thead>
              <tbody>
                {results.map((result) => (
                  <tr key={result.name}>
                    <td>{result.name}</td><td>{result.expected}</td><td>{result.received}</td>
                    <td>{result.pass ? 'pass' : 'FAIL'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {step === 3 && (
        <table className="learn-table">
          <caption>Simulated run, the same steps as this repository's workflow</caption>
          <thead><tr><th scope="col">Step</th><th scope="col">Result</th></tr></thead>
          <tbody>
            {checks.map((check) => (
              <tr key={check}>
                <td><code>{check}</code></td>
                <td>
                  passed
                  {check === 'npm test' ? ` (${fixedResults.filter((r) => r.pass).length} of ${fixedResults.length} day cases)` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="learn-total" role="status">{status}</p>
    </>
  );

  const readAll = (
    <table className="learn-table learn-static">
      <caption>The three test cases, run both ways</caption>
      <thead><tr><th scope="col">Case</th><th scope="col">Expected</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
      <tbody>
        {cases.map((testCase, index) => {
          const before = runCases(dayOfUtcOnly, cases)[index]!;
          const after = fixedResults[index]!;
          return (
            <tr key={testCase.name}>
              <td>{testCase.name}</td><td>{testCase.expected}</td>
              <td>{before.received} ({before.pass ? 'pass' : 'FAIL'})</td>
              <td>{after.received} ({after.pass ? 'pass' : 'FAIL'})</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  return <Frame data={data} kicker="Chapter 6 · Distributed teams" step={step} onStep={setStep} art={art} readAll={readAll} />;
}
