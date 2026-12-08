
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

    const decision =
      customId === "quest_approve" ? "Approved" : "Rejected";

    const emoji =
      customId === "quest_approve" ? "✅" : "❌";

    const moderator =
      interaction.member?.user ?? interaction.user;

    const updatedContent = originalContent.replace(
      "**Status:** Awaiting moderator review",
      `**Status:** ${emoji} ${decision}`
    ) +
      `\n**Reviewed by:** <@${moderator.id}>`;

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
