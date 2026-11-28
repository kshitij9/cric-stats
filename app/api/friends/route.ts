import { NextResponse } from 'next/server';
import { listFriends } from '@/lib/friend-store';
import { answer, reader } from '@/lib/team-api';

/** GET /api/friends    your friends: their names, never their addresses */
export async function GET(request: Request) {
  return answer(
    async () => NextResponse.json(await listFriends(await reader(request))),
    'could not read your friends',
  );
}
