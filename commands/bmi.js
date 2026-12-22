const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");

module.exports = {
  data: {
    name: "bmi",
    description: "体重と身長からBMI指数を計算して適正体重と判定を表示します",
    options: [
      {
        name: "weight",
        description: "体重（kg単位、例: 65.5）",
        type: ApplicationCommandOptionType.Number,
        required: true,
        min_value: 10,
        max_value: 500,
      },
      {
        name: "height",
        description: "身長（cm単位、例: 172）",
        type: ApplicationCommandOptionType.Number,
        required: true,
        min_value: 50,
        max_value: 300,
      },
    ],
  },
  async execute(interaction) {
    const weight = interaction.options.getNumber("weight");
    const heightCm = interaction.options.getNumber("height");
    if (weight < 10 || weight > 500 || heightCm < 50 || heightCm > 300) {
      return interaction.reply({
        content: "体重は 10〜500 kg、身長は 50〜300 cm の範囲で指定してください。",
        ephemeral: true,
      });
    }
    const heightM = heightCm / 100;
    const bmi = weight / (heightM * heightM);

    let status = "";
    let color = "#2ECC71";

    if (bmi < 18.5) {
      status = "低体重（やせ型）";
      color = "#3498DB";
    } else if (bmi < 25.0) {
      status = "普通体重（標準）";
      color = "#2ECC71";
    } else if (bmi < 30.0) {
      status = "肥満（1度）";
      color = "#F1C40F";
    } else if (bmi < 35.0) {
      status = "肥満（2度）";
      color = "#E67E22";
    } else if (bmi < 40.0) {
      status = "肥満（3度）";
      color = "#E74C3C";
    } else {
      status = "肥満（4度）";
      color = "#992D22";
    }

    const idealWeight = (22 * heightM * heightM).toFixed(1);

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle("BMI計算結果")
      .addFields(
        { name: "入力値", value: `身長: **${heightCm} cm** / 体重: **${weight} kg**`, inline: false },
        { name: "BMI指数", value: `**${bmi.toFixed(2)}**`, inline: true },
        { name: "判定", value: `**${status}**`, inline: true },
        { name: "適正体重 (BMI 22)", value: `**${idealWeight} kg**`, inline: true }
      )
      .setFooter({ text: "日本肥満学会 (JASSO) 基準" })
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
