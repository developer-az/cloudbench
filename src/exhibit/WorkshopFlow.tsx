import type { ReactNode } from 'react';

/** `lit` is the stop the light has reached: the last one, unless the chain is showing a place along the way. */
export function WorkshopFlow({ label, steps, lit = steps.length - 1 }: { label: string; steps: readonly [string, ReactNode][]; lit?: number }) {
  return (
    <figure className="workshop-flow">
      <figcaption>{label}</figcaption>
      <ol>
        {steps.map(([name, value], index) => <li key={name} data-lit={index === lit || undefined}><span>{name}</span><strong>{value}</strong></li>)}
      </ol>
    </figure>
  );
}
