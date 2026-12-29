import { useState } from 'react';
import joinsRaw from '../../data/learn-joins.json';
import { FanOut } from '../../charts/FanOut';
import {
  copiesPerEquipment,
  droppedEquipment,
  formatRate,
  queryText,
  report,
  sumCapacity,
  type JoinKind,
} from '../../lib/joins';
import type { LearnJoinsModule } from '../../types';
import { hoverOpen } from '../hoverIntent';
import { LabHead, LabStatus, Seg, SourceLine } from './shared';

const data = joinsRaw as unknown as LearnJoinsModule;

/** Join the boxes to their lit wavelengths and watch the capacity total inflate, then fix it. */
export function JoinsLab() {
  const { equipment, wavelengths } = data;
  const [join, setJoin] = useState<JoinKind>('inner');
  const [countFirst, setCountFirst] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);

  const real = sumCapacity(equipment);
  const result = report(equipment, wavelengths, join, countFirst);
  const dropped = droppedEquipment(equipment, result.rows);
  const copies = copiesPerEquipment(equipment, wavelengths);
  const right = result.total === real;
  const sql = queryText({ kind: 'total', join, countFirst, where: false, having: false, whereCount: false });
  const appearances = (id: number) => result.rows.filter((row) => row.equipmentId === id).length;

  const verdict = right
    ? `The report says ${formatRate(result.total)}, which matches the real ${formatRate(real)}.`
    : result.total > real
      ? `The report says ${formatRate(result.total)}: ${formatRate(result.total - real)} too much, because boxes are counted once per lit wavelength${dropped.length ? ' and one box is dropped' : ''}.`
      : `The report says ${formatRate(result.total)}: ${formatRate(real - result.total)} short, because ${dropped.map((box) => box.name).join(', ')} has no lit wavelength and the join drops it.`;

  return (
    <div className="lab lab--joins">
      <LabHead
        name="Fan-out overcount"
        madeUp="Chesapeake Wave, its sites and which wavelengths are lit are invented. Box capacities are Ciena's published figures."
      />

      <div className="lab-controls">
        <Seg
          label="Join"
          value={join}
          options={[
            { value: 'inner', label: 'INNER JOIN' },
            { value: 'left', label: 'LEFT JOIN' },
          ]}
          onChange={setJoin}
        />
        <div className="lab-field">
          <span className="lab-label">Fix</span>
          <button type="button" className="lab-toggle" aria-pressed={countFirst} onClick={() => setCountFirst(!countFirst)}>
            Count wavelengths first
          </button>
        </div>
      </div>

      <div className="lab-totals" aria-hidden="true">
        <div className={`lab-total${right ? '' : ' is-wrong'}`}>
          <p className="lab-total-num">
            <span className="lab-total-strike">{formatRate(result.total).split(' ')[0]}</span>{' '}
            <i>{formatRate(result.total).split(' ')[1]}</i>
          </p>
          <p className="lab-label">the report</p>
        </div>
        <div className="lab-total">
          <p className="lab-total-num">
            {formatRate(real).split(' ')[0]}{' '}
            <i>{formatRate(real).split(' ')[1]}</i>
          </p>
          <p className="lab-label">the real answer</p>
        </div>
        <div className="lab-total lab-total--delta">
          <p className={`lab-total-num${right ? '' : ' is-delta'}`}>
            {right ? 'match' : `${result.total > real ? '+' : '−'}${formatRate(Math.abs(result.total - real))}`}
          </p>
          <p className="lab-label">{right ? 'no gap' : result.total > real ? 'over' : 'short'}</p>
        </div>
      </div>

      <div className="lab-scroll">
        <FanOut equipment={equipment} result={result} picked={picked} />
      </div>

      <div className="lab-split lab-split--even">
        <table className="lab-table lab-table--joins">
          <caption>Boxes. Point at or tap one to find it in the bars.</caption>
          <thead>
            <tr>
              <th scope="col">Box</th>
              <th scope="col" className="lab-num-col">Capacity</th>
              <th scope="col" className="lab-num-col">Lit</th>
              <th scope="col" className="lab-num-col">Counted</th>
            </tr>
          </thead>
          <tbody>
            {equipment.map((box, index) => (
              <tr key={box.id} className={picked === box.id ? 'is-picked' : undefined}>
                <td>
                  <button
                    type="button"
                    className="lab-cell-btn"
                    aria-pressed={picked === box.id}
                    onClick={() => setPicked(picked === box.id ? null : box.id)}
                    {...hoverOpen(() => setPicked(box.id))}
                  >
                    {box.name}
                  </button>
                </td>
                <td className="lab-num">{formatRate(box.capacityG)}</td>
                <td className="lab-num">{copies[index]!.copies}</td>
                <td className="lab-num">{appearances(box.id) === 0 ? <span className="lab-badge is-bad">missing</span> : `${appearances(box.id)}×`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="lab-query">
          <p className="lab-query-head">
            <span className="lab-query-dot" aria-hidden="true" />
            The query behind this total
          </p>
          <pre className="lab-code" aria-label="The SQL behind this total">
            {sql}
          </pre>
          <p className="lab-note">{data.dialectNote}</p>
        </div>
      </div>

      <SourceLine ids={['pg-join', 'waveserver']} sources={data.sources} />
      <LabStatus>{verdict}</LabStatus>
    </div>
  );
}
