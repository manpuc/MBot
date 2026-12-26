# MBot

多機能 Discord Bot — ゲーム・ユーティリティ・モデレーション機能を搭載した汎用 Bot です。

[![Invite MBot](https://img.shields.io/badge/Discordに招待-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.com/api/oauth2/authorize?client_id=1040561874279870484&permissions=1786907970647&scope=applications.commands%20bot)

---

## 🚀 招待リンク

[**MBot をサーバーに追加する**](https://discord.com/api/oauth2/authorize?client_id=1040561874279870484&permissions=1786907970647&scope=applications.commands%20bot)

---

## 📦 技術スタック

- **Runtime**: Node.js (`>= 19.0.0`)
- **Package Manager**: pnpm (`packageManager: pnpm@10.32.1`)
- **Library**: discord.js (v14)
- **Commands**: スラッシュコマンド（`/`）対応

---

## 🎮 コマンド一覧

### 🎲 ゲーム・エンタメ

| コマンド | 説明 |
|---|---|
| `/janken` | Botとじゃんけんで勝負します |
| `/guessr` | ストリートビュー画像から国を当てるゲームを開始します |
| `/lottery` | 抽選（プレゼント企画）を開始します |
| `/lucky` | 50%の選択肢（0または1）を連続で当て続ける運試しサバイバルゲームを開始します |
| `/dice` | ダイス（サイコロ）を振ります |
| `/coinflip` | コイントスを行います（表か裏か） |
| `/animal` | ランダムな動物の画像を表示します |
| `/cat` | ランダムな猫の画像を表示します |
| `/dog` | ランダムな犬の画像を表示します |

### 🧮 ユーティリティ・計算

| コマンド | 説明 |
|---|---|
| `/calc` | 指定された数式を計算します |
| `/count` | 指定されたテキストまたはファイルの文字数をカウントします（`.txt`対応・最大1MB） |
| `/bmi` | 体重と身長からBMI指数を計算して適正体重と判定を表示します |
| `/random` | 入力されたスペース区切りの選択肢の中からランダムに1つ選びます |
| `/timer` | 高機能タイマー（一時停止・再開・キャンセル機能付き、最大15分） |
| `/remind` | 指定した時間後に通知（リマインダー）を送ります（最大7日） |
| `/timestamp` | 現在時刻のUNIXタイムスタンプおよびDiscord表記を表示します |
| `/uuid` | ランダムなUUID（v4）を生成します |
| `/qr` | 指定したURLからQRコード画像を生成します |
| `/shorten` | 長いURLを短い短縮URLに変換します |
| `/outage-check` | 指定されたURLのサーバーの応答を確認します |
| `/pagespeed` | Google PageSpeed Insights でウェブサイトのパフォーマンスを詳細分析します |

### 📋 サーバー管理・情報

| コマンド | 説明 |
|---|---|
| `/help` | MBotの全コマンド一覧と使い方を表示します |
| `/server-info` | サーバーの基本情報や参加人数、チャンネル数を表示します |
| `/server-icon` | サーバーのアイコン画像を表示・ダウンロードします |
| `/user-info` | 指定したユーザー（または自分）のアカウント・参加日情報を表示します |
| `/my-info` | 自分のサーバー内での権限やロール詳細を一覧表示します |
| `/avatar` | 指定したユーザー（または自分）の高画質アバター画像を表示・取得します |
| `/whois` | 指定されたドメインまたはIPアドレスのWhois情報を表示します |
| `/rolecount` | サーバー内のロールごとの所属人数を集計して表示します |
| `/ban-list` | Banされたメンバーのリストを表示します |
| `/clear` | チャンネル内のメッセージを一括削除します |
| `/timeout` | 指定したメンバーを一定時間タイムアウト（一時ミュート）にします |
| `/slowmode` | チャンネルのスローモード（低速モード）を設定または解除します |
| `/ping` | Botの応答速度（Ping）とWebSocketレイテンシを表示します |

### 📝 コンテンツ・送信

| コマンド | 説明 |
|---|---|
| `/memo` | DMでメモの記録セッションを開始します（60秒間、`'end'`で終了） |
| `/say` | 指定したテキストをBot代理でチャンネルに送信します |
| `/share-media` | 画像またはYouTube動画の情報をチャンネルに共有・送信します |
| `/first-word` | チャンネルで最初に送信されたメッセージのリンクを表示します |

### 🎬 YouTube・その他

| コマンド | 説明 |
|---|---|
| `/youtube-info` | YouTube動画の詳細情報（タイトル、投稿者、再生時間など）を表示します |
| `/iss` | 国際宇宙ステーション（ISS）の現在位置を表示します |

---

## 🔧 セルフホスト（自分でホストする場合）

```bash
# リポジトリをクローン
git clone https://github.com/manpuc/MBot.git
cd MBot

# 依存パッケージをインストール
pnpm install

# 環境変数を設定（.envファイルを作成）
# 必須:
# DISCORD_BOT_TOKEN=your_bot_token
# DISCORD_BOT_CLIENT_ID=your_client_id
# 任意（各コマンドで使用）:
# PORT=3000
# PAGESPEED_API_KEY=...
# YOUTUBE_API_KEY=...
# UNSPLASH_KEY=...
# GMAPS_KEY=...
# GEOAPIFY_API_KEY=...
# THECATAPI_KEY=...

# Botを起動
pnpm start

# テストを実行
pnpm test
```

詳しいセットアップ手順は [guide.md](./guide.md) を参照してください。

---

> **MBot** — あなたの Discord サーバーをもっと便利に、もっと楽しく。
