import { COUNTRY_NAMES, LOGO_SHAPE, type Country, type Logo, type PlaceMark, type PlaceSymbol } from './atlas-marks';

const base = import.meta.env.BASE_URL;
export const logoFile = (logo: Logo) => `${base}logos/${logo}.svg`;
export const flagFile = (country: Country) => `${base}flags/${country}.svg`;

/** 16-unit line drawings, one idea each. */
const PATHS: Record<PlaceSymbol, string> = {
  headquarters: 'M2.5 14V5.5L8 2l5.5 3.5V14zM6.5 14v-3.5h3V14M5.5 7.5h1M9.5 7.5h1',
  office: 'M3.5 14V3h9v11zM6 6h1M9 6h1M6 9h1M9 9h1',
  cloud: 'M4.5 12.5a3 3 0 0 1 .2-6 3.8 3.8 0 0 1 7.2.9 2.6 2.6 0 0 1-.3 5.1z',
  node: 'M8 5.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4M1.5 8h4.3M10.2 8h4.3',
  hub: 'M8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4M8 6V2M6.3 9l-3.6 3M9.7 9l3.6 3',
  landing: 'M8 2v6M5.5 4.5h5M1.5 11q1.6-2 3.2 0t3.3 0 3.3 0 3.2 0M1.5 14q1.6-2 3.2 0t3.3 0 3.3 0 3.2 0',
  clock: 'M8 3.5a5.2 5.2 0 1 0 0 10.4A5.2 5.2 0 0 0 8 3.5M8 6v3l2 1M6.5 1.5h3',
  trial: 'M4 14.5V2M4 2.8h8.5l-2 2.8 2 2.8H4',
};
export const SymbolPath = ({ symbol }: { symbol: PlaceSymbol }) => <path className="place-symbol" d={PATHS[symbol]} />;

/** One organization's logo, or its initials where there is no logo file. */
export const OrgMark = ({ logo, letters }: { logo?: Logo; letters?: string }) => logo
  ? <img className="place-logo" src={logoFile(logo)} alt="" width={Math.round(Math.min(52, 20 * LOGO_SHAPE[logo]))} height={20} loading="lazy" decoding="async" />
  : letters ? <b className="place-letters" aria-hidden="true">{letters}</b> : null;

/** A logo or initials where one organization runs the place, otherwise the plain symbol; then a flag where the country is settled. Names always follow in text. */
export function PlaceMarks({ mark }: { mark: PlaceMark }) {
  return (
    <span className="place-marks">
      {mark.logo || mark.letters ? <OrgMark {...mark} />
        : <svg viewBox="0 0 16 16" aria-hidden="true"><SymbolPath symbol={mark.symbol} /></svg>}
      {mark.country && <img className="place-flag" src={flagFile(mark.country)} alt="" title={COUNTRY_NAMES[mark.country]} width={20} height={15} loading="lazy" decoding="async" />}
    </span>
  );
}
