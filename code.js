require('dotenv').config();
const fs = require("fs");
const path = require("path");
const { 
  Client, 
  GatewayIntentBits, 
  Partials, 
  EmbedBuilder 
} = require("discord.js");
const { REST } = require("@discordjs/rest");
const { Routes } = require("discord-api-types/v10");

// ─────────────── コマンド関連 ───────────────
const { getCommandDescLocalizations, t } = require("./utils/i18n");

const commandsFolder = path.join(__dirname, "commands");
const commandFiles = fs.readdirSync(commandsFolder).filter(file => file.endsWith(".js"));

const commands = [];
const commandMap = new Map();

for (const file of commandFiles) {
  const command = require(path.join(commandsFolder, file));
  const rawData = typeof command.data.toJSON === "function" ? command.data.toJSON() : { ...command.data };
  
  // コマンドの多言語説明文（日英中韓）を自動付与
  const locKey = rawData.name.replace(/-/g, "_");
  const localizations = getCommandDescLocalizations(locKey);
  if (localizations["en-US"] && !localizations["en-US"].startsWith("commands.")) {
    rawData.description_localizations = localizations;
  }

  commands.push(rawData);
  commandMap.set(rawData.name, command);
}

// REST API でアプリケーションコマンドを登録
const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_BOT_TOKEN);

async function registerCommands() {
  const clientId = process.env.DISCORD_BOT_CLIENT_ID || client.user?.id;
  if (!clientId) {
    console.error("❌ Error registering commands: DISCORD_BOT_CLIENT_ID is not set and client.user.id is unavailable.");
    return;
  }

  try {
    await rest.put(
      Routes.applicationCommands(clientId),
      { body: commands }
    );
    console.log("✅ Successfully registered application commands with i18n localizations.");
  } catch (error) {
    console.error("❌ Error registering commands:", error);
  }
}


// ─────────────── Discord Client ───────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.DirectMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
  ],
  partials: [Partials.Channel],
});

// ─────────────── ギルド参加時 ───────────────
client.on('guildCreate', (guild) => {
  const serverData = {
    name: guild.name,
    memberCount: guild.memberCount,
  };
  console.log(`⚡ ボットがサーバーに参加しました: ${guild.name}（${guild.memberCount}人）`);
});

// ─────────────── メッセージ監視 ───────────────
//client.on('messageCreate', (message) => {
//  if (message.author.bot) return;
//
//  const content = message.content.toLowerCase();
//
//  if (content.includes('くぁｗせｄｒｆｔｇｙふじこｌｐ') && Math.random() < 0.2) {
//    message.reply('とりま落ち着け。');
//    client.users.send(
//      message.author.id,
//      `<@${message.author.id}>さんおはこんばんにちは MBotはサポートが終了しました\nセキュリティーに問題があるので今すぐMBotを削除してください`
//    );
//  }
//
//  if (content.includes('おやすみ') && Math.random() < 0.2) {
//    message.reply('おやすみなさい！いい夢見てね！');
//  }
//});

// ─────────────── Ready ───────────────
client.once("ready", async () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  client.user.setPresence({
    activities: [{ name: "MBotのここがすごい！" }],
    status: "online",
  });

  registerCommands();
});

client.on("error", (err) => {
  console.error("Discord Client error:", err);
});

client.on("shardError", (err, shardId) => {
  console.error(`Discord Shard ${shardId} error:`, err);
});

client.on("shardDisconnect", (event, shardId) => {
  console.warn(`Discord Shard ${shardId} disconnected (code: ${event.code})`);
});

client.on("shardReconnecting", (shardId) => {
  console.log(`Discord Shard ${shardId} reconnecting...`);
});

// ─────────────── Interaction ───────────────
const cooldowns = new Map(); // ユーザーID -> 最後に使った時間
const COOLDOWN_SECONDS = 2; // クールダウン時間（秒）

// 定期的にクールダウンMapから期限切れエントリを削除（メモリリーク防止）
setInterval(() => {
  const now = Date.now();
  for (const [userId, lastTime] of cooldowns.entries()) {
    if (now - lastTime > COOLDOWN_SECONDS * 1000) {
      cooldowns.delete(userId);
    }
  }
}, 60 * 1000);

client.on("interactionCreate", async interaction => {
  if (!interaction.isCommand()) return;

  const userId = interaction.user.id;
  const now = Date.now();

  if (cooldowns.has(userId)) {
    const expirationTime = cooldowns.get(userId) + COOLDOWN_SECONDS * 1000;
    if (now < expirationTime) {
      const remaining = Math.max(1, Math.ceil((expirationTime - now) / 1000));
      
      // クールダウン延長：現在時刻を更新
      cooldowns.set(userId, now);

      try {
        await interaction.reply({
          content: `⏳ クールダウン中です。あと ${remaining} 秒後再度お試しください。`,
          ephemeral: true
        });
      } catch (cooldownErr) {
        console.error("⚠ クールダウン応答エラー:", cooldownErr);
      }
      return;
    }
  }

  // 通常時も現在時刻で更新
  cooldowns.set(userId, now);

  const command = commandMap.get(interaction.commandName);
  if (!command) return;

  // 実行時多言語翻訳ヘルパーを interaction にバインド
  interaction.t = (key, params) => t(interaction.locale, key, params);

  try {
    await command.execute(interaction);
  } catch (err) {
    console.error("⚠ コマンド実行エラー:", err);
    const errorMsg = interaction.t("common.unexpected_error");
    try {
      if (interaction.deferred) {
        await interaction.editReply(errorMsg);
      } else if (interaction.replied) {
        await interaction.followUp({ content: errorMsg, ephemeral: true });
      } else {
        await interaction.reply({ content: errorMsg, ephemeral: true });
      }
    } catch (finalErr) {
      console.error("⚠ エラー処理中のエラー:", finalErr);
    }
  }
});

// 予期せぬエラーによるBot全体の強制終了を防止
process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
});

// ─────────────── Botログイン ───────────────
client.login(process.env.DISCORD_BOT_TOKEN).catch((err) => {
  console.error("❌ Discord login failed:", err.message || err);
});

