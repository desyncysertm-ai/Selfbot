const { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder } = require("discord.js");

const token = process.env.DISCORD_BOT_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;

if (!token || !clientId) {
  console.error("Missing DISCORD_BOT_TOKEN or DISCORD_CLIENT_ID. Add both in Railway Variables.");
  process.exit(1);
}

const commands = [
  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check whether the bot is online.")
    .toJSON(),
];

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

async function main() {
  const rest = new REST({ version: "10" }).setToken(token);

  await rest.put(Routes.applicationCommands(clientId), { body: commands });
  console.log("Slash commands registered.");

  client.once(Events.ClientReady, readyClient => {
    console.log(`Logged in as ${readyClient.user.tag}`);
  });

  client.on(Events.InteractionCreate, async interaction => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === "ping") {
      await interaction.reply({
        content: "Pong! The bot is online.",
        ephemeral: true,
      });
    }
  });

  await client.login(token);
}

main().catch(error => {
  console.error("Bot startup failed:", error);
  process.exit(1);
});

process.on("unhandledRejection", error => {
  console.error("Unhandled promise rejection:", error);
});
