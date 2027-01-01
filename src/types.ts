import type { DayCase } from './lib/handoff';
import type { BackgroundAlarm } from './lib/alarms';
import type { Risk, RunbookStep } from './lib/incident';
import type { Network, RateOption } from './lib/rwa';
import type { PortfolioLayer } from './lib/portfolio';
import type { Layer, TripStep, Wrapper } from './lib/trip';
import type { Equipment, Wavelength } from './lib/joins';
import type { SourceFile } from './lib/pipeline';

export type Provider = 'AWS' | 'Azure' | 'GCP';

/** One step of a Learn module's stepper. */
export interface LearnStep {
  label: string;
  title: string;
  /** First-layer wording, in plain language. */
  plain: string;
  sourceIds?: string[];
}

export interface LearnSource {
  id: string;
  label: string;
  /** https only. */
  url: string;
  /** The date the source gives for itself. */
  published?: string;
  /** ISO date a person last opened it. */
  readOn: string;
  /** The claim it backs. */
  supports: string;
}

/** The words, steps and sources every Learn module file carries. */
export interface LearnModule<Step extends LearnStep = LearnStep> {
  slug: string;
  title: string;
  /** One sentence under the title. */
  promise: string;
  /** The opening of the chapter, told as a story in plain words. */
  story: string;
  /** One or two short sentences with an everyday comparison, shown large under the story. */
  plainWords: string;
  /** What Ciena itself says, each claim linked to its dated source. */
  evidence: { title: string; text: string; sourceIds: string[] }[];
  /** Starts with "Made-up data". */
  madeUp: string;
  steps: Step[];
  deeper: { summary: string; text: string; sourceIds: string[] }[];
  sources: LearnSource[];
}

export interface LearnCompareModule extends LearnModule {
  /** Control software by vendor id, each with the source that describes it. */
  software: Record<string, { name: string; role: string; sourceId: string }[]>;
  laserInRouter: { vendorId: string; name: string; text: string; sourceId: string }[];
}

export interface LearnCienaModule extends LearnModule {
  layers: PortfolioLayer[];
}

export interface LearnLightModule extends LearnModule {
  /** Slots of 50 GHz each rate occupies: a modeled assumption shared by every vendor. */
  slotsByGbps: Record<string, number>;
  rates: RateOption[];
  network: Network;
}

export interface LearnTripModule extends LearnModule<LearnStep & TripStep> {
  layers: { id: Layer; label: string }[];
  nesting: Wrapper[];
  photo: {
    src: string;
    width: number;
    height: number;
    alt: string;
    caption: string;
    sourceId: string;
    /** Rectangles as a percent of the photo. */
    spots: Record<'router' | 'waveserver', { x: number; y: number; w: number; h: number; label: string; text: string }>;
  };
}

export interface LearnIncidentModule extends LearnModule {
  background: BackgroundAlarm[];
  runbook: RunbookStep[];
  risks: Risk[];
}

export interface LearnHandoffModule extends LearnModule<LearnStep & { instant: string }> {
  people: Record<'meera' | 'noor', { name: string; city: string; zone: string }>;
  code: { buggy: string; fixed: string };
  cases: DayCase[];
  checks: string[];
}

export interface LearnPipelineModule extends LearnModule {
  expected: string[];
  requiredOsnrDb: number;
  files: SourceFile[];
}

export interface LearnJoinsModule extends LearnModule {
  dialectNote: string;
  equipment: Equipment[];
  wavelengths: Wavelength[];
}

/**
 * One publicly listed on-demand compute price, normalized to a common shape so providers can be
 * compared on the same vCPU and memory rather than on marketing names.
 *
 * Money is integer nano-USD (1e-9 USD): GCP publishes eight decimal places, and hourly rates are
 * multiplied by hundreds of hours, so floats would drift by the time they reach a monthly total.
 */
export interface ComputePrice {
  provider: Provider;
  /** The provider's own region code. */
  region: string;
  /** The provider's instance name, shown so the price can be checked. */
  instance: string;
  vcpu: number;
  memoryGb: number;
  hourlyNanoUsd: number;
  /** The page this price was read from. */
  source: string;
}

export interface ComputeSnapshot {
  /** What the three regions have in common, for the page heading. */
  regionLabel: string;
  /** ISO date the prices were read. */
  retrievedAt: string;
  entries: ComputePrice[];
}

export interface StoragePrice {
  provider: Provider;
  sku: string;
  perGbMonthNanoUsd: number;
  /** Azure bills disks in 128 GB tiers; AWS and GCP bill the provisioned size. */
  stepGb: number;
  source: string;
}

/** Providers bill in decimal gigabytes or binary gibibytes; GCP uses GiB. */
export type ByteUnit = 'GB' | 'GiB';

export interface EgressTier {
  /** Cumulative monthly volume where the tier ends, in the billing unit. null = no cap. */
  upTo: number | null;
  /** The rate for volume inside this tier. */
  perUnitNanoUsd: number;
}

/** Public internet egress: a free allowance, then a tier table that steps down with volume. */
export interface EgressPrice {
  provider: Provider;
  /** The monthly allowance before per-unit billing starts, in the billing unit. */
  freeUnits: number;
  unit: ByteUnit;
  tiers: EgressTier[];
  source: string;
}

export interface InterconnectPlan {
  gbps: number;
  /** Port or circuit, plus the gateway or attachment that circuit size needs. */
  fixedMonthlyNanoUsd: number;
  /** How the fixed charge is made up, for the card. */
  note: string;
}

/**
 * A dedicated cloud on-ramp. Providers do not all sell the same circuit sizes: GCP's smallest
 * dedicated circuit is 10 Gbps, so capacity is a choice rather than a constant.
 */
export interface InterconnectPrice {
  provider: Provider;
  product: string;
  /** Ascending by capacity. */
  plans: InterconnectPlan[];
  /** Data transfer out over the circuit, per billing unit. No free allowance. */
  perUnitNanoUsd: number;
  unit: ByteUnit;
  /** Shown when the chosen capacity is not offered. */
  note: string;
  source: string;
}

export interface InterconnectSnapshot {
  retrievedAt: string;
  capacityGbps: number;
  /** Share of line rate the model assumes is usable at peak. */
  peakUtilization: number;
  prices: InterconnectPrice[];
}

export interface InterconnectOffer {
  price: InterconnectPrice;
  /** null when this provider does not sell the chosen circuit size. */
  plan: InterconnectPlan | null;
  /** Circuits needed to carry the volume at the assumed peak utilisation. */
  circuits: number;
  /** TB a single circuit carries in a month at that utilisation. */
  tbPerCircuit: number;
  /** Volume as a share of the provisioned line rate. */
  utilization: number;
  fixedNanoUsd: number;
  transferNanoUsd: number;
  /** Circuit plus transfer: the cost of using the on-ramp. */
  totalNanoUsd: number;
  /** The same bytes sent over the public internet, using the provider's own tier table. */
  internetNanoUsd: number;
  /** Internet minus on-ramp. Positive means the private circuit saves money. */
  savedNanoUsd: number;
  /** Monthly volume where the circuit pays for itself; null when it never does. */
  breakEvenTb: number | null;
}

export interface BillExtras {
  storage: StoragePrice[];
  egress: EgressPrice[];
  serverless: ServerlessPrice[];
  postgres: PostgresPrice[];
}

export interface PostgresPrice {
  provider: Provider;
  sku: string;
  hourlyNanoUsd: number;
  storagePerGbMonthNanoUsd: number;
  source: string;
}

export interface ServerlessPrice {
  provider: Provider;
  sku: string;
  perMillionRequestsNanoUsd: number;
  /** AWS and Azure bill GB-seconds. */
  perGbSecondNanoUsd?: number;
  /** GCP bills vCPU-seconds and GiB-seconds separately. */
  perGibSecondNanoUsd?: number;
  perVcpuSecondNanoUsd?: number;
  source: string;
}

export interface ServerlessUsage {
  requests: number;
  durationMs: number;
  memoryMb: number;
}

export interface IndexEntry {
  provider: Provider;
  region: string;
  instance: string;
  vcpu: number;
  memoryGb: number;
  hourlyNanoUsd: number;
  source: string;
}

export interface IndexSnapshot {
  builtAt: string;
  coverage: string;
  entries: IndexEntry[];
}

export interface Scenario {
  id: string;
  name: string;
  who: string;
  lesson: string;
  workload: {
    vcpu: number;
    hoursPerMonth: number;
    storageGb: number;
    egressGb: number;
    postgresGb: number;
    serverless: { requests: number; durationMs: number; memoryMb: number };
  };
  wire: {
    distanceKm: number;
    capacityGbps: number;
    protected: boolean;
    years: number;
  };
}

export interface LatencyEndpoint {
  provider: Provider;
  region: string;
  host: string;
  samples: number;
  medianMs: number;
  p95Ms: number;
  minMs: number;
  maxMs: number;
  /** Per-sample handshake times, for the record. */
  values: number[];
}

export interface LatencySnapshot {
  measuredAt: string;
  vantage: string;
  method: string;
  samplesPerEndpoint: number;
  endpoints: LatencyEndpoint[];
}

/** One vendor's platform and business, for the market comparison. */
export interface OpticalVendorProfile {
  id: string;
  name: string;
  ownership: string;
  hq: string;
  platform: string;
  /** Highest single-wavelength rate the vendor publishes. */
  maxGbps: number;
  /** Published reach at that rate, or null when the vendor does not publish it. */
  maxReachKm: number | null;
  /** The context behind the top rate and reach. */
  maxNote: string;
  /** What the company sells beyond this platform. */
  portfolio: string;
  /** A sourced deployment or trial record. */
  record: string;
  source: string;
}

export interface VendorSnapshot {
  retrievedAt: string;
  vendors: OpticalVendorProfile[];
}

export interface CienaFact {
  value: string;
  label: string;
  note: string;
  source: string;
}

/** One stop on the client-to-client signal path, in the order the light travels. */
export interface SignalStage {
  id: string;
  name: string;
  what: string;
  plain: string;
  hardware: string;
  link?: string;
}

export interface CienaProduct {
  name: string;
  layer: 'Silicon' | 'Module' | 'Shelf' | 'Line system' | 'Routing';
  spec: string;
  plain: string;
  link: string;
}

export interface SoftwareProduct {
  name: string;
  role: string;
  plain: string;
  link: string;
}

/** A deployment type, rather than a product layer: where the same parts end up. */
export interface CienaDeployment {
  name: string;
  scene: string;
  plain: string;
  parts: string;
  link: string;
}

export interface GlossaryItem {
  term: string;
  plain: string;
}

export interface SourceLink {
  label: string;
  url: string;
  note: string;
}

export interface CienaSnapshot {
  retrievedAt: string;
  facts: CienaFact[];
  stages: SignalStage[];
  products: CienaProduct[];
  deployments: CienaDeployment[];
  software: SoftwareProduct[];
  glossary: GlossaryItem[];
  sources: SourceLink[];
}

export interface OpticalRate {
  gbps: number;
  reachKm: number;
}

export interface OpticalVendor {
  id: string;
  name: string;
  platform: string;
  /** One line on what this platform is for. */
  role: string;
  /** Highest rate first. */
  rates: OpticalRate[];
  source: string;
  note: string;
}

export interface WireRoute {
  distanceKm: number;
  capacityGbps: number;
  /** 1+1 protection doubles the line-side equipment. */
  protected: boolean;
  years: number;
  transponderCostCents: number;
  fiberPerKmMonthCents: number;
}

export interface WireOffer {
  vendor: OpticalVendor;
  /** The fastest wavelength this vendor can carry over the whole route. */
  rate: OpticalRate;
  wavelengths: number;
  regenerators: number;
  transponders: number;
  monthlyCapexCents: number;
  monthlyFiberCents: number;
  monthlyCents: number;
  /** One-way propagation at 5 µs per km of fibre. */
  latencyMs: number;
}

export interface ShowcaseSource {
  id: string;
  label: string;
  url: string;
  published: string;
  readOn: string;
  supports: string;
}

export interface ShowcaseStat { value: string; label: string; note: string; sourceIds: string[]; }
export type ShowcaseSignalStage = 'client' | 'coherent' | 'line' | 'control';
export interface ShowcaseTimelineEntry {
  year: string; title: string; text: string; change: string; stage: ShowcaseSignalStage | null; sourceIds: string[];
}
export interface ShowcasePrinciple { title: string; quote: string; attribution: string; practice: string; sourceIds: string[]; }
export interface ShowcaseSegment { label: string; value: number; percent: number; sourceIds: string[]; }
export interface ShowcaseFact { label: string; value: string; note: string; sourceIds: string[]; }
export interface ShowcaseAcquisition { year: string; name: string; why: string; sourceIds: string[]; }
export interface ShowcaseHingeStage { id: string; label: string; product: string; role: string; learnId: string; sourceIds: string[]; }
export interface ShowcaseFinding { title: string; text: string; sourceIds: string[]; }

export interface ShowcaseNewsItem {
  id: string;
  date: string;
  title: string;
  summary: string;
  sourceIds: string[];
  timelineYear: string;
  atlasLinkId?: string;
  revenueTarget?: true;
}

export interface CienaShowcaseModule {
  retrievedAt: string;
  kicker: string;
  title: string;
  promise: string;
  plainWords: string;
  hero: {
    sourceIds: string[];
    photo: { src: string; width: number; height: number; alt: string; caption: string; sourceId: string };
  };
  stats: ShowcaseStat[];
  timeline: ShowcaseTimelineEntry[];
  principles: ShowcasePrinciple[];
  company: {
    revenue: { total: string; year: string; segments: ShowcaseSegment[] };
    facts: ShowcaseFact[];
    acquisitions: ShowcaseAcquisition[];
  };
  hinge: ShowcaseHingeStage[];
  field: { intro: string; note: { text: string; sourceIds: string[] }; position: Record<string, string>; findings: ShowcaseFinding[] };
  limits: string[];
  sources: ShowcaseSource[];
}
