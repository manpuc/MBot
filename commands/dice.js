const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");

module.exports = {
  data: {
    name: "dice",
    description: "ダイス（サイコロ）を振ります",
    options: [
      {
        name: "sides",
        description: "ダイスの面の数（デフォルト: 6）",
        type: ApplicationCommandOptionType.Integer,
        required: false,
        min_value: 2,
        max_value: 1000,
      },
      {
        name: "count",
        description: "振る個数（デフォルト: 1個、最大: 20個）",
        type: ApplicationCommandOptionType.Integer,
        required: false,
        min_value: 1,
        max_value: 20,
      },
    ],
  },
  async execute(interaction) {
    const sides = interaction.options.getInteger("sides") ?? 6;
    const count = interaction.options.getInteger("count") ?? 1;

    if (sides < 2 || sides > 1000 || count < 1 || count > 20) {
      return interaction.reply({
        content: "面の数は 2〜1000、個数は 1〜20 の範囲で指定してください。",
        ephemeral: true,
      });
    }

    const rolls = [];
    let total = 0;

    for (let i = 0; i < count; i++) {
      const roll = Math.floor(Math.random() * sides) + 1;
      rolls.push(roll);
      total += roll;
    }

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle(`ダイスロール: ${count}d${sides}`)
      .addFields(
        { name: "出目", value: rolls.map(r => `\`${r}\``).join(", ") },
        { name: "合計値", value: `**${total}**` }
      )
      .setFooter({ text: `実行者: ${interaction.user.tag}` });

    await interaction.reply({ embeds: [embed] });
  },
};
