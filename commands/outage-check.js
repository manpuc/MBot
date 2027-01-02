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

    let rawUrl = (interaction.options.getString("url") || "").trim();
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl)) {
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

    const MAX_REDIRECTS = 3;
    let currentUrl = safeUrl;
    try {
      let response;
      for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
        response = await axios.get(currentUrl, {
          timeout: 5000,
          maxRedirects: 0,
          responseType: "stream",
          validateStatus: () => true, // どんなステータスコードでも応答があれば成功とみなす
        });
        response.data?.destroy?.();

        const location = response.headers?.location;
        if (response.status >= 300 && response.status < 400 && location) {
          if (redirects === MAX_REDIRECTS) {
            throw new Error("リダイレクト回数が上限を超えました。");
          }
          const nextUrl = new URL(location, currentUrl).href;
          currentUrl = await validateSafeUrl(nextUrl);
          continue;
        }
        break;
      }

      const isSuccess = response.status >= 200 && response.status < 400;
      const displayUrl = currentUrl.length > 1024 ? currentUrl.slice(0, 1021) + "..." : currentUrl;

      const embed = new EmbedBuilder()
        .setColor(isSuccess ? "#2ECC71" : "#F1C40F")
        .setTitle("サーバーステータス")
        .addFields(
          { name: "URL", value: displayUrl },
          { name: "ステータス", value: `**応答あり (${response.status} ${response.statusText || ""})**` }
        )
        .setFooter({ text: "応答を正常に取得しました" });
      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      const displayUrl = currentUrl.length > 1024 ? currentUrl.slice(0, 1021) + "..." : currentUrl;
      const embed = new EmbedBuilder()
        .setColor("#FF0000")
        .setTitle("サーバーステータス")
        .addFields(
          { name: "URL", value: displayUrl },
          { name: "結果", value: "**オフライン または 応答なし**" },
          { name: "エラー内容", value: `\`${String(error?.message || "不明なエラー").slice(0, 1000)}\`` }
        )
        .setFooter({ text: "5秒以内に応答がない場合オフラインと判定します" });
      await interaction.editReply({ embeds: [embed] });
    }
  },
};
