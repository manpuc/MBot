const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ApplicationCommandOptionType,
} = require("discord.js");

module.exports = {
  data: {
    name: "avatar",
    description: "指定したユーザー（または自分）の高画質アバター画像を表示・取得します",
    options: [
      {
        name: "user",
        description: "アバターを確認したいユーザー（未指定時は自分）",
        type: ApplicationCommandOptionType.User,
        required: false,
      },
      {
        name: "server_avatar",
        description: "サーバー固有のアバターを優先表示するか（デフォルト: true）",
        type: ApplicationCommandOptionType.Boolean,
        required: false,
      },
    ],
  },
  async execute(interaction) {
    const targetUser = interaction.options.getUser("user") || interaction.user;
    const preferServerAvatar = interaction.options.getBoolean("server_avatar") ?? true;

    let member = null;
    if (interaction.inGuild()) {
      try {
        member = await interaction.guild.members.fetch(targetUser.id);
      } catch {}
    }

    const globalAvatarUrl = targetUser.displayAvatarURL({ dynamic: true, size: 1024, extension: "png" });
    const serverAvatarUrl = member?.avatarURL({ dynamic: true, size: 1024, extension: "png" });

    let displayUrl = globalAvatarUrl;
    let isServerAvatar = false;

    if (preferServerAvatar && serverAvatarUrl) {
      displayUrl = serverAvatarUrl;
      isServerAvatar = true;
    }

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle(`${targetUser.username} のアバター`)
      .setDescription(isServerAvatar ? "サーバー限定アバターを表示中" : "グローバルアバターを表示中")
      .setImage(displayUrl)
      .setFooter({ text: `ユーザーID: ${targetUser.id}` })
      .setTimestamp();

    const buttons = [
      new ButtonBuilder()
        .setLabel(isServerAvatar ? "サーバーアバター (1024px)" : "アバターを開く (1024px)")
        .setStyle(ButtonStyle.Link)
        .setURL(displayUrl),
    ];

    if (serverAvatarUrl && !isServerAvatar) {
      buttons.push(
        new ButtonBuilder()
          .setLabel("サーバーアバター")
          .setStyle(ButtonStyle.Link)
          .setURL(serverAvatarUrl)
      );
    } else if (serverAvatarUrl && isServerAvatar) {
      buttons.push(
        new ButtonBuilder()
          .setLabel("グローバルアバター")
          .setStyle(ButtonStyle.Link)
          .setURL(globalAvatarUrl)
      );
    }

    const row = new ActionRowBuilder().addComponents(buttons);

    await interaction.reply({ embeds: [embed], components: [row] });
  },
};
