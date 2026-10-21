const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");

module.exports = {
  data: {
    name: "user-info",
    description: "指定したユーザー（または自分）のアカウント・参加日情報を表示します",
    options: [
      {
        name: "user",
        description: "情報を確認したいユーザー（未指定時は自分）",
        type: ApplicationCommandOptionType.User,
        required: false,
      },
    ],
  },
  async execute(interaction) {
    const targetUser = interaction.options.getUser("user") || interaction.user;

    const createdUnix = Math.floor(targetUser.createdTimestamp / 1000);
    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle(`${targetUser.username} のユーザー情報`)
      .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }))
      .addFields(
        { name: "ユーザー名", value: targetUser.tag.replace(/#0$/, ''), inline: true },
        { name: "ユーザーID", value: targetUser.id, inline: true },
        { name: "アカウント種別", value: targetUser.bot ? "Bot" : "ユーザー", inline: true },
        { name: "アカウント作成日", value: `<t:${createdUnix}:F> (<t:${createdUnix}:R>)`, inline: false }
      );

    if (interaction.inGuild()) {
      try {
        const member = await interaction.guild.members.fetch(targetUser.id);
        const joinedUnix = Math.floor(member.joinedTimestamp / 1000);

        const roles = member.roles.cache
          .filter(r => r.name !== "@everyone")
          .sort((a, b) => b.position - a.position)
          .map(r => r.toString());

        let rolesText = roles.join(", ");
        if (rolesText.length > 800) {
          rolesText = rolesText.slice(0, 800) + "...他";
        }

        embed.addFields(
          { name: "サーバー参加日", value: `<t:${joinedUnix}:F> (<t:${joinedUnix}:R>)`, inline: false },
          { name: "サーバーニックネーム", value: member.nickname || "なし", inline: true },
          { name: "最高ロール", value: member.roles.highest.toString(), inline: true },
          { name: `ロール一覧 (${roles.length})`, value: rolesText || "なし", inline: false }
        );
      } catch {
        embed.setFooter({ text: "※このユーザーは現在サーバーに参加していません。" });
      }
    }

    await interaction.reply({ embeds: [embed] });
  },
};
