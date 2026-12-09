import type { ComponentProps } from 'react';
import index from '../data/index.json';
import latency from '../data/latency.json';
import type { IndexSnapshot, LatencySnapshot } from '../types';
import { IndexPage } from './IndexPage';
import { MethodPage } from './MethodPage';

const referenceData = { index: index as IndexSnapshot, latency: latency as LatencySnapshot };

export function IndexView() {
  return <IndexPage {...referenceData} />;
}

/** The Index scope and stamp, kept here so the price index JSON stays out of the initial bundle. */
export function IndexSnapshotStamp() {
  const { builtAt } = referenceData.index;
  const built = new Date(builtAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return (
    <>
      <span className="scope-label">{`Index · ${built}`}</span>
      <span className="stamp">
        Built <time dateTime={builtAt}>{built}</time>
      </span>
    </>
  );
}

export function MethodView(props: Omit<ComponentProps<typeof MethodPage>, keyof typeof referenceData>) {
  return <MethodPage {...props} {...referenceData} />;
}
