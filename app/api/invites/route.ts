import { NextResponse } from 'next/server';
import { createInvite, listInvites } from '@/lib/friend-store';
import { answer, changer, reader } from '@/lib/team-api';

/**
 * GET  /api/invites    your invitations still waiting to be accepted
 * POST /api/invites    makes one, good once; its token is given only here
 */
export async function GET(request: Request) {
  return answer(
    async () => NextResponse.json(await listInvites(await reader(request))),
    'could not read your invitations',
  );
}

export async function POST(request: Request) {
  return answer(
    async () =>
      NextResponse.json(await createInvite(await changer(request)), { status: 201 }),
    'could not make an invitation',
  );
}
