const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder, ComponentType } = require("discord.js");
const axios = require("axios");
const { sanitizeText } = require("../utils/errorLogger");

const LOCATIONS = [
  { country: "Japan", lat: 35.6895, lng: 139.6917 },
  { country: "USA", lat: 40.7128, lng: -74.0060 },
  { country: "France", lat: 48.8566, lng: 2.3522 },
  { country: "Brazil", lat: -23.5505, lng: -46.6333 },
  { country: "Australia", lat: -33.8688, lng: 151.2093 },
  { country: "UK", lat: 51.5074, lng: -0.1278 },
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName("guessr")
    .setDescription("ストリートビュー画像から国を当てるゲームを開始します"),

  async execute(interaction) {
    const gmapsKey = process.env.GMAPS_KEY;
    if (!gmapsKey) {
      return interaction.reply({
        content: "`GMAPS_KEY` が設定されていません。.env を確認してください。",
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    const correct = LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)];

    let choices = [correct];
    while (choices.length < 3) {
      const pick = LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)];
      if (!choices.includes(pick)) choices.push(pick);
    }
    choices.sort(() => Math.random() - 0.5);

    const heading = Math.floor(Math.random() * 360);
    const svUrl = `https://maps.googleapis.com/maps/api/streetview?size=600x400&location=${correct.lat},${correct.lng}&fov=90&heading=${heading}&pitch=0&key=${gmapsKey}`;

    let attachment;
    try {
      const response = await axios.get(svUrl, { responseType: "arraybuffer", timeout: 8000 });
      attachment = new AttachmentBuilder(Buffer.from(response.data), { name: "streetview.jpg" });
    } catch (err) {
      console.error("Guessr Street View error:", err.response?.status || err.code || sanitizeText(err.message));
      return interaction.editReply("Street View 画像の取得に失敗しました。");
    }

    const embed = new EmbedBuilder()
      .setTitle("どこの国でしょう？")
      .setColor("#E841C4")
      .setDescription("下の画像を見て、正しい国をボタンから選んでください！（制限時間: 15秒）")
      .setImage("attachment://streetview.jpg")
      .setFooter({ text: `プレイヤー: ${interaction.user.tag}` })
      .setTimestamp();

    const row = new ActionRowBuilder();
    for (const c of choices) {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`guess_${c.country}`)
          .setLabel(c.country)
          .setStyle(ButtonStyle.Primary)
      );
    }

    const reply = await interaction.editReply({ embeds: [embed], components: [row], files: [attachment] });

    const collector = reply.createMessageComponentCollector({ componentType: ComponentType.Button, time: 15000 });

    collector.on("collect", async (btn) => {
      try {
        if (btn.user.id !== interaction.user.id) {
          return await btn.reply({ content: "これは他のユーザーのゲームです！", ephemeral: true });
        }
        const userPick = btn.customId.replace("guess_", "");
        const isCorrect = userPick === correct.country;

        const resultEmbed = new EmbedBuilder()
          .setTitle(isCorrect ? `正解！ ${correct.country} でした！` : `不正解… 正解は ${correct.country} でした`)
          .setColor(isCorrect ? "#2ECC71" : "#E74C3C")
          .setImage("attachment://streetview.jpg")
          .setTimestamp();

        await btn.update({ embeds: [resultEmbed], components: [] });
        collector.stop("answered");
      } catch (err) {
        console.error("Guessr collect error:", err);
      }
    });

    collector.on("end", async (_, reason) => {
      if (reason !== "answered") {
        try {
          await interaction.editReply({
            content: `⌛ 時間切れです！正解は **${correct.country}** でした。`,
            components: [],
          });
        } catch (err) {
          console.error("Guessr end error:", err);
        }
      }
    });
  },
};
