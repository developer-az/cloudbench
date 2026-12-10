/** Chart inks for the warm exhibit room: navy and amber on paper, with a rust reserved for faults. */
export const CHART = {
  ink: '#14110d',
  muted: '#6e675c',
  grid: '#d8d1c4',
  paper: '#fbfaf6',
  empty: '#ece7dd',
  navy: '#0b3558',
  amber: '#b8782c',
  rust: '#a5432f',
  rustWash: '#f1ddd6',
  teal: '#3f7f74',
  plum: '#6f5a8a',
  stone: '#8a7f6f',
} as const;

/** Lightpath and box colours, in the order they are assigned. */
export const PATH_COLORS = [CHART.navy, CHART.amber, CHART.teal, CHART.plum];

/** Text that sits on top of each path colour. */
export const ON_PATH = ['#ffffff', CHART.ink, '#ffffff', '#ffffff'];
