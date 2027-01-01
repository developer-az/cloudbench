import { describe, expect, it } from 'vitest';
import readme from '../../public/logos/README.md?raw';
import data from '../data/atlas-sites.json';
import type { AtlasSite } from '../lib/atlas';
import { COUNTRY_NAMES, LOGO_SHAPE, LINK_MARKS, orgOf, ORGS, pinLogo, placeMark, type Country } from './atlas-marks';

const files = Object.keys(import.meta.glob('../../public/{logos,flags}/*.svg', { query: '?url' }));
const sites = data.sites as unknown as AtlasSite[];
// Loose boxes: enough to catch a flag on the wrong country, not a border check.
const BOXES: Record<Country, [south: number, north: number, west: number, east: number]> = {
  us: [24, 49.5, -125, -66], ca: [42, 70, -141, -52], in: [8, 35, 68, 97], fi: [59, 70, 20, 32], cn: [18, 53, 73, 135], de: [47, 55, 5, 15],
  gb: [49, 61, -8, 2], jp: [24, 46, 123, 146], ie: [51, 55.5, -11, -5.5], sg: [1, 1.5, 103.5, 104.1], br: [-34, 5, -74, -34],
};

describe('Atlas marks', () => {
  it('puts a logo only on places listed under that organization, from a listed local file', () => {
    for (const site of sites) {
      const { logo } = placeMark(site);
      if (!logo) continue;
      // Anything that is not the company's own office or region must be a NOAA node or a named trial partner.
      if (!['hq', 'office', 'cloud-region'].includes(site.kind)) expect(['noaa', 'internet2', 'meta'], site.id).toContain(logo);
      expect(files).toContain(`../../public/logos/${logo}.svg`);
      expect(readme).toContain(`\`${logo}.svg\``);
      expect(LOGO_SHAPE[logo]).toBeGreaterThan(0);
    }
    const logoOf = (id: string) => placeMark(sites.find((site) => site.id === id)!).logo;
    expect([logoOf('ciena-fulton'), logoOf('azure-eastus'), logoOf('microsoft-redmond'), logoOf('infinera-sanjose')]).toEqual(['ciena', 'azure', 'microsoft', 'nokia']);
    expect([logoOf('noaa-suitland'), logoOf('trial-chicago'), logoOf('trial-singapore')]).toEqual(['noaa', 'internet2', 'meta']);
    // No single organization runs these, so they keep a plain symbol.
    expect(['ashburn', 'columbia', 'dallas-hub', 'virginia-beach-landing'].map(logoOf)).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('gives the Maryland cooperative initials, not a made-up logo, and every organization at least one place', () => {
    const mbc = placeMark(sites.find((site) => site.id === 'mbc-annapolis')!);
    expect([mbc.logo, mbc.letters]).toEqual([undefined, 'MBC']);
    expect(pinLogo('gcp')).toBe('google');
    for (const org of ORGS) expect(sites.some((site) => orgOf(site) === org.id), org.id).toBe(true);
    for (const id of Object.keys(LINK_MARKS)) expect(data.links.some((link) => link.id === id), id).toBe(true);
  });
  it('shows a flag only where the pin sits in that country, never on a proxy endpoint', () => {
    for (const site of sites) {
      const { country } = placeMark(site);
      if (!country) continue;
      const [south, north, west, east] = BOXES[country];
      expect(site.lat > south && site.lat < north && site.lon > west && site.lon < east, site.id).toBe(true);
      expect(files).toContain(`../../public/flags/${country}.svg`);
      expect(COUNTRY_NAMES[country]).toBeTruthy();
      expect(site.kind).not.toBe('trial-proxy');
    }
    expect(placeMark(sites.find((site) => site.id === 'bilbao-corridor')!).country).toBeUndefined();
  });
});
