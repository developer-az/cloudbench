import { useMemo, useRef, useState } from 'react';
import { Spectrum, SpectrumKey } from '../../charts/Spectrum';
import { Topology } from '../../charts/Topology';
import lightData from '../../data/learn-light.json';
import {
  OPTICAL_CUT, OPTICAL_DEFAULT, OPTICAL_HASH, OPTICAL_ID, OPTICAL_LOADS, OPTICAL_RATES,
  OPTICAL_SERVICE, OPTICAL_STAGES, opticalReplayHash, parseOpticalReplay, runOptical,
  type OpticalInputs, type OpticalStage,
} from '../../lib/optical-restoration';
import { assessRestoration, commonFree, longestRun, nodeName, pathKm, pathNodes, type Network } from '../../lib/rwa';
import { ExhibitLink } from '../nav';
import { LabStatus, rateWords, SourceLine } from './shared';
import './optical-restoration.css';

const STAGE_LABEL: Record<OpticalStage, string> = {
  start: 'Request', provision: 'Provisioned', cut: 'Cut & assessed', restore: 'Restored',
};
const ACTION_LABEL: Record<OpticalStage, string> = {
  start: 'Provision service', provision: `Cut ${OPTICAL_CUT} · Ashburn–Columbia`,
  cut: 'Apply recommended route', restore: 'Restoration applied',
};
const slotLabel = (start: number, width: number) => `${start}–${start + width - 1}`;
const slotCount = (count: number) => `${count} ${count === 1 ? 'slot' : 'slots'}`;
const pathLabel = (network: Network, path: string[]) =>
  pathNodes(network, OPTICAL_SERVICE.from, path).map((id) => nodeName(network, id)).join(' → ');

export function OpticalRestoration({ request }: { request?: { hash: string; nonce: number } | null }) {
  return (
    <div className="optical-drill lab" id={OPTICAL_ID} role="region" aria-labelledby="optical-drill-title">
      <header className="optical-drill-head">
        <p className="lab-kicker">Operations drill / Chesapeake Wave</p>
        <h3 id="optical-drill-title">One wavelength. One span cut.</h3>
        <p>Light a service from Ashburn, Virginia, to Columbia, Maryland. Cut its working fiber, then see what the surviving mesh can carry.</p>
      </header>
      <OpticalConsole key={request?.nonce ?? 0} hash={request?.hash ?? OPTICAL_HASH} />
    </div>
  );
}

function OpticalConsole({ hash }: { hash: string }) {
  const replay = useMemo(() => parseOpticalReplay(hash), [hash]);
  const [inputs, setInputs] = useState(replay?.inputs ?? OPTICAL_DEFAULT);
  const [completed, setCompleted] = useState<OpticalStage>(replay?.stage ?? 'start');
  const [view, setView] = useState<OpticalStage>(completed);
  const [picked, setPicked] = useState<string>();
  const [shareMessage, setShareMessage] = useState('');
  const [showNotice, setShowNotice] = useState(hash !== OPTICAL_HASH);
  const shareInput = useRef<HTMLInputElement>(null);
  const frames = useMemo(() => runOptical(inputs, completed), [inputs, completed]);
  const frame = frames[view]!;
  const { network } = frame;
  const active = frame.lightpaths[0];
  const proposal = frame.proposals[0];
  const assessment = view === 'cut' && active ? assessRestoration(network, active, OPTICAL_RATES) : null;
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
  const historic = view !== completed;
  const phase = OPTICAL_STAGES.indexOf(completed);
  const replayHash = opticalReplayHash(inputs, completed);
  const shareUrl = new URL(replayHash, window.location.href).href;
  const requested = OPTICAL_RATES.find((rate) => rate.gbps === inputs.rate)!;
  const status = view === 'start' ? 'Ready to provision'
    : view === 'provision' ? 'In service'
      : view === 'cut' ? proposal ? 'Service down · restoration available' : 'Service down · no feasible restoration'
        : active?.gbps === inputs.rate ? 'Restored at full rate' : 'Restored at reduced rate';
  const liveStatus = view === 'start' ? `The request is for ${rateWords(inputs.rate)}.`
    : view === 'cut' && proposal
      ? `Recommended: ${rateWords(proposal.chosen.fit.rate.gbps)} via ${pathLabel(network, proposal.chosen.path)}.`
      : view === 'cut' ? 'No surviving route has both the modeled reach and a wide enough shared slot block.'
        : `Carrying ${rateWords(active!.gbps)} on ${active!.path.join(' + ')}.`;

  function selectStage(next: OpticalStage) {
    setView(next);
    setPicked(undefined);
    setShareMessage('');
  }

  function advance() {
    if (historic) {
      selectStage(completed);
      return;
    }
    const next = OPTICAL_STAGES[phase + 1];
    if (!next || (view === 'cut' && !proposal)) return;
    setShowNotice(false);
    setCompleted(next);
    selectStage(next);
  }

  function reset() {
    setCompleted('start');
    selectStage('start');
    setShowNotice(false);
  }

  async function copyReplay() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareMessage('Replay link copied.');
    } catch {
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
      <ol className="optical-timeline" aria-label="Drill timeline">
        {OPTICAL_STAGES.map((stage, index) => (
          <li key={stage}>
            <button type="button" disabled={!frames[stage]} aria-current={stage === view ? 'step' : undefined}
              onClick={() => selectStage(stage)}>
              <span aria-hidden="true">0{index + 1}</span> {STAGE_LABEL[stage]}
            </button>
          </li>
        ))}
      </ol>

      <div className="optical-workspace">
        <div className="optical-map">
          <p className="lab-kicker">Chesapeake mesh <span> / schematic</span></p>
          <Topology network={network} lightpaths={frame.lightpaths} focus={inspected?.path}
            focusNodes={[OPTICAL_SERVICE.from, OPTICAL_SERVICE.to]} label="Modeled Chesapeake Wave mesh" />
          <p className="optical-note">Amber rings mark service endpoints. Dark spans show the route under review; × marks cut fiber.</p>
        </div>
        <div className="optical-controls">
          <p className="lab-kicker">Service {OPTICAL_SERVICE.id}</p>
          <h4>Ashburn → Columbia</h4>
          <div className="optical-inputs">
            <label className="lab-select">
              <span className="lab-label">Requested rate</span>
              <select value={inputs.rate} disabled={phase > 0}
                onChange={(event) => setInputs({ ...inputs, rate: event.target.value === '400' ? 400 : 800 })}>
                {OPTICAL_RATES.map((rate) => <option key={rate.gbps} value={rate.gbps}>{rateWords(rate.gbps)}</option>)}
              </select>
            </label>
            <label className="lab-select">
              <span className="lab-label">Background spectrum</span>
              <select value={inputs.load} disabled={phase > 0}
                onChange={(event) => setInputs({ ...inputs, load: event.target.value as OpticalInputs['load'] })}>
                {Object.entries(OPTICAL_LOADS).map(([load, label]) => <option key={load} value={load}>{label}</option>)}
              </select>
            </label>
          </div>
          <div className={`optical-readout${view === 'cut' ? ' is-down' : ''}`} role="status" aria-atomic="true">
            <p className="lab-kicker">{status}</p>
            {active ? <>
              <strong>{active.state === 'up' ? rateWords(active.gbps) : '0 Gb/s carrying traffic'}</strong>
              <p>{pathLabel(network, active.path)} · {active.path.join(' + ')} · {pathKm(network, active.path)} km</p>
              <p>{active.state === 'up' ? 'Allocated' : 'Previous allocation'}: slots {slotLabel(active.start, active.width)}</p>
            </> : <p>Needs {requested.slots} adjacent slots on every span. Modeled reach: {requested.reachKm} km.</p>}
          </div>
          <div className="lab-actions">
            <button type="button" className="lab-btn lab-btn--primary"
              aria-disabled={!historic && (view === 'restore' || (view === 'cut' && !proposal))}
              onClick={advance}>
              {historic ? 'Return to latest step' : view === 'cut' && !proposal
                ? 'No restoration to apply' : ACTION_LABEL[view]}
            </button>
            <button type="button" className="lab-btn" onClick={reset}>Reset run</button>
          </div>
          <LabStatus>{liveStatus}</LabStatus>
        </div>
      </div>

      {spectrumPath && (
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
      )}

      <div className="optical-evidence">
        {phase > 0 && (
          <div className="optical-share">
            <h4>Share this run</h4>
            <p className="optical-note">The link records the inputs and completed actions. It reruns the same model and opens at the final recorded step.</p>
            <label>
              <span className="lab-label">Replay address</span>
              <input ref={shareInput} readOnly value={shareUrl} onFocus={(event) => event.target.select()} />
            </label>
            <div className="lab-actions">
              <button type="button" className="lab-btn" onClick={copyReplay}>Copy replay link</button>
              <ExhibitLink hash={replayHash} className="lab-link">Open replay</ExhibitLink>
            </div>
            <p className="optical-note" role="status">{shareMessage}</p>
          </div>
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
    </>
  );
}
