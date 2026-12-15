import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { FIBRE_MS_PER_KM } from '../lib/wire';
import { hoverOpen, useHoverPanel } from './hoverIntent';
import { useExhibitNav } from './nav';
import { EXHIBIT_ACTS } from './router';
import { useAnimatedNumber } from './useAnimatedNumber';

const PHOTO = `${import.meta.env.BASE_URL}story/photo.jpg`;
const PHOTO_WEBP = `${import.meta.env.BASE_URL}story/photo.webp`;

// The same 500 km example the Light act opens on, timed with the shared fibre constant.
const EXAMPLE_KM = 500;
const EXAMPLE_MS = (EXAMPLE_KM * FIBRE_MS_PER_KM).toFixed(1);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function Prologue({ onContents }: { onContents: (trigger: HTMLElement) => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const contentsRef = useRef<HTMLButtonElement>(null);
  const [countUp, setCountUp] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (countUp) return;
    const id = requestAnimationFrame(() => setCountUp(true));
    return () => cancelAnimationFrame(id);
  }, [countUp]);

  const animatedKm = Math.round(useAnimatedNumber(countUp ? EXAMPLE_KM : 0, 900));
  const displayMs = useAnimatedNumber(countUp ? Number(EXAMPLE_MS) : 0, 900).toFixed(1);

  // Pointer parallax is damped in a rAF loop and only ever runs on movement, never on a timer.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let raf = 0;
    let running = false;

    const paint = () => {
      currentX += (targetX - currentX) * 0.12;
      currentY += (targetY - currentY) * 0.12;
      stage.style.setProperty('--tilt-x', `${currentX.toFixed(3)}deg`);
      stage.style.setProperty('--tilt-y', `${currentY.toFixed(3)}deg`);
      if (Math.abs(targetX - currentX) > 0.005 || Math.abs(targetY - currentY) > 0.005) {
        raf = requestAnimationFrame(paint);
        return;
      }
      running = false;
    };

    const kick = () => {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(paint);
    };

    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = stage.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      targetY = clamp(nx * 8, -4, 4);
      targetX = clamp(-ny * 8, -4, 4);
      kick();
    };

    const leave = () => {
      targetX = 0;
      targetY = 0;
      kick();
    };

    const onScroll = () => {
      const camera = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
      stage.style.setProperty('--cam', camera.toFixed(3));
    };

    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerleave', leave);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      cancelAnimationFrame(raf);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerleave', leave);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const goToLight = () => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .getElementById('exhibit-light')
      ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  const goToArena = () => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .getElementById('arena')
      ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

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
        <nav className="pro-nav" aria-label="Benchmarks">
          <button type="button" onClick={goToArena}>
            Leaderboard
          </button>
          <button type="button" onClick={() => navigate('#bench')}>
            Bench
          </button>
          <button type="button" onClick={() => navigate('#field')}>
            Compare
          </button>
          <button type="button" onClick={() => navigate('#story')}>
            Ciena story
          </button>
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

      <div className="pro-grid">
        <div className="pro-copy">
          <p className="pro-eyebrow">Cloud &amp; optical benchmarks · head to head</p>
          <h1 id="pro-title">
            <span>A photo</span>
            <span>becomes</span>
            <span>light</span>
          </h1>
          <p className="pro-lede">
            Benchmark the glass and the cloud behind it: Geekbench leaderboards, six optical
            platforms on one chart, and what every kilometre costs.
          </p>
          <div className="pro-actions">
            <button type="button" className="pro-action pro-action--primary" onClick={goToArena}>
              Open the leaderboard
            </button>
            <button type="button" className="pro-action" onClick={() => navigate('#bench')}>
              Run your latency
            </button>
          </div>
          <button type="button" className="pro-cue" onClick={goToLight}>
            <span className="pro-cue-line" aria-hidden="true" />
            Scroll to follow the light
          </button>
        </div>

        <div className="pro-stage" ref={stageRef}>
          <div className="pro-stage-inner">
            <span className="pro-spotlight" aria-hidden="true" />
            <span className="pro-horizon" aria-hidden="true" />
            <span className="pro-floor" aria-hidden="true" />

            <div className="pro-frame">
              <div className="pro-back-plane" aria-hidden="true">
                <img src={PHOTO} alt="" width={720} height={480} />
              </div>

              <div className="pro-photo">
                <div className="pro-image">
                  <picture>
                    <source srcSet={PHOTO_WEBP} type="image/webp" />
                    <img src={PHOTO} width={720} height={480} alt="A person taking a photograph with a phone" fetchPriority="high" />
                  </picture>
                  <span className="pro-glare" aria-hidden="true" />
                </div>
                <span className="pro-edge pro-edge--left" aria-hidden="true" />
                <span className="pro-edge pro-edge--bottom" aria-hidden="true" />
              </div>

              <div className="pro-reflection" aria-hidden="true">
                <img src={PHOTO} alt="" width={720} height={480} />
              </div>

              <div
                className="pro-spec"
                aria-label={`One photo · ${animatedKm} kilometres · ${displayMs} milliseconds in glass`}
              >
                <span className="pro-spec-dot" aria-hidden="true" />
                <span className="pro-spec-stat">
                  <span className="pro-spec-n">
                    {animatedKm}
                    <i className="unit-case">km</i>
                  </span>
                  <span className="pro-spec-k">one photo</span>
                </span>
                <span className="pro-spec-rule" aria-hidden="true" />
                <span className="pro-spec-stat">
                  <span className="pro-spec-n">
                    {displayMs}
                    <i className="unit-case">ms</i>
                  </span>
                  <span className="pro-spec-k">in glass</span>
                </span>
              </div>
            </div>
          </div>

          <p className="pro-caption">
            <span>A photo, before it becomes light.</span>
            <span className="pro-credit">
              <a href="https://unsplash.com/photos/X0OoHrPvgXE" target="_blank" rel="noreferrer">
                Luca Zanon / Unsplash
              </a>
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
