import { sectionLabel, sectionWhy } from './router';
import type { SectionId } from './router';

/** Why this section follows the one before, then the name the contents list uses for it. */
export function SectionLabel({ id, className, note }: { id: SectionId; className: string; note?: string }) {
  return (
    <>
      <p className="section-why">{sectionWhy(id)}</p>
      <p className={className}>{sectionLabel(id)}{note && ` · ${note}`}</p>
    </>
  );
}
