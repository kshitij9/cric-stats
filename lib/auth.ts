import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import type { Pool } from 'pg';
import { startingName, type Account } from '@/lib/accounts';
import { appDb } from '@/lib/app-db';

/**
 * Sign-in with Google (Better Auth). Accounts and sessions are kept with the
 * saved teams (db/app/002-accounts.sql). Only the name, the email address and
 * Google's ID for the person are stored: no picture, no Google tokens, and no
 * network address or browser with a session.
 *
 * It needs APP_URL, AUTH_SECRET, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, and
 * the teams database. Without them the app runs with sign-in switched off.
 */

const DAY = 60 * 60 * 24; // seconds
const MIN_SECRET = 32; // characters

type Settings = {
  origin: string;
  secret: string;
  clientId: string;
  clientSecret: string;
  database: Pool;
};

function settings(): Settings | null {
  const { APP_URL, AUTH_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  const database = appDb();
  if (!APP_URL || !AUTH_SECRET || !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !database) {
    return null;
  }
  if (AUTH_SECRET.length < MIN_SECRET) {
    console.error(`sign-in is off: AUTH_SECRET needs at least ${MIN_SECRET} characters`);
    return null;
  }
  let url: URL;
  try {
    url = new URL(APP_URL);
  } catch {
    console.error('sign-in is off: APP_URL is not an address');
    return null;
  }
  return {
    origin: url.origin,
    secret: AUTH_SECRET,
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    database,
  };
}

const NO_TOKENS = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
};

function create({ origin, secret, clientId, clientSecret, database }: Settings) {
  return betterAuth({
    appName: 'CricIntell',
    baseURL: origin,
    secret,
    database,
    socialProviders: {
      google: {
        clientId,
        clientSecret,
        prompt: 'select_account',
        includeGrantedScopes: false,
      },
    },
    session: { expiresIn: 30 * DAY, updateAge: DAY },
    // the app never calls Google for anyone, so nothing of theirs is kept for it
    account: { updateAccountOnSignIn: false },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, name: startingName(user.name), image: null },
          }),
        },
      },
      account: {
        create: { before: async (account) => ({ data: { ...account, ...NO_TOKENS } }) },
        update: { before: async (account) => ({ data: { ...account, ...NO_TOKENS } }) },
      },
      session: {
        create: {
          before: async (session) => ({
            data: { ...session, ipAddress: null, userAgent: null },
          }),
        },
      },
    },
    // a sign-in that fails ends on the account page, which says so
    onAPIError: { errorURL: `${origin}/account` },
    advanced: {
      cookiePrefix: 'cricintell',
      // set by Cloudflare, for limiting repeated attempts
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    telemetry: { enabled: false },
    plugins: [nextCookies()], // must stay last
  });
}

let made: { auth: ReturnType<typeof create>; origin: string } | null = null;

/** null where sign-in is not set up. Made on first use, so the app builds without. */
export function signIn() {
  if (!made) {
    const found = settings();
    if (found) made = { auth: create(found), origin: found.origin };
  }
  return made;
}

/**
 * Whether a change was asked for by a page of this app: a page of another site
 * cannot make a browser claim to be from here.
 */
export const fromApp = (request: Request) => {
  const set = signIn();
  return !!set && request.headers.get('origin') === set.origin;
};

/** Who a request comes from, or null if from nobody signed in. */
export async function currentUser(request: Request): Promise<Account | null> {
  const session = await signIn()?.auth.api.getSession({ headers: request.headers });
  if (!session) return null;
  const { id, name, email } = session.user;
  return { id, name, email };
}
