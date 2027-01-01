import { useEffect, useRef } from 'react';
import { nearestOn, pointOn, TALL, TALL_QUERY, WIDE, type Curve } from '../lib/light-route';

export type Beat = 0 | 1 | 2 | 3;

interface Strand { offset: number; phase: number; twist: number; speed: number; color: string; weight: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number }

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const ease = (value: number) => 1 - (1 - clamp(value)) ** 3;
/** A repeatable number in 0..1, so the bundle looks the same on every visit. */
const noise = (seed: number) => { const n = Math.sin(seed * 127.1) * 43758.5453; return n - Math.floor(n); };

// White-hot in the middle of the bundle, infrared at its edge.
const HEAT = ['255,246,228', '255,214,140', '255,176,72', '255,126,48', '255,82,54'];
const STEPS = 54;
const CUT_MS = 900;
const TRAVEL_MS = 1100;

const strands = (count: number): Strand[] => Array.from({ length: count }, (_, i) => {
  const offset = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
  return {
    offset,
    phase: noise(i + 1) * Math.PI * 2,
    twist: 1.4 + noise(i + 40) * 1.5,
    speed: .17 + noise(i + 80) * .16,
    color: HEAT[Math.min(HEAT.length - 1, Math.floor(Math.abs(offset) * HEAT.length))]!,
    weight: .7 + noise(i + 120) * .9,
  };
});

/**
 * The opening's light: a bundle of glass that carries the signal, breaks, and hands over to the detour.
 * Decorative for assistive tech; the button and status text beside it say and do the same things.
 */
/** `elsewhere`: the visit begins at a chapter further down. */
export function LightScene({ beat, intro, elsewhere, onCut }: { beat: Beat; intro: boolean; elsewhere: boolean; onCut: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hint = useRef<HTMLSpanElement>(null);
  const live = useRef({ beat, onCut, since: 0, cutAt: .52, redraw: () => {} });

  useEffect(() => {
    const state = live.current;
    state.onCut = onCut;
    if (state.beat === beat) return;
    if (beat === 1) state.cutAt = .52;
    state.beat = beat;
    state.since = performance.now();
    state.redraw();
  }, [beat, onCut]);

  useEffect(() => {
    const node = canvas.current!;
    const ctx = node.getContext('2d');
    if (!ctx) return;
    const state = live.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const tall = window.matchMedia(TALL_QUERY);
    const bloom = document.createElement('canvas');
    const bloomCtx = bloom.getContext('2d')!;
    const pointer = { x: -999, y: -999, pull: 0, over: false };
    const opened = performance.now();
    let width = 0, height = 0, frame = 0, visible = !elsewhere, last = 0, burst = 0;
    // A slow machine gets fewer strands rather than a slow page.
    let lite = false, slow = 0;
    let bundle: Strand[] = [], lean: Strand[] = [], sparks: Spark[] = [];
    state.since = opened - (intro ? 0 : 10_000);

    const size = () => {
      const box = node.getBoundingClientRect();
      const scale = lite ? 1 : Math.min(window.devicePixelRatio || 1, tall.matches ? 2 : 1.75);
      width = box.width; height = box.height;
      node.width = Math.round(width * scale); node.height = Math.round(height * scale);
      bloom.width = Math.max(1, Math.round(width / 7)); bloom.height = Math.max(1, Math.round(height / 7));
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      bundle = strands(lite ? 14 : tall.matches ? 20 : 34);
      lean = strands(lite || tall.matches ? 9 : 14);
    };

    /** One strand as screen points. They meet at each city and open up between them. */
    const trace = (curve: Curve, strand: Strand, spread: number, time: number) => {
      const points: [number, number][] = [];
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS;
        const [x, y] = pointOn(curve, t);
        const [nx, ny] = pointOn(curve, Math.min(1, t + .01));
        const [px, py] = pointOn(curve, Math.max(0, t - .01));
        const dx = (nx - px) * width, dy = (ny - py) * height, length = Math.hypot(dx, dy) || 1;
        const belly = Math.sin(Math.PI * t) ** .85 * spread;
        const sway = Math.cos(strand.phase + t * strand.twist * 2.4 + time * .00022);
        const off = belly * (strand.offset * .72 + sway * .34);
        let sx = x * width - (dy / length) * off;
        let sy = y * height + (dx / length) * off;
        if (pointer.pull > .01) {
          const ox = sx - pointer.x, oy = sy - pointer.y, d = Math.hypot(ox, oy) || 1;
          const push = pointer.pull * 30 * Math.exp(-(d * d) / 9000) * Math.sin(Math.PI * t);
          sx += (ox / d) * push; sy += (oy / d) * push;
        }
        points.push([sx, sy]);
      }
      return points;
    };

    const line = (points: [number, number][], from: number, to: number, style: string, weight: number) => {
      const a = clamp(from) * STEPS, b = clamp(to) * STEPS;
      if (b - a < .05) return;
      const at = (s: number): [number, number] => {
        const i = Math.min(STEPS - 1, Math.floor(s)), k = s - i;
        return [points[i]![0] + (points[i + 1]![0] - points[i]![0]) * k, points[i]![1] + (points[i + 1]![1] - points[i]![1]) * k];
      };
      ctx.strokeStyle = style; ctx.lineWidth = weight; ctx.beginPath();
      ctx.moveTo(...at(a));
      for (let i = Math.ceil(a + .001); i < b; i++) ctx.lineTo(...points[i]!);
      ctx.lineTo(...at(b));
      ctx.stroke();
    };

    const glow = (x: number, y: number, radius: number, color: string, alpha: number) => {
      if (alpha <= .01) return;
      const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
      for (let i = 0; i <= 10; i++) fill.addColorStop(i / 10, `rgba(${color},${alpha * (1 - i / 10) ** 3.2})`);
      ctx.fillStyle = fill; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };

    const draw = (now: number) => {
      const scene = tall.matches ? TALL : WIDE;
      const quiet = still.matches;
      const elapsed = quiet ? 1e5 : now - state.since;
      const time = quiet ? 0 : now;
      const opening = quiet || !intro ? 1 : ease((now - opened) / 1500);
      const spread = (tall.matches ? 40 : Math.min(112, width * .078)) * opening;
      const passed = now - last, delta = Math.min(40, passed); last = now;
      if (!lite && !quiet && passed < 1000) {
        slow = passed > 30 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 24) { lite = true; size(); }
      }
      pointer.pull += ((pointer.over && !quiet ? 1 : 0) - pointer.pull) * .08;

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const { beat: at, cutAt } = state;
      const broken = at >= 2;
      const snap = broken ? (at === 2 ? ease(elapsed / CUT_MS) : 1) : 0;

      for (const curve of scene.idle) {
        line(trace(curve, { ...lean[0]!, offset: 0 }, 6, 0), 0, 1, `rgba(140,156,186,${.2 * opening})`, 1);
      }
      const spare = scene.detour.map((curve) => lean.map((strand) => trace(curve, strand, spread * .34, time)));
      for (const leg of spare) for (const points of leg) line(points, 0, 1, `rgba(150,166,196,${.085 * opening})`, .8);

      // The glass is there before the light is. A broken strand springs back and droops from its loose end.
      const main = bundle.map((strand, i) => {
        const points = trace(scene.working, strand, spread, time);
        const gap = snap * (.018 + noise(i + 7) * .05);
        if (snap) points.forEach((point, step) => {
          const t = step / STEPS, side = t < cutAt ? -1 : 1;
          const near = clamp(1 - Math.abs(t - cutAt) / .24) ** 2.2;
          point[1] += near * snap * (18 + noise(i + 3) * 62);
          point[0] += side * near * snap * (6 + noise(i + 9) * 22);
        });
        return { strand, points, left: cutAt - gap, right: cutAt + gap };
      });
      for (const { points, left, right } of main) {
        const glass = `rgba(150,166,196,${.15 - .04 * snap})`;
        if (!broken) line(points, 0, 1, glass, .9);
        else { line(points, 0, left, glass, .9); line(points, right, 1, glass, .9); }
      }

      ctx.globalCompositeOperation = 'lighter';
      const arrive = at === 1 ? (intro && state.since === opened ? 1 : clamp(elapsed / TRAVEL_MS)) : 0;
      if (at === 1 || (at === 2 && elapsed < CUT_MS)) {
        const drain = at === 2 ? clamp(elapsed / CUT_MS) : 0;
        for (const { strand, points, left, right } of main) {
          const alpha = (.2 + .2 * (1 - Math.abs(strand.offset))) * (1 - drain);
          const lit = `rgba(${strand.color},${alpha})`;
          if (at === 1) line(points, 0, arrive, lit, strand.weight);
          else { line(points, 0, left, lit, strand.weight); line(points, right + drain * (1 - right), 1, lit, strand.weight); }
          if (at === 1 && !quiet) for (let p = 0; p < 2; p++) {
            const head = ((now * .001 * strand.speed + strand.phase + p * .5) % 1) * 1.16 - .08;
            if (head < arrive) for (let k = 0; k < 4; k++) {
              line(points, head - .09 + k * .0225, Math.min(arrive, head - .0675 + k * .0225), `rgba(${strand.color},${.16 + k * .24})`, strand.weight + .2 + k * .25);
            }
          }
        }
      }
      if (at === 3) {
        const reach = clamp(elapsed / (TRAVEL_MS * 1.5)) * 2;
        spare.forEach((leg, l) => leg.forEach((points, i) => {
          const strand = lean[i]!;
          line(points, 0, reach - l, `rgba(${strand.color},.44)`, strand.weight + .3);
          if (quiet) return;
          const head = ((now * .0006 * strand.speed * 2 + strand.phase) % 1) * 2.1 - l;
          if (head < reach - l) for (let k = 0; k < 4; k++) {
            line(points, head - .12 + k * .03, Math.min(1, head - .09 + k * .03), `rgba(${strand.color},${.2 + k * .22})`, strand.weight + .3 + k * .25);
          }
        }));
      }

      const spot = ([x, y]: readonly [number, number]) => [x * width, y * height] as const;
      const [ax, ay] = spot(scene.cities.ashburn), [cx, cy] = spot(scene.cities.columbia), [rx, ry] = spot(scene.cities.richmond);
      const reached = at === 1 ? clamp((arrive - .9) * 10) : at === 3 ? clamp((elapsed / (TRAVEL_MS * 1.5) - .9) * 10) : 0;
      const sent = at === 0 ? 0 : at === 2 ? .35 : 1;
      const halo = tall.matches ? 90 : 190;
      glow(ax, ay, halo, '255,168,70', .5 * sent); glow(cx, cy, halo, '255,186,96', .6 * reached);
      if (at === 3) glow(rx, ry, halo * .7, '255,168,70', .42 * clamp(elapsed / TRAVEL_MS));

      if (at === 2 && !quiet && burst !== state.since) {
        burst = state.since;
        const [x, y] = spot(pointOn(scene.working, cutAt));
        sparks = Array.from({ length: 46 }, () => {
          const angle = Math.random() * Math.PI * 2, force = .04 + Math.random() * .3;
          return { x, y, vx: Math.cos(angle) * force, vy: Math.sin(angle) * force - .05, life: 1 };
        });
      }
      if (at === 2) {
        const [x, y] = spot(pointOn(scene.working, cutAt));
        glow(x, y, halo * 1.3, '255,92,60', .75 * (1 - clamp(elapsed / 700)) + .1);
      }
      sparks = sparks.filter((spark) => spark.life > 0);
      for (const spark of sparks) {
        const drag = .996 ** delta; spark.vx *= drag; spark.vy = spark.vy * drag + .0004 * delta; spark.x += spark.vx * delta; spark.y += spark.vy * delta; spark.life -= delta / 1100;
        ctx.strokeStyle = `rgba(255,190,110,${clamp(spark.life)})`; ctx.lineWidth = 1.4; ctx.beginPath();
        ctx.moveTo(spark.x, spark.y); ctx.lineTo(spark.x - spark.vx * 26, spark.y - spark.vy * 26); ctx.stroke();
      }

      // Bloom: a small copy drawn back large.
      bloomCtx.clearRect(0, 0, bloom.width, bloom.height);
      bloomCtx.drawImage(node, 0, 0, bloom.width, bloom.height);
      ctx.globalAlpha = .5; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bloom, 0, 0, width, height);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      for (const [x, y, on] of [[ax, ay, sent === 1], [cx, cy, reached > .5], [rx, ry, at === 3], [...spot(scene.cities.baltimore), false]] as const) {
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = on ? '#fff6e4' : '#07090e'; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = on ? '#fff6e4' : '#8f9ab0'; ctx.stroke();
      }
    };

    const loop = (now: number) => { frame = 0; if (!visible) return; draw(now); if ( !still.matches && !document.hidden) frame = requestAnimationFrame(loop); };
    const wake = () => { if (!frame) frame = requestAnimationFrame(loop); };
    state.redraw = wake;

    const resize = new ResizeObserver(() => { size(); if (visible) draw(performance.now()); });
    resize.observe(node);
    const seen = new IntersectionObserver(([entry]) => { visible = !!entry?.isIntersecting; if (visible) wake(); });
    // A link into a chapter starts at the top for a moment behind the loading line. Nothing is drawn for that.
    let waiting = 0;
    const watch = () => {
      window.clearTimeout(waiting);
      window.removeEventListener('scroll', watch);
      seen.observe(node);
    };
    if (elsewhere) { window.addEventListener('scroll', watch, { once: true, passive: true }); waiting = window.setTimeout(watch, 1500); }
    else watch();

    const locate = (event: PointerEvent) => {
      const box = node.getBoundingClientRect();
      const x = event.clientX - box.left, y = event.clientY - box.top;
      return { x, y, ...nearestOn((tall.matches ? TALL : WIDE).working, x, y, width, height) };
    };
    const reach = () => (tall.matches ? 44 : 84);
    const move = (event: PointerEvent) => {
      const at = locate(event);
      pointer.x = at.x; pointer.y = at.y; pointer.over = event.pointerType === 'mouse';
      const ready = state.beat === 1 && at.distance < reach() && at.t > .08 && at.t < .92 && event.pointerType === 'mouse';
      node.style.cursor = ready ? 'pointer' : '';
      if (hint.current) {
        hint.current.dataset.on = String(ready);
        hint.current.style.transform = `translate(${at.x + 16}px, ${at.y + 16}px)`;
      }
    };
    const leave = () => { pointer.over = false; if (hint.current) hint.current.dataset.on = 'false'; };
    const press = (event: MouseEvent) => {
      const at = locate(event as PointerEvent);
      if (state.beat !== 1 || at.distance > reach()) return;
      state.cutAt = clamp(at.t, .14, .86);
      leave();
      state.onCut();
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerleave', leave);
    node.addEventListener('click', press);
    document.addEventListener('visibilitychange', wake);
    still.addEventListener('change', wake);
    wake();
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(waiting);
      window.removeEventListener('scroll', watch);
      resize.disconnect(); seen.disconnect();
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerleave', leave);
      node.removeEventListener('click', press);
      document.removeEventListener('visibilitychange', wake);
      still.removeEventListener('change', wake);
      state.redraw = () => {};
    };
  }, [intro, elsewhere]);

  return (
    <>
      <canvas ref={canvas} className="light-canvas" aria-hidden="true" />
      <span ref={hint} className="light-hint" aria-hidden="true">Cut here</span>
    </>
  );
}
