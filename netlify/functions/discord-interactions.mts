
function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function hexToBytes(hex: string): Uint8Array {
  return new Uint8Array(
    hex.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16))
  );
}

export default async (request: Request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const publicKey = Netlify.env.get("DISCORD_PUBLIC_KEY");
  const signature = request.headers.get("x-signature-ed25519");
  const timestamp = request.headers.get("x-signature-timestamp");

  if (!publicKey || !signature || !timestamp) {
    return new Response("Missing signature information", { status: 401 });
  }

  const body = await request.text();

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      hexToBytes(publicKey),
      { name: "Ed25519" },
      false,
      ["verify"]
    );

    const valid = await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      hexToBytes(signature),
      new TextEncoder().encode(timestamp + body)
    );

    if (!valid) {
      return new Response("Invalid signature", { status: 401 });
    }
  } catch {
    return new Response("Signature verification failed", { status: 401 });
  }

  const interaction = JSON.parse(body);

  // Discord connection check
  if (interaction.type === 1) {
    return jsonResponse({ type: 1 });
  }

  // Slash commands
  if (interaction.type === 2) {
    const command = interaction.data?.name;

    if (command === "ping") {
      return jsonResponse({
        type: 4,
        data: { content: "🐾 NekoBot is awake and ready!" },
      });
    }

    if (command === "quest") {
      return jsonResponse({
        type: 4,
        data: {
          content:
            "🌸 Welcome to the Neko Quest Café!\n\n🐾 First Steps — 10 Blossoms\n☕ Café Explorer — 15 Blossoms\n📚 Study Sprout — 15 Blossoms\n🎨 Little Artist — 20 Blossoms\n\nMore quests are coming soon!",
        },
      });
    }

    return jsonResponse({
      type: 4,
      data: { content: "🐾 NekoBot is still learning that command!" },
    });
  }

  return jsonResponse({ type: 4, data: { content: "🐾 Hello!" } });
};
