const { EmbedBuilder, ApplicationCommandOptionType, PermissionsBitField } = require("discord.js");

module.exports = {
  data: {
    name: "timeout",
    description: "指定したメンバーを一定時間タイムアウト（一時ミュート）にします",
    options: [
      {
        name: "user",
        description: "タイムアウトにする対象ユーザー",
        type: ApplicationCommandOptionType.User,
        required: true,
      },
      {
        name: "duration",
        description: "タイムアウト期間",
        type: ApplicationCommandOptionType.Integer,
        required: true,
        choices: [
          { name: "60 秒", value: 60 },
          { name: "5 分", value: 300 },
          { name: "10 分", value: 600 },
          { name: "1 時間", value: 3600 },
          { name: "1 日 (24時間)", value: 86400 },
          { name: "1 週間 (7日間)", value: 604800 },
        ],
      },
      {
        name: "reason",
        description: "タイムアウトの理由（任意）",
        type: ApplicationCommandOptionType.String,
        required: false,
      },
    ],
  },
  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({ content: "このコマンドはサーバー内でのみ使用できます。", ephemeral: true });
    }

    if (!interaction.member.permissions.has(PermissionsBitField.Flags.ModerateMembers)) {
      const embed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("権限エラー")
        .setDescription("このコマンドを実行するには [メンバーのタイムアウト] 権限が必要です。");
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    const botMember = interaction.guild.members.me;
    if (!botMember || !botMember.permissions.has(PermissionsBitField.Flags.ModerateMembers)) {
      const embed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("Bot権限エラー")
        .setDescription("Botに [メンバーのタイムアウト] 権限が付与されていません。");
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    const targetUser = interaction.options.getUser("user");
    const seconds = interaction.options.getInteger("duration");
    const reason = interaction.options.getString("reason") || "理由は指定されていません";

    if (!Number.isInteger(seconds) || seconds <= 0 || seconds > 2419200) {
      return interaction.reply({
        content: "タイムアウト期間は 1秒 〜 28日間 の範囲で指定してください。",
        ephemeral: true,
      });
    }

    let targetMember;
    try {
      targetMember = await interaction.guild.members.fetch(targetUser.id);
    } catch {
      return interaction.reply({ content: "指定されたメンバーがこのサーバーに見つかりませんでした。", ephemeral: true });
    }

    if (targetMember.id === interaction.user.id) {
      return interaction.reply({ content: "自分自身をタイムアウトにすることはできません。", ephemeral: true });
    }
    if (targetMember.id === interaction.client.user.id) {
      return interaction.reply({ content: "Bot自身をタイムアウトにすることはできません。", ephemeral: true });
    }
    if (targetMember.id === interaction.guild.ownerId) {
      return interaction.reply({ content: "サーバー所有者をタイムアウトにすることはできません。", ephemeral: true });
    }

    if (interaction.guild.ownerId !== interaction.user.id) {
      if (interaction.member.roles.highest.position <= targetMember.roles.highest.position) {
        return interaction.reply({
          content: "あなたと同等以上のロールを持つメンバーをタイムアウトにすることはできません。",
          ephemeral: true,
        });
      }
    }

    if (botMember.roles.highest.position <= targetMember.roles.highest.position) {
      return interaction.reply({
        content: "Botのロールが対象メンバーのロールと同等または下位にあるため、タイムアウトできません。",
        ephemeral: true,
      });
    }

    if (!targetMember.moderatable) {
      return interaction.reply({
        content: "Discordの権限制限により、このメンバーをタイムアウトできません。",
        ephemeral: true,
      });
    }

    try {
      const auditReason = `${interaction.user.tag}: ${reason}`.slice(0, 512);
      const displayReason = reason.length > 1000 ? reason.slice(0, 1000) + "..." : reason;
      await targetMember.timeout(seconds * 1000, auditReason);

      const expireTimestamp = Math.floor(Date.now() / 1000) + seconds;

      const embed = new EmbedBuilder()
        .setColor("#F1C40F")
        .setTitle("メンバーをタイムアウトしました")
        .addFields(
          { name: "対象者", value: `${targetMember} (${targetMember.user.tag})`, inline: true },
          { name: "実行者", value: `${interaction.user} (${interaction.user.tag})`, inline: true },
          { name: "解除予定時刻", value: `<t:${expireTimestamp}:F> (<t:${expireTimestamp}:R>)`, inline: false },
          { name: "理由", value: displayReason, inline: false }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } catch (err) {
      console.error("Timeout execution error:", err);
      await interaction.reply({
        content: `タイムアウトの実行中にエラーが発生しました: ${err.message}`,
        ephemeral: true,
      });
    }
  },
};
