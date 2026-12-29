import { ExhibitLink } from './nav';
import { TOPIC_GROUPS } from './site';

export function ExploreIndex() {
  return (
    <div className="explore">
      {TOPIC_GROUPS.map((group) => (
        <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`}>
          <div>
            <h2 id={`${group.id}-title`}>{group.question}</h2>
            {group.note && <p>{group.note}</p>}
          </div>
          <ul>
            {group.topics.map((topic) => (
              <li key={topic.title}>
                <ExhibitLink hash={topic.views[0]!.hash}>
                  <strong>{topic.title}</strong>
                  <span>{topic.blurb}</span>
                </ExhibitLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
