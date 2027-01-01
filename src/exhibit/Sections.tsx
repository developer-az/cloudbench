import { useEffect } from 'react';
import vendorsRaw from '../data/optical.json';
import type { OpticalVendor } from '../types';
import { ArenaAct } from './ArenaAct';
import { AtlasAct } from './AtlasAct';
import type { AtlasRequest } from './AtlasAct';
import { BenchAct } from './BenchAct';
import { CienaWall } from './CienaWall';
import { CostAct } from './CostAct';
import { Explore } from './Explore';
import { FieldAct } from './FieldAct';
import { InitiativesAct } from './InitiativesAct';
import { LightAct } from './LightAct';
import { MethodAct } from './MethodAct';
import { ModelAct } from './ModelAct';
import type { ArenaMode, StorySlug } from './router';
import { StoryAct } from './StoryAct';
import { OpticalRestoration } from './story-labs/OpticalRestoration';
import './exhibit.css';
import './chapters.css';
import './chapter-workshop.css';
import './watch-and-locate.css';
import './signal-and-board.css';

const vendors = vendorsRaw as OpticalVendor[];

export interface SectionsProps {
  atlasRequest: AtlasRequest | null;
  arenaMode: ArenaMode;
  storyRequest: { slug: StorySlug; nonce: number } | null;
  opticalRequest: { hash: string; nonce: number } | null;
  debriefRequested: boolean;
  nearestNonce: number;
  /** Called once every chapter is in the page, so a waiting link can land. */
  onReady: () => void;
}

/** The page passes from dark to light and back gradually, never at a hard edge. */
const Daybreak = ({ to }: { to: 'day' | 'night' }) => <div className="daybreak" data-to={to} aria-hidden="true" />;

/** Every chapter after the opening. They arrive together, so a link never lands on a page that is still growing above it. */
export default function Sections(props: SectionsProps) {
  const { onReady } = props;
  useEffect(onReady, [onReady]);
  return (
    <>
      <div className="night">
        <div className="drill-chapter">
          <OpticalRestoration request={props.opticalRequest} debriefRequested={props.debriefRequested} />
        </div>
        <Explore />
        <CienaWall />
        <AtlasAct request={props.atlasRequest} />
        <ArenaAct kind={props.arenaMode} />
      </div>
      <Daybreak to="day" />
      <CostAct />
      <Daybreak to="night" />
      <LightAct vendors={vendors} />
      <Daybreak to="day" />
      <BenchAct nearestNonce={props.nearestNonce} />
      <ModelAct />
      <FieldAct />
      <InitiativesAct />
      <StoryAct request={props.storyRequest} />
      <Daybreak to="night" />
      <MethodAct />
    </>
  );
}
