import { createHash, randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  INVITE_DAYS,
  INVITE_TOKEN,
  MAX_FRIENDS,
  MAX_INVITES,
  type Friend,
  type Invitation,
  type Invite,
  type NewInvite,
} from '@/lib/friends';
import { run, TeamError, transaction } from '@/lib/team-store';

/**
 * Friends and invitations. As with teams, every function takes who is asking,
 * and each query reaches only what is theirs.
 */

const NOT_VALID = 'this invitation link is not valid; ask for a new one';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

type InviteRow = { invite_id: number; created_at: Date; expires_at: Date };
const invite = (r: InviteRow): Invite => ({
  invite_id: r.invite_id,
  created_at: r.created_at.toISOString(),
  expires_at: r.expires_at.toISOString(),
});

export const listFriends = (viewer: string) =>
  run(async (db) => {
    const { rows } = await db.query<{ id: string; name: string; since: Date }>(
      `SELECT u.id, u.name, f.created_at AS since
         FROM friendships f
         JOIN "user" u
           ON u.id = CASE WHEN f.user_low = $1 THEN f.user_high ELSE f.user_low END
        WHERE f.user_low = $1 OR f.user_high = $1
        ORDER BY lower(u.name), u.id`,
      [viewer],
    );
    return rows.map((r): Friend => ({ id: r.id, name: r.name, since: r.since.toISOString() }));
  });

/** Ends a friendship, from either side. What each could see of the other goes at once. */
export const removeFriend = (viewer: string, other: string) =>
  run(async (db) => {
    const { rowCount } = await db.query(
      `DELETE FROM friendships
        WHERE user_low = LEAST($1::text, $2::text) AND user_high = GREATEST($1::text, $2::text)`,
      [viewer, other],
    );
    if (!rowCount) throw new TeamError(404, 'you have no such friend');
  });

export const listInvites = (viewer: string) =>
  run(async (db) => {
    const { rows } = await db.query<InviteRow>(
      `SELECT invite_id, created_at, expires_at FROM invites
        WHERE sender_id = $1 AND used_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC, invite_id DESC`,
      [viewer],
    );
    return rows.map(invite);
  });

export const createInvite = (sender: string) =>
  transaction(async (client): Promise<NewInvite> => {
    // one at a time for each person, so the limit cannot be passed
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('invites'), hashtext($1))`, [sender]);
    await client.query(
      `DELETE FROM invites WHERE sender_id = $1 AND used_at IS NULL AND expires_at <= now()`,
      [sender],
    );
    const { rows: held } = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM invites WHERE sender_id = $1 AND used_at IS NULL`,
      [sender],
    );
    if (held[0].n >= MAX_INVITES) {
      throw new TeamError(
        409,
        `${MAX_INVITES} invitations are waiting to be accepted; cancel one first`,
      );
    }
    const token = randomBytes(32).toString('base64url');
    const { rows } = await client.query<InviteRow>(
      `INSERT INTO invites (token_hash, sender_id, expires_at)
       VALUES ($1, $2, now() + make_interval(days => $3))
       RETURNING invite_id, created_at, expires_at`,
      [hash(token), sender, INVITE_DAYS],
    );
    return { ...invite(rows[0]), token };
  });

export const cancelInvite = (id: number, sender: string) =>
  run(async (db) => {
    const { rowCount } = await db.query(
      `DELETE FROM invites WHERE invite_id = $1 AND sender_id = $2 AND used_at IS NULL`,
      [id, sender],
    );
    if (!rowCount) throw new TeamError(404, 'there is no such invitation waiting');
  });

type Found = {
  invite_id: number;
  sender_id: string;
  from: string;
  used: boolean;
  used_by_viewer: boolean;
  expired: boolean;
  already_friends: boolean;
};

/**
 * The invitation a token names, if the person holding it can still use it. With
 * `lock`, it is held until the transaction ends.
 */
async function usable(
  client: Pick<PoolClient, 'query'>,
  token: unknown,
  viewer: string,
  lock = false,
): Promise<Found> {
  if (typeof token !== 'string' || !INVITE_TOKEN.test(token)) throw new TeamError(404, NOT_VALID);
  const { rows } = await client.query<Found>(
    `SELECT i.invite_id, i.sender_id, u.name AS "from",
            i.used_at IS NOT NULL AS used,
            i.used_by IS NOT DISTINCT FROM $2 AS used_by_viewer,
            i.expires_at <= now() AS expired,
            EXISTS (SELECT 1 FROM friendships f
                     WHERE f.user_low = LEAST(i.sender_id, $2)
                       AND f.user_high = GREATEST(i.sender_id, $2)) AS already_friends
       FROM invites i JOIN "user" u ON u.id = i.sender_id
      WHERE i.token_hash = $1 ${lock ? 'FOR UPDATE OF i' : ''}`,
    [hash(token), viewer],
  );
  const found = rows[0];
  if (!found) throw new TeamError(404, NOT_VALID);
  if (found.sender_id === viewer) {
    throw new TeamError(409, 'this is your own invitation; send the link to a friend');
  }
  // pressed twice, or opened again: it has already done what it was for
  if (found.used && found.used_by_viewer && found.already_friends) return found;
  if (found.used) throw new TeamError(410, 'this invitation has already been used');
  if (found.expired) throw new TeamError(410, 'this invitation has expired; ask for a new one');
  return found;
}

/** Who an invitation is from. Looking changes nothing. */
export const lookAtInvite = (token: unknown, viewer: string) =>
  run(async (db): Promise<Invitation> => {
    const { from, already_friends } = await usable(db, token, viewer);
    return { from, already_friends };
  });

export const acceptInvite = (token: unknown, viewer: string) =>
  transaction(async (client): Promise<Invitation> => {
    // one acceptance at a time, so that nobody can pass the limit of friends
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('friends'), 0)`);
    const found = await usable(client, token, viewer, true);
    // friends already: the link is left for whoever it was meant for
    if (found.already_friends) return { from: found.from, already_friends: true };

    const { rows } = await client.query<{ mine: number; theirs: number }>(
      `SELECT count(*) FILTER (WHERE $1 IN (user_low, user_high))::int AS mine,
              count(*) FILTER (WHERE $2 IN (user_low, user_high))::int AS theirs
         FROM friendships WHERE $1 IN (user_low, user_high) OR $2 IN (user_low, user_high)`,
      [viewer, found.sender_id],
    );
    if (rows[0].mine >= MAX_FRIENDS) {
      throw new TeamError(409, `you have ${MAX_FRIENDS} friends, which is the most there is room for`);
    }
    if (rows[0].theirs >= MAX_FRIENDS) {
      throw new TeamError(409, `${found.from} has no room for more friends`);
    }
    await client.query(
      `INSERT INTO friendships (user_low, user_high)
       VALUES (LEAST($1::text, $2::text), GREATEST($1::text, $2::text))`,
      [viewer, found.sender_id],
    );
    await client.query(`UPDATE invites SET used_at = now(), used_by = $2 WHERE invite_id = $1`, [
      found.invite_id,
      viewer,
    ]);
    return { from: found.from, already_friends: false };
  });
