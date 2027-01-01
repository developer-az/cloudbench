import { useState, type KeyboardEvent } from 'react';
import { PlaceMarks } from './AtlasMark';
import { searchAtlas, type AtlasEntry } from './atlas-search';

const GROUPS = [['link', 'Routes'], ['site', 'Places']] as const;

/** One search over every place and route, whichever part of the map is showing. */
export function AtlasSearch({ entries, selected, onPick }: {
  entries: readonly AtlasEntry[];
  selected: string;
  onPick: (entry: AtlasEntry) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [moved, setActive] = useState(-1);
  const found = searchAtlas(entries, query);
  // The group holding the best match leads, so the highlighted first row is what Enter opens.
  const groups = query.trim() && found[0]?.kind === 'site' ? [GROUPS[1], GROUPS[0]] : GROUPS;
  const active = moved < 0 && query.trim() && found.length ? 0 : moved;
  const results = groups.flatMap(([kind]) => found.filter((entry) => entry.kind === kind));

  const close = () => { setOpen(false); setQuery(''); setActive(-1); };
  const pick = (entry: AtlasEntry) => { close(); onPick(entry); };
  const move = (next: number) => {
    setOpen(true);
    setActive(next);
    document.getElementById(`atlas-option-${next}`)?.scrollIntoView({ block: 'nearest' });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown') move(Math.min(results.length - 1, active + 1));
    else if (event.key === 'ArrowUp') move(Math.max(0, active - 1));
    else if (event.key === 'Enter' && open) {
      const entry = results[active];
      if (entry) pick(entry);
    } else if (event.key === 'Escape' && open) close();
    else return;
    event.preventDefault();
  };

  return (
    <div className="atlas-find">
      <label htmlFor="atlas-place-jump">Find a place or route</label>
      <div className="atlas-find-box">
        <input id="atlas-place-jump" type="text" role="combobox" autoComplete="off" spellCheck={false} enterKeyHint="search"
          aria-expanded={open} aria-controls="atlas-find-list" aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `atlas-option-${active}` : undefined}
          placeholder="City, company, cloud or route" value={open ? query : selected}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={close} onKeyDown={onKeyDown}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); setActive(-1); }} />
        <div id="atlas-find-list" className="atlas-find-list" role="listbox" aria-label="Places and routes" hidden={!open}
          onMouseDown={(event) => event.preventDefault()}>
          {open && groups.map(([kind, title]) => {
            const items = results.filter((entry) => entry.kind === kind);
            return items.length > 0 && <div key={kind} role="group" aria-label={title}>
              <p aria-hidden="true">{title} · {items.length}</p>
              {items.map((entry) => {
                const index = results.indexOf(entry);
                return <div key={entry.id} id={`atlas-option-${index}`} role="option" aria-selected={index === active} onClick={() => pick(entry)}>
                  {entry.mark ? <PlaceMarks mark={entry.mark} /> : <span className="place-marks"><svg viewBox="0 0 16 16" aria-hidden="true"><path className="place-symbol" d="M4 8h8M2.8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6M13.2 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6" /></svg></span>}
                  <span><strong>{entry.label}</strong><small>{entry.hint}</small></span>
                </div>;
              })}
            </div>;
          })}
          {open && !results.length && <p>No match for “{query}”. Try a city, a company or a cloud.</p>}
        </div>
      </div>
      <span className="atlas-find-count" role="status">{open && query.trim() ? `${results.length} ${results.length === 1 ? 'match' : 'matches'}` : ''}</span>
    </div>
  );
}
