
function response(message: string, status = 200, type = "text/plain") {
  return new Response(message, {
    status,
    headers: { "Content-Type": type },
  });
}

export default async (request: Request) => {
  if (request.method === "GET") {
    return response(
      `<!doctype html>
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>NekoBot Setup</title>
        </head>
        <body style="font-family:Arial;padding:25px;background:#eaf2ff;color:#263653">
          <h2>🐾 NekoBot Command Setup</h2>
          <p>Enter your private registration key to register the commands.</p>
          <form method="POST">
            <input name="secret" type="password" placeholder="Registration key" required
              autocomplete="off" style="padding:12px;width:90%;margin-bottom:12px">
            <button type="submit" style="padding:12px">Register commands</button>
          </form>
        </body>
      </html>`,
      200,
      "text/html"
    );
  }

  if (request.method !== "POST") {
    return response("Method not allowed", 405);
  }

  const registrationSecret = Netlify.env.get("REGISTER_SECRET");

  if (!registrationSecret) {
    return response("Registration key is not configured in Netlify.", 500);
  }

  const form = new URLSearchParams(await request.text());

  if (form.get("secret") !== registrationSecret) {
    return response("Incorrect registration key.", 401);
  }

  const applicationId = Netlify.env.get("DISCORD_APPLICATION_ID");
  const guildId = Netlify.env.get("DISCORD_GUILD_ID");
  const token = Netlify.env.get("DISCORD_TOKEN");

  if (!applicationId || !guildId || !token) {
    return response("A required Discord environment variable is missing.", 500);
  }

  const commands = [
    {
      name: "ping",
      description: "Check whether NekoBot is awake",
      type: 1
    },
    {
      name: "quest",
      description: "View the available Neko quests",
      type: 1
    },
    {
      name: "blossoms",
      description: "Check your Blossom balance",
      type: 1
    },
    {
      name: "submit",
      description: "Submit a completed quest for review",
      type: 1,
      options: [
        {
          name: "quest",
          description: "Which quest did you complete?",
          type: 3,
          required: true,
          choices: [
            { name: "First Steps", value: "First Steps" },
            { name: "Café Explorer", value: "Café Explorer" },
            { name: "Study Sprout", value: "Study Sprout" },
            { name: "Little Artist", value: "Little Artist" },
            { name: "Helpful Paws", value: "Helpful Paws" }
          ]
        },
        {
          name: "description",
          description: "Tell us how you completed the quest",
          type: 3,
          required: true
        },
        {
          name: "evidence",
          description: "Attach evidence (optional)",
          type: 11,
          required: false
        }
      ]
    }
  ];

  try {
    const result = await fetch(
      `https://discord.com/api/v10/applications/${applicationId}/guilds/${guildId}/commands`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bot ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(commands)
      }
    );

    const resultText = await result.text();

    if (!result.ok) {
      return response(
        `Discord returned an error (${result.status}): ${resultText}`,
        502
      );
    }

    return response(
      "🌸 Success! NekoBot's /ping, /quest, /blossoms and /submit commands have been registered. You can close this page now."
    );
  } catch {
    return response("Could not contact Discord. Please try again.", 502);
  }
};
