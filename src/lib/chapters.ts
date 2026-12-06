/** The Learn chapters in page order. The slug is the data file name; the id is the section anchor. */
export const CHAPTERS = [
  { slug: 'ciena', id: 'learn-ciena' },
  { slug: 'compare', id: 'learn-compare' },
  { slug: 'trip', id: 'learn-trip' },
  { slug: 'joins', id: 'learn-joins' },
  { slug: 'light', id: 'learn-light' },
  { slug: 'incident', id: 'learn-incident' },
  { slug: 'pipeline', id: 'learn-pipeline' },
  { slug: 'handoff', id: 'learn-handoff' },
] as const;

export const CHAPTER_IDS: string[] = CHAPTERS.map((chapter) => chapter.id);

/** Hashes that should open the Learn view, including the view itself. */
export const LEARN_HASHES: string[] = ['#learn', ...CHAPTER_IDS.map((id) => `#${id}`)];
