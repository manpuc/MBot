const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");
const axios = require("axios");
const { validateSafeUrl } = require("../utils/ssrfValidator");

module.exports = {
  data: {
    name: "outage-check",
    description: "指定されたURLのサーバーの応答を確認します",
    options: [
      {
        name: "url",
        description: "チェックするサーバーのURL",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
    ],
  },
  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    let rawUrl = interaction.options.getString("url");
    if (!/^https?:\/\//i.test(rawUrl)) {
      rawUrl = "http://" + rawUrl;
    }

    let safeUrl;
    try {
      safeUrl = await validateSafeUrl(rawUrl);
    } catch (validationError) {
      const embed = new EmbedBuilder()
        .setColor("#FF0000")
        .setTitle("入力エラー")
        .setDescription(validationError.message);
      return interaction.editReply({ embeds: [embed] });
    }

    try {
      const response = await axios.get(safeUrl, {
        timeout: 5000,
        maxRedirects: 3,
        validateStatus: () => true // どんなステータスコードでも応答があれば成功とみなす
      });

      const isSuccess = response.status >= 200 && response.status < 400;

      const embed = new EmbedBuilder()
        .setColor(isSuccess ? "#2ECC71" : "#F1C40F")
        .setTitle("サーバーステータス")
        .addFields(
          { name: "URL", value: safeUrl },
          { name: "ステータス", value: `**応答あり (${response.status} ${response.statusText || ""})**` }
        )
        .setFooter({ text: "応答を正常に取得しました" });
      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      const embed = new EmbedBuilder()
        .setColor("#FF0000")
        .setTitle("サーバーステータス")
        .addFields(
          { name: "URL", value: safeUrl },
          { name: "結果", value: "**オフライン または 応答なし**" },
          { name: "エラー内容", value: `\`${error.message}\`` }
        )
        .setFooter({ text: "5秒以内に応答がない場合オフラインと判定します" });
      await interaction.editReply({ embeds: [embed] });
    }
  },
};
