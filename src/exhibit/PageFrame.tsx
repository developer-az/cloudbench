import { ExhibitLink } from './nav';
import { pageCopy, STORY, storyIndex, topicFor } from './site';
import type { PageId } from './site';

const AllTopics = () => (
  <ExhibitLink className="page-back" hash="#explore"><span aria-hidden="true">←</span> All topics</ExhibitLink>
);

/** Every page opens the same way: where you are, what it is, and why it is here. */
export function PageHead({ page }: { page: PageId }) {
  const { kicker, title, deck } = pageCopy(page);
  const topic = topicFor(page);
  return (
    <header className="page-head">
      {topic && <AllTopics />}
      <p className="page-kicker">{kicker}</p>
      <h1 id="page-title" tabIndex={-1}>{title}</h1>
      <p className="page-deck">{deck}</p>
      {topic && topic.views.length > 1 && (
        <nav className="choice-strip page-views" aria-label={title}>
          {topic.views.map((view) => (
            <ExhibitLink key={view.page} hash={view.hash} aria-current={view.page === page ? 'true' : undefined}>{view.label}</ExhibitLink>
          ))}
        </nav>
      )}
    </header>
  );
}

/** Every page ends the same way: one step on, or one step back. */
export function PageFoot({ page, drillDone }: { page: PageId; drillDone: boolean }) {
  if (topicFor(page)) return <footer className="page-foot"><AllTopics /></footer>;
  const index = storyIndex(page);
  if (index < 0) return null;
  const before = STORY[index - 1];
  const next = STORY[index + 1];
  const skip = page === 'drill' && !drillDone;
  return (
    <>
      {!next && (
        <section className="story-end signal-instrument" aria-labelledby="story-end-title">
          <h2 id="story-end-title">That is the whole story.</h2>
          <p>One service from Ashburn to Columbia became light, took a route, survived a cut and got a price. Now follow a question of your own.</p>
          <div>
            <ExhibitLink className="exhibit-beat-link" hash="#explore">Explore by question <span aria-hidden="true">→</span></ExhibitLink>
            <ExhibitLink className="pro-skip" hash="#equipment">Start again</ExhibitLink>
          </div>
        </section>
      )}
      <footer className="page-foot">
        <ExhibitLink className="page-back" hash={before?.hash ?? '#exhibit'}>
          <span aria-hidden="true">←</span> Back: {before?.label ?? 'Start'}
        </ExhibitLink>
        {next && (
          <ExhibitLink className={skip ? 'page-back' : 'exhibit-beat-link'} hash={next.hash}>
            {skip ? 'Skip to' : 'Next'}: {next.label} <span aria-hidden="true">→</span>
          </ExhibitLink>
        )}
      </footer>
    </>
  );
}
