import { useCallback, useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

/** Hover only means intent for a real mouse; touch and pen taps go through click and keyboard instead. */
export const isMouse = (event: { pointerType: string }): boolean => event.pointerType === 'mouse';

/**
 * Pointer handlers that run `onEnter` / `onLeave` for a mouse only. A touch tap never opens anything on
 * its emulated hover, so the click that follows it cannot toggle the same thing shut.
 */
export function hoverOpen<T extends Element = Element>(
  onEnter: () => void,
  onLeave?: () => void,
): {
  onPointerEnter: (event: ReactPointerEvent<T>) => void;
  onPointerLeave: (event: ReactPointerEvent<T>) => void;
} {
  return {
    onPointerEnter: (event) => {
      if (isMouse(event)) onEnter();
    },
    onPointerLeave: (event) => {
      if (isMouse(event)) onLeave?.();
    },
  };
}

/**
 * Hover-to-open for a trigger and the panel it opens. The panel opens at once on mouse enter and closes a
 * short grace period after the mouse leaves both, so crossing the gap between them does not flicker.
 * `pinnedByHover()` lets a click on a hover-opened trigger keep the panel open instead of toggling it.
 */
export function useHoverPanel({
  open,
  onOpenChange,
  closeDelayMs = 220,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  closeDelayMs?: number;
}) {
  const timer = useRef<number | null>(null);
  const openedByHover = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;

  const cancelClose = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => cancelClose, [cancelClose]);
  useEffect(() => {
    if (!open) openedByHover.current = false;
  }, [open]);

  const enter = useCallback(
    (event: ReactPointerEvent) => {
      if (!isMouse(event)) return;
      cancelClose();
      if (!openRef.current) {
        openedByHover.current = true;
        onOpenChange(true);
      }
    },
    [cancelClose, onOpenChange],
  );

  const leave = useCallback(
    (event: ReactPointerEvent) => {
      if (!isMouse(event) || !openedByHover.current) return;
      cancelClose();
      timer.current = window.setTimeout(() => {
        timer.current = null;
        // Keyboard focus inside the panel keeps it open; only a hover-opened panel closes on leave.
        if (openedByHover.current) onOpenChange(false);
      }, closeDelayMs);
    },
    [cancelClose, closeDelayMs, onOpenChange],
  );

  /** A click or key press takes ownership: the panel no longer closes when the mouse leaves. */
  const pin = useCallback(() => {
    cancelClose();
    openedByHover.current = false;
  }, [cancelClose]);

  const pinnedByHover = useCallback(() => openedByHover.current && openRef.current, []);

  return {
    handlers: { onPointerEnter: enter, onPointerLeave: leave },
    pin,
    pinnedByHover,
    cancelClose,
  };
}
