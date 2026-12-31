export const TRACE_LIMIT = 128 * 1024;

export type TraceProbe = { address?: string; time?: string; note?: string };
export type TraceHop = { ttl: number; probes: TraceProbe[] };

function addressKey(text: string): string | undefined {
  const parts = text.split('.');
  if (parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) return parts.map(Number).join('.');
  const ip = text.split('%')[0];
  if (!ip.includes(':') || !/^[\da-f:.]+(?:%[\w.-]+)?$/i.test(text)) return;
  try {
    return new URL(`http://[${ip}]/`).hostname;
  } catch {
    return;
  }
}

function isContinuation(line: string): boolean {
  if (!/^\s+\S/.test(line)) return false;
  const body = line.trim();
  return /^\*(?:\s|$)|^<?\s*\d+(?:\.\d+)?\s*ms\b/i.test(body)
    || Boolean(addressKey(body.split(/\s/)[0]!) || addressKey(body.match(/^\S+\s+\((\S+)\)/)?.[1] ?? ''));
}

export function parseTrace(text: string) {
  if (text.length > TRACE_LIMIT) throw new Error('Choose a trace smaller than 128 KiB.');
  const windows = /^\s*Tracing route to\b/im.test(text);
  const heading = text.split(/\r?\n/).find((line) => /^\s*(Tracing route to|traceroute6? to)\b/i.test(line))?.trim();
  const hops: TraceHop[] = [];
  const unread: number[] = [];
  const lines = text.split(/\r?\n/);

  for (let index = 0; index < lines.length; index++) {
    const lineNumber = index + 1;
    const row = /^\s*(\d+)\s+(.+)$/.exec(lines[index]!);
    if (!row) continue;
    const ttl = Number(row[1]);
    if (ttl < 1 || ttl > 255 || ttl <= (hops.at(-1)?.ttl ?? 0)) {
      throw new Error(`Unexpected hop number on line ${lineNumber}. Import one ordered trace at a time.`);
    }
    let output = row[2];
    // macOS can print additional probes for the same hop on indented lines.
    while (!windows && isContinuation(lines[index + 1] ?? '')) {
      output += ` ${lines[++index]!.trim()}`;
    }
    const body = output.replace(/(?:^|\s)\S+\s+(?:\(([^()\s]+)\)|\[([^[\]\s]+)\])/g, ' $1$2').trim();
    // Windows puts its single reported responder after the timing columns.
    const timingsFirst = windows || /^(?:(?:\*|<?\s*\d+(?:\.\d+)?\s*ms)\s+)+\S+\s*$/i.test(body);
    const probes: TraceProbe[] = [];
    let address: string | undefined;
    const tokens = /\*|<?\s*\d+(?:\.\d+)?\s*ms\b|![\w-]+|[^\s]+/gi;
    for (const match of body.matchAll(tokens)) {
      const token = match[0].trim();
      if (addressKey(token)) address = token;
      else if (token === '*') probes.push({});
      else if (/^<?\s*\d+(?:\.\d+)?\s*ms$/i.test(token)) probes.push({ address, time: token });
      else if (/^![\w-]+$/.test(token) && probes.at(-1)?.time) probes.at(-1)!.note = token;
      else if (!timingsFirst) address = undefined;
    }
    if (!probes.length) {
      unread.push(lineNumber);
      continue;
    }
    if (timingsFirst && address) {
      for (const probe of probes) if (probe.time && !probe.address) probe.address = address;
    }
    hops.push({ ttl, probes });
  }
  if (!hops.length) throw new Error('No readable hop rows. Paste plain-text Windows tracert or macOS/Linux traceroute output.');
  const printedTarget = heading?.replace(/^(Tracing route to|traceroute6? to)\s+/i, '');
  const destination = printedTarget?.match(/^[^\s]+\s+(?:\[([^\]]+)\]|\(([^)]+)\))/);
  const target = addressKey(destination?.[1] ?? destination?.[2] ?? printedTarget?.split(/[\s,]/)[0] ?? '');
  const destinationReply = target ? hops.find((hop) => hop.probes.some((probe) =>
    probe.time && !probe.note && probe.address && addressKey(probe.address) === target,
  ))?.ttl : undefined;
  return { heading, hops, unread, destinationReply };
}
