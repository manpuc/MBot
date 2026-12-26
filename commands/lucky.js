const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ComponentType,
} = require("discord.js");

function formatPercent(num) {
  if (num >= 0.01) return `${num.toFixed(2)}%`;
  return num.toExponential(2).replace("e-", " × 10^-") + " %";
}

function generateButtons() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("0").setLabel("0").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("1").setLabel("1").setStyle(ButtonStyle.Primary)
    ),
  ];
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("lucky")
    .setDescription("50%の選択肢（0または1）を連続で当て続ける運試しサバイバルゲームを開始します"),

  async execute(interaction) {
    await interaction.deferReply();

    let round = 1;
    let isGameOver = false;

    const reply = await interaction.editReply({
      embeds: [
        new EmbedBuilder()
          .setColor("#E841C4")
          .setTitle("運試しサバイバル")
          .setDescription(
            `**Round 1 / 32**\n成功確率：**50%**\n\n**10秒以内に 0 または 1 を選択してください**`
          )
          .setTimestamp(),
      ],
      components: generateButtons(),
    });

    const collector = reply.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 1000 * 60 * 5,
    });

    let roundTimeout = setTimeout(() => endGameTimeout(interaction, round), 10000);

    collector.on("collect", async btn => {
      try {
        if (btn.user.id !== interaction.user.id) {
          return await btn.reply({ content: "これは他のユーザーのゲームです！", ephemeral: true });
        }

        if (isGameOver) return;
        if (btn.customId !== "0" && btn.customId !== "1") return;

        clearTimeout(roundTimeout);

        const chosen = btn.customId;
        const hit = Math.random() < 0.5 ? "0" : "1";
        const successRounds = round - 1;
        const successRate = (1 / (2 ** successRounds)) * 100;

        if (chosen !== hit) {
          isGameOver = true;
          await btn.update({
            embeds: [
              new EmbedBuilder()
                .setColor("#E74C3C")
                .setTitle("Game Over")
                .setDescription(
                  `**${successRounds} ラウンド成功！**` +
                  (successRounds > 0 ? `\nここまでの達成確率：**${formatPercent(successRate)}**` : "") +
                  `\n残念！次はもっと上を目指そう！`
                )
                .setTimestamp(),
            ],
            components: [],
          });
          collector.stop();
          return;
        }

        if (round >= 32) {
          isGameOver = true;
          const clearRate = (1 / (2 ** round)) * 100;
          await btn.update({
            embeds: [
              new EmbedBuilder()
                .setColor("#2ECC71")
                .setTitle("完全制覇！全32ラウンドクリア！")
                .setDescription(
                  `**全32ラウンド成功！**\n` +
                  `達成確率：**${formatPercent(clearRate)}**\n` +
                  `驚異的な強運の持ち主です！おめでとうございます！`
                )
                .setTimestamp(),
            ],
            components: [],
          });
          collector.stop();
          return;
        }

        round++;
        const nextSuccessRate = (1 / (2 ** (round - 1))) * 100;

        await btn.update({
          embeds: [
            new EmbedBuilder()
              .setColor("#E841C4")
              .setTitle("正解！ナイス！")
              .setDescription(
                `**Round ${round} / 32**\n` +
                `ここまでの達成確率：**${formatPercent(nextSuccessRate)}**\n\n**10秒以内に 0 または 1 を選択してください**`
              )
              .setTimestamp(),
          ],
          components: generateButtons(),
        });

        roundTimeout = setTimeout(() => endGameTimeout(interaction, round), 10000);
      } catch (err) {
        console.error("Lucky interaction error:", err);
      }
    });

    collector.on("end", () => {
      clearTimeout(roundTimeout);
    });

    function endGameTimeout(inter, roundNum) {
      isGameOver = true;
      const successRounds = roundNum - 1;
      const successRate = (1 / (2 ** successRounds)) * 100;

      inter.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor("#E74C3C")
            .setTitle("Time Up")
            .setDescription(
              `**10秒以内に選択がなかったため終了しました。**\n` +
              `**${successRounds} ラウンド成功！**` +
              (successRounds > 0 ? `\n達成確率：**${formatPercent(successRate)}**` : "")
            )
            .setTimestamp(),
        ],
        components: [],
      }).catch(() => {});
      collector.stop();
    }
  },
};
