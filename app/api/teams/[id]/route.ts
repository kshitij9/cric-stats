import { NextResponse } from 'next/server';
import { answer, changer, checkedDraft, positive, readBody, refuse, viewerId } from '@/lib/team-api';
import { deleteTeam, getTeam, NO_TEAM, updateTeam } from '@/lib/team-store';

/**
 * GET    /api/teams/{id}
 * PUT    /api/teams/{id}              { name, players, version }
 * DELETE /api/teams/{id}?version=
 *
 * Only a team's owner can read or change it; to anyone else it is not there
 * (404). version is the one last read. A team changed since then is left alone
 * (409).
 */

type Context = { params: Promise<{ id: string }> };

const NO_VERSION = 'version must be given';

export async function GET(request: Request, { params }: Context) {
  const id = positive((await params).id);
  if (!id) return refuse(404, NO_TEAM);
  return answer(
    async () => NextResponse.json(await getTeam(id, await viewerId(request))),
    'could not read the team',
  );
}

export async function PUT(request: Request, { params }: Context) {
  const id = positive((await params).id);
  if (!id) return refuse(404, NO_TEAM);
  return answer(async () => {
    const owner = await changer(request);
    const body = await readBody(request);
    const version = positive(body.version);
    if (!version) return refuse(400, NO_VERSION);
    const draft = await checkedDraft(body);
    return NextResponse.json(await updateTeam(id, version, draft, owner));
  }, 'could not save the team');
}

export async function DELETE(request: Request, { params }: Context) {
  const id = positive((await params).id);
  if (!id) return refuse(404, NO_TEAM);
  return answer(async () => {
    const owner = await changer(request);
    const version = positive(new URL(request.url).searchParams.get('version'));
    if (!version) return refuse(400, NO_VERSION);
    await deleteTeam(id, version, owner);
    return new NextResponse(null, { status: 204 });
  }, 'could not delete the team');
}
