const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");
const axios = require("axios");

module.exports = {
  data: {
    name: "count",
    description: "指定されたテキストまたはファイルの文字数をカウントします",
    options: [
      {
        name: "text",
        description: "文字数を数えたい文章",
        type: ApplicationCommandOptionType.String,
        required: false,
      },
      {
        name: "file",
        description: "文字数を数えたいテキストファイル (.txt)",
        type: ApplicationCommandOptionType.Attachment,
        required: false,
      },
    ],
  },
  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    let content = interaction.options.getString("text");
    const file = interaction.options.getAttachment("file");

    const MAX_FILE_SIZE = 1024 * 1024; // 1MB

    if (!content && file) {
      if (!file.name || !file.name.toLowerCase().endsWith(".txt")) {
        return interaction.editReply("テキストファイル (.txt) のみ対応しています。");
      }
      if (typeof file.size === "number" && file.size > MAX_FILE_SIZE) {
        return interaction.editReply("ファイルサイズは 1MB 以下にしてください。");
      }
      try {
        const res = await axios.get(file.url, {
          timeout: 8000,
          maxContentLength: MAX_FILE_SIZE,
          responseType: "text",
          transformResponse: [(data) => data],
        });
        content = typeof res.data === "string" ? res.data : JSON.stringify(res.data);
      } catch {
        return interaction.editReply("添付ファイルの読み込みに失敗しました。");
      }
    }

    if (!content) {
      return interaction.editReply("テキストを入力するか、テキストファイルを添付してください。");
    }

    const totalChars = content.length;
    const charsWithoutSpaces = content.replace(/\s+/g, "").length;
    const lineCount = content.split(/\r\n|\r|\n/).length;

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle("文字数カウント結果")
      .addFields(
        { name: "文字数（空白含む）", value: `**${totalChars.toLocaleString()}** 文字`, inline: true },
        { name: "文字数（空白除く）", value: `**${charsWithoutSpaces.toLocaleString()}** 文字`, inline: true },
        { name: "行数", value: `**${lineCount.toLocaleString()}** 行`, inline: true }
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
