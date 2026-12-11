# クワカブSB 公開前チェックリスト

最終確認日：2026-12-11（JST・本番デプロイ/CI再照合）

> 3％手数料の徴収可否を最優先で再点検。現状は取引完了時の債務計算・記録・未払い制限・手動精算UIまで実装済みだが、実際の送金・分配・自動回収は未接続。

この文書は、確認済みの実装・公開状態と、実取引開始前に人が行う必要がある作業を分けて記録する。未完了項目が残る間は「完成」「決済可能」「法令対応済み」と案内しない。

## 現在の確認済み状態

- GitHub `main` にはPayPay DBガード・Netlify移行設定・README/公開前チェックリストの修正を反映済み。最新のアプリ実行コードの本番反映確認と、最新コミットのCI結果は別項目として追跡する。DB migration `20261210233250_block_unintegrated_paypay_order_rpc.sql` と `20261211003709_prevent_seller_manual_sale_status_bypass.sql` は本番Supabaseへ適用し、Git管理済み。後者では出品者がDB/APIを直接呼んで `approved` から `sold` へ変更する抜け道をDBトリガーで拒否し、注文完了処理だけが売却済みへ進めるようにした。
- Supabase本番DBへ手数料支払い報告RPC、規約同意監査テーブル/認証トリガー、既存会員向け同意RPC、手数料支払者の規約同意チェックを適用済み。新規登録トリガーは `AFTER INSERT` で規約バージョンがない登録を拒否する。既存会員はマイページから現行規約を確認して同意でき、売買の出品者・差額交換の支払者が同意していない場合は手数料対象取引の完了をDBで拒否する。
- 過去のVercel Productionビルドには `app/admin/fees/page.tsx` と `app/mypage/page.tsx` のTSX構文エラーによる失敗があったが、後続修正で解消。2026-12-11時点で確認できる最新のREADYなVercel Productionデプロイは `dpl_9hFRFf61pfpvMrPEhbQkqqbHsrd2`、コミット `9bb5e7ec0a7c99d7d703349a587f338805b23c6b`（APIの支払い方式エラー文言を「代金引換」に統一）。後続のマイグレーション名修正・公開前チェックリスト更新コミットのVercel Productionデプロイはキュー状態で、完了未確認。Vercel Hobbyは商用マーケットプレイスの本番運用先として採用しない方針のため、Netlify移行も未実施。追加migration `20261211034621_align_cod_payment_method_error_wording` は本番Supabaseへ適用し、同じバージョン名のファイルをGitHubに登録済み。DBのPayPay拒否メッセージもUIと同じ「代金引換」に統一した。Netlify移行も未実施。
- Vercel Production alias `https://kuwakabu-sb.vercel.app` が割り当て済み。
- 本番HTTPスモークテスト：トップ、商品一覧、出品作成、交換広場、マイページ、管理画面、認証コールバック、パスワード再設定の各GETでHTTP 200を確認。これは画面の配信確認であり、ログイン後の操作やフォーム送信のE2E成功を意味しない。
- ログイン・新規登録はトップページ上のモーダル。独立した `/login` や `/signup` ページは存在せず、これらのURLが404になるのは現状のルーティングどおり。
- Supabaseプロジェクトは `ACTIVE_HEALTHY`。公開スキーマ14テーブルすべてでRLSが有効（14/14）。
- Supabase Security Advisorの重大（critical）警告は0件。Security Definer関数18件を点検し、`anon` にEXECUTE権限がある関数は0件、`search_path`固定がない関数も0件。15件の認証済みRPCは内部で利用者・管理者権限を検証する設計のため、Security Advisorの「authenticatedから実行可能」警告は残る。これは一律に公開実行権を付けた状態ではなく、関数ごとの認可確認が必要な警告として追跡する。
- Supabaseの漏洩パスワード保護はFreeプランでは有効化できず、Pro以上の機能。プラン変更は無断で行わない。Freeのままではこの警告が残るため、最低パスワード長・文字要件をAuth設定で強化する操作が別途必要。
- Supabase本番のmigration履歴とGitHub `main` の `supabase/migrations` を突合し、80件すべてがバージョン・名前とも一致（DBのみ/Repoのみの差分0件）。以前のタイムスタンプずれと重複候補ファイルを修正し、Auth規約同意トリガーの初回作成（BEFORE）と後続修正（AFTER）を別migrationとして正しく復元。
- 公開スキーマのSECURITY DEFINER関数18件はすべて空の固定search_pathを使用。anon実行可能関数は0件。authenticated実行可能15件は、当事者・管理者の権限チェックを伴う操作、または公開中商品の交換希望数集計などの読み取りRPC。Security Advisorの15件の警告はSECURITY DEFINER関数がauthenticatedから呼び出せることを検出したもので、個別に権限と認証チェックを確認済み。必要なRPC権限を一括剥奪すると注文・交換機能が壊れるため変更していない。
- Security Advisorの未解決警告：漏洩パスワード保護が無効（1件）。未使用インデックスの情報レベル指摘もあるが、利用実績が少ない段階で削除しない。
- 直近30分の現行Productionデプロイのerror/fatalログ検索ではログなし。過去7日間の集計には旧デプロイで動的ルート名衝突が7回記録されている（最後の発生は現行デプロイより前）。現行デプロイのビルドは成功しているが、実ユーザー操作によるE2E検証は未完了。
- 注文・交換の手数料計算は3%（300 bps）、送料除外。売買完了時は出品者、現金差額交換完了時は差額支払者をpayerとして未収額を台帳へ記録。ユニーク制約で同一注文・交換の二重計上を防止し、金額整合性CHECKとRLSで台帳の直接書換えを禁止。管理者RPCで実入金確認後に手動精算する構成。
- 本番DBの点検結果：完了売買0件・完了差額交換0件・手数料台帳0件（現時点で実取引データなし）。台帳内の計算不一致0件、3%以外の率0件。これは未取引のため実取引E2Eの成功証明ではない。
- マイページに未収金額・計算根拠・記録ID・支払先確認の注意・未払い時の出品/交換制限を表示。利用者は実際に送金した後、取引番号等を使って支払い報告を提出でき、管理画面で報告内容を照合してから手動精算できる。報告だけでは支払済みにならない。
- 利用規約 `/terms` に売買3%、差額交換3%、差額なし交換0円、送料除外、手動精算、未払い制限を明記。新規登録時の明示的なチェックボックス同意と、既存会員のマイページでの同意を説明し、閲覧や登録だけで同意とみなす表現を削除。代金引換注文は集金API未接続であること、規制対象生体の出品禁止と管理者による非公開対応を明記。新規登録時の同意バージョンをDBに記録するトリガーを追加し、最新バージョンを送らない新規登録は拒否する。既存会員向けの同意RPCとマイページUIも実装済み。ただし現在の本番DBには既存Authユーザー1件（管理者ロール1件）があり、同意記録は0件。既存アカウント本人がマイページで規約を確認して同意する操作は未完了。本人の同意を運営側が代行記録してはならない。
- 実際の3%回収は未完成：PayPay決済/API・Webhook・売上分配・エスクロー・銀行振込連携・支払先登録は未実装。PayPay個人送金で代替してはならない。代金引換も配送会社API未接続。手数料台帳は債務記録であり、送金の実行や回収を保証しない。個人間送金の宛先を推測して設定してはならない。
- 2026-12-11 PayPay準備：購入画面・注文APIに加え、Supabaseの `create_marketplace_order` RPCでも代金引換以外を拒否するDBガードを追加。認証ロールからPayPayを直接RPC指定するテストが拒否されることを確認。migration `20261210233250_block_unintegrated_paypay_order_rpc.sql` を本番適用・Git管理し、`docs/PAYPAY_INTEGRATION.md` に記録。実決済コード・APIキー・加盟店契約は未導入。
- GitHub Actions CI run #332・#333・#337・#344・#345・#346・#347・#348・#369・#373・#376・#377・#379・#391・#392が成功（npm install、migrationファイル名チェック、npm audit、TypeScript lint、Next.js production build）。#380・#383・#384等の中間runは後続コミットによってキャンセルされたが、最新のアプリ・用語表示変更を含む#391は全工程成功。#348で追加したブラウザセキュリティヘッダー設定はCI合格済みだが、本番デプロイは未反映。2026-12-11のVercel APIデプロイ試行は `402 payment_required`（Hobbyの日次APIデプロイ上限100件超過、24時間後に再試行可能）で拒否された。プラン変更・追加費用は発生させていない。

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
- 売買手数料3%、差額なし交換0円、差額あり交換の差額3%が台帳に正しく記録されること。
- 支払者本人の支払い報告だけが受理され、第三者の手数料報告・改ざんが拒否されること。
- 最新規約の同意バージョンがない新規登録が拒否され、同意済み新規登録が監査テーブルに残ること。
- 取引当事者が規約・手数料率に同意した記録を残せること。新規登録時および既存会員の同意RPCを実装済み。実際の新規登録・既存会員同意・完了阻止のE2Eテストが必要。
- 非管理者が管理画面・管理RPCを実行できないこと。
- 他人の注文、問い合わせ、チャット、手数料台帳を閲覧できないこと。

テストデータは本番取引と明確に区別する。既存データを無断削除しない。

### 3. 決済と3%手数料

- PayPayは画面・注文API・Supabase RPCで拒否され、PayPay指定の注文記録は作成されない。PayPay決済・送金・入金通知・売上分配は未接続。運営手数料の支払い報告・管理者照合UIは実装済みだが、送金先・支払方法は未設定で、アプリから支払うことはできない。PayPay公式ヘルプは、個人向けPayPayの送金機能で商品代金を受領する行為を加盟店規約違反としているため、個人アカウントを手数料受取先に使わない。商用利用が承認された加盟店/オンライン決済契約等が必要。
- 代金引換は配送会社API未接続。配送会社の集金確認を管理者が手動で記録するだけ。
- 2026-12-11追加修正：出品者がマイページ/APIから直接「売却済み」にして注文・3%手数料台帳を回避できる経路をUIとDBトリガーの両方で遮断。出品者による `approved` → `sold` の直接変更を拒否し、注文完了処理が出品を売却済みに更新すると同時に3%台帳を記録する。通報投稿RLSも強化し、本人による自分の出品通報・最初からresolved/dismissed状態の通報作成をDBで拒否する。管理者は通報から理由を残して掲載中商品を非公開にできる専用RPC/UIを追加し、RPCはadminロールのみ実行可能（anon権限なし）。取引完了と台帳記録は同一DBトランザクション内で失敗時にロールバックされる。マイページの同意状態は terms_acceptances の記録を読み込むよう修正済み。これらの修正後E2Eテストは未実施。\n- 手数料台帳は未収額の記録であり、請求・回収・自動徴収を保証しない。利用者の支払い報告は送金証明ではなく、運営者が実入金を確認する必要がある。現状、PayPayでの手数料受取先・請求リンク・決済API・Webhook・自動分配・エスクローは未設定。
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
- Netlify Free料金：https://www.netlify.com/pricing/\n- Netlify Web Apps FAQ（Next.js SSR・商用利用）：https://www.netlify.com/solutions/web-applications/\n- Cloudflare Workers Free limits：https://developers.cloudflare.com/workers/platform/limits/\n- Render Free service limitations：https://render.com/docs/free\n- Netlify Terms：https://www.netlify.com/legal/terms-of-use/\n- Netlify Privacy Policy：https://www.netlify.com/privacy/\n- Netlify Self-Serve Agreement：https://www.netlify.com/pdf/self-serve-subscription-agreement.pdf\n- 日本の成年年齢・未成年者の契約（法務省）：https://www.moj.go.jp/MINJI/minji07_00238.html\n- Vercel利用規約：https://vercel.com/legal/terms
- Vercel Hobbyプラン：https://vercel.com/docs/plans/hobby
- Vercel商用利用ガイド：https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage

## 完了判定

実取引開始可能と判断するには、上記1〜4の人手確認、2アカウントE2Eテスト、ホスティング・決済事業者の利用条件確認がすべて必要。現時点で確認できたのは、アプリのビルド・本番ページ配信・DB基礎・注文/交換/手数料台帳の実装確認まで。実取引開始できる完成状態ではない。
