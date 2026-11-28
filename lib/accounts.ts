import { tidyName } from '@/lib/names';

/** Accounts: their shape and rules. Safe to import from pages. */

export const PERSON_NAME_LENGTH = 40;

/** The person signed in, as they see themselves. Nobody else is sent the email. */
export type Account = { id: string; name: string; email: string };

export type Me = {
  /** false where sign-in is not set up */
  available: boolean;
  /** The address sign-in works on; elsewhere, pages send people there. */
  signInAt: string | null;
  user: Account | null;
  /** true, and only then sent, for who runs the app (lib/owner.ts) */
  owner?: true;
};

/** The name asked for, or why it cannot be used. */
export function parseName(value: unknown): { name: string } | { error: string } {
  const name = typeof value === 'string' ? tidyName(value) : '';
  if (!name) return { error: 'give a name' };
  if ([...name].length > PERSON_NAME_LENGTH) {
    return { error: `a name can be at most ${PERSON_NAME_LENGTH} characters` };
  }
  return { name };
}

/** A first name for a new account, from whatever Google calls the person. */
export const startingName = (value: unknown) =>
  [...tidyName(typeof value === 'string' ? value : '')]
    .slice(0, PERSON_NAME_LENGTH)
    .join('')
    .trim() || 'Player';
