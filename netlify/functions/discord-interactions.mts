
import { getDatabase } from "@netlify/database";
function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function ephemeral(content: string) {
  return jsonResponse({
    type: 4,
    data: {
      content,
      flags: 64,
    },
  });
}

// BLOSSOM REWARD SYSTEM
async function awardBlossoms(
  submissionId: string,
  userId: string,
  quest: string,
  moderatorId: string
) {
  const rewards: Record<string, number> = {
    "First Steps": 10,
    "Café Explorer": 15,
    "Study Sprout": 15,
    "Little Artist": 20,
    "Helpful Paws": 20,
  };

  const amount = rewards[quest];

  if (!amount) {
    throw new Error("Unknown quest reward.");
  }

  const db = getDatabase();
  const client = await db.pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO blossom_accounts (discord_user_id)
       VALUES ($1)
       ON CONFLICT (discord_user_id) DO NOTHING`,
      [userId]
    );

    const reward = await client.query(
      `INSERT INTO blossom_rewards
       (submission_id, discord_user_id, quest_name,
        blossoms_awarded, approved_by)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (submission_id) DO NOTHING
       RETURNING submission_id`,
      [submissionId, userId, quest, amount, moderatorId]
    );

    // This submission has already received its reward.
    if (!reward.rowCount) {
      await client.query("COMMIT");
      return { awarded: false, amount: 0 };
    }

    await client.query(
      `UPDATE blossom_accounts
       SET balance = balance + $1
       WHERE discord_user_id = $2`,
      [amount, userId]
    );

    await client.query("COMMIT");

    return { awarded: true, amount };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export default async (request: Request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const publicKey = Netlify.env.get("DISCORD_PUBLIC_KEY");

  if (!publicKey) {
    return new Response("Missing Discord public key", { status: 500 });
  }

  const signature = request.headers.get("x-signature-ed25519");
  const timestamp = request.headers.get("x-signature-timestamp");

  if (!signature || !timestamp) {
    return new Response("Missing signature", { status: 401 });
  }

  const body = await request.text();

  try {
    const keyBytes = Uint8Array.from(
      publicKey.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16))
    );

    const signatureBytes = Uint8Array.from(
      signature.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16))
    );

    const key = await crypto.subtle.importKey(
      "raw",
      keyBytes,
      { name: "Ed25519" },
      false,
      ["verify"]
    );

    const valid = await crypto.subtle.verify(
      "Ed25519",
      key,
      signatureBytes,
      new TextEncoder().encode(timestamp + body)
    );

    if (!valid) {
      return new Response("Invalid signature", { status: 401 });
    }
  } catch {
    return new Response("Signature verification failed", { status: 401 });
  }

  const interaction = JSON.parse(body);

  // DISCORD CONNECTION CHECK
  if (interaction.type === 1) {
    return jsonResponse({ type: 1 });
  }

  // MODERATOR BUTTON HANDLING
  if (interaction.type === 3) {
    const moderatorChannel = Netlify.env.get("DISCORD_MOD_CHANNEL_ID");
    const customId = interaction.data?.custom_id;

    const permissions = BigInt(
      interaction.member?.permissions ?? "0"
    );

    const isModerator =
      (permissions & 8n) === 8n ||
      (permissions & 8192n) === 8192n;

    if (!isModerator) {
      return ephemeral(
        "🔒 Only moderators can review quest submissions."
      );
    }

    if (interaction.channel_id !== moderatorChannel) {
      return ephemeral(
        "This button can only be used in the moderator channel."
      );
    }

    if (
      customId !== "quest_approve" &&
      customId !== "quest_reject"
    ) {
      return ephemeral("Unknown moderator action.");
    }

    const originalContent = interaction.message?.content ?? "";

    if (
      !originalContent.includes(
        "**Status:** Awaiting moderator review"
      )
    ) {
      return ephemeral(
        "This submission has already been reviewed."
      );
    }

    const moderator =
      interaction.member?.user ?? interaction.user;

    let rewardAmount = 0;

    // AWARD BLOSSOMS ONLY WHEN APPROVED
    if (customId === "quest_approve") {
      const submissionId = interaction.message?.id;

      const questMatch = originalContent.match(
        /\*\*Quest:\*\*\s*([^\n]+)/
      );

      const userMatch = originalContent.match(
        /\*\*Submitted by:\*\*\s*<@!?(\d+)>/
      );

      if (!submissionId || !questMatch || !userMatch) {
        return ephemeral(
          "⚠️ I couldn't identify the quest submission. No Blossoms were awarded."
        );
      }

      const quest = questMatch[1].trim();
      const userId = userMatch[1];

      try {
        const result = await awardBlossoms(
          submissionId,
          userId,
          quest,
          moderator.id
        );

        if (!result.awarded) {
          return ephemeral(
            "🌸 This submission has already received its Blossom reward!"
          );
        }

        rewardAmount = result.amount;
      } catch {
        return ephemeral(
          "⚠️ I couldn't save the Blossom reward. The submission has not been approved. Please try again later."
        );
      }
    }

    const decision =
      customId === "quest_approve" ? "Approved" : "Rejected";

    const emoji =
      customId === "quest_approve" ? "✅" : "❌";

    let updatedContent = originalContent.replace(
      "**Status:** Awaiting moderator review",
      `**Status:** ${emoji} ${decision}`
    );

    updatedContent += `\n**Reviewed by:** <@${moderator.id}>`;

    if (customId === "quest_approve") {
      updatedContent += `\n🌸 **Reward:** +${rewardAmount} Blossoms`;
    }

    return jsonResponse({
      type: 7,
      data: {
        content: updatedContent,
        components: [],
        allowed_mentions: { parse: [] },
      },
    });
  }

  // SLASH COMMAND HANDLING
  if (interaction.type !== 2) {
    return ephemeral(
      "🐾 NekoBot couldn't understand that interaction."
    );
  }

  const command = interaction.data?.name;

  if (command === "ping") {
    return ephemeral("🐾 NekoBot is awake and ready!");
  }

  if (command === "quest") {
    return ephemeral(
      "🌸 **Available Neko Quests**\n\n" +
      "🐾 First Steps — 10 Blossoms\n" +
      "☕ Café Explorer — 15 Blossoms\n" +
      "📚 Study Sprout — 15 Blossoms\n" +
      "🎨 Little Artist — 20 Blossoms\n" +
      "💡 Helpful Paws — 20 Blossoms\n\n" +
      "Use `/submit` when you've completed a quest!"
    );
  }

  // BLOSSOM BALANCE COMMAND
  if (command === "blossoms") {
    const user =
      interaction.member?.user ?? interaction.user;

    try {
      const db = getDatabase();

      const accounts = await db.sql<{ balance: number }>`
        SELECT balance
        FROM blossom_accounts
        WHERE discord_user_id = ${user.id}
      `;

      const balance = accounts[0]?.balance ?? 0;

      return ephemeral(
        `🌸 **Your Blossom Balance**\n\n` +
        `You currently have **${balance} Blossoms**! 🌷\n\n` +
        "Keep completing quests to earn more 🐾"
      );
    } catch {
      return ephemeral(
        "⚠️ I couldn't check your Blossom balance right now. Please try again later."
      );
    }
  }

  // QUEST SUBMISSION COMMAND
  if (command === "submit") {
    const submissionsChannel = Netlify.env.get(
      "DISCORD_SUBMISSIONS_CHANNEL_ID"
    );

    const moderatorChannel = Netlify.env.get(
      "DISCORD_MOD_CHANNEL_ID"
    );

    const botToken = Netlify.env.get("DISCORD_TOKEN");

    if (!submissionsChannel || !moderatorChannel || !botToken) {
      return ephemeral(
        "⚠️ NekoBot's submission settings aren't complete yet."
      );
    }

    if (interaction.channel_id !== submissionsChannel) {
      return ephemeral(
        "🌸 Please use `/submit` inside #quest-submissions!"
      );
    }

    const options = interaction.data.options ?? [];

    const quest = options.find(
      (item: any) => item.name === "quest"
    )?.value;

    const description = options.find(
      (item: any) => item.name === "description"
    )?.value;

    const evidenceId = options.find(
      (item: any) => item.name === "evidence"
    )?.value;

    const evidence = evidenceId
      ? interaction.data.resolved?.attachments?.[evidenceId]
      : null;

    if (!quest || !description) {
      return ephemeral(
        "Please provide both a quest and a description."
      );
    }

    const user =
      interaction.member?.user ?? interaction.user;

    const evidenceText = evidence?.url
      ? `\n**Evidence:** ${evidence.url}`
      : "\n**Evidence:** Not attached";

    const message =
      "🌸 **NEW QUEST SUBMISSION**\n\n" +
      `**Quest:** ${quest}\n` +
      `**Submitted by:** <@${user.id}>\n` +
      `**Description:** ${description}` +
      evidenceText +
      "\n\n🕐 **Status:** Awaiting moderator review";

    try {
      const result = await fetch(
        `https://discord.com/api/v10/channels/${moderatorChannel}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bot ${botToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            content: message,
            allowed_mentions: { parse: [] },
            components: [
              {
                type: 1,
                components: [
                  {
                    type: 2,
                    style: 3,
                    label: "Approve",
                    custom_id: "quest_approve",
                  },
                  {
                    type: 2,
                    style: 4,
                    label: "Reject",
                    custom_id: "quest_reject",
                  },
                ],
              },
            ],
          }),
        }
      );

      if (!result.ok) {
        return ephemeral(
          "⚠️ NekoBot couldn't send your submission to the moderators. Please try again later."
        );
      }

      return ephemeral(
        "🌸 Your quest submission has been sent to the moderators for review! Thank you for contributing to Neko Café 🐾"
      );
    } catch {
      return ephemeral(
        "⚠️ Something went wrong while sending your submission. Please try again later."
      );
    }
  }

  return ephemeral(
    "🐾 NekoBot is still learning that command!"
  );
};
