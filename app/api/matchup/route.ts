import { NextResponse } from 'next/server';
import { chosenSides } from '@/lib/chosen-sides';
import { findGround } from '@/lib/ground';
import { bothFranchises } from '@/lib/match-sides';
import { matchup } from '@/lib/matchup';
import { publicData } from '@/lib/public-cache';
import { answer, refuse } from '@/lib/team-api';

/**
 * GET /api/matchup?a=<side>&b=<side>&venue=<venue ID, optional>
 *
 * A side is one of your teams, by its number, or "f:<franchise>" for its latest
 * line-up. The two sides' players: their IPL records, their records at the
 * ground if one is given, and who has met whom. No prediction.
 */
async function read(request: Request) {
  const venueId = (new URL(request.url).searchParams.get('venue') ?? '').slice(0, 120);
  return answer(async () => {
    const sides = await chosenSides(request);
    const venue = venueId ? await findGround(venueId) : null;
    if (venueId && !venue) return refuse(404, 'no IPL ground with that ID');
    return NextResponse.json(await matchup(sides, venue));
  }, 'could not match the teams up');
}

// two franchises are answered alike to everyone; a saved team only to its owner
const shared = publicData(['a', 'b', 'venue'], read);

export function GET(request: Request) {
  return bothFranchises(new URL(request.url).searchParams) ? shared(request, null) : read(request);
}
