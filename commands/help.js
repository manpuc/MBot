const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ComponentType,
} = require("discord.js");

const CATEGORIES = {
  overview: {
    label: "全体概要",
    description: "MBotの概要とカテゴリ一覧",
    title: "MBot コマンドヘルプ",
    fields: [
      {
        name: "サーバー管理・モデレーション",
        value: "`/clear`, `/timeout`, `/slowmode`, `/ban-list`, `/server-info`, `/server-icon`, `/rolecount`, `/user-info`, `/my-info`, `/avatar`",
      },
      {
        name: "実用・便利ツール",
        value: "`/calc`, `/remind`, `/timer`, `/lottery`, `/count`, `/qr`, `/timestamp`, `/outage-check`, `/shorten`, `/whois`, `/uuid`, `/ping`",
      },
      {
        name: "エンタメ・メディア",
        value: "`/dice`, `/coinflip`, `/lucky`, `/janken`, `/random`, `/bmi`, `/memo`, `/cat`, `/dog`, `/animal`, `/share-media`, `/say`, `/youtube-info`, `/guessr`, `/iss`, `/pagespeed`, `/first-word`",
      },
    ],
    footer: "下のメニューから各カテゴリの詳細を確認できます",
  },
  moderation: {
    label: "サーバー管理・モデレーション",
    description: "メンバー管理、スローモード、サーバー情報など",
    title: "サーバー管理・モデレーション コマンド",
    fields: [
      { name: "`/clear <amount> [user]`", value: "メッセージを一括削除します（1〜100件）" },
      { name: "`/timeout <user> <duration> [reason]`", value: "メンバーを一定時間タイムアウト（一時ミュート）にします" },
      { name: "`/slowmode <seconds> [channel]`", value: "チャンネルのスローモード（低速モード）を設定・解除します（0〜21600秒）" },
      { name: "`/ban-list`", value: "サーバー内でBANされたメンバーの一覧を表示します" },
      { name: "`/server-info`", value: "サーバーの基本情報や参加人数、チャンネル数を表示します" },
      { name: "`/server-icon`", value: "サーバーのアイコン画像を表示・ダウンロードします" },
      { name: "`/rolecount`", value: "サーバー内のロールごとの所属人数を集計して表示します" },
      { name: "`/user-info [user]`", value: "指定したユーザー（または自分）のアカウント・参加日情報を表示します" },
      { name: "`/my-info [ephemeral]`", value: "自分のサーバー内での権限やロール詳細を一覧表示します" },
      { name: "`/avatar [user] [server_avatar]`", value: "指定したユーザーの高画質アバター（サーバー限定アバター対応）を取得します" },
    ],
    footer: "※一部のコマンドには管理者・モデレーター権限が必要です",
  },
  tools: {
    label: "実用・便利ツール",
    description: "計算、リマインダー、タイマー、各種解析など",
    title: "実用・便利ツール コマンド",
    fields: [
      { name: "`/calc <formula>`", value: "指定された数式を安全に計算します (例: `(10 + 20) * 3`)" },
      { name: "`/remind <time> <message>`", value: "指定した時間後に通知（リマインダー）を送ります (例: `10m`, `1h30m`, `1d`)" },
      { name: "`/timer <minutes> <seconds>`", value: "高機能タイマーを開始します（一時停止・再開可能、最大15分）" },
      { name: "`/lottery <title> <explanatory> <time>`", value: "プレゼント抽選企画を開始します" },
      { name: "`/count [text] [file]`", value: "指定されたテキストまたはファイルの文字数をカウントします" },
      { name: "`/qr <url>`", value: "指定したURLからQRコード画像を生成します" },
      { name: "`/timestamp`", value: "現在時刻のUNIXタイムスタンプおよびDiscord表記を表示します" },
      { name: "`/outage-check <url>`", value: "指定されたURLのサーバーの死活応答を確認します" },
      { name: "`/shorten <url>`", value: "長いURLを短い短縮URLに変換します" },
      { name: "`/whois <target>`", value: "指定されたドメインまたはIPアドレスのWhois情報を表示します" },
      { name: "`/uuid`", value: "ランダムなUUID（v4）を生成します" },
      { name: "`/ping`", value: "Botの応答速度（Ping）とWebSocketレイテンシを表示します" },
    ],
    footer: "日常の作業やサーバー運用を補助するツール群です",
  },
  entertainment: {
    label: "エンタメ・メディア",
    description: "ダイス、コイントス、運試し、ゲーム、メディア共有など",
    title: "エンタメ・メディア コマンド",
    fields: [
      { name: "`/dice [sides] [count]`", value: "ダイス（サイコロ）を振ります (例: `sides: 100 count: 2`)" },
      { name: "`/coinflip`", value: "コイントスを行います（表か裏か）" },
      { name: "`/lucky`", value: "50%の選択肢（0または1）を連続で当て続ける運試しサバイバルゲームを開始します" },
      { name: "`/janken`", value: "Botとじゃんけんで勝負します" },
      { name: "`/random <choices> [title]`", value: "入力されたスペース区切りの選択肢の中からランダムに1つ選びます" },
      { name: "`/bmi <weight> <height>`", value: "体重と身長からBMI指数を計算して適正体重と判定を表示します" },
      { name: "`/memo`", value: "DMでメモの記録セッションを開始します（60秒間、'end'で終了）" },
      { name: "`/cat` / `/dog` / `/animal`", value: "ランダムな猫、犬、または動物の画像を表示します" },
      { name: "`/share-media <url> [anonymous] [description]`", value: "画像またはYouTube動画の情報をチャンネルに共有・送信します" },
      { name: "`/say <text>`", value: "指定したテキストをBot代理でチャンネルに送信します（メンション無効化済み）" },
      { name: "`/youtube-info <url>`", value: "YouTube動画の詳細情報（タイトル、投稿者、再生時間など）を表示します" },
      { name: "`/guessr`", value: "ストリートビュー画像から国を当てるゲームを開始します" },
      { name: "`/iss`", value: "国際宇宙ステーション（ISS）の現在位置を表示します" },
      { name: "`/pagespeed <url>`", value: "Google PageSpeed Insights でWebサイトのパフォーマンスを詳細分析します" },
      { name: "`/first-word`", value: "チャンネルで最初に送信されたメッセージのリンクを表示します" },
    ],
    footer: "サーバーメンバー同士のコミュニケーションを盛り上げます",
  },
};

function createHelpEmbed(categoryKey) {
  const cat = CATEGORIES[categoryKey] || CATEGORIES.overview;
  const embed = new EmbedBuilder()
    .setColor("#E841C4")
    .setTitle(cat.title)
    .addFields(cat.fields)
    .setFooter({ text: cat.footer })
    .setTimestamp();
  return embed;
}

function createSelectRow(currentKey) {
  const select = new StringSelectMenuBuilder()
    .setCustomId("help-category-select")
    .setPlaceholder("表示するカテゴリを選択...")
    .addOptions(
      Object.entries(CATEGORIES).map(([key, data]) => ({
        label: data.label,
        description: data.description,
        value: key,
        default: key === currentKey,
      }))
    );

  return new ActionRowBuilder().addComponents(select);
}

module.exports = {
  data: {
    name: "help",
    description: "MBotの全コマンド一覧と使い方を表示します",
  },
  async execute(interaction) {
    let currentKey = "overview";
    const embed = createHelpEmbed(currentKey);
    const row = createSelectRow(currentKey);

    const reply = await interaction.reply({
      embeds: [embed],
      components: [row],
      ephemeral: true,
      fetchReply: true,
    });

    const collector = reply.createMessageComponentCollector({
      componentType: ComponentType.StringSelect,
      time: 120 * 1000,
    });

    collector.on("collect", async (i) => {
      try {
        if (i.user.id !== interaction.user.id) {
          return await i.reply({ content: "他のユーザーのヘルプメニューは操作できません。", ephemeral: true });
        }

        currentKey = i.values[0];
        const newEmbed = createHelpEmbed(currentKey);
        const newRow = createSelectRow(currentKey);

        await i.update({
          embeds: [newEmbed],
          components: [newRow],
        });
      } catch (err) {
        console.error("Help menu interaction error:", err);
      }
    });

    collector.on("end", async () => {
      try {
        await interaction.editReply({ components: [] });
      } catch {}
    });
  },
};
