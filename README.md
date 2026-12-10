# クワカブSB

クワガタ・カブトムシ専門の売買マーケットプレイス。Next.js 15 + Supabase で構築しています。UIは黒×ゴールドです。

## 実装済み

- メールアドレスでの会員登録・ログイン
- トップページの商品プレビュー、カテゴリ絞り込み、商品検索
- 承認済み商品の一覧・詳細表示
- 写真必須の出品申請（審査待ち状態で登録）
- マイページ（自分の出品状況、申請取り消し、売却済みへの変更）
- 管理者向け出品審査（承認・非承認）
- 商品詳細から出品者への非公開お問い合わせ
- 出品者の受信箱、未読表示、既読処理
- スマートフォン向けレイアウト\n- メール確認後の認証コールバックとログイン後のマイページ遷移

## ローカル起動

必要環境：Node.js 24.x

```bash
npm install
cp .env.example .env.local
npm run dev
```

`.env.local` に次の値を設定します。

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`（Supabaseのpublishable keyを使用する場合も、この環境変数名に設定）

`service_role` や secret key を `NEXT_PUBLIC_*` に設定してはいけません。

## Supabaseの初期設定

Supabase Dashboard の SQL Editor で、次の順番にSQLを実行します。

1. `supabase/schema.sql` — 出品テーブル、写真ストレージ、基本RLS
2. `supabase/moderation.sql` — 管理者審査と申請取消の権限
3. `supabase/marketplace.sql` — お問い合わせ受信箱と返信権限\n4. `supabase/security_hardening.sql` — RLSの権限整理とセキュリティ強化

SQL実行前に、既存のテーブル・ポリシーを確認してください。SQLは既存データを削除する設計ではありませんが、同名ポリシーの再作成を行います。

Authentication > Providers で Email を有効にします。Authentication > URL Configuration の Site URL を `https://kuwakabu-sb.vercel.app` にし、Redirect URLs に `https://kuwakabu-sb.vercel.app/auth/callback` を追加してください。登録確認メールはこのコールバックを経由してマイページへ移動します。

## 管理者設定

管理者ユーザーの `app_metadata` に、信頼できる管理者が `{"role":"admin"}` を設定します。ユーザー自身が変更できる `user_metadata` は使用しないでください。管理者はログイン後 `/admin/review` で審査できます。

## Vercel公開設定

Vercelの Project Settings > Environment Variables に Supabase URL と publishable/anon key を設定し、Production / Preview の対象環境を選択して保存後、再デプロイします。GitHubの `main` ブランチへのpushで自動デプロイする設定の場合も、VercelのDeploymentsでビルド結果を確認してください。

## 重要：まだ実装していないもの

- オンライン決済、購入確定、代金の預かり・売上金送金
- 配送ラベル、追跡、返品・返金・紛争処理
- 本人確認、年齢確認、通報・違反者対応の運用機能
- 商品編集、複数画像アップロード、リアルタイムチャット

現在のお問い合わせは、出品者へメッセージを送るための機能であり、購入契約・購入確定・支払いを意味しません。決済事業者との契約、未成年者の利用条件、本人確認、特定商取引法、動植物・外来生物関連法令、生体の発送・輸入条件、返金・紛争対応を整備するまで、実際の決済や売買を開始しないでください。
