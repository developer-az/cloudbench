/** Layer and wrapper helpers for "The photo's whole trip". Nothing here changes its inputs. */

export type Layer = 'application' | 'security' | 'transport' | 'internet' | 'link' | 'optical';
export type Direction = 'sending' | 'arriving';

export interface Message {
  from: 'you' | 'them';
  says: string;
}

export interface TripStep {
  id: string;
  label: string;
  title: string;
  plain: string;
  layer: Layer;
  /** Shown to the reader, such as "Application (DNS)". */
  layerLabel: string;
  /** A second layer the step touches, such as internet for the TCP and IP step. */
  alsoLayer?: Layer;
  /** The wrappers this step puts around the data, by name. */
  wrappers?: string[];
  /** The equipment doing the work at this step, in words. */
  gear?: string;
  /** The part of the rack photo that shows it, when the photo shows it. */
  spot?: 'router' | 'waveserver';
  exchange?: Message[];
  sourceIds?: string[];
}

export interface Wrapper {
  name: string;
  layer: Layer;
}

const DEPTH: Record<Layer, number> = {
  application: 0,
  security: 1,
  transport: 2,
  internet: 3,
  link: 4,
  optical: 5,
};

/** Higher is closer to the glass. */
export function layerDepth(layer: Layer): number {
  return DEPTH[layer];
}

export function layerOf(steps: readonly TripStep[], stepId: string): Layer {
  const step = steps.find((item) => item.id === stepId);
  if (!step) throw new Error(`No step ${stepId}`);
  return step.layer;
}

/**
 * The wrappers around the photo at a step, outermost first. `nesting` lists them innermost first,
 * so a wrapper that arrives late can still sit inside one that arrived earlier (TLS around HTTP).
 * Sending and arriving show the same boxes at a given step; they differ in which end is added or taken off.
 */
export function wrappersAt(
  steps: readonly TripStep[],
  nesting: readonly Wrapper[],
  stepIndex: number,
  _direction: Direction = 'sending',
): Wrapper[] {
  const present = new Set(steps.slice(0, stepIndex + 1).flatMap((step) => step.wrappers ?? []));
  return nesting.filter((wrapper) => present.has(wrapper.name)).reverse();
}

/** The order boxes come off on arrival: the outermost first. The reverse of the order they nest on the way out. */
export function removalOrder(steps: readonly TripStep[], nesting: readonly Wrapper[]): string[] {
  return wrappersAt(steps, nesting, steps.length - 1, 'arriving').map((wrapper) => wrapper.name);
}

export function exchangeAt(step: Pick<TripStep, 'exchange'>, count: number): Message[] {
  return (step.exchange ?? []).slice(0, Math.max(0, count));
}
