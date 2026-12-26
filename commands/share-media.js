const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");
const axios = require("axios");
const { sanitizeText } = require("../utils/errorLogger");

function extractVideoIdFromUrl(url) {
  const regExp = /^(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const match = url.match(regExp);
  return match ? match[1] : null;
}

async function getYouTubeVideoInfo(videoUrl) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return null;
  try {
    const videoId = extractVideoIdFromUrl(videoUrl);
    if (!videoId) return null;

    const response = await axios.get("https://www.googleapis.com/youtube/v3/videos", {
      params: {
        id: videoId,
        key: apiKey,
        part: "snippet",
      },
      timeout: 5000,
    });
    const videoInfo = response.data;

    if (videoInfo && videoInfo.items && videoInfo.items.length > 0 && videoInfo.items[0].snippet) {
      const snippet = videoInfo.items[0].snippet;
      const thumbnails = snippet.thumbnails || {};
      const thumbnailUrl = thumbnails.high?.url || thumbnails.default?.url || null;
      return {
        channelTitle: snippet.channelTitle,
        videoTitle: snippet.title,
        videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
        thumbnailUrl,
        isYouTubeVideo: true,
      };
    }
    return null;
  } catch (error) {
    console.error("YouTube動画情報取得エラー:", error.response?.status || error.code || sanitizeText(error.message));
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
    const mediaUrl = (interaction.options.getString("url") || "").trim();
    const isAnonymous = interaction.options.getBoolean("anonymous") ?? false;
    const description = interaction.options.getString("description");

    let parsedUrl;
    try {
      parsedUrl = new URL(mediaUrl);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("Unsupported protocol");
      }
    } catch {
      const errorEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("有効な http:// または https:// のURLを入力してください。");
      return interaction.reply({ embeds: [errorEmbed], ephemeral: true });
    }

    const embed = new EmbedBuilder().setColor("#E841C4");
    if (description) {
      const safeDescription = description.length > 4096 ? description.slice(0, 4093) + "..." : description;
      embed.setDescription(safeDescription);
    }
    if (!isAnonymous) {
      embed.setFooter({ text: `送信者: ${interaction.user.tag}`, iconURL: interaction.user.displayAvatarURL() });
    }

    const isYouTubeWithKey = Boolean(extractVideoIdFromUrl(mediaUrl) && process.env.YOUTUBE_API_KEY);
    if (isYouTubeWithKey) {
      await interaction.deferReply();
      const videoInfo = await getYouTubeVideoInfo(mediaUrl);

      if (videoInfo && videoInfo.isYouTubeVideo) {
        if (videoInfo.thumbnailUrl) {
          embed.setImage(videoInfo.thumbnailUrl);
        }
        const safeChannelTitle = (videoInfo.channelTitle || "YouTube").slice(0, 256);
        const safeVideoTitle = (videoInfo.videoTitle || "タイトル不明").slice(0, 1024);
        embed.setTitle(safeChannelTitle);
        embed.addFields(
          { name: "動画タイトル", value: safeVideoTitle },
          { name: "リンク", value: `[動画を開く](${videoInfo.videoUrl})` }
        );

        return interaction.editReply({ embeds: [embed] });
      }
    }

    if (!interaction.channel) {
      const errorEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("この場所ではメディアを送信できません。");
      return interaction.deferred
        ? interaction.editReply({ embeds: [errorEmbed] })
        : interaction.reply({ embeds: [errorEmbed], ephemeral: true });
    }

    try {
      embed.setImage(parsedUrl.href);
      await interaction.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
      if (interaction.deferred) {
        await interaction.editReply({ content: "メディアを共有しました。" });
      } else {
        await interaction.reply({ content: "メディアを共有しました。", ephemeral: true });
      }
    } catch (error) {
      console.error("メディア共有エラー:", error?.response?.status || error?.code || sanitizeText(error?.message || ""));
      const errorEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("画像または動画の送信に失敗しました。有効なURLか確認してください。");
      if (interaction.deferred) {
        await interaction.editReply({ embeds: [errorEmbed] });
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },
};
