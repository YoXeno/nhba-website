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
const command = {
  name: "sign",
  description: "Offer a verified applicant a roster spot for 48 hours",
  type: 1,
  options: [
    {
      type: 6,
      name: "player",
      description: "Discord member with linked Roblox and Discord accounts",
      required: true,
    },
    {
      type: 3,
      name: "school",
      description: "NHBA school signing the player",
      required: true,
      autocomplete: true,
      min_length: 1,
      max_length: 120,
    },
  ],
};

const listResponse = await fetch(baseUrl, { headers, cache: "no-store" });
if (!listResponse.ok) {
  console.error(`Discord could not read the application's server commands (${listResponse.status}).`);
  process.exit(1);
}

const existingCommands = await listResponse.json();
for (const definition of [command, { name: "syncschools", type: 1, description: "Founders and Overseers only. Match existing Discord school roles to NHBA schools" }]) {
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
