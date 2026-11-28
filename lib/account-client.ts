import { send } from '@/lib/team-client';

/** Signing in and out from a page. */

/** Leaves for Google, to come back to the page being shown. */
export async function startSignIn() {
  try {
    const { url } = await send<{ url: string }>('POST', '/api/auth/sign-in/social', {
      callbackURL: window.location.pathname + window.location.search,
    });
    window.location.assign(url);
  } catch {
    throw new Error('could not start signing in; wait a moment and try again');
  }
}

export async function signOut() {
  try {
    await send('POST', '/api/auth/sign-out', {});
  } catch {
    throw new Error('could not sign out; try again');
  }
  // loaded afresh on purpose, so that nothing of the account stays on screen
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign('/');
}
