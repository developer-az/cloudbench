/** Chart inks for the warm exhibit room: navy and amber on paper, with a rust reserved for faults. */
export const CHART = {
  ink: '#10141d',
  muted: '#535d70',
  grid: '#d8dde6',
  paper: '#ffffff',
  empty: '#e9ecf2',
  navy: '#1f3a68',
  amber: '#c87a10',
  rust: '#c2261b',
  rustWash: '#ffe9e6',
  teal: '#4a63c9',
  plum: '#6a60b4',
  stone: '#727d91',
} as const;

/** Lightpath and box colours, in the order they are assigned. */
export const PATH_COLORS = [CHART.navy, CHART.amber, CHART.teal, CHART.plum];

/** Text that sits on top of each path colour. */
export const ON_PATH = ['#ffffff', CHART.ink, '#ffffff', '#ffffff'];
