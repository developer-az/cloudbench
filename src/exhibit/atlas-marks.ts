import type { AtlasSite } from '../lib/atlas';

/** Plain symbols for what a place is. They are drawn for this page and stand for no organization. */
export type PlaceSymbol = 'headquarters' | 'office' | 'cloud' | 'node' | 'hub' | 'landing' | 'clock' | 'trial';
export const SYMBOL_WORDS: Record<PlaceSymbol, string> = {
  headquarters: 'Headquarters', office: 'Office', cloud: 'Cloud region', node: 'Regional fiber node', hub: 'City network hub',
  landing: 'Subsea cable point', clock: 'Where timing was measured', trial: 'Trial endpoint',
};

/** Width over height of each local logo file, so a pin can hold it without stretching. */
export const LOGO_SHAPE = {
  ciena: 48.35 / 15.34, nokia: 1280 / 301.178, cisco: 216 / 114, huawei: 2000 / 324, zte: 87.333 / 31.333,
  aws: 304 / 182, azure: 1, gcp: 181 / 28, microsoft: 1, google: 1,
} as const;
export type Logo = keyof typeof LOGO_SHAPE;
export type Country = 'us' | 'ca' | 'in' | 'fi' | 'cn' | 'de' | 'gb' | 'jp' | 'ie' | 'sg' | 'br';
export const COUNTRY_NAMES: Record<Country, string> = {
  us: 'United States', ca: 'Canada', in: 'India', fi: 'Finland', cn: 'China', de: 'Germany', gb: 'United Kingdom',
  jp: 'Japan', ie: 'Ireland', sg: 'Singapore', br: 'Brazil',
};

const CORPORATE: Record<string, Logo> = {
  Ciena: 'ciena', Nokia: 'nokia', Cisco: 'cisco', Huawei: 'huawei', ZTE: 'zte', AWS: 'aws', Microsoft: 'microsoft', Google: 'google',
};
const CLOUD: Record<string, Logo> = { AWS: 'aws', Microsoft: 'azure', Google: 'gcp' };

const ABROAD: Record<string, Country> = {
  'ciena-ottawa': 'ca', 'ciena-gurugram': 'in', 'nokia-espoo': 'fi', 'huawei-shenzhen': 'cn', 'zte-shenzhen': 'cn',
  'aws-eu-west-1': 'ie', 'aws-ap-southeast-1': 'sg', 'aws-sa-east-1': 'br',
  'frankfurt-hub': 'de', 'london-hub': 'gb', 'tokyo-hub': 'jp',
};

export interface PlaceMark { symbol: PlaceSymbol; logo?: Logo; country?: Country }

/** A logo only on the operator's own office or cloud region; a flag only where the pin settles the country. */
export function placeMark({ id, kind, operator }: Pick<AtlasSite, 'id' | 'kind' | 'operator'>): PlaceMark {
  const company = kind === 'hq' || kind === 'office';
  const symbol: PlaceSymbol = kind === 'hq' ? 'headquarters' : kind === 'office' ? 'office' : kind === 'cloud-region' ? 'cloud'
    : kind === 'measurement-vantage' ? 'clock' : id === 'virginia-beach-landing' || id === 'bilbao-corridor' ? 'landing'
      : kind === 'trial-proxy' ? 'trial' : operator === 'optical hub' || id === 'ashburn' || id === 'baltimore-metro' || id === 'dc-corridor' ? 'hub' : 'node';
  return {
    symbol,
    logo: company ? CORPORATE[operator] : kind === 'cloud-region' ? CLOUD[operator] : undefined,
    country: ABROAD[id] ?? (company ? 'us' : undefined),
  };
}
