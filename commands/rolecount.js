const { EmbedBuilder } = require("discord.js");

module.exports = {
  data: {
    name: "rolecount",
    description: "サーバー内のロールごとの所属人数を集計して表示します",
  },
  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({ content: "このコマンドはサーバー内でのみ使用できます。", ephemeral: true });
    }

    const roles = interaction.guild.roles.cache
      .filter(r => r.name !== "@everyone")
      .map(r => ({ name: r.name, count: r.members.size }))
      .sort((a, b) => b.count - a.count);

    if (!roles.length) {
      return interaction.reply({ content: "集計可能なカスタムロールが存在しません。", ephemeral: true });
    }

    let description = "";
    let count = 0;
    for (const r of roles) {
      const line = `**${r.name}**: ${r.count.toLocaleString()} 人\n`;
      if (description.length + line.length > 3800) {
        description += `...他 ${roles.length - count} 個のロールがあります。`;
        break;
      }
      description += line;
      count++;
    }

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle("ロール別人数集計")
      .setDescription(description)
      .setFooter({ text: `総ロール数: ${roles.length}` })
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
