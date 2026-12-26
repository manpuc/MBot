# MBot ローカルセットアップガイド

このガイドでは、MBot を自分の環境で動作させるための手順を詳しく説明します。

---

## 📋 1. 事前準備

始める前に、以下の環境が整っていることを確認してください。

- **Node.js**: v19.x 以上 (v24 推奨)
- **pnpm**: インストール済みであること（`packageManager: pnpm@10.32.1` 準拠、`corepack enable` で有効化可能）
- **Discord Bot**: [Discord Developer Portal](https://discord.com/developers/applications) で作成済みであること

---

## ⚙️ 2. Discord Developer Portal の設定

現在の実装ではスラッシュコマンドおよび非特権の Gateway Intent のみを使用しているため、**Privileged Gateway Intents**（`Presence Intent` / `Server Members Intent` / `Message Content Intent`）の有効化は不要です。

---

## 🛠️ 3. インストール手順

### 1. リポジトリのクローン
ターミナルを開き、リポジトリを適当なディレクトリにクローンします。

```bash
git clone https://github.com/manpuc/MBot.git
cd MBot
```

### 2. 依存関係のインストール
`pnpm` を使用して、必要なパッケージをインストールします。

```bash
pnpm install
```

---

## 🔐 4. 環境変数の設定

プロジェクトルートに `.env` ファイルを作成し、ボットのトークンとクライアントIDを設定します。

```bash
touch .env
```

`.env` ファイルの中身を以下のように記述します：

```env
DISCORD_BOT_TOKEN=あなたのボットトークン
DISCORD_BOT_CLIENT_ID=あなたのアプリケーション（クライアント）ID

# 以下は任意（対応コマンド利用時のみ）
# PORT=3000
# PAGESPEED_API_KEY=
# YOUTUBE_API_KEY=
# UNSPLASH_KEY=
# GMAPS_KEY=
# GEOAPIFY_API_KEY=
# THECATAPI_KEY=
```

> [!CAUTION]
> `.env` ファイルは他人に教えたり、共有リポジトリにコミットしたりしないでください。

---

## 🚀 5. ボットの起動

以下のコマンドでボットを起動します。

```bash
pnpm start
```

ログに `✅ Logged in as [ボット名]` と表示されれば成功です！
スラッシュコマンド（`/`）がサーバーに反映されるまで、少し時間がかかる場合があります（通常は数秒～数分）。

単体テスト（モック使用）は以下のコマンドで実行できます。

```bash
pnpm test
```

---

## 📑 付録: 使用している Gateway Intents

現在の `code.js` では以下の Intent を使用しています。

- `Guilds`
- `GuildMessages`
- `GuildMessageReactions`
- `DirectMessages`
- `DirectMessageReactions`
- `GuildVoiceStates`

---

詳細は [README.md](./README.md) もあわせてご確認ください。