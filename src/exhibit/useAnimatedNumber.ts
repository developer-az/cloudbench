import { useEffect, useRef, useState } from 'react';

/** Tweens between model values so figures glide when a control moves. First mount shows the value as-is. */
export function useAnimatedNumber(target: number, durationMs = 350): number {
  const [display, setDisplay] = useState(target);
  const positionRef = useRef(target);
  const rafRef = useRef(0);

  useEffect(() => {
    if (!Number.isFinite(target)) {
      positionRef.current = target;
      setDisplay(target);
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      positionRef.current = target;
      setDisplay(target);
      return;
    }

    const from = positionRef.current;
    if (from === target) return;

    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - t) * (1 - t) * (1 - t);
      const next = from + (target - from) * eased;
      positionRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        positionRef.current = target;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, durationMs]);

  return display;
}