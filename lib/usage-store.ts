import { createHash, randomBytes } from 'node:crypto';
import { appDb } from '@/lib/app-db';
import type { Period, Source, UsageSummary } from '@/lib/usage';

/**
 * Counting visits, and reading the counts back (db/app/004-usage.sql).
 *
 * To count a visitor once a day, a code is made from their network address and
 * browser with a random key. The key and the codes are held in this module only,
 * and are thrown away when the day ends or the app restarts. So no address is
 * kept, nobody can be followed from one day to the next, and someone who comes
 * back after a restart is counted again that day.
 */

const MOST_SEEN = 50_000; // far beyond real use: a flood adds no more visitors

let today = { day: '', key: randomBytes(32), seen: new Set<string>() };

const dayOf = (now: Date) => now.toISOString().slice(0, 10); // UTC

export type Visit = {
  screen: string;
  address: string;
  agent: string;
  source: 'internet' | 'home';
  device: 'phone' | 'computer';
};

export async function record({ screen, address, agent, source, device }: Visit, now = new Date()) {
  const db = appDb();
  if (!db) return;
  const day = dayOf(now);
  if (today.day !== day) today = { day, key: randomBytes(32), seen: new Set() };
  const { key, seen } = today;
  const code = createHash('sha256')
    .update(key)
    .update(JSON.stringify([source, address, agent]))
    .digest('base64');
  const first = !seen.has(code) && seen.size < MOST_SEEN;
  if (first) seen.add(code);
  try {
    await db.query(
      `WITH viewed AS (
         INSERT INTO usage_views AS u (day, screen, source, device, views)
         VALUES ($1, $2, $3, $4, 1)
         ON CONFLICT (day, screen, source, device) DO UPDATE SET views = u.views + 1
       )
       INSERT INTO usage_visitors AS u (day, source, device, visitors)
       SELECT $1::date, $3::text, $4::text, 1 WHERE $5::boolean
       ON CONFLICT (day, source, device) DO UPDATE SET visitors = u.visitors + 1`,
      [day, screen, source, device, first],
    );
  } catch (err) {
    if (first) seen.delete(code); // not counted after all
    throw err;
  }
}

export async function summary(
  days: Period,
  source: Source,
  now = new Date(),
): Promise<UsageSummary> {
  const db = appDb()!;
  // $1 the last day, $2 how many days, $3 the source asked for
  const values = [dayOf(now), days, source];
  const chosen = `day > $1::date - $2::int AND day <= $1::date AND $3 IN ('all', source)`;
  const [since, daily, screens, devices, current] = await Promise.all([
    db.query(`SELECT to_char(min(day), 'YYYY-MM-DD') AS since FROM usage_views`),
    db.query(
      `SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
              coalesce(p.visitors, 0)::int AS visitors,
              coalesce(v.views, 0)::int AS views
         FROM (SELECT $1::date - n AS day FROM generate_series(0, $2::int - 1) AS n) d
         LEFT JOIN (SELECT day, sum(visitors) AS visitors FROM usage_visitors
                     WHERE ${chosen} GROUP BY day) p USING (day)
         LEFT JOIN (SELECT day, sum(views) AS views FROM usage_views
                     WHERE ${chosen} GROUP BY day) v USING (day)
        ORDER BY d.day`,
      values,
    ),
    db.query(
      `SELECT screen, sum(views)::int AS views FROM usage_views
        WHERE ${chosen} GROUP BY screen ORDER BY views DESC, screen`,
      values,
    ),
    db.query(
      `SELECT device, sum(visitors)::int AS visitors FROM usage_visitors
        WHERE ${chosen} GROUP BY device`,
      values,
    ),
    db.query(
      `SELECT (SELECT count(*) FROM "user")::int AS accounts,
              (SELECT count(*) FROM teams WHERE owner_id IS NOT NULL)::int AS teams,
              (SELECT count(*) FROM friendships)::int AS friendships`,
    ),
  ]);
  const by = (device: string) =>
    devices.rows.find((row) => row.device === device)?.visitors ?? 0;
  return {
    since: since.rows[0].since,
    daily: daily.rows,
    screens: screens.rows,
    devices: { phone: by('phone'), computer: by('computer') },
    now: current.rows[0],
  };
}
