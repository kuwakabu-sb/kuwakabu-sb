"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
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
  settled_at: string | null;
  settlement_reference: string | null;
  settlement_note: string | null;\n  payment_reported_at: string | null;\n  payment_report_reference: string | null;
};

const statusLabels: Record<string, string> = { due: "未収", paid: "支払済み", waived: "免除" };

export default function AdminFeesPage() {
  const router = useRouter();
  const [fees, setFees] = useState<Fee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [references, setReferences] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [processing, setProcessing] = useState<string | null>(null);

  const loadFees = useCallback(async () => {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) { router.replace("/"); return; }
    if (user.app_metadata?.role !== "admin") {
      setError("このページを利用する権限がありません。");
      return;
    }
    const { data, error: queryError } = await supabase.from("platform_fee_ledger")
      .select("id,order_id,exchange_request_id,payer_id,fee_kind,base_amount,rate_basis_points,fee_amount,status,created_at,settled_at,settlement_reference,settlement_note,payment_reported_at,payment_report_reference")
      .order("created_at", { ascending: false });
    if (queryError) throw queryError;
    setFees((data ?? []) as Fee[]);
  }, [router]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        await loadFees();
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "手数料台帳を読み込めませんでした。");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [loadFees]);

  async function settle(feeId: string, status: "paid" | "waived") {
    setError("");
    setNotice("");
    const reference = (references[feeId] ?? "").trim();
    const note = (notes[feeId] ?? "").trim();
    if (status === "paid" && !reference) {
      setError("入金確認番号・振込名義などを入力してください。");
      return;
    }
    if (status === "waived" && note.length < 5) {
      setError("免除理由を5文字以上で入力してください。");
      return;
    }
    const message = status === "paid"
      ? "実際の入金を確認済みとして、この手数料を支払済みにしますか？"
      : "この手数料を免除扱いにしますか？理由を記録します。";
    if (!window.confirm(message)) return;

    setProcessing(feeId);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("admin_settle_platform_fee", {
        p_fee_id: feeId,
        p_status: status,
        p_reference: status === "paid" ? reference : null,
        p_note: status === "waived" ? note : null,
      });
      if (rpcError) throw rpcError;
      await loadFees();
      setNotice(status === "paid" ? "支払済みとして記録しました。" : "免除として記録しました。");
      setReferences(current => ({ ...current, [feeId]: "" }));
      setNotes(current => ({ ...current, [feeId]: "" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "手数料の更新に失敗しました。");
    } finally {
      setProcessing(null);
    }
  }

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
    {notice && <p className="notice" role="status">{notice}</p>}
    {!error && <>
      <section className="auth-card">
        <p className="eyebrow">UNPAID FEES</p>
        <h2>{loading ? "集計中..." : "未収合計 ¥" + dueTotal.toLocaleString("ja-JP")}</h2>
        <div className="profile-line"><span>売買手数料</span><b>¥{saleTotal.toLocaleString("ja-JP")}</b></div>
        <div className="profile-line"><span>交換差額手数料</span><b>¥{exchangeTotal.toLocaleString("ja-JP")}</b></div>
        <p className="form-hint">入金を実際に確認した後でのみ「支払済みにする」を押してください。アプリは銀行・PayPayの入金を自動照合しません。</p>
      </section>
      <section className="inbox-section">
        <div className="section-heading"><div><p className="eyebrow">FEE LEDGER</p><h2>手数料記録</h2></div><span className="muted">{loading ? "読み込み中..." : fees.length + " 件"}</span></div>
        {loading ? <p className="muted">台帳を読み込んでいます...</p>
          : fees.length === 0 ? <p className="muted">手数料記録はまだありません。</p>
          : <div className="inquiry-list">{fees.map(fee => <article className="inquiry-card" key={fee.id}>
            <div className="inquiry-meta"><b>{fee.fee_kind === "sale" ? "売買成立手数料" : "交換差額手数料"}</b><span className="muted">{new Date(fee.created_at).toLocaleString("ja-JP")}</span></div>
            <p>計算対象：¥{fee.base_amount.toLocaleString("ja-JP")} ／ 率：{(fee.rate_basis_points / 100).toFixed(1)}％</p>
            <p>手数料：<b>¥{fee.fee_amount.toLocaleString("ja-JP")}</b> ／ 状態：{statusLabels[fee.status] ?? fee.status}</p>\n            {fee.payment_reported_at && <p className="form-hint">利用者の支払い報告：{new Date(fee.payment_reported_at).toLocaleString("ja-JP")} ／ 内容：{fee.payment_report_reference}</p>}
            {fee.order_id && <Link className="button outline" href={"/orders/" + fee.order_id}>注文詳細</Link>}
            {fee.status === "due" ? <div className="auth-card">
              <label htmlFor={"fee-reference-" + fee.id}>入金確認番号・振込名義など（支払済み処理に必須）</label>
              <input id={"fee-reference-" + fee.id} value={references[fee.id] ?? ""} onChange={event => setReferences(current => ({ ...current, [fee.id]: event.target.value }))} maxLength={120} placeholder="例：PayPay送金確認 12/10" />
              <button className="button gold" disabled={processing !== null} onClick={() => void settle(fee.id, "paid")}>{processing === fee.id ? "処理中..." : "入金確認済み・支払済みにする"}</button>
              <label htmlFor={"fee-note-" + fee.id}>免除理由（免除する場合）</label>
              <input id={"fee-note-" + fee.id} value={notes[fee.id] ?? ""} onChange={event => setNotes(current => ({ ...current, [fee.id]: event.target.value }))} maxLength={500} placeholder="免除理由を入力" />
              <button className="button outline" disabled={processing !== null} onClick={() => void settle(fee.id, "waived")}>免除として記録</button>
            </div> : <p className="form-hint">{fee.status === "paid" ? "確認記録：" + (fee.settlement_reference ?? "記録なし") : "免除理由：" + (fee.settlement_note ?? "記録なし")}{fee.settled_at ? " ／ 処理日時：" + new Date(fee.settled_at).toLocaleString("ja-JP") : ""}</p>}
            <p className="muted">支払者ID：{fee.payer_id} ／ 記録ID：{fee.id}</p>
          </article>)}</div>}
      </section>
    </>}
  </main>;
}
