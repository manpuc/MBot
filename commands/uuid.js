const { EmbedBuilder } = require("discord.js");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  data: {
    name: "uuid",
    description: "ランダムなUUID（v4）を生成します",
  },
  async execute(interaction) {
    const id = uuidv4();
    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle("UUID (v4) 生成")
      .setDescription(`\`${id}\``)
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
