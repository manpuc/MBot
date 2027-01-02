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
      .setThumbnail(targetUser.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: "ユーザー名", value: (targetUser.tag || targetUser.username || "").replace(/#0$/, ""), inline: true },
        { name: "ユーザーID", value: targetUser.id, inline: true },
        { name: "アカウント種別", value: targetUser.bot ? "Bot" : "ユーザー", inline: true },
        { name: "アカウント作成日", value: `<t:${createdUnix}:F> (<t:${createdUnix}:R>)`, inline: false }
      );

    if (interaction.inGuild()) {
      try {
        const member = await interaction.guild.members.fetch(targetUser.id);
        const joinedValue = typeof member.joinedTimestamp === "number"
          ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:F> (<t:${Math.floor(member.joinedTimestamp / 1000)}:R>)`
          : "取得不可";

        const roles = member.roles.cache
          .filter(r => r.name !== "@everyone")
          .sort((a, b) => b.position - a.position)
          .map(r => r.toString());

        const MAX_ROLES_LENGTH = 950;
        let rolesText = "";
        let shownCount = 0;
        for (const roleStr of roles) {
          const nextText = rolesText ? `${rolesText}, ${roleStr}` : roleStr;
          if (nextText.length > MAX_ROLES_LENGTH) {
            const remaining = roles.length - shownCount;
            const suffix = `...他 ${remaining}件`;
            rolesText = rolesText ? `${rolesText}${suffix}` : suffix;
            break;
          }
          rolesText = nextText;
          shownCount++;
        }

        embed.addFields(
          { name: "サーバー参加日", value: joinedValue, inline: false },
          { name: "サーバーニックネーム", value: member.nickname || "なし", inline: true },
          { name: "最高ロール", value: member.roles.highest ? member.roles.highest.toString() : "なし", inline: true },
          { name: `ロール一覧 (${roles.length})`, value: rolesText || "なし", inline: false }
        );
      } catch {
        embed.setFooter({ text: "※このユーザーは現在サーバーに参加していません。" });
      }
    }

    await interaction.reply({ embeds: [embed] });
  },
};
