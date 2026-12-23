const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ComponentType } = require("discord.js");

const choices = ["ぐー", "ちょき", "ぱー"];

module.exports = {
  data: {
    name: "janken",
    description: "Botとじゃんけんで勝負します",
  },
  async execute(interaction) {
    let tieCount = 0;

    const buttons = choices.map(choice =>
      new ButtonBuilder()
        .setCustomId(choice)
        .setLabel(choice)
        .setStyle(ButtonStyle.Primary)
    );
    const buttonRow = new ActionRowBuilder().addComponents(buttons);

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle("じゃんけん勝負！")
      .setDescription("出す手を選んでください。");

    const replyMessage = await interaction.reply({ embeds: [embed], components: [buttonRow], fetchReply: true });

    const collector = replyMessage.createMessageComponentCollector({
      filter: i => i.user.id === interaction.user.id && choices.includes(i.customId),
      componentType: ComponentType.Button,
      time: 30000,
    });

    collector.on("collect", async i => {
      try {
        const userChoice = i.customId;
        const botChoice = choices[Math.floor(Math.random() * choices.length)];

        let result = "あいこ";

        if (
          (userChoice === "ぐー" && botChoice === "ちょき") ||
          (userChoice === "ちょき" && botChoice === "ぱー") ||
          (userChoice === "ぱー" && botChoice === "ぐー")
        ) {
          result = "あなたの勝ち！";
        } else if (userChoice !== botChoice) {
          result = "あなたの負け...";
        }

        if (result === "あいこ") {
          tieCount++;
          let comment = "もう一回！";
          if (tieCount >= 5 && tieCount <= 9) comment = "白熱しています！";
          else if (tieCount >= 10) comment = `10回連続あいこ！引き分けということで ${interaction.user.username} さんの勝ちです！`;

          const tieEmbed = new EmbedBuilder()
            .setColor("#F1C40F")
            .setTitle("あいこでしょ！")
            .setDescription(tieCount >= 10 ? comment : `あいこの回数: **${tieCount}** 回\n${comment}`);

          await i.update({ embeds: [tieEmbed], components: tieCount >= 10 ? [] : [buttonRow] });

          if (tieCount >= 10) collector.stop();
        } else {
          const isWin = result.includes("勝ち");
          const resultEmbed = new EmbedBuilder()
            .setColor(isWin ? "#2ECC71" : "#E74C3C")
            .setTitle("じゃんけん結果発表")
            .addFields(
              { name: `${interaction.user.username} の手`, value: userChoice, inline: true },
              { name: "Botの手", value: botChoice, inline: true },
              { name: "勝敗", value: `**${result}**`, inline: false }
            );

          if (tieCount > 0) {
            resultEmbed.addFields({ name: "あいこだった回数", value: `${tieCount} 回` });
          }

          await i.update({ embeds: [resultEmbed], components: [] });
          collector.stop();
        }
      } catch (err) {
        console.error("Janken interaction error:", err);
      }
    });

    collector.on("end", (collected, reason) => {
      if (reason === "time" && collected.size === 0) {
        const timeoutEmbed = new EmbedBuilder()
          .setColor("#E74C3C")
          .setTitle("じゃんけん")
          .setDescription("30秒以内に選択がなかったためタイムアウトしました。");
        replyMessage.edit({ embeds: [timeoutEmbed], components: [] }).catch(() => { });
      }
    });
  },
};
