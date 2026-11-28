import { franchiseKey, parseSide, type MatchSide, type SideRef } from '@/lib/match-sides';
import { lineUp } from '@/lib/squad';
import { viewerId } from '@/lib/team-api';
import { getTeam, TeamError } from '@/lib/team-store';

/** The two sides an address asks to be matched up. */

async function find(ref: SideRef, viewer: string | null): Promise<MatchSide> {
  if ('team' in ref) {
    // refuses a team that is not the viewer's to see
    const { team_id, name, players } = await getTeam(ref.team, viewer);
    return { key: String(team_id), name, players };
  }
  const found = await lineUp(ref.franchise);
  if (!found) throw new TeamError(404, 'there is no franchise of that name');
  return { key: franchiseKey(found.team), name: found.team, players: found.players };
}

export async function chosenSides(request: Request): Promise<[MatchSide, MatchSide]> {
  const params = new URL(request.url).searchParams;
  const a = parseSide(params.get('a'));
  const b = parseSide(params.get('b'));
  if (!a || !b) throw new TeamError(400, 'choose two teams: a and b');
  if (JSON.stringify(a) === JSON.stringify(b)) {
    throw new TeamError(400, 'choose two different teams');
  }
  // franchises are open to all, so who is asking matters only for saved teams
  const viewer = 'team' in a || 'team' in b ? await viewerId(request) : null;
  const sides = await Promise.all([find(a, viewer), find(b, viewer)]);
  // a copy of a franchise often keeps its name: say which is which
  const [x, y] = sides.map((s) => s.name.toLowerCase());
  const named = sides.map((side) =>
    x === y && side.key.startsWith('f:') ? { ...side, name: `${side.name} (latest line-up)` } : side,
  );
  return [named[0], named[1]];
}
