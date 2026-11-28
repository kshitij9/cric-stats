# CricIntell: plan for sign-in, own teams and friends

Written 28 November 2026. The suggestions under "To decide" were accepted the
same day.

| Stage | State |
|---|---|
| 1. Sign-in | Released 28 November 2026 |
| 2. Own teams | Released 28 November 2026 |
| 3. Ready for the public | Released 28 November 2026 |
| 4. Friends | Released 28 November 2026 |

Notes from stage 4:

- An invitation's token follows `#` in the link (`/invite#...`), so it is not
  sent in any address: logs do not get it, and a messenger's preview cannot use
  it. The page holds it in the tab while the person signs in. Only its hash is
  kept. Looking at and accepting an invitation are POSTs.
- A friend who tries to change a shared team is told only its owner can (403).
  Everyone else still gets 404.
- Already friends: a further link says so and is not used up. Pressing Accept
  twice is harmless.
- A new team is for friends to see; teams saved before stage 4 become so too. A
  copy of your own private team is private; a copy of a friend's is a new team of
  yours, for your friends to see.
- Waiting invitations can be cancelled.
- `db/app/003-friends.sql` is applied by `setup.sh`. The limited database role
  covers its tables without running `web-role.sh` again.
- To release: back up `cricintell_app`, bring `main` up to date,
  `./db/app/setup.sh --db cricintell_app`, then
  `docker compose up -d --build app`.
- Checks outside the repository: `friends_api.py` 124, `friends_ui.mjs` 97.

Notes from stage 1:

- Better Auth 1.7.28. Only three of its addresses are reachable: start signing
  in, Google's return, and sign out. Name changes and account deletion go through
  `/api/me`.
- Kept: name, email, Google's ID, sessions. Not kept: picture, Google tokens,
  network address and browser.
- The scopes sent to Google are fixed by the server.
- `db/app/002-accounts.sql` matches the library's generator; compare again after
  an upgrade.
- On a phone the header shows an account icon without the name.
- The privacy page gives no way to contact the owner yet.
- Teams are unchanged: still open to everyone until stage 2.

Notes from stage 2:

- A side on Matchup is a team number or `f:<franchise>`; the franchise's line-up
  is read when asked. Two sides of the same name are told apart.
- A visitor, another person and a team of nobody's all get 404, "there is no such
  team". A change without a session is refused (401) before anything is looked up.
- With sign-in off, no team can be read or saved; franchises can still be matched.
- `visibility` is left for stage 4.
- `db/app/claim-teams.sh --db NAME --email ADDRESS` gives the ownerless teams to
  someone who has signed in. It stops if a name clashes with one of theirs.
- `verify_matchup.py` found no differences in 671,731 values. It now needs the
  Cookie header of someone signed in to a scratch app, and asks about franchises
  as such, saving other teams two at a time.

Notes from stage 3:

- Next.js 16.4.6, React 19.3.1, and Node 24 in the image (Node 20 is no longer
  supported). `npm audit` lists nothing in what is shipped.
- Limits for each address (`proxy.ts`, only for requests through Cloudflare): 120
  reads at once and 3 a second after; 30 changes, then one in two seconds; the
  Picks ranking the same as changes. Bodies over 16 KB are refused.
- A search is given up after 30 s, as is a wait for a database connection. With
  200 different rankings at once, 149 were given up; the app stayed well.
- Public answers are kept in memory until a data load, noticed within 30 s.
- `db/app/web-role.sh` makes the app's database role. It reads the match data
  named and changes only the teams database's rows. A database newly made, or put
  in another's place, needs it again; daily loads keep its access (checked).
- The database listens to its own machine unless `POSTGRES_BIND` says otherwise.
- `backup.sh --copy` adds an encrypted copy on a second disk.
- Added beyond the plan: headers that stop other sites framing the app, and the
  unused image service switched off.

## Goal

Anyone can use the app. Making a team needs sign-in. People connect with friends
and compare their teams.

## Who can do what

| Action | Visitor | Signed in |
|---|---|---|
| Player, Compare, Picks, Rivalry | Yes | Yes |
| Matchup between franchises' latest line-ups | Yes | Yes |
| Create, edit, copy, delete own teams | No | Yes |
| See and compare a friend's team | No | Friends only |
| Copy a friend's team (the copy is yours) | No | Friends only |
| Edit or delete someone else's team | No | No |

Matchup needs two saved teams today. Without franchise line-ups as sides,
visitors would lose that screen.

## Decided

| Question | Accepted |
|---|---|
| How to sign in? | Google only: no passwords to keep, no email service needed |
| How to connect? | Invite link sent by any messenger; no searching for people |
| What do friends see? | All your teams, each can be set to "only me" |
| What does "compare" mean? | The existing face-off (past records, no winner). A points table needs fantasy points |
| What do visitors get on Matchup? | Franchises' latest line-ups |

Email and password sign-in would need a mail service for confirming addresses and
resetting passwords. It can be added later.

## Design

### Sign-in

- Better Auth with the existing `pg` library, storing accounts and sessions in
  `cricintell_app`. Check its current release against Next.js 16 first.
- Ask Google for `openid email profile` only.
- A name is shown to friends. It starts as the Google name and can be changed.
  Email addresses are never shown to anyone else.
- Without the sign-in settings the app still runs: teams are switched off and the
  other screens work (as on a deployment with no database).
- New settings in `.env`, never committed: `APP_URL`, `AUTH_SECRET`,
  `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.

Google accepts only HTTPS or `localhost` return addresses. Sign-in will work on
the public address, and on a preview opened as `localhost` (for example through
an SSH port forward), not on a network IP address.

### Tables (`db/app/002-accounts.sql`)

| Table | Holds |
|---|---|
| `user`, `session`, `account`, `verification` | Made to Better Auth's schema |
| `teams` (changed) | Adds `owner_id` (deleted with the user) and `visibility`: `friends` or `private` |
| `friendships` | One row per pair, lower ID first |
| `invites` | Hash of the token, sender, expiry, when and by whom used |

- Team names become unique per owner. Remove the old index from `001-teams.sql`
  too: `setup.sh` re-runs every file, and recreating it would fail once two
  people use the same name.
- `setup.sh` applies all files in order.
- `owner_id` may be empty. Teams without an owner are shown to nobody. After the
  owner's first sign-in, `db/app/claim-teams.sh` gives them the existing teams.
- Limits: 20 teams and 200 friends a person, 10 unused invites. The present limit
  of 100 teams in total goes.

### Access rules

- Checked in `lib/team-store.ts`: every function takes the person asking, and the
  rule is part of the query. A page or proxy check alone is not relied on.
- Someone not allowed to see a team gets 404, the same as for a team that does
  not exist, so numbers cannot be probed.
- Changes need a session, a matching `Origin` and (with a body) a JSON content
  type.
- Answers that depend on who asks are marked `Cache-Control: private, no-store`.
- Removing a friend ends access at once. Copies already made stay.

### Friends

1. "Invite a friend" makes a link, good once, for 7 days.
2. The friend opens it, signs in, sees who sent it and presses Accept.
3. Opening the link changes nothing (messengers fetch links for previews); only
   Accept does.
4. Either side can remove the other.

### Addresses

| Address | Change |
|---|---|
| `/api/auth/*` | New |
| `GET /api/me`, `DELETE /api/me` | New: who is signed in; delete the account |
| `GET /api/teams` | Own and friends' teams, with owner; empty for visitors |
| `POST /api/teams`, `PUT`, `DELETE /api/teams/{id}` | Signed in, owner only |
| `GET /api/teams/{id}` | Owner, or friend if shared |
| `/api/matchup`, `/api/matchup/faceoff` | A side is a team or a franchise line-up |
| `/api/friends`, `/api/invites` | New: list, remove, invite, accept |

### Screens

- Header: "Sign in", or the person's name with Account and Sign out.
- Teams: "Your teams" and "Friends' teams", each friend's team with "Compare with
  mine" and "Copy". Visitors see what signing in gives, and a link to Matchup.
- Matchup: each side chosen from your teams, friends' teams or franchises.
- New: Friends (under Teams), Account (name, delete), Privacy.

## Stages

### 1. Sign-in

`lib/auth.ts`, `app/api/auth/[...all]/route.ts`, `app/api/me/`, header, account
and privacy pages, settings in `docker-compose.yml` and the preview script.

Done when: sign in and out work; with no settings the public screens still work.

### 2. Own teams

Ownership, limits, claim script, franchise sides on Matchup (`lib/teams.ts`,
`lib/team-store.ts`, `lib/team-api.ts`, `lib/matchup.ts`, `lib/faceoff.ts`, the
team and matchup routes and pages).

Done when: a visitor can change nothing; one person cannot read or change
another's team by any address; franchise matchups give the same figures as the
same eleven saved as teams.

### 3. Ready for the public

- Update Next.js and React to current patched releases.
- A time limit on database queries; cache public answers (data changes daily); a
  rate limit in front of `/api/`.
- The app connects to `cricintell_app` as a role limited to those tables.
- The database port is not open to more of the network than needed.
- Backups readable by their owner only, copied to a second disk, and a restore
  tried once. They now hold names and email addresses.

Done when: the load test passes with the limits on, and a restore has worked.

### 4. Friends

Tables, invite and friend addresses, screens, the visibility switch, comparing.

Done when: the checks below pass for owner, friend, stranger and visitor.

## Testing

- Browser and API checks make users and sessions directly in a scratch database,
  signed with a test secret. The app gets no test sign-in.
- Access table: every team address, as owner, friend, stranger, visitor and
  removed friend.
- Invites: expired, used, own, twice at once.
- `verify_matchup.py` saves temporary teams, so it needs a session; so do the
  team and matchup checks kept outside the repository.
- Google sign-in itself is checked by hand.

## Release

Stages 1 to 3 go together, then stage 4. Not during the nightly data load.

Beforehand:

- In the live `.env`: `APP_URL`, a new `AUTH_SECRET`, `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET`, `WEB_DB_LOGIN`; `POSTGRES_BIND` only if the database is
  used from another machine.
- A passphrase file for backups, with the passphrase also kept elsewhere, and a
  directory on a second disk.

Then, in the live checkout:

1. Back up `cricintell_app`, and tag the running image `pre-accounts`.
2. Bring `main` up to date.
3. `./db/app/setup.sh --db cricintell_app`
4. `./db/app/web-role.sh --data cricket --db cricintell_app` (before the app
   starts: it signs in as this role).
5. `docker compose up -d --build app`. This also restarts the database, whose
   port setting changed.
6. Sign in, then `./db/app/claim-teams.sh --db cricintell_app --email ...`
7. Add `--copy ... --passphrase ...` to the nightly backup entry, run it once.

If something goes wrong:

- Accounts or teams: remove `AUTH_SECRET` from `.env` and start the app again;
  teams are then switched off.
- Match screens refused by the database: remove `WEB_DB_LOGIN` and start again.
- Do not go back to an image from before accounts while others have teams: it
  shows and lets anyone edit every team.

## Needed from the owner

- A Google Cloud OAuth client, with the public and `localhost` return addresses,
  published to production, with the privacy page linked.
- The rate limit rule at Cloudflare, in front of the app's own limits: paths
  starting `/api/`, by address, well above 3 requests a second.

## Left for later

Email sign-in, friend search by username, groups or leagues, points tables
(needs fantasy points), notifications, teams for internationals.
