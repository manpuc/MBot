const { EmbedBuilder } = require("discord.js");

module.exports = {
  data: {
    name: "memo",
    description: "DMでメモの記録セッションを開始します（60秒間、'end'で終了）",
  },
  async execute(interaction) {
    const user = interaction.user;

    const embedStart = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle("メモセッションを開始しました")
      .setDescription(
        "送信したメッセージをメモとして記録します（60秒間有効）。\n記録を終了してまとめるには `end` と送信してください。"
      )
      .setTimestamp();

    let dm;
    try {
      dm = await user.send({ embeds: [embedStart] });
    } catch {
      return interaction.reply({
        content: "DMを送信できませんでした。サーバー設定で「ダイレクトメッセージを許可」しているか確認してください。",
        ephemeral: true,
      });
    }

    const embedResponse = new EmbedBuilder()
      .setColor("#2ECC71")
      .setDescription("DMでメモセッションを開始しました。DMを確認してください。");

    await interaction.reply({ embeds: [embedResponse], ephemeral: true });

    const collector = dm.channel.createMessageCollector({
      filter: m => m.author.id === user.id,
      time: 60000,
    });

    let memoText = "";
    collector.on("collect", message => {
      if (message.content.toLowerCase().trim() === "end") {
        return collector.stop("user_ended");
      }
      memoText += `• ${message.content}\n`;
    });

    collector.on("end", () => {
      const description = memoText
        ? (memoText.length > 4096 ? memoText.slice(0, 4000) + "\n...(長すぎるため省略)" : memoText)
        : "※記録されたメモはありませんでした。";
      const embedMemo = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle(`メモ記録結果 (${new Date().toLocaleString("ja-JP")})`)
        .setDescription(description)
        .setTimestamp();

      user.send({ embeds: [embedMemo] }).catch(() => { });
    });
  },
};
