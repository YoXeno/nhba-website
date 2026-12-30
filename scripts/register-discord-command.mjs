import { commands } from "./discord-command-definitions.mjs";
import { registerGuildCommands } from "./discord-command-registration.mjs";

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
try {
  const {changed,unchanged}=await registerGuildCommands({commands,baseUrl,headers});
  console.log(`NHBA command registration complete: ${changed} updated, ${unchanged} already current.`);
} catch(error) {
  console.error(error instanceof Error ? error.message : "Discord registration failed.");
  process.exitCode=1;
}
