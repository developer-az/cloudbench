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
  noaa: 1, internet2: 296 / 222, meta: 24 / 16.2,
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
/** Trial endpoints stand in for a city or state, so the logo names the partner in the trial, never a building. */
const TRIAL: Record<string, Logo> = {
  'trial-chicago': 'internet2', 'trial-kansas-city': 'internet2', 'trial-singapore': 'meta', 'us-california': 'meta',
};
/** The cloud wordmark is too wide for a pin, so Google's regions wear the G there. */
export const pinLogo = (logo?: Logo) => logo === 'gcp' ? 'google' : logo;

export type OrgId = 'ciena' | 'nokia' | 'cisco' | 'huawei' | 'zte' | 'aws' | 'microsoft' | 'google' | 'noaa' | 'mbc' | 'internet2' | 'meta';
/** Who the map can be narrowed to. MBC has no logo file here, so it shows its initials. */
export const ORGS: readonly { id: OrgId; name: string; logo?: Logo; letters?: string }[] = [
  { id: 'ciena', name: 'Ciena', logo: 'ciena' },
  { id: 'noaa', name: 'NOAA', logo: 'noaa' },
  { id: 'mbc', name: 'Maryland Broadband Cooperative', letters: 'MBC' },
  { id: 'internet2', name: 'Internet2', logo: 'internet2' },
  { id: 'meta', name: 'Meta', logo: 'meta' },
  { id: 'aws', name: 'AWS', logo: 'aws' },
  { id: 'microsoft', name: 'Microsoft', logo: 'microsoft' },
  { id: 'google', name: 'Google', logo: 'google' },
  { id: 'nokia', name: 'Nokia', logo: 'nokia' },
  { id: 'cisco', name: 'Cisco', logo: 'cisco' },
  { id: 'huawei', name: 'Huawei', logo: 'huawei' },
  { id: 'zte', name: 'ZTE', logo: 'zte' },
];
export function orgOf({ id, kind, operator }: Pick<AtlasSite, 'id' | 'kind' | 'operator'>): OrgId | undefined {
  const { logo, letters } = placeMark({ id, kind, operator });
  return letters ? 'mbc' : logo === 'azure' ? 'microsoft' : pinLogo(logo) as OrgId | undefined;
}
/** Everyone a route's source names, in the order to show them. */
export const LINK_MARKS: Record<string, { logo?: Logo; letters?: string }[]> = {
  'trial-bifrost': [{ logo: 'ciena' }, { logo: 'meta' }],
  'trial-internet2-2104': [{ logo: 'ciena' }, { logo: 'internet2' }],
  'mbc-chain-east': [{ letters: 'MBC' }], 'mbc-chain-west': [{ letters: 'MBC' }], 'mbc-chain-hag': [{ letters: 'MBC' }],
  'noaa-md-loop': [{ logo: 'noaa' }],
};

const ABROAD: Record<string, Country> = {
  'ciena-ottawa': 'ca', 'ciena-gurugram': 'in', 'nokia-espoo': 'fi', 'huawei-shenzhen': 'cn', 'zte-shenzhen': 'cn',
  'aws-eu-west-1': 'ie', 'aws-ap-southeast-1': 'sg', 'aws-sa-east-1': 'br',
  'frankfurt-hub': 'de', 'london-hub': 'gb', 'tokyo-hub': 'jp',
};

export interface PlaceMark { symbol: PlaceSymbol; logo?: Logo; letters?: string; country?: Country }

/** A logo only for the organization the place is listed under; a flag only where the pin settles the country. */
export function placeMark({ id, kind, operator }: Pick<AtlasSite, 'id' | 'kind' | 'operator'>): PlaceMark {
  const company = kind === 'hq' || kind === 'office';
  const symbol: PlaceSymbol = kind === 'hq' ? 'headquarters' : kind === 'office' ? 'office' : kind === 'cloud-region' ? 'cloud'
    : kind === 'measurement-vantage' ? 'clock' : id === 'virginia-beach-landing' || id === 'bilbao-corridor' ? 'landing'
      : kind === 'trial-proxy' ? 'trial' : operator === 'optical hub' || id === 'ashburn' || id === 'baltimore-metro' || id === 'dc-corridor' ? 'hub' : 'node';
  return {
    symbol,
    logo: company ? CORPORATE[operator] : kind === 'cloud-region' ? CLOUD[operator] : operator === 'NOAA' ? 'noaa' : TRIAL[id],
    letters: operator === 'Maryland Broadband Cooperative' ? 'MBC' : undefined,
    country: ABROAD[id] ?? (company ? 'us' : undefined),
  };
}
