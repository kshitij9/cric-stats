import type { Pool } from 'pg';
import { appDb } from '@/lib/app-db';
import { MAX_TEAMS, type Team, type TeamDraft } from '@/lib/teams';

/**
 * Saved teams. Each is one person's, and every function here takes who is
 * asking: the rule of who may see or change a team is part of its query, so that
 * no address can forget it. Which players exist is checked by the caller
 * (lib/squad.ts).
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

// not owner_id: pages have no use for it
const COLUMNS = `team_id, name, competition, gender, players, version, updated_at`;

/** The same for a team that is not there and one that is somebody else's. */
export const NO_TEAM = 'there is no such team';

const NOT_SET_UP = 'saving teams is not set up on this server';

type Row = Omit<Team, 'updated_at'> & { updated_at: Date };
const team = (r: Row): Team => ({ ...r, updated_at: r.updated_at.toISOString() });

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

async function run<T>(work: (db: Pool) => Promise<T>): Promise<T> {
  try {
    return await work(database());
  } catch (err) {
    throw explain(err);
  }
}

export const listTeams = (viewer: string) =>
  run(async (db) => {
    const { rows } = await db.query<Row>(
      `SELECT ${COLUMNS} FROM teams WHERE owner_id = $1 AND competition = 'ipl'
        ORDER BY lower(name), team_id`,
      [viewer],
    );
    return rows.map(team);
  });

/** A team the person asking may see. Someone not signed in may see none. */
export const getTeam = async (id: number, viewer: string | null) => {
  if (!viewer) throw new TeamError(404, NO_TEAM);
  return run(async (db) => {
    const { rows } = await db.query<Row>(
      `SELECT ${COLUMNS} FROM teams WHERE team_id = $1 AND owner_id = $2`,
      [id, viewer],
    );
    if (!rows[0]) throw new TeamError(404, NO_TEAM);
    return team(rows[0]);
  });
};

export const createTeam = ({ name, players }: TeamDraft, owner: string) =>
  run(async (db) => {
    const client = await db.connect();
    let failed = true;
    try {
      await client.query('BEGIN');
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
        `INSERT INTO teams (name, competition, gender, players, owner_id)
         VALUES ($1, 'ipl', 'male', $2, $3) RETURNING ${COLUMNS}`,
        [name, players, owner],
      );
      await client.query('COMMIT');
      failed = false;
      return team(rows[0]);
    } finally {
      // a connection left in a failed transaction is thrown away
      client.release(failed);
    }
  });

const changedElsewhere = 'this team was changed somewhere else; reload it and try again';

/** Replaces a team, provided it is still at the version the change began from. */
export const updateTeam = (
  id: number,
  version: number,
  { name, players }: TeamDraft,
  owner: string,
) =>
  run(async (db) => {
    const { rows } = await db.query<Row>(
      `UPDATE teams SET name = $4, players = $5, version = version + 1, updated_at = now()
        WHERE team_id = $1 AND version = $2 AND owner_id = $3 RETURNING ${COLUMNS}`,
      [id, version, owner, name, players],
    );
    if (rows[0]) return team(rows[0]);
    await getTeam(id, owner); // 404 if it has gone, or is not theirs
    throw new TeamError(409, changedElsewhere);
  });

export const deleteTeam = (id: number, version: number, owner: string) =>
  run(async (db) => {
    const { rowCount } = await db.query(
      `DELETE FROM teams WHERE team_id = $1 AND version = $2 AND owner_id = $3`,
      [id, version, owner],
    );
    if (rowCount) return;
    await getTeam(id, owner);
    throw new TeamError(409, changedElsewhere);
  });
