const { EmbedBuilder } = require("discord.js");

module.exports = {
  data: {
    name: "ping",
    description: "Botの応答速度（Ping）とWebSocketレイテンシを表示します",
  },
  async execute(interaction) {
    const sent = await interaction.reply({
      content: interaction.t ? interaction.t("commands.ping.measuring") : "測定中...",
      fetchReply: true,
      ephemeral: true,
    });

    const latency = sent.createdTimestamp - interaction.createdTimestamp;
    const wsLatency = Math.round(interaction.client.ws.ping);

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle("Pong!")
      .addFields(
        {
          name: interaction.t ? interaction.t("commands.ping.roundtrip") : "往復レイテンシ",
          value: `\`${latency} ms\``,
          inline: true,
        },
        {
          name: interaction.t ? interaction.t("commands.ping.websocket") : "WebSocket Ping",
          value: `\`${wsLatency} ms\``,
          inline: true,
        }
      )
      .setTimestamp();

    await interaction.editReply({ content: "", embeds: [embed] });
  },
};
