import { NextResponse } from 'next/server';
import { lookAtInvite } from '@/lib/friend-store';
import { answer, changer, readBody } from '@/lib/team-api';

/**
 * POST /api/invites/look   { token }    who an invitation is from
 *
 * It changes nothing. It is a POST so that the token is not in an address, where
 * logs would keep it.
 */
export async function POST(request: Request) {
  return answer(async () => {
    const viewer = await changer(request);
    const { token } = await readBody(request, 'invitation');
    return NextResponse.json(await lookAtInvite(token, viewer));
  }, 'could not read the invitation');
}
