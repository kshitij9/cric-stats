import { NextResponse } from 'next/server';
import { removeFriend } from '@/lib/friend-store';
import { answer, changer } from '@/lib/team-api';

/** DELETE /api/friends/{id}    ends a friendship of yours */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return answer(async () => {
    await removeFriend(await changer(request), id.slice(0, 100));
    return new NextResponse(null, { status: 204 });
  }, 'could not remove that friend');
}
