import { useState } from 'react';
import handoffRaw from '../../data/learn-handoff.json';
import { TimeZones, clock } from '../../charts/Charts';
import { dayOf, dayOfUtcOnly } from '../../lib/handoff';
import type { LearnHandoffModule } from '../../types';
import { hoverOpen } from '../hoverIntent';
import { LabHead, LabStatus, SourceLine } from './shared';

const data = handoffRaw as unknown as LearnHandoffModule;

type Who = 'meera' | 'noor';

/** Switch the clock between Gurugram and Ottawa, and between the UTC-slice bug and the local day. */
export function HandoffLab() {
  const { people, cases } = data;
  const [who, setWho] = useState<Who>('meera');
  const [buggy, setBuggy] = useState(true);
  const [caseName, setCaseName] = useState(cases[0]!.name);
  const person = people[who];
  const selected = cases.find((item) => item.name === caseName) ?? cases[0]!;
  const localDay = dayOf(selected.instant, person.zone);
  const utcDay = dayOfUtcOnly(selected.instant);
  const shown = buggy ? utcDay : dayOf(selected.instant, selected.zone);
  const passes = shown === selected.expected;

  return (
    <div className="lab lab--handoff">
      <LabHead
        name="Handoff"
        madeUp="Meera, Noor and the maintenance calendar are invented. Gurugram and Ottawa are offices Ciena lists."
      />
      <div className="lab-modes" role="group" aria-label="Whose clock">
        {(
          [
            ['meera', `${people.meera.name} · Gurugram`],
            ['noor', `${people.noor.name} · Ottawa`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={who === id}
            onClick={() => setWho(id)}
            {...hoverOpen(() => setWho(id))}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="lab-check">
        <input type="checkbox" checked={buggy} onChange={() => setBuggy((value) => !value)} />
        <span>Use the UTC date, ignoring the office</span>
      </label>
      <p className="lab-copy">
        {person.name} in {person.city} has {clock(selected.instant, person.zone)} ({localDay} there). The calendar
        function returns <b>{shown}</b>. The case expects <b>{selected.expected}</b>.
      </p>
      <TimeZones
        people={[people.meera, people.noor]}
        now={selected.instant}
        pins={[{ label: selected.name, instant: selected.instant }]}
      />
      <table className="lab-table">
        <caption>Three windows. Press a row to read it on the chart.</caption>
        <thead>
          <tr>
            <th scope="col">Window</th>
            <th scope="col">Expected</th>
            <th scope="col">{buggy ? 'UTC slice' : 'Local day'}</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((item) => {
            const got = buggy ? dayOfUtcOnly(item.instant) : dayOf(item.instant, item.zone);
            const ok = got === item.expected;
            return (
              <tr key={item.name} className={item.name === selected.name ? 'is-picked' : undefined}>
                <td>
                  <button
                    type="button"
                    className="lab-cell-btn"
                    aria-pressed={item.name === selected.name}
                    onClick={() => setCaseName(item.name)}
                    {...hoverOpen(() => setCaseName(item.name))}
                  >
                    {item.name}
                  </button>
                </td>
                <td>{item.expected}</td>
                <td>
                  {got} {ok ? 'passes' : 'fails'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <SourceLine ids={['ciena-worldwide', 'fowler-ci']} sources={data.sources} />
      <LabStatus>
        {person.name} is looking at “{selected.name}”. The calendar {passes ? 'matches' : 'misses'} {selected.expected}.
      </LabStatus>
    </div>
  );
}
