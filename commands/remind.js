const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");

function parseDuration(input) {
  if (typeof input !== "string" || !input) return null;
  const str = input.trim().toLowerCase();

  if (/^\d+$/.test(str)) {
    const minutes = parseInt(str, 10);
    return minutes > 0 ? minutes * 60 : null;
  }

  const regex = /^(?:(\d+)\s*d)?\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?$/;
  const match = str.match(regex);
  if (!match || (!match[1] && !match[2] && !match[3] && !match[4])) {
    return null;
  }

  const days = parseInt(match[1] || 0, 10);
  const hours = parseInt(match[2] || 0, 10);
  const minutes = parseInt(match[3] || 0, 10);
  const seconds = parseInt(match[4] || 0, 10);

  const totalSeconds = days * 86400 + hours * 3600 + minutes * 60 + seconds;
  return totalSeconds > 0 ? totalSeconds : null;
}

module.exports = {
  parseDuration,
  data: {
    name: "remind",
    description: "指定した時間後に通知（リマインダー）を送ります",
    options: [
      {
        name: "time",
        description: "通知するまでの時間 (例: 10m, 1h, 1d, 30s, または分数)",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
      {
        name: "message",
        description: "リマインドしたい内容",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
    ],
  },
  async execute(interaction) {
    const rawTime = interaction.options.getString("time");
    const message = interaction.options.getString("message");

    if (message.length > 1000) {
      return interaction.reply({
        content: "リマインド内容は1000文字以内で入力してください。",
        ephemeral: true,
      });
    }

    const seconds = parseDuration(rawTime);
    if (!seconds) {
      return interaction.reply({
        content: "時間の形式が無効です。\n例: `10m` (10分), `1h` (1時間), `2h30m` (2時間30分), `1d` (1日)",
        ephemeral: true,
      });
    }

    if (seconds > 604800) {
      return interaction.reply({
        content: "リマインダーは最大7日先まで設定可能です。",
        ephemeral: true,
      });
    }

    const targetUnix = Math.floor(Date.now() / 1000) + seconds;

    const embed = new EmbedBuilder()
      .setColor("#2ECC71")
      .setTitle("リマインダーをセットしました")
      .addFields(
        { name: "通知予定時刻", value: `<t:${targetUnix}:F> (<t:${targetUnix}:R>)` },
        { name: "内容", value: message }
      )
      .setFooter({ text: "指定した時刻に通知します" });

    await interaction.reply({ embeds: [embed] });

    const channel = interaction.channel;
    const user = interaction.user;

    setTimeout(async () => {
      try {
        const remindEmbed = new EmbedBuilder()
          .setColor("#E841C4")
          .setTitle("リマインダー通知")
          .setDescription(message)
          .setTimestamp();

        if (channel) {
          await channel.send({
            content: `${user} リマインダーの時間です。`,
            embeds: [remindEmbed],
          });
        } else {
          await user.send({
            content: `リマインダーの時間です。`,
            embeds: [remindEmbed],
          });
        }
      } catch (err) {
        console.error("リマインダー通知エラー:", err);
      }
    }, seconds * 1000);
  },
};
