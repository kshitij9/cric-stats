import type { Account } from '@/lib/accounts';

/**
 * Whether someone is who runs the app: their address is in OWNER_EMAIL (several
 * may be given, with commas). Sign-in is with Google only, which vouches for the
 * address, and the app offers no way to change it. Unset, nobody is.
 */
export function isOwner(user: Account | null): boolean {
  if (!user) return false;
  const owners = (process.env.OWNER_EMAIL ?? '')
    .split(',')
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);
  return owners.includes(user.email.toLowerCase());
}
