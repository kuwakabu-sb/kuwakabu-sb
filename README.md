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
