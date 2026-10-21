const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");

module.exports = {
  data: {
    name: "server-icon",
    description: "サーバーのアイコン画像を表示・ダウンロードします",
  },
  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({ content: "このコマンドはサーバー内でのみ使用できます。", ephemeral: true });
    }

    const guild = interaction.guild;
    const iconURL = guild.iconURL({ format: "png", dynamic: true, size: 1024 });

    if (!iconURL) {
      return interaction.reply({ content: "このサーバーにはアイコンが設定されていません。", ephemeral: true });
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel("アイコンを開く (1024px)")
        .setStyle(ButtonStyle.Link)
        .setURL(iconURL)
    );

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle(`${guild.name} のサーバーアイコン`)
      .setImage(iconURL)
      .setTimestamp();

    await interaction.reply({ embeds: [embed], components: [row] });
  },
};
