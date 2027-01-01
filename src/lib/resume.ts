/** Remembers the section a visitor was reading, so the opening can offer to go back there. */
const KEY = 'cloudbench:place';

/** The place to offer next: the section being read, or the last one while the visitor is on the opening. */
export const nextPlace = (saved: string | null, reading: string, opening: string): string | null =>
  reading === opening ? saved : reading;

/** A stored place counts only while the page still has that section. */
export const validPlace = (raw: string | null, known: readonly string[]): string | null =>
  raw !== null && known.includes(raw) ? raw : null;

// Storage can be blocked or full; then the opening simply makes no offer.
export function loadPlace(known: readonly string[]): string | null {
  try {
    return validPlace(window.localStorage.getItem(KEY), known);
  } catch {
    return null;
  }
}

export function savePlace(id: string): void {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Nothing to do: continuing is a convenience.
  }
}
