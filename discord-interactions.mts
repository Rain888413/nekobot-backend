const hexToBytes = (hex: string): Uint8Array => {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) {
    throw new Error("Invalid hexadecimal key");
  }
  return new Uint8Array(hex.match(/.{2}/g)!.map((byte) => parseInt(byte, 16)));
};

async function verifyDiscordRequest(
  rawBody: string,
  signature: string | null,
  timestamp: string | null,
  publicKeyHex: string,
): Promise<boolean> {
  if (!signature || !timestamp) return false;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      hexToBytes(publicKeyHex),
      { name: "Ed25519" },
      false,
      ["verify"],
    );

    const signedMessage = new TextEncoder().encode(timestamp + rawBody);
    return await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      hexToBytes(signature),
      signedMessage,
    );
  } catch {
    return false;
  }
}

export default async (request: Request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const publicKey = Netlify.env.get("DISCORD_PUBLIC_KEY");
  if (!publicKey) {
    return Response.json(
      { error: "DISCORD_PUBLIC_KEY is not configured" },
      { status: 500 },
    );
  }

  const rawBody = await request.text();
  const isValid = await verifyDiscordRequest(
    rawBody,
    request.headers.get("x-signature-ed25519"),
    request.headers.get("x-signature-timestamp"),
    publicKey,
  );

  if (!isValid) {
    return new Response("Invalid request signature", { status: 401 });
  }

  let interaction: { type?: number };
  try {
    interaction = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  // Discord sends type 1 when checking that the interaction endpoint works.
  if (interaction.type === 1) {
    return Response.json({ type: 1 });
  }

  // Other interaction types will be added in the next development step.
  return Response.json({
    type: 4,
    data: {
      content: "🐾 NekoBot is connected! Quest features are coming soon.",
      flags: 64,
    },
  });
};
