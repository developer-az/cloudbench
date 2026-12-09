import { useEffect, useRef, useState } from 'react';
import vendorsRaw from '../data/optical.json';
import type { OpticalVendor } from '../types';
import { AtlasAct } from './AtlasAct';
import { ChapterRail } from './ChapterRail';
import { CostAct } from './CostAct';
import { LightAct } from './LightAct';
import { ModelAct } from './ModelAct';
import { Prologue } from './Prologue';
import { StoryAct } from './StoryAct';
import './exhibit.css';

const vendors = vendorsRaw as OpticalVendor[];

export function ExhibitApp() {
  const [contentsOpen, setContentsOpen] = useState(false);
  // The sheet returns focus to whatever opened it, and a tap does not focus that trigger by itself.
  const contentsOpener = useRef<HTMLElement | null>(null);

  const [atlasRequest, setAtlasRequest] = useState<{ target: string; nonce: number } | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openAtlas = (target: string) => {
    setAtlasRequest((current) => ({ target, nonce: (current?.nonce ?? 0) + 1 }));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .getElementById('exhibit-atlas')
      ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    window.setTimeout(() => {
      document.getElementById('atlas-title')?.focus({ preventScroll: true });
    }, 80);
  };

  return (
    <div className="exhibit">
      <Prologue
        onContents={(trigger) => {
          contentsOpener.current = trigger;
          setContentsOpen(true);
        }}
      />
      <LightAct vendors={vendors} onOpenAtlas={openAtlas} />
      <CostAct />
      <ModelAct />
      <AtlasAct request={atlasRequest} />
      <StoryAct onOpenAtlas={openAtlas} />

      <ChapterRail
        open={contentsOpen}
        onOpenChange={setContentsOpen}
        openerRef={contentsOpener}
      />
    </div>
  );
}
