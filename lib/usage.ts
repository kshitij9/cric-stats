/**
 * What is counted about the use of the app, and its shapes. Safe to import from
 * pages.
 */

/** The screens counted, by the path each is counted as. */
export const SCREEN_NAMES: Record<string, string> = {
  '/': 'Home',
  '/player': 'Player',
  '/compare': 'Compare',
  '/recommend': 'Picks',
  '/teams': 'Teams',
  '/teams/[id]': 'A team',
  '/matchup': 'Matchup',
  '/rivalry': 'Rivalry',
  '/friends': 'Friends',
  '/invite': 'Invitation',
  '/account': 'Account',
  '/privacy': 'Privacy',
};

/** The screen a path shows, or null if it is not one that is counted. */
export function screenOf(path: unknown): string | null {
  if (typeof path !== 'string') return null;
  const screen = /^\/teams\/\d+$/.test(path) ? '/teams/[id]' : path;
  return Object.hasOwn(SCREEN_NAMES, screen) ? screen : null;
}

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export const SOURCES = ['all', 'internet', 'home'] as const;
export type Source = (typeof SOURCES)[number];

export type UsageSummary = {
  /** The first day anything was counted, or null if nothing has been. */
  since: string | null;
  /** Every day of the period (UTC), oldest first. */
  daily: { day: string; visitors: number; views: number }[];
  /** Most opened first; screens nobody opened are left out. */
  screens: { screen: string; views: number }[];
  /** Visitors of the period, each counted once a day. */
  devices: { phone: number; computer: number };
  /** As things stand now, whatever the period and source chosen. */
  now: { accounts: number; teams: number; friendships: number };
};
