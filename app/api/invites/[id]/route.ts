import { NextResponse } from 'next/server';
import { cancelInvite } from '@/lib/friend-store';
import { answer, changer, positive, refuse } from '@/lib/team-api';

/** DELETE /api/invites/{id}    cancels an invitation of yours, so its link stops working */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = positive((await params).id);
  if (!id) return refuse(404, 'there is no such invitation waiting');
  return answer(async () => {
    await cancelInvite(id, await changer(request));
    return new NextResponse(null, { status: 204 });
  }, 'could not cancel the invitation');
}
