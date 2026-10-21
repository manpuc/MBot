const { ApplicationCommandOptionType } = require("discord.js");

module.exports = {
  data: {
    name: "say",
    description: "指定したテキストをBot代理でチャンネルに送信します",
    options: [
      {
        name: "text",
        description: "送信するテキスト（最大2000文字）",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
    ],
  },
  async execute(interaction) {
    const text = interaction.options.getString("text");

    if (!text || text.trim() === "") {
      return interaction.reply({ content: "送信するテキストを入力してください。", ephemeral: true });
    }

    if (text.length > 2000) {
      return interaction.reply({ content: "テキストは2000文字以内で入力してください。", ephemeral: true });
    }

    try {
      await interaction.channel.send({
        content: text,
        allowedMentions: { parse: [] },
      });

      await interaction.reply({ content: "メッセージを送信しました。", ephemeral: true });
    } catch (err) {
      const errMsg = `送信中にエラーが発生しました: ${err.message}`;
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content: errMsg, ephemeral: true });
      } else {
        await interaction.reply({ content: errMsg, ephemeral: true });
      }
    }
  },
};
