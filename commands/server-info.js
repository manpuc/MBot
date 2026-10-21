const { EmbedBuilder, ChannelType } = require("discord.js");

module.exports = {
  data: {
    name: "server-info",
    description: "サーバーの基本情報や参加人数、チャンネル数を表示します",
  },
  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({ content: "このコマンドはサーバー内でのみ使用できます。", ephemeral: true });
    }

    const guild = interaction.guild;
    const createdUnix = Math.floor(guild.createdTimestamp / 1000);

    const textChannels = guild.channels.cache.filter(c => c.type === ChannelType.GuildText).size;
    const voiceChannels = guild.channels.cache.filter(c => c.type === ChannelType.GuildVoice).size;
    const categories = guild.channels.cache.filter(c => c.type === ChannelType.GuildCategory).size;

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle(`${guild.name} のサーバー情報`)
      .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }))
      .addFields(
        { name: "サーバーID", value: `\`${guild.id}\``, inline: true },
        { name: "サーバー所有者", value: `<@${guild.ownerId}>`, inline: true },
        { name: "作成日", value: `<t:${createdUnix}:F> (<t:${createdUnix}:R>)`, inline: false },
        { name: "メンバー総数", value: `**${guild.memberCount.toLocaleString()}** 人`, inline: true },
        { name: "ロール数", value: `**${guild.roles.cache.size}** 個`, inline: true },
        { name: "絵文字・スタンプ数", value: `**${guild.emojis.cache.size}** 個`, inline: true },
        { name: "チャンネル構成", value: `テキスト: ${textChannels} / ボイス: ${voiceChannels} / カテゴリ: ${categories}`, inline: false }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};
