"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../../client";

const OWNER_ADMIN_ID = "b493159a-2749-4fba-a062-b2bdde68a47c";

type BeetleRecord = {
  id: string; user_id: string; species: string; sex: "male" | "female"; size_mm: number;
  origin: string | null; bloodline: string | null; evidence_photo_url: string;
  status: "published" | "needs_review" | "rejected"; review_reason: string | null; created_at: string;
};
type Report = { id: string; record_id: string; reporter_id: string; reason: string; details: string | null; status: string; created_at: string };
type Inbox = { id: string; record_id: string | null; report_id: string | null; inbox_type: string; message: string; status: string; created_at: string };

const reasonLabels: Record<string, string> = {
  size_exaggeration: "サイズ誇張", wrong_species: "種類違い",
  photo_or_measurement: "写真・測定の問題", other: "その他",
};

export default function RankingAdminPage() {
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<BeetleRecord[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [inbox, setInbox] = useState<Inbox[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || user.id !== OWNER_ADMIN_ID) { setAuthorized(false); setLoading(false); return; }
    setAuthorized(true);
    const [recordResult, reportResult, inboxResult] = await Promise.all([
      supabase.from("beetle_size_records").select("id,user_id,species,sex,size_mm,origin,bloodline,evidence_photo_url,status,review_reason,created_at").eq("status", "needs_review").order("created_at", { ascending: true }),
      supabase.from("beetle_size_reports").select("id,record_id,reporter_id,reason,details,status,created_at").in("status", ["open", "reviewing"]).order("created_at", { ascending: true }),
      supabase.from("beetle_size_admin_inbox").select("id,record_id,report_id,inbox_type,message,status,created_at").eq("status", "open").order("created_at", { ascending: true }),
    ]);
    if (recordResult.error || reportResult.error || inboxResult.error) {
      setMessage("受信箱を読み込めませんでした。管理者権限または通信状態を確認してください。");
    } else {
      setRecords((recordResult.data ?? []) as BeetleRecord[]);
      setReports((reportResult.data ?? []) as Report[]);
      setInbox((inboxResult.data ?? []) as Inbox[]);
    }
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function reviewRecord(recordId: string, status: "published" | "rejected") {
    setBusy(recordId); setMessage("");
    const { error } = await createClient().from("beetle_size_records").update({
      status, review_reason: status === "rejected" ? "運営確認により掲載不可" : null,
      reviewed_by: OWNER_ADMIN_ID, reviewed_at: new Date().toISOString(),
    }).eq("id", recordId);
    if (error) setMessage("個体の審査結果を保存できませんでした。");
    else { setMessage(status === "published" ? "ランキングに掲載しました。" : "掲載を見送りました。"); await load(); }
    setBusy("");
  }

  async function resolveReport(report: Report, status: "resolved" | "dismissed") {
    setBusy(report.id); setMessage("");
    const { error } = await createClient().from("beetle_size_reports").update({ status }).eq("id", report.id);
    if (error) setMessage("通報の処理に失敗しました。");
    else { setMessage("通報を処理しました。"); await load(); }
    setBusy("");
  }

  async function markInboxHandled(item: Inbox) {
    setBusy(item.id); setMessage("");
    const { error } = await createClient().from("beetle_size_admin_inbox").update({ status: "handled", handled_at: new Date().toISOString() }).eq("id", item.id);
    if (error) setMessage("受信箱の処理状態を更新できませんでした。");
    else { setMessage("受信箱を処理済みにしました。"); await load(); }
    setBusy("");
  }

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/rankings">ランキングを見る</Link><Link href="/mypage">マイページ</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">PRIVATE ADMIN</p><h1>サイズランキング管理</h1><p className="muted">審査待ちの登録と会員からの通報。運営者専用画面です。</p></section>
    {loading ? <p>読み込み中...</p> : !authorized ? <section className="empty-market"><h2>アクセスできません</h2><p>この画面は運営者専用です。</p></section> : <>
      <section className="inbox-section"><h2>運営受信箱（{inbox.length}）</h2>
        {inbox.length === 0 ? <p className="muted">未処理の通知はありません。</p> : inbox.map(item => <article className="listing-card" key={item.id}><div className="listing-info"><strong>{item.inbox_type === "suspicious_record" ? "要確認の個体登録" : "会員からの通報"}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString("ja-JP")}</small><button className="button outline" disabled={busy === item.id} onClick={() => void markInboxHandled(item)}>処理済みにする</button></div></article>)}
      </section>
      <section className="inbox-section"><h2>審査待ちの個体（{records.length}）</h2>
        {records.length === 0 ? <p className="muted">審査待ちはありません。</p> : records.map(item => <article className="listing-card" key={item.id}><img src={item.evidence_photo_url} alt="測定証明写真"/><div className="listing-info"><h3>{item.species}・{item.sex === "male" ? "オス" : "メス"}</h3><strong>{Number(item.size_mm).toFixed(1)} mm</strong><p>{item.origin ?? "産地未登録"} / {item.bloodline ?? "血統未登録"}</p><p className="muted">{item.review_reason}</p><div className="actions"><button className="button gold" disabled={!!busy} onClick={() => void reviewRecord(item.id, "published")}>掲載する</button><button className="button outline" disabled={!!busy} onClick={() => void reviewRecord(item.id, "rejected")}>掲載しない</button></div></div></article>)}
      </section>
      <section className="inbox-section"><h2>会員からの通報（{reports.length}）</h2>
        {reports.length === 0 ? <p className="muted">未処理の通報はありません。</p> : reports.map(report => { const record = records.find(item => item.id === report.record_id); return <article className="listing-card" key={report.id}><div className="listing-info"><strong>{reasonLabels[report.reason] ?? report.reason}</strong><p>個体ID：{report.record_id}</p>{report.details && <p>{report.details}</p>}<small>{new Date(report.created_at).toLocaleString("ja-JP")}</small><div className="actions"><button className="button gold" disabled={!!busy} onClick={() => void resolveReport(report, "resolved")}>対応済みにする</button><button className="button outline" disabled={!!busy} onClick={() => void resolveReport(report, "dismissed")}>問題なし</button></div>{record && <p>{record.species} {record.size_mm}mm</p>}</div></article>; })}
      </section>
    </>}
    {message && <p className="notice" role="status">{message}</p>}
  </main>;
}
