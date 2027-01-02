const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");

const activeGiveaways = new Map();

module.exports = {
  data: {
    name: "lottery",
    description: "抽選（プレゼント企画）を開始します",
    options: [
      {
        name: "title",
        description: "抽選のタイトル",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
      {
        name: "explanatory",
        description: "抽選の説明文",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
      {
        name: "time",
        description: "締め切りまでの時間（分、最大1440分）",
        type: ApplicationCommandOptionType.Integer,
        required: true,
        min_value: 1,
        max_value: 1440,
      },
    ],
  },
  async execute(interaction) {
    const title = interaction.options.getString("title") || "";
    const explanatory = interaction.options.getString("explanatory") || "";
    const time = interaction.options.getInteger("time");

    if (!Number.isInteger(time) || time <= 0 || time > 1440) {
      return interaction.reply({
        content: "時間は 1分 〜 1440分（24時間）の間で指定してください。",
        ephemeral: true,
      });
    }

    if (!interaction.channel) {
      return interaction.reply({
        content: "この場所では抽選を開始できません。",
        ephemeral: true,
      });
    }

    const safeTitle = title.length > 240 ? title.slice(0, 237) + "..." : title;
    const safeExplanatory = explanatory.length > 3800 ? explanatory.slice(0, 3797) + "..." : explanatory;

    const endTimestamp = Math.floor(Date.now() / 1000) + time * 60;

    const embed = new EmbedBuilder()
      .setTitle(`抽選: ${safeTitle}`)
      .setColor(15221188)
      .setDescription(`${safeExplanatory}\n\nリアクションを押して参加！\n終了時刻: <t:${endTimestamp}:R> (<t:${endTimestamp}:f>)`)
      .setFooter({ text: `主催者: ${interaction.user.tag}` });

    // インタラクションには即座に応答（3秒ルール回避）
    const pollMessage = await interaction.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    await interaction.reply({ content: `抽選「${safeTitle}」を開始しました。`, ephemeral: true });

    try {
      await pollMessage.react("🎫");
    } catch (e) {
      console.error("リアクションの付与に失敗:", e);
    }

    activeGiveaways.set(pollMessage.id, {
      title: safeTitle,
      channelId: interaction.channel.id,
      endTime: Date.now() + time * 60 * 1000,
    });

    // タイマー終了処理（非同期で実行）
    setTimeout(async () => {
      activeGiveaways.delete(pollMessage.id);
      try {
        const fetchedMsg = await interaction.channel.messages.fetch(pollMessage.id).catch(() => null);
        if (!fetchedMsg) return;

        const reaction = fetchedMsg.reactions.cache.get("🎫");
        if (!reaction) return;

        const users = await reaction.users.fetch();
        // ボットを除外
        const validParticipants = users.filter(u => !u.bot);

        if (validParticipants.size === 0) {
          const noWinnerEmbed = new EmbedBuilder()
            .setTitle(`抽選結果: ${safeTitle}`)
            .setColor("#FF0000")
            .setDescription("参加者がいなかったため、当選者はいませんでした。");
          return fetchedMsg.reply({ embeds: [noWinnerEmbed] });
        }

        const winner = validParticipants.random();
        const winnerEmbed = new EmbedBuilder()
          .setTitle(`抽選結果: ${safeTitle}`)
          .setColor(15221188)
          .setDescription(`当選者は **${winner}** (<@${winner.id}>) です。`);

        await fetchedMsg.reply({ embeds: [winnerEmbed] });
      } catch (err) {
        console.error("抽選終了処理中にエラーが発生:", err);
      }
    }, time * 60 * 1000);
  },
};
