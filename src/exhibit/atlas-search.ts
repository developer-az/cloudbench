import type { PlaceMark } from './atlas-marks';

export interface AtlasEntry {
  kind: 'site' | 'link';
  id: string;
  label: string;
  hint: string;
  /** Everything the entry can be found by. */
  text: string;
  mark?: PlaceMark;
}

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Every typed word must match somewhere; names that start with the query come first. */
export function searchAtlas(entries: readonly AtlasEntry[], query: string): AtlasEntry[] {
  const wanted = plain(query).trim();
  if (!wanted) return [...entries];
  const words = wanted.split(/\s+/);
  const rank = ({ label }: AtlasEntry) => {
    const name = plain(label);
    return name.startsWith(wanted) ? 0 : name.includes(wanted) ? 1 : 2;
  };
  return entries.filter((entry) => {
    const text = plain(`${entry.label} ${entry.hint} ${entry.text}`);
    return words.every((word) => text.includes(word));
  }).sort((a, b) => rank(a) - rank(b));
}
