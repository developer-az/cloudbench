export const TRACE_LIMIT = 128 * 1024;

export type TraceProbe = { address?: string; time?: string; note?: string };
export type TraceHop = { ttl: number; probes: TraceProbe[] };

function isAddress(text: string): boolean {
  const parts = text.split('.');
  if (parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) return true;
  const ip = text.split('%')[0];
  if (!ip.includes(':') || !/^[\da-f:.]+(?:%[\w.-]+)?$/i.test(text)) return false;
  try {
    return new URL(`http://[${ip}]/`).hostname.startsWith('[');
  } catch {
    return false;
  }
}

export function parseTrace(text: string) {
  if (text.length > TRACE_LIMIT) throw new Error('Choose a trace smaller than 128 KiB.');
  const windows = /^\s*Tracing route to\b/im.test(text);
  const heading = text.split(/\r?\n/).find((line) => /^\s*(Tracing route to|traceroute to)\b/i.test(line))?.trim();
  const hops: TraceHop[] = [];
  const unread: number[] = [];

  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const row = /^\s*(\d+)\s+(.+)$/.exec(line);
    if (!row) continue;
    const ttl = Number(row[1]);
    if (ttl < 1 || ttl > 255 || ttl <= (hops.at(-1)?.ttl ?? 0)) {
      throw new Error(`Unexpected hop number on line ${index + 1}. Import one ordered trace at a time.`);
    }
    const body = row[2].replace(/(?:^|\s)\S+\s+(?:\(([^()\s]+)\)|\[([^[\]\s]+)\])/g, ' $1$2').trim();
    // Windows puts its single reported responder after the timing columns.
    const timingsFirst = windows || /^(?:(?:\*|<?\s*\d+(?:\.\d+)?\s*ms)\s+)+\S+\s*$/i.test(body);
    const probes: TraceProbe[] = [];
    let address: string | undefined;
    const tokens = /\*|<?\s*\d+(?:\.\d+)?\s*ms\b|![\w-]+|[^\s]+/gi;
    for (const match of body.matchAll(tokens)) {
      const token = match[0].trim();
      if (isAddress(token)) address = token;
      else if (token === '*') probes.push({});
      else if (/^<?\s*\d+(?:\.\d+)?\s*ms$/i.test(token)) probes.push({ address, time: token });
      else if (/^![\w-]+$/.test(token) && probes.at(-1)?.time) probes.at(-1)!.note = token;
      else if (!timingsFirst) address = undefined;
    }
    if (!probes.length) {
      unread.push(index + 1);
      continue;
    }
    if (timingsFirst && address) {
      for (const probe of probes) if (probe.time && !probe.address) probe.address = address;
    }
    hops.push({ ttl, probes });
  }
  if (!hops.length) throw new Error('No readable hop rows. Paste plain-text Windows tracert or macOS/Linux traceroute output.');
  return { heading, hops, unread };
}
