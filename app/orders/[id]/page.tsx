"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "../../../client";

type Order = {
  id: string; listing_id: string; buyer_id: string; seller_id: string;
  listing_title_snapshot: string; item_price: number; shipping_amount: number;
  shipping_payer: "buyer" | "seller" | "to_be_agreed";
  payment_method: "paypay" | "cod"; payment_status: string; order_status: string;
  shipping_terms_confirmed_at: string | null;
  shipping_carrier: string | null; tracking_number: string | null;
  buyer_note: string | null; seller_note: string | null; created_at: string;
};

const orderLabels: Record<string, string> = {
  pending_seller_acceptance: "出品者の承認待ち", accepted: "出品者が承認しました",
  shipped: "発送済み", completed: "取引完了", cancelled: "キャンセル",
  rejected: "出品者が辞退", disputed: "確認が必要",
};
const paymentLabels: Record<string, string> = {
  pending: "支払い方法の接続待ち", buyer_reported: "購入者から支払い報告あり",
  confirmed: "支払い確認済み", cod_pending: "着払いの配達・集金待ち",
  cod_collected: "着払いの集金確認済み", refunded: "返金済み",
};

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [userId, setUserId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [collectionReference, setCollectionReference] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [shippingCarrier, setShippingCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [shippingAmount, setShippingAmount] = useState("0");
  const [shippingPayer, setShippingPayer] = useState<"" | "buyer" | "seller">("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const [{ data: { user }, error: authError }, { data, error: orderError }] = await Promise.all([
          supabase.auth.getUser(),
          supabase.from("marketplace_orders")
            .select("id,listing_id,buyer_id,seller_id,listing_title_snapshot,item_price,shipping_amount,shipping_payer,payment_method,payment_status,order_status,shipping_terms_confirmed_at,shipping_carrier,tracking_number,buyer_note,seller_note,created_at")
            .eq("id", params.id).single(),
        ]);
        if (authError) throw authError;
        if (!user) throw new Error("注文の確認にはログインが必要です。");
        if (orderError) throw orderError;
        const admin = user.app_metadata?.role === "admin";
        if (data.buyer_id !== user.id && data.seller_id !== user.id && !admin) throw new Error("この注文を確認する権限がありません。");
        if (active) {
          setUserId(user.id);
          setIsAdmin(admin);
          setOrder(data as Order);
          setShippingAmount(String(data.shipping_amount ?? 0));
          setShippingPayer(data.shipping_payer === "buyer" || data.shipping_payer === "seller" ? data.shipping_payer : "");
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "注文を読み込めませんでした。");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [params.id]);

  async function saveShippingTerms() {
    if (!order || !shippingPayer) return;
    const amount = Number(shippingAmount);
    if (!Number.isInteger(amount) || amount < 0 || amount > 99999999) {
      setActionMessage("送料は0〜99,999,999円の整数で入力してください。");
      return;
    }
    setActionBusy(true);
    setActionMessage("");
    try {
      const { error } = await createClient().rpc("set_marketplace_order_shipping", {
        p_order_id: order.id,
        p_shipping_amount: amount,
        p_shipping_payer: shippingPayer,
      });
      if (error) throw error;
      window.location.reload();
    } catch (e) {
      setActionMessage(e instanceof Error ? e.message : "送料条件を保存できませんでした。");
    } finally {
      setActionBusy(false);
    }
  }

  async function confirmShippingTerms() {
    if (!order || order.order_status !== "accepted" || order.shipping_terms_confirmed_at) return;
    setActionBusy(true);
    setActionMessage("");
    try {
      const { error } = await createClient().rpc("confirm_marketplace_order_shipping", {
        p_order_id: order.id,
        p_expected_shipping_amount: order.shipping_amount,
        p_expected_shipping_payer: order.shipping_payer,
      });
      if (error) throw error;
      window.location.reload();
    } catch (e) {
      setActionMessage(e instanceof Error ? e.message : "送料条件を確認できませんでした。");
    } finally {
      setActionBusy(false);
    }
  }

  async function confirmCodCollection() {
    if (!order) return;
    setActionBusy(true);
    setActionMessage("");
    try {
      const { error } = await createClient().rpc("admin_confirm_cod_collection", {
        p_order_id: order.id,
        p_collection_reference: collectionReference.trim(),
      });
      if (error) throw error;
      window.location.reload();
    } catch (e) {
      setActionMessage(e instanceof Error ? e.message : "着払い集金を確認できませんでした。");
    } finally {
      setActionBusy(false);
    }
  }

  async function cancelPendingOrder() {
    if (!order || order.order_status !== "pending_seller_acceptance") return;
    if (!window.confirm("出品者の承認前の購入申請を取り消しますか？")) return;
    setActionBusy(true);
    setActionMessage("");
    try {
      const { error } = await createClient().rpc("cancel_pending_marketplace_order", {
        p_order_id: order.id,
      });
      if (error) throw error;
      window.location.reload();
    } catch (e) {
      setActionMessage(e instanceof Error ? e.message : "購入申請を取り消せませんでした。");
    } finally {
      setActionBusy(false);
    }
  }

  async function updateOrder(action: "accept" | "reject" | "ship" | "complete") {
    if (!order) return;
    setActionBusy(true);
    setActionMessage("");
    try {
      const { error } = await createClient().rpc("update_marketplace_order", {
        p_order_id: order.id,
        p_action: action,
        p_shipping_carrier: action === "ship" ? shippingCarrier.trim() : null,
        p_tracking_number: action === "ship" ? trackingNumber.trim() : null,
      });
      if (error) throw error;
      window.location.reload();
    } catch (e) {
      setActionMessage(e instanceof Error ? e.message : "注文を更新できませんでした。");
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <main className="shell page-shell">
      <header className="topbar">
        <Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link>
        <nav><Link href="/listings">商品一覧</Link><Link href="/mypage">マイページ</Link></nav>
      </header>
      <section className="page-heading"><p className="eyebrow">ORDER</p><h1>注文内容</h1></section>
      {loading ? <p className="muted">読み込み中...</p> : !order ? (
        <div className="empty-market"><p>{error || "注文が見つかりません。"}</p><Link className="button outline" href="/mypage">マイページへ</Link></div>
      ) : (
        <section className="auth-card">
          <p className="eyebrow">ORDER STATUS</p>
          <h2>{orderLabels[order.order_status] ?? order.order_status}</h2>
          <p className="muted">注文番号：{order.id}</p>
          <div className="profile-line"><span>商品</span><b>{order.listing_title_snapshot}</b></div>
          <div className="profile-line"><span>商品価格</span><b>{"¥" + order.item_price.toLocaleString("ja-JP")}</b></div>
          <div className="profile-line"><span>運営手数料（3％予定）</span><b>{"¥" + Math.round(order.item_price * 0.03).toLocaleString("ja-JP")}</b></div>
          <div className="profile-line"><span>出品者受取予定額（送料別）</span><b>{"¥" + (order.item_price - Math.round(order.item_price * 0.03)).toLocaleString("ja-JP")}</b></div>
          <div className="profile-line"><span>送料</span><b>{order.shipping_amount > 0 ? "¥" + order.shipping_amount.toLocaleString("ja-JP") : "未確定"}</b></div>
          <div className="profile-line"><span>送料負担</span><b>{order.shipping_payer === "buyer" ? "購入者" : order.shipping_payer === "seller" ? "出品者" : "相談中"}</b></div>
          <div className="profile-line"><span>購入者の支払予定合計</span><b>{"¥" + (order.item_price + (order.shipping_payer === "buyer" ? order.shipping_amount : 0)).toLocaleString("ja-JP")}</b></div>
          <div className="profile-line"><span>支払い方法</span><b>{order.payment_method === "paypay" ? "PayPay" : "着払い（代金引換）"}</b></div>
          <div className="profile-line"><span>支払い状況</span><b>{paymentLabels[order.payment_status] ?? order.payment_status}</b></div>
          {order.shipping_carrier && <div className="profile-line"><span>配送会社</span><b>{order.shipping_carrier}</b></div>}
          {order.tracking_number && <div className="profile-line"><span>追跡番号</span><b>{order.tracking_number}</b></div>}
          {order.buyer_note && <div className="profile-line"><span>購入者メモ</span><b>{order.buyer_note}</b></div>}
          <p className="form-hint">注文申請を記録しました。現在はPayPay決済と配送会社の着払い集金が未接続です。この画面から支払いは行われません。</p>
          {userId === order.buyer_id && order.order_status === "pending_seller_acceptance" && <div className="inquiry-panel">
            <p className="form-hint">出品者の承認をお待ちください。承認前であれば、購入申請を取り消して商品を再び購入可能な状態に戻せます。</p>
            <button className="button outline full" disabled={actionBusy} onClick={cancelPendingOrder}>購入申請を取り消す</button>
          </div>}
          {userId === order.buyer_id && order.order_status === "accepted" && <div className="inquiry-panel">
            <h3>送料条件の確認</h3>
            <p>送料：{order.shipping_amount.toLocaleString("ja-JP")}円 ／ 負担者：{order.shipping_payer === "buyer" ? "購入者" : order.shipping_payer === "seller" ? "出品者" : "未設定"}</p>
            {order.shipping_terms_confirmed_at
              ? <p className="form-hint">送料条件を確認済みです。出品者の発送をお待ちください。</p>
              : <><p className="form-hint">出品者が設定した送料と負担者を確認してください。内容に同意できる場合のみ確認してください。</p>
                <button className="button gold full" disabled={actionBusy || !["buyer","seller"].includes(order.shipping_payer)} onClick={confirmShippingTerms}>送料条件に同意する</button></>}
          </div>}
          {userId === order.seller_id && order.order_status === "pending_seller_acceptance" && <div className="inquiry-panel">
            <h3>購入申請への対応</h3>
            <div className="actions">
              <button className="button gold" disabled={actionBusy} onClick={() => updateOrder("accept")}>注文を承認</button>
              <button className="button outline" disabled={actionBusy} onClick={() => updateOrder("reject")}>注文を辞退</button>
            </div>
          </div>}
          {userId === order.seller_id && order.order_status === "accepted" && <div className="inquiry-panel">
            <h3>送料・発送情報</h3>
            <label>送料（円）<input type="number" min="0" max="99999999" step="1" value={shippingAmount} onChange={e => setShippingAmount(e.target.value)} /></label>
            <label>送料を負担する人<select value={shippingPayer} onChange={e => setShippingPayer(e.target.value as "" | "buyer" | "seller")}><option value="">選択してください</option><option value="buyer">購入者</option><option value="seller">出品者</option></select></label>
            <button className="button outline full" disabled={actionBusy || !shippingPayer} onClick={saveShippingTerms}>送料条件を保存</button>
            <p className="form-hint">保存後、購入者が送料と負担者に同意すると発送できます。条件を変更すると再確認が必要です。運営手数料3％の計算には送料を含めません。</p>
            <p className="form-hint">{order.shipping_terms_confirmed_at ? "購入者の送料条件確認済み" : "購入者の送料条件確認待ち"}</p>
            <label>配送会社<input value={shippingCarrier} onChange={e => setShippingCarrier(e.target.value)} maxLength={80} placeholder="例：ヤマト運輸" /></label>
            <label>追跡番号<input value={trackingNumber} onChange={e => setTrackingNumber(e.target.value)} maxLength={100} placeholder="追跡番号" /></label>
            <button className="button gold full" disabled={actionBusy || !shippingCarrier.trim() || !trackingNumber.trim() || !shippingPayer || !order.shipping_terms_confirmed_at} onClick={() => updateOrder("ship")}>発送済みにする</button>
            {order.payment_method === "paypay" && order.payment_status !== "confirmed" && <p className="form-hint">PayPayの入金確認が完了するまで発送操作はできません。</p>}
            {order.payment_method === "cod" && <p className="form-hint">着払いは配送会社が配達時に代金を回収します。集金確認後、運営側で確認状態を更新します。</p>}
          </div>}
          {userId === order.buyer_id && order.order_status === "shipped" && order.payment_status === "confirmed" && <button className="button gold full" disabled={actionBusy} onClick={() => updateOrder("complete")}>受取を確認して取引完了</button>}
          {userId === order.buyer_id && order.order_status === "shipped" && order.payment_status === "cod_collected" && <button className="button gold full" disabled={actionBusy} onClick={() => updateOrder("complete")}>受取を確認して取引完了</button>}
          {userId === order.buyer_id && order.order_status === "shipped" && order.payment_method === "cod" && order.payment_status === "cod_pending" && <p className="form-hint">配送会社の着払い集金確認後、受取完了操作ができるようになります。</p>}
          {isAdmin && order.order_status === "shipped" && order.payment_method === "cod" && order.payment_status === "cod_pending" && <section className="inquiry-panel">
            <h3>着払いの集金確認（管理者）</h3>
            <label>配送会社の集金確認番号<input value={collectionReference} onChange={e => setCollectionReference(e.target.value)} maxLength={120} placeholder="追跡番号・集金伝票番号など" /></label>
            <button className="button gold full" disabled={actionBusy || !collectionReference.trim()} onClick={confirmCodCollection}>集金済みとして記録</button>
          </section>}
          {actionMessage && <p className="notice" role="status">{actionMessage}</p>}
          <div className="actions"><Link className="button outline" href={"/listings/" + order.listing_id}>商品ページ</Link><Link className="button gold" href="/mypage">マイページ</Link></div>
        </section>
      )}
    </main>
  );
}
