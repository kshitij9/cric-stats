import { NAME_LENGTH, type Team } from '@/lib/teams';

/** What pages work out about a list of teams. */

/** `name`, or `name (2)` and so on if one of your own teams has it. */
export function freeName(name: string, teams: Team[]) {
  const taken = new Set(teams.filter((t) => !t.owner).map((t) => t.name.toLowerCase()));
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '' : ` (${n})`;
    const candidate = [...name].slice(0, NAME_LENGTH - suffix.length).join('') + suffix;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Matchup with a friend's team on one side and, if you have one, your latest on the other. */
export function matchWithMine(theirs: Team, teams: Team[]) {
  const [latest] = teams
    .filter((t) => !t.owner)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const query = new URLSearchParams(latest ? { a: String(latest.team_id) } : {});
  query.set('b', String(theirs.team_id));
  return `/matchup?${query}`;
}
