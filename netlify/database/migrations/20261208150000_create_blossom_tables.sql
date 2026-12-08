
CREATE TABLE blossom_accounts (
  discord_user_id TEXT PRIMARY KEY,
  balance INTEGER NOT NULL DEFAULT 0
    CHECK (balance >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE blossom_rewards (
  submission_id TEXT PRIMARY KEY,
  discord_user_id TEXT NOT NULL
    REFERENCES blossom_accounts(discord_user_id),
  quest_name TEXT NOT NULL,
  blossoms_awarded INTEGER NOT NULL
    CHECK (blossoms_awarded > 0),
  approved_by TEXT NOT NULL,
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX blossom_rewards_user_idx
ON blossom_rewards(discord_user_id);
