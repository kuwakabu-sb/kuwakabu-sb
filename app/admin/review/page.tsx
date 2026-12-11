"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../client";

type AdminAlert = { id: string; listing_id: string | null; alert_type: string; message: string; status: "open" | "resolved"; created_at: string };
type ListingReport = { id: string; listing_id: string; reason: string; details: string; status: "open" | "reviewing" | "resolved" | "dismissed"; created_at: string };
type ReportedListing = { id: string; title: string; category: string; species: string | null; price: number | null; photo_url: string | null; photo_urls?: string[] | null; status: string };
type ReviewItem = {
  id: string; title: string; category: string; species: string | null;
  price: number | null; description: string; photo_url: string; photo_urls?: string[] | null; created_at: string;
  listing_type: "sale" | "trade" | "both"; trade_want: string | null; allow_cash_difference: boolean;
};

export default function AdminReviewPage() {
  const router = useRouter();
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const [reports, setReports] = useState<ListingReport[]>([]);
  const [reportedListings, setReportedListings] = useState<Record<string, ReportedListing>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  async function load() {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) { router.replace("/"); return; }
      if (user.app_metadata?.role !== "admin") {
        setMessage("このページを利用する権限がありません。");
        return;
      }
      const { data, error } = await supabase.from("listings")
        .select("id,title,category,species,price,description,photo_url,photo_urls,created_at,listing_type,trade_want,allow_cash_difference,review_note")
        .eq("status", "pending_review").order("created_at", { ascending: true });
      if (error) throw error;
      setItems((data ?? []) as ReviewItem[]);
      const [{ data: alertData, error: alertError }, { data: reportData, error: reportError }] = await Promise.all([
        supabase.from("admin_alerts").select("id,listing_id,alert_type,message,status,created_at").order("created_at", { ascending: false }).limit(100),
        supabase.from("listing_reports").select("id,listing_id,reason,details,status,created_at").order("created_at", { ascending: false }).limit(100),
      ]);
      if (alertError || reportError) setMessage("価格アラート・通報を表示するには supabase/features.sql を実行してください。");
      setAlerts((alertData ?? []) as AdminAlert[]);
      const loadedReports = (reportData ?? []) as ListingReport[];
      setReports(loadedReports);
      // Load reported listings independently of the pending-review queue. A report
      // may target an already-published or hidden listing, not just a pending one.
      const reportedIds = [...new Set(loadedReports.map(report => report.listing_id))];
      if (reportedIds.length > 0) {
        const { data: listingData, error: listingError } = await supabase.from("listings")
          .select("id,title,category,species,price,photo_url,photo_urls,status")
          .in("id", reportedIds);
        if (listingError) throw listingError;
        const listingMap: Record<string, ReportedListing> = {};
        for (const listing of (listingData ?? []) as ReportedListing[]) listingMap[listing.id] = listing;
        setReportedListings(listingMap);
      } else {
        setReportedListings({});
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "審査データを読み込めませんでした。");
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function updateAlert(id: string) {
    const { error } = await createClient().from("admin_alerts").update({ status: "resolved" }).eq("id", id);
    if (error) setMessage(error.message);
    else setAlerts(current => current.map(a => a.id === id ? { ...a, status: "resolved" } : a));
  }

  async function updateReport(id: string, status: ListingReport["status"]) {
    const { error } = await createClient().from("listing_reports").update({ status }).eq("id", id);
    if (error) setMessage(error.message);
    else setReports(current => current.map(r => r.id === id ? { ...r, status } : r));
  }

  async function unpublishReportedListing(report: ListingReport) {
    const reason = window.prompt(
      "非公開理由を入力してください（5〜500文字）。この理由は出品者に表示される場合があります。",
      "通報内容を確認するため、一時的に非公開にしました。"
    );
    if (reason === null) return;
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5 || trimmedReason.length > 500) {
      setMessage("非公開理由は5〜500文字で入力してください。");
      return;
    }
    if (!window.confirm("通報対象の商品を非公開にしますか？")) return;

    setBusyId(report.id);
    setMessage("");
    try {
      const { error } = await createClient().rpc("admin_unpublish_reported_listing", {
        p_listing_id: report.listing_id,
        p_reason: trimmedReason,
      });
      if (error) throw error;
      setReports(current => current.map(r => r.id === report.id ? { ...r, status: "reviewing" } : r));
      setMessage("商品を非公開にしました。通報は確認中として残しています。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "商品を非公開にできませんでした。");
    } finally {
      setBusyId("");
    }
  }

  async function decide(item: ReviewItem, status: "approved" | "rejected") {
    const label = status === "approved" ? "掲載を承認" : "非承認";
    if (!window.confirm(`「${item.title}」を${label}しますか？`)) return;
    setBusyId(item.id); setMessage("");
    try {
      const reviewNote = status === "rejected" ? (rejectReasons[item.id] ?? "").trim() : null;
      if (status === "rejected" && (!reviewNote || reviewNote.length < 5 || reviewNote.length > 500)) {
        throw new Error("非承認理由を5〜500文字で入力してください。");
      }
      const { data: updated, error } = await createClient().from("listings")
        .update({ status, review_note: reviewNote, updated_at: new Date().toISOString() })
        .eq("id", item.id).eq("status", "pending_review")
        .select("id").maybeSingle();
      if (error) throw error;
      if (!updated) throw new Error("この商品はすでに審査状態が変更されています。再読み込みしてください。");
      setItems(current => current.filter(entry => entry.id !== item.id));
      setMessage(`「${item.title}」を${label}しました。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新できませんでした。");
    } finally { setBusyId(""); }
  }

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/mypage">マイページ</Link><Link href="/listings">商品一覧</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">ADMINISTRATION</p><h1>出品審査</h1><p className="muted">写真・商品説明・価格・法令上の問題を確認してから掲載してください。</p></section>
    {message && <p className="notice" role="status">{message}</p>}
    {!loading && <>
      <section className="inbox-section">
        <div className="section-heading"><div><p className="eyebrow">PRICE ALERTS</p><h2>価格異常アラート</h2></div><span className="muted">{alerts.filter(a => a.status === "open").length} 件未対応</span></div>
        {alerts.length === 0 ? <p className="muted">価格アラートはありません。50万円以上、または同カテゴリの掲載価格中央値から大きく外れた商品が通知されます。</p> :
          <div className="inquiry-list">{alerts.map(a => <article className="inquiry-card" key={a.id}><div className="inquiry-meta"><b>価格確認</b><span className="muted">{new Date(a.created_at).toLocaleString("ja-JP")}</span></div><p>{a.message}</p>{a.listing_id && <Link href={`/listings/${a.listing_id}`}>対象商品を確認</Link>}{a.status === "open" && <button className="button outline" onClick={() => updateAlert(a.id)}>確認済みにする</button>}</article>)}</div>}
      </section>
      <section className="inbox-section">
        <div className="section-heading"><div><p className="eyebrow">USER REPORTS</p><h2>商品通報</h2></div><span className="muted">{reports.filter(r => r.status === "open").length} 件未対応</span></div>
        {reports.length === 0 ? <p className="muted">通報はありません。</p> :
          <div className="inquiry-list">{reports.map(r => <article className="inquiry-card" key={r.id}><div className="inquiry-meta"><b>{r.reason}</b><span className="muted">{new Date(r.created_at).toLocaleString("ja-JP")}</span></div><p>{r.details}</p>
            {reportedListings[r.listing_id] ? <div className="reported-listing">
              <div className="review-photos">{(reportedListings[r.listing_id]!.photo_urls?.length ? reportedListings[r.listing_id]!.photo_urls : reportedListings[r.listing_id]!.photo_url ? [reportedListings[r.listing_id]!.photo_url] : []).map((url,index)=><img src={url!} alt={`${reportedListings[r.listing_id]!.title} 写真${index+1}`} key={url}/>)}</div>
              <b>{reportedListings[r.listing_id]!.title}</b>
              <p className="muted">{reportedListings[r.listing_id]!.category}{reportedListings[r.listing_id]!.species ? ` ・ ${reportedListings[r.listing_id]!.species}` : ""}{reportedListings[r.listing_id]!.price === null ? "" : ` ・ ¥${reportedListings[r.listing_id]!.price!.toLocaleString("ja-JP")}`}</p>
              <p className="muted">商品状態：{reportedListings[r.listing_id]!.status}</p>
              <Link href={`/listings/${r.listing_id}`}>商品ページを開く</Link>
            </div> : <p className="muted">商品情報を取得できませんでした（削除済み、または閲覧権限を確認してください）。</p>}
            <p className="muted">通報状態：{r.status}</p><div className="actions"><button className="button outline" onClick={() => updateReport(r.id,"reviewing")}>確認中</button><button className="button gold" onClick={() => updateReport(r.id,"resolved")}>対応完了</button><button className="button outline" onClick={() => updateReport(r.id,"dismissed")}>対象外</button>{r.status !== "resolved" && r.status !== "dismissed" && <button className="button outline" disabled={!!busyId} onClick={() => void unpublishReportedListing(r)}>対象商品を非公開にする</button>}</div></article>)}</div>}
      </section>
    </>}
    {loading ? <p className="muted">読み込み中...</p> : items.length === 0 ? <div className="empty-market"><h2>審査待ちの商品はありません</h2><p>新しい出品申請が届くとここに表示されます。</p></div> :
      <div className="review-list">{items.map(item => <article className="review-card" key={item.id}>
        <div className="review-photos">{(item.photo_urls?.length ? item.photo_urls : [item.photo_url]).map((url,index)=><img src={url} alt={`${item.title} 写真${index+1}`} key={url}/>)}</div>
        <div className="review-content"><p className="eyebrow">{item.category} ・ {item.listing_type === "trade" ? "交換のみ" : item.listing_type === "both" ? "販売・交換" : "販売のみ"} ・ {item.price === null ? "価格なし" : `¥${item.price.toLocaleString("ja-JP")}`}</p><h2>{item.title}</h2>
          {item.species && <p className="muted">{item.species}</p>}{item.trade_want && <p className="form-hint">交換希望：{item.trade_want}{item.allow_cash_difference ? "（差額相談可）" : ""}</p>}<p className="review-description">{item.description}</p>
          <p className="form-hint">申請日：{new Date(item.created_at).toLocaleString("ja-JP")}</p>
          <label>非承認理由（非承認にする場合は必須・5〜500文字）
            <textarea rows={3} maxLength={500} value={rejectReasons[item.id] ?? ""} onChange={event => setRejectReasons(current => ({ ...current, [item.id]: event.target.value }))} placeholder="例：写真で個体の状態を確認できないため、全身が分かる写真を追加してください。" />
          </label>
          <div className="actions"><button className="button gold" disabled={!!busyId} onClick={() => decide(item, "approved")}>{busyId === item.id ? "処理中..." : "掲載を承認"}</button><button className="button outline" disabled={!!busyId || (rejectReasons[item.id] ?? "").trim().length < 5} onClick={() => decide(item, "rejected")}>理由を付けて非承認</button></div>
        </div>
      </article>)}</div>}
  </main>;
}
