const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");
const { safeEvaluate } = require("../utils/mathParser");

module.exports = {
  data: {
    name: "calc",
    description: "指定された数式を計算します",
    options: [
      {
        name: "formula",
        description: "計算する数式を入力してください (例: 10 + 20 * 3)",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
    ],
  },
  async execute(interaction) {
    const formula = interaction.options.getString("formula");

    try {
      const result = safeEvaluate(formula);

      const trimmedFormula = formula.trim();
      const displayFormula = trimmedFormula.length > 1000 ? trimmedFormula.slice(0, 997) + "..." : trimmedFormula;

      const embed = new EmbedBuilder()
        .setColor(15221188)
        .setTitle("計算結果")
        .addFields(
          { name: "数式", value: `\`${displayFormula}\`` },
          { name: "結果", value: `\`${result}\`` }
        );

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      const embed = new EmbedBuilder()
        .setColor("#FF0000")
        .setTitle("計算エラー")
        .setDescription(error.message || "数式の計算中にエラーが発生しました。正しい数式を入力してください。");
      await interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
