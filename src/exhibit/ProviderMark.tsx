const CLOUD_MARKS = {
  AWS: ['aws', 'https://commons.wikimedia.org/wiki/File:Amazon_Web_Services_Logo.svg'],
  Azure: ['azure', 'https://commons.wikimedia.org/wiki/File:Microsoft_Azure.svg'],
  // The full cloud wordmark is unreadable this small, so the G stands in.
  GCP: ['google', 'https://commons.wikimedia.org/wiki/File:Google_%22G%22_logo.svg'],
} as const;

export function ProviderMark({ name, vendor }: { name: string; vendor?: boolean }) {
  const file = vendor ? name : CLOUD_MARKS[name as keyof typeof CLOUD_MARKS]?.[0];
  return file ? <img className="comparison-mark" src={`${import.meta.env.BASE_URL}logos/${file}.svg`}
    alt="" width={40} height={24} loading="lazy" decoding="async" /> : null;
}

export function CloudMarkSources() {
  return <p className="comparison-mark-sources">Cloud marks are used only for identification, without endorsement. Source files:{' '}
    {Object.entries(CLOUD_MARKS).map(([name, [, url]], index) => <span key={name}>
      {index > 0 && ' · '}<a href={url} target="_blank" rel="noreferrer">{name}</a>
    </span>)}.</p>;
}
