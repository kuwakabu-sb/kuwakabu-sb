"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../client";

type Fee = {
  id: string;
  order_id: string | null;
  exchange_request_id: string | null;
  payer_id: string;
  fee_kind: "sale" | "exchange_difference";
  base_amount: number;
  rate_basis_points: number;
  fee_amount: number;
  status: "due" | "paid" | "waived";
  created_at: string;
};

const statusLabels: Record<string, string> = { due: "未収", paid: "支払済み", waived: "免除" };

export default function AdminFeesPage() {
  const router = useRouter();
  const [fees, setFees] = useState<Fee[]>([]);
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
        const { data, error: queryError } = await supabase.from("platform_fee_ledger")
          .select("id,order_id,exchange_request_id,payer_id,fee_kind,base_amount,rate_basis_points,fee_amount,status,created_at")
          .order("created_at", { ascending: false }).limit(200);
        if (queryError) throw queryError;
        if (active) setFees((data ?? []) as Fee[]);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "手数料台帳を読み込めませんでした。");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [router]);

  const due = fees.filter(fee => fee.status === "due");
  const dueTotal = due.reduce((sum, fee) => sum + fee.fee_amount, 0);
  const saleTotal = due.filter(fee => fee.fee_kind === "sale").reduce((sum, fee) => sum + fee.fee_amount, 0);
  const exchangeTotal = due.filter(fee => fee.fee_kind === "exchange_difference").reduce((sum, fee) => sum + fee.fee_amount, 0);

  return <main className="shell page-shell">
    <header className="topbar">
      <Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link>
      <nav><Link href="/admin/orders">注文管理</Link><Link href="/admin/review">出品審査</Link><Link href="/mypage">マイページ</Link></nav>
    </header>
    <section className="page-heading">
      <p className="eyebrow">ADMINISTRATION</p>
      <h1>運営手数料台帳</h1>
      <p className="muted">売買成立時の商品価格の3％、現金差額交換の差額3％を記録します。送料は計算対象外です。</p>
    </section>
    {error && <p className="notice" role="alert">{error}</p>}
    {!error && <>
      <section className="auth-card">
        <p className="eyebrow">UNPAID FEES</p>
        <h2>{loading ? "集計中..." : "未収合計 ¥" + dueTotal.toLocaleString("ja-JP")}</h2>
        <div className="profile-line"><span>売買手数料</span><b>¥{saleTotal.toLocaleString("ja-JP")}</b></div>
        <div className="profile-line"><span>交換差額手数料</span><b>¥{exchangeTotal.toLocaleString("ja-JP")}</b></div>
        <p className="form-hint">この画面は記録の確認用です。PayPay等からの自動徴収・自動入金照合・未収金の自動督促はまだ接続されていません。実際の回収と支払済みへの更新は、決済・会計の運用を決めてから実装する必要があります。</p>
      </section>
      <section className="inbox-section">
        <div className="section-heading"><div><p className="eyebrow">FEE LEDGER</p><h2>手数料記録</h2></div><span className="muted">{loading ? "読み込み中..." : fees.length + " 件（最新200件）"}</span></div>
        {loading ? <p className="muted">台帳を読み込んでいます...</p>
          : fees.length === 0 ? <p className="muted">手数料記録はまだありません。</p>
          : <div className="inquiry-list">{fees.map(fee => <article className="inquiry-card" key={fee.id}>
            <div className="inquiry-meta"><b>{fee.fee_kind === "sale" ? "売買成立手数料" : "交換差額手数料"}</b><span className="muted">{new Date(fee.created_at).toLocaleString("ja-JP")}</span></div>
            <p>計算対象：¥{fee.base_amount.toLocaleString("ja-JP")} ／ 率：{(fee.rate_basis_points / 100).toFixed(1)}％</p>
            <p>手数料：<b>¥{fee.fee_amount.toLocaleString("ja-JP")}</b> ／ 状態：{statusLabels[fee.status] ?? fee.status}</p>
            {fee.order_id && <Link className="button outline" href={"/orders/" + fee.order_id}>注文詳細</Link>}
            <p className="muted">記録ID：{fee.id}</p>
          </article>)}</div>}
      </section>
    </>}
  </main>;
}
