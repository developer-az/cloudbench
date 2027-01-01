import { useMemo, useRef, useState } from 'react';
import { Spectrum, SpectrumKey } from '../../charts/Spectrum';
import { Topology } from '../../charts/Topology';
import lightData from '../../data/learn-light.json';
import {
  OPTICAL_CUT, OPTICAL_DEBRIEF_HASH, OPTICAL_DEFAULT, OPTICAL_HASH, OPTICAL_ID, OPTICAL_LOADS, OPTICAL_RATES,
  OPTICAL_SERVICE, OPTICAL_STAGES, opticalBackup, opticalReplayHash, parseOpticalReplay, routeBoard, runOptical, shorterRouteNote,
  type OpticalInputs, type OpticalStage,
} from '../../lib/optical-restoration';
import { assessRestoration, commonFree, longestRun, nodeName, pathKm, pathNodes, type Network } from '../../lib/rwa';
import { ExhibitLink, useExhibitNav } from '../nav';
import { SectionLabel } from '../SectionLabel';
import { ModelCell } from '../ModelCell';
import { OpticalDebrief } from './OpticalDebrief';
import { RouteBoard } from './RouteBoard';
import { rateWords, SourceLine } from './shared';
import './optical-restoration.css';

const STAGE_LABEL: Record<OpticalStage, string> = {
  start: 'Brief', provision: 'On air', cut: 'Fiber cut', restore: 'Recovery',
};
const slotLabel = (start: number, width: number) => `${start}–${start + width - 1}`;
const slotCount = (count: number) => `${count} ${count === 1 ? 'slot' : 'slots'}`;
const pathLabel = (network: Network, path: string[]) =>
  pathNodes(network, OPTICAL_SERVICE.from, path).map((id) => nodeName(network, id)).join(' → ');

const SIGNAL_LABELS = {
  spans: { L1: [151, 85], L2: [403, 75], L3: [130, 251], L4: [396, 232], L5: [207, 146], L6: [330, 182] },
  nodeLabelAbove: 'COL',
} as const;

export function OpticalRestoration({ request, debriefRequested }: {
  request?: { hash: string; nonce: number } | null;
  debriefRequested: boolean;
}) {
  return (
    <div className="optical-drill lab" id={OPTICAL_ID} role="region" aria-labelledby="optical-drill-title">
      <header className="optical-drill-head">
        <SectionLabel id={OPTICAL_ID} className="lab-kicker" note="Modeled" />
        <h2 id="optical-drill-title">Keep Chesapeake Wave online.</h2>
        <p className="drill-deck">You’re on shift at Chesapeake Wave, a made-up operator. Light the Ashburn–Columbia service, then bring it back when the working fiber is cut.</p>
      </header>
      <OpticalConsole key={request?.nonce ?? 0} hash={request?.hash ?? OPTICAL_HASH} debriefRequested={debriefRequested} />
    </div>
  );
}

function OpticalConsole({ hash, debriefRequested }: { hash: string; debriefRequested: boolean }) {
  const { navigate } = useExhibitNav();
  const replay = useMemo(() => parseOpticalReplay(hash), [hash]);
  const [inputs, setInputs] = useState(replay?.inputs ?? OPTICAL_DEFAULT);
  const [completed, setCompleted] = useState<OpticalStage>(replay?.stage ?? 'start');
  const [view, setView] = useState<OpticalStage>(completed);
  const [picked, setPicked] = useState<string>();
  const [shareMessage, setShareMessage] = useState('');
  const [showNotice, setShowNotice] = useState(hash !== OPTICAL_HASH);
  const shareInput = useRef<HTMLInputElement>(null);
  const sharePanel = useRef<HTMLDetailsElement>(null);
  const settings = useRef<HTMLDetailsElement>(null);
  const diagnostics = useRef<HTMLDetailsElement>(null);
  const mainAction = useRef<HTMLButtonElement>(null);
  const frames = useMemo(() => runOptical(inputs, completed), [inputs, completed]);
  const frame = frames[view]!;
  const { network } = frame;
  const backup = opticalBackup(frame);
  const switched = view === 'cut' && backup?.state === 'up';
  const active = switched ? backup : frame.lightpaths[0];
  const proposal = frame.proposals[0];
  const assessment = view === 'cut' && !switched && active ? assessRestoration(network, active, OPTICAL_RATES) : null;
  const options = assessment?.options ?? [];
  const recommendation = proposal?.chosen.path.join(',');
  const chosenKey = picked ?? recommendation ?? options[0]?.path.join(',');
  const inspected = options.find((option) => option.path.join(',') === chosenKey);
  const inspectedOriginal = assessment && chosenKey === 'original';
  const spectrumPath = inspected?.path ?? active?.path;
  const spectrumNetwork = inspected ? assessment!.network : network;
  const place = inspected
    ? inspected.fit && { start: inspected.fit.start, width: inspected.fit.rate.slots }
    : active?.state === 'up' ? { start: active.start, width: active.width } : null;
  const rows = routeBoard(frame, inputs.rate);
  const live = rows.find((row) => row.state === 'carrying');
  // Before and after the decision a selected route is only highlighted; during it, the spectrum view follows along.
  const boardKey = assessment ? (inspectedOriginal ? OPTICAL_CUT : chosenKey) : picked;
  const boardPath = rows.find((row) => row.key === boardKey)?.path;
  const carriedAt = (stage: OpticalStage) => {
    const at = frames[stage];
    const spare = opticalBackup(at);
    return at?.lightpaths[0]?.state === 'up' ? at.lightpaths[0].gbps : stage === 'cut' && spare?.state === 'up' ? spare.gbps : 0;
  };
  const historic = view !== completed;
  const phase = OPTICAL_STAGES.indexOf(completed);
  const replayHash = opticalReplayHash(inputs, completed);
  const shareUrl = new URL(replayHash, window.location.href).href;
  const requested = OPTICAL_RATES.find((rate) => rate.gbps === inputs.rate)!;
  const blocked = view === 'cut' && !proposal && !switched;
  const terminal = view === 'restore' || blocked || switched;
  const readyToDebrief = !!frames.restore || (!!frames.cut && frames.cut.proposals.length === 0);
  const whyNotShorter = view === 'cut' || view === 'restore' ? shorterRouteNote(frames) : null;
  const timeline = opticalBackup(frames.provision) ? OPTICAL_STAGES.slice(0, 3) : OPTICAL_STAGES;
  const action = historic ? 'Return to latest step'
    : terminal ? 'Next: compare with a backup'
      : view === 'start' ? `Light ${rateWords(inputs.rate)}`
      : view === 'provision' ? `Cut the working fiber (${OPTICAL_CUT})`
        : `Restore at ${rateWords(proposal!.chosen.fit.rate.gbps)}`;
  const title = view === 'start' ? 'A customer needs a link.'
    : view === 'provision' ? 'The service is on air.'
      : switched ? 'The backup now carries the service.'
        : view === 'cut' ? 'The working fiber is cut.'
        : active?.gbps === inputs.rate ? 'Service restored at full rate.' : 'Service restored at a reduced rate.';
  const summary = view === 'start' ? `${rateWords(inputs.rate)} requested between Ashburn and Columbia.`
    : view === 'provision' ? 'Traffic is flowing on the direct route. See what happens when that span (one stretch of fiber) fails.'
      : blocked ? 'No feasible restoration. Every surviving route is out of reach or lacks a wide enough shared spectrum block.'
        : switched ? 'The working fiber is cut. Its reserved detour survived, so no new slots had to be found.'
          : view === 'cut' && proposal
          ? `The controller found a ${proposal.chosen.km} km detour: ${pathLabel(network, proposal.chosen.path)}. It can carry ${rateWords(proposal.chosen.fit.rate.gbps)}.`
          : `${rateWords(active!.gbps)} is flowing again. The cut span is still down.`;

  function selectStage(next: OpticalStage) {
    setView(next);
    setPicked(undefined);
    setShareMessage('');
    if (diagnostics.current) diagnostics.current.open = false;
  }

  function advance() {
    if (historic) {
      selectStage(completed);
      return;
    }
    if (terminal) {
      navigate(OPTICAL_DEBRIEF_HASH);
      return;
    }
    const next = OPTICAL_STAGES[phase + 1];
    if (!next) return;
    setShowNotice(false);
    setCompleted(next);
    selectStage(next);
  }

  function reset() {
    setCompleted('start');
    selectStage('start');
    setShowNotice(false);
    requestAnimationFrame(() => {
      if (settings.current) settings.current.open = true;
      mainAction.current?.focus();
    });
  }

  async function copyReplay() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareMessage('Replay link copied.');
    } catch {
      if (sharePanel.current) sharePanel.current.open = true;
      shareInput.current?.focus();
      shareInput.current?.select();
      setShareMessage('Copy the selected replay address.');
    }
  }

  return (
    <>
      {showNotice && (
        <p className="optical-notice" role={replay ? 'status' : 'alert'}>
          {replay ? 'Replay loaded. Use the timeline to revisit the recorded steps.'
            : 'This replay link is invalid, unsupported, or asks for an impossible action. A fresh drill is ready.'}
        </p>
      )}
      <ol className={`optical-timeline${timeline.length === 3 ? ' optical-timeline--protected' : ''}`} aria-label="Drill timeline">
        {timeline.map((stage) => (
          <li key={stage}>
            <button type="button" disabled={!frames[stage]} aria-current={stage === view ? 'step' : undefined}
              onClick={() => selectStage(stage)}>
              {STAGE_LABEL[stage]}
              <small>{!frames[stage] ? 'Not run yet' : stage === 'start' ? `${inputs.rate} Gb/s wanted` : `${carriedAt(stage)} Gb/s carried`}</small>
            </button>
          </li>
        ))}
      </ol>

      <div className="optical-workspace">
        <div className="optical-brief"><div className="optical-controls">
          <p className="lab-kicker">Service {OPTICAL_SERVICE.id}</p>
          <div className="optical-beat" role="status" aria-atomic="true">
            <h3>{title}</h3>
            <p>{summary}</p>
            {active && <div className={`optical-readout${active.state === 'down' ? ' is-down' : ''}`}>
              <strong>{active.state === 'up' ? rateWords(active.gbps) : '0 Gb/s carrying traffic'}</strong>
              <p>{pathLabel(network, active.path)} · {active.path.join(' + ')} · {pathKm(network, active.path)} km</p>
              <p>{active.state === 'up' ? 'Allocated' : 'Previous allocation'}: slots {slotLabel(active.start, active.width)}</p>
            </div>}
          </div>
          <dl className="console-state" aria-label="Service state at this step">
            <div><dt>Carried now</dt><dd>{live ? active!.gbps : 0} <small>of {inputs.rate} Gb/s</small></dd></div>
            <div><dt>Active path</dt><dd>{live ? live.path.join(' → ') : 'None'}</dd></div>
            <div data-alarm={!network.spans.find((span) => span.id === OPTICAL_CUT)?.up || undefined}><dt>Working fiber {OPTICAL_CUT}</dt>
              <dd>{network.spans.find((span) => span.id === OPTICAL_CUT)?.up ? 'Intact' : 'Cut'}</dd></div>
            <div><dt>Backup</dt><dd>{switched ? 'In use' : backup ? (backup.state === 'up' ? 'Held' : 'Lost') : 'None held'}</dd></div>
          </dl>
          {whyNotShorter && <p className="optical-why">{whyNotShorter}</p>}
          {view === 'provision' && <p className="optical-note">A slot is one narrow lane of color in the fiber. A signal needs the same free slots on every span it crosses.</p>}
          {view === 'provision' && inputs.strategy && (
            <p className="optical-note optical-reservation">
              <strong>{backup ? 'Backup held. ' : 'Backup unavailable. '}</strong>
              {frame.message}
            </p>
          )}
          <div className="lab-actions">
            <button type="button" className="exhibit-beat-link" ref={mainAction} onClick={advance}>{action} <span aria-hidden="true">→</span></button>
          </div>
        </div></div>
        <RouteBoard rows={rows} rate={inputs.rate} selected={boardKey}
          onSelect={(key) => setPicked(assessment ? (key === OPTICAL_CUT ? 'original' : key) : picked === key ? undefined : key)} />
        <div className="optical-lower">
        <div className="optical-map signal-instrument">
          <p className="lab-kicker">Chesapeake mesh <span> / 2D schematic with span distances</span></p>
          <Topology network={network} lightpaths={active ? [active] : []}
            focus={boardPath ?? inspected?.path ?? (view === 'start' ? [OPTICAL_CUT] : view === 'provision' ? backup?.path : undefined)}
            focusNodes={[OPTICAL_SERVICE.from, OPTICAL_SERVICE.to]} label="Modeled Chesapeake Wave mesh" signalLabels={SIGNAL_LABELS} />
          <p className="optical-note">{view === 'start' ? 'The amber rings mark the two service endpoints.'
            : switched ? '× marks the cut fiber. The amber line is the reserved path now carrying the service.'
              : view === 'cut' ? '× marks the cut fiber. The highlighted spans show the detour under review.'
                : backup ? 'Amber carries the service. The other highlighted spans mark the idle backup.'
                  : 'The solid amber line carries the service.'}</p>
        </div>
        <section id="optical-3d" className="drill-model-cell" aria-labelledby="optical-3d-title">
          <div>
            <h3 id="optical-3d-title" tabIndex={-1}>Turn the network in 3D</h3>
            <p>The same mesh from above, with span names. It follows the step and route you select.</p>
          </div>
          <ModelCell model={{ kind: 'network', network, active, focus: boardPath ?? inspected?.path ?? backup?.path, operator: true }} notes={<>
            <strong>Output · 3D model, not a map</strong>
            <span>Amber carries traffic, blue is the route under review, and a gap with × is the cut. Schematic positions.</span>
          </>} />
        </section>
        </div>
      </div>

      {phase === 0 && (
        <div className="optical-settings">
          <details className="optical-setup">
            <summary>Plan a backup (optional)</summary>
            <label className="optical-strategy">
              <input type="checkbox" checked={inputs.strategy === 'reserve'}
                onChange={(event) => setInputs({ ...inputs, strategy: event.target.checked ? 'reserve' : undefined })} />
              <span>
                <strong>Reserve a separate path before the cut</strong>
                <small>The default is to find capacity after the cut. Reserving holds a full-rate slot block on a path that shares no working spans, if one fits.</small>
              </span>
            </label>
          </details>
          <details className="optical-setup" ref={settings}>
            <summary>Change rate or background traffic</summary>
            <p className="optical-note">Heavier traffic can force a slower recovery or leave the service down.</p>
            <div className="optical-inputs">
              <label className="lab-select">
                <span className="lab-label">Requested rate</span>
                <select value={inputs.rate} onChange={(event) => setInputs({ ...inputs, rate: event.target.value === '400' ? 400 : 800 })}>
                  {OPTICAL_RATES.map((rate) => <option key={rate.gbps} value={rate.gbps}>{rateWords(rate.gbps)}</option>)}
                </select>
              </label>
              <label className="lab-select">
                <span className="lab-label">Background traffic</span>
                <select value={inputs.load} onChange={(event) => setInputs({ ...inputs, load: event.target.value as OpticalInputs['load'] })}>
                  {Object.entries(OPTICAL_LOADS).map(([load, label]) => <option key={load} value={load}>{label}</option>)}
                </select>
              </label>
            </div>
            <p className="optical-note">{requested.slots} adjacent slots required · modeled reach {requested.reachKm} km.</p>
          </details>
        </div>
      )}

      {spectrumPath && (
        <details className="optical-disclosure" ref={diagnostics}>
          <summary>{assessment ? 'Why this route? Explore alternatives and spectrum' : 'See the allocated spectrum'}</summary>
        <div className={`optical-inspection${assessment ? ' has-options' : ''}`}>
          {assessment && (
            <div>
              <h4>Restoration alternatives</h4>
              <p className="optical-note">The controller releases the old reservation for this check. It prefers the highest feasible rate, then the shortest route. Select any route to inspect its spectrum.</p>
              <ul className="optical-options">
                {options.map((option) => {
                  const key = option.path.join(',');
                  return (
                    <li key={key}>
                      <button type="button" aria-pressed={chosenKey === key} aria-controls="optical-route-spectrum"
                        onClick={() => setPicked(key)}>
                        <strong>{pathLabel(network, option.path)}</strong>
                        <span>{option.path.join(' + ')} · {option.km} km · {key === recommendation ? 'Recommended' : option.fit ? 'Feasible' : 'Rejected'}</span>
                        <span>{option.note}</span>
                      </button>
                    </li>
                  );
                })}
                <li>
                  <button type="button" aria-pressed={Boolean(inspectedOriginal)} aria-controls="optical-route-spectrum"
                    onClick={() => setPicked('original')}>
                    <strong>Ashburn → Columbia</strong>
                    <span>{OPTICAL_CUT} · 80 km · Rejected</span>
                    <span>The working span is cut; no wavelength can cross it.</span>
                  </button>
                </li>
              </ul>
            </div>
          )}
          <div className="optical-spectrum" id="optical-route-spectrum">
            <h4>{assessment ? 'Route spectrum' : 'Allocated spectrum'} · {spectrumPath.join(' + ')}</h4>
            <p className="optical-note">
              {inspected ? `Longest shared gap: ${slotCount(inspected.longestGap)}.${inspected.fit
                ? ` First fit: slots ${slotLabel(inspected.fit.start, inspected.fit.rate.slots)} at ${rateWords(inspected.fit.rate.gbps)}.` : ' No assignment.'}`
                : inspectedOriginal ? 'Cut span unavailable. No slots are usable.'
                  : 'The service uses the same highlighted slots on every span.'}
            </p>
            <Spectrum network={spectrumNetwork} path={spectrumPath} lightpaths={inspected ? [] : frame.lightpaths}
              place={place} />
            {inspected && !inspected.fit && inspected.reachRate && (
              <p className="optical-note">
                Longest gaps on individual spans: {inspected.path.map((id) =>
                  `${id}: ${slotCount(longestRun(commonFree(spectrumNetwork, [id])))}`).join(' · ')}.
              </p>
            )}
            <SpectrumKey />
          </div>
        </div>
        </details>
      )}

      <div className="optical-evidence">
        {phase > 0 && (
          <details className="optical-share" ref={sharePanel}>
            <summary>Replay or reset this run</summary>
            <p className="optical-note">The link records the inputs and completed actions. It reruns the same model and opens at the final recorded step.</p>
            <label>
              <span className="lab-label">Replay address</span>
              <input ref={shareInput} readOnly value={shareUrl} onFocus={(event) => event.target.select()} />
            </label>
            <div className="lab-actions">
              <button type="button" className="lab-btn" onClick={copyReplay}>Copy replay link</button>
              <ExhibitLink hash={replayHash} className="lab-link">Open replay</ExhibitLink>
              <button type="button" className="lab-btn" onClick={reset}>Reset run</button>
            </div>
            <p className="optical-note" role="status">{shareMessage}</p>
          </details>
        )}
        <details>
          <summary>Model assumptions and published context</summary>
          <p>Chesapeake Wave, the spans, distances, cut and background traffic are fictional. Cities provide regional context. This model uses 16 indexed 50 GHz slots, with no conversion between spans. The reach limits are illustrative planning caps; there is no signal-quality, amplifier or field-margin calculation.</p>
          <ul>
            {OPTICAL_RATES.map((rate) => (
              <li key={rate.gbps}>{rateWords(rate.gbps)}: {rate.slots} consecutive slots ({rate.slots * 50} GHz), up to {rate.reachKm} km in this model.</li>
            ))}
          </ul>
          <p>ITU-T G.694.1 defines DWDM grids. Ciena publishes programmable WaveLogic line rates and deployment examples. The reach caps and slot widths above are solely drill inputs and do not describe equipment performance.</p>
          <SourceLine ids={['itu-g694', 'wavelogic-family']} sources={lightData.sources} lead="Published context" />
        </details>
        {frame.log.length > 0 && (
          <details>
            <summary>Controller log ({frame.log.length})</summary>
            <ol>{frame.log.map((entry) => <li key={entry.step}>{entry.text}</li>)}</ol>
          </details>
        )}
      </div>
      {(readyToDebrief || debriefRequested) && (
        <OpticalDebrief inputs={readyToDebrief ? inputs : OPTICAL_DEFAULT}
          completed={readyToDebrief ? frames : runOptical(OPTICAL_DEFAULT, 'restore')} example={!readyToDebrief} />
      )}
    </>
  );
}
