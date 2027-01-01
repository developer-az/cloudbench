import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { OPTICAL_DEBRIEF_HASH, OPTICAL_HASH } from '../lib/optical-restoration';

/** A short silent recording of each place a link can take you, and one line on what you can do there. */
export const PREVIEWS: Readonly<Record<string, { clip: string; text: string }>> = {
  [OPTICAL_HASH]: { clip: 'drill', text: 'Light a service, lose its fiber, then bring it back.' },
  [OPTICAL_DEBRIEF_HASH]: { clip: 'compare', text: 'Search for a path after the cut, or hold one ready.' },
  '#showcase': { clip: 'signal', text: 'Watch bits turn into light, one part of the equipment at a time.' },
  '#atlas-mbc-chain-east': { clip: 'atlas', text: 'Real offices, cloud regions, networks and trials on one map.' },
  '#trace-inspector': { clip: 'trace', text: 'Read a traceroute from your own computer, hop by hop. It stays in this tab.' },
  '#arena-optical': { clip: 'arena', text: 'Put two makers side by side and see how far each rate reaches.' },
  '#cost': { clip: 'cost', text: 'Move the sliders to compare a cloud bill with a private fiber.' },
  '#light': { clip: 'light', text: 'Follow one photo through six stops, and time the stretch in glass.' },
  '#fiber-3d': { clip: 'fiber', text: 'Turn one strand of glass around and see where the light travels.' },
  '#bench': { clip: 'bench', text: 'Pick a job and a city, and see which cloud region ranks first.' },
  '#nearest-cloud': { clip: 'bench', text: 'Choose a city to rank each cloud’s closest region.' },
  '#model': { clip: 'model', text: 'Drag the distance and watch the price step up.' },
  '#field': { clip: 'field', text: 'Six equipment makers on one speed and reach chart.' },
  '#initiatives': { clip: 'initiatives', text: 'Optics on the chip package, denser signals and the software loop.' },
  '#story': { clip: 'labs', text: 'Eight small labs, from the equipment shelf to the controller.' },
  '#method': { clip: 'method', text: 'The assumptions, the glossary and every dated source.' },
};

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  || Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

/** The recording plays only while `live`, and downloads nothing before then but one small picture. */
export function Preview({ hash, live }: { hash: string; live: boolean }) {
  const [moving, setMoving] = useState(false);
  const [asked, setAsked] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const play = live && !still();
  const clip = `${import.meta.env.BASE_URL}previews/${PREVIEWS[hash]!.clip}`;
  useEffect(() => { if (play) setAsked(true); }, [play]);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (play) void element.play().catch(() => { /* the picture stays */ });
    else { element.pause(); setMoving(false); }
  }, [play, asked]);
  return (
    <span className="preview" data-moving={(play && moving) || undefined} aria-hidden="true">
      <img src={`${clip}.webp`} alt="" width={720} height={450} loading="lazy" decoding="async" />
      {asked && <video ref={video} src={`${clip}.mp4`} muted loop playsInline preload="none" tabIndex={-1} onPlaying={() => setMoving(true)} />}
    </span>
  );
}

/** With a mouse or keyboard a preview plays when you point at it. On a touch screen, the one nearest the middle plays. */
export function useNearest(container: RefObject<HTMLElement | null>, selector: string): number {
  const [index, setIndex] = useState(-1);
  useEffect(() => {
    if (!container.current || !window.matchMedia('(hover: none)').matches) return;
    const items = [...container.current.querySelectorAll(selector)];
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const at = items.indexOf(entry.target);
        setIndex((current) => entry.isIntersecting ? at : current === at ? -1 : current);
      }
    }, { rootMargin: '-45% 0px -45% 0px' });
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [container, selector]);
  return index;
}
