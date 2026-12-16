# 2026-12-14 ライブ確認（PR #86反映後）

- PR #86（重複していた `beetle_size_records` のSELECTポリシー削除）をmainへsquash merge済み。migration `20261214055912_remove_duplicate_beetle_size_select_policy` を本番・stagingの両Supabaseプロジェクトに適用済み。
- GitHub Actions main CI run #633（run ID `49223467668`）：npm install、migration filename check、npm audit gate、TypeScript lint、Next.js build、Cloudflare Worker bundle build、Wrangler dry-run bundle-size validationがすべてsuccess。
- Vercel Production deployment `dpl_8ci5aDUgJHDn4wtHPXqy8dTHsQUU` は `READY`。main commit `d589f9f56043eaf4e364a3127e22aef25bdd834f`。本番alias `https://kuwakabu-sb.vercel.app` を維持。
- 本番・stagingともにpublic tables 21/21でRLS有効。public schemaのSECURITY DEFINER関数についてanon EXECUTE 0、PUBLIC EXECUTE 0、固定search_path 26/26、未設定0を確認。
- `beetle_size_records` のSELECTポリシーは本番・stagingともに統合済みの1件のみ。
- 本番・stagingの手数料設定はともに `fees_paused=true`、`fee_rate_basis_points=0`、`fee_effective_after=null`。0％停止を維持。
- Staging Security Advisor critical 0。認証済みユーザー向けSECURITY DEFINER RPC警告22件は個別の認証・権限チェックを前提とする既存機能として維持。漏洩パスワード保護はFreeプラン制約で未解決。
- Staging auth.users 0、listings 0、orders 0。2アカウントE2Eは未実施。
- Cloudflareアカウント・API token・GitHub secrets/variablesは未設定。Cloudflare deployおよびDNS cutoverは未実施。重複Vercel project `kuwakabu-sb-sfd9` は未削除。
- これはビルド・DB権限の確認記録であり、実取引開始可能・商用移行完了の判定ではない。実機E2E、契約・法務確認、商用利用可能なホスティングへの移行が引き続き必要。

---

# 2026-12-13 最新確認（テスト環境・公開前ブロッカー／この節を最優先）

- PR #83（Cloudflare Workerの手動デプロイ準備）をmainへsquash merge済み。merge commit `fabfda1d3ea975ab4fd7ec5dbe89fac62a387c7b`。Cloudflareデプロイはworkflow_dispatchのみで、自動デプロイ・DNS変更は行わない。
- GitHub Actions main CI run `49031423092`（#627）：npm install、migration filename check、npm audit、TypeScript lint、Next.js build、OpenNext Cloudflare Worker bundle buildの全工程がsuccess。
- Vercel Production deployment `dpl_75mVijDa38xscffdxegcREy7x5DU` は `READY`。main commit `fabfda1d3ea975ab4fd7ec5dbe89fac62a387c7b`。production aliasは `https://kuwakabu-sb.vercel.app`。Preview用Supabase URL/anon keyはPreview targetに限定して登録し、Production用環境変数はProduction targetのまま。Productionの接続先は変更していない。
- Staging Supabase project `kuwakabu-sb-test`（project ref `yimassklhmelgjdjmxil`、東京リージョン）は `ACTIVE_HEALTHY`。GitHub mainのDB構造を反映し、migration履歴131件。公開テーブル21/21でRLS有効、privateテーブル2/2でRLS有効。private schemaのUSAGEはanon/authenticatedともに不可。private fee/payment tablesへのanon/authenticated SELECT権限なし。
- Staging DBの手数料設定は `fees_paused=true`、`fee_rate_basis_points=0`、`fee_effective_after=null`。auth.users 0、listings 0、orders 0、fee ledger 0。実在のテストアカウント・出品・注文はまだ作成していない。Production DBは別プロジェクトであり、staging準備作業では変更していない。
- Staging Security Advisor：critical 0。ログイン済みRPCのSECURITY DEFINER警告22件（アプリ認証/当事者・管理者チェックを前提に必要なものとして維持）。private 2テーブルのRLS有効・ポリシーなしはINFO（直接アクセス権もない）。漏洩パスワード保護はFreeプランでは有効化できず未解決。
- Stagingで追加したRLS migration `20261213010000_enable_rls_on_private_fee_tables` と、anon admin RPC EXECUTE revokeを確認済み。公開テーブルにRLS無効のものは0。
- Preview deployment `dpl_27oPoPFnwqhLxAGMbGzmzm9hBnhF`（main commit、Preview用Supabase環境変数）は作成済みだが、最後の確認時点で `BUILDING`。READY確認と画面/認証の手動テストは未完了。
- 2アカウントE2E（登録、ログイン、出品、注文、交換、発送、受取、権限境界）は未完了。ユーザー本人が管理する2つのメールアカウントでの操作・メール確認が必要。実在アカウントをこちらで勝手に作成せず、パスワードもチャットで求めない。
- Cloudflareはまだ接続されていない。アカウント作成、API Token/Account ID、GitHub Actions Secrets/Variables、Worker runtime variablesの設定が必要。秘密情報はChatGPTに貼らない。Cloudflare Workerのデプロイ・workers.dev上の検証・DNS切替は未実施。Cloudflareは2026-09-04にWorkerサイズ制限を変更し、現在はFree/Paid共通で非圧縮64 MiB、圧縮サイズ上限なし。次のCI更新でWrangler dry-runによる実バンドルサイズ確認を追加する。
- Vercel Hobbyは商用マーケットプレイスの本番運用には使用しない。Cloudflareの利用条件・運用制限を確認し、Workers上の検証が完了するまでは本番aliasを切り替えない。Workers Paid等の課金は明示承認なしに有効化しない。
- Vercel重複プロジェクト `kuwakabu-sb-sfd9` は未削除。Vercel MCPに削除機能がないため、所有者が [削除画面](https://vercel.com/kuwakabu-sb/kuwakabu-sb-sfd9/settings/general#delete-project) で対象名を確認して削除する必要がある。メインの `kuwakabu-sb` プロジェクトは削除しない。
- Supabase Leaked Password ProtectionはFreeプランでは有効化不可。Pro以上への変更は月額課金が発生するため未実施。保護者/契約者の確認と費用承認なしにアップグレードしない。
- 実決済・売上分配・エスクロー・配送会社の代引APIは未接続。手数料は本番・stagingとも0％停止中を維持。未成年の契約資格、特商法表示、プライバシー/規約、禁止生体・輸入規制、死着/紛争対応の法務確認も公開前に必要。
- 以上から、現時点は「ビルド・DB基礎・権限の一部確認済み」だが「商用取引開始可能」「全機能E2E完了」ではない。外部アカウント設定・実機操作・契約/法務確認が終わるまで、売買開始を案内しない。

---

# 2026-12-13 最新ライブ確認（最優先・main commit faad6b500e01）

- GitHub Actions main CI run `49028503614`：全ジョブ成功。npm install、migration filename check、npm audit、lint、Next.js production build、Cloudflare Worker bundle buildがすべて完了・success。
- Vercel本番：deployment `dpl_4sArqMqKthwaTkdyNC6mxT5pfz54` が `READY`。commit `faad6b500e012b2b8f4cb6bd62ca469d5a38d3ce`。本番alias `https://kuwakabu-sb.vercel.app` を確認。
- Vercel runtime errors：直近24時間で0件。
- Supabase migrations：本番migration履歴 129 件を確認。
- Supabase Security Advisor：critical 0件。authenticated実行可能なSECURITY DEFINER RPC警告22件（既存機能上必要なため維持）、漏洩パスワード保護無効1件（Freeプラン制約で未解決）。Performance Advisorのunused index INFOは26件。利用実績がまだ少ないため、インデックスは削除しない。
- 本番DBの手数料設定：`fees_paused=true`、`fee_rate_basis_points=0`、`fee_effective_after=null`。手数料台帳0件、注文0件、出品0件。手数料0％・徴収停止を維持。
- GitHubのopen PR：0件。
- Vercelの重複プロジェクト `kuwakabu-sb-sfd9` は引き続き存在。削除は不可逆操作のため、所有者の最終確認が必要。
- 2アカウントE2E、Cloudflare/Netlify等の商用利用可能なホスティング移行、独自ドメイン/DNS切替は未完了。これらを完了したとは扱わない。

この節は文書内の古いdeployment ID・CI状態・migration件数・Advisor件数に優先する。実取引開始可能との判定ではない。

---

# クワカブSB 公開前チェックリスト

最終確認日：2026-12-13（JST・最新本番デプロイ再確認）

## 2026-12-13 最新確認（この節を最優先）

- Vercel本番デプロイ：deployment `dpl_H3R7psaquc9CCKPUYzzAsd5EEWny` が `READY`。GitHub `main` のコミット `59deaead03c905532126c645b954627c10d95cb3` を実行し、production alias `https://kuwakabu-sb.vercel.app` と `https://kuwakabu-sb-git-main-kuwakabu-sb.vercel.app` などに割り当て済み。alias errorなし。
- Vercelのプロジェクト詳細でも最新デプロイは上記deploymentで `READY`。この確認はビルド・デプロイ状態の確認であり、ログイン後の全機能E2Eテストを意味しない。
- Supabaseプロジェクト `wffzugczrennkkruiclp` は `ACTIVE_HEALTHY`。この確認だけでは全テーブル・全RPCの動作保証にはならない。
- GitHub PR #78 のCloudflare/OpenNext構成とTerser脆弱性修正はmainにマージ済み。GitHub Actionsでlint、npm audit、Next.js build、Cloudflare Worker bundle buildが成功。ただしCloudflareアカウントへの環境変数登録・Cloudflare上のpreview実行・本番デプロイ・DNS切替は未実施。Cloudflare用 `.dev.vars.example` はプレースホルダーであり、本番秘密情報ではない。
- 運営手数料は引き続き0％・徴収停止中。手数料再開、決済接続、課金プラン変更は実施していない。
- 2アカウントを使った実取引フローのE2Eテストは未完了。テスト用の別アカウントとユーザー本人による操作が必要。架空の本番注文・出品を作成してテストしない。
- Vercelの重複プロジェクト `kuwakabu-sb-sfd9` は削除未完了。削除は不可逆操作のため、所有者がVercelの削除画面で内容を確認して最終確定する必要がある。
- この文書の以下の「現在の確認済み状態」およびホスティング候補の記述には、2026-12-11時点のスナップショットが含まれる。上記の2026-12-13確認と矛盾する古いdeployment ID、CI状態、ホスティング候補の進捗は履歴情報として扱い、最新状態はこの節を参照する。各古いセキュリティ監査数値や設定値は再確認なしに現時点の数値として引用しない。

## 2026-12-13 追加ライブ監査（最新の実測値・上記の古い数値を上書き）

- Vercel Production：deployment `dpl_3TEZjcxjL9f4w376xaygbNzj5bs9` が `READY`。commit `3fc44ce20d2dedc90dcce60f2c4fb2237b4cd6d4`、本番alias `https://kuwakabu-sb.vercel.app` と `https://kuwakabu-sb-git-main-kuwakabu-sb.vercel.app` を確認。Build logは `Build Completed`。直近24時間のRuntime Errorsは0件。
- Supabase：`ACTIVE_HEALTHY`。本番 `supabase_migrations.schema_migrations` は128件。公開スキーマの全21テーブルでRLS有効。公開スキーマにRLS無効のテーブルなし。
- Supabase権限：`private` スキーマのUSAGEはanon/authenticatedともにfalse。privateテーブルへのanon/authenticated直接権限なし。手数料台帳・注文イベント等のセンシティブなテーブルでanon権限なし。Storageはlisting-photosの公開SELECTのみで、アップロード/更新/削除はauthenticatedユーザーが自分のフォルダに限定。
- SECURITY DEFINER：authenticated実行可能としてSecurity Advisorが警告する関数は22件。anon実行可能は0件。公開SECURITY DEFINER関数のsearch_pathはすべて空文字固定。認証uidチェックのない読み取り関数は `get_exchange_interest_counts`（承認済み出品の交換希望数集計）と `get_current_platform_fee_policy`（公開用の現在の手数料ポリシー）の2件で、いずれも読み取り専用。管理者RPCには管理者ロール確認とauth.uid()チェックを確認。警告を消すために必要なRPCの権限を一括剥奪しない。
- Supabase Advisor最新結果：critical 0件。warningは漏洩パスワード保護無効1件とauthenticatedからSECURITY DEFINER関数を実行可能22件。infoは未使用インデックス26件。未使用インデックスは利用実績が少ないため削除しない。漏洩パスワード保護はSupabase Freeでは利用不可のため、有料プランへ変更せず未解決として記録（公式：https://supabase.com/docs/guides/auth/password-security）。
- 現在の本番設定：`fees_paused=true`、`fee_rate_basis_points=0`、`fee_effective_after=null`。手数料台帳0件、注文0件、出品0件。規約同意テーブルには `2026-12-11-0pct` の同意記録1件。運営手数料0％を維持し、再開・徴収・有料プラン変更はしていない。
- オークション終了処理のCron `kuwakabu-process-listing-auctions` は毎分実行・active=true。
- 本番アプリのビルド・配信とDBの権限設定は確認済み。ただし本番データに出品・注文がなく、2アカウントの登録・出品・購入・交換・発送・受取を通したE2Eテストは未実施。これは未検証であり、動作成功とみなさない。
- Vercelの重複プロジェクト `kuwakabu-sb-sfd9` は引き続き存在。削除は不可逆のため、所有者が削除画面で最終確認するまで残す。
- 商用利用の重要な制約：Vercelの現行Hobby規約はpersonal or non-commercial useに限定。クワカブSBを商用マーケットプレイスとして運用する前に、商用利用可能なホスティングへ移行する必要がある（公式：https://vercel.com/legal/terms）。Netlify Freeは商用利用可能・Next.js SSR対応と公式が明記しているが、Free枠の上限があり、Netlifyアカウント接続・環境変数登録・Deploy Preview検証・DNS切替は未実施（https://www.netlify.com/solutions/web-applications/）。運営者が18歳未満の場合は日本の契約要件・法定代理人の同意/関与とNetlifyの利用条件を先に確認し、年齢や契約主体を偽らない。
- この追加監査では取引データの作成、手数料設定変更、プラン変更、ドメイン/DNS変更、プロジェクト削除は行っていない。後続のSECURITY DEFINER対策migrationは下記に記録。

## 2026-12-13 SECURITY DEFINER追加対策（後続更新）

- 最新DB migration `20261212212629_revoke_default_public_function_execute` を本番適用。Postgresが今後作成する関数について、グローバルな `PUBLIC` EXECUTE自動付与を無効化し、`public` スキーマでは `anon`・`authenticated`・`service_role` への自動付与も無効化。
- 既存RPCの権限は変更していない。Advisorの22件はアプリのログイン済み利用者が実際に使う必要があるRPCで、全22件とも `anon` EXECUTEなし、`PUBLIC` EXECUTEなし、固定空 `search_path` を確認。22件中20件は `auth.uid()` を使ったログイン・所有者/当事者チェックを含む。管理者RPC5件はさらに `app_metadata` の管理者ロール確認を含む。残る2件は読み取り専用の安全な情報（現在の手数料ポリシー、承認済み出品の交換希望数）だけを返す。
- そのためAdvisorの `authenticated_security_definer_function_executable` 22件は意図したRPC公開を検知する警告として残す。これらを一括でREVOKEすると、利用者の規約同意・購入・注文更新・交換・入札・管理者機能が壊れるため実施しない。Supabase公式も関数ごとの必要性を判断し、PUBLICおよび各ロールのEXECUTE権限を個別に絞ることを推奨（https://supabase.com/docs/guides/database/functions）。
- 新しい関数のデフォルトEXECUTE権限を閉じる設定は本番DBで検証済み。既存22 RPCのauthenticated EXECUTEは維持、anon/public EXECUTEは0件。今後追加するRPCは必要なロールへ明示的にGRANTすること。
- 最新の本番デプロイは `dpl_8RVEG8AN7g9L8G8wmHcxzd1cagmM`、commit `de66cef3c49dae8e995b3b8e1ace907529babdad`、状態 `READY`、本番alias `https://kuwakabu-sb.vercel.app`。直近1時間のruntime errors 0件。GitHub Actions CI #621はlint成功、Next.js build実行中の時点で確認しており、全CI完了とは未確認。
- Supabase本番migration履歴は129件。手数料0％・停止中の設定は変更していない。漏洩パスワード保護の警告1件はSupabase Freeプランの制約により未解決。



最終確認日：2026-12-11（JST・本番デプロイ/CI再照合）

> **現在は運営手数料0％・徴収停止中。** 本番DBで `fees_paused=true`、`fee_rate_basis_points=0`、未精算台帳0件を確認。停止中は売買・交換の手数料計上も未払いによる新規活動制限も無効。将来の再開は事前告知・明示的同意・適用開始日時の設定後に限り、再開前に作成された出品には遡及適用しない。

この文書は、確認済みの実装・公開状態と、実取引開始前に人が行う必要がある作業を分けて記録する。未完了項目が残る間は「完成」「決済可能」「法令対応済み」と案内しない。

## 現在の確認済み状態

- GitHub `main` にはPayPay DBガード・Netlify移行設定・README/公開前チェックリストの修正を反映済み。最新のアプリ実行コードの本番反映確認と、最新コミットのCI結果は別項目として追跡する。DB migration `20261210233250_block_unintegrated_paypay_order_rpc.sql` と `20261211003709_prevent_seller_manual_sale_status_bypass.sql` は本番Supabaseへ適用し、Git管理済み。後者では出品者がDB/APIを直接呼んで `approved` から `sold` へ変更する抜け道をDBトリガーで拒否し、注文完了処理だけが売却済みへ進めるようにした。
- Supabase本番DBへ手数料支払い報告RPC、規約同意監査テーブル/認証トリガー、既存会員向け同意RPC、手数料支払者の規約同意チェックを適用済み。新規登録トリガーは `AFTER INSERT` で規約バージョンがない登録を拒否する。既存会員はマイページから現行規約を確認して同意でき、売買の出品者・差額交換の支払者が同意していない場合は手数料対象取引の完了をDBで拒否する。
- 過去のVercel Productionビルドには `app/admin/fees/page.tsx` と `app/mypage/page.tsx` のTSX構文エラーによる失敗があったが、後続修正で解消。最新のREADYなVercel Productionデプロイは `dpl_5yfbjzRHCwoWPEDmJNNrvrJGn2jb`、コミット `d7e993177faab5134e047a78ff5893c203354a63`（公開前チェックリスト更新）。本番alias `https://kuwakabu-sb.vercel.app` に割り当て済み。Vercel Hobbyは商用マーケットプレイスの本番運用先として採用しない方針のため、Netlify移行も未実施。追加migration `20261211034621_align_cod_payment_method_error_wording` は本番Supabaseへ適用し、同じバージョン名のファイルをGitHubに登録済み。DBのPayPay拒否メッセージもUIと同じ「代金引換」に統一した。Netlify移行も未実施。
- Vercel Production alias `https://kuwakabu-sb.vercel.app` が割り当て済み。
- 本番HTTPスモークテスト：トップ、商品一覧、出品作成、交換広場、マイページ、管理画面、認証コールバック、パスワード再設定の各GETでHTTP 200を確認。これは画面の配信確認であり、ログイン後の操作やフォーム送信のE2E成功を意味しない。
- ログイン・新規登録はトップページ上のモーダル。独立した `/login` や `/signup` ページは存在せず、これらのURLが404になるのは現状のルーティングどおり。
- Supabaseプロジェクトは `ACTIVE_HEALTHY`。公開スキーマ14テーブルすべてでRLSが有効（14/14）。
- Supabase Security Advisorの重大（critical）警告は0件。Security Definer関数18件を点検し、`anon` にEXECUTE権限がある関数は0件、`search_path`固定がない関数も0件。15件の認証済みRPCは内部で利用者・管理者権限を検証する設計のため、Security Advisorの「authenticatedから実行可能」警告は残る。これは一律に公開実行権を付けた状態ではなく、関数ごとの認可確認が必要な警告として追跡する。
- Supabaseの漏洩パスワード保護はFreeプランでは有効化できず、Pro以上の機能。プラン変更は無断で行わない。Freeのままではこの警告が残るため、最低パスワード長・文字要件をAuth設定で強化する操作が別途必要。
- Supabase本番のmigration履歴とGitHub `main` の `supabase/migrations` を突合し、80件すべてがバージョン・名前とも一致（DBのみ/Repoのみの差分0件）。以前のタイムスタンプずれと重複候補ファイルを修正し、Auth規約同意トリガーの初回作成（BEFORE）と後続修正（AFTER）を別migrationとして正しく復元。
- 公開スキーマのSECURITY DEFINER関数18件はすべて空の固定search_pathを使用。anon実行可能関数は0件。authenticated実行可能15件は、当事者・管理者の権限チェックを伴う操作、または公開中商品の交換希望数集計などの読み取りRPC。Security Advisorの15件の警告はSECURITY DEFINER関数がauthenticatedから呼び出せることを検出したもので、個別に権限と認証チェックを確認済み。必要なRPC権限を一括剥奪すると注文・交換機能が壊れるため変更していない。
- Security Advisorの未解決警告：漏洩パスワード保護が無効（1件）。未使用インデックスの情報レベル指摘もあるが、利用実績が少ない段階で削除しない。
- 過去7日間の集計では旧デプロイで動的ルート名衝突が7回記録されたが、最後の発生は現行デプロイより前。現行Productionの直近1時間のruntime error集計は0件。現行デプロイのビルドは成功しているが、実ユーザー操作によるE2E検証は未完了。
- 注文・交換の手数料計上処理は将来の再開に備えて実装済み。ただし本番設定は `fees_paused=true`、`fee_rate_basis_points=0` であり、停止中は売買・交換とも手数料を計上しない。売買完了処理は停止中に率・金額を0にし、交換完了処理は停止中に台帳記録を行わない。再開後の対象出品は `fee_effective_after` 以降に新規作成された出品に限定する。
- 本番DBの点検結果（2026-12-11）：`fees_paused=true`、`fee_rate_basis_points=0`、完了売買0件・完了差額交換0件・手数料台帳0件。未精算残高は0円。実取引データがないため、これは売買・交換E2Eの成功証明ではない。
- マイページには将来の手数料再開後に使う未収金額・計算根拠・記録ID・支払い報告UIが実装済み。現在は手数料停止中・未精算残高0円のため、支払義務はなく、未払いによる出品・交換等の制限も適用しない。DBトリガー `block_new_activity_for_unpaid_fees` は `fees_paused=true` の間は新しい活動を通過させる。
- 利用規約 `/terms` は現在の無料運営期間を明記し、売買・交換とも手数料0％、徴収なし、未払いなしと説明。将来再開する場合は事前告知・明示的同意・新規出品への将来適用のみとし、遡及請求しない。新規登録時の明示的なチェックボックス同意と、既存会員のマイページでの同意を説明し、閲覧や登録だけで同意とみなす表現を削除。代金引換注文は集金API未接続であること、規制対象生体の出品禁止と管理者による非公開対応を明記。新規登録時の同意バージョンをDBに記録するトリガーを追加し、最新バージョンを送らない新規登録は拒否する。既存会員向けの同意RPCとマイページUIも実装済み。ただし現在の本番DBには既存Authユーザー1件（管理者ロール1件）があり、同意記録は0件。既存アカウント本人がマイページで規約を確認して同意する操作は未完了。本人の同意を運営側が代行記録してはならない。
- 将来の手数料徴収方法は未完成：PayPay決済/API・Webhook・売上分配・エスクロー・銀行振込連携・支払先登録は未実装。現段階では手数料を徴収しない。PayPay個人送金で代替してはならない。代金引換も配送会社API未接続。手数料台帳は債務記録であり、送金の実行や回収を保証しない。個人間送金の宛先を推測して設定してはならない。
- 2026-12-11 PayPay準備：購入画面・注文APIに加え、Supabaseの `create_marketplace_order` RPCでも代金引換以外を拒否するDBガードを追加。認証ロールからPayPayを直接RPC指定するテストが拒否されることを確認。migration `20261210233250_block_unintegrated_paypay_order_rpc.sql` を本番適用・Git管理し、`docs/PAYPAY_INTEGRATION.md` に記録。実決済コード・APIキー・加盟店契約は未導入。
- GitHub Actions CI run #332・#333・#337・#344・#345・#346・#347・#348・#369・#373・#376・#377・#379・#391・#392・#398・#399が成功（npm install、migrationファイル名チェック、npm audit、TypeScript lint、Next.js production build）。最新#399は全工程成功。#380・#383・#384等の中間runは後続コミットによってキャンセルされた。#348で追加したブラウザセキュリティヘッダー設定はCI合格済みだが、本番デプロイは未反映。2026-12-11のVercel APIデプロイ試行は `402 payment_required`（Hobbyの日次APIデプロイ上限100件超過、24時間後に再試行可能）で拒否された。プラン変更・追加費用は発生させていない。

## 公開前に必ず人が実施すること

### 1. Supabase Auth設定

Supabase Dashboard → Authentication → URL Configuration

- Site URL：`https://kuwakabu-sb.vercel.app`
- Redirect URLs：
  - `https://kuwakabu-sb.vercel.app/auth/callback`
  - `https://kuwakabu-sb.vercel.app/auth/reset-password`
- Authentication → Providers → Email が有効であること。
- 2026-12-11：ユーザーから本番サイトで新規登録・ログイン・ログアウト・再ログイン・パスワード再設定まで成功したとの報告あり（ユーザー実機テスト報告。こちらでメール受信や認証ログを独立検証したものではない）。
- Supabase標準メール送信の制限を確認する。有料SMTP等は費用と契約条件を確認し、承認なしに契約しない。
- 漏洩パスワード保護は現在無効。Supabase Security Advisorの警告1件として未解決。Dashboard上で有効化可否・プラン制限を再確認する。

### 2. 2アカウントでの実機テスト

別々のテスト用アカウントを用意し、実際の売買・送金はせずに確認する。

- 登録、メール確認、ログイン、ログアウト、パスワード再設定。
- 写真付き出品、写真なし出品の拒否、写真URLを偽装した直接API操作のDB拒否。
- 通常価格の自動公開、異常価格の審査待ち・管理者アラート。
- 出品編集、再審査、取消。売却済みへの手動変更は不可とし、注文完了時にDBトリガーが自動更新すること。
- お気に入り、通報、出品者問い合わせ、二者間チャット、既読状態。
- 交換待機場への申請、複数希望者の表示、出品者の候補選択、交渉失敗、双方の完了確認。
- 注文申請、出品者承認・辞退、送料条件設定と購入者確認、発送情報、受取完了。
- 現在の本番設定で売買・交換の手数料が0円となり、台帳に未収金が作られず、未払い制限も発動しないこと。将来の料率・再開動作は本番ではなく隔離したテスト環境で検証すること。
- 支払者本人の支払い報告だけが受理され、第三者の手数料報告・改ざんが拒否されること。
- 最新規約の同意バージョンがない新規登録が拒否され、同意済み新規登録が監査テーブルに残ること。
- 取引当事者が規約・手数料率に同意した記録を残せること。新規登録時および既存会員の同意RPCを実装済み。実際の新規登録・既存会員同意・完了阻止のE2Eテストが必要。
- 非管理者が管理画面・管理RPCを実行できないこと。
- 他人の注文、問い合わせ、チャット、手数料台帳を閲覧できないこと。

テストデータは本番取引と明確に区別する。既存データを無断削除しない。

### 3. 決済と将来の手数料

- PayPayは画面・注文API・Supabase RPCで拒否され、PayPay指定の注文記録は作成されない。PayPay決済・送金・入金通知・売上分配は未接続。運営手数料の支払い報告・管理者照合UIは実装済みだが、送金先・支払方法は未設定で、アプリから支払うことはできない。PayPay公式ヘルプは、個人向けPayPayの送金機能で商品代金を受領する行為を加盟店規約違反としているため、個人アカウントを手数料受取先に使わない。商用利用が承認された加盟店/オンライン決済契約等が必要。
- 代金引換は配送会社API未接続。配送会社の集金確認を管理者が手動で記録するだけ。
- 2026-12-11追加修正：出品者がマイページ/APIから直接「売却済み」にして注文・将来の手数料台帳を回避できる経路をUIとDBトリガーの両方で遮断。出品者による `approved` → `sold` の直接変更を拒否し、注文完了処理が出品を売却済みに更新すると手数料停止中は0円を記録し、再開後の対象取引では所定率の台帳を記録する。通報投稿RLSも強化し、本人による自分の出品通報・最初からresolved/dismissed状態の通報作成をDBで拒否する。管理者は通報から理由を残して掲載中商品を非公開にできる専用RPC/UIを追加し、RPCはadminロールのみ実行可能（anon権限なし）。取引完了と台帳記録は同一DBトランザクション内で失敗時にロールバックされる。マイページの同意状態は terms_acceptances の記録を読み込むよう修正済み。これらの修正後E2Eテストは未実施。
- 手数料台帳は未収額の記録であり、請求・回収・自動徴収を保証しない。利用者の支払い報告は送金証明ではなく、運営者が実入金を確認する必要がある。現状、PayPayでの手数料受取先・請求リンク・決済API・Webhook・自動分配・エスクローは未設定。
- マーケットプレイス利用可否、加盟店契約、本人確認、未成年者の契約資格、売上金受取・分配、返金・紛争対応を決済事業者に確認する。PayPay公式ヘルプでは個人アカウントの送金で商品代金を受領することは禁止されている。
- 送金先、加盟店契約、APIキー、Webhook秘密鍵は未提供。推測で設定しない。実決済テストは必要な契約資格・本人確認・保護者等の同意を整えた後に行う。
- 実決済未接続の状態で「支払済み」「売上分配済み」と表示しない。

### 4. 法令・取引ルール・年齢

- 運営者・出品者の法的立場、継続反復販売の事業者該当性、特定商取引法の表示義務、返品・キャンセル条件、プラットフォーム責任を専門家または関係行政窓口に確認する。
- 通信販売の表示が必要な場合、事業者の正式名称・住所・電話番号、価格・送料、支払時期と方法、引渡時期、返品特約等を正確に用意する。未確認の個人情報を公開しない。
- 利用規約、プライバシーポリシー、禁止出品物・禁止行為、通報対応、返金・紛争対応、個人情報の保管・削除方針を確定し、レビューする。
- 運営者が未成年の場合、事業運営・決済契約・個人情報の取扱い等について保護者と専門家に確認する。年齢や契約資格を偽らない。
- 昆虫の輸入・販売は種ごとに植物防疫法、外来生物法、種の保存法等の該当性を確認する。必要な許可・証明・検査を満たさない生体を出品・輸入しない。
- 生体発送の梱包、気温、配送会社の引受条件、死着・遅延時の対応を出品者向けルールとして定める。

## ホスティング・費用の制約

- 現在のVercelチームはHobbyプランであり、商用マーケット運営には適合しない。`netlify.toml` を追加してNetlify Freeへの移行準備を行った。Netlify公式はFreeプランの商用利用可・Next.js SSR対応を明記しているが、300 credits/月の上限がある。Netlifyへの接続・環境変数登録・Deploy Preview検証・DNS切替は未実施。
- Netlify Freeへの切替は、所有者がNetlifyアカウントを接続し、Supabaseの公開環境変数を登録してDeploy Previewを実地検証した後に行う。現行Vercel Productionは切替完了まで残す。
- Supabase FreeとGitHub無料枠を前提とし、有料SMTP、API、ドメイン、DBプロジェクトを無断で追加しない。

### 無料ホスティング候補の追加調査（2026-12-11）

- Netlify Free は公式料金・請求ドキュメントで $0/月・300 credits/月、ハード上限、Freeプランでは超過課金されないことを掲示。公式Web Applications FAQはNext.js SSR対応と、Free planで商用利用可能であることを明記している。Vercel Hobby（非商用限定）の代替候補として有力。ただしクレジット上限、Functions/SSRの実使用量、Supabase環境変数、画像アップロード、Auth callback、独自ドメインなしの運用可否を移行前に検証する必要がある。
- Cloudflare Workers Free は100,000 requests/day・CPU 10ms/request等の枠があるが、Next.jsのOpenNext互換性・実装変更量を別途検証する必要がある。現段階ではNetlifyより移行リスクが高い候補として保留。
- Render Free Web Serviceは公式文書が本番アプリには使用しないよう明記しているため、常時利用するマーケットプレイス本番候補から除外。
- いずれも新規アカウント作成、デプロイ、DNS変更、既存Vercel停止は未実施。ユーザーの明示承認なしに移行しない。
- Netlify Self-Serve Agreementは原則13歳以上としつつ、米国外では居住国の最低年齢がより高い場合があると明記。日本では成年年齢は18歳で、未成年者の法律行為には原則として法定代理人の同意が必要（民法5条）。したがって、18歳未満の本人がNetlifyの契約・事業主体となる場合は、保護者等の法定代理人の同意・関与とNetlifyの適用条件を先に確認する。年齢や事業主体を偽って登録しない。

## 公式確認先

- 消費者庁・特定商取引法ガイド：https://www.no-trouble.caa.go.jp/what/mailorder/
- 法務省・成年年齢Q&A：https://www.moj.go.jp/MINJI/minji07_00238.html
- 農林水産省・生きた昆虫類を輸入される方へ：https://www.maff.go.jp/pps/j/trip/memo/live_insect.html
- 農林水産省・コガネムシ上科の輸入：https://www.maff.go.jp/pps/j/insect/koganemusi/index.html
- 環境省・特定外来生物の輸入手続：https://www.env.go.jp/nature/intro/1law/shiyou/yunyu.html
- Supabase・漏洩パスワード保護：https://supabase.com/docs/guides/auth/password-security
- PayPay・個人アカウントで商品代金を受け取れない案内：https://paypay.ne.jp/help-merchant/b0861/
- PayPay加盟店規約：https://about.paypay.ne.jp/terms/merchant/rule/store/20260601/
- Netlify Free料金：https://www.netlify.com/pricing/
- Netlify Web Apps FAQ（Next.js SSR・商用利用）：https://www.netlify.com/solutions/web-applications/
- Cloudflare Workers Free limits：https://developers.cloudflare.com/workers/platform/limits/
- Render Free service limitations：https://render.com/docs/free
- Netlify Terms：https://www.netlify.com/legal/terms-of-use/
- Netlify Privacy Policy：https://www.netlify.com/privacy/
- Netlify Self-Serve Agreement：https://www.netlify.com/pdf/self-serve-subscription-agreement.pdf
- 日本の成年年齢・未成年者の契約（法務省）：https://www.moj.go.jp/MINJI/minji07_00238.html
- Vercel利用規約：https://vercel.com/legal/terms
- Vercel Hobbyプラン：https://vercel.com/docs/plans/hobby
- Vercel商用利用ガイド：https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage

## 完了判定

実取引開始可能と判断するには、上記1〜4の人手確認、2アカウントE2Eテスト、ホスティング・決済事業者の利用条件確認がすべて必要。現時点で確認できたのは、アプリのビルド・本番ページ配信・DB基礎・注文/交換/手数料台帳の実装確認まで。実取引開始できる完成状態ではない。


## Cloudflare Worker deployment preparation (2026-12-13)

- Added a manual-only GitHub Actions workflow at `.github/workflows/deploy-cloudflare.yml`. It runs only when manually dispatched; it does not automatically deploy on pushes or merges.
- Before running it, configure GitHub repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The API token should use Cloudflare's "Edit Cloudflare Workers" template and be scoped to the intended account.
- Configure GitHub repository variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for build-time substitution. These are public client configuration values; never put a Supabase service-role key in GitHub variables or Cloudflare Worker variables.
- Configure the same two `NEXT_PUBLIC_SUPABASE_*` values in the Cloudflare Worker runtime Variables/Secrets dashboard. The deployment command uses `--keep-vars` to preserve dashboard-managed runtime variables.
- The workflow deploys the Worker named in `wrangler.jsonc` and does not change DNS or the Vercel project. Validate the resulting `workers.dev` endpoint and complete end-to-end checks before considering a DNS cutover.
- Cloudflare account creation, API token creation, GitHub secret/variable entry, Cloudflare preview/prod validation, and DNS cutover require the account owner. Never paste API tokens or other secrets into ChatGPT.
- Cloudflare Workers Free currently includes 100,000 Worker requests/day and 10 ms CPU per request; Workers Paid starts at USD $5/month, with additional usage pricing. Worker size is currently capped at 64 MiB uncompressed on both Free and Paid plans, with no compressed-size limit. The CI workflow runs `wrangler deploy --dry-run --outdir .wrangler-dry-run` to display and validate the actual upload bundle size. Do not enable a paid plan without explicit approval of recurring charges.
- This is deployment preparation only. Cloudflare is not connected, no credentials were added, and no Cloudflare deployment or DNS change was performed.
