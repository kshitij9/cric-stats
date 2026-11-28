import { NextResponse } from 'next/server';
import {
  bowlingByYear,
  bowlingCareer,
  bowlingMatchups,
  career,
  eraByYear,
  findPlayers,
  isPlayerId,
  matchups,
  type Player,
} from '@/lib/stats';
import { parseScope } from '@/lib/scope';
import type { Scope } from '@/lib/types';
import { publicData } from '@/lib/public-cache';

/**
 * GET /api/stats/{type}?id=<player id>&format=<Test|ODI|T20>
 *                      [&competition=<international|ipl>]   default international;
 *                                                           ipl needs format=T20
 *
 *   career, player_full_profile   [career batting figures] (empty if none)
 *   era                           era index for each year
 *   matchup                       the bowlers who have dismissed the batter most
 *   bowling                       [career bowling figures] (empty if none)
 *   bowling_seasons               bowling figures for each year
 *   bowling_matchup               the batters the bowler has dismissed most
 *
 * What each figure means is defined in lib/stats.ts.
 */

const careerRows = async (player: Player, scope: Scope) => {
  const row = await career(player, scope);
  return row ? [row] : [];
};

const bowlingRows = async (player: Player, scope: Scope) => {
  const row = await bowlingCareer(player, scope);
  return row ? [row] : [];
};

const QUERIES: Record<string, (player: Player, scope: Scope) => Promise<unknown[]>> = {
  career: careerRows,
  player_full_profile: careerRows,
  era: eraByYear,
  matchup: matchups,
  bowling: bowlingRows,
  bowling_seasons: bowlingByYear,
  bowling_matchup: bowlingMatchups,
};

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

async function read(
  request: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  const { type } = await params;
  if (!Object.hasOwn(QUERIES, type)) return fail(404, 'Invalid type');

  const searchParams = new URL(request.url).searchParams;
  const id = searchParams.get('id') ?? '';
  if (!isPlayerId(id)) return fail(400, 'id must be a player ID');
  const scope = parseScope(searchParams.get('format'), searchParams.get('competition'));
  if ('error' in scope) return fail(400, scope.error);

  try {
    const player = (await findPlayers([id])).get(id);
    if (!player) return fail(404, 'unknown player');
    return NextResponse.json(await QUERIES[type](player, scope));
  } catch (err) {
    console.error(err);
    return fail(500, 'could not read the statistics');
  }
}

export const GET = publicData(['id', 'format', 'competition'], read);
