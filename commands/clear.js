const { EmbedBuilder, ApplicationCommandOptionType, PermissionsBitField } = require("discord.js");

module.exports = {
  data: {
    name: "clear",
    description: "チャンネル内のメッセージを一括削除します",
    options: [
      {
        name: "amount",
        description: "削除するメッセージ数（1〜100）",
        type: ApplicationCommandOptionType.Integer,
        required: true,
        minValue: 1,
        maxValue: 100,
      },
      {
        name: "user",
        description: "特定のユーザーのメッセージのみ削除したい場合に指定",
        type: ApplicationCommandOptionType.User,
        required: false,
      },
    ],
  },
  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({ content: "このコマンドはサーバー内でのみ使用できます。", ephemeral: true });
    }

    if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageMessages)) {
      return interaction.reply({
        content: "このコマンドを実行するには [メッセージの管理] 権限が必要です。",
        ephemeral: true,
      });
    }

    const botMember = interaction.guild.members.me;
    if (!botMember.permissionsIn(interaction.channel).has(PermissionsBitField.Flags.ManageMessages)) {
      return interaction.reply({
        content: "このチャンネルでメッセージを管理する権限がBotにありません。",
        ephemeral: true,
      });
    }

    const amount = interaction.options.getInteger("amount");
    const targetUser = interaction.options.getUser("user");

    await interaction.deferReply({ ephemeral: true });

    try {
      const messages = await interaction.channel.messages.fetch({ limit: amount });

      let toDelete = messages;
      if (targetUser) {
        toDelete = messages.filter(m => m.author.id === targetUser.id);
      }

      const deleted = await interaction.channel.bulkDelete(toDelete, true);

      const embed = new EmbedBuilder()
        .setColor("#2ECC71")
        .setTitle("メッセージを削除しました")
        .setDescription(
          `**${deleted.size}** 件のメッセージを削除しました。` +
          (targetUser ? `\n対象ユーザー: ${targetUser}` : "") +
          (deleted.size < amount ? "\n*(※送信から14日以上経過したメッセージはDiscordの仕様上削除できません)*" : "")
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      console.error("Clear command error:", err);
      await interaction.editReply({ content: `メッセージの削除中にエラーが発生しました: ${err.message}` });
    }
  },
};
