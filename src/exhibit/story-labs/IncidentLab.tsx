import { useMemo, useState } from 'react';
import incidentRaw from '../../data/learn-incident.json';
import lightRaw from '../../data/learn-light.json';
import { alarmsFor, correlate } from '../../lib/alarms';
import { act, initialState, nodeName, type SimState } from '../../lib/rwa';
import type { LearnIncidentModule, LearnLightModule } from '../../types';
import { Topology } from '../../charts/Topology';
import { hoverOpen } from '../hoverIntent';
import { DrillDifference, LabHead, LabStatus, SourceLine } from './shared';

const incident = incidentRaw as unknown as LearnIncidentModule;
const light = lightRaw as unknown as LearnLightModule;
const rates = light.rates;

function lit(): SimState {
  let state = initialState(light.network);
  state = act(state, { type: 'provision', request: { id: 'P1', from: 'ASH', to: 'COL', gbps: 1600 } }, rates);
  state = act(state, { type: 'provision', request: { id: 'P2', from: 'ASH', to: 'COL', gbps: 800 } }, rates);
  return state;
}

/** Click a span to cut it, read which alarms share that cause, then approve a restoration. */
export function IncidentLab() {
  const base = useMemo(() => lit(), []);
  const [state, setState] = useState<SimState>(base);
  const [cut, setCut] = useState<string | null>(null);

  const alarms = cut ? alarmsFor(base.network, base.lightpaths, cut, incident.background) : [];
  const correlation = cut ? correlate(alarms, base.network, base.lightpaths, cut) : null;
  const proposal = state.proposals[0];

  const cutSpan = (spanId: string) => {
    setCut(spanId);
    setState(act(base, { type: 'fail', spanId }, rates));
  };

  const reset = () => {
    setCut(null);
    setState(base);
  };

  return (
    <div className="lab lab--incident">
      <LabHead
        name="Fiber cut"
        madeUp="Chesapeake Wave, the two wavelengths, the cut and the alarms are invented. The suggestion is ordinary code, not a Ciena product."
      />
      <DrillDifference />
      <p className="lab-hint">Cut one span, a stretch of fiber between two sites. The alarms that share it are explained. The one that does not is left alone.</p>
      <div className="lab-split">
        <div className="lab-art">
          <Topology
            network={state.network}
            lightpaths={state.lightpaths}
            focus={cut ? [cut] : []}
            label="Chesapeake Wave after the last action"
          />
        </div>
        <div className="lab-copy-col">
          <div className="lab-span-list" role="group" aria-label="Spans you can cut">
            {base.network.spans.map((span) => (
              <button
                key={span.id}
                type="button"
                className="lab-span"
                aria-pressed={cut === span.id}
                onClick={() => cutSpan(span.id)}
                {...hoverOpen(() => cutSpan(span.id))}
              >
                <b>{span.id}</b>
                {nodeName(base.network, span.a)} – {nodeName(base.network, span.z)}
                <small>{span.km} km</small>
              </button>
            ))}
          </div>
          <div className="lab-actions">
            <button
              type="button"
              className="lab-btn lab-btn--primary"
              disabled={!cut}
              onClick={() => setState((current) => act(current, { type: 'detect' }, rates))}
            >
              Suggest a restoration
            </button>
            <button
              type="button"
              className="lab-btn"
              disabled={!proposal}
              onClick={() => proposal && setState((current) => act(current, { type: 'approve', lightpathId: proposal.lightpathId }, rates))}
            >
              Approve it
            </button>
            <button type="button" className="lab-btn" onClick={reset}>
              Reset
            </button>
          </div>
        </div>
      </div>

      {correlation ? (
        <div className="lab-alarms">
          <div className="lab-cause">
            <p className="lab-kicker">One cause</p>
            <h4 className="lab-title">{correlation.root.text}</h4>
            <div className="lab-alarm-stats">
              <div className="lab-alarm-stat">
                <span className="lab-alarm-num">{correlation.explained.length}</span>
                <span className="lab-alarm-cap">alarms explained</span>
              </div>
              <div className="lab-alarm-stat is-quiet">
                <span className="lab-alarm-num">{correlation.unexplained.length}</span>
                <span className="lab-alarm-cap">left over</span>
              </div>
            </div>
            <ul>
              {correlation.explained.map((alarm) => (
                <li key={alarm.id}>
                  <span className={`lab-sev is-${alarm.severity}`}>{alarm.severity}</span>
                  <span>
                    {nodeName(base.network, alarm.node)}: {alarm.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="lab-kicker">Not this cut</p>
            <h4 className="lab-title">Left alone</h4>
            {correlation.unexplained.length === 0 ? (
              <p className="lab-note">Every alarm on the screen is explained by the span you cut.</p>
            ) : (
              <ul>
                {correlation.unexplained.map((alarm) => (
                  <li key={alarm.id}>
                    <span className={`lab-sev is-${alarm.severity}`}>{alarm.severity}</span>
                    <span>
                      {nodeName(base.network, alarm.node)}: {alarm.text}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="lab-empty">
          <span className="lab-empty-mark" aria-hidden="true" />
          <p>No span is cut. Pick one from the list and the alarms that share it will be explained here.</p>
        </div>
      )}

      {proposal ? (
        <p className="lab-note">
          Suggested for {proposal.lightpathId}: {proposal.chosen.path.join(' + ')} at{' '}
          {proposal.chosen.fit.rate.gbps >= 1000
            ? `${proposal.chosen.fit.rate.gbps / 1000} Tb/s`
            : `${proposal.chosen.fit.rate.gbps} Gb/s`}
          .{proposal.warnings[0] ? ` ${proposal.warnings[0]}` : ''}
        </p>
      ) : null}

      <SourceLine ids={['bp-platform']} sources={incident.sources} />
      <LabStatus>
        {cut
          ? `${correlation?.explained.length ?? 0} alarms explained by ${cut}. ${correlation?.unexplained.length ?? 0} left over. ${state.message}`
          : 'No span is cut.'}
      </LabStatus>
    </div>
  );
}
