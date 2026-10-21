const { EmbedBuilder } = require("discord.js");
const axios = require("axios");

module.exports = {
  data: {
    name: "dog",
    description: "ランダムな犬の画像を表示します",
  },
  async execute(interaction) {
    try {
      if (!interaction.deferred) await interaction.deferReply();

      const response = await axios.get("https://dog.ceo/api/breeds/image/random", { timeout: 8000 });
      const imageUrl = response.data.message;

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle("ランダムな犬")
        .setImage(imageUrl)
        .setFooter({ text: "Powered by Dog CEO" })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error("Dog API error:", error);
      const errEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("犬の画像を取得できませんでした。");
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply({ embeds: [errEmbed] });
      } else {
        await interaction.reply({ embeds: [errEmbed], ephemeral: true });
      }
    }
  },
};
