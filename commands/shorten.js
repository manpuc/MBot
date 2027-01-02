const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");
const axios = require("axios");

module.exports = {
  data: {
    name: "shorten",
    description: "長いURLを短い短縮URLに変換します",
    options: [
      {
        name: "url",
        description: "短縮したいURL (例: https://example.com/very/long/path)",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
    ],
  },
  async execute(interaction) {
    const rawUrl = (interaction.options.getString("url") || "").trim();

    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("Unsupported protocol");
      }
    } catch {
      return interaction.reply({
        content: "URLは http:// または https:// で始まる正しい形式で入力してください。",
        ephemeral: true,
      });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      const res = await axios.post(
        "https://cleanuri.com/api/v1/shorten",
        { url: parsedUrl.href },
        { headers: { "Content-Type": "application/json" }, timeout: 8000 }
      );

      const shortUrl = res.data?.result_url;
      if (typeof shortUrl !== "string" || !/^https?:\/\//i.test(shortUrl)) {
        throw new Error("短縮URLが生成されませんでした。");
      }

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle("URL短縮結果")
        .addFields(
          { name: "元のURL", value: rawUrl.length > 500 ? rawUrl.slice(0, 500) + "..." : rawUrl },
          { name: "短縮URL", value: `[${shortUrl}](${shortUrl})` }
        )
        .setFooter({ text: "CleanURI Service" })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      console.error("URL短縮エラー:", err);
      const errEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription(`URLの短縮に失敗しました: ${err.message}`);
      await interaction.editReply({ embeds: [errEmbed] });
    }
  },
};
