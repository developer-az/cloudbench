import { REFERENCE_STOPS, sectionLabel, sectionWhy, STORY_STOPS } from './router';

const chapters = [...STORY_STOPS, ...REFERENCE_STOPS];
import type { SectionId } from './router';

/** Why this section follows the one before, then the name the contents list uses for it. */
export function SectionLabel({ id, className, note }: { id: SectionId; className: string; note?: string }) {
  return (
    <div className="guide-chapter">
      <div className="guide-chapter-mark">
        <span aria-hidden="true">{String(chapters.findIndex((chapter) => chapter.id === id) + 1).padStart(2, '0')}</span>
        <p className={className}>{sectionLabel(id)}{note && ` · ${note}`}</p>
      </div>
      <p className="section-why">{sectionWhy(id)}</p>
    </div>
  );
}
