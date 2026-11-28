import { NextResponse } from 'next/server';
import { chosenSides } from '@/lib/chosen-sides';
import { faceOff } from '@/lib/faceoff';
import { findGround } from '@/lib/ground';
import { answer, refuse } from '@/lib/team-api';

/**
 * GET /api/matchup/faceoff?a=<side>&b=<side>&venue=<venue ID, optional>
 *                         &seasons=<recent|all>
 *
 * Each side's batting and bowling by phase, at every ground and at the one
 * given. Sides are named as for /api/matchup; what is counted is described in
 * lib/faceoff.ts. No prediction.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const seasons = params.get('seasons') ?? 'recent';
  if (seasons !== 'recent' && seasons !== 'all') {
    return refuse(400, 'seasons must be recent or all');
  }
  const venueId = (params.get('venue') ?? '').slice(0, 120);
  return answer(async () => {
    const sides = await chosenSides(request);
    const venue = venueId ? await findGround(venueId) : null;
    if (venueId && !venue) return refuse(404, 'no IPL ground with that ID');
    return NextResponse.json(await faceOff(sides, venue, seasons));
  }, 'could not compare the teams');
}
