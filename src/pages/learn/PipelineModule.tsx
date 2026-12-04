import { useState } from 'react';
import {
  ALL_CHECKS,
  describeSources,
  ingest,
  runPipeline,
  type ColumnMap,
  type Enabled,
  type LoadMode,
  type Reading,
  type RowCheck,
} from '../../lib/pipeline';
import type { LearnPipelineModule } from '../../types';
import { MarginChart } from './Charts';
import { Frame, Photo, Switch } from './shared';

const CHECK_LABELS: Record<RowCheck, string> = {
  'not-null': 'not-null: no blank cells',
  range: 'range: plausible numbers only',
  unique: 'unique: no repeated id',
};

function ReadingsTable({ caption, readings, traced }: { caption: string; readings: Reading[]; traced?: Set<string> }) {
  return (
    <table className="learn-table">
      <caption>{caption}</caption>
      <thead>
        <tr><th scope="col">File line</th><th scope="col">id</th><th scope="col">Channel</th><th scope="col">Rx dBm</th><th scope="col">OSNR dB</th><th scope="col">Note</th></tr>
      </thead>
      <tbody>
        {readings.map((reading) => {
          const key = `${reading.file}:${reading.line}`;
          const on = traced?.has(key);
          return (
            <tr key={key} className={on ? 'is-picked' : undefined}>
              <td>{reading.line}</td><td>{reading.id}</td><td>{reading.ne} {reading.port}</td>
              <td>{reading.rxDbm}</td><td>{reading.osnrDb}</td><td>{on ? 'traced' : ''}</td>
            </tr>
          );
        })}
        {readings.length === 0 && <tr><td colSpan={6}>Nothing here yet.</td></tr>}
      </tbody>
    </table>
  );
}

export function PipelineModule({ data }: { data: LearnPipelineModule }) {
  const { files, expected, requiredOsnrDb } = data;
  const [day1, day2] = files as [(typeof files)[0], (typeof files)[0]];
  const [step, setStep] = useState(0);
  const [enabled, setEnabled] = useState<Enabled>(ALL_CHECKS);
  const [traced, setTraced] = useState<string | null>(null);
  const [schemaCheck, setSchemaCheck] = useState(true);
  const [mapped, setMapped] = useState(false);
  const [mode, setMode] = useState<LoadMode>('by-id');
  const [warehouse, setWarehouse] = useState<Reading[]>([]);
  const [runs, setRuns] = useState(0);

  const mapping: ColumnMap = mapped ? { osnr: 'osnr_db' } : {};
  const opts = { expected, requiredOsnrDb };
  // Steps 1 to 3 follow the reader's checks. Steps 4 to 6 always run with every row check on.
  const rowChecks = step <= 2 ? enabled : ALL_CHECKS;
  const first = runPipeline([day1], { ...opts, enabled: rowChecks, mode: 'by-id' });
  const second = runPipeline([day2], { ...opts, schemaCheck, mapping, mode: 'by-id' });
  const rawRows = ingest(day1);
  const tracedLine = first.report.find((line) => line.channel === traced);
  const tracedKeys = new Set(tracedLine?.from.map((from) => `${from.file}:${from.line}`));

  const rerun = () => {
    setWarehouse(runPipeline([day1], { ...opts, mode, warehouse }).warehouse);
    setRuns(runs + 1);
  };
  const changeMode = (next: LoadMode) => {
    setMode(next);
    setWarehouse([]);
    setRuns(0);
  };

  const worst = [...first.report].sort((a, b) => a.marginDb - b.marginDb)[0];
  const status =
    step === 0
      ? `${rawRows.length} rows read from ${day1.name}.`
      : step === 1
        ? `${first.passed.length} passed, ${first.rejected.length} set aside.`
        : step === 2
          ? tracedLine
            ? `${tracedLine.channel}: weakest OSNR ${tracedLine.minOsnrDb} dB from ${describeSources(tracedLine.from)}. Margin ${tracedLine.marginDb} dB.`
            : worst
              ? `Weakest channel: ${worst.channel}, margin ${worst.marginDb} dB. Press a channel to see where it came from.`
              : 'No channels yet.'
          : step === 3
            ? `The store holds ${first.warehouse.length} readings.`
            : step === 4
              ? second.stopped[0]
                ? `Stopped: ${second.stopped[0].reason}.`
                : `${second.passed.length} passed, ${second.rejected.length} set aside. ${schemaCheck ? 'Mapped osnr to osnr_db.' : 'The header was not checked.'}`
              : `After ${runs} ${runs === 1 ? 'run' : 'runs'}: ${warehouse.length} readings stored.`;

  const art = (
    <>
      {step === 0 && (
        <table className="learn-table">
          <caption>{day1.name}, as read</caption>
          <thead>
            <tr><th scope="col">Line</th>{day1.header.map((name) => <th scope="col" key={name}>{name}</th>)}</tr>
          </thead>
          <tbody>
            {rawRows.map((row) => (
              <tr key={row.line}>
                <td>{row.line}</td>
                {day1.header.map((name) => <td key={name}>{row.cells[name] || '(blank)'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {step >= 1 && step <= 2 && (
        <>
          <MarginChart report={first.report} readings={first.passed} requiredOsnrDb={requiredOsnrDb} traced={traced} />
          <p className="learn-key">Bar: the weakest reading. Dots: every reading. Dashed line: the OSNR the channel needs.</p>
        </>
      )}

      {step === 1 && (
        <>
          <div className="learn-control">
            <span id="pipe-checks-label">Checks</span>
            <div className="learn-checks" role="group" aria-labelledby="pipe-checks-label">
              {(Object.keys(CHECK_LABELS) as RowCheck[]).map((check) => (
                <label className="learn-check" key={check}>
                  <input type="checkbox" checked={enabled[check]} onChange={(event) => setEnabled({ ...enabled, [check]: event.target.checked })} />
                  {CHECK_LABELS[check]}
                </label>
              ))}
            </div>
          </div>
          <ReadingsTable caption="Passed" readings={first.passed} />
          <table className="learn-table">
            <caption>Set aside</caption>
            <thead><tr><th scope="col">Line</th><th scope="col">Caught by</th><th scope="col">Reason</th></tr></thead>
            <tbody>
              {first.rejected.map((r) => <tr key={r.line}><td>{r.line}</td><td>{r.check}</td><td>{r.reason}</td></tr>)}
              {first.rejected.length === 0 && <tr><td colSpan={3}>Nothing was set aside.</td></tr>}
            </tbody>
          </table>
        </>
      )}

      {step === 2 && (
        <>
          <table className="learn-table">
            <caption>Channels. Press one to trace it.</caption>
            <thead><tr><th scope="col">Channel</th><th scope="col">Readings</th><th scope="col">Weakest OSNR</th><th scope="col">Margin</th></tr></thead>
            <tbody>
              {first.report.map((line) => (
                <tr key={line.channel}>
                  <td>
                    <button type="button" aria-pressed={traced === line.channel} onClick={() => setTraced(traced === line.channel ? null : line.channel)}>
                      {line.channel}
                    </button>
                  </td>
                  <td>{line.samples}</td>
                  <td>{line.minOsnrDb} dB</td>
                  <td>{line.marginDb >= 0 ? '+' : ''}{line.marginDb} dB{line.marginDb < 0 ? ' (failing)' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ReadingsTable caption="Readings behind the chart" readings={first.passed} traced={tracedKeys} />
        </>
      )}

      {step === 3 && <ReadingsTable caption="Store, after loading by id" readings={first.warehouse} />}

      {step === 4 && (
        <>
          <p className="learn-pick">{day2.name} has the header: {day2.header.join(', ')}</p>
          <div className="learn-checks">
            <label className="learn-check">
              <input type="checkbox" checked={schemaCheck} onChange={(event) => setSchemaCheck(event.target.checked)} />
              Check the header first
            </label>
            <button type="button" className="learn-try" aria-pressed={mapped} onClick={() => setMapped(!mapped)}>
              Map osnr to osnr_db
            </button>
          </div>
          {second.stopped[0] ? (
            <p className="learn-error"><strong>Stopped.</strong> {second.stopped[0].reason}. No rows were read.</p>
          ) : (
            <>
              <ReadingsTable caption="Passed" readings={second.passed} />
              <table className="learn-table">
                <caption>Set aside</caption>
                <thead><tr><th scope="col">Line</th><th scope="col">Caught by</th><th scope="col">Reason</th></tr></thead>
                <tbody>
                  {second.rejected.map((r) => <tr key={r.line}><td>{r.line}</td><td>{r.check}</td><td>{r.reason}</td></tr>)}
                  {second.rejected.length === 0 && <tr><td colSpan={3}>Nothing was set aside.</td></tr>}
                </tbody>
              </table>
            </>
          )}
        </>
      )}

      {step === 5 && (
        <>
          <Switch
            id="pipe-mode-label"
            label="Load mode"
            value={mode}
            options={[{ value: 'append', label: 'Append' }, { value: 'by-id', label: 'Load by id' }]}
            onChange={changeMode}
          />
          <div className="learn-control">
            <button type="button" className="learn-try" onClick={rerun}>Run the file</button>
            <span>Runs: {runs}</span>
          </div>
          <ReadingsTable caption="Store" readings={warehouse} />
        </>
      )}

      <p className="learn-total" role="status">{status}</p>
    </>
  );

  const all = runPipeline([day1], { ...opts, enabled: ALL_CHECKS });
  const without = (check: RowCheck) => {
    const run = runPipeline([day1], { ...opts, enabled: { ...ALL_CHECKS, [check]: false } });
    const ash = run.report.find((l) => l.channel === 'ASH-1 1-1-1');
    const col = run.report.find((l) => l.channel === 'COL-1 1-1-1');
    return { rows: run.passed.length, ash: ash?.minOsnrDb, col: col?.maxRxDbm };
  };
  const append = runPipeline([day1], { ...opts, mode: 'append' });
  const twice = runPipeline([day1], { ...opts, mode: 'append', warehouse: append.warehouse }).warehouse;
  const byId = runPipeline([day1], { ...opts, mode: 'by-id' });
  const byIdTwice = runPipeline([day1], { ...opts, mode: 'by-id', warehouse: byId.warehouse }).warehouse;

  const readAll = (
    <>
      <table className="learn-table learn-static">
        <caption>What each missing check lets through</caption>
        <thead><tr><th scope="col">Checks on</th><th scope="col">Readings passed</th><th scope="col">ASH-1 weakest OSNR</th><th scope="col">COL-1 strongest Rx</th></tr></thead>
        <tbody>
          <tr><td>All</td><td>{all.passed.length}</td><td>{all.report[0]?.minOsnrDb} dB</td><td>{all.report[1]?.maxRxDbm} dBm</td></tr>
          {(Object.keys(CHECK_LABELS) as RowCheck[]).map((check) => {
            const w = without(check);
            return <tr key={check}><td>All but {check}</td><td>{w.rows}</td><td>{w.ash} dB</td><td>{w.col} dBm</td></tr>;
          })}
        </tbody>
      </table>
      <table className="learn-table learn-static">
        <caption>The same file loaded twice</caption>
        <thead><tr><th scope="col">Loading</th><th scope="col">After one run</th><th scope="col">After two runs</th></tr></thead>
        <tbody>
          <tr><td>Append every row</td><td>{append.warehouse.length} rows</td><td>{twice.length} rows</td></tr>
          <tr><td>Load by id</td><td>{byId.warehouse.length} rows</td><td>{byIdTwice.length} rows</td></tr>
        </tbody>
      </table>
    </>
  );

  const figure = (
    <Photo
      src="ciena-6500-rack.jpg"
      width={900}
      height={1200}
      alt="A Ciena 6500 shelf with the Ciena logo and blue status lights, mounted in a rack below two fiber patch panels with yellow fiber cords"
      caption="A Ciena 6500 shelf in a rack, with fiber patch panels above it: the kind of equipment whose monitoring data this pipeline models. Photo: C0pMer, CC BY-SA 4.0,"
      data={data}
      sourceId="photo-6500"
    />
  );

  return <Frame data={data} kicker="Chapter 5 · Telemetry" step={step} onStep={setStep} art={art} figure={figure} readAll={readAll} />;
}
