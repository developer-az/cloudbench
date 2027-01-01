import { bootLit } from './lib/boot';

// Everything visible sits behind this import, so the loading line in index.html paints without waiting for it.
void import('./start').then(({ start }) => {
  bootLit(55);
  start();
});
