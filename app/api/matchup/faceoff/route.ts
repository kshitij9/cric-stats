import { NextResponse } from 'next/server';
import { chosenSides } from '@/lib/chosen-sides';
import { faceOff } from '@/lib/faceoff';
import { findGround } from '@/lib/ground';
import { bothFranchises } from '@/lib/match-sides';
import { publicData } from '@/lib/public-cache';
import { answer, refuse } from '@/lib/team-api';

/**
 * GET /api/matchup/faceoff?a=<side>&b=<side>&venue=<venue ID, optional>
 *                         &seasons=<recent|all>
 *
 * Each side's batting and bowling by phase, at every ground and at the one
 * given. Sides are named as for /api/matchup; what is counted is described in
 * lib/faceoff.ts. No prediction.
 */
async function read(request: Request) {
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

// two franchises are answered alike to everyone; a saved team only to its owner
const shared = publicData(['a', 'b', 'venue', 'seasons'], read);

export function GET(request: Request) {
  return bothFranchises(new URL(request.url).searchParams) ? shared(request, null) : read(request);
}
