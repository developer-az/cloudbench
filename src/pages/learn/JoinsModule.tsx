import { useState } from 'react';
import {
  appearsText,
  copiesPerEquipment,
  droppedEquipment,
  formatRate,
  having,
  queryText,
  report,
  sumCapacity,
  wavelengthsPerEquipment,
  WHERE_COUNT_ERROR,
  type JoinKind,
} from '../../lib/joins';
import type { Network } from '../../lib/rwa';
import type { LearnJoinsModule } from '../../types';
import { FanOut } from './FanOut';
import { Frame, Switch } from './shared';
import { Topology } from './Topology';

export function JoinsModule({ data, network }: { data: LearnJoinsModule; network: Network }) {
  const { equipment, wavelengths } = data;
  const [step, setStep] = useState(0);
  const [join, setJoin] = useState<JoinKind>('inner');
  const [picked, setPicked] = useState<number | null>(null);
  const [whereC, setWhereC] = useState(false);
  const [havingMore, setHavingMore] = useState(false);
  const [whereCount, setWhereCount] = useState(false);
  const [countFirst, setCountFirst] = useState(false);

  const realTotal = sumCapacity(equipment);
  const nameOf = (id: number) => equipment.find((box) => box.id === id)?.name ?? '';

  // Step 2 (index 1) always shows the INNER join; the switch arrives with step 3.
  const joinInUse: JoinKind = step === 1 ? 'inner' : join;
  const result = report(equipment, wavelengths, joinInUse, step === 4 && countFirst);
  const copies = copiesPerEquipment(equipment, wavelengths);
  const pickedBox = equipment.find((box) => box.id === picked);

  const groups = (() => {
    const grouped = wavelengthsPerEquipment(wavelengths, whereC ? (wave) => wave.band === 'C' : undefined);
    return havingMore ? having(grouped, 1) : grouped;
  })();

  const totalLine =
    result.total === realTotal
      ? `This report says ${formatRate(result.total)}. The real total is ${formatRate(realTotal)}. They match.`
      : `This report says ${formatRate(result.total)}. The real total is ${formatRate(realTotal)}.`;

  const dropped = droppedEquipment(equipment, result.rows);

  // One shape for both kinds of result, with a text mark so no change relies on color.
  const tableRows = result.rows.map((row, index) => {
    const empty = 'wavelengthId' in row ? row.wavelengthId === null : row.wavelengths === null;
    const repeated = result.rows.findIndex((other) => other.equipmentId === row.equipmentId) !== index;
    return {
      key: `${row.equipmentId}-${index}`,
      equipmentId: row.equipmentId,
      name: row.name,
      capacityG: row.capacityG,
      cell: 'band' in row ? (row.band ? `${row.band}-band` : '–') : (row.wavelengths ?? '–'),
      marks: [
        row.equipmentId === picked ? 'picked' : '',
        repeated ? 'copy' : '',
        empty ? 'none lit yet' : '',
      ].filter(Boolean),
    };
  });

  const summaryRows = [
    { label: 'Equipment only', rows: equipment.length, total: realTotal, note: 'Nothing went wrong.' },
    ...(['inner', 'left'] as const).map((kind) => {
      const made = report(equipment, wavelengths, kind, false);
      return {
        label: `${kind === 'inner' ? 'INNER' : 'LEFT'} JOIN wavelengths`,
        rows: made.rows.length,
        total: made.total,
        note:
          kind === 'inner'
            ? 'Repeated boxes add capacity; the new router is dropped.'
            : 'The router is back; the repeated boxes still add capacity.',
      };
    }),
    ...(['left', 'inner'] as const).map((kind) => {
      const made = report(equipment, wavelengths, kind, true);
      return {
        label: `Count lasers first, then ${kind === 'inner' ? 'INNER' : 'LEFT'} JOIN`,
        rows: made.rows.length,
        total: made.total,
        note: kind === 'left' ? 'Nothing went wrong.' : 'No copies, but the new router is dropped.',
      };
    }),
  ];

  const siteOf = (id: number) => equipment.find((box) => box.id === id)?.site ?? '';
  const idsOf = (groupRows: { equipmentId: number }[]) => groupRows.map((row) => siteOf(row.equipmentId)).join(' and ') || 'none';
  const filterRows = [
    { label: 'HAVING COUNT(*) > 1', result: idsOf(having(wavelengthsPerEquipment(wavelengths), 1)) },
    {
      label: "WHERE w.band = 'C', then HAVING COUNT(*) > 1",
      result: idsOf(having(wavelengthsPerEquipment(wavelengths, (wave) => wave.band === 'C'), 1)),
    },
  ];

  const showPick = step === 1 || step === 2;
  const showSwitch = step === 2 || step === 4;

  const art = (
    <>
      {step > 0 && step !== 3 && <FanOut equipment={equipment} result={result} picked={picked} />}
      <Topology network={network} focusNodes={pickedBox ? [pickedBox.site] : []} label="Where the picked box sits" />

      {step === 0 && (
        <div className="learn-pair">
          <table className="learn-table">
            <caption>equipment</caption>
            <thead><tr><th scope="col">id</th><th scope="col">Box</th><th scope="col">Can carry</th></tr></thead>
            <tbody>
              {equipment.map((box) => (
                <tr key={box.id}><td>{box.id}</td><td>{box.name}</td><td>{formatRate(box.capacityG)}</td></tr>
              ))}
            </tbody>
          </table>
          <table className="learn-table">
            <caption>wavelengths (one row per laser lit)</caption>
            <thead><tr><th scope="col">id</th><th scope="col">equipment_id</th><th scope="col">Band</th></tr></thead>
            <tbody>
              {wavelengths.map((wave) => (
                <tr key={wave.id}><td>{wave.id}</td><td>{wave.equipmentId}</td><td>{wave.band}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showPick && (
        <table className="learn-table learn-orders">
          <caption>Boxes. Press one to find it on the map.</caption>
          <thead><tr><th scope="col">Box</th><th scope="col">Can carry</th><th scope="col">Lasers lit</th></tr></thead>
          <tbody>
            {equipment.map((box, index) => (
              <tr key={box.id}>
                <td>
                  <button type="button" aria-pressed={picked === box.id} onClick={() => setPicked(picked === box.id ? null : box.id)}>
                    {box.name}
                  </button>
                </td>
                <td>{formatRate(box.capacityG)}</td>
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
          Count lasers first
        </label>
      )}

      {step === 3 && (
        <div className="learn-control">
          <span id="joins-filter-label">Filters (these groups use the INNER join)</span>
          <div className="learn-checks" role="group" aria-labelledby="joins-filter-label">
            <label className="learn-check">
              <input type="checkbox" checked={whereC} disabled={whereCount} onChange={(event) => setWhereC(event.target.checked)} />
              WHERE C-band lasers only
            </label>
            <label className="learn-check">
              <input type="checkbox" checked={havingMore} disabled={whereCount} onChange={(event) => setHavingMore(event.target.checked)} />
              HAVING more than one laser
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
            <caption>Lasers per box{whereC ? ', C-band only' : ''}{havingMore ? ', more than one' : ''}</caption>
            <thead><tr><th scope="col">Box</th><th scope="col">Lasers</th></tr></thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.equipmentId}><td>{nameOf(group.equipmentId)}</td><td>{group.wavelengths}</td></tr>
              ))}
              {groups.length === 0 && <tr><td colSpan={2}>No boxes match.</td></tr>}
            </tbody>
          </table>
        )
      ) : step > 0 ? (
        <table className="learn-table">
          <caption>{result.mode === 'counted' ? 'Boxes joined to their laser counts' : 'Boxes joined to wavelengths'}</caption>
          <thead>
            <tr>
              <th scope="col">Box</th>
              <th scope="col">Can carry</th>
              <th scope="col">{result.mode === 'counted' ? 'Lasers' : 'Laser'}</th>
              <th scope="col">Note</th>
            </tr>
          </thead>
          <tbody>
            {tableRows.map((row) => (
              <tr key={row.key} className={row.equipmentId === picked ? 'is-picked' : undefined}>
                <td>{row.name}</td>
                <td>{formatRate(row.capacityG)}</td>
                <td>{row.cell}</td>
                <td>{row.marks.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      {showPick && pickedBox && (
        <p className="learn-pick">
          {appearsText(pickedBox.name, result.rows.filter((row) => row.equipmentId === pickedBox.id).length)}
        </p>
      )}

      {step > 0 && step !== 3 && dropped.length > 0 && (
        <p className="learn-pick">Dropped: {dropped.map((box) => box.name).join(', ')}.</p>
      )}

      {step > 0 && (
        <pre className="learn-sql" aria-label="The SQL for this table">
          {queryText({
            kind: step === 3 ? 'groups' : 'total',
            join: joinInUse,
            countFirst: step === 4 && countFirst,
            where: whereC,
            having: havingMore,
            whereCount,
          })}
        </pre>
      )}

      <p className="learn-total" role="status">
        {step === 0
          ? `The boxes can carry ${formatRate(realTotal)} in all.`
          : step === 3
            ? whereCount
              ? 'That query fails.'
              : `${groups.length} ${groups.length === 1 ? 'box' : 'boxes'} returned.`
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
        <caption>Which boxes each filter returns</caption>
        <thead><tr><th scope="col">Filter</th><th scope="col">Boxes returned</th></tr></thead>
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
      kicker="Chapter 3 · Inventory"
      step={step}
      onStep={setStep}
      art={art}
      readAll={readAll}
      notes={<p className="story-model-note">{data.dialectNote}</p>}
    />
  );
}
