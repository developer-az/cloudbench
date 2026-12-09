import { useEffect, useRef } from 'react';
import { FIBRE_MS_PER_KM } from '../lib/wire';

const PHOTO = `${import.meta.env.BASE_URL}story/photo.jpg`;

// The same 500 km example the Light act opens on, timed with the shared fibre constant.
const EXAMPLE_KM = 500;
const EXAMPLE_MS = (EXAMPLE_KM * FIBRE_MS_PER_KM).toFixed(1);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function Prologue({ onContents }: { onContents: (trigger: HTMLElement) => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const contentsRef = useRef<HTMLButtonElement>(null);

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

  const openContents = () => {
    if (!window.matchMedia('(max-width: 760px)').matches) {
      goToLight();
      return;
    }
    // The tapped button is the sheet's way back, so hand it over before opening.
    const trigger = contentsRef.current;
    if (trigger) onContents(trigger);
  };

  return (
    <section className="pro" aria-labelledby="pro-title">
      <header className="pro-head">
        <a className="pro-brand" href="#exhibit">
          <span className="pro-mark" aria-hidden="true" />
          Cloudbench
        </a>
        <button ref={contentsRef} type="button" className="pro-contents" onClick={openContents}>
          Contents
        </button>
      </header>

      <div className="pro-grid">
        <div className="pro-copy">
          <p className="pro-eyebrow">Optical economics · a working showroom</p>
          <h1 id="pro-title">
            <span>A photo</span>
            <span>becomes</span>
            <span>light.</span>
          </h1>
          <p className="pro-lede">
            Follow one picture from a phone to a server, and see what every kilometre of glass
            costs.
          </p>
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
                  <img src={PHOTO} width={720} height={480} alt="A person taking a photograph with a phone" />
                  <span className="pro-glare" aria-hidden="true" />
                </div>
                <span className="pro-edge pro-edge--left" aria-hidden="true" />
                <span className="pro-edge pro-edge--bottom" aria-hidden="true" />
              </div>

              <div className="pro-reflection" aria-hidden="true">
                <img src={PHOTO} alt="" width={720} height={480} />
              </div>

              <svg
                className="pro-path"
                viewBox="0 0 300 230"
                fill="none"
                aria-hidden="true"
                focusable="false"
              >
                <defs>
                  <linearGradient
                    id="pro-path-fade"
                    gradientUnits="userSpaceOnUse"
                    x1="4"
                    y1="34"
                    x2="296"
                    y2="216"
                  >
                    <stop offset="0" stopColor="#e8bd80" stopOpacity="0.95" />
                    <stop offset="0.55" stopColor="#d9a15b" stopOpacity="0.9" />
                    <stop offset="1" stopColor="#f3d7a8" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M4 34 C 68 26, 86 110, 154 132 S 252 176, 296 216"
                  stroke="#e8bd80"
                  strokeWidth="9"
                  strokeOpacity="0.2"
                  filter="blur(6px)"
                />
                <path
                  d="M4 34 C 68 26, 86 110, 154 132 S 252 176, 296 216"
                  stroke="url(#pro-path-fade)"
                  strokeWidth="1.8"
                />
                <circle cx="4" cy="34" r="5" fill="#f6e3bd" />
                <circle cx="4" cy="34" r="11" fill="#e8bd80" fillOpacity="0.18" />
                <circle cx="214" cy="164" r="2" fill="#f3d7a8" fillOpacity="0.7" />
              </svg>

              <div className="pro-spec">
                <span className="pro-spec-dot" aria-hidden="true" />
                <span>
                  One photo · {EXAMPLE_KM} <span className="unit-case">km</span> · {EXAMPLE_MS}{' '}
                  <span className="unit-case">ms</span> in glass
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
