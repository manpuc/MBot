const { EmbedBuilder } = require("discord.js");

module.exports = {
  data: {
    name: "timestamp",
    description: "現在時刻のUNIXタイムスタンプおよびDiscord表記を表示します",
  },
  async execute(interaction) {
    const now = Date.now();
    const sec = Math.floor(now / 1000);

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle("⏱️ 現在のタイムスタンプ")
      .addFields(
        { name: "UNIX秒", value: `\`${sec}\``, inline: true },
        { name: "UNIXミリ秒", value: `\`${now}\``, inline: true },
        { name: "Discord表記タグ", value: `\`<t:${sec}:F>\` ➔ <t:${sec}:F>\n\`<t:${sec}:R>\` ➔ <t:${sec}:R>`, inline: false }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
