import { NextResponse } from 'next/server';
import { currentUser, fromApp, signIn } from '@/lib/auth';
import { findIplPlayers } from '@/lib/squad';
import { TeamError } from '@/lib/team-store';
import { parseDraft, type TeamDraft } from '@/lib/teams';

/** What the team, friend and invitation addresses share. */

const MAX_BODY = 4096; // characters; a full team is a few hundred

// what these addresses say depends on who asks, so nothing may keep it for others
const PRIVATE = 'private, no-store';

export const refuse = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { 'cache-control': PRIVATE } });

/** Runs a handler, turning what goes wrong into an answer. */
export async function answer(work: () => Promise<Response>, failure: string): Promise<Response> {
  try {
    const response = await work();
    response.headers.set('cache-control', PRIVATE);
    return response;
  } catch (err) {
    if (err instanceof TeamError) return refuse(err.status, err.message);
    console.error(err);
    return refuse(500, failure);
  }
}

/** Who is asking, or null. Where sign-in is off, nobody is signed in. */
export const viewerId = async (request: Request) => (await currentUser(request))?.id ?? null;

/** Who is asking to see what only someone signed in has. */
export async function reader(request: Request): Promise<string> {
  const id = await viewerId(request);
  if (!id) throw new TeamError(401, 'sign in first');
  return id;
}

/** The person making a change, which must come from a page of this app. */
export async function changer(request: Request): Promise<string> {
  if (!signIn()) {
    throw new TeamError(503, 'teams are switched off: sign-in is not set up on this server');
  }
  if (!fromApp(request)) throw new TeamError(403, 'that can only be done from the app itself');
  const id = await viewerId(request);
  if (!id) throw new TeamError(401, 'sign in first');
  return id;
}

/** The body of a change, which must be declared as JSON. */
export async function readBody(
  request: Request,
  what = 'team',
): Promise<Record<string, unknown>> {
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') {
    throw new TeamError(415, `send the ${what} as application/json`);
  }
  const text = await request.text();
  if (text.length > MAX_BODY) throw new TeamError(413, `that is too much to be a ${what}`);
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch {
    // refused below
  }
  throw new TeamError(400, `the ${what} could not be read`);
}

/** A draft that meets the rules, with only players who have played in the IPL. */
export async function checkedDraft(body: unknown): Promise<TeamDraft> {
  const draft = parseDraft(body);
  if ('error' in draft) throw new TeamError(400, draft.error);
  const found = await findIplPlayers(draft.players);
  const unknown = draft.players.filter((id) => !found.has(id));
  if (unknown.length) throw new TeamError(400, `no IPL player with ID ${unknown.join(', ')}`);
  return draft;
}

/** A whole number from 1 that fits a Postgres integer, else null. */
export const positive = (value: unknown) => {
  const text = String(value ?? '');
  return /^[1-9]\d{0,8}$/.test(text) ? Number(text) : null;
};
