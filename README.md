# クワカブSB starter

Next.js + Supabase の初期プロジェクトです。黒×ゴールドのトップページ、会員登録、ログイン、マイページを含みます。

## 1. 必要なもの
- Node.js 20.9 以上
- Supabase プロジェクト

## 2. 起動
```bash
npm install
cp .env.example .env.local
```
`.env.local` に Supabase の Project URL と anon / publishable key を設定します。`service_role` や secret key は絶対にブラウザ用環境変数へ入れないでください。

```bash
npm run dev
```
ブラウザで http://localhost:3000 を開きます。

## 3. Supabase 設定
- Authentication > Providers > Email を有効にする
- Email confirmation を有効にする場合、メール内リンクの遷移先に合わせて Authentication > URL Configuration の Site URL / Redirect URLs を設定する
- `profiles` テーブルに `id`, `nickname`, `created_at` があり、RLS が有効であることを確認する
- 新規 auth.users 作成時に profiles を作るトリガー `on_auth_user_created` が存在することを確認する

このリポジトリは、既存のテーブルを自動で削除・作り直しません。SQLを再実行する前に、SupabaseのTable EditorとSQL Editorで現在の構造を確認してください。

## 注意
これは開発用スターターです。決済、出品、取引、チャット、本人確認、管理画面、配送、返金・紛争処理はまだ実装していません。公開前にセキュリティ、利用規約、特定商取引法・動植物関連法令、未成年者の取引条件、決済事業者の許可範囲を確認してください。


## マーケット機能のセットアップ

出品・商品一覧・商品詳細は追加済みです。Supabase側で次の初期設定が必要です。

1. Supabase Dashboard の SQL Editor を開き、`supabase/schema.sql` の内容を実行します。
2. Authentication > Providers で Email を有効にします。
3. Vercel の Environment Variables に `NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_ANON_KEY` を設定し、再デプロイします。
4. メール確認を有効にする場合は Authentication > URL Configuration の Site URL と Redirect URLs を本番ドメインに合わせます。

出品はログインユーザーのみ可能で、写真が必須です。新規出品は `pending_review` で登録され、管理者が確認して `approved` にした商品だけが公開一覧に表示されます。管理者の承認は Supabase Dashboard の権限を持つ担当者が行ってください。例：

```sql
update public.listings
set status = 'approved', updated_at = now()
where id = '対象商品のUUID' and status = 'pending_review';
```

この段階では決済・購入確定・配送・返品や紛争対応は未実装です。実際の売買を開始する前に、決済事業者の利用条件、年齢・本人確認、特定商取引法、動植物・外来生物関連法令、発送条件、禁止商品の運用を整備してください。特に未成年者の出品・購入には保護者の同意やサービス規約上の条件を確認してください。


## 管理者審査・出品申請の取り消し

1. Supabase SQL Editor で `supabase/moderation.sql` を実行します。
2. 管理者にするユーザーの `app_metadata` に、信頼できる管理者が `{"role":"admin"}` を設定します。ユーザー自身が変更できる `user_metadata` には設定しないでください。
3. 管理者はログイン後、`/admin/review` で審査待ち出品を承認・非承認にできます。
4. 出品者はマイページから審査中の申請を取り消せます。

管理画面の表示制御だけでなく、データベースの RLS ポリシーでも管理者権限を検証します。管理者ロールは必ず信頼できる管理手段で付与してください。

## 取引・決済について

現在は出品申請、審査、公開一覧、商品詳細、会員ページまでの段階です。購入確定・代金受領・売上金の保管や送金はまだ実装していません。決済事業者との契約、本人確認、未成年者の利用条件、返金・紛争対応、特定商取引法および生体の発送・輸入関連法令を確認せずに、実際の決済を開始しないでください。
