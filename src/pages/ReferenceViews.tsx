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

export function MethodView(props: Omit<ComponentProps<typeof MethodPage>, keyof typeof referenceData>) {
  return <MethodPage {...props} {...referenceData} />;
}
