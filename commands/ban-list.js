const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");

module.exports = {
  data: {
    name: "ban-list",
    description: "Banされたメンバーのリストを表示します",
  },
  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({ content: "このコマンドはサーバー内で使用してください。", ephemeral: true });
      return;
    }

    const member = interaction.member;

    if (!member.permissions.has(PermissionFlagsBits.BanMembers)) {
      await interaction.reply({ content: "必要な権限（メンバーをBAN）がありません。", ephemeral: true });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    const guild = interaction.guild;

    try {
      const bannedMembers = await guild.bans.fetch();
      if (bannedMembers.size === 0) {
        await interaction.editReply({ content: "Banされたメンバーはいません。" });
        return;
      }

      let description = "";
      let count = 0;
      const MAX_LENGTH = 3800; // 4096文字制限に余裕をもたせる

      for (const [, ban] of bannedMembers) {
        const username = ban.user.tag.replace(/#0$/, '');
        const entry = `**${username}** (${ban.user.id})\n理由: ${ban.reason || "なし"}\n\n`;
        if (description.length + entry.length > MAX_LENGTH) {
          const remaining = bannedMembers.size - count;
          description += `...他 ${remaining} 人のBANメンバーがいます。`;
          break;
        }
        description += entry;
        count++;
      }

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle(`Banリスト (合計: ${bannedMembers.size}人)`)
        .setDescription(description || "リストが空です。");

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error("Banリスト取得エラー:", error);
      await interaction.editReply({ content: "Banリストを取得できませんでした。BotにBANの閲覧権限があるか確認してください。" });
    }
  },
};
