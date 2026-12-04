import { useState } from 'react';
import {
  appearsText,
  copiesPerService,
  droppedServices,
  formatRate,
  having,
  hopsPerService,
  queryText,
  report,
  sumRate,
  WHERE_COUNT_ERROR,
  type JoinKind,
} from '../../lib/joins';
import type { Network } from '../../lib/rwa';
import type { LearnJoinsModule } from '../../types';
import { FanOut } from './FanOut';
import { Frame, Switch } from './shared';
import { Topology } from './Topology';

export function JoinsModule({ data, network }: { data: LearnJoinsModule; network: Network }) {
  const { services, hops } = data;
  const [step, setStep] = useState(0);
  const [join, setJoin] = useState<JoinKind>('inner');
  const [picked, setPicked] = useState<number | null>(null);
  const [whereLong, setWhereLong] = useState(false);
  const [havingMore, setHavingMore] = useState(false);
  const [whereCount, setWhereCount] = useState(false);
  const [countFirst, setCountFirst] = useState(false);

  const realTotal = sumRate(services);
  const nameOf = (id: number) => services.find((service) => service.id === id)?.name ?? '';

  // Step 2 (index 1) always shows the INNER join; the switch arrives with step 3.
  const joinInUse: JoinKind = step === 1 ? 'inner' : join;
  const result = report(services, hops, joinInUse, step === 4 && countFirst);
  const copies = copiesPerService(services, hops);
  const pickedService = services.find((service) => service.id === picked);
  const pickedSpans = hops.filter((hop) => hop.serviceId === picked).map((hop) => hop.link);

  const groups = (() => {
    const grouped = hopsPerService(hops, whereLong ? (hop) => hop.kind === 'longhaul' : undefined);
    return havingMore ? having(grouped, 1) : grouped;
  })();

  const totalLine =
    result.total === realTotal
      ? `This report says ${formatRate(result.total)}. The real total is ${formatRate(realTotal)}. They match.`
      : `This report says ${formatRate(result.total)}. The real total is ${formatRate(realTotal)}.`;

  const dropped = droppedServices(services, result.rows);

  // One shape for both kinds of result, with a text mark so no change relies on color.
  const tableRows = result.rows.map((row, index) => {
    const empty = 'hopId' in row ? row.hopId === null : row.hops === null;
    const repeated = result.rows.findIndex((other) => other.serviceId === row.serviceId) !== index;
    return {
      key: `${row.serviceId}-${index}`,
      serviceId: row.serviceId,
      name: row.name,
      rateG: row.rateG,
      cell: 'link' in row ? (row.link ? `${row.link} (${row.kind})` : '–') : (row.hops ?? '–'),
      marks: [
        row.serviceId === picked ? 'picked' : '',
        repeated ? 'copy' : '',
        empty ? 'no path yet' : '',
      ].filter(Boolean),
    };
  });

  const summaryRows = [
    { label: 'Services only', rows: services.length, total: realTotal, note: 'Nothing went wrong.' },
    ...(['inner', 'left'] as const).map((kind) => {
      const made = report(services, hops, kind, false);
      return {
        label: `${kind === 'inner' ? 'INNER' : 'LEFT'} JOIN hops`,
        rows: made.rows.length,
        total: made.total,
        note: kind === 'inner' ? 'Repeated services add bandwidth; S4 is dropped.' : 'S4 is back; the repeated services still add bandwidth.',
      };
    }),
    ...(['left', 'inner'] as const).map((kind) => {
      const made = report(services, hops, kind, true);
      return {
        label: `Count hops first, then ${kind === 'inner' ? 'INNER' : 'LEFT'} JOIN`,
        rows: made.rows.length,
        total: made.total,
        note: kind === 'left' ? 'Nothing went wrong.' : 'No copies, but S4 is dropped.',
      };
    }),
  ];

  const idsOf = (groupRows: { serviceId: number }[]) => groupRows.map((row) => `S${row.serviceId}`).join(' and ') || 'none';
  const filterRows = [
    { label: 'HAVING COUNT(*) > 1', result: idsOf(having(hopsPerService(hops), 1)) },
    {
      label: "WHERE h.kind = 'longhaul', then HAVING COUNT(*) > 1",
      result: idsOf(having(hopsPerService(hops, (hop) => hop.kind === 'longhaul'), 1)),
    },
  ];

  const showPick = step === 1 || step === 2;
  const showSwitch = step === 2 || step === 4;

  const art = (
    <>
      {step > 0 && step !== 3 && <FanOut services={services} result={result} picked={picked} />}
      <Topology network={network} focus={pickedSpans} label="Spans the picked service crosses" />

      {step === 0 && (
        <div className="learn-pair">
          <table className="learn-table">
            <caption>services</caption>
            <thead><tr><th scope="col">id</th><th scope="col">Service</th><th scope="col">Rate</th></tr></thead>
            <tbody>
              {services.map((service) => (
                <tr key={service.id}><td>{service.id}</td><td>{service.name}</td><td>{formatRate(service.rateG)}</td></tr>
              ))}
            </tbody>
          </table>
          <table className="learn-table">
            <caption>hops (one row per span crossed)</caption>
            <thead><tr><th scope="col">id</th><th scope="col">service_id</th><th scope="col">Span</th><th scope="col">Kind</th></tr></thead>
            <tbody>
              {hops.map((hop) => (
                <tr key={hop.id}><td>{hop.id}</td><td>{hop.serviceId}</td><td>{hop.link}</td><td>{hop.kind}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showPick && (
        <table className="learn-table learn-orders">
          <caption>Services. Press one to follow it on the map.</caption>
          <thead><tr><th scope="col">Service</th><th scope="col">Rate</th><th scope="col">Spans crossed</th></tr></thead>
          <tbody>
            {services.map((service, index) => (
              <tr key={service.id}>
                <td>
                  <button type="button" aria-pressed={picked === service.id} onClick={() => setPicked(picked === service.id ? null : service.id)}>
                    {service.name}
                  </button>
                </td>
                <td>{formatRate(service.rateG)}</td>
                <td>{copies[index]!.copies}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showSwitch && (
        <Switch
          id="joins-switch-label"
          label="Join type"
          value={join}
          options={[{ value: 'inner', label: 'INNER' }, { value: 'left', label: 'LEFT' }]}
          onChange={setJoin}
        />
      )}

      {step === 4 && (
        <label className="learn-check">
          <input type="checkbox" checked={countFirst} onChange={(event) => setCountFirst(event.target.checked)} />
          Count hops first
        </label>
      )}

      {step === 3 && (
        <div className="learn-control">
          <span id="joins-filter-label">Filters (these groups use the INNER join)</span>
          <div className="learn-checks" role="group" aria-labelledby="joins-filter-label">
            <label className="learn-check">
              <input type="checkbox" checked={whereLong} disabled={whereCount} onChange={(event) => setWhereLong(event.target.checked)} />
              WHERE long-haul spans only
            </label>
            <label className="learn-check">
              <input type="checkbox" checked={havingMore} disabled={whereCount} onChange={(event) => setHavingMore(event.target.checked)} />
              HAVING more than one span
            </label>
            <button type="button" className="learn-try" aria-pressed={whereCount} onClick={() => setWhereCount(!whereCount)}>
              Try WHERE COUNT(*) &gt; 1
            </button>
          </div>
        </div>
      )}

      {step === 3 ? (
        whereCount ? (
          <p className="learn-error">
            <strong>{WHERE_COUNT_ERROR}</strong> WHERE runs before the rows are grouped, so there is no count to test yet. Use HAVING.
          </p>
        ) : (
          <table className="learn-table">
            <caption>Spans per service{whereLong ? ', long-haul only' : ''}{havingMore ? ', more than one' : ''}</caption>
            <thead><tr><th scope="col">Service</th><th scope="col">Spans</th></tr></thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.serviceId}><td>{nameOf(group.serviceId)}</td><td>{group.hops}</td></tr>
              ))}
              {groups.length === 0 && <tr><td colSpan={2}>No services match.</td></tr>}
            </tbody>
          </table>
        )
      ) : step > 0 ? (
        <table className="learn-table">
          <caption>{result.mode === 'counted' ? 'Services joined to their span counts' : 'Services joined to hops'}</caption>
          <thead>
            <tr>
              <th scope="col">Service</th>
              <th scope="col">Rate</th>
              <th scope="col">{result.mode === 'counted' ? 'Spans' : 'Span'}</th>
              <th scope="col">Note</th>
            </tr>
          </thead>
          <tbody>
            {tableRows.map((row) => (
              <tr key={row.key} className={row.serviceId === picked ? 'is-picked' : undefined}>
                <td>{row.name}</td>
                <td>{formatRate(row.rateG)}</td>
                <td>{row.cell}</td>
                <td>{row.marks.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      {showPick && pickedService && (
        <p className="learn-pick">
          {appearsText(pickedService.name, result.rows.filter((row) => row.serviceId === pickedService.id).length)}
        </p>
      )}

      {step > 0 && step !== 3 && dropped.length > 0 && (
        <p className="learn-pick">Dropped: {dropped.map((service) => service.name).join(', ')}.</p>
      )}

      {step > 0 && (
        <pre className="learn-sql" aria-label="The SQL for this table">
          {queryText({
            kind: step === 3 ? 'groups' : 'total',
            join: joinInUse,
            countFirst: step === 4 && countFirst,
            where: whereLong,
            having: havingMore,
            whereCount,
          })}
        </pre>
      )}

      <p className="learn-total" role="status">
        {step === 0
          ? `What you sold adds up to ${formatRate(realTotal)}.`
          : step === 3
            ? whereCount
              ? 'That query fails.'
              : `${groups.length} ${groups.length === 1 ? 'service' : 'services'} returned.`
            : totalLine}
      </p>
    </>
  );

  const readAll = (
    <>
      <table className="learn-table learn-static">
        <caption>What each version of the report says (real total {formatRate(realTotal)})</caption>
        <thead><tr><th scope="col">Query</th><th scope="col">Rows</th><th scope="col">Total</th><th scope="col">What happened</th></tr></thead>
        <tbody>
          {summaryRows.map((row) => (
            <tr key={row.label}><td>{row.label}</td><td>{row.rows}</td><td>{formatRate(row.total)}</td><td>{row.note}</td></tr>
          ))}
        </tbody>
      </table>
      <table className="learn-table learn-static">
        <caption>Which services each filter returns</caption>
        <thead><tr><th scope="col">Filter</th><th scope="col">Services returned</th></tr></thead>
        <tbody>
          {filterRows.map((row) => (
            <tr key={row.label}><td>{row.label}</td><td>{row.result}</td></tr>
          ))}
          <tr><td>WHERE COUNT(*) &gt; 1</td><td>{WHERE_COUNT_ERROR}. WHERE runs before the rows are grouped.</td></tr>
        </tbody>
      </table>
    </>
  );

  return (
    <Frame
      data={data}
      kicker="Chapter 2 · Inventory"
      step={step}
      onStep={setStep}
      art={art}
      readAll={readAll}
      notes={<p className="story-model-note">{data.dialectNote}</p>}
    />
  );
}
