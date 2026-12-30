import { commands } from "./discord-command-definitions.mjs";

if (process.argv.includes("--dry-run")) {
  for (const command of commands) console.log("/"+command.name+" — "+command.description);
  console.log(`Validated ${commands.length} command definitions; no Discord requests sent.`);
  process.exit(0);
}
const applicationId = process.env.DISCORD_APPLICATION_ID;
const guildId = process.env.DISCORD_GUILD_ID;
const botToken = process.env.DISCORD_BOT_TOKEN;

if (!applicationId || !guildId || !botToken) {
  console.error("Set DISCORD_APPLICATION_ID, DISCORD_GUILD_ID, and DISCORD_BOT_TOKEN first.");
  process.exit(1);
}

const baseUrl = `https://discord.com/api/v10/applications/${encodeURIComponent(applicationId)}/guilds/${encodeURIComponent(guildId)}/commands`;
const headers = {
  Authorization: `Bot ${botToken}`,
  "Content-Type": "application/json",
};
const listResponse = await fetch(baseUrl, { headers, cache: "no-store" });
if (!listResponse.ok) {
  console.error(`Discord could not read the application's server commands (${listResponse.status}).`);
  process.exit(1);
}

const existingCommands = await listResponse.json();
for (const definition of commands) {
const existing = Array.isArray(existingCommands)
  ? existingCommands.find((item) => item.name === definition.name && item.type === definition.type)
  : null;
const response = await fetch(existing ? `${baseUrl}/${encodeURIComponent(existing.id)}` : baseUrl, {
  method: existing ? "PATCH" : "POST",
  headers,
  body: JSON.stringify(definition),
  cache: "no-store",
});

if (!response.ok) {
  console.error(`Discord could not register /${definition.name} (${response.status}).`);
  process.exit(1);
}

console.log(`Registered /${definition.name} in the configured NHBA Discord server.`);
}
