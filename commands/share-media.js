const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");
const axios = require("axios");
const apiKey = process.env.YOUTUBE_API_KEY;

function extractVideoIdFromUrl(url) {
  const regExp = /^(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const match = url.match(regExp);
  return match ? match[1] : null;
}

async function getYouTubeVideoInfo(videoUrl) {
  if (!apiKey) return null;
  try {
    const videoId = extractVideoIdFromUrl(videoUrl);
    if (!videoId) return null;

    const apiUrl = `https://www.googleapis.com/youtube/v3/videos?id=${videoId}&key=${apiKey}&part=snippet`;
    const response = await axios.get(apiUrl, { timeout: 5000 });
    const videoInfo = response.data;

    if (videoInfo && videoInfo.items && videoInfo.items.length > 0 && videoInfo.items[0].snippet) {
      return {
        channelTitle: videoInfo.items[0].snippet.channelTitle,
        videoTitle: videoInfo.items[0].snippet.title,
        videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
        thumbnailUrl: videoInfo.items[0].snippet.thumbnails.high?.url || videoInfo.items[0].snippet.thumbnails.default.url,
        isYouTubeVideo: true,
      };
    }
    return null;
  } catch (error) {
    console.error("YouTube動画情報取得エラー:", error);
    return null;
  }
}

module.exports = {
  data: {
    name: "share-media",
    description: "画像またはYouTube動画の情報をチャンネルに共有・送信します",
    options: [
      {
        name: "url",
        description: "共有したい画像またはYouTube動画のURL",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
      {
        name: "anonymous",
        description: "匿名（送信者名を隠して）で送信するか（デフォルト: false）",
        type: ApplicationCommandOptionType.Boolean,
        required: false,
      },
      {
        name: "description",
        description: "添えたい説明文（任意）",
        type: ApplicationCommandOptionType.String,
        required: false,
      },
    ],
  },
  async execute(interaction) {
    const mediaUrl = interaction.options.getString("url");
    const isAnonymous = interaction.options.getBoolean("anonymous") ?? false;
    const description = interaction.options.getString("description");

    const videoInfo = await getYouTubeVideoInfo(mediaUrl);

    const embed = new EmbedBuilder().setColor("#E841C4");
    if (description) {
      embed.setDescription(description);
    }
    if (!isAnonymous) {
      embed.setFooter({ text: `送信者: ${interaction.user.tag}`, iconURL: interaction.user.displayAvatarURL() });
    }

    if (videoInfo && videoInfo.isYouTubeVideo) {
      embed.setImage(videoInfo.thumbnailUrl);
      embed.setTitle(videoInfo.channelTitle);
      embed.addFields(
        { name: "動画タイトル", value: videoInfo.videoTitle },
        { name: "リンク", value: `[動画を開く](${videoInfo.videoUrl})` }
      );

      await interaction.reply({ embeds: [embed] });
    } else {
      embed.setImage(mediaUrl);

      try {
        await interaction.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
        await interaction.reply({ content: "メディアを共有しました。", ephemeral: true });
      } catch (error) {
        console.error("メディア共有エラー:", error);
        const errorEmbed = new EmbedBuilder()
          .setColor("#E74C3C")
          .setTitle("エラー")
          .setDescription("画像または動画の送信に失敗しました。有効なURLか確認してください。");
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },
};
