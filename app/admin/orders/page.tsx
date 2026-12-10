"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../client";

type Order = {
  id: string;
  listing_title_snapshot: string;
  item_price: number;
  shipping_amount: number;
  shipping_payer: "buyer" | "seller" | "to_be_agreed";
  payment_method: "paypay" | "cod";
  payment_status: string;
  order_status: string;
  created_at: string;
};

const orderLabels: Record<string, string> = {
  pending_seller_acceptance: "出品者の承認待ち",
  accepted: "承認済み",
  shipped: "発送済み",
  completed: "取引完了",
  cancelled: "キャンセル",
  rejected: "辞退",
  disputed: "確認が必要",
};
const paymentLabels: Record<string, string> = {
  pending: "入金待ち",
  buyer_reported: "購入者の支払報告あり",
  confirmed: "支払確認済み",
  cod_pending: "着払い集金待ち",
  cod_collected: "着払い集金確認済み",
  refunded: "返金済み",
};

export default function AdminOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) { router.replace("/"); return; }
        if (user.app_metadata?.role !== "admin") {
          setError("このページを利用する権限がありません。");
          return;
        }
        const { data, error: queryError } = await supabase.from("marketplace_orders")
          .select("id,listing_title_snapshot,item_price,shipping_amount,shipping_payer,payment_method,payment_status,order_status,created_at")
          .order("created_at", { ascending: false }).limit(100);
        if (queryError) throw queryError;
        if (active) setOrders((data ?? []) as Order[]);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "注文一覧を読み込めませんでした。");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [router]);

  const codPending = orders.filter(order =>
    order.payment_method === "cod" &&
    order.payment_status === "cod_pending" &&
    order.order_status === "shipped"
  );

  return <main className="shell page-shell">
    <header className="topbar">
      <Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link>
      <nav><Link href="/admin/review">出品審査</Link><Link href="/admin/fees">手数料台帳</Link><Link href="/mypage">マイページ</Link></nav>
    </header>
    <section className="page-heading">
      <p className="eyebrow">ADMINISTRATION</p>
      <h1>注文管理</h1>
      <p className="muted">注文状況と、着払いの集金確認が必要な取引を管理します。</p>
    </section>
    {error && <p className="notice" role="alert">{error}</p>}
    {!error && <section className="inbox-section">
      <div className="section-heading">
        <div><p className="eyebrow">COD COLLECTION</p><h2>着払い集金の確認待ち</h2></div>
        <span className="muted">{loading ? "確認中..." : codPending.length + " 件"}</span>
      </div>
      {codPending.length === 0 && !loading
        ? <p className="muted">集金確認待ちの着払い注文はありません。</p>
        : <div className="inquiry-list">{codPending.map(order => <article className="inquiry-card" key={order.id}>
            <div className="inquiry-meta"><b>{order.listing_title_snapshot}</b><span className="muted">{new Date(order.created_at).toLocaleString("ja-JP")}</span></div>
            <p>商品価格：¥{order.item_price.toLocaleString("ja-JP")} ／ 送料：¥{order.shipping_amount.toLocaleString("ja-JP")}（負担：{order.shipping_payer === "buyer" ? "購入者" : "出品者"}）</p>
            <p className="muted">着払い集金待ち・発送済み</p>
            <Link className="button gold" href={"/orders/" + order.id}>集金確認を開く</Link>
          </article>)}</div>}
    </section>}
    <section className="inbox-section">
      <div className="section-heading"><div><p className="eyebrow">ALL ORDERS</p><h2>注文履歴</h2></div><span className="muted">{loading ? "読み込み中..." : orders.length + " 件（最新100件）"}</span></div>
      {loading ? <p className="muted">注文を読み込んでいます...</p>
        : orders.length === 0 ? <p className="muted">注文はまだありません。</p>
        : <div className="inquiry-list">{orders.map(order => <article className="inquiry-card" key={order.id}>
          <div className="inquiry-meta"><b>{order.listing_title_snapshot}</b><span className="muted">{new Date(order.created_at).toLocaleString("ja-JP")}</span></div>
          <p>商品価格：¥{order.item_price.toLocaleString("ja-JP")} ／ {order.payment_method === "paypay" ? "PayPay" : "着払い"}</p>
          <p className="muted">取引：{orderLabels[order.order_status] ?? order.order_status} ／ 支払い：{paymentLabels[order.payment_status] ?? order.payment_status}</p>
          <Link className="button outline" href={"/orders/" + order.id}>注文詳細</Link>
        </article>)}</div>}
    </section>
  </main>;
}
