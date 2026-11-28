import { NextResponse } from 'next/server';
import { acceptInvite } from '@/lib/friend-store';
import { answer, changer, readBody } from '@/lib/team-api';

/** POST /api/invites/accept   { token }    makes you the sender's friend */
export async function POST(request: Request) {
  return answer(async () => {
    const viewer = await changer(request);
    const { token } = await readBody(request, 'invitation');
    return NextResponse.json(await acceptInvite(token, viewer));
  }, 'could not accept the invitation');
}
