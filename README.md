# NekoBot backend — starter

This is the first backend milestone: a Netlify Function that verifies Discord
interaction signatures and responds to Discord's PING verification request.

## Required Netlify environment variables

Set these on the `nekobot-backend` project:

- `DISCORD_APPLICATION_ID`
- `DISCORD_PUBLIC_KEY`
- `DISCORD_TOKEN` (secret)

The function reads `DISCORD_PUBLIC_KEY` at runtime. The Application ID and Bot
Token will be used in the next stage when slash commands and moderator actions
are implemented. Never put the Bot Token in frontend JavaScript or commit it
to this repository.

All three variables should have the Functions scope. Redeploy after changing
environment variables.

## Function endpoint

After deployment, the endpoint will be:

`https://nekobot-backend.netlify.app/.netlify/functions/discord-interactions`

Use that URL as the Discord Developer Portal Interactions Endpoint URL.

## Important

This starter only establishes and verifies the interaction endpoint. It does
not yet register slash commands, store quest submissions, send moderator
notifications, or award roles. Those are the next milestones.

Deploy this as a Netlify project containing the `netlify/functions` folder and
`netlify.toml`; a static-only drag-and-drop upload is not sufficient for
deploying serverless functions. A Git-connected deploy or Netlify CLI deploy
is required.
NekoBot backend setup in progress 🌸
NekoBot deployment refresh🐾
