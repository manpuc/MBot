const { EmbedBuilder } = require("discord.js");
const axios = require("axios");

module.exports = {
  data: {
    name: "iss",
    description: "国際宇宙ステーション（ISS）の現在位置を表示します",
  },
  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const res = await axios.get("https://api.wheretheiss.at/v1/satellites/25544", { timeout: 8000 });
      const { latitude, longitude, altitude, velocity } = res.data;

      const apiKey = process.env.GEOAPIFY_API_KEY;
      const mapUrl = apiKey
        ? `https://maps.geoapify.com/v1/staticmap?style=osm-carto&width=800&height=400&center=lonlat:${longitude},${latitude}&zoom=2&marker=lonlat:${longitude},${latitude};color:%23ff0000;size:medium&apiKey=${apiKey}`
        : null;

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle("国際宇宙ステーション (ISS) の現在位置")
        .setDescription("現在の上空位置情報を取得しました。")
        .addFields(
          { name: "緯度", value: `${latitude.toFixed(4)}°`, inline: true },
          { name: "経度", value: `${longitude.toFixed(4)}°`, inline: true },
          { name: "高度", value: `${altitude ? Math.round(altitude) : "約400"} km`, inline: true },
          { name: "対地速度", value: `${velocity ? Math.round(velocity).toLocaleString() : "約27,600"} km/h`, inline: true }
        )
        .setTimestamp();

      if (mapUrl) {
        embed.setImage(mapUrl);
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error("ISS APIエラー:", error);
      const errorEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("ISSの位置情報を取得できませんでした。時間をおいて再試行してください。");
      await interaction.editReply({ embeds: [errorEmbed] });
    }
  },
};
