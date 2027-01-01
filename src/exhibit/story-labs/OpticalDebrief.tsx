import {
  OPTICAL_DEBRIEF_ID, OPTICAL_HASH, opticalOutcome, runOptical, type OpticalInputs,
} from '../../lib/optical-restoration';
import { ExhibitLink } from '../nav';
import { SectionLabel } from '../SectionLabel';
import { WorkshopFlow } from '../WorkshopFlow';
import { rateWords } from './shared';

export function OpticalDebrief({
  inputs, completed, example,
}: {
  inputs: OpticalInputs;
  completed: ReturnType<typeof runOptical>;
  example: boolean;
}) {
  const spent = opticalOutcome(completed);
  const other = opticalOutcome(runOptical({ ...inputs, strategy: inputs.strategy ? undefined : 'reserve' }, 'restore'));
  const [wait, reserve] = inputs.strategy ? [other, spent] : [spent, other];
  const reservedCells = reserve.backup ? reserve.backup.width * reserve.backup.path.length : 0;
  const workingCells = wait.working.width * wait.working.path.length;
  const rows = [
    { ...wait, label: 'Find capacity after the cut', chosen: !inputs.strategy, cells: 0 },
    { ...reserve, label: 'Reserve a separate backup', chosen: !!inputs.strategy, cells: reservedCells },
  ];

  return (
    <div className="optical-debrief" id={OPTICAL_DEBRIEF_ID} role="region" aria-labelledby="optical-debrief-title">
      <SectionLabel id={OPTICAL_DEBRIEF_ID} className="lab-kicker" note={example ? 'Worked example' : 'Your run'} />
      <h3 id="optical-debrief-title">What would you hold in reserve?</h3>
      <p>
        {reservedCells > 0
          ? `Holding ${reservedCells} extra slot-spans (one slot held on one span) kept a full-rate path available when the working fiber failed. Waiting used less spectrum before the cut, but the controller had to find and allocate a detour afterward.`
          : 'Neither design could set aside full-rate protection under this traffic load. The reserve attempt held nothing, so both designs had to search for capacity after the cut.'}
      </p>
      <WorkshopFlow label="Compare the same cut · snapshots, not elapsed time" steps={[
        ['Wait: at the cut', rateWords(wait.atCut)],
        ['Reserve: at the cut', rateWords(reserve.atCut)],
        ['Spectrum held only by reserve', `${reservedCells} slot-spans`],
      ]} />
      <figure className="optical-tradeoff signal-instrument">
        <figcaption>Same service, same background traffic, same cut. Each square is one spectrum slot held on one span.</figcaption>
        <div className="optical-tradeoff-rows">
          {rows.map((row) => (
            <div key={row.label} className="optical-tradeoff-row" data-chosen={!example && row.chosen ? 'true' : undefined}>
              <h4>{row.label}</h4>
              <p className="lab-kicker">{example ? 'Worked comparison' : row.chosen ? 'Your strategy' : 'Alternative · rerun'}</p>
              <dl>
                <div>
                  <dt>Spectrum held before the cut</dt>
                  <dd>
                    <div className="optical-slot-cells" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${workingCells + reservedCells}, 1fr)` }}>
                      {Array.from({ length: workingCells + reservedCells }, (_, index) => (
                        <span key={index} data-slot={index < workingCells ? 'working' : index < workingCells + row.cells ? 'reserved' : 'unused'} />
                      ))}
                    </div>
                    <strong>{workingCells} working · {row.cells} held for backup</strong>
                    {row.backup && (
                      <small>Slots {row.backup.start}–{row.backup.start + row.backup.width - 1} on {row.backup.path.join(' + ')}</small>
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
      <p className="optical-note">The model switches to a surviving reservation in the cut step. It does not simulate timing, packet loss, or hitless protection (switching with no lost data). Held slots cannot be allocated to another service in this model.</p>
      <ExhibitLink className="exhibit-beat-link" hash="#showcase">
        Next: how data becomes light <span aria-hidden="true">→</span>
      </ExhibitLink>
      <p className="optical-note">Want the price of this first? <ExhibitLink hash="#cost">Compare fiber and cloud costs</ExhibitLink> starts with <ExhibitLink hash="#link-price">this link, with and without its backup</ExhibitLink>. Its cost calculator then uses a separate single-link example, which does not price this backup.</p>
      {example && <p><ExhibitLink hash={OPTICAL_HASH}>Run the drill with your own strategy</ExhibitLink></p>}
    </div>
  );
}
