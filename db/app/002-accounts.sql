-- Accounts and sign-ins, in the shape Better Auth expects (lib/auth.ts). Made
-- from its own generator, release 1.7.28; compare again after upgrading it.
-- The app leaves "image", the token columns, "password", "ipAddress" and
-- "userAgent" empty.

CREATE TABLE IF NOT EXISTS "user" (
    "id"            TEXT        NOT NULL PRIMARY KEY,
    "name"          TEXT        NOT NULL,
    "email"         TEXT        NOT NULL UNIQUE,
    "emailVerified" BOOLEAN     NOT NULL,
    "image"         TEXT,
    "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"     TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "session" (
    "id"        TEXT        NOT NULL PRIMARY KEY,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "token"     TEXT        NOT NULL UNIQUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId"    TEXT        NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "account" (
    "id"                    TEXT        NOT NULL PRIMARY KEY,
    "accountId"             TEXT        NOT NULL,
    "providerId"            TEXT        NOT NULL,
    "userId"                TEXT        NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
    "accessToken"           TEXT,
    "refreshToken"          TEXT,
    "idToken"               TEXT,
    "accessTokenExpiresAt"  TIMESTAMPTZ,
    "refreshTokenExpiresAt" TIMESTAMPTZ,
    "scope"                 TEXT,
    "password"              TEXT,
    "createdAt"             TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"             TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS "verification" (
    "id"         TEXT        NOT NULL PRIMARY KEY,
    "identifier" TEXT        NOT NULL,
    "value"      TEXT        NOT NULL,
    "expiresAt"  TIMESTAMPTZ NOT NULL,
    "createdAt"  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session" ("userId");
CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account" ("userId");
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier");

-- Whose each team is; it goes when they do. Teams made before accounts belong to
-- nobody, and are shown to nobody until db/app/claim-teams.sh gives them away.
ALTER TABLE teams ADD COLUMN IF NOT EXISTS owner_id TEXT REFERENCES "user" ("id") ON DELETE CASCADE;

-- a name is taken only among one person's teams
CREATE UNIQUE INDEX IF NOT EXISTS idx_teams_owner_name
    ON teams (owner_id, competition, gender, lower(name));
DROP INDEX IF EXISTS idx_teams_name;
