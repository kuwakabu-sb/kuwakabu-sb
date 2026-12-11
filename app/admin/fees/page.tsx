"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../client";

type FeePaymentRequest = { id: string; fee_id: string; payer_id: string; payer_email: string | null; payer_nickname: string; message: string; admin_reply: string | null; status: "open" | "replied" | "closed"; created_at: string; replied_at: string | null };
type Fee = {
  id: string;
  order_id: string | null;
  exchange_request_id: string | null;
  payer_id: string;
  payer_email: string | null;
  payer_nickname: string;
  fee_kind: "sale" | "exchange_difference";
  base_amount: number;
  rate_basis_points: number;
  fee_amount: number;
  status: "due" | "paid" | "waived";
  created_at: string;
  settled_at: string | null;
  settlement_reference: string | null;
  settlement_note: string | null;
  payment_reported_at: string | null;
  payment_report_reference: string | null;
};

const statusLabels: Record<string, string> = { due: "未収", paid: "支払済み", waived: "免除" };

export default function AdminFeesPage() {
  const router = useRouter();
  const [fees, setFees] = useState<Fee[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<FeePaymentRequest[]>([]);
  const [requestReplies, setRequestReplies] = useState<Record<string, string>>({});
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
    const [{ data, error: queryError }, { data: requestData, error: requestError }] = await Promise.all([
      supabase.rpc("admin_list_platform_fee_ledger"),
      supabase.from("platform_fee_payment_requests")
        .select("id,fee_id,payer_id,message,admin_reply,status,created_at,replied_at")
        .order("created_at", { ascending: false }),
    ]);
    if (queryError) throw queryError;
    if (requestError) throw requestError;
    setFees((data ?? []) as Fee[]);
    const feeRows = (data ?? []) as Fee[];
    const requestRows = (requestData ?? []) as Omit<FeePaymentRequest,"payer_email"|"payer_nickname">[];
    setPaymentRequests(requestRows.map(request => {
      const fee = feeRows.find(item => item.id === request.fee_id);
      return { ...request, payer_email: fee?.payer_email ?? null, payer_nickname: fee?.payer_nickname ?? "会員" };
    }));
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

  async function replyToPaymentRequest(requestId: string) {
    const reply = (requestReplies[requestId] ?? "").trim();
    if (reply.length < 1 || reply.length > 2000) {
      setError("返信は1〜2000文字で入力してください。");
      return;
    }
    setProcessing(requestId); setError(""); setNotice("");
    try {
      const { error: rpcError } = await createClient().rpc("admin_reply_fee_payment_request", {
        p_request_id: requestId, p_reply: reply, p_status: "replied",
      });
      if (rpcError) throw rpcError;
      await loadFees();
      setRequestReplies(current => ({ ...current, [requestId]: "" }));
      setNotice("支払い案内を返信しました。");
    } catch (e) { setError(e instanceof Error ? e.message : "返信できませんでした。"); }
    finally { setProcessing(null); }
  }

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
      <p className="muted">売買成立時の商品価格の3％、現金差額交換の差額3％を記録します。商品同士のみの交換は0円で、送料は計算対象外です。</p>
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
        <div className="section-heading"><div><p className="eyebrow">PAYMENT GUIDANCE</p><h2>支払い方法の問い合わせ</h2></div><span className="muted">{paymentRequests.filter(item => item.status === "open").length} 件返信待ち</span></div>
        {paymentRequests.length === 0 ? <p className="muted">支払い方法の問い合わせはありません。</p> : <div className="inquiry-list">{paymentRequests.map(request => {
          const fee = fees.find(item => item.id === request.fee_id);
          return <article className="inquiry-card" key={request.id}>
            <div className="inquiry-meta"><b>{request.payer_nickname} さん</b><span className="muted">{new Date(request.created_at).toLocaleString("ja-JP")}</span></div>
            <p>手数料：<strong>¥{fee?.fee_amount?.toLocaleString("ja-JP") ?? "確認中"}</strong> ／ 状態：{request.status === "open" ? "返信待ち" : request.status === "replied" ? "返信済み" : "完了"}</p>
            <p>{request.message}</p>
            {request.admin_reply && <p className="form-hint">現在の案内：{request.admin_reply}</p>}
            {request.status !== "closed" && <div className="auth-card">
              <label htmlFor={"fee-request-reply-" + request.id}>支払い方法・支払先の案内</label>
              <textarea id={"fee-request-reply-" + request.id} value={requestReplies[request.id] ?? ""} onChange={event => setRequestReplies(current => ({ ...current, [request.id]: event.target.value }))} maxLength={2000} rows={4} placeholder="正式に利用可能な支払い方法だけを案内してください。" />
              <button className="button gold" disabled={processing !== null || (requestReplies[request.id] ?? "").trim().length < 1} onClick={() => void replyToPaymentRequest(request.id)}>{processing === request.id ? "送信中..." : "案内を返信する"}</button>
            </div>}
            <p className="muted">問い合わせID：{request.id} ／ 会員ID：{request.payer_id}</p>
          </article>;
        })}</div>}
      </section>
      <section className="inbox-section">
        <div className="section-heading"><div><p className="eyebrow">FEE LEDGER</p><h2>手数料記録</h2></div><span className="muted">{loading ? "読み込み中..." : fees.length + " 件"}</span></div>
        {loading ? <p className="muted">台帳を読み込んでいます...</p>
          : fees.length === 0 ? <p className="muted">手数料記録はまだありません。</p>
          : <div className="inquiry-list">{fees.map(fee => <article className="inquiry-card" key={fee.id}>
            <div className="inquiry-meta"><b>{fee.fee_kind === "sale" ? "売買成立手数料" : "交換差額手数料"}</b><span className="muted">{new Date(fee.created_at).toLocaleString("ja-JP")}</span></div>
            <p>計算対象：¥{fee.base_amount.toLocaleString("ja-JP")} ／ 率：{(fee.rate_basis_points / 100).toFixed(1)}％</p>
            <p>手数料：<b>¥{fee.fee_amount.toLocaleString("ja-JP")}</b> ／ 状態：{statusLabels[fee.status] ?? fee.status}</p>
            {fee.payment_reported_at && <p className="form-hint">利用者の支払い報告：{new Date(fee.payment_reported_at).toLocaleString("ja-JP")} ／ 内容：{fee.payment_report_reference}</p>}
            {fee.order_id && <Link className="button outline" href={"/orders/" + fee.order_id}>注文詳細</Link>}
            {fee.status === "due" ? <div className="auth-card">
              <label htmlFor={"fee-reference-" + fee.id}>入金確認番号・振込名義など（支払済み処理に必須）</label>
              <input id={"fee-reference-" + fee.id} value={references[fee.id] ?? ""} onChange={event => setReferences(current => ({ ...current, [fee.id]: event.target.value }))} maxLength={120} placeholder="例：PayPay送金確認 12/10" />
              <button className="button gold" disabled={processing !== null} onClick={() => void settle(fee.id, "paid")}>{processing === fee.id ? "処理中..." : "入金確認済み・支払済みにする"}</button>
              <label htmlFor={"fee-note-" + fee.id}>免除理由（免除する場合）</label>
              <input id={"fee-note-" + fee.id} value={notes[fee.id] ?? ""} onChange={event => setNotes(current => ({ ...current, [fee.id]: event.target.value }))} maxLength={500} placeholder="免除理由を入力" />
              <button className="button outline" disabled={processing !== null} onClick={() => void settle(fee.id, "waived")}>免除として記録</button>
            </div> : <p className="form-hint">{fee.status === "paid" ? "確認記録：" + (fee.settlement_reference ?? "記録なし") : "免除理由：" + (fee.settlement_note ?? "記録なし")}{fee.settled_at ? " ／ 処理日時：" + new Date(fee.settled_at).toLocaleString("ja-JP") : ""}</p>}
            <p>支払者：<b>{fee.payer_nickname}</b> ／ メール：{fee.payer_email ?? "未登録"}</p>
            <p className="muted">会員ID：{fee.payer_id} ／ 記録ID：{fee.id}</p>
          </article>)}</div>}
      </section>
    </>}
  </main>;
}
