import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import billRaw from '../data/bill.json';
import computeRaw from '../data/compute.json';
import vendorsRaw from '../data/optical.json';
import scenariosRaw from '../data/scenarios.json';
import { ScenariosPage } from '../pages/ScenariosPage';
import type { BillExtras, ComputeSnapshot, OpticalVendor, Scenario } from '../types';

describe('ScenariosPage glossary', () => {
  it('renders the glossary heading focusable for the deep link', () => {
    const markup = renderToStaticMarkup(
      createElement(ScenariosPage, {
        scenarios: scenariosRaw as Scenario[],
        compute: computeRaw as ComputeSnapshot,
        bill: billRaw as BillExtras,
        vendors: vendorsRaw as OpticalVendor[],
        onApply: () => {},
      }),
    );
    expect(markup).toContain('id="glossary-title"');
    expect(markup).toMatch(/id="glossary-title"[^>]*tabindex="-1"/);
  });
});
