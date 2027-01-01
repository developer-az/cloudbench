/** The loading line lives in index.html so it can paint before any script. These report real progress to it. */
interface Boot { lit: (share: number) => void; done: () => void }
const boot = () => (window as unknown as { cloudbenchBoot?: Boot }).cloudbenchBoot;

export const bootLit = (share: number) => boot()?.lit(share);
export const bootDone = () => boot()?.done();

const SEEN = 'cloudbench:opened';
/** The opening unfolds once per tab; after that it is simply there. */
let first: boolean | undefined;
export function firstOpening(): boolean {
  if (first !== undefined) return first;
  try {
    first = !window.sessionStorage.getItem(SEEN);
    window.sessionStorage.setItem(SEEN, '1');
  } catch {
    // Without storage it may unfold again, which costs nothing.
    first = true;
  }
  return first;
}
