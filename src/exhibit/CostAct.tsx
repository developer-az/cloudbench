import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import billRaw from '../data/bill.json';
import computeRaw from '../data/compute.json';
import indexRaw from '../data/index.json';
import opticalRaw from '../data/optical.json';
import scenariosRaw from '../data/scenarios.json';
import { compareWorkload } from '../lib/estimate';
import { perVcpu } from '../lib/index-stats';
import { centsToNano, formatCents, formatHourly, formatMonthly, formatPercent } from '../lib/money';
import {
  compareWire,
  DEFAULT_FIBER_PER_KM_CENTS,
  DEFAULT_TRANSPONDER_COST_CENTS,
} from '../lib/wire';
import type {
  BillExtras,
  ComputeSnapshot,
  IndexEntry,
  IndexSnapshot,
  OpticalVendor,
  Provider,
  Scenario,
} from '../types';
import { ExhibitLink } from './nav';
import { SectionLabel } from './SectionLabel';
import { WorkshopFlow } from './WorkshopFlow';
import { CloudMarkSources, ProviderMark } from './ProviderMark';
import { StoryPrice } from './StoryPrice';
import { useAnimatedNumber } from './useAnimatedNumber';
import './cost-act.css';

const bill = billRaw as BillExtras;
const compute = computeRaw as ComputeSnapshot;
const index = indexRaw as IndexSnapshot;
const vendors = opticalRaw as OpticalVendor[];
const scenarios = scenariosRaw as Scenario[];

const HOURS = 730;
const SERVERLESS = { requests: 5_000_000, durationMs: 200, memoryMb: 512 };
const PROVIDERS: Provider[] = ['AWS', 'Azure', 'GCP'];

/** Display order, top of the stack to bottom: the biggest line sits on the base. */
type BandKey = 'compute' | 'storage' | 'egress' | 'functions' | 'postgres';

const BANDS: { key: BandKey; label: string; hue: string }[] = [
  { key: 'functions', label: 'Functions', hue: 'is-functions' },
  { key: 'storage', label: 'Block storage', hue: 'is-storage' },
  { key: 'postgres', label: 'Postgres', hue: 'is-postgres' },
  { key: 'egress', label: 'Egress', hue: 'is-egress' },
  { key: 'compute', label: 'Compute', hue: 'is-compute' },
];

const X_TICKS = [1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256];
const MONTHLY_TICKS = [10, 100, 1_000, 10_000, 100_000];
const RATE_TICKS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1];

const keyOf = (entry: IndexEntry) => `${entry.provider}:${entry.region}:${entry.instance}`;
const monthlyNano = (entry: IndexEntry) => entry.hourlyNanoUsd * HOURS;
const monthlyUsd = (entry: IndexEntry) => monthlyNano(entry) / 1e9;
const rateUsd = (entry: IndexEntry) => perVcpu(entry) / 1e9;

/** The round 1-2-5 price at or below the data, so a log axis starts on a readable figure. */
function niceLow(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(value));
  return [10, 5, 2, 1].map((step) => step * base).find((step) => step <= value) ?? base / 10;
}

/** The round 1-2-5 price at or above the data. */
function niceHigh(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 10;
  const base = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((step) => step * base).find((step) => step >= value) ?? base * 10;
}

/** Log mapping with the low end at `from` and the high end at `to`. */
function logMap(domain: [number, number], from: number, to: number) {
  const low = Math.log10(domain[0]);
  const span = Math.log10(domain[1]) - low || 1;
  return (value: number) => {
    const clamped = Math.min(Math.max(value, domain[0]), domain[1]);
    return from + ((Math.log10(clamped) - low) / span) * (to - from);
  };
}

const builtOn = new Date(index.builtAt).toLocaleDateString('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const tickLabel = (tick: number) =>
  tick >= 1 ? `$${tick.toLocaleString('en-US')}` : `$${tick.toString()}`;

function JobTotal({ nanoUsd }: { nanoUsd: number }) {
  const animated = useAnimatedNumber(nanoUsd);
  return <p className="cost-job-total">{formatMonthly(Math.round(animated))}</p>;
}

function JobSplitBar({ cloudShare }: { cloudShare: number }) {
  const cloudPct = useAnimatedNumber(cloudShare * 100);
  return (
    <div className="cost-job-bar" aria-hidden="true">
      <span className="cost-split-cloud" style={{ width: `${cloudPct}%` }} />
      <span className="cost-split-glass" style={{ width: `${100 - cloudPct}%` }} />
    </div>
  );
}

function BillKeyAmount({ nanoUsd }: { nanoUsd: number }) {
  const animated = useAnimatedNumber(nanoUsd);
  return <span className="cost-key-amount">{formatMonthly(Math.round(animated))}</span>;
}

function CostBand({
  hue,
  grow,
  active,
}: {
  hue: string;
  grow: number;
  active: boolean;
}) {
  const animatedGrow = useAnimatedNumber(grow);
  return (
    <span
      className={`cost-band ${hue}${active ? ' is-active' : ''}`}
      style={{ flexGrow: Math.max(animatedGrow, 1) }}
    />
  );
}

interface Mark {
  key: string;
  cx: number;
  cy: number;
  entries: IndexEntry[];
}

function Knob({
  id,
  label,
  value,
  unit,
  min,
  max,
  step,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const animated = useAnimatedNumber(value);
  const shown = step >= 1 ? Math.round(animated) : animated;
  return (
    <div className="cost-knob">
      <label className="cost-knob-head" htmlFor={id}>
        <span className="cost-label">{label}</span>
        <span className="cost-knob-value">
          {shown.toLocaleString('en-US')}
          <i className={unit === 'GB' ? 'unit-case' : undefined}>{unit}</i>
        </span>
      </label>
      <input
        id={id}
        className="cost-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--fill': `${fill}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export function CostAct() {
  const [vcpu, setVcpu] = useState(2);
  const [storageGb, setStorageGb] = useState(100);
  const [egressGb, setEgressGb] = useState(500);
  const [postgresGb, setPostgresGb] = useState(100);
  const [activeBand, setActiveBand] = useState<BandKey | null>(null);

  const offers = useMemo(
    () =>
      compareWorkload(compute, bill, {
        vcpu,
        memoryGb: vcpu * 4,
        hoursPerMonth: HOURS,
        storageGb,
        egressGb,
        serverless: SERVERLESS,
        postgres: { storageGb: postgresGb },
      }),
    [vcpu, storageGb, egressGb, postgresGb],
  );
  const cloud = offers[0] ?? null;

  // The route is fixed: it is the 500 km job the Light act measured, priced by the same model.
  const wire = useMemo(
    () =>
      compareWire(vendors, {
        distanceKm: 500,
        capacityGbps: 3200,
        protected: false,
        years: 3,
        transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
        fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
      }).find((offer) => offer.monthlyCents > 0) ?? null,
    [],
  );

  const values: Record<BandKey, number> = {
    compute: cloud?.computeNanoUsd ?? 0,
    storage: cloud?.storageNanoUsd ?? 0,
    egress: cloud?.egressNanoUsd ?? 0,
    functions: cloud?.serverlessNanoUsd ?? 0,
    postgres: cloud?.postgresNanoUsd ?? 0,
  };
  const cloudNano = cloud?.monthlyNanoUsd ?? 0;
  const glassNano = wire ? centsToNano(wire.monthlyCents) : 0;
  const totalNano = cloudNano + glassNano;
  const glassShare = totalNano > 0 ? glassNano / totalNano : 0;
  const animatedCloudNano = useAnimatedNumber(cloudNano);
  const animatedTotalNano = useAnimatedNumber(totalNano);
  const animatedGlassPct = useAnimatedNumber(glassShare * 100);

  const biggest = BANDS.reduce(
    (best, band) => (values[band.key] > values[best.key] ? band : best),
    BANDS[0]!,
  );

  const lineSentence: Record<BandKey, string> = {
    compute: `One instance that fits ${vcpu} vCPU and ${vcpu * 4} GB of memory, billed for ${HOURS} hours.`,
    storage: `${storageGb.toLocaleString('en-US')} GB of block storage, billed by the month.`,
    egress: `${egressGb.toLocaleString('en-US')} GB leaving for the internet, after the provider's free allowance.`,
    functions: '5M requests at 200 ms and 512 MB each, billed by the second.',
    postgres: `Managed Postgres: hourly compute plus ${postgresGb.toLocaleString('en-US')} GB stored.`,
  };

  const explain = activeBand
    ? `${lineSentence[activeBand]} ${formatMonthly(values[activeBand])} a month.`
    : `${biggest.label} is the largest line at ${formatMonthly(values[biggest.key])}, ${formatPercent(
        cloudNano > 0 ? values[biggest.key] / cloudNano : 0,
      )} of the cloud bill.`;

  // ── Three jobs, priced by the same two models ─────────────────────────────
  const jobs = useMemo(
    () =>
      scenarios.map((scenario) => {
        const jobCloud =
          compareWorkload(compute, bill, {
            vcpu: scenario.workload.vcpu,
            memoryGb: scenario.workload.vcpu * 4,
            hoursPerMonth: scenario.workload.hoursPerMonth,
            storageGb: scenario.workload.storageGb,
            egressGb: scenario.workload.egressGb,
            serverless: scenario.workload.serverless,
            postgres: { storageGb: scenario.workload.postgresGb },
          })[0] ?? null;
        const jobWire =
          compareWire(vendors, {
            ...scenario.wire,
            transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
            fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
          }).find((offer) => offer.monthlyCents > 0) ?? null;
        const cloudPart = jobCloud?.monthlyNanoUsd ?? 0;
        const glassPart = jobWire ? centsToNano(jobWire.monthlyCents) : 0;
        return {
          id: scenario.id,
          name: scenario.name,
          who: scenario.who,
          cloud: cloudPart,
          glass: glassPart,
          total: cloudPart + glassPart,
          cloudShare: cloudPart + glassPart > 0 ? cloudPart / (cloudPart + glassPart) : 0,
        };
      }),
    [],
  );

  // ── The market wall ───────────────────────────────────────────────────────
  const [mode, setMode] = useState<'monthly' | 'rate'>('monthly');
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [pinKey, setPinKey] = useState<string | null>(null);
  const [keyMode, setKeyMode] = useState(false);
  const [size, setSize] = useState({ w: 900, h: 500 });
  const fieldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = fieldRef.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const entries = index.entries;
  const byKey = useMemo(() => new Map(entries.map((entry) => [keyOf(entry), entry])), [entries]);

  // Keyboard order: the same left-to-right the eye reads the field, then by bill.
  const ordered = useMemo(
    () =>
      [...entries].sort(
        (a, b) => a.vcpu - b.vcpu || monthlyUsd(a) - monthlyUsd(b) || keyOf(a).localeCompare(keyOf(b)),
      ),
    [entries],
  );

  const cheapestRate = useMemo(
    () =>
      entries.reduce((best, entry) => (perVcpu(entry) < perVcpu(best) ? entry : best), entries[0]!),
    [entries],
  );

  const ranges = useMemo(() => {
    let vMax = 2;
    let mMin = Infinity;
    let mMax = 0;
    let rMin = Infinity;
    let rMax = 0;
    for (const entry of entries) {
      vMax = Math.max(vMax, entry.vcpu);
      const monthly = monthlyUsd(entry);
      mMin = Math.min(mMin, monthly);
      mMax = Math.max(mMax, monthly);
      const rate = rateUsd(entry);
      rMin = Math.min(rMin, rate);
      rMax = Math.max(rMax, rate);
    }
    return { vMax, mMin, mMax, rMin, rMax };
  }, [entries]);

  const domains = useMemo(() => {
    const xHigh = 2 ** Math.ceil(Math.log2(Math.max(ranges.vMax, 2)));
    return {
      x: [1, xHigh] as [number, number],
      monthly: [niceLow(ranges.mMin), niceHigh(ranges.mMax)] as [number, number],
      rate: [niceLow(ranges.rMin), niceHigh(ranges.rMax)] as [number, number],
    };
  }, [ranges]);

  const layout = useMemo(() => {
    const w = Math.max(280, size.w);
    const h = Math.max(240, size.h);
    // The narrow and desktop fields both reserve a top band for the readout, so it never covers a mark.
    const pad = w < 560 ? { l: 46, r: 12, t: 150, b: 28 } : { l: 60, r: 18, t: 146, b: 32 };
    const plotW = Math.max(40, w - pad.l - pad.r);
    const plotH = Math.max(40, h - pad.t - pad.b);
    const xAt = logMap(domains.x, pad.l, pad.l + plotW);
    const yDomain = mode === 'monthly' ? domains.monthly : domains.rate;
    const yAt = logMap(yDomain, pad.t + plotH, pad.t);

    const buckets = new Map<string, Mark>();
    const markByKey = new Map<string, Mark>();
    for (const entry of entries) {
      const cx = xAt(entry.vcpu);
      const cy = yAt(mode === 'monthly' ? monthlyUsd(entry) : rateUsd(entry));
      // Prices within a pixel of each other are one mark, not one arbitrary row.
      const cell = `${Math.round(cx)}:${Math.round(cy)}`;
      const mark = buckets.get(cell);
      if (mark) mark.entries.push(entry);
      else buckets.set(cell, { key: cell, cx, cy, entries: [entry] });
    }
    const marks = [...buckets.values()];
    for (const mark of marks) {
      mark.entries.sort((a, b) => perVcpu(a) - perVcpu(b));
      for (const entry of mark.entries) markByKey.set(keyOf(entry), mark);
    }

    const xTicks = X_TICKS.filter((tick) => tick < domains.x[1]);
    const yTicks = (mode === 'monthly' ? MONTHLY_TICKS : RATE_TICKS).filter(
      (tick) => tick >= yDomain[0] && tick <= yDomain[1],
    );
    return {
      w,
      h,
      pad,
      marks,
      markByKey,
      xAt,
      yAt,
      xTicks: w < 560 ? xTicks.filter((tick) => [1, 4, 16, 64].includes(tick)) : xTicks,
      yTicks: w < 560 ? yTicks.filter((_, i) => i % 2 === 0 || i === yTicks.length - 1) : yTicks,
    };
  }, [size, mode, domains, entries]);

  const compact = layout.w < 560;

  const panelEntry =
    (focusKey ? byKey.get(focusKey) : null) ??
    (pinKey ? byKey.get(pinKey) : null) ??
    cheapestRate;
  const panelKey = keyOf(panelEntry);
  const isPinned = panelKey === pinKey;
  const panelPoint = {
    cx: layout.xAt(panelEntry.vcpu),
    cy: layout.yAt(mode === 'monthly' ? monthlyUsd(panelEntry) : rateUsd(panelEntry)),
  };
  // A mark can hold several prices; the readout says which one of them is showing.
  const panelMark = layout.markByKey.get(panelKey) ?? null;
  const panelGroup = panelMark ? panelMark.entries.length : 1;
  const panelGroupIndex = panelMark
    ? Math.max(
        0,
        panelMark.entries.findIndex((entry) => keyOf(entry) === panelKey),
      )
    : 0;

  const readoutBox = compact
    ? { left: 10, top: 10, width: 210 }
    : { left: 18, top: 16, width: 292, height: 158 };

  const marksPath = useMemo(() => {
    // Single-price marks keep their provider colour; a mark holding several prices is neutral.
    const paths: Record<string, string> = { aws: '', azure: '', gcp: '', shared: '' };
    for (const mark of layout.marks) {
      const group = mark.entries.length > 1 ? 'shared' : mark.entries[0]!.provider.toLowerCase();
      paths[group] += `M${mark.cx.toFixed(1)} ${mark.cy.toFixed(1)}h0.01`;
    }
    return paths;
  }, [layout]);

  const pickNearest = (x: number, y: number) => {
    const radius = 18;
    let best: Mark | null = null;
    let bestDistance = radius * radius;
    for (const mark of layout.marks) {
      const dx = mark.cx - x;
      const dy = mark.cy - y;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = mark;
      }
    }
    return best;
  };

  // Activation pins the record under inspection; activating the same mark again walks its prices.
  // Pointer and keyboard both come through here, so the two paths cannot drift apart.
  const pinMark = (mark: Mark, inspectedKey: string) => {
    // Only a repeat activation of the already-pinned record advances; inspecting another record pins it.
    const current = Math.max(
      0,
      mark.entries.findIndex((entry) => keyOf(entry) === inspectedKey),
    );
    const index = inspectedKey === pinKey ? (current + 1) % mark.entries.length : current;
    const entry = mark.entries[index]!;
    setFocusKey(keyOf(entry));
    setPinKey(keyOf(entry));
    setKeyMode(false);
  };

  const onFieldMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    setKeyMode(false);
    const rect = event.currentTarget.getBoundingClientRect();
    const mark = pickNearest(event.clientX - rect.left, event.clientY - rect.top);
    if (!mark) {
      setFocusKey(null);
      return;
    }
    // Hovering the mark that is already pinned keeps its cycled price on screen.
    const pinnedHere = pinKey !== null && mark.entries.some((entry) => keyOf(entry) === pinKey);
    setFocusKey(pinnedHere ? pinKey : keyOf(mark.entries[0]!));
  };

  // A click commits at the point that was pressed; a press dragged off the field never reaches here.
  const onFieldClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.detail === 0) return; // a keyboard-generated click, not a pointer press
    if (event.button !== 0) return; // primary button only
    const rect = event.currentTarget.getBoundingClientRect();
    const mark = pickNearest(event.clientX - rect.left, event.clientY - rect.top);
    if (!mark) return;
    // Same rule as hover: a pinned mark presents its pinned record, otherwise its first.
    const pinnedHere = pinKey !== null && mark.entries.some((entry) => keyOf(entry) === pinKey);
    pinMark(mark, pinnedHere ? pinKey : keyOf(mark.entries[0]!));
  };

  const onFieldKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (step !== 0) {
      event.preventDefault();
      setKeyMode(true);
      const current = focusKey ?? panelKey;
      const indexNow = ordered.findIndex((entry) => keyOf(entry) === current);
      const start = indexNow === -1 ? 0 : indexNow;
      const next = Math.min(ordered.length - 1, Math.max(0, start + step));
      setFocusKey(keyOf(ordered[next]!));
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setKeyMode(true);
      setFocusKey(keyOf(ordered[event.key === 'Home' ? 0 : ordered.length - 1]!));
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const key = focusKey ?? panelKey;
      const mark = layout.markByKey.get(key);
      if (mark) pinMark(mark, key);
      else setPinKey(key);
      return;
    }
    if (event.key === 'Escape') setPinKey(null);
  };

  const counts = useMemo(() => {
    const map: Record<Provider, number> = { AWS: 0, Azure: 0, GCP: 0 };
    for (const entry of entries) map[entry.provider] += 1;
    return map;
  }, [entries]);

  const leader = (() => {
    if (compact) return null;
    const right = 18 + 292;
    const bottom = 16 + 158;
    // A leader is a pointer, not a route: it only appears when the mark is near the readout.
    if (panelPoint.cx > right && panelPoint.cx - right <= 190 && Math.abs(panelPoint.cy - 95) <= 135) {
      return { x1: right, y1: 16 + 158 / 2, x2: panelPoint.cx, y2: panelPoint.cy };
    }
    if (panelPoint.cy > bottom && panelPoint.cy - bottom <= 135 && Math.abs(panelPoint.cx - 164) <= 190) {
      return { x1: 18 + 292 / 2, y1: bottom, x2: panelPoint.cx, y2: panelPoint.cy };
    }
    return null;
  })();

  return (
    <section id="exhibit-cost" className="cost" aria-labelledby="cost-title">
      <div className="cost-inner">
        <header className="cost-head">
          <SectionLabel id="exhibit-cost" className="cost-chapter" />
          <div className="cost-mast">
            <h2 id="cost-title" tabIndex={-1}>Price the cloud and the fiber.</h2>
            <p className="cost-deck">
              Adjust the workload to compare its cloud bill with the modeled private fiber bill.
            </p>
          </div>
        </header>

        <StoryPrice />
        <WorkshopFlow label="How this monthly bill is built" steps={[
          ['Cloud workload', formatMonthly(cloudNano)],
          ['Private fiber', wire ? formatCents(wire.monthlyCents) : 'Unavailable'],
          ['Modeled total', formatMonthly(totalNano)],
        ]} />

        <div className="cost-split">
          <div className="cost-split-head">
            <div>
              <h3>Modeled monthly total</h3>
              <p className="cost-split-total">
                {formatMonthly(Math.round(animatedTotalNano))}
                <i>/mo</i>
              </p>
            </div>
            <p className="cost-split-lesson">
              Fiber is {formatPercent(animatedGlassPct / 100)} of this bill.
            </p>
          </div>

          <div
            className="cost-split-bar"
            role="img"
            aria-label={`Cloud ${formatMonthly(cloudNano)}, ${formatPercent(1 - glassShare)}. Fiber ${
              wire ? formatCents(wire.monthlyCents) : 'unavailable'
            }, ${formatPercent(glassShare)}.`}
          >
            <span className="cost-split-cloud" style={{ width: `${100 - animatedGlassPct}%` }} />
            <span className="cost-split-glass" style={{ width: `${animatedGlassPct}%` }} />
          </div>
          <div className="cost-split-legend">
            <span>
              <i className="cost-key-dot is-cloud" aria-hidden="true" />
              Cloud <b>{formatMonthly(Math.round(animatedCloudNano))}</b> · {formatPercent(1 - glassShare)}
            </span>
            <span>
              <i className="cost-key-dot is-glass" aria-hidden="true" />
              Private fiber <b>{wire ? formatCents(wire.monthlyCents) : '—'}</b> ·{' '}
              {formatPercent(glassShare)}
            </span>
          </div>
          <p className="cost-split-route">
            {wire ? (
              <>
                {wire.vendor.name} {wire.vendor.platform}
                {' · '}500 km · 3,200 Gb/s · 3 years · unprotected (no backup) · {wire.rate.gbps}G × {wire.wavelengths}
              </>
            ) : (
              'No modeled fiber offer for this route.'
            )}
          </p>
        </div>

        <div className="cost-work">
          <div className="cost-knobs">
            <h3>Adjust the workload</h3>
            <Knob id="cost-vcpu" label="vCPU (processor cores)" value={vcpu} unit="cores" min={1} max={8} step={1} onChange={setVcpu} />
            <Knob
              id="cost-storage"
              label="Block storage"
              value={storageGb}
              unit="GB"
              min={0}
              max={2000}
              step={50}
              onChange={setStorageGb}
            />
            <Knob
              id="cost-egress"
              label="Egress (data sent out)"
              value={egressGb}
              unit="GB"
              min={0}
              max={5000}
              step={100}
              onChange={setEgressGb}
            />
            <Knob
              id="cost-postgres"
              label="Postgres (database)"
              value={postgresGb}
              unit="GB"
              min={0}
              max={1000}
              step={50}
              onChange={setPostgresGb}
            />
          </div>

          <div className="cost-bill">
            <div className="cost-bill-head">
              <div>
                <p className="cost-label">Cloud bill</p>
                <p className="cost-total">
                  {formatMonthly(Math.round(animatedCloudNano))}
                  <i>/mo</i>
                </p>
              </div>
              <p className="cost-provider">
                {cloud
                   ? <>Lowest modeled offer: <span><ProviderMark name={cloud.provider} /> {cloud.provider} {cloud.instance}</span>, {cloud.region}.</>
                  : 'No modeled offer fits this shape.'}
              </p>
            </div>

            <div className={`cost-bill-visual${activeBand ? ' is-focusing' : ''}`}>
              <div className="cost-stack" aria-hidden="true">
                {BANDS.map((band) => (
                  <CostBand
                    key={band.key}
                    hue={band.hue}
                    grow={values[band.key]}
                    active={activeBand === band.key}
                  />
                ))}
              </div>
              <ul className="cost-keys" aria-label="Cloud bill lines">
                {BANDS.map((band) => (
                  <li key={band.key} className="cost-key-wrap">
                    <button
                      type="button"
                      className={`cost-key${activeBand === band.key ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveBand(band.key)}
                      onMouseLeave={() => setActiveBand(null)}
                      onFocus={() => setActiveBand(band.key)}
                      onBlur={() => setActiveBand(null)}
                      aria-label={`${band.label}: ${formatMonthly(values[band.key])}, ${formatPercent(
                        cloudNano > 0 ? values[band.key] / cloudNano : 0,
                      )} of the cloud bill. ${lineSentence[band.key]}`}
                    >
                      <i className={`cost-key-dot ${band.hue}`} aria-hidden="true" />
                      <span className="cost-key-name">{band.label}</span>
                      <BillKeyAmount nanoUsd={values[band.key]} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <p className="cost-explain" aria-live="polite">{explain}</p>
          </div>
        </div>

        <ExhibitLink className="exhibit-beat-link" hash="#model">
          See how fiber is priced <span aria-hidden="true">→</span>
        </ExhibitLink>

        <div className="cost-jobs" role="list" aria-label="Three jobs, priced with the same models">
          {jobs.map((job) => (
            <article key={job.id} className="cost-job" role="listitem">
              <p className="cost-job-head">
                {job.name}
              </p>
              <p className="cost-job-who">{job.who}</p>
              <JobTotal nanoUsd={job.total} />
              <JobSplitBar cloudShare={job.cloudShare} />
              <p className="cost-job-meta">
                cloud {formatMonthly(job.cloud)} · glass {formatMonthly(job.glass)}
              </p>
            </article>
          ))}
        </div>

        <div className="cost-market">
          <div className="cost-market-head">
            <div>
              <h3>The market wall.</h3>
              <p className="cost-market-lede">
                Every on-demand Linux price in the index, by size and by bill. Both axes are logarithmic.
              </p>
            </div>
            <div className="cost-mode choice-strip" role="group" aria-label="Price basis">
              <button
                type="button"
                aria-pressed={mode === 'monthly'}
                className={mode === 'monthly' ? 'is-on' : ''}
                onClick={() => setMode('monthly')}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={mode === 'rate'}
                className={mode === 'rate' ? 'is-on' : ''}
                onClick={() => setMode('rate')}
              >
                $ per <span className="unit-case">vCPU</span>-hr
              </button>
            </div>
          </div>

          <div
            ref={fieldRef}
            className="cost-field"
            tabIndex={0}
            role="group"
            aria-label={`Price field, ${entries.length.toLocaleString(
              'en-US',
            )} on-demand Linux prices. Some marks hold more than one price. Use the arrow keys to inspect a price, Enter to pin it, and press the same mark again to cycle its prices.`}
            onPointerMove={onFieldMove}
            onClick={onFieldClick}
            onPointerLeave={() => {
              setFocusKey(null);
              setKeyMode(false);
            }}
            onKeyDown={onFieldKey}
          >
            <svg
              className="cost-field-art"
              width={layout.w}
              height={layout.h}
              viewBox={`0 0 ${layout.w} ${layout.h}`}
              aria-hidden="true"
              focusable="false"
            >
              {layout.xTicks.map((tick) => (
                <line
                  key={`gx-${tick}`}
                  className="cost-grid"
                  x1={layout.xAt(tick)}
                  y1={layout.pad.t}
                  x2={layout.xAt(tick)}
                  y2={layout.h - layout.pad.b}
                />
              ))}
              {layout.yTicks.map((tick) => (
                <line
                  key={`gy-${tick}`}
                  className="cost-grid"
                  x1={layout.pad.l}
                  y1={layout.yAt(tick)}
                  x2={layout.w - layout.pad.r}
                  y2={layout.yAt(tick)}
                />
              ))}
              {(['aws', 'azure', 'gcp', 'shared'] as const).map((group) => (
                <path
                  key={group}
                  className={`cost-mark cost-mark--${group}`}
                  d={marksPath[group]}
                />
              ))}
              {leader && (
                <line
                  className="cost-leader"
                  x1={leader.x1}
                  y1={leader.y1}
                  x2={leader.x2}
                  y2={leader.y2}
                />
              )}
              <circle className="cost-ring" cx={panelPoint.cx} cy={panelPoint.cy} r={7} />
              <circle className="cost-core" cx={panelPoint.cx} cy={panelPoint.cy} r={2.6} />
            </svg>

            <div
              className="cost-readout"
              style={
                readoutBox
                  ? { left: readoutBox.left, top: readoutBox.top, width: readoutBox.width }
                  : undefined
              }
              aria-live="polite"
            >
              <p className="cost-readout-tag">
                {isPinned ? (
                  'Pinned price'
                ) : keyMode ? (
                  'Inspecting a mark'
                ) : focusKey ? (
                  'Hovering a mark'
                ) : (
                  <>
                    Cheapest per <span className="unit-case">vCPU</span>
                  </>
                )}
                {panelGroup > 1 && (
                  <span className="cost-readout-group">
                    {' · '}
                    {panelGroupIndex + 1} of {panelGroup} prices here
                  </span>
                )}
              </p>
              <p className="cost-readout-name">
                 <ProviderMark name={panelEntry.provider} /> {panelEntry.provider} {panelEntry.instance}
              </p>
              <p className="cost-readout-region">{panelEntry.region}</p>
              <p className="cost-readout-figure">
                {mode === 'monthly'
                  ? formatMonthly(monthlyNano(panelEntry))
                  : formatHourly(perVcpu(panelEntry))}
                <i className="unit-case">{mode === 'monthly' ? '/mo' : '/vCPU-hr'}</i>
              </p>
              <p className="cost-readout-meta">
                {panelEntry.vcpu} vCPU ·{' '}
                {mode === 'monthly'
                  ? `${formatHourly(perVcpu(panelEntry))} per vCPU-hr`
                  : `${formatMonthly(monthlyNano(panelEntry))} a month`}
              </p>
            </div>

            {layout.xTicks.map((tick) => (
              <span
                key={`tx-${tick}`}
                className="cost-tick cost-tick--x"
                style={{ left: layout.xAt(tick), top: layout.h - layout.pad.b + 8 }}
                aria-hidden="true"
              >
                {tick}
              </span>
            ))}
            <span
              className="cost-axis-note"
              style={{ right: 0, top: layout.h - layout.pad.b + 8 }}
              aria-hidden="true"
            >
              vCPU
            </span>
            {layout.yTicks.map((tick) => (
              <span
                key={`ty-${tick}`}
                className="cost-tick cost-tick--y"
                style={{ top: layout.yAt(tick), left: layout.pad.l - 10 }}
                aria-hidden="true"
              >
                {tickLabel(tick)}
              </span>
            ))}
          </div>

          <div className="cost-market-foot">
            <div className="cost-foot-text">
              <p className="cost-legend">
                <span className="cost-legend-total">{entries.length.toLocaleString('en-US')} prices</span>
                {PROVIDERS.map((provider) => (
                  <span key={provider} className={`cost-legend-item cost-legend--${provider.toLowerCase()}`}>
                    <i aria-hidden="true" />
                    <ProviderMark name={provider} /> {provider} {counts[provider].toLocaleString('en-US')}
                  </span>
                ))}
              </p>
              <p className="cost-shared-note">
                A shared mark holds more than one price — press it again to cycle.
              </p>
            </div>
            <p className="cost-caption">
              Built {builtOn}. {index.coverage}
            </p>
          </div>
          <CloudMarkSources />
        </div>
      </div>
    </section>
  );
}
