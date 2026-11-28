-- Friends, the invitations that make them, and which teams friends may see.

-- 'friends': the owner's friends may see and copy the team; 'private': only the
-- owner. Only the owner may ever change it (lib/team-store.ts).
ALTER TABLE teams ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'friends'
    CHECK (visibility IN ('friends', 'private'));

-- one row for each pair, the lower ID first, so a pair cannot be held twice
CREATE TABLE IF NOT EXISTS friendships (
    user_low   TEXT        NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
    user_high  TEXT        NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_low, user_high),
    CHECK (user_low < user_high)
);
CREATE INDEX IF NOT EXISTS idx_friendships_high ON friendships (user_high);

-- A link that makes whoever accepts it the sender's friend, once. The token in
-- the link is not kept, only its hash, so a copy of this table lets nobody in.
CREATE TABLE IF NOT EXISTS invites (
    invite_id  INTEGER     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    token_hash TEXT        NOT NULL UNIQUE,
    sender_id  TEXT        NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at    TIMESTAMPTZ,
    -- emptied if that person deletes their account; used_at still says it is spent
    used_by    TEXT        REFERENCES "user" ("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_invites_sender ON invites (sender_id);
