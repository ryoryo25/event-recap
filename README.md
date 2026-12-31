# EventRecap — イベンターノート年間Recapジェネレーター

イベンターノート（Eventernote）の参加イベント履歴から、Spotify Wrapped・Apple Music Replay・YouTube Music Recap風の年間ストーリー、ダッシュボード、SNSシェア用PNGポスターを作成できるWebアプリです。

---

## GitHub Actions で Cloudflare Worker ＋ GitHub Pages を完全自動デプロイする手順

PC でコマンドを一切打たず、GitHub にプッシュするだけで **Cloudflare Worker の公開** と **GitHub Pages の公開（Worker URL の自動埋め込み）** を両方自動で実行できます。

### ステップ 1: Cloudflare の Account ID と API Token を取得する

1. [Cloudflare Dashboard](https://dash.cloudflare.com/) にログインし、左メニューから **「Workers & Pages」** を開きます。
   - 初回のみ `〇〇.workers.dev` のサブドメイン設定画面が出たら、好きな英数字で作成しておきます。
2. 画面右側（またはアカウントホームのURL `dash.cloudflare.com/<ここがAccount ID>/...`）に表示されている **Account ID** をコピーします。
3. 右上の人型アイコン → **「プロフィール（My Profile）」→「API トークン（API Tokens）」→「トークンを作成する（Create Token）」** を開きます。
4. テンプレート一覧から **「Cloudflare Workers を編集する（Edit Cloudflare Workers）」** の **「テンプレートを使用する」** を選びます。
5. 「アカウントリソース」で自分のアカウントを選び、**「概要に進む」→「トークンを作成する」** を押して表示されたトークンをコピーします。

### ステップ 2: GitHub リポジトリの Secrets に2つ登録する

1. GitHub リポジトリの **Settings → Secrets and variables → Actions** を開きます。
2. **「Secrets」** タブ → **「New repository secret」** から以下2つを登録します。
   - `CLOUDFLARE_ACCOUNT_ID` : ステップ1でコピーした Account ID
   - `CLOUDFLARE_API_TOKEN` : ステップ1で作成した API Token
   - ※ `VITE_CORS_PROXY_URL` の手動登録は不要です（Worker デプロイ時に発行された URL が自動で Pages のビルドへ渡されます）。

### ステップ 3: GitHub Pages を有効化してプッシュ

1. GitHub リポジトリの **Settings → Pages** を開き、**Source** で **GitHub Actions** を選択します。
2. `main` ブランチへプッシュすると、変更されたファイルに応じて必要なワークフローだけが自動実行されます。
   - **Cloudflare Worker（`Deploy Cloudflare Worker`）**：`cloudflare-worker/` 配下のファイルに変更があったときのみ自動デプロイされます（初回や手動更新したいときは **Actions → Deploy Cloudflare Worker → Run workflow** から実行できます）。
   - **GitHub Pages（`Deploy EventRecap to GitHub Pages`）**：フロントエンド等に変更があったときに自動ビルド＆公開され、既存の Worker URL も自動取得して埋め込まれます。

---

## ローカル開発

```bash
npm install
npm run dev
```

`http://localhost:3000` でフロントエンドとローカル Express プロキシが同時に起動します。
