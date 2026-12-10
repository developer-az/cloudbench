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
            <span className="lab-total-strike">{formatRate(result.total).split(' ')[0]}</span>
            <i>{formatRate(result.total).split(' ')[1]}</i>
          </p>
          <p className="lab-label">the report</p>
        </div>
        <div className="lab-total">
          <p className="lab-total-num">
            {formatRate(real).split(' ')[0]}
            <i>{formatRate(real).split(' ')[1]}</i>
          </p>
          <p className="lab-label">the real answer</p>
        </div>
      </div>

      <FanOut equipment={equipment} result={result} picked={picked} />

      <div className="lab-split lab-split--even">
        <table className="lab-table">
          <caption>Boxes. Press one to find it in the bars.</caption>
          <thead>
            <tr>
              <th scope="col">Box</th>
              <th scope="col">Can carry</th>
              <th scope="col">Lit</th>
              <th scope="col">In report</th>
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
                  >
                    {box.name}
                  </button>
                </td>
                <td>{formatRate(box.capacityG)}</td>
                <td>{copies[index]!.copies}</td>
                <td>{appearances(box.id) === 0 ? 'missing' : `${appearances(box.id)}×`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <pre className="lab-code" aria-label="The SQL behind this total">
          {sql}
        </pre>
      </div>

      <p className="lab-note">{data.dialectNote}</p>
      <SourceLine ids={['pg-join', 'waveserver']} sources={data.sources} />
      <LabStatus>{verdict}</LabStatus>
    </div>
  );
}
