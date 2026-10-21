const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");

function truncate(str, maxLength = 1000) {
  if (!str || str.length === 0) return "なし";
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + "...";
}

module.exports = {
  data: {
    name: "my-info",
    description: "自分のサーバー内での権限やロール詳細を一覧表示します",
    options: [
      {
        name: "ephemeral",
        description: "他のユーザーに見えないよう自分だけに表示するか（デフォルト: true）",
        type: ApplicationCommandOptionType.Boolean,
        required: false,
      },
    ],
  },
  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({ content: "このコマンドはサーバー内でのみ使用できます。", ephemeral: true });
    }

    const isEphemeral = interaction.options.getBoolean("ephemeral") ?? true;
    const user = interaction.user;

    try {
      const member = await interaction.guild.members.fetch(user.id);

      const roles = member.roles.cache
        .filter(r => r.name !== "@everyone")
        .sort((a, b) => b.position - a.position)
        .map(r => r.name)
        .join(", ");

      const permissions = member.permissions.toArray().join(", ");

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle(`${user.username} のサーバー内ステータス`)
        .setThumbnail(user.displayAvatarURL())
        .addFields(
          { name: "サーバー名", value: truncate(interaction.guild.name) },
          { name: "ユーザーID", value: user.id },
          { name: "ユーザータグ", value: user.tag.replace(/#0$/, '') },
          { name: "サーバー参加日時", value: member.joinedAt ? member.joinedAt.toLocaleString("ja-JP") : "取得不可" },
          { name: "ニックネーム", value: member.nickname || "なし" },
          { name: "付与権限", value: truncate(permissions || "権限なし") },
          { name: "所持ロール", value: truncate(roles || "なし") }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed], ephemeral: isEphemeral });
    } catch (error) {
      console.error("my-infoコマンドエラー:", error);
      const errEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription("情報の取得中にエラーが発生しました。");
      await interaction.reply({ embeds: [errEmbed], ephemeral: true });
    }
  },
};
