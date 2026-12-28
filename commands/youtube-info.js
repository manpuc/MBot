const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");
const axios = require("axios");
const { sanitizeText } = require("../utils/errorLogger");

function getVideoId(url) {
  const match = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function parseDuration(d) {
  if (!d) return "不明";
  const m = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m || (!m[1] && !m[2] && !m[3])) return "不明";
  const hours = m[1] ? `${m[1]}時間` : "";
  const mins = m[2] ? `${m[2]}分` : "0分";
  const secs = m[3] ? `${m[3]}秒` : "0秒";
  return `${hours}${mins}${secs}`;
}

module.exports = {
  getVideoId,
  parseDuration,
  data: {
    name: "youtube-info",
    description: "YouTube動画の詳細情報（タイトル、投稿者、再生時間など）を表示します",
    options: [
      {
        name: "url",
        description: "情報を取得したいYouTube動画のURL",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
    ],
  },
  async execute(interaction) {
    const url = interaction.options.getString("url");
    const videoId = getVideoId(url);

    if (!videoId) {
      const errEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("有効なYouTube動画のURLを入力してください。");
      return interaction.reply({ embeds: [errEmbed], ephemeral: true });
    }

    if (!process.env.YOUTUBE_API_KEY) {
      return interaction.reply({
        content: "`YOUTUBE_API_KEY` が設定されていません。.env を確認してください。",
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    try {
      const res = await axios.get("https://www.googleapis.com/youtube/v3/videos", {
        params: {
          id: videoId,
          part: "snippet,contentDetails",
          key: process.env.YOUTUBE_API_KEY,
        },
        timeout: 8000,
      });

      const video = res.data.items?.[0];
      if (!video) {
        const errEmbed = new EmbedBuilder()
          .setColor("#E74C3C")
          .setTitle("エラー")
          .setDescription("動画が見つかりませんでした。非公開または削除された可能性があります。");
        return interaction.editReply({ embeds: [errEmbed] });
      }

      const desc = video.snippet.description || "";
      const truncatedDesc = desc.length > 250 ? desc.slice(0, 250) + "..." : desc;

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle(video.snippet.title)
        .setURL(`https://www.youtube.com/watch?v=${videoId}`)
        .addFields(
          { name: "チャンネル", value: video.snippet.channelTitle, inline: true },
          { name: "公開日", value: new Date(video.snippet.publishedAt).toLocaleDateString("ja-JP"), inline: true },
          { name: "再生時間", value: parseDuration(video.contentDetails?.duration), inline: true }
        )
        .setDescription(truncatedDesc || "説明文はありません。")
        .setFooter({ text: `動画ID: ${videoId}` })
        .setTimestamp();

      const thumbnailUrl =
        video.snippet.thumbnails?.maxres?.url ||
        video.snippet.thumbnails?.high?.url ||
        video.snippet.thumbnails?.default?.url;
      if (thumbnailUrl) {
        embed.setThumbnail(thumbnailUrl);
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      console.error("YouTube動画情報取得エラー:", err.response?.status || err.code || sanitizeText(err.message));
      const errEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("動画情報の取得中にエラーが発生しました。時間をおいて再試行してください。");
      await interaction.editReply({ embeds: [errEmbed] });
    }
  },
};
