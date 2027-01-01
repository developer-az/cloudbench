import { describe, expect, it } from 'vitest';
import { searchAtlas, type AtlasEntry } from './atlas-search';

const entry = (id: string, label: string, text = ''): AtlasEntry => ({ kind: 'site', id, label, hint: 'Office', text });
const entries = [
  entry('dc', 'NOAA Suitland', 'Maryland fiber'),
  entry('brazil', 'AWS South America (São Paulo)'),
  entry('office', 'Ciena principal office', 'Hanover, MD'),
  entry('hq', 'Ciena headquarters', 'Fulton, MD'),
];
const ids = (query: string) => searchAtlas(entries, query).map(({ id }) => id);

describe('Atlas search', () => {
  it('finds places by name, town or unaccented spelling in any word order', () => {
    expect(ids('sao paulo')).toEqual(['brazil']);
    expect(ids('fulton ciena')).toEqual(['hq']);
    expect(ids('nowhere')).toEqual([]);
    expect(ids('  ')).toHaveLength(4);
  });
  it('puts names that start with the query first', () => {
    expect(searchAtlas([entry('a', 'Near Ciena'), ...entries], 'ciena').map(({ id }) => id)).toEqual(['office', 'hq', 'a']);
  });
});
