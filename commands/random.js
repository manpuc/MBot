const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");

module.exports = {
  data: {
    name: "random",
    description: "入力されたスペース区切りの選択肢の中からランダムに1つ選びます",
    options: [
      {
        name: "choices",
        description: "スペース区切りで選択肢を入力 (例: カレー ラーメン 寿司)",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
      {
        name: "title",
        description: "お題・タイトル（任意、例: 今日の昼ご飯）",
        type: ApplicationCommandOptionType.String,
        required: false,
      },
    ],
  },
  async execute(interaction) {
    const rawChoices = interaction.options.getString("choices") || "";
    const rawTitle = interaction.options.getString("title") || "ランダム抽選結果";
    const title = rawTitle.length > 256 ? rawTitle.slice(0, 253) + "..." : rawTitle;

    const choices = rawChoices.trim().split(/\s+/).filter(c => c.length > 0);

    if (choices.length < 2) {
      return interaction.reply({
        content: "スペースで区切って2つ以上の選択肢を入力してください。\n例: `/random choices: カレー ラーメン 寿司`",
        ephemeral: true,
      });
    }

    const randomChoice = choices[Math.floor(Math.random() * choices.length)];
    const safeChoice = randomChoice.length > 1000 ? randomChoice.slice(0, 1000) + "..." : randomChoice;

    let choicesList = choices.map(c => `• ${c}`).join("\n");
    if (choicesList.length > 1000) {
      choicesList = choicesList.slice(0, 1000) + "\n...";
    }

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle(title)
      .addFields(
        { name: "選ばれた項目", value: `**${safeChoice}**` },
        { name: "選択肢一覧", value: choicesList }
      )
      .setFooter({ text: `全 ${choices.length} 件から選定` })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};
