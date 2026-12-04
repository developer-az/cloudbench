import { useState } from 'react';
import { formatCents } from '../../lib/money';
import {
  ALL_CHECKS,
  describeSources,
  ingest,
  revenueCents,
  runPipeline,
  type ColumnMap,
  type Enabled,
  type LoadMode,
  type RowCheck,
  type Sale,
} from '../../lib/pipeline';
import type { LearnPipelineModule } from '../../types';
import { Frame, Switch } from './shared';

const CHECK_LABELS: Record<RowCheck, string> = {
  'not-null': 'not-null: no blank cells',
  range: 'range: no negative numbers',
  unique: 'unique: no repeated id',
};

function SalesTable({ caption, sales, traced }: { caption: string; sales: Sale[]; traced?: Set<string> }) {
  return (
    <table className="learn-table">
      <caption>{caption}</caption>
      <thead>
        <tr><th scope="col">File line</th><th scope="col">id</th><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Price</th><th scope="col">Note</th></tr>
      </thead>
      <tbody>
        {sales.map((sale) => {
          const key = `${sale.file}:${sale.line}`;
          const on = traced?.has(key);
          return (
            <tr key={key} className={on ? 'is-picked' : undefined}>
              <td>{sale.line}</td><td>{sale.id}</td><td>{sale.item}</td><td>{sale.qty}</td><td>{formatCents(sale.priceCents)}</td>
              <td>{on ? 'traced' : ''}</td>
            </tr>
          );
        })}
        {sales.length === 0 && <tr><td colSpan={6}>Nothing here yet.</td></tr>}
      </tbody>
    </table>
  );
}

export function PipelineModule({ data }: { data: LearnPipelineModule }) {
  const { files, expected } = data;
  const [day1, day2] = files as [(typeof files)[0], (typeof files)[0]];
  const [step, setStep] = useState(0);
  const [enabled, setEnabled] = useState<Enabled>(ALL_CHECKS);
  const [traced, setTraced] = useState<string | null>(null);
  const [schemaCheck, setSchemaCheck] = useState(true);
  const [mapped, setMapped] = useState(false);
  const [mode, setMode] = useState<LoadMode>('by-id');
  const [warehouse, setWarehouse] = useState<Sale[]>([]);
  const [runs, setRuns] = useState(0);

  const mapping: ColumnMap = mapped ? { quantity: 'qty' } : {};
  // Steps 1 to 3 follow the reader's checks. Steps 4 to 6 always run with every row check on.
  const rowChecks = step <= 2 ? enabled : ALL_CHECKS;
  const first = runPipeline([day1], { expected, enabled: rowChecks, mode: 'by-id' });
  const second = runPipeline([day2], { expected, schemaCheck, mapping, mode: 'by-id' });
  const rawRows = ingest(day1);
  const tracedLine = first.report.find((line) => line.item === traced);
  const tracedKeys = new Set(tracedLine?.from.map((from) => `${from.file}:${from.line}`));

  const rerun = () => {
    setWarehouse(runPipeline([day1], { expected, mode, warehouse }).warehouse);
    setRuns(runs + 1);
  };
  const changeMode = (next: LoadMode) => {
    setMode(next);
    setWarehouse([]);
    setRuns(0);
  };

  const status =
    step === 0
      ? `${rawRows.length} rows read from ${day1.name}.`
      : step === 1
        ? `${first.passed.length} passed, ${first.rejected.length} set aside. The total would be ${formatCents(revenueCents(first.passed))}.`
        : step === 2
          ? tracedLine
            ? `${tracedLine.item}: ${tracedLine.qty} sold for ${formatCents(tracedLine.revenueCents)}, from ${describeSources(tracedLine.from)}.`
            : `The total is ${formatCents(revenueCents(first.passed))}. Press an item to see where it came from.`
          : step === 3
            ? `The warehouse holds ${first.warehouse.length} rows worth ${formatCents(revenueCents(first.warehouse))}.`
            : step === 4
              ? second.stopped[0]
                ? `Stopped: ${second.stopped[0].reason}.`
                : `${second.passed.length} passed, ${second.rejected.length} set aside. ${schemaCheck ? 'Mapped quantity to qty.' : 'The header was not checked.'}`
              : `After ${runs} ${runs === 1 ? 'run' : 'runs'}: ${warehouse.length} rows worth ${formatCents(revenueCents(warehouse))}.`;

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
          <SalesTable caption="Passed" sales={first.passed} />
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
            <caption>Report. Press an item to trace it.</caption>
            <thead><tr><th scope="col">Item</th><th scope="col">Sold</th><th scope="col">Revenue</th></tr></thead>
            <tbody>
              {first.report.map((line) => (
                <tr key={line.item}>
                  <td>
                    <button type="button" aria-pressed={traced === line.item} onClick={() => setTraced(traced === line.item ? null : line.item)}>
                      {line.item}
                    </button>
                  </td>
                  <td>{line.qty}</td>
                  <td>{formatCents(line.revenueCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <SalesTable caption="Rows behind the report" sales={first.passed} traced={tracedKeys} />
        </>
      )}

      {step === 3 && <SalesTable caption="Warehouse, after loading by id" sales={first.warehouse} />}

      {step === 4 && (
        <>
          <p className="learn-pick">{day2.name} has the header: {day2.header.join(', ')}</p>
          <div className="learn-checks">
            <label className="learn-check">
              <input type="checkbox" checked={schemaCheck} onChange={(event) => setSchemaCheck(event.target.checked)} />
              Check the header first
            </label>
            <button type="button" className="learn-try" aria-pressed={mapped} onClick={() => setMapped(!mapped)}>
              Map quantity to qty
            </button>
          </div>
          {second.stopped[0] ? (
            <p className="learn-error"><strong>Stopped.</strong> {second.stopped[0].reason}. No rows were read.</p>
          ) : (
            <>
              <SalesTable caption="Passed" sales={second.passed} />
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
          <SalesTable caption="Warehouse" sales={warehouse} />
        </>
      )}

      <p className="learn-total" role="status">{status}</p>
    </>
  );

  const everyAppend = runPipeline([day1], { expected, mode: 'append' });
  const twice = runPipeline([day1], { expected, mode: 'append', warehouse: everyAppend.warehouse }).warehouse;
  const byIdTwice = runPipeline([day1], { expected, mode: 'by-id', warehouse: first.warehouse }).warehouse;
  const all = runPipeline([day1], { expected, enabled: ALL_CHECKS });
  const without = (check: RowCheck) => {
    const run = runPipeline([day1], { expected, enabled: { ...ALL_CHECKS, [check]: false } });
    return { rows: run.passed.length, cents: revenueCents(run.passed) };
  };

  const readAll = (
    <>
      <table className="learn-table learn-static">
        <caption>What each missing check lets through</caption>
        <thead><tr><th scope="col">Checks on</th><th scope="col">Rows passed</th><th scope="col">Total</th></tr></thead>
        <tbody>
          <tr><td>All</td><td>{all.passed.length}</td><td>{formatCents(revenueCents(all.passed))}</td></tr>
          {(Object.keys(CHECK_LABELS) as RowCheck[]).map((check) => (
            <tr key={check}><td>All but {check}</td><td>{without(check).rows}</td><td>{formatCents(without(check).cents)}</td></tr>
          ))}
        </tbody>
      </table>
      <table className="learn-table learn-static">
        <caption>The same file loaded twice</caption>
        <thead><tr><th scope="col">Loading</th><th scope="col">After one run</th><th scope="col">After two runs</th></tr></thead>
        <tbody>
          <tr>
            <td>Append every row</td>
            <td>{everyAppend.warehouse.length} rows, {formatCents(revenueCents(everyAppend.warehouse))}</td>
            <td>{twice.length} rows, {formatCents(revenueCents(twice))}</td>
          </tr>
          <tr>
            <td>Load by id</td>
            <td>{first.warehouse.length} rows, {formatCents(revenueCents(first.warehouse))}</td>
            <td>{byIdTwice.length} rows, {formatCents(revenueCents(byIdTwice))}</td>
          </tr>
        </tbody>
      </table>
    </>
  );

  return <Frame data={data} step={step} onStep={setStep} art={art} readAll={readAll} />;
}
