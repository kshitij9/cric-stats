import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { isOwner } from '@/lib/owner';
import { answer, refuse } from '@/lib/team-api';
import { PERIODS, SOURCES } from '@/lib/usage';
import { summary } from '@/lib/usage-store';

/**
 * GET /api/usage?days=30&source=all  how much the app is used
 *
 * For who runs the app only. To anyone else it is not there.
 */
export async function GET(request: Request) {
  return answer(async () => {
    if (!isOwner(await currentUser(request))) return refuse(404, 'not found');
    const asked = new URL(request.url).searchParams;
    const days = PERIODS.find((d) => String(d) === (asked.get('days') ?? '30'));
    const source = SOURCES.find((s) => s === (asked.get('source') ?? 'all'));
    if (!days || !source) return refuse(400, 'unknown period or source');
    return NextResponse.json(await summary(days, source));
  }, 'could not read the usage counts');
}
