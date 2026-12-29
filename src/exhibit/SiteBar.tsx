import { ExhibitLink } from './nav';
import { STORY, storyIndex } from './site';
import type { PageId } from './site';

/** The two places on the site, and the story's steps while you are in it. */
export function SiteBar({ page, storyHash }: { page: PageId; storyHash: string }) {
  const step = storyIndex(page);
  const inStory = page === 'top' || step >= 0;
  return (
    <header className="site-bar">
      <div className="site-bar-row">
        <ExhibitLink className="exhibit-brand" hash="#exhibit"><i aria-hidden="true" />CloudBench</ExhibitLink>
        <nav className="site-places" aria-label="Site">
          <ExhibitLink hash={storyHash} aria-current={inStory ? 'true' : undefined}>Story</ExhibitLink>
          <ExhibitLink hash="#explore" aria-current={inStory ? undefined : 'true'}>Explore</ExhibitLink>
        </nav>
      </div>
      {step >= 0 && (
        <nav aria-label="Story steps">
          <ol className="site-steps">
            {STORY.map((item, index) => (
              <li key={item.page} data-reached={index <= step || undefined}>
                <ExhibitLink hash={item.hash} aria-current={index === step ? 'step' : undefined}
                  aria-label={`Step ${index + 1}: ${item.label}`}>
                  <span>{index + 1}</span> <span className="site-step-name">{item.label}</span>
                </ExhibitLink>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </header>
  );
}
