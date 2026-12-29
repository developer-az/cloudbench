import {
  OPTICAL_DEBRIEF_ID, OPTICAL_HASH, OPTICAL_SERVICE, opticalOutcome, runOptical, type OpticalInputs,
} from '../../lib/optical-restoration';
import { nodeName, pathKm, pathNodes } from '../../lib/rwa';
import { ExhibitLink } from '../nav';
import { rateWords } from './shared';

export function OpticalDebrief({
  inputs, completed, example,
}: {
  inputs: OpticalInputs;
  completed: ReturnType<typeof runOptical>;
  example: boolean;
}) {
  const { network } = completed.start!;
  const spent = opticalOutcome(completed);
  const other = opticalOutcome(runOptical({ ...inputs, strategy: inputs.strategy ? undefined : 'reserve' }, 'restore'));
  const [wait, reserve] = inputs.strategy ? [other, spent] : [spent, other];
  const reservedCells = reserve.backup ? reserve.backup.width * reserve.backup.path.length : 0;
  const backupRoute = reserve.backup
    ? `${pathNodes(network, OPTICAL_SERVICE.from, reserve.backup.path).map((id) => nodeName(network, id)).join(' → ')}, ${pathKm(network, reserve.backup.path)} km`
    : '';
  const workingCells = wait.working.width * wait.working.path.length;
  const rows = [
    { ...wait, label: 'Find capacity after the cut', chosen: !inputs.strategy, cells: 0 },
    { ...reserve, label: 'Reserve a separate backup', chosen: !!inputs.strategy, cells: reservedCells },
  ];

  return (
    <div className="optical-debrief" id={OPTICAL_DEBRIEF_ID} role="region" aria-labelledby="page-title">
      <p className="lab-kicker">{example ? 'Worked example' : 'Your run'}</p>
      <h2 id="optical-debrief-title">{reservedCells > 0 ? 'A backup uses more fiber before anything breaks.' : 'No room for a backup here.'}</h2>
      <p>
        {reservedCells > 0
          ? `Keeping ${reservedCells} extra squares in reserve meant a full-speed path was ready when the working fiber failed. Waiting used less space before the cut, but the controller had to find a detour afterward.`
          : 'Neither design could set aside full-rate protection under this traffic load. The reserve attempt held nothing, so both designs had to search for capacity after the cut.'}
      </p>
      <figure className="optical-tradeoff signal-instrument">
        <figcaption>Same service, same background traffic, same cut. Each square is one lane of color (a slot) held on one stretch of fiber.</figcaption>
        <div className="optical-tradeoff-rows">
          {rows.map((row) => (
            <div key={row.label} className="optical-tradeoff-row" data-chosen={!example && row.chosen ? 'true' : undefined}>
              <h4>{row.label}</h4>
              {!example && <p className="lab-kicker">{row.chosen ? 'Your choice' : 'The other choice, rerun'}</p>}
              <dl>
                <div>
                  <dt>Space held before the cut</dt>
                  <dd>
                    <div className="optical-slot-cells" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${workingCells + reservedCells}, 1fr)` }}>
                      {Array.from({ length: workingCells + reservedCells }, (_, index) => (
                        <span key={index} data-slot={index < workingCells ? 'working' : index < workingCells + row.cells ? 'reserved' : 'unused'} />
                      ))}
                    </div>
                    <strong>{workingCells} working · {row.cells} held for backup</strong>
                    {row.backup && (
                      <small>{backupRoute} · slots {row.backup.start}–{row.backup.start + row.backup.width - 1}</small>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Service at the cut → end of run</dt>
                  <dd>
                    <svg className="optical-tradeoff-signal" viewBox="0 0 220 14" preserveAspectRatio="none" aria-hidden="true">
                      {row.atCut > 0 ? <path className="signal-line" d="M2 7 H218" /> : <>
                        <path className="signal-line is-cut" d="M2 7 H90" />
                        <path className={`signal-line${row.after === 0 ? ' is-cut' : ''}`} d="M112 7 H218" />
                      </>}
                    </svg>
                    <strong>{rateWords(row.atCut)} → {rateWords(row.after)}</strong><small>{row.outcome}</small>
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </figure>
      <p className="optical-note">The model switches to a surviving reservation in the cut step. It does not simulate how long the switch takes or whether any data is lost. Held slots cannot be allocated to another service in this model.</p>
      {example && <p><ExhibitLink hash={OPTICAL_HASH}>Run the drill yourself</ExhibitLink></p>}
    </div>
  );
}
