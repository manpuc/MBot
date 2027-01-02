const { EmbedBuilder, ApplicationCommandOptionType } = require("discord.js");
const axios = require("axios");
const { isPrivateIp } = require("../utils/ssrfValidator");
const net = require("net");

module.exports = {
  data: {
    name: "whois",
    description: "指定されたドメインまたはIPアドレスのWhois情報を表示します",
    options: [
      {
        name: "target",
        description: "調査したいドメインまたはIPアドレス (例: google.com, 8.8.8.8)",
        type: ApplicationCommandOptionType.String,
        required: true,
      },
    ],
  },
  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    let rawInput = (interaction.options.getString("target") || "").trim();
    if (!/^https?:\/\//i.test(rawInput)) {
      rawInput = "http://" + rawInput;
    }

    let host;
    try {
      host = new URL(rawInput).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    } catch {
      return interaction.editReply("有効なドメインまたはIPアドレスを入力してください。");
    }

    if (
      !host ||
      host === "localhost" ||
      host === "localhost." ||
      host.endsWith(".localhost") ||
      host.endsWith(".localhost.")
    ) {
      return interaction.editReply("内部ホストは調査できません。");
    }

    if (net.isIP(host) && isPrivateIp(host)) {
      return interaction.editReply("プライベートIPアドレスは調査できません。");
    }

    try {
      const res = await axios.get(`https://ipwhois.app/json/${encodeURIComponent(host)}`, { timeout: 8000 });
      const data = res.data;

      if (!data || data.success === false) {
        throw new Error(data?.message || "Whois情報を取得できませんでした。");
      }

      const title = `Whois情報: ${host}`;
      const safeTitle = title.length > 256 ? title.slice(0, 253) + "..." : title;

      const embed = new EmbedBuilder()
        .setColor("#E841C4")
        .setTitle(safeTitle)
        .addFields(
          { name: "IPアドレス", value: data.ip || "不明", inline: true },
          { name: "国・地域", value: `${data.country || "不明"} (${data.country_code || "-"})`, inline: true },
          { name: "都市", value: data.city || "不明", inline: true },
          { name: "ISP / 組織", value: data.isp || data.org || "不明", inline: true },
          { name: "AS番号", value: data.asn || "不明", inline: true },
          { name: "タイムゾーン", value: data.timezone || "不明", inline: true }
        )
        .setFooter({ text: "Powered by ipwhois.app" })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      console.error("Whois error:", err.response?.status || err.code || err.message);
      const errEmbed = new EmbedBuilder()
        .setColor("#E74C3C")
        .setTitle("エラー")
        .setDescription(`Whois情報の取得に失敗しました: ${String(err?.message || "不明なエラー").slice(0, 1000)}`);
      await interaction.editReply({ embeds: [errEmbed] });
    }
  },
};
