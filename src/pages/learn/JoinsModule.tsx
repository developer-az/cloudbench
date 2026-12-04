import { useState, type CSSProperties } from 'react';
import {
  appearsText,
  boxesPerOrder,
  copiesPerOrder,
  droppedOrders,
  having,
  report,
  sumTotal,
  queryText,
  WHERE_COUNT_ERROR,
  type JoinKind,
} from '../../lib/joins';
import type { LearnJoinsModule, LearnSource } from '../../types';

const dollars = (amount: number) => `$${amount}`;

function SourceLinks({ ids, sources }: { ids: string[]; sources: LearnSource[] }) {
  const found = sources.filter((source) => ids.includes(source.id));
  if (found.length === 0) return null;
  return (
    <p className="story-credit">
      Source:{' '}
      {found.map((source, index) => (
        <span key={source.id}>
          {index > 0 && '; '}
          <a href={source.url}>{source.label}</a>
        </span>
      ))}
      .
    </p>
  );
}

function JoinSwitch({ join, onChange }: { join: JoinKind; onChange: (next: JoinKind) => void }) {
  return (
    <div className="learn-control">
      <span id="joins-switch-label">Join type</span>
      <div className="learn-seg" role="group" aria-labelledby="joins-switch-label">
        {(['inner', 'left'] as const).map((kind) => (
          <button key={kind} type="button" aria-pressed={join === kind} onClick={() => onChange(kind)}>
            {kind === 'inner' ? 'INNER' : 'LEFT'}
          </button>
        ))}
      </div>
    </div>
  );
}

export function JoinsModule({ data }: { data: LearnJoinsModule }) {
  const { orders, shipments, steps, sources } = data;
  const [step, setStep] = useState(0);
  const [join, setJoin] = useState<JoinKind>('inner');
  const [picked, setPicked] = useState<number | null>(null);
  const [whereSmall, setWhereSmall] = useState(false);
  const [havingMore, setHavingMore] = useState(false);
  const [whereCount, setWhereCount] = useState(false);
  const [countFirst, setCountFirst] = useState(false);

  const current = steps[step]!;
  const realTotal = sumTotal(orders);
  const nameOf = (id: number) => orders.find((order) => order.id === id)?.customer ?? '';

  // Step 2 (index 1) always shows the INNER join; the switch arrives with step 3.
  const joinInUse: JoinKind = step === 1 ? 'inner' : join;
  const result = report(orders, shipments, joinInUse, step === 4 && countFirst);
  const copies = copiesPerOrder(orders, shipments);
  const pickedOrder = orders.find((order) => order.id === picked);

  const groups = (() => {
    const grouped = boxesPerOrder(shipments, whereSmall ? (shipment) => shipment.size === 'small' : undefined);
    return havingMore ? having(grouped, 1) : grouped;
  })();

  const totalLine =
    result.total === realTotal
      ? `This report says ${dollars(result.total)}. The real total is ${dollars(realTotal)}. They match.`
      : `This report says ${dollars(result.total)}. The real total is ${dollars(realTotal)}.`;

  const dropped = droppedOrders(orders, result.rows);

  // One shape for both kinds of result, with a text mark so no change relies on color.
  const tableRows = result.rows.map((row, index) => {
    const empty = 'shipmentId' in row ? row.shipmentId === null : row.boxes === null;
    const repeated = result.rows.findIndex((other) => other.orderId === row.orderId) !== index;
    return {
      orderId: row.orderId,
      customer: row.customer,
      total: row.total,
      cell: ('size' in row ? row.size : row.boxes) ?? '–',
      marks: [
        row.orderId === picked ? 'picked' : '',
        repeated ? 'copy' : '',
        empty ? 'no box yet' : '',
      ].filter(Boolean),
    };
  });

  const summaryRows = [
    { label: 'Orders only', rows: orders.length, total: sumTotal(orders), note: 'Nothing went wrong.' },
    ...(['inner', 'left'] as const).map((kind) => {
      const made = report(orders, shipments, kind, false);
      return {
        label: `${kind === 'inner' ? 'INNER' : 'LEFT'} JOIN shipments`,
        rows: made.rows.length,
        total: made.total,
        note:
          kind === 'inner'
            ? 'Repeated orders add money; Dee is dropped.'
            : 'Dee is back; the repeated orders still add money.',
      };
    }),
    ...(['left', 'inner'] as const).map((kind) => {
      const made = report(orders, shipments, kind, true);
      return {
        label: `Count boxes first, then ${kind === 'inner' ? 'INNER' : 'LEFT'} JOIN`,
        rows: made.rows.length,
        total: made.total,
        note: kind === 'left' ? 'Nothing went wrong.' : 'No copies, but Dee is dropped.',
      };
    }),
  ];

  const filterRows = [
    { label: 'HAVING COUNT(*) > 1', result: ids(having(boxesPerOrder(shipments), 1)) },
    {
      label: "WHERE size = 'small', then HAVING COUNT(*) > 1",
      result: ids(
        having(
          boxesPerOrder(shipments, (shipment) => shipment.size === 'small'),
          1,
        ),
      ),
    },
  ];

  function ids(groupRows: { orderId: number }[]) {
    return groupRows.map((row) => nameOf(row.orderId)).join(' and ') || 'none';
  }

  const showPick = step === 1 || step === 2;
  const showSwitch = step === 2 || step === 4;

  return (
    <section className="story-learn" id="learn-joins" aria-labelledby="learn-joins-title">
      <header className="story-section-head">
        <h2 id="learn-joins-title">{data.title}</h2>
        <p>{data.promise}</p>
      </header>

      <div className="story-stage">
        <div className="story-stage-copy" aria-live="polite" aria-atomic="true">
          <h3>{current.title}</h3>
          <p>{current.plain}</p>
        </div>

        <div className="story-stage-art">
          {step === 0 && (
            <div className="learn-pair">
              <table className="learn-table">
                <caption>Orders</caption>
                <thead>
                  <tr><th scope="col">id</th><th scope="col">Customer</th><th scope="col">Total</th></tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}><td>{order.id}</td><td>{order.customer}</td><td>{dollars(order.total)}</td></tr>
                  ))}
                </tbody>
              </table>
              <table className="learn-table">
                <caption>Shipments (boxes)</caption>
                <thead>
                  <tr><th scope="col">id</th><th scope="col">Order id</th><th scope="col">Size</th></tr>
                </thead>
                <tbody>
                  {shipments.map((shipment) => (
                    <tr key={shipment.id}><td>{shipment.id}</td><td>{shipment.orderId}</td><td>{shipment.size}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {showPick && (
            <table className="learn-table learn-orders">
              <caption>Orders. Press a name to follow that order.</caption>
              <thead>
                <tr><th scope="col">Customer</th><th scope="col">Total</th><th scope="col">Boxes</th></tr>
              </thead>
              <tbody>
                {orders.map((order, index) => (
                  <tr key={order.id}>
                    <td>
                      <button
                        type="button"
                        aria-pressed={picked === order.id}
                        onClick={() => setPicked(picked === order.id ? null : order.id)}
                      >
                        {order.customer}
                      </button>
                    </td>
                    <td>{dollars(order.total)}</td>
                    <td>{copies[index]!.copies}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {showSwitch && <JoinSwitch join={join} onChange={setJoin} />}

          {step === 4 && (
            <label className="learn-check">
              <input type="checkbox" checked={countFirst} onChange={(event) => setCountFirst(event.target.checked)} />
              Count boxes first
            </label>
          )}

          {step === 3 && (
            <div className="learn-control">
              <span id="joins-filter-label">Filters (these groups use the INNER join)</span>
              <div className="learn-checks" role="group" aria-labelledby="joins-filter-label">
                <label className="learn-check">
                  <input type="checkbox" checked={whereSmall} disabled={whereCount} onChange={(event) => setWhereSmall(event.target.checked)} />
                  WHERE small boxes only
                </label>
                <label className="learn-check">
                  <input type="checkbox" checked={havingMore} disabled={whereCount} onChange={(event) => setHavingMore(event.target.checked)} />
                  HAVING more than one box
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
                <strong>{WHERE_COUNT_ERROR}</strong> WHERE runs before the rows are grouped, so there is no count to
                test yet. Use HAVING.
              </p>
            ) : (
              <table className="learn-table">
                <caption>Boxes per order{whereSmall ? ', small boxes only' : ''}{havingMore ? ', more than one' : ''}</caption>
                <thead>
                  <tr><th scope="col">Order id</th><th scope="col">Customer</th><th scope="col">Boxes</th></tr>
                </thead>
                <tbody>
                  {groups.map((group) => (
                    <tr key={group.orderId}><td>{group.orderId}</td><td>{nameOf(group.orderId)}</td><td>{group.boxes}</td></tr>
                  ))}
                  {groups.length === 0 && (
                    <tr><td colSpan={3}>No orders match.</td></tr>
                  )}
                </tbody>
              </table>
            )
          ) : step > 0 ? (
            <table className="learn-table">
              <caption>
                {result.mode === 'counted' ? 'Orders joined to their box counts' : 'Orders joined to shipments'}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  <th scope="col">Total</th>
                  <th scope="col">{result.mode === 'counted' ? 'Boxes' : 'Box'}</th>
                  <th scope="col">Note</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row, index) => (
                  <tr key={`${row.orderId}-${index}`} className={row.orderId === picked ? 'is-picked' : undefined}>
                    <td>{row.customer}</td>
                    <td>{dollars(row.total)}</td>
                    <td>{row.cell}</td>
                    <td>{row.marks.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}

          {showPick && pickedOrder && (
            <p className="learn-pick">
              {appearsText(pickedOrder.customer, result.rows.filter((row) => row.orderId === pickedOrder.id).length)}
            </p>
          )}

          {step > 0 && step !== 3 && dropped.length > 0 && (
            <p className="learn-pick">Dropped: {dropped.map((order) => order.customer).join(', ')} (no box yet).</p>
          )}

          {step > 0 && (
            <pre className="learn-sql" aria-label="The SQL for this table">
              {queryText({
                kind: step === 3 ? 'groups' : 'total',
                join: joinInUse,
                countFirst: step === 4 && countFirst,
                where: whereSmall,
                having: havingMore,
                whereCount,
              })}
            </pre>
          )}

          <p className="learn-total" role="status">
            {step === 0
              ? `The orders add up to ${dollars(realTotal)}.`
              : step === 3
                ? whereCount
                  ? 'That query fails.'
                  : `${groups.length} ${groups.length === 1 ? 'order' : 'orders'} returned.`
                : totalLine}
          </p>
        </div>

        <div className="story-steps" role="group" aria-label="Join lesson steps" style={{ '--steps': steps.length } as CSSProperties}>
          {steps.map(({ label }, index) => (
            <button type="button" key={label} aria-pressed={index === step} onClick={() => setStep(index)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="story-model-note">{data.madeUp}</p>
      <p className="story-model-note">{data.dialectNote}</p>

      <details className="story-disclosure">
        <summary>Read all the steps</summary>
        <ol>
          {steps.map((item) => (
            <li key={item.title}>
              <strong>{item.title}</strong> {item.plain}
            </li>
          ))}
        </ol>
        <table className="learn-table learn-static">
          <caption>What each version of the report says (real total {dollars(realTotal)})</caption>
          <thead>
            <tr><th scope="col">Query</th><th scope="col">Rows</th><th scope="col">Total</th><th scope="col">What happened</th></tr>
          </thead>
          <tbody>
            {summaryRows.map((row) => (
              <tr key={row.label}><td>{row.label}</td><td>{row.rows}</td><td>{dollars(row.total)}</td><td>{row.note}</td></tr>
            ))}
          </tbody>
        </table>
        <table className="learn-table learn-static">
          <caption>Which orders each filter returns</caption>
          <thead>
            <tr><th scope="col">Filter</th><th scope="col">Orders returned</th></tr>
          </thead>
          <tbody>
            {filterRows.map((row) => (
              <tr key={row.label}><td>{row.label}</td><td>{row.result}</td></tr>
            ))}
            <tr><td>WHERE COUNT(*) &gt; 1</td><td>{WHERE_COUNT_ERROR}. WHERE runs before the rows are grouped.</td></tr>
          </tbody>
        </table>
      </details>

      {data.deeper.map((item) => (
        <details className="story-disclosure" key={item.summary}>
          <summary>{item.summary}</summary>
          <p>{item.text}</p>
          <SourceLinks ids={item.sourceIds} sources={sources} />
        </details>
      ))}

      <p className="story-credit">
        Sources, each read on {sources[0]?.readOn}:{' '}
        {sources.map((source, index) => (
          <span key={source.id}>
            {index > 0 && '; '}
            <a href={source.url}>{source.label}</a> ({source.published})
          </span>
        ))}
        .
      </p>
    </section>
  );
}
