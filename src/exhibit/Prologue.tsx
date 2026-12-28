import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { OPTICAL_DEFAULT } from '../lib/optical-restoration';
import { hoverOpen, useHoverPanel } from './hoverIntent';
import { ExhibitLink, useExhibitNav } from './nav';
import { EXHIBIT_ACTS } from './router';

export function Prologue({ onContents }: { onContents: (trigger: HTMLElement) => void }) {
  const contentsRef = useRef<HTMLButtonElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const { navigate } = useExhibitNav();
  const hover = useHoverPanel({ open: menuOpen, onOpenChange: setMenuOpen });

  useEffect(() => {
    if (!menuOpen) setPreview(null);
  }, [menuOpen]);

  const closeMenu = (refocus: boolean) => {
    setMenuOpen(false);
    if (refocus) contentsRef.current?.focus();
  };

  const openContents = () => {
    // Phones get the full-screen sheet; the tapped button is its way back, so hand it over first.
    if (window.matchMedia('(max-width: 760px)').matches) {
      const trigger = contentsRef.current;
      if (trigger) onContents(trigger);
      return;
    }
    // A click on a menu the mouse already opened keeps it open instead of toggling it shut.
    if (hover.pinnedByHover()) {
      hover.pin();
      return;
    }
    hover.pin();
    setMenuOpen((current) => !current);
  };

  const onMenuKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && menuOpen) {
      event.preventDefault();
      closeMenu(true);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (!menuOpen) {
      hover.pin();
      setMenuOpen(true);
      window.setTimeout(() => firstItemRef.current?.focus(), 0);
      return;
    }
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.pro-menu-item'));
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    items[(index + delta + items.length) % items.length]?.focus();
  };

  const jump = (hash: string) => {
    setMenuOpen(false);
    navigate(hash);
  };

  const shown = preview !== null ? EXHIBIT_ACTS[preview] : null;

  return (
    <section id="exhibit-top" className="pro" aria-labelledby="pro-title">
      <header className="pro-head">
        <a className="pro-brand" href="#exhibit">
          <span className="pro-mark" aria-hidden="true" />
          Cloudbench
        </a>
        <nav className="pro-nav" aria-label="Exhibit shortcuts">
          <ExhibitLink hash="#atlas">Atlas</ExhibitLink>
          <ExhibitLink hash="#arena-optical">Arena</ExhibitLink>
          <ExhibitLink hash="#learn">Learn</ExhibitLink>
          <ExhibitLink hash="#cost">Cost</ExhibitLink>
        </nav>
        <div
          ref={wrapRef}
          className={`pro-contents-wrap${menuOpen ? ' is-open' : ''}`}
          onKeyDown={onMenuKey}
          onBlur={(event) => {
            const next = event.relatedTarget;
            if (!(next instanceof Node) || !wrapRef.current?.contains(next)) setMenuOpen(false);
          }}
          {...hover.handlers}
        >
          <button
            ref={contentsRef}
            type="button"
            className="pro-contents"
            aria-expanded={menuOpen}
            aria-controls="pro-menu"
            onClick={openContents}
          >
            Contents
          </button>
          {menuOpen && (
            <div className="pro-menu" id="pro-menu" role="group" aria-label="Jump to an act">
              <ol className="pro-menu-list">
                {EXHIBIT_ACTS.map((item, index) => (
                  <li key={item.id}>
                    <button
                      ref={index === 0 ? firstItemRef : undefined}
                      type="button"
                      className="pro-menu-item"
                      onFocus={() => setPreview(index)}
                      onClick={() => jump(item.hash)}
                      {...hoverOpen(() => setPreview(index))}
                    >
                      <span className="pro-menu-n">{item.n}</span>
                      <span className="pro-menu-label">{item.label}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="pro-menu-preview" aria-live="polite">
                {shown ? shown.blurb : `${EXHIBIT_ACTS.length} acts, one walk through the light.`}
              </p>
            </div>
          )}
        </div>
      </header>

      <div className="pro-grid pro-story-grid">
        <div className="pro-copy">
          <p className="pro-eyebrow">The CloudBench optical exhibit</p>
          <h1 id="pro-title">
            <span>Keep the</span>{' '}
            <span>light on</span>
          </h1>
          <p className="pro-lede">
            A service needs to move {OPTICAL_DEFAULT.rate} Gb/s between Virginia and Maryland. Follow the light through the network, then take over when the fiber breaks.
          </p>
          <div className="pro-actions">
            <ExhibitLink className="pro-action pro-action--primary" hash="#showcase">
              Start with the signal <span aria-hidden="true">→</span>
            </ExhibitLink>
          </div>
          <ExhibitLink className="pro-skip" hash="#optical-restoration">Go straight to the operator drill</ExhibitLink>
        </div>

        <figure className="pro-mission">
          <figcaption>
            <span>Service brief · modeled</span>
            <strong>{OPTICAL_DEFAULT.rate} <small>Gb/s</small></strong>
          </figcaption>
          <svg viewBox="0 0 530 180" aria-hidden="true" focusable="false">
            <path className="pro-mission-fiber" d="M40 56 H490 M40 67 H490 M40 78 H490" />
            <path className="pro-mission-detour" d="M40 67 C180 67 155 150 265 150 S350 67 490 67" />
            <path className="pro-mission-signal" d="M40 67 H185 L204 56 L221 78 L244 50 L265 82 L284 60 L299 67 H490" />
            <circle cx="40" cy="67" r="16" /><circle cx="490" cy="67" r="16" />
            <circle className="pro-mission-relay" cx="265" cy="150" r="7" />
          </svg>
          <div className="pro-mission-endpoints">
            <div><strong>Ashburn</strong><span>Virginia</span></div>
            <div><strong>Columbia</strong><span>Maryland</span></div>
          </div>
          <p>One working path. Is there room on the detour?</p>
        </figure>
      </div>
    </section>
  );
}
