-- How much the app is used: totals for each day (UTC), and nothing about any one
-- person. Who has been counted already is held only in the app's memory
-- (lib/usage-store.ts). "source" says whether a request came through the public
-- address or from the home network; "device" is guessed from the browser's name.

CREATE TABLE IF NOT EXISTS usage_views (
    day    DATE    NOT NULL,
    screen TEXT    NOT NULL, -- one of lib/usage.ts's screens
    source TEXT    NOT NULL CHECK (source IN ('internet', 'home')),
    device TEXT    NOT NULL CHECK (device IN ('phone', 'computer')),
    views  INTEGER NOT NULL,
    PRIMARY KEY (day, screen, source, device)
);

CREATE TABLE IF NOT EXISTS usage_visitors (
    day      DATE    NOT NULL,
    source   TEXT    NOT NULL CHECK (source IN ('internet', 'home')),
    device   TEXT    NOT NULL CHECK (device IN ('phone', 'computer')),
    visitors INTEGER NOT NULL,
    PRIMARY KEY (day, source, device)
);
