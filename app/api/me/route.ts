import { NextResponse } from 'next/server';
import { parseName, type Account, type Me } from '@/lib/accounts';
import { appDb } from '@/lib/app-db';
import { currentUser, signIn } from '@/lib/auth';

/**
 * GET    /api/me             who is signed in, and whether anyone can be
 * PATCH  /api/me   { name }  changes the name others see
 * DELETE /api/me             deletes the account
 *
 * Changes need a session and must come from a page of this app.
 */

const MAX_BODY = 1024; // characters

const send = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'cache-control': 'private, no-store' } });
const refuse = (status: number, error: string) => send({ error }, status);

/** no such database, or no such table: db/app/setup.sh has not been run */
const notSetUp = (err: unknown) =>
  ['3D000', '42P01'].includes((err as { code?: string }).code ?? '');

export async function GET(request: Request) {
  const off: Me = { available: false, signInAt: null, user: null };
  try {
    const set = signIn();
    if (!set) return send(off);
    const me: Me = { available: true, signInAt: set.origin, user: await currentUser(request) };
    return send(me);
  } catch (err) {
    if (notSetUp(err)) return send(off);
    console.error(err);
    return refuse(500, 'could not check who is signed in');
  }
}

/** Runs a change for the person signed in. */
async function change(
  request: Request,
  failure: string,
  work: (user: Account) => Promise<Response>,
) {
  try {
    const set = signIn();
    if (!set) return refuse(503, 'sign-in is not set up on this server');
    // a page of another site cannot make this browser claim to be from here
    if (request.headers.get('origin') !== set.origin) {
      return refuse(403, 'that can only be done from the app itself');
    }
    const user = await currentUser(request);
    if (!user) return refuse(401, 'sign in first');
    return await work(user);
  } catch (err) {
    console.error(err);
    return refuse(500, failure);
  }
}

export async function PATCH(request: Request) {
  return change(request, 'could not change the name', async (user) => {
    const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (type !== 'application/json') return refuse(415, 'send the name as application/json');
    const text = await request.text();
    if (text.length > MAX_BODY) return refuse(413, 'that is too much to be a name');
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return refuse(400, 'the name could not be read');
    }
    const parsed = parseName((body as { name?: unknown } | null)?.name);
    if ('error' in parsed) return refuse(400, parsed.error);
    await signIn()!.auth.api.updateUser({ body: parsed, headers: request.headers });
    return send({ ...user, ...parsed });
  });
}

export async function DELETE(request: Request) {
  return change(request, 'could not delete the account', async (user) => {
    // sessions and the link to Google go with it
    await appDb()!.query(`DELETE FROM "user" WHERE id = $1`, [user.id]);
    // takes the cookie away
    await signIn()!.auth.api.signOut({ headers: request.headers });
    return new NextResponse(null, { status: 204 });
  });
}
