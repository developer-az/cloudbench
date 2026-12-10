import { useEffect, useRef, useState } from 'react';
import type { FocusEvent as ReactFocusEvent } from 'react';
import { hoverOpen, isMouse, useHoverPanel } from './hoverIntent';
import { EXHIBIT_ACTS } from './router';

const STOPS = EXHIBIT_ACTS;

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ChapterRail({
  open,
  onOpenChange,
  openerRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The control that opened the sheet, so closing can put focus back on it. */
  openerRef: { current: HTMLElement | null };
}) {
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuCursor, setMenuCursor] = useState(0);
  const [onDark, setOnDark] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [hotzone, setHotzone] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const currentRef = useRef<HTMLButtonElement>(null);
  const firstRowRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const sheetFirstRef = useRef<HTMLButtonElement>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  const lastYRef = useRef(0);
  // A click pins its chapter briefly so the scroll that follows cannot re-label the control mid-flight.
  const pinRef = useRef<{ index: number; until: number } | null>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      // Downward motion tucks the nav away; any upward move brings it back. Small moves are jitter.
      const atBottom = y + window.innerHeight >= document.documentElement.scrollHeight - 4;
      const delta = y - lastYRef.current;
      if (y < 80 || atBottom) {
        lastYRef.current = y;
        setHidden(false);
      } else if (Math.abs(delta) >= 6) {
        lastYRef.current = y;
        setHidden(delta > 0);
      }
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, y / max)) : 0);

      const line = window.innerHeight * 0.42;
      let current = 0;
      STOPS.forEach((stop, index) => {
        const el = document.getElementById(stop.id);
        if (el && el.getBoundingClientRect().top <= line) current = index;
      });

      const pin = pinRef.current;
      if (pin && Date.now() < pin.until) current = pin.index;
      else pinRef.current = null;
      setActive(current);

      const light = document.getElementById('exhibit-light');
      if (light) {
        const rect = light.getBoundingClientRect();
        const railLine = window.innerHeight - 34;
        setOnDark(rect.top <= railLine && rect.bottom >= railLine);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    lastYRef.current = window.scrollY;
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Desktop only: approaching the bottom edge of the window brings the rail back.
  useEffect(() => {
    let inside = false;
    const onMove = (event: PointerEvent) => {
      const engaged = event.pointerType !== 'touch' && window.innerWidth > 760;
      const next = engaged && window.innerHeight - event.clientY <= 90;
      if (next !== inside) {
        inside = next;
        setHotzone(next);
      }
    };
    const onLeave = () => {
      if (!inside) return;
      inside = false;
      setHotzone(false);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  // A fresh open starts the tab stop on the current chapter; scrolling while open leaves it alone.
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    if (menuOpen) setMenuCursor(activeRef.current);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    // Hovering opens the menu without moving focus, so Escape has to be caught at the window.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      setPreview(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheetFirstRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onOpenChange(false);
        return;
      }
      if (event.key !== 'Tab' || !sheetRef.current) return;
      // A modal sheet keeps Tab inside itself: the last stop wraps to Close, and back again.
      const focusables = Array.from(
        sheetRef.current.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])'),
      );
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const inside = sheetRef.current.contains(document.activeElement);
      if (event.shiftKey && (!inside || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
      // Keep the trigger on record: StrictMode re-runs this effect and must not lose it.
      openerRef.current?.focus({ preventScroll: true });
    };
  }, [open, onOpenChange, openerRef]);

  const hover = useHoverPanel({ open: menuOpen, onOpenChange: setMenuOpen });

  const go = (id: string, index: number) => {
    const hash = STOPS[index]?.hash;
    if (hash && hash !== window.location.hash) {
      window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
    }
    pinRef.current = { index, until: Date.now() + 1500 };
    setActive(index);
    setMenuOpen(false);
    setPreview(null);
    onOpenChange(false);
    // The sheet locks body scroll, so wait for its cleanup before moving the page.
    window.setTimeout(() => {
      const target = document.getElementById(id);
      target?.scrollIntoView({
        behavior: reduced() ? 'auto' : 'smooth',
        block: 'start',
      });
      // The act heading takes focus so the keyboard reader lands in the chapter, not on <body>.
      const heading = target?.querySelector<HTMLElement>('h2');
      if (!heading) return;
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }, 80);
  };

  const closeIfBlurred = (related: EventTarget | null) => {
    if (!(related instanceof Node) || !navRef.current?.contains(related)) setMenuOpen(false);
  };

  const onRailKey = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setMenuOpen(false);
      currentRef.current?.focus();
      return;
    }

    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('button.rail-menu-row'),
    );

    if (menuOpen && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      rows[event.key === 'Home' ? 0 : rows.length - 1]?.focus();
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!menuOpen) {
        setMenuOpen(true);
        window.setTimeout(() => firstRowRef.current?.focus(), 0);
        return;
      }
      const index = rows.indexOf(document.activeElement as HTMLButtonElement);
      const start = index === -1 ? (event.key === 'ArrowDown' ? -1 : rows.length) : index;
      const next = (start + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      rows[next]?.focus();
      return;
    }

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = (active + (event.key === 'ArrowRight' ? 1 : -1) + STOPS.length) % STOPS.length;
      go(STOPS[next]!.id, next);
    }
  };

  const shown = preview !== null ? STOPS[preview] : (STOPS[active] ?? STOPS[0]!);
  // Open menu, open sheet, keyboard focus or a pointer near the bottom edge all keep the nav on screen.
  const conceal = hidden && !menuOpen && !open && !focusWithin && !hotzone;

  const onNavFocus = () => setFocusWithin(true);
  const onNavBlur = (event: ReactFocusEvent<HTMLElement>) => {
    const next = event.relatedTarget as Node | null;
    closeIfBlurred(event.relatedTarget);
    if (!navRef.current?.contains(next) && !pillRef.current?.contains(next)) setFocusWithin(false);
  };

  return (
    <>
      <nav
        ref={navRef}
        className={`rail${onDark ? ' is-on-dark' : ''}${menuOpen ? ' is-open' : ''}`}
        aria-label="Chapters"
        onKeyDown={onRailKey}
        onPointerEnter={hover.handlers.onPointerEnter}
        onPointerLeave={(event) => {
          if (navRef.current?.contains(document.activeElement) && !hover.pinnedByHover()) return;
          hover.handlers.onPointerLeave(event);
        }}
        onFocus={onNavFocus}
        onBlur={onNavBlur}
      >
        <div className={`rail-hud${conceal ? ' is-hidden' : ''}`}>
          {/* DOM order puts the current row before the menu so Tab reaches the menu and Shift+Tab leaves it;
              CSS `order` keeps the menu above it on screen. */}
          <button
            ref={currentRef}
            type="button"
            className="rail-current"
            aria-expanded={menuOpen}
            aria-controls="rail-menu"
            onFocus={() => {
              hover.pin();
              setMenuOpen(true);
            }}
            onClick={() => {
              // The mouse already opened it, so the click keeps it open rather than toggling it shut.
              if (hover.pinnedByHover()) {
                hover.pin();
                return;
              }
              hover.pin();
              setMenuOpen(!menuOpen);
            }}
          >
            <span className="rail-live" aria-hidden="true" />
            <span className="rail-current-text">{`${shown.n} / ${shown.label.toUpperCase()}`}</span>
            <span className="rail-hint" aria-hidden="true">
              {menuOpen ? '−' : '+'}
            </span>
          </button>

          {menuOpen && (
            <div className="rail-menu" id="rail-menu">
              {STOPS.map((stop, index) => (
                <button
                  key={stop.id}
                  ref={index === 0 ? firstRowRef : undefined}
                  type="button"
                  className={`rail-menu-row${index === active ? ' is-active' : ''}`}
                  aria-current={index === active ? 'true' : undefined}
                  tabIndex={index === menuCursor ? 0 : -1}
                  {...hoverOpen(
                    () => setPreview(index),
                    () => setPreview(null),
                  )}
                  onFocus={() => {
                    setPreview(index);
                    setMenuCursor(index);
                  }}
                  onBlur={() => setPreview(null)}
                  onClick={() => go(stop.id, index)}
                >
                  <span className="rail-menu-n">{stop.n}</span>
                  <span className="rail-menu-label">{stop.label}</span>
                  <span className="rail-menu-mark" aria-hidden="true" />
                </button>
              ))}
              <p className="rail-menu-blurb" aria-hidden="true">
                {(preview !== null ? STOPS[preview] : STOPS[active])?.blurb}
              </p>
            </div>
          )}
        </div>

        <span className="rail-progress" aria-hidden="true">
          <span className="rail-progress-fill" style={{ width: `${progress * 100}%` }} />
        </span>
      </nav>

      <button
        ref={pillRef}
        type="button"
        className={`rail-pill${conceal ? ' is-hidden' : ''}`}
        onPointerEnter={(event) => {
          if (!isMouse(event) || open) return;
          openerRef.current = pillRef.current;
          onOpenChange(true);
        }}
        onClick={() => {
          // A tap does not focus the pill, so record it by hand before the sheet takes over.
          openerRef.current = pillRef.current;
          onOpenChange(true);
        }}
        onFocus={onNavFocus}
        onBlur={onNavBlur}
      >
        <span aria-hidden="true">≡</span> Contents
      </button>

      {open && (
        <div className="sheet-layer" onClick={() => onOpenChange(false)}>
          <div
            ref={sheetRef}
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sheet-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="sheet-head">
              <p id="sheet-title" className="sheet-title">
                Contents
              </p>
              <button type="button" className="sheet-close" onClick={() => onOpenChange(false)}>
                Close
              </button>
            </header>
            <div className="sheet-rows">
              {STOPS.map((stop, index) => (
                <button
                  key={stop.id}
                  ref={index === 0 ? sheetFirstRef : undefined}
                  type="button"
                  className="sheet-row"
                  onClick={() => go(stop.id, index)}
                >
                  <span className="sheet-n">{stop.n}</span>
                  <span className="sheet-text">
                    <span className="sheet-label">{stop.label}</span>
                    <span className="sheet-blurb">{stop.blurb}</span>
                  </span>
                  <span className="sheet-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              ))}
            </div>
            <p className="sheet-foot">Cloudbench · optical economics</p>
          </div>
        </div>
      )}
    </>
  );
}
