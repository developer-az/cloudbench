import { useState } from 'react';
import handoffRaw from '../../data/learn-handoff.json';
import { TimeZones, clock } from '../../charts/Charts';
import { dayOf, dayOfUtcOnly, localTime, utcOffsetMinutes, weekdayIn } from '../../lib/handoff';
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

  const teams = [people.meera, people.noor];
  const clocks = teams.map((member) => {
    const time = clock(selected.instant, member.zone);
    const [day, hhmm] = time.split(' ');
    const hour = Number(localTime(selected.instant, member.zone).slice(0, 2));
    return { ...member, day: day ?? '', time: hhmm ?? time, working: hour >= 9 && hour < 17 };
  });
  // Count shared working time on the UTC day in quarter hours, so the gap is a number, not an impression.
  const shared = Array.from({ length: 24 * 4 }, (_, i) => i / 4).filter((utcHour) =>
    teams.every((member) => {
      const local = (utcHour + utcOffsetMinutes(selected.instant, member.zone) / 60 + 24) % 24;
      return local >= 9 && local < 17;
    }),
  ).length / 4;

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

      <div className="lab-handoff">
        <div className="lab-clocks">
          {clocks.map((member) => (
            <div className={`lab-clock${member.name === person.name ? ' is-focus' : ''}`} key={member.zone}>
              <p className="lab-clock-who">
                {member.name} <span>{member.city}</span>
              </p>
              <p className="lab-clock-time">
                {member.time}
                <span className="lab-clock-day">{member.day}</span>
              </p>
              <p className={`lab-clock-state${member.working ? ' is-on' : ''}`}>
                <span className="lab-dot" aria-hidden="true" />
                {member.working ? 'at work' : 'off the clock'}
              </p>
            </div>
          ))}
          <div className="lab-clock lab-clock--gap">
            <p className="lab-clock-who">Shared workday</p>
            <p className="lab-clock-time">
              {shared}
              <span className="lab-clock-day">hours</span>
            </p>
            <p className="lab-clock-state">
              <span className="lab-dot" aria-hidden="true" />
              on 09–17 in each office
            </p>
          </div>
        </div>

        <div className="lab-verdict">
          <p className="lab-verdict-line">
            <span className="lab-label">The calendar returns</span>
            <b className={`lab-date${passes ? '' : ' is-wrong'}`}>{shown}</b>
            <span className={`lab-badge ${passes ? 'is-good' : 'is-bad'}`}>{passes ? 'matches the case' : 'misses the case'}</span>
          </p>
          <p className="lab-verdict-line">
            <span className="lab-label">The case expects</span>
            <b className="lab-date">{selected.expected}</b>
            <span className="lab-verdict-note">
              {clock(selected.instant, person.zone)} in {person.city}, {weekdayIn(selected.instant, person.zone)} ({localDay} there)
            </span>
          </p>
        </div>
      </div>

      <TimeZones
        people={[people.meera, people.noor]}
        now={selected.instant}
        pins={[{ label: selected.name, instant: selected.instant }]}
      />
      <table className="lab-table lab-table--cases">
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
                <td className="lab-num">{item.expected}</td>
                <td>
                  <span className="lab-num">{got}</span>{' '}
                  <span className={`lab-badge ${ok ? 'is-good' : 'is-bad'}`}>{ok ? 'passes' : 'fails'}</span>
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
