import type { ReactNode } from 'react';

export function WorkshopFlow({ label, steps }: { label: string; steps: readonly [string, ReactNode][] }) {
  return (
    <figure className="workshop-flow">
      <figcaption>{label}</figcaption>
      <ol>
        {steps.map(([name, value]) => <li key={name}><span>{name}</span><strong>{value}</strong></li>)}
      </ol>
    </figure>
  );
}
