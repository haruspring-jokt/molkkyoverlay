# 配信用モルックスコアオーバーレイ

## 要件とサンプルの実装状況

- [x] React / Bulma でスマートフォン向けコントロール画面を作成。
- [x] `npm run build` で `dist` に静的アセットを出力。`/` は操作画面、`/output?room=...` は透過出力。
- [x] 1920×1080 の左下（左・下 50px）にスコアボード、任意の右上テロップを表示。
- [x] サンプル画像に合わせた配色と、コーポレート・ロゴ Medium / Bold、Chakra Petch Regular / Bold を使用。
- [x] 固定プレビューはスコアボードのみを表示し、出力と同じコンポーネントを使用。
- [x] 現在セット、先攻、両チームのセット数・現在セットの得点・フォルト数を操作。得点は空欄にもできる。
- [x] チーム名・チーム画像・大会名・試合名・勝利条件・表示セット数・大会画像・テロップ・チーム名欄幅を変更。
- [x] 得点操作リセットは現在セットを 1、ブレーク権をチーム1、両チームのセット数・フォルト・1セット目の得点を 0、2セット目以降の得点を空欄にする。
- [x] 対戦情報リセットはチーム名を空欄、チーム・大会画像を非表示にする。画像データとその他の対戦情報は保持する。
- [x] チーム名が長い場合は横方向に縮める。
- [x] 画像が両チームとも未設定の場合はチーム画像列を、未設定の場合は大会画像列を非表示にする。
- [x] チーム画像は両チームまとめて、大会画像は個別に表示・非表示を切り替える。非表示でも画像は保持する。
- [x] スコアボードを拡大し、最大 20 セットでも 1920×1080 の横幅内に収める。
- [x] Cloud Run と Firestore を使い、異なる端末間で約 1.2 秒ごとに同期。
- [x] 同じ LAN 内のスマートフォンから開発中の画面に接続し、変更と入力内容を確認。
- [x] 操作画面は `token` クエリパラメータを必須とし、操作 API も同じトークンを照合。表示画面はトークン不要。
- [x] セット数・得点は長押しで加速しながら増減。チーム名の幅は 10px 単位で増減。
- [x] フォルトの背景は 0 個で透明、1 個でオレンジ、2 個で赤、3 個で `#5B4043`。3 個ではチーム名も失格色に変更。右上テロップ背景の不透明度は 60%。
- [ ] Google Cloud のリソース作成・デプロイと `overlay.jajapatatas.com` の DNS / HTTPS 設定。

## ローカルでの確認

PC・スマートフォンでの起動方法、操作確認、自動テストは [テスト手順](./テスト手順.md) を参照する。

## Cloud Run へのデプロイ

対象プロジェクトは `molkkycalendar`。以下は Cloud SDK での手順例であり、このサンプル作成時にはクラウドリソースを変更していない。請求設定、必要な権限、Cloud Run / Firestore / Cloud Build / Artifact Registry / Secret Manager API の有効化が必要。操作前に既存の Firestore データベースとリージョンを確認し、なければ Native モードのデフォルトデータベースを作成する。既存データベースは再作成しない。

事前に Secret Manager に `molkky-overlay-panel-token` というシークレットを安全に作成し、Cloud Run の実行用サービスアカウントにそのシークレットの Secret Manager Secret Accessor 権限を付与する。トークンの値をソースコードやコマンド履歴に書き込まない。

```powershell
gcloud config set project molkkycalendar
gcloud services enable run.googleapis.com firestore.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
# デフォルトデータベースが存在しない場合のみ実行（リージョンは運用要件に合わせて決定）
gcloud firestore databases create --location=asia-northeast1
gcloud iam service-accounts create molkky-overlay --display-name="Molkky Overlay"
gcloud projects add-iam-policy-binding molkkycalendar --member="serviceAccount:molkky-overlay@molkkycalendar.iam.gserviceaccount.com" --role="roles/datastore.user"
gcloud run deploy molkky-overlay --source . --region asia-northeast1 --service-account="molkky-overlay@molkkycalendar.iam.gserviceaccount.com" --set-secrets="PANEL_ACCESS_TOKEN=molkky-overlay-panel-token:latest" --allow-unauthenticated
```

サービスアカウントが既に存在する場合は作成を省略する。公開後、Cloud Run の URL で操作・表示を確認する。`overlay.jajapatatas.com` は既存サイトの DNS 管理者が HTTPS ロードバランサー等を使って Cloud Run に接続し、証明書と DNS を設定する。設定完了後、そのドメインの操作画面に表示される URL を配信ソフトのブラウザソース（1920×1080）に登録する。`dist` 単独では端末間同期は動作せず、Node.js サーバーと Firestore も必要。

## 運用上の注意

- 操作 URL の `token` と `#` 以降にはそれぞれ共通トークンと編集キーが含まれる。控えを安全に保管し、配信画面や他人に公開しない。表示 URL は閲覧用で、知っている人はデータを閲覧できる。
- URL 中のトークンはブラウザ履歴、サーバーやプロキシのアクセスログに残る可能性がある。ログの閲覧権限と保持期間に注意し、漏えい時はトークンを変更する。LAN での HTTP 接続は暗号化されないため、信頼できるネットワークでのみ使用し、本番は HTTPS を利用する。
- URL を紛失した場合、ブラウザの保存データも消えるとそのルームを再編集できない。共通トークン以外の利用者認証、キー再発行、ルーム削除、ルームの有効期限、同時編集の競合制御やレート制限はサンプルにはない。公開運用前に追加の認証・レート制限・費用制限を検討する。
- 表示画面は取得に失敗した場合、最後の表示を保持しエラーを表示して再接続する。操作画面の変更は同期成功まで再送する。同期完了前にページを閉じると変更は失われる。
- Firestore と Cloud Run の利用料金が発生する。約 1.2 秒ごとのポーリングは表示端末ごとに Firestore 読み取りを発生させる。不要なルームデータの削除と利用量の監視は運用側で行う。
- [コーポレート・ロゴ ver3](https://logotype.jp/corporate-logo-font-dl.html) は Chromium で読み込めるよう異体字マッピングの順序を修正し、Overlay Logo に改名した派生フォントを SIL Open Font License 1.1 に従って同梱。著作権情報はフォント内。Chakra Petch を含む各ライセンスは `public/fonts` 内。