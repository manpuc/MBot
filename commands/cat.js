const { EmbedBuilder } = require("discord.js");
const axios = require("axios");

module.exports = {
  data: {
    name: "cat",
    description: "ランダムな猫の画像を表示します",
  },
  async execute(interaction) {
    try {
      if (!interaction.deferred) await interaction.deferReply();
      const response = await axios.get("https://api.thecatapi.com/v1/images/search", {
        headers: { "x-api-key": process.env.THECATAPI_KEY || "" },
        timeout: 8000,
      });

      if (!response.data || response.data.length === 0) {
        return interaction.editReply("猫の画像が見つかりませんでした。");
      }

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle("ランダムな猫")
        .setImage(response.data[0].url)
        .setFooter({ text: "Powered by TheCatAPI" })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error("Cat API error:", error.response?.status || error.code || error.message);
      const errEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("猫の画像を取得できませんでした。");
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply({ embeds: [errEmbed] });
      } else {
        await interaction.reply({ embeds: [errEmbed], ephemeral: true });
      }
    }
  },
};
