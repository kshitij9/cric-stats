import { NextResponse } from 'next/server';
import { signIn } from '@/lib/auth';

/**
 * POST /api/auth/sign-in/social     { callbackURL? }   where to go to sign in
 * GET  /api/auth/callback/google    where Google sends people back
 * POST /api/auth/sign-out           {}
 *
 * The library offers many more addresses. Only these are let through.
 */

const NOT_FOUND = () => NextResponse.json({ error: 'not found' }, { status: 404 });
const MAX_BODY = 2048; // characters

/** A path within the app, else the front page. */
const ownPath = (value: unknown) =>
  typeof value === 'string' && /^\/(?![/\\])[^\\\p{Cc}]*$/u.test(value) ? value : '/';

/**
 * The same request, asking for nothing but a Google sign-in: whatever else was
 * sent, such as further permissions, is left out.
 */
async function onlySignIn(request: Request) {
  const text = await request.text();
  let callbackURL = '/';
  if (text.length <= MAX_BODY) {
    try {
      callbackURL = ownPath(JSON.parse(text)?.callbackURL);
    } catch {
      // the front page will do
    }
  }
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  return new Request(request.url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ provider: 'google', callbackURL, errorCallbackURL: '/account' }),
  });
}

async function handle(request: Request) {
  const path = new URL(request.url).pathname;
  const allowed =
    request.method === 'GET'
      ? path === '/api/auth/callback/google'
      : path === '/api/auth/sign-in/social' || path === '/api/auth/sign-out';
  if (!allowed) return NOT_FOUND();
  try {
    const set = signIn();
    if (!set) {
      return NextResponse.json({ error: 'sign-in is not set up on this server' }, { status: 503 });
    }
    // a page of another site cannot make this browser claim to be from here
    if (request.method === 'POST' && request.headers.get('origin') !== set.origin) {
      return NextResponse.json(
        { error: 'that can only be done from the app itself' },
        { status: 403 },
      );
    }
    return await set.auth.handler(
      path === '/api/auth/sign-in/social' ? await onlySignIn(request) : request,
    );
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'could not sign in' }, { status: 500 });
  }
}

export { handle as GET, handle as POST };
