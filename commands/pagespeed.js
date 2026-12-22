const { EmbedBuilder } = require("discord.js");
const axios = require("axios");
const { handleCommandError } = require("../middleware/errorHandler");

module.exports = {
  data: {
    name: "pagespeed",
    description: "Google PageSpeed Insights でウェブサイトのパフォーマンスを詳細分析します",
    options: [
      {
        name: "url",
        description: "測定したいURL (例: https://google.com)",
        type: 3,
        required: true,
      },
    ],
  },
  async execute(interaction) {
    const url = interaction.options.getString("url");
    const apiKey = process.env.PAGESPEED_API_KEY;
    const commandName = 'pagespeed';

    if (!apiKey) {
      return interaction.reply({
        content: "`PAGESPEED_API_KEY` が設定されていません。.envファイルを確認してください。",
        ephemeral: true,
      });
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(url);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("Unsupported protocol");
      }
    } catch {
      return interaction.reply({
        content: "正しい形式のURLを入力してください (http:// または https:// で始まる必要があります)",
        ephemeral: true,
      });
    }

    // 自分にのみ見えるように予約
    await interaction.deferReply({ ephemeral: true });

    try {
      // モバイルとデスクトップの両方を並行してリクエスト (60秒タイムアウト)
      const [mobileResult, desktopResult] = await Promise.all([
        fetchPageSpeed(parsedUrl.href, "mobile", apiKey, 60000),
        fetchPageSpeed(parsedUrl.href, "desktop", apiKey, 60000),
      ]);

      const m = mobileResult?.lighthouseResult;
      const d = desktopResult?.lighthouseResult;
      if (!m?.categories || !d?.categories) {
        throw new Error("PageSpeed API returned incomplete lighthouse results.");
      }

      const toScore = (cat) => (typeof cat?.score === "number" ? Math.round(cat.score * 100) : null);
      const fmtScore = (score) => (score === null ? "N/A" : String(score));

      const scores = {
        mobile: {
          perf: toScore(m.categories.performance),
          acc: toScore(m.categories.accessibility),
          seo: toScore(m.categories.seo),
        },
        desktop: {
          perf: toScore(d.categories.performance),
          acc: toScore(d.categories.accessibility),
          seo: toScore(d.categories.seo),
        },
      };

      const getColor = (score) => (score === null ? "#95A5A6" : score >= 90 ? "#2ECC71" : score >= 50 ? "#F1C40F" : "#E74C3C");

      const truncate = (str, max) => (str.length > max ? str.slice(0, max - 3) + "..." : str);

      const getSuggestions = (lighthouseResult, category) => {
        const auditRefs = lighthouseResult?.categories?.[category]?.auditRefs;
        const audits = lighthouseResult?.audits;
        if (!Array.isArray(auditRefs) || !audits) {
          return "データを取得できませんでした。";
        }
        const text = auditRefs
          .filter(ref => audits[ref.id] && audits[ref.id].score !== null && audits[ref.id].score !== undefined && audits[ref.id].score < 0.9)
          .sort((a, b) => (audits[a.id].score || 0) - (audits[b.id].score || 0))
          .slice(0, 3)
          .map(ref => `• **${audits[ref.id].title}**${audits[ref.id].displayValue ? ` (${audits[ref.id].displayValue})` : ""}`)
          .join("\n") || "特に大きな問題は見つかりませんでした。";
        return truncate(text, 1024);
      };

      const embed = new EmbedBuilder()
        .setColor(getColor(scores.mobile.perf))
        .setTitle(truncate(`PageSpeed 分析結果: ${parsedUrl.href}`, 256))
        .setURL(`https://pagespeed.web.dev/analysis?url=${encodeURIComponent(parsedUrl.href)}`)
        .addFields(
          { name: "パフォーマンス", value: `モバイル: **${fmtScore(scores.mobile.perf)}** / 100\nデスクトップ: **${fmtScore(scores.desktop.perf)}** / 100` },
          { name: "改善案 (モバイル)", value: getSuggestions(m, "performance") },
          { name: "アクセシビリティ", value: `モバイル: **${fmtScore(scores.mobile.acc)}** / 100\nデスクトップ: **${fmtScore(scores.desktop.acc)}** / 100`, inline: true },
          { name: "SEO", value: `モバイル: **${fmtScore(scores.mobile.seo)}** / 100\nデスクトップ: **${fmtScore(scores.desktop.seo)}** / 100`, inline: true },
          { name: "アクセシビリティ改善案", value: getSuggestions(m, "accessibility") },
          { name: "SEO改善案", value: getSuggestions(m, "seo") }
        )
        .setTimestamp()
        .setFooter({ text: "MBot PageSpeed Service" });

      await interaction.editReply({ embeds: [embed] });

      // 成功時にカウントリセット
      await handleCommandError(interaction, null, commandName);

    } catch (error) {
      // 共通エラー処理の呼び出し
      await handleCommandError(interaction, error, commandName);
    }
  },
};

/**
 * PageSpeed Insights APIを呼び出す関数
 */
async function fetchPageSpeed(url, strategy, apiKey, timeout) {
  const endpoint = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
  const params = {
    url,
    key: apiKey,
    strategy,
    category: ["performance", "accessibility", "seo"],
    locale: "ja",
  };

  const response = await axios.get(endpoint, { 
    params,
    paramsSerializer: { indexes: null },
    timeout
  });
  return response.data;
}
