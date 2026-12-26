const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");

module.exports = {
  data: {
    name: "qr",
    description: "指定したURLからQRコード画像を生成します",
    options: [
      {
        name: "url",
        description: "QRコード化したいURL",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
    ],
  },
  async execute(interaction) {
    const rawUrl = interaction.options.getString("url");
    const url = typeof rawUrl === "string" ? rawUrl.trim() : "";
    if (!url) {
      return interaction.reply({
        content: "QRコード化するURLまたはテキストを入力してください。",
        ephemeral: true,
      });
    }

    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(url)}`;
    if (qrCodeUrl.length > 2048) {
      return interaction.reply({
        content: "URLまたはテキストが長すぎるためQRコードを生成できません。",
        ephemeral: true,
      });
    }

    const embed = new EmbedBuilder()
      .setColor("#E841C4")
      .setTitle("QRコード生成結果")
      .setDescription(`URL: \`${url}\``)
      .setImage(qrCodeUrl)
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
