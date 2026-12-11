# PayPay決済 接続準備

最終更新日：2026-12-11

## 現在の状態

- PayPayの実決済は未接続。加盟店審査、APIキー、Secret、Webhook登録、決済状態の照合、マーケットプレイスの売上分配契約が未確認。
- そのため購入画面のPayPayは「準備中」として選択不可にし、注文APIとSupabaseの `create_marketplace_order` RPCの両方でPayPay指定を拒否する。DB側でも代金引換以外の注文を拒否するため、ブラウザからRPCを直接呼び出してもPayPay注文を作成できない。PayPayを選んだだけで注文・支払済みになる経路は作らない。
- DBガードは `supabase/migrations/20261210233250_block_unintegrated_paypay_order_rpc.sql` として本番適用・Git管理済み。認証ロールからのPayPay RPC呼び出しが `22023` で拒否されることをDB内テストで確認した。
- 代金引換も配送会社API未接続。現状の注文申請は支払いの発生を意味しない。

## PayPay公式資料から確認した接続要件

1. PayPayオンライン決済の利用申込みと加盟店審査が必要。
2. PayPay for Developersでマーチャント登録し、Sandbox用API Key/Secretを取得する。
3. Sandboxで決済作成・購入者リダイレクト・決済詳細照会を実装する。
4. 支払い状態は画面遷移だけで確定せず、サーバー側でPayPay APIの決済詳細を照会し、正式な完了状態を検証してから注文を支払済みにする。
5. Webhookを使う場合はPayPay側への申請・登録が必要。Webhookの署名/真正性検証、重複通知対策、冪等性、ログを実装する。
6. 本番接続時は送信元IP、Webhook URL、Callback URL、必要スコープなどの申請・登録が必要。

## クワカブSB固有の未解決事項

- クワカブSBはC2Cマーケットプレイス。PayPayの通常オンライン決済加盟店契約で、第三者出品者への売上分配・精算代行が認められるか未確認。
- PayPay決済を導入できても、出品者への売上分配と運営3%の控除が自動的に実現するとは限らない。契約上の販売主体、入金先、返金・チャージバック責任、分配方法をPayPayへ書面確認する。
- 決済事業者がマーケットプレイス型の分配を提供しない場合、別のマーケットプレイス対応PSPを比較する必要がある。
- 運営者の年齢・契約資格・本人確認を満たすこと。年齢や事業形態を偽った申込み、他人名義口座・個人間送金による代用はしない。
- 本番APIキーやSecretはGitHubへ登録しない。契約・審査・資格が確認できた後、ホスティング事業者の暗号化環境変数へ登録する。チャットにも秘密鍵を貼らない。

## 実装予定のサーバーフロー

1. ログイン済み購入者が承認済み出品の注文を作成する。
2. サーバーがDBから価格・出品者・注文状態を再取得し、ブラウザから送られた金額を信用しない。
3. サーバーが一意な決済IDを作成し、PayPay Sandboxの決済作成APIを呼ぶ。
4. PayPayが返すcheckout URLへ購入者を遷移させる。
5. 戻りURLは表示用に留め、成功判定には使わない。
6. サーバーがPayPayの決済詳細APIを照会し、決済ID・注文ID・金額・通貨・ステータスを照合する。
7. 正式な決済完了を確認した場合のみDBのpayment_statusをconfirmedへ進める。未払い・取消・期限切れ・不明状態では発送・取引完了を許可しない。
8. Webhookは通知の真正性と対象注文を検証し、重複処理を防ぐ。必要に応じてAPI照会で再確認する。
9. 返金・キャンセル・異常時の照合ログと管理者対応を用意する。

## 環境変数（審査・Sandbox準備後に設定）

- PAYPAY_MODE：sandbox または production
- PAYPAY_API_KEY
- PAYPAY_API_SECRET
- PAYPAY_MERCHANT_ID（PayPayから発行された場合）
- PAYPAY_WEBHOOK_SECRET（PayPayが提供する方式に応じて）
- PAYPAY_CALLBACK_URL
- PAYPAY_WEBHOOK_URL

値は未取得・未設定。ダミー値や推測値を登録しない。productionを有効にするのは、契約・審査・実機テスト・分配方法の確認後のみ。

## 代替候補：Stripe Connect + PayPay（2026-12-11 調査）

直接PayPay APIで出品者への売上分配を作り込む前に、Stripe Connectを優先候補として審査可否を確認する。

- Stripe公式サポートは、日本のStripeアカウントでPayPayを受け付けられること、PayPayがConnectに対応すること、ConnectプラットフォームのPayPay有効化はStripe側から開始する必要があることを明記している。
- Stripe公式Connectは、マーケットプレイス出品者のアカウント登録・本人確認・入金と、プラットフォーム手数料の徴収に対応する。StripeのAPIにはConnect専用の application_fee_amount がある。
- Stripe公式ウォレット対応表では、PayPayのConnect利用は招待リクエストが必要とされている。したがって、対応が一般公開・自動承認されているとは扱わず、Stripeに個別審査を依頼する。
- PayPayだけを有効にし、カード決済は決済手段一覧から有効化しない構成を検討できる。ただしConnectでPayPayのapplication feeと出品者への振込がクワカブSBのC2C生体売買モデルで承認されるか、Stripeから書面で確認するまで本番実装しない。
- 想定フロー：出品者がStripe Connected Accountを開設・本人確認 → 購入者がPayPayで決済 → Stripe側で決済完了を検証 → 商品価格の3%（送料除外）を application_fee_amount として運営に帰属させ、残額を出品者へ送金。返金・取消・チャージバック・Stripe決済手数料の負担者も契約前に決める。
- 日本のStripeアカウント有効化には事業情報・本人確認・入金用銀行口座が必要。PayPay審査では商品・価格・画像、ログインを含む決済フロー資料、「特定商取引法に基づく表記」ページ、事業者情報の一致などが求められる。クワカブSBはログイン必須のC2Cマーケットなので、審査用アカウントと画面遷移資料も必要になる。
- 未成年者が契約主体となる場合は、法定代理人の同意・関与とStripe/PayPayの契約要件を先に確認する。本人確認や事業者情報を他人名義で偽装しない。銀行口座・本人確認・契約資格が揃わない間は本番決済を有効にしない。

### Stripe公式資料
- 日本のStripeアカウントでPayPayを受け付ける（Connect審査）：https://support.stripe.com/questions/accepting-paypay-payments-for-japan-based-stripe-accounts?locale=ja-JP
- Stripe Connect マーケットプレイス：https://stripe.com/jp/connect/marketplaces
- PayPayのConnect対応表（招待リクエスト注記）：https://docs.stripe.com/payments/wallets?locale=ja-JP
- 日本のStripeアカウント開始要件：https://support.stripe.com/questions/getting-started-with-stripe-a-guide-for-users-in-japan?locale=ja-JP
- Connect application_fee_amount：https://docs.stripe.com/api/payment_intents/capture

## 次に必要な外部作業

- PayPayオンライン決済の申込み窓口に、C2Cマーケットプレイスであること、出品者と購入者が個人であること、運営3%を控除したいこと、売上を出品者へ分配したいことを明示して、取扱可否と必要契約を確認する。
- Sandbox利用資格とAPIキーの発行。
- マーケットプレイス売上分配に対応する契約・PSPの確定。
- 年齢・本人確認・契約資格の確認。

## 公式資料

- PayPayオンライン決済：https://paypay.ne.jp/store-online/
- PayPay Web Payment 開発資料：https://developer.paypay.ne.jp/products/docs/webpayment
- PayPay本番接続申請FAQ：https://integration.paypay.ne.jp/hc/ja/articles/9651026891919
- PayPay Webhook FAQ：https://integration.paypay.ne.jp/hc/ja/articles/4414048508943
- PayPay個人送金で商品代金を受け取れない案内：https://paypay.ne.jp/help-merchant/b0861/
