import { REFERENCE_STOPS, sectionLabel, sectionWhy, STORY_STOPS } from './router';
import type { SectionId } from './router';

const chapters = [...STORY_STOPS, ...REFERENCE_STOPS];

/** Three ways for the fiber to cross the page. Each ends at the height the next one starts. */
const STRANDS = [
  'M0 96C260 96 300 24 620 24S1040 104 1440 60',
  'M0 24C340 0 480 110 820 96S1220 20 1440 60',
  'M0 60C240 120 420 104 700 52S1180 10 1440 96',
] as const;

/** The fiber that runs between chapters. It lights as the chapter scrolls in; where a browser can't tie light to scroll, it is simply lit. */
function Strand({ index }: { index: number }) {
  const path = STRANDS[index % STRANDS.length];
  return (
    <div className="strand" data-from={index % 2 ? 'right' : 'left'} aria-hidden="true">
      {(['dark', 'lit'] as const).map((state) => (
        <svg key={state} data-state={state} viewBox="0 0 1440 120" preserveAspectRatio="none" focusable="false">
          {state === 'lit' && <><path className="strand-halo" d={path} /><path className="strand-halo is-near" d={path} /></>}
          {[-9, 9, 0].map((offset) => <path key={offset} d={path} transform={`translate(0 ${offset}) skewY(${offset / 30})`} />)}
        </svg>
      ))}
    </div>
  );
}

/** Why this section follows the one before, then the name the contents list uses for it. */
export function SectionLabel({ id, className, note }: { id: SectionId; className: string; note?: string }) {
  const index = chapters.findIndex((chapter) => chapter.id === id);
  return (
    <div className="guide-chapter">
      <Strand index={index} />
      <div className="guide-chapter-mark">
        <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <p className={className}>{sectionLabel(id)}{note && ` · ${note}`}</p>
      </div>
      <p className="section-why">{sectionWhy(id)}</p>
    </div>
  );
}
