/** Friends and invitations: their shape and rules. Safe to import from pages. */

export const MAX_FRIENDS = 200; // for one person
export const MAX_INVITES = 10; // waiting to be accepted, for one person
export const INVITE_DAYS = 7;

/** What an invitation link carries: 32 random bytes, written for an address. */
export const INVITE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/**
 * The page an invitation leads to. The token follows a "#", which a browser does
 * not send, so it stays out of server logs and a messenger fetching the link for
 * a preview learns nothing.
 */
export const invitePath = (token: string) => `/invite#${token}`;

/** A friend, as shown to the person they are a friend of: never an email address. */
export type Friend = { id: string; name: string; since: string };

/** An invitation of yours that nobody has accepted yet. */
export type Invite = { invite_id: number; created_at: string; expires_at: string };

/** A new one. This is the only time its token is given. */
export type NewInvite = Invite & { token: string };

/** What someone holding a link is told before accepting it. */
export type Invitation = { from: string; already_friends: boolean };
