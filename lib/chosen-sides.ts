import { franchiseKey, parseSide, type MatchSide, type SideRef } from '@/lib/match-sides';
import { lineUp } from '@/lib/squad';
import { viewerId } from '@/lib/team-api';
import { getTeam, TeamError } from '@/lib/team-store';

/** The two sides an address asks to be matched up. */

/** A side, and what tells it from another of the same name; nothing for your own. */
type Found = { side: MatchSide; from: string | null };

async function find(ref: SideRef, viewer: string | null): Promise<Found> {
  if ('team' in ref) {
    // refuses a team that is not the viewer's to see
    const { team_id, name, players, owner } = await getTeam(ref.team, viewer);
    return {
      side: { key: String(team_id), name, players },
      from: owner ? `${owner.name}\u2019s` : null,
    };
  }
  const found = await lineUp(ref.franchise);
  if (!found) throw new TeamError(404, 'there is no franchise of that name');
  return {
    side: { key: franchiseKey(found.team), name: found.team, players: found.players },
    from: 'latest line-up',
  };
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
  const found = await Promise.all([find(a, viewer), find(b, viewer)]);
  // a copy of a franchise often keeps its name: say which is which
  const same = (x: string, y: string) => x.toLowerCase() === y.toLowerCase();
  const clash = same(found[0].side.name, found[1].side.name);
  const [x, y] = found.map(({ side, from }) =>
    clash && from ? { ...side, name: `${side.name} (${from})` } : side,
  );
  // two friends may go by one name
  return [x, same(x.name, y.name) ? { ...y, name: `${y.name} (2)` } : y];
}
