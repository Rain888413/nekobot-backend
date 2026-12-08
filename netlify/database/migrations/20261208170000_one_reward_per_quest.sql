-- Track which quests each member has already claimed.
-- Preserve all existing rewards and balances.

CREATE TABLE IF NOT EXISTS blossom_quest_claims (
  discord_user_id TEXT NOT NULL
    REFERENCES blossom_accounts(discord_user_id),
  quest_name TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (discord_user_id, quest_name)
);

-- Register existing quest claims without deleting rewards.
INSERT INTO blossom_quest_claims (discord_user_id, quest_name)
SELECT DISTINCT discord_user_id, quest_name
FROM blossom_rewards
ON CONFLICT DO NOTHING;
