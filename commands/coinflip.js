const { EmbedBuilder } = require("discord.js");

module.exports = {
  data: {
    name: "coinflip",
    description: "コイントスを行います（表か裏か）",
  },
  async execute(interaction) {
    const isHeads = Math.random() < 0.5;
    const headsText = interaction.t ? interaction.t("commands.coinflip.heads") : "表 (Heads)";
    const tailsText = interaction.t ? interaction.t("commands.coinflip.tails") : "裏 (Tails)";
    const chosenResult = isHeads ? headsText : tailsText;

    const titleText = interaction.t ? interaction.t("commands.coinflip.description") : "コイントス";
    const descText = interaction.t
      ? interaction.t("commands.coinflip.result", { result: chosenResult })
      : `結果: **${chosenResult}**`;

    const embed = new EmbedBuilder()
      .setColor(isHeads ? "#F1C40F" : "#95A5A6")
      .setTitle(titleText)
      .setDescription(descText)
      .setFooter({ text: interaction.user.tag })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};
