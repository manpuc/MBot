const { EmbedBuilder, ApplicationCommandOptionType, PermissionsBitField, ChannelType } = require("discord.js");

module.exports = {
  data: {
    name: "slowmode",
    description: "チャンネルのスローモード（低速モード）を設定または解除します",
    options: [
      {
        name: "seconds",
        description: "発言間隔の秒数（0秒でスローモード解除、最大21600秒/6時間）",
        type: ApplicationCommandOptionType.Integer,
        required: true,
        min_value: 0,
        max_value: 21600,
      },
      {
        name: "channel",
        description: "対象チャンネル（未指定時は現在のチャンネル）",
        type: ApplicationCommandOptionType.Channel,
        channel_types: [ChannelType.GuildText, ChannelType.PublicThread, ChannelType.PrivateThread],
        required: false,
      },
    ],
  },
  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({ content: "このコマンドはサーバー内でのみ使用できます。", ephemeral: true });
    }

    const targetChannel = interaction.options.getChannel("channel") || interaction.channel;
    const seconds = interaction.options.getInteger("seconds");

    if (seconds < 0 || seconds > 21600) {
      return interaction.reply({
        content: "秒数は 0〜21600 の範囲で指定してください。",
        ephemeral: true,
      });
    }

    if (!targetChannel || typeof targetChannel.setRateLimitPerUser !== "function") {
      return interaction.reply({
        content: "指定されたチャンネルではスローモードを設定できません。",
        ephemeral: true,
      });
    }

    if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageChannels)) {
      return interaction.reply({
        content: "このコマンドを実行するには [チャンネルの管理] 権限が必要です。",
        ephemeral: true,
      });
    }

    const botMember = interaction.guild.members.me;
    if (!botMember || !botMember.permissionsIn(targetChannel).has(PermissionsBitField.Flags.ManageChannels)) {
      return interaction.reply({
        content: `${targetChannel} でチャンネルを管理する権限がBotにありません。`,
        ephemeral: true,
      });
    }

    try {
      await targetChannel.setRateLimitPerUser(seconds, `実行者: ${interaction.user.tag}`);

      let description;
      let title;
      if (seconds === 0) {
        title = "スローモードを解除しました";
        description = `${targetChannel} の低速モードを無効化しました。メンバーは通常通り連続投稿できます。`;
      } else {
        title = "スローモードを設定しました";
        const formatTime = (s) => {
          if (s >= 3600) return `${Math.floor(s / 3600)}時間${s % 3600 ? ` ${Math.floor((s % 3600) / 60)}分` : ""}`;
          if (s >= 60) return `${Math.floor(s / 60)}分${s % 60 ? ` ${s % 60}秒` : ""}`;
          return `${s}秒`;
        };
        description = `${targetChannel} の発言クールダウンを **${formatTime(seconds)}**（${seconds}秒）に設定しました。`;
      }

      const embed = new EmbedBuilder()
        .setColor(seconds === 0 ? "#2ECC71" : "#F1C40F")
        .setTitle(title)
        .setDescription(description)
        .setFooter({ text: `設定者: ${interaction.user.tag}` })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } catch (err) {
      console.error("Slowmode error:", err);
      await interaction.reply({
        content: `スローモードの設定中にエラーが発生しました: ${err.message}`,
        ephemeral: true,
      });
    }
  },
};
