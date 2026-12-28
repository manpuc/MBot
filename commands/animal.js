const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const axios = require("axios");
const { sanitizeText } = require("../utils/errorLogger");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("animal")
    .setDescription("ランダムな動物の画像を表示します"),

  async execute(interaction) {
    if (!process.env.UNSPLASH_KEY) {
      return interaction.reply({
        content: "`UNSPLASH_KEY` が設定されていません。.env を確認してください。",
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    try {
      const response = await axios.get("https://api.unsplash.com/photos/random", {
        headers: {
          Authorization: `Client-ID ${process.env.UNSPLASH_KEY}`,
        },
        params: {
          query: "animal",
          orientation: "landscape",
        },
        timeout: 8000,
      });

      const photo = response.data;
      if (!photo || !photo.urls?.regular) return interaction.editReply("画像が見つかりませんでした。");

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle("ランダムな動物")
        .setImage(photo.urls.regular)
        .setFooter({ text: `Photo by ${photo.user?.name || "Unknown"} on Unsplash` })
        .setTimestamp();
      if (photo.links?.html) embed.setURL(photo.links.html);

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error("Animal command error:", error.response?.status || error.code || sanitizeText(error.message));
      const errEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("動物画像の取得に失敗しました。");
      await interaction.editReply({ embeds: [errEmbed] });
    }
  },
};
