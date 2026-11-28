import type { Pool, PoolClient } from 'pg';
import { appDb } from '@/lib/app-db';
import { MAX_TEAMS, type Team, type TeamDraft } from '@/lib/teams';

/**
 * Saved teams. Each is one person's, and every function here takes who is
 * asking: the rule of who may see or change a team is part of its query, so that
 * no address can forget it. Its owner may see and change it. The owner's friends
 * may see it, unless it is set to private, and nobody else may. Which players
 * exist is checked by the caller (lib/squad.ts).
 */

/** Something the person asking can be told, with the status to answer with. */
export class TeamError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const COLUMNS = `team_id, name, competition, gender, players, version, updated_at, visibility`;

/**
 * Teams as the person in $1 sees them: whose each is, unless it is theirs.
 * `t` is the team and `u` its owner, so a team of nobody's is never found.
 */
const SEEN = `
  SELECT t.team_id, t.name, t.competition, t.gender, t.players, t.version, t.updated_at,
         t.visibility,
         CASE WHEN u.id <> $1 THEN u.id END AS owner_id,
         CASE WHEN u.id <> $1 THEN u.name END AS owner_name
    FROM teams t JOIN "user" u ON u.id = t.owner_id
   WHERE (t.owner_id = $1
          OR (t.visibility = 'friends' AND EXISTS (
                SELECT 1 FROM friendships f
                 WHERE f.user_low = LEAST(t.owner_id, $1)
                   AND f.user_high = GREATEST(t.owner_id, $1))))`;

/** The same for a team that is not there and one that is somebody else's. */
export const NO_TEAM = 'there is no such team';

const NOT_SET_UP = 'saving teams is not set up on this server';

type Row = Omit<Team, 'updated_at' | 'owner'> & { updated_at: Date };
type SeenRow = Row & { owner_id: string | null; owner_name: string | null };

// one of the viewer's own, as a change to it gives it back
const own = (r: Row): Team => ({ ...r, updated_at: r.updated_at.toISOString() });
const seen = ({ owner_id, owner_name, ...r }: SeenRow): Team =>
  owner_id === null ? own(r) : { ...own(r), owner: { id: owner_id, name: owner_name! } };

function database(): Pool {
  const db = appDb();
  if (!db) throw new TeamError(503, NOT_SET_UP);
  return db;
}

/** Turns what Postgres reports into something worth telling. */
function explain(err: unknown): unknown {
  const code = (err as { code?: string }).code;
  if (code === '23505') return new TeamError(409, 'you already have a team with that name');
  // the account was deleted while this was on its way
  if (code === '23503') return new TeamError(401, 'sign in first');
  // no such database, table or column: db/app/setup.sh has not been run
  if (code === '3D000' || code === '42P01' || code === '42703') {
    return new TeamError(503, NOT_SET_UP);
  }
  return err;
}

export async function run<T>(work: (db: Pool) => Promise<T>): Promise<T> {
  try {
    return await work(database());
  } catch (err) {
    throw explain(err);
  }
}

/** Work that is kept whole or not at all. */
export const transaction = <T>(work: (client: PoolClient) => Promise<T>) =>
  run(async (db) => {
    const client = await db.connect();
    let failed = true;
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      failed = false;
      return result;
    } finally {
      // a connection left in a failed transaction is thrown away
      client.release(failed);
    }
  });

/** Your own teams, then those your friends let you see, friend by friend. */
export const listTeams = (viewer: string) =>
  run(async (db) => {
    const { rows } = await db.query<SeenRow>(
      `${SEEN} AND t.competition = 'ipl'
        ORDER BY t.owner_id <> $1, lower(u.name), u.id, lower(t.name), t.team_id`,
      [viewer],
    );
    return rows.map(seen);
  });

/** A team the person asking may see. Someone not signed in may see none. */
export const getTeam = async (id: number, viewer: string | null) => {
  if (!viewer) throw new TeamError(404, NO_TEAM);
  return run(async (db) => {
    const { rows } = await db.query<SeenRow>(`${SEEN} AND t.team_id = $2`, [viewer, id]);
    if (!rows[0]) throw new TeamError(404, NO_TEAM);
    return seen(rows[0]);
  });
};

export const createTeam = ({ name, players, visibility }: TeamDraft, owner: string) =>
  transaction(async (client) => {
    // one creation at a time for each person, so the limit cannot be passed
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('teams'), hashtext($1))`, [owner]);
    const { rows: held } = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM teams WHERE owner_id = $1`,
      [owner],
    );
    if (held[0].n >= MAX_TEAMS) {
      throw new TeamError(409, `there is room for ${MAX_TEAMS} teams; delete one first`);
    }
    const { rows } = await client.query<Row>(
      `INSERT INTO teams (name, competition, gender, players, owner_id, visibility)
       VALUES ($1, 'ipl', 'male', $2, $3, $4) RETURNING ${COLUMNS}`,
      [name, players, owner, visibility ?? 'friends'],
    );
    return own(rows[0]);
  });

const changedElsewhere = 'this team was changed somewhere else; reload it and try again';

/** Why a change found nothing to change. */
async function unchanged(id: number, owner: string): Promise<never> {
  // 404 if it has gone, or is not theirs to see
  const found = await getTeam(id, owner);
  if (found.owner) throw new TeamError(403, 'only its owner can change this team');
  throw new TeamError(409, changedElsewhere);
}

/**
 * Replaces a team, provided it is still at the version the change began from.
 * Who may see it stays as it was unless the change says.
 */
export const updateTeam = (
  id: number,
  version: number,
  { name, players, visibility }: TeamDraft,
  owner: string,
) =>
  run(async (db) => {
    const { rows } = await db.query<Row>(
      `UPDATE teams SET name = $4, players = $5, visibility = COALESCE($6, visibility),
              version = version + 1, updated_at = now()
        WHERE team_id = $1 AND version = $2 AND owner_id = $3 RETURNING ${COLUMNS}`,
      [id, version, owner, name, players, visibility ?? null],
    );
    return rows[0] ? own(rows[0]) : unchanged(id, owner);
  });

export const deleteTeam = (id: number, version: number, owner: string) =>
  run(async (db) => {
    const { rowCount } = await db.query(
      `DELETE FROM teams WHERE team_id = $1 AND version = $2 AND owner_id = $3`,
      [id, version, owner],
    );
    if (!rowCount) await unchanged(id, owner);
  });
