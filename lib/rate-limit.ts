/**
 * How often one network address may ask. Each has an allowance that refills
 * steadily, so a burst is fine and a flood is not. Kept in memory: there is one
 * copy of the app.
 */

export type Rule = {
  burst: number; // the most that can be asked at once
  perSecond: number; // how fast the allowance comes back
};

// a screen asks for a handful of things at a time, and several people may share
// an address
export const READS: Rule = { burst: 120, perSecond: 3 };
export const CHANGES: Rule = { burst: 30, perSecond: 0.5 };
// the rankings behind Picks, the slowest searches there are, have a further
// allowance of their own, so one address cannot queue up many of them
export const RANKINGS: Rule = { burst: 30, perSecond: 0.5 };
// counting the screens opened has its own, so that it never uses up the
// allowance for changes
export const VISITS: Rule = { burst: 60, perSecond: 1 };

const MOST_KEPT = 20_000;
const allowances = new Map<string, { left: number; at: number }>();

/** Takes one from an allowance. 0 if it was there, else the seconds to wait. */
export function take(key: string, { burst, perSecond }: Rule, now = Date.now()): number {
  const found = allowances.get(key);
  const left = found
    ? Math.min(burst, found.left + ((now - found.at) / 1000) * perSecond)
    : burst;
  const allowed = left >= 1;
  // put at the end, so that the one unused longest is forgotten first
  allowances.delete(key);
  allowances.set(key, { left: allowed ? left - 1 : left, at: now });
  if (allowances.size > MOST_KEPT) allowances.delete(allowances.keys().next().value!);
  return allowed ? 0 : Math.ceil((1 - left) / perSecond);
}

/**
 * What an address is counted as. One IPv6 user holds a vast number of addresses,
 * so only the first half, which names their network, counts.
 */
export function counted(address: string): string {
  if (!address.includes(':') || address.includes('.')) return address;
  const [head, tail] = address.toLowerCase().split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - start.length - end.length);
  return [...start, ...Array<string>(gap).fill('0'), ...end]
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':');
}
