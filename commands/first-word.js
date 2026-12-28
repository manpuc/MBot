const { EmbedBuilder } = require("discord.js");

module.exports = {
  data: {
    name: "first-word",
    description: "チャンネルで最初に送信されたメッセージのリンクを表示します",
  },
  async execute(interaction) {
    if (!interaction.guild) {
      return interaction.reply({ content: "サーバー内のテキストチャンネルで使用してください。", ephemeral: true });
    }

    const channel = interaction.channel;
    if (!channel || !channel.isTextBased()) {
      return interaction.reply({ content: "テキストチャンネルで使用してください。", ephemeral: true });
    }

    try {
      const messages = await channel.messages.fetch({ limit: 1, after: 0 });
      const firstMessage = messages.first();

      if (!firstMessage) {
        return interaction.reply({ content: "メッセージがまだ送信されていません。", ephemeral: true });
      }

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle("チャンネルの最初のメッセージ")
        .setDescription(`[ここをクリックして最初のメッセージを開く](https://discord.com/channels/${interaction.guild.id}/${channel.id}/${firstMessage.id})`)
        .setFooter({ text: `送信者: ${firstMessage.author?.tag || "不明"}` })
        .setTimestamp(firstMessage.createdAt);

      await interaction.reply({ embeds: [embed], ephemeral: true });
    } catch (err) {
      console.error("first-wordエラー:", err);
      const errEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription(`最初のメッセージの取得に失敗しました: ${err.message}`);
      await interaction.reply({ embeds: [errEmbed], ephemeral: true });
    }
  },
};
