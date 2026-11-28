/**
 * What can be put on a side of a matchup: a saved team, by its number, or a
 * franchise's latest line-up, as "f:" and its name. Safe to import from pages.
 */

export type MatchSide = {
  key: string; // as written in an address
  name: string;
  players: string[]; // player IDs, in batting order
};

export type SideRef = { team: number } | { franchise: string };

const FRANCHISE = 'f:';
const LONGEST_NAME = 80;

export const franchiseKey = (team: string) => `${FRANCHISE}${team}`;

/** What an address names, or null if it names nothing. */
export function parseSide(value: string | null): SideRef | null {
  if (!value) return null;
  if (value.startsWith(FRANCHISE)) {
    const franchise = value.slice(FRANCHISE.length);
    return franchise && franchise.length <= LONGEST_NAME ? { franchise } : null;
  }
  return /^[1-9]\d{0,8}$/.test(value) ? { team: Number(value) } : null;
}
