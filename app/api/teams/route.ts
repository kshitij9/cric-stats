import { NextResponse } from 'next/server';
import { findPlayers } from '@/lib/stats';
import { answer, changer, checkedDraft, readBody, viewerId } from '@/lib/team-api';
import { createTeam, listTeams } from '@/lib/team-store';

/**
 * GET  /api/teams    your saved teams, with their players' names; none for a
 *                    visitor
 * POST /api/teams    { name, players? }   saves a new team of yours
 *
 * players are IDs in batting order, at most eleven. Teams are men's IPL teams.
 */
export async function GET(request: Request) {
  return answer(async () => {
    const viewer = await viewerId(request);
    if (!viewer) return NextResponse.json([]);
    const teams = await listTeams(viewer);
    const players = await findPlayers([...new Set(teams.flatMap((t) => t.players))]);
    return NextResponse.json(
      teams.map((t) => ({
        ...t,
        // a later data load could drop an ID that was saved
        names: t.players.map((id) => players.get(id)?.unique_name ?? 'Unknown player'),
      })),
    );
  }, 'could not read the teams');
}

export async function POST(request: Request) {
  return answer(async () => {
    // who is asking comes first: nothing is looked up for someone who may not save
    const owner = await changer(request);
    const draft = await checkedDraft(await readBody(request));
    return NextResponse.json(await createTeam(draft, owner), { status: 201 });
  }, 'could not save the team');
}
