import { useEffect, useRef, useState } from 'react';
import { act, freeG, initialState, type Action, type Link, type Network, type Service, type SimState } from '../../lib/opsim';
import type { LearnOpsimModule } from '../../types';
import { Frame } from './shared';

const POSITIONS: Record<string, [number, number]> = {
  alder: [50, 105],
  birch: [170, 35],
  cedar: [330, 105],
  dogwood: [150, 180],
  elm: [265, 190],
};

/** The map is a picture. The links table beside it carries the same facts as text. */
function NetworkMap({ network, services }: { network: Network; services: Service[] }) {
  const inPath = new Set(services.flatMap((service) => service.path));
  const at = (id: string): [number, number] => POSITIONS[id] ?? [0, 0];
  return (
    <svg className="learn-map" viewBox="0 0 380 230" aria-hidden="true">
      {network.links.map((link) => {
        const [x1, y1] = at(link.a);
        const [x2, y2] = at(link.z);
        return (
          <g key={link.id}>
            <line
              x1={x1} y1={y1} x2={x2} y2={y2}
              stroke={inPath.has(link.id) ? '#d5eaff' : '#759dbb'}
              strokeWidth={inPath.has(link.id) ? 5 : 2}
              strokeDasharray={link.up ? undefined : '6 5'}
            />
            <text x={(x1 + x2) / 2 + 4} y={(y1 + y2) / 2 - 6} fill="#fff" fontSize="12">
              {link.id}{link.up ? '' : ' down'}
            </text>
          </g>
        );
      })}
      {network.sites.map((site) => {
        const [x, y] = at(site.id);
        return (
          <g key={site.id}>
            <circle cx={x} cy={y} r="14" fill="#0b2945" stroke="#92d8ff" strokeWidth="2" />
            <text x={x} y={y + 30} fill="#fff" fontSize="13" textAnchor="middle">{site.name}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function OpsimModule({ data }: { data: LearnOpsimModule }) {
  const { network: start, notes } = data;
  const [step, setStep] = useState(0);
  const [state, setState] = useState<SimState>(() => initialState(start));
  const [sort, setSort] = useState(false);
  const [from, setFrom] = useState('alder');
  const [to, setTo] = useState('cedar');
  const [sizeG, setSizeG] = useState(100);
  const [linkId, setLinkId] = useState('L2');
  const [needFocus, setNeedFocus] = useState(false);
  const messageRef = useRef<HTMLParagraphElement>(null);

  const send = (...actions: Action[]) => setState((current) => actions.reduce(act, current));

  // After approve or reject, focus moves to the result message.
  useEffect(() => {
    if (needFocus) {
      messageRef.current?.focus();
      setNeedFocus(false);
    }
  }, [needFocus, state]);

  const { network, services, proposal, log } = state;
  const nameOf = (id: string) => network.sites.find((site) => site.id === id)?.name ?? id;
  const links: Link[] = sort ? [...network.links].sort((a, b) => freeG(b) - freeG(a) || a.id.localeCompare(b.id)) : network.links;
  const chosen = network.links.find((link) => link.id === linkId)!;

  const decide = (type: 'approve' | 'reject') => {
    send({ type });
    setNeedFocus(true);
  };

  const status =
    state.message ||
    (step === 0
      ? `${network.sites.length} sites and ${network.links.length} links.`
      : step === 1
        ? 'No service yet. Pick two places and a size.'
        : 'Nothing has happened yet.');

  const art = (
    <>
      <NetworkMap network={network} services={services} />

      {step === 0 && (
        <div className="learn-control">
          <button type="button" className="learn-try" aria-pressed={sort} onClick={() => setSort(!sort)}>
            Sort by free space
          </button>
        </div>
      )}

      {step === 1 && (
        <div className="learn-control">
          {[
            { label: 'From', value: from, set: setFrom },
            { label: 'To', value: to, set: setTo },
          ].map((field) => (
            <label className="learn-select" key={field.label}>
              <span>{field.label}</span>
              <select value={field.value} onChange={(event) => field.set(event.target.value)}>
                {network.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
              </select>
            </label>
          ))}
          <label className="learn-select">
            <span>Size</span>
            <select value={sizeG} onChange={(event) => setSizeG(Number(event.target.value))}>
              {[100, 200, 300].map((size) => <option key={size} value={size}>{size}G</option>)}
            </select>
          </label>
          <button
            type="button"
            className="learn-try"
            onClick={() => send({ type: 'provision', request: { id: `S${services.length + 1}`, from, to, sizeG } })}
          >
            Set it up
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="learn-control">
          <label className="learn-select">
            <span>Link</span>
            <select value={linkId} onChange={(event) => setLinkId(event.target.value)}>
              {network.links.map((link) => (
                <option key={link.id} value={link.id}>{link.id} ({nameOf(link.a)} to {nameOf(link.z)}){link.up ? '' : ', down'}</option>
              ))}
            </select>
          </label>
          <button type="button" className="learn-try" disabled={!chosen.up} onClick={() => send({ type: 'fail', linkId }, { type: 'detect' })}>
            Break it
          </button>
          <button type="button" className="learn-try" disabled={chosen.up} onClick={() => send({ type: 'repair', linkId })}>
            Repair the link
          </button>
        </div>
      )}

      {step === 3 && (
        proposal ? (
          <>
            <table className="learn-table">
              <caption>Suggested fix for {proposal.serviceId}: use {proposal.newPath.join(' and ')}</caption>
              <thead><tr><th scope="col">Link</th><th scope="col">Used now</th><th scope="col">Used after</th></tr></thead>
              <tbody>
                {proposal.changes.map((change) => (
                  <tr key={change.linkId}><td>{change.linkId}</td><td>{change.usedBefore}G</td><td>{change.usedAfter}G</td></tr>
                ))}
              </tbody>
            </table>
            {proposal.warnings.map((warning) => <p className="learn-error" key={warning}><strong>Warning.</strong> {warning}</p>)}
            <div className="learn-control">
              <button type="button" className="learn-try" onClick={() => decide('approve')}>Approve</button>
              <button type="button" className="learn-try" onClick={() => decide('reject')}>Reject</button>
            </div>
          </>
        ) : (
          <p className="learn-pick">No suggestion right now. Set up a service, then break one of its links in the Assurance step.</p>
        )
      )}

      {step === 4 && (
        <ol className="learn-ranked" aria-label="Record of changes">
          {log.map((entry) => (
            <li key={entry.step}><strong>{entry.actor === 'you' ? 'You' : 'Software'}:</strong> {entry.text}</li>
          ))}
          {log.length === 0 && <li>Nothing recorded yet.</li>}
        </ol>
      )}

      <table className="learn-table">
        <caption>Links</caption>
        <thead>
          <tr><th scope="col">Link</th><th scope="col">Between</th><th scope="col">Capacity</th><th scope="col">Used</th><th scope="col">Free</th><th scope="col">State</th></tr>
        </thead>
        <tbody>
          {links.map((link) => (
            <tr key={link.id}>
              <td>{link.id}</td><td>{nameOf(link.a)} and {nameOf(link.z)}</td>
              <td>{link.capacityG}G</td><td>{link.usedG}G</td><td>{freeG(link)}G</td><td>{link.up ? 'up' : 'down'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="learn-table">
        <caption>Services</caption>
        <thead><tr><th scope="col">Service</th><th scope="col">Between</th><th scope="col">Size</th><th scope="col">Path</th><th scope="col">State</th></tr></thead>
        <tbody>
          {services.map((service) => (
            <tr key={service.id}>
              <td>{service.id}</td><td>{nameOf(service.from)} to {nameOf(service.to)}</td>
              <td>{service.sizeG}G</td><td>{service.path.join(' and ')}</td><td>{service.state}</td>
            </tr>
          ))}
          {services.length === 0 && <tr><td colSpan={5}>None yet.</td></tr>}
        </tbody>
      </table>

      <div className="learn-control">
        <button type="button" className="learn-try" onClick={() => setState(initialState(start))}>Reset</button>
      </div>
      <p className="learn-total" role="status" tabIndex={-1} ref={messageRef}>{status}</p>
    </>
  );

  const notesBlock = (
    <>
      <p className="story-model-note"><strong>{notes.simulation}</strong></p>
      <p className="story-model-note">{notes.agent}</p>
      <p className="story-model-note">{notes.approval}</p>
    </>
  );

  return <Frame data={data} step={step} onStep={setStep} art={art} notes={notesBlock} />;
}
