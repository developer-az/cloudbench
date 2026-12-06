/**
 * What a fiber cut looks like to the network: one cut, many alarms. Correlation is the job of
 * explaining all the noise with one root cause and leaving unrelated alarms alone.
 */
import { impacted, nodeName, pathNodes, spanById, type Lightpath, type Network } from './rwa';

export type AlarmKind = 'los' | 'client' | 'channel' | 'amp-low';
export type Severity = 'critical' | 'major' | 'minor';

export interface Alarm {
  id: string;
  /** The site that raised it. */
  node: string;
  text: string;
  severity: Severity;
  kind: AlarmKind;
  spanId?: string;
  lightpathId?: string;
}

/** An alarm that has nothing to do with the cut, to show correlation does not explain everything. */
export type BackgroundAlarm = Omit<Alarm, 'id'>;

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, major: 1, minor: 2 };

/** Every alarm the cut of one span raises, plus any alarms already open elsewhere. */
export function alarmsFor(
  network: Network,
  lightpaths: readonly Lightpath[],
  cutSpanId: string,
  background: readonly BackgroundAlarm[] = [],
): Alarm[] {
  const span = spanById(network, cutSpanId);
  const raised: Omit<Alarm, 'id'>[] = [
    { node: span.a, text: `Loss of signal on the line port facing ${nodeName(network, span.z)}`, severity: 'critical', kind: 'los', spanId: span.id },
    { node: span.z, text: `Loss of signal on the line port facing ${nodeName(network, span.a)}`, severity: 'critical', kind: 'los', spanId: span.id },
  ];
  const cut = { ...network, spans: network.spans.map((s) => (s.id === cutSpanId ? { ...s, up: false } : s)) };
  for (const lp of impacted(lightpaths, cut)) {
    const nodes = pathNodes(network, lp.from, lp.path);
    nodes.forEach((node, index) => {
      const endpoint = index === 0 || index === nodes.length - 1;
      raised.push(
        endpoint
          ? { node, text: `Client port down for ${lp.id}`, severity: 'major', kind: 'client', lightpathId: lp.id }
          : { node, text: `Channel ${lp.id} is missing`, severity: 'minor', kind: 'channel', lightpathId: lp.id },
      );
      if (endpoint) {
        raised.push({ node, text: `Loss of channel ${lp.id} at the receiver`, severity: 'major', kind: 'los', lightpathId: lp.id });
      }
    });
  }
  return [...raised, ...background]
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
    .map((alarm, index) => ({ ...alarm, id: `A${index + 1}` }));
}

export interface Correlation {
  root: { spanId: string; text: string };
  explained: Alarm[];
  unexplained: Alarm[];
}

/** Alarms on the cut span's ends, or on a lightpath that crosses it, are explained by the cut. */
export function correlate(
  alarms: readonly Alarm[],
  network: Network,
  lightpaths: readonly Lightpath[],
  cutSpanId: string,
): Correlation {
  const span = spanById(network, cutSpanId);
  const crossing = new Set(lightpaths.filter((lp) => lp.path.includes(cutSpanId)).map((lp) => lp.id));
  const isExplained = (alarm: Alarm) =>
    alarm.spanId === cutSpanId || (alarm.lightpathId !== undefined && crossing.has(alarm.lightpathId));
  return {
    root: {
      spanId: cutSpanId,
      text: `Fiber cut on span ${span.id}, between ${nodeName(network, span.a)} and ${nodeName(network, span.z)}`,
    },
    explained: alarms.filter(isExplained),
    unexplained: alarms.filter((alarm) => !isExplained(alarm)),
  };
}

/** Spans that more than one lightpath rides: one cut there takes all of them down. */
export function sharedRisk(lightpaths: readonly Lightpath[]): { spanId: string; ids: string[] }[] {
  const bySpan = new Map<string, string[]>();
  for (const lp of lightpaths) {
    for (const id of lp.path) bySpan.set(id, [...(bySpan.get(id) ?? []), lp.id]);
  }
  return [...bySpan.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([spanId, ids]) => ({ spanId, ids }))
    .sort((a, b) => a.spanId.localeCompare(b.spanId, 'en', { numeric: true }));
}
