import { NextResponse } from 'next/server';
import { currentGrounds } from '@/lib/ground';
import { answer } from '@/lib/team-api';
import { publicData } from '@/lib/public-cache';

// asked of the database each time: a load can change the answer
export const dynamic = 'force-dynamic';

/** GET /api/matchup/grounds   the IPL grounds of the latest season */
async function read() {
  return answer(
    async () => NextResponse.json(await currentGrounds()),
    'could not read the grounds',
  );
}

export const GET = publicData([], read);
