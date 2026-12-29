import showcaseRaw from '../data/ciena-showcase.json';
import type { CienaShowcaseModule, ShowcaseSource } from '../types';

export const cienaData = showcaseRaw as CienaShowcaseModule;

const sourceById = new Map(cienaData.sources.map((source) => [source.id, source]));
export const pickSources = (ids: string[]) =>
  ids.map((id) => sourceById.get(id)).filter((source): source is ShowcaseSource => Boolean(source));
